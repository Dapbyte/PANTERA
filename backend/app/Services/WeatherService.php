<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

final class WeatherService
{
    private const DEFAULT_LAT = -7.2575;

    private const DEFAULT_LNG = 112.7521;

    private const RINGAN_MM = 5.0;

    private const LEBAT_MM = 20.0;

    /**
     * Resolve nama lokasi proyek menjadi koordinat Open-Meteo (dipanggil saat simpan/ubah lokasi).
     *
     * @return array{latitude: float, longitude: float, terverifikasi: bool}
     */
    public function resolveCoordinates(?string $lokasi): array
    {
        $nama = trim((string) preg_replace('/^(kab\.?|kabupaten|kota)\s+/i', '', (string) $lokasi));
        $default = [
            'latitude' => self::DEFAULT_LAT,
            'longitude' => self::DEFAULT_LNG,
            'terverifikasi' => false,
        ];

        if ($nama === '') {
            return $default;
        }

        $hash = sha1(mb_strtolower($nama));
        $cached = Cache::get("geo:{$hash}");
        if (is_array($cached) && isset($cached['latitude'], $cached['longitude'])) {
            return [
                'latitude' => (float) $cached['latitude'],
                'longitude' => (float) $cached['longitude'],
                'terverifikasi' => (bool) ($cached['terverifikasi'] ?? true),
            ];
        }

        if (Cache::has("geo:miss:{$hash}")) {
            return $default;
        }

        try {
            $res = Http::timeout(3)
                ->retry(1, 150)
                ->get('https://geocoding-api.open-meteo.com/v1/search', [
                    'name' => $nama,
                    'count' => 1,
                    'language' => 'id',
                    'countryCode' => 'ID',
                ]);

            $row = $res->successful() ? $res->json('results.0') : null;
            if (is_array($row) && isset($row['latitude'], $row['longitude'])) {
                $coords = [
                    'latitude' => (float) $row['latitude'],
                    'longitude' => (float) $row['longitude'],
                    'terverifikasi' => true,
                ];
                Cache::put("geo:{$hash}", $coords, now()->addDays(30));

                return $coords;
            }
        } catch (Throwable $e) {
            Log::warning('Geocoding Open-Meteo gagal, memakai koordinat default.', [
                'lokasi' => $nama,
                'error' => $e->getMessage(),
            ]);
        }

        Cache::put("geo:miss:{$hash}", true, now()->addMinutes(10));

        return $default;
    }

    /**
     * Mengambil prakiraan cuaca 7 hari dari Open-Meteo (gagal = netral, tidak cache error).
     *
     * @return array{
     *   tersedia: bool,
     *   hari_hujan_ringan: int,
     *   hari_hujan_lebat: int,
     *   estimasi_hari_tertunda: int,
     *   harian: list<array{tanggal: string, kode_cuaca: int, suhu_maks: int, kelembapan: int, presipitasi_mm: float}>,
     *   per_jam: list<array{waktu: string, jam: string, kode_cuaca: int, suhu: int, kelembapan: int, presipitasi_mm: float}>
     * }
     */
    public function forecast(?float $lat, ?float $lng): array
    {
        $resolvedLat = $lat ?? self::DEFAULT_LAT;
        $resolvedLng = $lng ?? self::DEFAULT_LNG;

        $netral = [
            'tersedia' => false,
            'hari_hujan_ringan' => 0,
            'hari_hujan_lebat' => 0,
            'estimasi_hari_tertunda' => 0,
            'harian' => [],
            'per_jam' => [],
        ];

        $key = sprintf('wx:v3:%.2f:%.2f', $resolvedLat, $resolvedLng);
        $hit = Cache::get($key);
        if (is_array($hit)) {
            return $hit;
        }

        try {
            $res = Http::timeout(5)->get('https://api.open-meteo.com/v1/forecast', [
                'latitude' => $resolvedLat,
                'longitude' => $resolvedLng,
                'daily' => 'weathercode,temperature_2m_max,relative_humidity_2m_mean,precipitation_sum',
                'hourly' => 'weathercode,temperature_2m,relative_humidity_2m,precipitation',
                'forecast_days' => 7,
                'timezone' => 'Asia/Jakarta',
            ]);

            $daily = $res->successful() ? $res->json('daily') : null;
            if (! is_array($daily)) {
                return $netral;
            }

            $precipitations = $daily['precipitation_sum'] ?? null;
            $codes = $daily['weathercode'] ?? [];
            $times = $daily['time'] ?? [];
            $temps = $daily['temperature_2m_max'] ?? [];
            $hums = $daily['relative_humidity_2m_mean'] ?? [];

            if (! is_array($precipitations) && ! is_array($codes)) {
                return $netral;
            }

            $count = max(
                is_array($precipitations) ? count($precipitations) : 0,
                is_array($codes) ? count($codes) : 0,
                is_array($times) ? count($times) : 0
            );

            $ringan = 0;
            $lebat = 0;
            $harian = [];

            for ($i = 0; $i < $count; $i++) {
                $mm = is_array($precipitations) && isset($precipitations[$i]) ? (float) $precipitations[$i] : null;
                $code = is_array($codes) && isset($codes[$i]) ? (int) $codes[$i] : 0;

                if ($mm !== null) {
                    if ($mm >= self::LEBAT_MM) {
                        $lebat++;
                    } elseif ($mm >= self::RINGAN_MM) {
                        $ringan++;
                    }
                } elseif ($code >= 80) {
                    $lebat++;
                } elseif ($code >= 51) {
                    $ringan++;
                }

                $harian[] = [
                    'tanggal' => is_array($times) && isset($times[$i])
                        ? (string) $times[$i]
                        : now()->addDays($i)->toDateString(),
                    'kode_cuaca' => $code,
                    'suhu_maks' => is_array($temps) && isset($temps[$i]) ? (int) round((float) $temps[$i]) : 30,
                    'kelembapan' => is_array($hums) && isset($hums[$i]) ? (int) round((float) $hums[$i]) : 75,
                    'presipitasi_mm' => round($mm ?? 0.0, 1),
                ];
            }

            $perJam = [];
            $hourly = $res->json('hourly');
            $todayDate = is_array($times) && isset($times[0])
                ? (string) $times[0]
                : now('Asia/Jakarta')->toDateString();

            if (is_array($hourly)) {
                $hTimes = $hourly['time'] ?? [];
                $hCodes = $hourly['weathercode'] ?? [];
                $hTemps = $hourly['temperature_2m'] ?? [];
                $hHums = $hourly['relative_humidity_2m'] ?? [];
                $hPrecips = $hourly['precipitation'] ?? [];

                $hCount = is_array($hTimes) ? count($hTimes) : 0;
                for ($h = 0; $h < $hCount; $h++) {
                    $waktu = (string) ($hTimes[$h] ?? '');
                    if (! str_starts_with($waktu, $todayDate)) {
                        continue;
                    }

                    $jam = strlen($waktu) >= 16 ? substr($waktu, 11, 5) : sprintf('%02d:00', $h % 24);
                    $perJam[] = [
                        'waktu' => $waktu,
                        'jam' => $jam,
                        'kode_cuaca' => is_array($hCodes) && isset($hCodes[$h]) ? (int) $hCodes[$h] : 0,
                        'suhu' => is_array($hTemps) && isset($hTemps[$h]) ? (int) round((float) $hTemps[$h]) : 30,
                        'kelembapan' => is_array($hHums) && isset($hHums[$h]) ? (int) round((float) $hHums[$h]) : 75,
                        'presipitasi_mm' => round(
                            is_array($hPrecips) && isset($hPrecips[$h]) ? (float) $hPrecips[$h] : 0.0,
                            1
                        ),
                    ];
                }
            }

            $hasil = [
                'tersedia' => true,
                'hari_hujan_ringan' => $ringan,
                'hari_hujan_lebat' => $lebat,
                'estimasi_hari_tertunda' => (int) ceil($ringan * 0.25 + $lebat * 0.75),
                'harian' => $harian,
                'per_jam' => $perJam,
            ];

            Cache::put($key, $hasil, now()->addMinutes(30));

            return $hasil;
        } catch (Throwable $e) {
            Log::warning('Prakiraan cuaca Open-Meteo gagal.', ['error' => $e->getMessage()]);

            return $netral;
        }
    }
}

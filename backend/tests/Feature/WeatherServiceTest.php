<?php

use App\Services\WeatherService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

beforeEach(fn () => Cache::flush());

test('WeatherService menghitung hari hujan dan estimasi tertunda dari respons Open-Meteo', function () {
    Http::fake([
        'api.open-meteo.com/*' => Http::response([
            'daily' => [
                'time' => ['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09'],
                'weathercode' => [0, 61, 81, 82, 2, 1, 63],
                'temperature_2m_max' => [33, 30, 28, 27, 32, 33, 29],
                'relative_humidity_2m_mean' => [70, 82, 90, 92, 74, 72, 85],
                'precipitation_sum' => [0, 6, 25, 30, 1, 0, 8],
            ],
        ]),
    ]);

    $r = app(WeatherService::class)->forecast(-7.25, 112.75);

    expect($r['tersedia'])->toBeTrue()
        ->and($r['hari_hujan_ringan'])->toBe(2)
        ->and($r['hari_hujan_lebat'])->toBe(2)
        ->and($r['estimasi_hari_tertunda'])->toBe(2)
        ->and($r['harian'])->toHaveCount(7);
});

test('WeatherService mengembalikan kondisi netral saat Open-Meteo gagal', function () {
    Http::fake(['*' => Http::response([], 500)]);

    $r = app(WeatherService::class)->forecast(-7.25, 112.75);

    expect($r['tersedia'])->toBeFalse()
        ->and($r['estimasi_hari_tertunda'])->toBe(0)
        ->and($r['harian'])->toBe([]);
});

test('WeatherService memakai koordinat default Surabaya saat geocoding gagal', function () {
    Http::fake(['geocoding-api.open-meteo.com/*' => Http::response([], 500)]);

    $c = app(WeatherService::class)->resolveCoordinates('Kab. Sidoarjo');

    expect($c['terverifikasi'])->toBeFalse()
        ->and($c['latitude'])->toBe(-7.2575);
});

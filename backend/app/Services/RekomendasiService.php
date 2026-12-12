<?php

namespace App\Services;

class RekomendasiService
{
    private const SARAN_KATEGORI = [
        'Cuaca' => 'Siapkan rencana cadangan dan tambahan jam kerja atau shift saat cuaca membaik untuk mengejar target termin.',
        'Material' => 'Percepat pengadaan material melalui Request Material dan koordinasikan jadwal pengiriman dengan vendor.',
        'Tenaga Kerja' => 'Tambah tenaga kerja atau atur ulang shift pada pekerjaan yang menjadi jalur kritis.',
        'Peralatan' => 'Segera perbaiki atau sewa pengganti peralatan yang bermasalah agar pekerjaan tidak tertahan.',
        'Teknis' => 'Koordinasikan solusi teknis dengan konsultan pengawas agar pekerjaan dapat dilanjutkan.',
    ];

    /**
     * Menghasilkan rekomendasi mitigasi berbasis aturan cuaca, Kurva S, dan kendala (tanpa LLM).
     *
     * @param  array<string, mixed>  $payload
     * @return array{teks: string, sumber: string}
     */
    public function generate(array $payload, bool $hideFinancials = false): array
    {
        return [
            'teks' => $this->viaAturan($payload, $hideFinancials),
            'sumber' => 'rule',
        ];
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    public function viaAturan(array $payload, bool $hideFinancials = false): string
    {
        $cuaca = $payload['cuaca'] ?? null;
        $lebat = is_array($cuaca) ? (int) ($cuaca['hari_hujan_lebat'] ?? 0) : 0;
        $ringan = is_array($cuaca) ? (int) ($cuaca['hari_hujan_ringan'] ?? 0) : 0;

        if (($payload['status_proyek'] ?? '') === 'Selesai') {
            return 'Proyek telah selesai. Pemantauan peringatan dini tidak lagi aktif.';
        }

        if (($payload['status_proyek'] ?? '') === 'Dibatalkan') {
            return 'Proyek telah dibatalkan. Pemantauan peringatan dini tidak lagi aktif.';
        }

        if ($payload['termin_berjalan'] === null) {
            if ($lebat >= 3 || ($lebat >= 1 && $payload['status'] !== EarlyWarningService::STATUS_AMAN)) {
                return "Prakiraan 7 hari ke depan menunjukkan {$lebat} hari hujan lebat. Jadwalkan pekerjaan luar ruangan pada jendela cuaca cerah dan lindungi material lapangan.";
            }

            if ($payload['status'] === EarlyWarningService::STATUS_AMAN) {
                return ($payload['status_proyek'] ?? '') === 'Menunggu Data Keuangan'
                    ? 'Kondisi cuaca dan lapangan terpantau aman. Lanjutkan pencatatan progres sambil menunggu kelengkapan data keuangan.'
                    : 'Seluruh termin telah dicairkan. Tidak ada risiko penagihan yang tersisa.';
            }
        }

        if ($payload['status'] === EarlyWarningService::STATUS_AMAN) {
            return 'Progres dan prakiraan cuaca sesuai target kurva S. Pertahankan ritme kerja dan lengkapi berkas termin sejak dini.';
        }

        $bagian = [];

        $progres = is_array($payload['progres'] ?? null) ? $payload['progres'] : [];
        $deviasi = isset($progres['deviasi_poin']) && is_numeric($progres['deviasi_poin'])
            ? (float) $progres['deviasi_poin']
            : 0.0;
        $toleransi = (float) config('pantera.early_warning.toleransi_deviasi', 5.0);
        if ($deviasi < -$toleransi) {
            $realisasiPct = round((float) ($progres['realisasi_terakhir'] ?? 0), 1);
            $targetPct = round((float) ($progres['target_ekspektasi'] ?? 0), 1);
            $lagPoin = round(abs($deviasi), 1);
            $bagian[] = "Realisasi fisik {$realisasiPct}% tertinggal {$lagPoin} poin dari target kurva S ({$targetPct}%).";
        }

        $hari = (int) ($payload['prediksi']['estimasi_hari_terlambat'] ?? 0);
        if ($hari > 0) {
            if ($hideFinancials) {
                $bagian[] = "Pelaksanaan pekerjaan berisiko mundur sekitar {$hari} hari.";
            } else {
                $kerugian = number_format((float) ($payload['prediksi']['estimasi_kerugian'] ?? 0), 0, ',', '.');
                $bagian[] = "Penagihan termin diperkirakan mundur {$hari} hari dengan potensi kerugian Rp {$kerugian}.";
            }
        }

        if ($lebat > 0 && $ringan > 0) {
            $bagian[] = "Prakiraan cuaca mendeteksi {$lebat} hari hujan lebat dan {$ringan} hari hujan ringan; atur ulang pekerjaan terbuka serta pengamanan stok material.";
        } elseif ($lebat > 0) {
            $bagian[] = "Prakiraan cuaca mendeteksi {$lebat} hari hujan lebat; atur ulang pekerjaan terbuka serta pengamanan stok material.";
        } elseif ($ringan >= 2) {
            $bagian[] = "Prakiraan cuaca mendeteksi {$ringan} hari hujan ringan; atur ulang pekerjaan terbuka serta pengamanan stok material.";
        }

        $saranKendala = $this->saranKendalaDominan($payload['kendala_aktif'] ?? []);
        if ($saranKendala !== null) {
            $bagian[] = $saranKendala;
        } elseif ($lebat === 0 && $ringan < 2) {
            $bagian[] = 'Percepat pekerjaan fisik agar target termin tercapai sebelum tenggat.';
        }

        if (! $hideFinancials && $payload['termin_berjalan'] !== null) {
            $bagian[] = $payload['status'] === EarlyWarningService::STATUS_KRITIS
                ? 'Siapkan koordinasi tambahan modal kerja dengan bank dan percepat kelengkapan berkas termin.'
                : 'Pantau arus kas dan siapkan dokumen termin lebih awal.';
        }

        return implode(' ', $bagian);
    }

    /**
     * @param  array<int, array<string, mixed>>  $kendalaAktif
     */
    protected function saranKendalaDominan(array $kendalaAktif): ?string
    {
        if (empty($kendalaAktif)) {
            return null;
        }

        $bobot = config('pantera.kendala.keparahan');
        $skorPerKategori = [];

        foreach ($kendalaAktif as $k) {
            $kat = (string) ($k['kategori_kendala'] ?? '');
            $skorPerKategori[$kat] = ($skorPerKategori[$kat] ?? 0) + ($bobot[$k['tingkat_keparahan'] ?? ''] ?? 1);
        }

        arsort($skorPerKategori);
        $dominan = (string) array_key_first($skorPerKategori);

        return self::SARAN_KATEGORI[$dominan] ?? null;
    }
}

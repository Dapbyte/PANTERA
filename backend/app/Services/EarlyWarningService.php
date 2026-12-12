<?php

namespace App\Services;

use App\Models\KendalaLapangan;
use App\Models\ProgresFisik;
use App\Models\Proyek;
use App\Models\Termin;
use App\Support\Tanggal;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

class EarlyWarningService
{
    public const STATUS_AMAN = 'Aman';

    public const STATUS_WASPADA = 'Waspada';

    public const STATUS_KRITIS = 'Kritis';

    public function __construct(
        protected RekomendasiService $rekomendasiService,
        protected WeatherService $weatherService
    ) {}

    public function analyze(Proyek $proyek, ?CarbonInterface $today = null, bool $hideFinancials = false): array
    {
        $payload = $this->evaluate($proyek, $today);
        $payload['rekomendasi'] = $this->rekomendasiService->generate($payload, $hideFinancials);

        return $payload;
    }

    public function refresh(Proyek $proyek, ?CarbonInterface $today = null): array
    {
        $payload = $this->evaluate($proyek, $today);

        if ($payload['termin_berjalan'] !== null) {
            Termin::whereKey($payload['termin_berjalan']['id_termin'])
                ->update(['estimasi_kerugian' => $payload['prediksi']['estimasi_kerugian']]);
        }

        return $payload;
    }

    public function evaluate(Proyek $proyek, ?CarbonInterface $today = null): array
    {
        $today = Carbon::instance($today ?? now())->startOfDay();

        $termins = Termin::where('id_proyek', $proyek->id_proyek)->orderBy('nomor_termin')->get();
        $laporan = ProgresFisik::where('id_proyek', $proyek->id_proyek)
            ->orderBy('tanggal_lapor')
            ->orderBy('id_progres')
            ->get();

        $kendalaAktif = KendalaLapangan::where(function ($q) use ($proyek) {
            $q->where('id_proyek', $proyek->id_proyek)
                ->orWhereIn(
                    'id_progres',
                    ProgresFisik::where('id_proyek', $proyek->id_proyek)->select('id_progres')
                );
        })
            ->where('status_penanganan', KendalaLapangan::STATUS_AKTIF)
            ->orderBy('id_kendala')
            ->get();

        $terminBerjalan = $termins->first(fn (Termin $t) => ! in_array(
            $t->status_penagihan,
            [Termin::STATUS_DIAJUKAN, Termin::STATUS_SP2D_CAIR],
            true
        ));
        $laporanTerakhir = $laporan->last();
        $realisasi = $laporanTerakhir ? (float) $laporanTerakhir->persentase_realisasi : 0.0;

        $skorKendala = $this->hitungSkorKendala($kendalaAktif);
        $hariKendala = (int) $kendalaAktif->sum('estimasi_hari_tertunda');
        $cuaca = $this->weatherService->forecast($proyek->latitude, $proyek->longitude);
        $hariCuaca = (int) ($cuaca['estimasi_hari_tertunda'] ?? 0);
        $adaKendalaBerat = $kendalaAktif->contains(fn (KendalaLapangan $k) => $k->tingkat_keparahan === 'Berat');
        $cfg = config('pantera.early_warning');

        $payload = [
            'id_proyek' => $proyek->id_proyek,
            'kode_proyek' => $proyek->kode_proyek,
            'nama_proyek' => $proyek->nama_proyek,
            'lokasi' => $proyek->lokasi,
            'status_proyek' => $proyek->status_proyek,
            'tanggal_evaluasi' => $today->toDateString(),
            'status' => self::STATUS_AMAN,
            'termin_berjalan' => null,
            'cuaca' => $cuaca,
            'progres' => [
                'realisasi_terakhir' => $realisasi,
                'tanggal_lapor_terakhir' => Tanggal::format($laporanTerakhir?->tanggal_lapor),
                'target_ekspektasi' => null,
                'deviasi_poin' => null,
                'gap_ke_target_termin' => null,
                'laju_per_hari' => null,
            ],
            'prediksi' => [
                'hari_terlambat_progres' => 0,
                'hari_terlambat_kendala' => $hariKendala,
                'hari_terlambat_cuaca' => $hariCuaca,
                'estimasi_hari_terlambat' => $hariKendala + $hariCuaca,
                'estimasi_kerugian' => 0.0,
            ],
            'skor_kendala' => $skorKendala,
            'kendala_aktif' => $kendalaAktif->map(fn (KendalaLapangan $k) => [
                'id_kendala' => $k->id_kendala,
                'judul_kendala' => $k->judul_kendala ?? $k->kategori_kendala,
                'kategori_kendala' => $k->kategori_kendala,
                'tingkat_keparahan' => $k->tingkat_keparahan,
                'deskripsi_kendala' => $k->deskripsi_kendala,
                'estimasi_hari_tertunda' => (int) $k->estimasi_hari_tertunda,
                'penanggung_jawab' => $k->penanggung_jawab,
                'tanggal_kejadian' => Tanggal::format($k->tanggal_kejadian),
                'path_foto' => $k->path_foto,
                'foto_paths' => $k->foto_paths ?? ($k->path_foto ? [$k->path_foto] : []),
            ])->values()->all(),
            'faktor_penyebab' => [],
            'kurva_s' => [
                'target' => [],
                'target_proyek' => $this->kurvaTargetProyek($proyek, $termins),
                'realisasi' => $this->kurvaRealisasi($laporan),
            ],
        ];

        // Proyek yang sudah Selesai atau Dibatalkan tidak lagi dievaluasi risiko Early Warning.
        if (in_array($proyek->status_proyek, [Proyek::STATUS_SELESAI, Proyek::STATUS_DIBATALKAN], true)) {
            $payload['prediksi']['hari_terlambat_kendala'] = 0;
            $payload['prediksi']['hari_terlambat_cuaca'] = 0;
            $payload['prediksi']['estimasi_hari_terlambat'] = 0;
            $payload['prediksi']['estimasi_kerugian'] = 0.0;

            return $payload;
        }

        $statusCuaca = $this->evaluasiStatusTanpaTermin($cuaca, $skorKendala, $hariKendala, $adaKendalaBerat, $cfg);

        // Bila semua termin sudah diajukan / SP2D cair, risiko penagihan telah selesai.
        if ($termins->isNotEmpty() && ! $terminBerjalan) {
            return $payload;
        }

        // Proyek baru yang belum memiliki jadwal termin: evaluasi berdasarkan cuaca & kendala aktif.
        if (! $terminBerjalan) {
            $payload['status'] = $statusCuaca;
            $payload['faktor_penyebab'] = $this->faktorPenyebab(0.0, 0, 0.0, $kendalaAktif, $cuaca);

            return $payload;
        }

        $target = (float) $terminBerjalan->target_persentase;
        $tenggat = Tanggal::carbon($terminBerjalan->tenggat_waktu)->startOfDay();
        $hariKeTenggat = $this->selisihHari($today, $tenggat);

        $sebelumnya = $termins->last(fn (Termin $t) => $t->nomor_termin < $terminBerjalan->nomor_termin);
        $tanggalAwal = $sebelumnya
            ? Tanggal::carbon($sebelumnya->tenggat_waktu)->startOfDay()
            : Tanggal::carbon($proyek->tanggal_mulai)->startOfDay();
        $targetAwal = $sebelumnya ? min((float) $sebelumnya->target_persentase, $target) : 0.0;

        $totalHari = max(1, $this->selisihHari($tanggalAwal, $tenggat));
        $berjalanHari = min(max($this->selisihHari($tanggalAwal, $today), 0), $totalHari);
        $targetEkspektasi = $targetAwal + ($target - $targetAwal) * $berjalanHari / $totalHari;

        $deviasi = round($realisasi - $targetEkspektasi, 2);
        $ketertinggalan = max(0.0, -$deviasi);
        $sisaKeTarget = max(0.0, $target - $realisasi);

        $laju = $this->hitungLaju($laporan);
        $lajuRencana = ($target - $targetAwal) / $totalHari;
        if ($realisasi < $targetAwal) {
            $totalHariProyek = max(
                1,
                $this->selisihHari(Tanggal::carbon($proyek->tanggal_mulai)->startOfDay(), $tenggat)
            );
            $lajuRencana = max($lajuRencana, $target / $totalHariProyek);
        }
        $lajuPakai = ($laju !== null && $laju > 0) ? $laju : $lajuRencana;

        $hariTerlambatProgres = 0;
        if ($sisaKeTarget > 0) {
            if ($lajuPakai > 0) {
                $hariButuh = (int) ceil($sisaKeTarget / $lajuPakai);
                $hariTerlambatProgres = max(0, $hariButuh - $hariKeTenggat);
            } else {
                $hariTerlambatProgres = max(0, -$hariKeTenggat);
            }
        }
        $estimasiHariTerlambat = $hariTerlambatProgres + $hariKendala + $hariCuaca;
        $estimasiKerugian = round(
            $this->kerugianPerHari($terminBerjalan) * $estimasiHariTerlambat,
            2
        );

        $status = $statusCuaca;
        if (
            $ketertinggalan > $cfg['toleransi_deviasi']
            || $estimasiHariTerlambat > 0
        ) {
            if ($status === self::STATUS_AMAN) {
                $status = self::STATUS_WASPADA;
            }
        }
        if (
            ($hariKeTenggat < 0 && $sisaKeTarget > 0)
            || $ketertinggalan >= $cfg['ambang_kritis_deviasi']
        ) {
            $status = self::STATUS_KRITIS;
        }

        $payload['status'] = $status;
        $payload['termin_berjalan'] = [
            'id_termin' => $terminBerjalan->id_termin,
            'nomor_termin' => $terminBerjalan->nomor_termin,
            'target_persentase' => $target,
            'nilai_tagihan' => (float) $terminBerjalan->nilai_tagihan,
            'tenggat_waktu' => $tenggat->toDateString(),
            'status_penagihan' => $terminBerjalan->status_penagihan,
            'hari_ke_tenggat' => $hariKeTenggat,
        ];
        $payload['progres']['target_ekspektasi'] = round($targetEkspektasi, 2);
        $payload['progres']['deviasi_poin'] = $deviasi;
        $payload['progres']['gap_ke_target_termin'] = round($realisasi - $target, 2);
        $payload['progres']['laju_per_hari'] = $laju !== null ? round($laju, 4) : null;
        $payload['prediksi'] = [
            'hari_terlambat_progres' => $hariTerlambatProgres,
            'hari_terlambat_kendala' => $hariKendala,
            'hari_terlambat_cuaca' => $hariCuaca,
            'estimasi_hari_terlambat' => $estimasiHariTerlambat,
            'estimasi_kerugian' => $estimasiKerugian,
        ];
        $payload['faktor_penyebab'] = $this->faktorPenyebab(
            $ketertinggalan, $hariKeTenggat, $sisaKeTarget, $kendalaAktif, $cuaca
        );
        $payload['kurva_s']['target'] = [
            ['tanggal' => $tanggalAwal->toDateString(), 'persentase' => round($targetAwal, 2)],
            ['tanggal' => $tenggat->toDateString(), 'persentase' => round($target, 2)],
        ];

        return $payload;
    }

    public function portfolio(?CarbonInterface $today = null): array
    {
        $items = Proyek::whereIn('status_proyek', [Proyek::STATUS_AKTIF, Proyek::STATUS_MENUNGGU_KEUANGAN])
            ->orderBy('id_proyek')
            ->get()
            ->map(function (Proyek $proyek) use ($today) {
                $ew = $this->evaluate($proyek, $today);

                return [
                    'id_proyek' => $proyek->id_proyek,
                    'kode_proyek' => $proyek->kode_proyek,
                    'nama_proyek' => $proyek->nama_proyek,
                    'status_proyek' => $proyek->status_proyek,
                    'status' => $ew['status'],
                    'termin_berjalan' => $ew['termin_berjalan'],
                    'realisasi_terakhir' => $ew['progres']['realisasi_terakhir'],
                    'deviasi_poin' => $ew['progres']['deviasi_poin'],
                    'estimasi_hari_terlambat' => $ew['prediksi']['estimasi_hari_terlambat'],
                    'estimasi_kerugian' => $ew['prediksi']['estimasi_kerugian'],
                    'cuaca' => [
                        'tersedia' => $ew['cuaca']['tersedia'],
                        'hari_hujan_ringan' => $ew['cuaca']['hari_hujan_ringan'],
                        'hari_hujan_lebat' => $ew['cuaca']['hari_hujan_lebat'],
                    ],
                ];
            });

        return [
            'ringkasan' => [
                'total_proyek' => $items->count(),
                'proyek_berisiko' => $items->where('status', '!=', self::STATUS_AMAN)->count(),
                'total_estimasi_kerugian' => round((float) $items->sum('estimasi_kerugian'), 2),
            ],
            'proyek' => $items->values()->all(),
        ];
    }

    /**
     * @param  array<string, mixed>  $cuaca
     * @param  array<string, mixed>  $cfg
     */
    protected function evaluasiStatusTanpaTermin(
        array $cuaca,
        int $skorKendala,
        int $hariKendala,
        bool $adaKendalaBerat,
        array $cfg
    ): string {
        $hujanRingan = (int) ($cuaca['hari_hujan_ringan'] ?? 0);
        $hujanLebat = (int) ($cuaca['hari_hujan_lebat'] ?? 0);

        if (
            $skorKendala >= $cfg['ambang_skor_kritis']
            || $hujanLebat >= ($cfg['ambang_hujan_lebat_kritis'] ?? 3)
        ) {
            return self::STATUS_KRITIS;
        }

        if (
            $adaKendalaBerat
            || $hariKendala > 0
            || $skorKendala >= $cfg['ambang_skor_waspada']
            || $hujanLebat >= ($cfg['ambang_hujan_lebat_waspada'] ?? 1)
            || $hujanRingan >= ($cfg['ambang_hujan_ringan_waspada'] ?? 2)
        ) {
            return self::STATUS_WASPADA;
        }

        return self::STATUS_AMAN;
    }

    public function kerugianPerHari(Termin $termin): float
    {
        return (float) $termin->nilai_tagihan * (float) config('pantera.early_warning.tarif_kerugian_per_hari');
    }

    public function selisihHari(CarbonInterface $dari, CarbonInterface $ke): int
    {
        return (int) round(
            $dari->copy()->startOfDay()->diffInDays($ke->copy()->startOfDay(), false)
        );
    }

    /**
     * @param  Collection<int, KendalaLapangan>  $kendalaAktif
     */
    protected function hitungSkorKendala(Collection $kendalaAktif): int
    {
        $bobot = config('pantera.kendala.keparahan');

        return (int) $kendalaAktif->sum(fn (KendalaLapangan $k) => $bobot[$k->tingkat_keparahan] ?? 1);
    }

    protected function hitungLaju(Collection $laporan): ?float
    {
        $jendela = $laporan->slice(-1 * (int) config('pantera.early_warning.jendela_laju_laporan'))->values();

        if ($jendela->count() < 2) {
            return null;
        }

        $awal = $jendela->first();
        $akhir = $jendela->last();
        $hari = $this->selisihHari(
            Tanggal::carbon($awal->tanggal_lapor),
            Tanggal::carbon($akhir->tanggal_lapor)
        );

        if ($hari <= 0) {
            return null;
        }

        return ((float) $akhir->persentase_realisasi - (float) $awal->persentase_realisasi) / $hari;
    }

    /**
     * @param  Collection<int, Termin>  $termins
     * @return array<int, array{tanggal: string|null, persentase: float}>
     */
    protected function kurvaTargetProyek(Proyek $proyek, Collection $termins): array
    {
        if ($termins->isEmpty()) {
            return [];
        }

        $points = [
            ['tanggal' => Tanggal::format($proyek->tanggal_mulai), 'persentase' => 0.0],
        ];

        foreach ($termins as $t) {
            $points[] = [
                'tanggal' => Tanggal::format($t->tenggat_waktu),
                'persentase' => round((float) $t->target_persentase, 2),
            ];
        }

        return $points;
    }

    /**
     * @param  Collection<int, ProgresFisik>  $laporan
     * @return array<int, array{tanggal: string|null, persentase: float}>
     */
    protected function kurvaRealisasi(Collection $laporan): array
    {
        return $laporan->map(fn (ProgresFisik $p) => [
            'tanggal' => Tanggal::format($p->tanggal_lapor),
            'persentase' => (float) $p->persentase_realisasi,
        ])->values()->all();
    }

    /**
     * @param  Collection<int, KendalaLapangan>  $kendalaAktif
     * @param  array<string, mixed>  $cuaca
     * @return array<int, string>
     */
    protected function faktorPenyebab(
        float $ketertinggalan,
        int $hariKeTenggat,
        float $sisaKeTarget,
        Collection $kendalaAktif,
        array $cuaca = []
    ): array {
        $faktor = [];

        if ($ketertinggalan > (float) config('pantera.early_warning.toleransi_deviasi')) {
            $faktor[] = 'Progres tertinggal '.round($ketertinggalan, 2).' poin dari target kurva S.';
        }
        if ($hariKeTenggat < 0 && $sisaKeTarget > 0) {
            $faktor[] = 'Tenggat termin sudah terlewat '.abs($hariKeTenggat).' hari dan target belum tercapai.';
        }
        $lebat = (int) ($cuaca['hari_hujan_lebat'] ?? 0);
        $ringan = (int) ($cuaca['hari_hujan_ringan'] ?? 0);
        if ($lebat > 0 || $ringan >= 2) {
            $faktor[] = "Prakiraan Open-Meteo 7 hari ke depan mencatat {$lebat} hari hujan lebat dan {$ringan} hari hujan ringan.";
        }
        if ($kendalaAktif->isNotEmpty()) {
            $faktor[] = $kendalaAktif->count().' kendala lapangan masih berstatus Aktif.';
        }

        return $faktor;
    }
}

<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Dokumen wajib termin (standar dinas) - UC-10
    |--------------------------------------------------------------------------
    */
    'dokumen_termin_wajib' => [
        'laporan_mingguan' => 'Laporan mingguan kemajuan fisik',
        'backup_hitungan' => 'Back-up data hitungan volume',
        'foto_progres' => 'Dokumentasi foto progres (lampiran berkas dinas)',
        'berita_acara' => 'Berita acara kemajuan pekerjaan',
    ],

    /*
    |--------------------------------------------------------------------------
    | Kendala lapangan - UC-09
    |--------------------------------------------------------------------------
    */
    'kendala' => [
        'kategori' => ['Cuaca', 'Material', 'Tenaga Kerja', 'Peralatan', 'Teknis'],
        'keparahan' => [
            'Ringan' => 1,
            'Sedang' => 2,
            'Berat' => 3,
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Early warning cuaca & termin - UC-04
    |--------------------------------------------------------------------------
    */
    'early_warning' => [
        'toleransi_deviasi' => (float) env('EARLY_WARNING_TOLERANSI', 2.0),
        'ambang_kritis_deviasi' => (float) env('EARLY_WARNING_AMBANG_KRITIS', 10.0),
        'ambang_skor_waspada' => 3,
        'ambang_skor_kritis' => 6,
        'ambang_hujan_ringan_waspada' => 2,
        'ambang_hujan_lebat_waspada' => 1,
        'ambang_hujan_lebat_kritis' => 3,
        'tarif_kerugian_per_hari' => (float) env('EARLY_WARNING_TARIF_KERUGIAN', 0.001),
        'jendela_laju_laporan' => 3,
    ],

    /*
    |--------------------------------------------------------------------------
    | Checklist dokumen termin - UC-10
    |--------------------------------------------------------------------------
    */
    'checklist' => [
        'ambang_hari_peringatan' => 7,
    ],

];

<?php

namespace tests\Support;

use App\Models\Proyek;
use App\Models\User;
use App\Services\ProjectService;

/**
 * Helper data uji: membuat proyek PM + mengisinya lewat Keuangan agar siap uji.
 */
class ProyekUji
{
    public static function buat(?User $owner = null): Proyek
    {
        $pm = $owner ?? User::where('email', 'pm@pantera.id')->firstOrFail();
        $keuangan = User::where('email', 'keuangan@pantera.id')->firstOrFail();

        $service = app(ProjectService::class);
        $proyek = $service->createProject([
            'nama_proyek' => 'Pembangunan Jembatan Uji',
            'dinas_pemberi_kerja' => 'Dinas PUPR Uji',
            'lokasi' => 'Surabaya',
            'deskripsi' => 'Proyek konstruksi jembatan uji',
            'tanggal_mulai' => '2026-01-01',
            'tanggal_selesai' => '2026-12-31',
        ], (int) $pm->id_pengguna);

        return $service->updateProjectFinance($proyek, [
            'nilai_kontrak' => 1000000000,
            'total_pagu' => 900000000,
            'termin' => [
                ['nomor_termin' => 1, 'target_persentase' => 30, 'nilai_tagihan' => 300000000, 'tenggat_waktu' => '2026-03-31'],
                ['nomor_termin' => 2, 'target_persentase' => 70, 'nilai_tagihan' => 400000000, 'tenggat_waktu' => '2026-07-31'],
                ['nomor_termin' => 3, 'target_persentase' => 100, 'nilai_tagihan' => 300000000, 'tenggat_waktu' => '2026-12-31'],
            ],
        ], $keuangan)->refresh();
    }

    public static function user(string $peran): User
    {
        $email = [
            'Administrator' => 'admin@pantera.id',
            'Direktur' => 'direktur@pantera.id',
            'Keuangan' => 'keuangan@pantera.id',
            'ProjectManager' => 'pm@pantera.id',
        ][$peran];

        return User::where('email', $email)->firstOrFail();
    }
}

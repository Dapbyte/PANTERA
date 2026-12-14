<?php

namespace Database\Seeders;

use App\Models\MitraBank;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed data awal sistem PANTERA: akun Administrator awal & daftar mitra bank.
     * Akun fixture Direktur, Keuangan, dan Project Manager hanya ditanam saat unit/feature testing.
     */
    public function run(): void
    {
        $initialPassword = app()->runningUnitTests()
            ? 'password123'
            : (string) env('PANTERA_ADMIN_INITIAL_PASSWORD', '');
        if ($initialPassword === '') {
            if (app()->isProduction()) {
                throw new \RuntimeException('PANTERA_ADMIN_INITIAL_PASSWORD wajib diset pada environment production.');
            }
            $initialPassword = 'password123';
        }

        // 1. Akun Administrator awal (CRUD Pengguna Eksklusif)
        User::updateOrCreate(
            ['email' => 'admin@pantera.id'],
            [
                'nama' => 'Administrator Sistem',
                'password_hash' => Hash::make($initialPassword),
                'peran' => 'Administrator',
                'status_aktif' => true,
                'must_change_password' => false,
                'divisi' => 'TI & Administrasi Sistem',
            ]
        );

        // 2. Akun fixture khusus automated test (tidak pernah ditanam di local maupun production)
        if (app()->runningUnitTests()) {
            User::updateOrCreate(
                ['email' => 'direktur@pantera.id'],
                [
                    'nama' => 'Daniel Sipahutar',
                    'password_hash' => Hash::make($initialPassword),
                    'peran' => 'Direktur',
                    'status_aktif' => true,
                    'must_change_password' => false,
                    'divisi' => 'Direksi',
                ]
            );

            User::updateOrCreate(
                ['email' => 'keuangan@pantera.id'],
                [
                    'nama' => 'Rita',
                    'password_hash' => Hash::make($initialPassword),
                    'peran' => 'Keuangan',
                    'status_aktif' => true,
                    'must_change_password' => false,
                    'divisi' => 'Keuangan',
                ]
            );

            User::updateOrCreate(
                ['email' => 'pm@pantera.id'],
                [
                    'nama' => 'Odd Dellarobia',
                    'password_hash' => Hash::make($initialPassword),
                    'peran' => 'ProjectManager',
                    'status_aktif' => true,
                    'must_change_password' => false,
                    'lokasi_tugas' => 'Proyek Konstruksi Lapangan',
                    'nomor_kontak' => '081234567890',
                ]
            );
        }

        // 3. Mitra Perbankan Kredit Konstruksi default
        $defaultBanks = [
            'Bank BNI',
            'Bank BCA',
            'Bank BRI',
            'Bank BTN',
            'Bank Jatim',
        ];

        foreach ($defaultBanks as $bank) {
            MitraBank::updateOrCreate(['nama_bank' => $bank]);
        }
    }
}

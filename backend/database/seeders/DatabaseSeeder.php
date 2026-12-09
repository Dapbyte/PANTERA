<?php

namespace Database\Seeders;

use App\Models\MitraBank;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed data awal sistem PANTERA untuk 4 akun peran & daftar mitra bank.
     */
    public function run(): void
    {
        $initialPassword = (string) env('PANTERA_ADMIN_INITIAL_PASSWORD', '');
        if ($initialPassword === '') {
            if (app()->isProduction()) {
                throw new \RuntimeException('PANTERA_ADMIN_INITIAL_PASSWORD wajib diset pada environment production.');
            }
            $initialPassword = 'password123';
        }

        // 1. Akun Administrator (CRUD Pengguna Eksklusif)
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

        // 2. Akun Direktur (Monitoring & Approval)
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

        // 3. Akun Keuangan (Manajemen Finansial Proyek, Material, Termin, Kredit, Arsip)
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

        // 4. Akun Project Manager (Buat Proyek Non-Finansial & Input Operasional dari WhatsApp)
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

        // 5. Mitra Perbankan Kredit Konstruksi default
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

<?php

use App\Models\Proyek;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->seed(DatabaseSeeder::class);
});

test('administrator ditolak mengakses route operasional proyek arsip material dan early warning', function () {
    $admin = User::where('email', 'admin@pantera.id')->firstOrFail();
    Sanctum::actingAs($admin);

    $this->getJson('/api/projects')->assertForbidden();
    $this->getJson('/api/archive')->assertForbidden();
    $this->getJson('/api/early-warning')->assertForbidden();
    $this->getJson('/api/material-requests')->assertForbidden();
    $this->getJson('/api/bank-credits')->assertForbidden();
});

test('administrator terakhir tidak boleh dinonaktifkan diubah peran atau dihapus', function () {
    $admin = User::where('email', 'admin@pantera.id')->firstOrFail();
    Sanctum::actingAs($admin);

    $this->patchJson("/api/users/{$admin->id_pengguna}", ['status_aktif' => false])->assertStatus(422);
    $this->patchJson("/api/users/{$admin->id_pengguna}", ['peran' => 'Direktur'])->assertStatus(422);
    $this->deleteJson("/api/users/{$admin->id_pengguna}")->assertStatus(422);

    $admin2 = User::create([
        'nama' => 'Admin Cadangan',
        'email' => 'admin2@pantera.id',
        'password_hash' => Hash::make('password123'),
        'peran' => 'Administrator',
        'status_aktif' => true,
    ]);
    Sanctum::actingAs($admin2);

    $this->patchJson("/api/users/{$admin->id_pengguna}", ['status_aktif' => false])->assertOk();
    $this->patchJson("/api/users/{$admin2->id_pengguna}", ['peran' => 'Direktur'])->assertStatus(422);
});

test('administrator tidak dapat menonaktifkan PM yang masih memegang proyek belum selesai', function () {
    $admin = User::where('email', 'admin@pantera.id')->firstOrFail();
    $pm = User::where('email', 'pm@pantera.id')->firstOrFail();

    Proyek::create([
        'id_pembuat' => $pm->id_pengguna,
        'kode_proyek' => 'P900',
        'nama_proyek' => 'Proyek Uji Aktif',
        'dinas_pemberi_kerja' => 'Dinas PU',
        'nilai_kontrak' => null,
        'tanggal_mulai' => '2026-01-01',
        'tanggal_selesai' => '2026-06-01',
        'status_proyek' => Proyek::STATUS_MENUNGGU_KEUANGAN,
    ]);

    Sanctum::actingAs($admin);
    $this->patchJson("/api/users/{$pm->id_pengguna}", ['status_aktif' => false])->assertStatus(422);
});

test('mengubah peran atau menonaktifkan user mencabut seluruh token sanctum', function () {
    $admin = User::where('email', 'admin@pantera.id')->firstOrFail();
    $keuangan = User::where('email', 'keuangan@pantera.id')->firstOrFail();
    $keuangan->createToken('aktif_token');

    expect($keuangan->tokens()->count())->toBe(1);

    Sanctum::actingAs($admin);
    $this->patchJson("/api/users/{$keuangan->id_pengguna}", ['status_aktif' => false])->assertOk();

    expect($keuangan->fresh()->tokens()->count())->toBe(0);
});

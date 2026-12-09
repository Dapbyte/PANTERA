<?php

use App\Models\Proyek;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->seed(DatabaseSeeder::class);
    Http::fake(['*' => Http::response([], 500)]);
});

test('PM dapat melaporkan kendala pada proyek baru Menunggu Data Keuangan tanpa progres dan tanpa foto', function () {
    $pm = User::where('email', 'pm@pantera.id')->firstOrFail();
    $proyek = Proyek::create([
        'id_pembuat' => $pm->id_pengguna,
        'kode_proyek' => 'P201',
        'nama_proyek' => 'Proyek Drainase',
        'dinas_pemberi_kerja' => 'Dinas PU',
        'lokasi' => 'Surabaya',
        'tanggal_mulai' => '2026-01-01',
        'tanggal_selesai' => '2026-06-30',
        'status_proyek' => Proyek::STATUS_MENUNGGU_KEUANGAN,
    ]);

    Sanctum::actingAs($pm);
    $response = $this->postJson("/api/projects/{$proyek->id_proyek}/kendala", [
        'judul_kendala' => 'Lahan belum dibebaskan',
        'kategori_kendala' => 'Teknis',
        'tingkat_keparahan' => 'Sedang',
        'deskripsi_kendala' => 'Akses jalan masuk proyek masih menunggu izin warga.',
        'estimasi_hari_tertunda' => 2,
        'penanggung_jawab' => 'Mandor Lapangan',
    ]);

    $response->assertStatus(201)
        ->assertJson([
            'status' => 'success',
            'data' => [
                'kendala' => [
                    'id_proyek' => $proyek->id_proyek,
                    'id_progres' => null,
                    'judul_kendala' => 'Lahan belum dibebaskan',
                    'penanggung_jawab' => 'Mandor Lapangan',
                    'status_penanganan' => 'Aktif',
                ],
                'early_warning' => [
                    'status' => 'Waspada',
                ],
            ],
        ]);
});

test('pelaporan kendala gagal 422 bila judul_kendala kosong', function () {
    $pm = User::where('email', 'pm@pantera.id')->firstOrFail();
    $proyek = Proyek::create([
        'id_pembuat' => $pm->id_pengguna,
        'kode_proyek' => 'P202',
        'nama_proyek' => 'Proyek Jalan',
        'dinas_pemberi_kerja' => 'Dinas PU',
        'tanggal_mulai' => '2026-01-01',
        'tanggal_selesai' => '2026-06-30',
        'status_proyek' => Proyek::STATUS_MENUNGGU_KEUANGAN,
    ]);

    Sanctum::actingAs($pm);
    $this->postJson("/api/projects/{$proyek->id_proyek}/kendala", [
        'kategori_kendala' => 'Cuaca',
        'tingkat_keparahan' => 'Ringan',
        'deskripsi_kendala' => 'Hujan gerimis.',
        'estimasi_hari_tertunda' => 1,
    ])->assertStatus(422)->assertJsonValidationErrors(['judul_kendala']);
});

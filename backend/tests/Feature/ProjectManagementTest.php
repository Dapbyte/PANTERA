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

test('project manager dapat membuat proyek non-finansial berstatus Menunggu Data Keuangan', function () {
    $pm = User::where('email', 'pm@pantera.id')->firstOrFail();
    Sanctum::actingAs($pm);

    $response = $this->postJson('/api/projects/new', [
        'nama_proyek' => 'Pembangunan Saluran Irigasi Sekunder',
        'dinas_pemberi_kerja' => 'Dinas PUPR Kabupaten Bogor',
        'lokasi' => 'Bogor',
        'deskripsi' => 'Saluran air sekunder sepanjang 2km',
        'tanggal_mulai' => '2026-03-01',
        'tanggal_selesai' => '2026-08-31',
    ]);

    $response->assertStatus(201)
        ->assertJson([
            'status' => 'success',
            'data' => [
                'kode_proyek' => 'P001',
                'nama_proyek' => 'Pembangunan Saluran Irigasi Sekunder',
                'lokasi' => 'Bogor',
                'status_proyek' => 'Menunggu Data Keuangan',
                'siap_keuangan' => false,
            ],
        ]);

    expect($response->json('data'))->not->toHaveKey('nilai_kontrak')
        ->and($response->json('data'))->not->toHaveKey('ringkasan_rab');

    $this->assertDatabaseHas('proyek', [
        'kode_proyek' => 'P001',
        'status_proyek' => 'Menunggu Data Keuangan',
        'nilai_kontrak' => null,
        'id_pembuat' => $pm->id_pengguna,
    ]);
});

test('keuangan dapat melengkapi nilai kontrak rab dan termin lalu proyek menjadi Aktif', function () {
    $pm = User::where('email', 'pm@pantera.id')->firstOrFail();
    $keuangan = User::where('email', 'keuangan@pantera.id')->firstOrFail();

    Sanctum::actingAs($pm);
    $idProyek = $this->postJson('/api/projects', [
        'nama_proyek' => 'Pembangunan Jembatan Uji',
        'dinas_pemberi_kerja' => 'Dinas Bina Marga',
        'lokasi' => 'Sidoarjo',
        'tanggal_mulai' => '2026-03-01',
        'tanggal_selesai' => '2026-08-31',
    ])->assertStatus(201)->json('data.id_proyek');

    Sanctum::actingAs($keuangan);
    $response = $this->putJson("/api/projects/{$idProyek}/keuangan", [
        'nilai_kontrak' => 1000000000.00,
        'total_pagu' => 900000000.00,
        'termin' => [
            ['nomor_termin' => 1, 'target_persentase' => 30.0, 'nilai_tagihan' => 300000000.00, 'tenggat_waktu' => '2026-04-30'],
            ['nomor_termin' => 2, 'target_persentase' => 70.0, 'nilai_tagihan' => 400000000.00, 'tenggat_waktu' => '2026-06-30'],
            ['nomor_termin' => 3, 'target_persentase' => 100.0, 'nilai_tagihan' => 300000000.00, 'tenggat_waktu' => '2026-08-31'],
        ],
    ]);

    $response->assertOk()
        ->assertJson([
            'status' => 'success',
            'data' => [
                'kode_proyek' => 'P001',
                'status_proyek' => 'Aktif',
                'nilai_kontrak' => '1000000000.00',
            ],
        ]);

    $this->assertDatabaseHas('rab', [
        'id_proyek' => $idProyek,
        'total_pagu' => 900000000.00,
        'sisa_pagu' => 900000000.00,
    ]);
    $this->assertDatabaseCount('termin', 3);
});

test('pengisian keuangan gagal 422 jika akumulasi termin tidak sama dengan nilai kontrak', function () {
    $pm = User::where('email', 'pm@pantera.id')->firstOrFail();
    $keuangan = User::where('email', 'keuangan@pantera.id')->firstOrFail();

    Sanctum::actingAs($pm);
    $idProyek = $this->postJson('/api/projects', [
        'nama_proyek' => 'Pembangunan Jembatan Desa',
        'dinas_pemberi_kerja' => 'Dinas Bina Marga',
        'lokasi' => 'Surabaya',
        'tanggal_mulai' => '2026-01-01',
        'tanggal_selesai' => '2026-06-30',
    ])->assertStatus(201)->json('data.id_proyek');

    Sanctum::actingAs($keuangan);
    $response = $this->putJson("/api/projects/{$idProyek}/keuangan", [
        'nilai_kontrak' => 500000000.00,
        'total_pagu' => 450000000.00,
        'termin' => [
            ['nomor_termin' => 1, 'target_persentase' => 50.0, 'nilai_tagihan' => 200000000.00, 'tenggat_waktu' => '2026-03-31'],
            ['nomor_termin' => 2, 'target_persentase' => 50.0, 'nilai_tagihan' => 250000000.00, 'tenggat_waktu' => '2026-06-30'],
        ],
    ]);

    $response->assertStatus(422)->assertJsonValidationErrors(['termin']);
});

test('pengisian keuangan gagal 422 jika tenggat termin berada di luar rentang proyek', function () {
    $pm = User::where('email', 'pm@pantera.id')->firstOrFail();
    $keuangan = User::where('email', 'keuangan@pantera.id')->firstOrFail();

    Sanctum::actingAs($pm);
    $idProyek = $this->postJson('/api/projects', [
        'nama_proyek' => 'Pembangunan Gedung Arsip',
        'dinas_pemberi_kerja' => 'Diskominfo',
        'lokasi' => 'Malang',
        'tanggal_mulai' => '2026-02-01',
        'tanggal_selesai' => '2026-05-31',
    ])->assertStatus(201)->json('data.id_proyek');

    Sanctum::actingAs($keuangan);
    $response = $this->putJson("/api/projects/{$idProyek}/keuangan", [
        'nilai_kontrak' => 100000000.00,
        'total_pagu' => 90000000.00,
        'termin' => [
            ['nomor_termin' => 1, 'target_persentase' => 100.0, 'nilai_tagihan' => 100000000.00, 'tenggat_waktu' => '2026-07-01'],
        ],
    ]);

    $response->assertStatus(422)->assertJsonValidationErrors(['termin.0.tenggat_waktu']);
});

test('direktur dan keuangan dilarang membuat proyek baru oleh rbac (403 Forbidden)', function () {
    foreach (['direktur@pantera.id', 'keuangan@pantera.id'] as $email) {
        Sanctum::actingAs(User::where('email', $email)->firstOrFail());

        $this->postJson('/api/projects', [
            'nama_proyek' => 'Proyek Ilegal Non PM',
        ])->assertStatus(403);
    }
});

test('direktur dapat melakukan Alih PM ke Project Manager aktif lain', function () {
    $pm1 = User::where('email', 'pm@pantera.id')->firstOrFail();
    $pm2 = User::factory()->create(['peran' => 'ProjectManager', 'status_aktif' => true]);
    $direktur = User::where('email', 'direktur@pantera.id')->firstOrFail();

    $proyek = Proyek::create([
        'id_pembuat' => $pm1->id_pengguna,
        'kode_proyek' => 'P077',
        'nama_proyek' => 'Proyek Alih PM',
        'dinas_pemberi_kerja' => 'Dinas PUPR',
        'tanggal_mulai' => '2026-01-01',
        'tanggal_selesai' => '2026-06-30',
        'status_proyek' => Proyek::STATUS_MENUNGGU_KEUANGAN,
    ]);

    Sanctum::actingAs($direktur);
    $this->patchJson("/api/projects/{$proyek->id_proyek}/assign-pm", [
        'id_pm' => $pm2->id_pengguna,
    ])->assertOk();

    expect((int) $proyek->fresh()->id_pembuat)->toBe((int) $pm2->id_pengguna);

    Sanctum::actingAs($pm1);
    $this->getJson("/api/projects/{$proyek->id_proyek}")->assertForbidden();

    Sanctum::actingAs($pm2);
    $this->getJson("/api/projects/{$proyek->id_proyek}")->assertOk();
});

<?php

use App\Models\Termin;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Laravel\Sanctum\Sanctum;
use Tests\Support\ProyekUji;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->seed(DatabaseSeeder::class);
});

test('E2E Case 1 & 2: proyek -> keuangan -> vendor -> material Over-RAB -> proteksi realisasi PO', function () {
    $pm = ProyekUji::user('ProjectManager');
    $keuangan = ProyekUji::user('Keuangan');
    $direktur = ProyekUji::user('Direktur');

    // 1. PM membuat proyek baru
    Sanctum::actingAs($pm);
    $idProyek = $this->postJson('/api/projects', [
        'nama_proyek' => 'E2E Pembangunan Gedung',
        'dinas_pemberi_kerja' => 'Dinas PUPR',
        'lokasi' => 'Surabaya',
        'tanggal_mulai' => '2026-01-01',
        'tanggal_selesai' => '2026-12-31',
    ])->assertStatus(201)->json('data.id_proyek');

    // 2. Keuangan melengkapi nilai kontrak, pagu RAB 100 jt, dan termin
    Sanctum::actingAs($keuangan);
    $this->putJson("/api/projects/{$idProyek}/keuangan", [
        'nilai_kontrak' => 120000000,
        'total_pagu' => 100000000,
        'termin' => [
            [
                'nomor_termin' => 1,
                'target_persentase' => 100,
                'nilai_tagihan' => 120000000,
                'tenggat_waktu' => '2026-12-01',
            ],
        ],
    ])->assertStatus(200);

    // 3. Keuangan menambah vendor baru & GET /vendors mengembalikan array terindeks
    $this->postJson('/api/vendors', [
        'nama_vendor' => 'PT Beton Prima E2E',
        'kontak' => '031-5551234',
    ])->assertStatus(201);

    $vendorList = $this->getJson('/api/vendors')->assertStatus(200)->json('data');
    expect($vendorList)->toBeArray()->and(array_is_list($vendorList))->toBeTrue();

    // 4. PM mengajukan material & melapor progres tanpa kebocoran data finansial
    Sanctum::actingAs($pm);
    $this->postJson("/api/projects/{$idProyek}/progress", [
        'persentase_realisasi' => 25,
        'deskripsi_pekerjaan' => 'Fondasi selesai',
        'tanggal_lapor' => '2026-03-01',
    ])->assertStatus(201)
        ->assertJsonMissingPath('data.early_warning.termin_berjalan.nilai_tagihan')
        ->assertJsonMissingPath('data.early_warning.prediksi.estimasi_kerugian');

    $matRes = $this->postJson('/api/material-requests', [
        'id_proyek' => $idProyek,
        'sifat_pengajuan' => 'Rutin',
        'items' => [
            ['nama_material' => 'Beton Ready-Mix', 'volume' => 150, 'satuan' => 'm³'],
        ],
    ])->assertStatus(201);

    $idRequest = $matRes->json('data.id_request');
    $idItem = $matRes->json('data.item_material.0.id_item');

    // 5. Keuangan review material Over-RAB (150 x 1.000.000 = 150 jt > pagu 100 jt)
    Sanctum::actingAs($keuangan);
    $this->patchJson("/api/material-requests/{$idRequest}/validate", [
        'keputusan' => 'Setuju',
        'skema_pembayaran' => 'Kredit',
        'items' => [
            [
                'id_item' => $idItem,
                'ketersediaan_vendor' => true,
                'vendor_nama' => 'PT Beton Prima E2E',
                'harga_satuan' => 1000000,
            ],
        ],
    ])->assertStatus(200)->assertJsonPath('data.melebihi_rab', true);

    // 6. Direktur menyetujui Over-RAB -> PO 150 jt terbit
    Sanctum::actingAs($direktur);
    $this->patchJson("/api/material-requests/{$idRequest}/approve", [
        'keputusan' => 'Disetujui',
    ])->assertStatus(200)->assertJsonPath('data.status_approval', 'Selesai');

    // 7. Keuangan mencoba mengubah total_pagu menjadi 120 jt (< realisasi PO 150 jt) -> wajib ditolak 422!
    Sanctum::actingAs($keuangan);
    $this->putJson("/api/projects/{$idProyek}/keuangan", [
        'nilai_kontrak' => 120000000,
        'total_pagu' => 120000000,
        'termin' => [
            [
                'nomor_termin' => 1,
                'target_persentase' => 100,
                'nilai_tagihan' => 120000000,
                'tenggat_waktu' => '2026-12-01',
            ],
        ],
    ])->assertStatus(422)->assertJsonValidationErrors('total_pagu', 'errors');
});

test('E2E Case 3: force change password backend enforcement & Alih PM pada revisi material', function () {
    $admin = ProyekUji::user('Administrator');
    $direktur = ProyekUji::user('Direktur');
    $keuangan = ProyekUji::user('Keuangan');
    $pm1 = ProyekUji::user('ProjectManager');
    $pm2 = User::factory()->create(['peran' => 'ProjectManager', 'status_aktif' => true]);

    // 1. Admin membuat akun baru -> must_change_password = true
    Sanctum::actingAs($admin);
    $createdUserId = $this->postJson('/api/users', [
        'nama' => 'PM Baru E2E',
        'email' => 'pmbarue2e@pantera.id',
        'peran' => 'ProjectManager',
    ])->assertStatus(201)->json('data.id_pengguna');

    $newPm = User::findOrFail($createdUserId);
    Sanctum::actingAs($newPm);

    // Wajib ditolak 403 sebelum mengganti kata sandi sementara
    $this->getJson('/api/projects')->assertStatus(403);

    // Ganti password via endpoint resmi -> kini bisa akses
    $this->postJson('/api/auth/change-password', [
        'password' => 'PasswordBaru123',
        'password_confirmation' => 'PasswordBaru123',
    ])->assertStatus(200);
    $this->getJson('/api/projects')->assertStatus(200);

    // 2. Alih PM tidak lagi mengunci revisi material
    $proyek = ProyekUji::buat($pm1);
    Sanctum::actingAs($pm1);
    $idReq = $this->postJson('/api/material-requests', [
        'id_proyek' => $proyek->id_proyek,
        'sifat_pengajuan' => 'Rutin',
        'items' => [['nama_material' => 'Semen', 'volume' => 10, 'satuan' => 'sak']],
    ])->assertStatus(201)->json('data.id_request');

    Sanctum::actingAs($keuangan);
    $this->patchJson("/api/material-requests/{$idReq}/validate", [
        'keputusan' => 'Revisi',
        'alasan_penolakan' => 'Perjelas merk semen',
    ])->assertStatus(200);

    // Direktur mengalihkan proyek dari PM 1 ke PM 2
    Sanctum::actingAs($direktur);
    $this->patchJson("/api/projects/{$proyek->id_proyek}/assign-pm", [
        'id_pm' => $pm2->id_pengguna,
    ])->assertStatus(200);

    // PM 2 kini bisa merevisi pengajuan material proyek tersebut
    Sanctum::actingAs($pm2);
    $this->putJson("/api/material-requests/{$idReq}", [
        'sifat_pengajuan' => 'Rutin',
        'catatan_lapangan' => 'Semen Gresik PCC 50kg',
        'items' => [['nama_material' => 'Semen Gresik PCC', 'volume' => 10, 'satuan' => 'sak']],
    ])->assertStatus(200)->assertJsonPath('data.status_approval', 'Diajukan');
});

test('E2E Case 4: vendor list cache hit di database driver aman terhadap serializable_classes=false', function () {
    $keuangan = ProyekUji::user('Keuangan');
    config(['cache.default' => 'database', 'cache.serializable_classes' => false]);
    Cache::store('database')->flush();

    Sanctum::actingAs($keuangan);
    $this->postJson('/api/vendors', [
        'nama_vendor' => 'PT Beton Prima Nusantara',
    ])->assertStatus(201)->assertJsonPath('data.nama_vendor', 'PT Beton Prima Nusantara');

    // Cache miss -> menulis ke tabel cache database
    $this->getJson('/api/vendors')
        ->assertStatus(200)
        ->assertJsonPath('data.0.nama_vendor', 'PT Beton Prima Nusantara');

    // Cache hit -> unserialize dengan allowed_classes=false harus tetap berupa array valid
    $this->getJson('/api/vendors')
        ->assertStatus(200)
        ->assertJsonPath('data.0.nama_vendor', 'PT Beton Prima Nusantara');
});

test('E2E Case 5: validasi Selesai Normal, pembatalan proyek read-only, dan Early Warning proyek tertutup', function () {
    $pm = ProyekUji::user('ProjectManager');
    $direktur = ProyekUji::user('Direktur');
    $keuangan = ProyekUji::user('Keuangan');

    $proyek = ProyekUji::buat($pm, [
        'tanggal_mulai' => now()->subDays(10)->toDateString(),
        'tanggal_selesai' => now()->addYears(2)->toDateString(),
    ]);

    // 1. Selesai Normal wajib ditolak jika progres < 100% atau termin belum cair
    Sanctum::actingAs($pm);
    $this->patchJson("/api/projects/{$proyek->id_proyek}/selesai")
        ->assertStatus(422)
        ->assertJsonValidationErrors('status_proyek', 'errors');

    // Lengkapi progres 100% dan cairkan seluruh termin -> Selesai Normal berhasil
    $this->postJson("/api/projects/{$proyek->id_proyek}/progress", [
        'tanggal_lapor' => now()->toDateString(),
        'persentase_realisasi' => 100,
        'deskripsi_pekerjaan' => 'Pekerjaan selesai 100%.',
    ])->assertStatus(201);

    Termin::where('id_proyek', $proyek->id_proyek)->update([
        'status_penagihan' => Termin::STATUS_SP2D_CAIR,
    ]);

    $this->patchJson("/api/projects/{$proyek->id_proyek}/selesai")
        ->assertStatus(200)
        ->assertJsonPath('data.status_proyek', 'Selesai');

    // Early Warning untuk proyek Selesai harus non-aktif (Aman, 0 keterlambatan)
    $this->getJson("/api/projects/{$proyek->id_proyek}/early-warning")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'Aman')
        ->assertJsonPath('data.prediksi.estimasi_hari_terlambat', 0);

    // 2. Pembatalan sepihak oleh Direktur dengan alasan wajib -> mengunci proyek jadi read-only
    $proyekBatal = ProyekUji::buat($pm);

    Sanctum::actingAs($direktur);
    $this->patchJson("/api/projects/{$proyekBatal->id_proyek}/batalkan", [
        'alasan_pembatalan' => 'pendek',
    ])->assertStatus(422)->assertJsonValidationErrors('alasan_pembatalan', 'errors');

    $this->patchJson("/api/projects/{$proyekBatal->id_proyek}/batalkan", [
        'alasan_pembatalan' => 'Pemberi kerja membatalkan kontrak secara sepihak berdasarkan surat resmi.',
    ])->assertStatus(200)
        ->assertJsonPath('data.status_proyek', 'Dibatalkan')
        ->assertJsonPath('data.alasan_pembatalan', 'Pemberi kerja membatalkan kontrak secara sepihak berdasarkan surat resmi.');

    // Mutasi progres, kendala, material, dan keuangan ditolak 422 pada proyek Dibatalkan
    Sanctum::actingAs($pm);
    $this->postJson("/api/projects/{$proyekBatal->id_proyek}/progress", [
        'tanggal_lapor' => now()->toDateString(),
        'persentase_realisasi' => 10,
        'deskripsi_pekerjaan' => 'Coba input progres setelah batal',
    ])->assertStatus(422);

    $this->postJson("/api/projects/{$proyekBatal->id_proyek}/kendala", [
        'judul_kendala' => 'Kendala baru',
        'kategori_kendala' => 'Teknis',
        'tingkat_keparahan' => 'Ringan',
        'deskripsi_kendala' => 'Coba input kendala setelah batal',
        'estimasi_hari_tertunda' => 1,
    ])->assertStatus(422);

    $this->postJson('/api/material-requests', [
        'id_proyek' => $proyekBatal->id_proyek,
        'sifat_pengajuan' => 'Rutin',
        'items' => [['nama_material' => 'Besi', 'volume' => 5, 'satuan' => 'batang']],
    ])->assertStatus(422);

    Sanctum::actingAs($keuangan);
    $this->getJson("/api/projects/{$proyekBatal->id_proyek}/early-warning")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'Aman')
        ->assertJsonPath('data.prediksi.estimasi_hari_terlambat', 0);
});

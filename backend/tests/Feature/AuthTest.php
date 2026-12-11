<?php

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->seed(DatabaseSeeder::class);
});

test('login berhasil dengan kredensial yang valid', function () {
    $response = $this->postJson('/api/auth/login', [
        'email' => 'direktur@pantera.id',
        'password' => 'password123',
    ]);

    $response->assertOk()
        ->assertJson([
            'status' => 'success',
            'message' => 'Login berhasil.',
            'data' => [
                'peran' => 'Direktur',
                'user' => [
                    'email' => 'direktur@pantera.id',
                    'nama' => 'Daniel Sipahutar',
                ],
            ],
        ]);

    expect($response->json('data.token'))->not->toBeNull();
});

test('login gagal jika password salah', function () {
    $response = $this->postJson('/api/auth/login', [
        'email' => 'direktur@pantera.id',
        'password' => 'password_salah',
    ]);

    $response->assertStatus(401)
        ->assertJson([
            'status' => 'error',
            'message' => 'Kata sandi yang Anda masukkan salah.',
        ]);
});

test('login gagal jika email tidak terdaftar', function () {
    $response = $this->postJson('/api/auth/login', [
        'email' => 'tidakada@pantera.id',
        'password' => 'password123',
    ]);

    $response->assertStatus(401)
        ->assertJson([
            'status' => 'error',
            'message' => 'Email tidak terdaftar dalam sistem.',
        ]);
});

test('login gagal jika akun berstatus tidak aktif', function () {
    User::create([
        'nama' => 'User Nonaktif',
        'email' => 'nonaktif@pantera.id',
        'password_hash' => Hash::make('password123'),
        'peran' => 'ProjectManager',
        'status_aktif' => false,
    ]);

    $response = $this->postJson('/api/auth/login', [
        'email' => 'nonaktif@pantera.id',
        'password' => 'password123',
    ]);

    $response->assertStatus(401)
        ->assertJson([
            'status' => 'error',
            'message' => 'Akun Anda dinonaktifkan. Hubungi Administrator.',
        ]);
});

test('get profile me berhasil bagi user terautentikasi', function () {
    $user = User::where('email', 'keuangan@pantera.id')->first();
    Sanctum::actingAs($user);

    $response = $this->getJson('/api/auth/me');

    $response->assertOk()
        ->assertJson([
            'status' => 'success',
            'data' => [
                'email' => 'keuangan@pantera.id',
                'peran' => 'Keuangan',
            ],
        ]);
});

test('administrator dapat melihat daftar seluruh pengguna', function () {
    $admin = User::where('email', 'admin@pantera.id')->first();
    Sanctum::actingAs($admin);

    $response = $this->getJson('/api/users');

    $response->assertOk()
        ->assertJsonStructure([
            'status',
            'message',
            'data' => [
                '*' => ['id_pengguna', 'nama', 'email', 'peran'],
            ],
        ]);
});

test('direktur keuangan dan project manager dilarang mengakses daftar pengguna oleh rbac', function () {
    foreach (['direktur@pantera.id', 'keuangan@pantera.id', 'pm@pantera.id'] as $email) {
        $user = User::where('email', $email)->first();
        Sanctum::actingAs($user);

        $this->getJson('/api/users')
            ->assertStatus(403)
            ->assertJson([
                'status' => 'error',
                'message' => 'Akses ditolak: Anda tidak memiliki wewenang untuk aksi ini.',
            ]);
    }
});

test('administrator dapat menambahkan pengguna baru', function () {
    $admin = User::where('email', 'admin@pantera.id')->first();
    Sanctum::actingAs($admin);

    $response = $this->postJson('/api/users', [
        'nama' => 'Project Manager Baru',
        'email' => 'pmbaru@pantera.id',
        'password' => 'password123',
        'peran' => 'ProjectManager',
        'lokasi_tugas' => 'Proyek Bintaro',
    ]);

    $response->assertStatus(201)
        ->assertJson([
            'status' => 'success',
            'message' => 'Pengguna baru berhasil ditambahkan.',
            'data' => [
                'nama' => 'Project Manager Baru',
                'email' => 'pmbaru@pantera.id',
                'peran' => 'ProjectManager',
            ],
        ]);

    $this->assertDatabaseHas('pengguna', [
        'email' => 'pmbaru@pantera.id',
    ]);
});

test('user dapat memperbarui profilnya', function () {
    $user = User::where('email', 'keuangan@pantera.id')->first();
    Sanctum::actingAs($user);

    $response = $this->putJson('/api/auth/profile', [
        'nama' => 'Rita Wijaya',
        'nomor_kontak' => '08987654321',
    ]);

    $response->assertOk()
        ->assertJson([
            'status' => 'success',
            'message' => 'Profil berhasil diperbarui.',
            'data' => [
                'nama' => 'Rita Wijaya',
                'nomor_kontak' => '08987654321',
            ],
        ]);

    expect($user->fresh()->nama)->toBe('Rita Wijaya');
});

test('logout berhasil mencabut access token', function () {
    $user = User::where('email', 'pm@pantera.id')->first();
    $token = $user->createToken('test_token')->plainTextToken;

    $response = $this->withHeader('Authorization', 'Bearer '.$token)
        ->postJson('/api/auth/logout');

    $response->assertOk()
        ->assertJson([
            'status' => 'success',
            'message' => 'Logout berhasil.',
        ]);

    expect($user->tokens()->count())->toBe(0);
});

test('validasi nomor kontak menolak huruf pada pembuatan user oleh Administrator', function () {
    $admin = User::where('email', 'admin@pantera.id')->first();
    Sanctum::actingAs($admin);

    $response = $this->postJson('/api/users', [
        'nama' => 'Tester Kontak',
        'email' => 'kontak-invalid@pantera.id',
        'peran' => 'ProjectManager',
        'nomor_kontak' => '0818uhefiuheauif',
    ]);

    $response->assertStatus(422)
        ->assertJsonValidationErrors(['nomor_kontak']);
});

test('hapus akun dengan riwayat mengembalikan 422 informatif bukan 500', function () {
    $admin = User::where('email', 'admin@pantera.id')->first();
    $direktur = User::where('email', 'direktur@pantera.id')->first();
    $pm = User::where('email', 'pm@pantera.id')->first();

    \App\Models\Proyek::create([
        'kode_proyek' => 'PRJ-TEST-DEL',
        'nama_proyek' => 'Proyek Uji Hapus',
        'dinas_pemberi_kerja' => 'Dinas PU',
        'lokasi' => 'Bandung',
        'tanggal_mulai' => '2026-01-01',
        'tanggal_selesai' => '2026-12-31',
        'status_proyek' => 'Aktif',
        'id_pembuat' => $pm->id_pengguna,
    ]);

    Sanctum::actingAs($admin);
    $resPm = $this->deleteJson("/api/users/{$pm->id_pengguna}");
    $resPm->assertStatus(422);
    expect($resPm->json('message'))->toContain('proyek');

    expect($direktur)->not->toBeNull();
});

test('arsip dapat dibuat tanpa nomor surat dan file dipulihkan dari stored_files', function () {
    \Illuminate\Support\Facades\Storage::fake('public');
    $keuangan = User::where('email', 'keuangan@pantera.id')->first();
    $pm = User::where('email', 'pm@pantera.id')->first();

    $proyek = \App\Models\Proyek::create([
        'kode_proyek' => 'PRJ-ARS-OPT',
        'nama_proyek' => 'Proyek Arsip Opsional',
        'dinas_pemberi_kerja' => 'Dinas PU',
        'lokasi' => 'Surabaya',
        'tanggal_mulai' => '2026-01-01',
        'tanggal_selesai' => '2026-12-31',
        'status_proyek' => 'Aktif',
        'id_pembuat' => $pm->id_pengguna,
    ]);

    Sanctum::actingAs($keuangan);
    $file = \Illuminate\Http\UploadedFile::fake()->createWithContent('dokumen.pdf', '%PDF-1.4 test content');
    $res = $this->post('/api/archive', [
        'id_proyek' => $proyek->id_proyek,
        'jenis_transaksi' => 'Pembelian Material',
        'pihak_penyedia' => 'CV Sumber Jaya',
        'judul_dokumen' => 'Nota Tanpa Nomor Surat',
        'jenis_arsip' => 'Nota',
        'tanggal_arsip' => '2026-12-10',
        'tipe_penyimpanan' => 'Digital',
        'file_dokumen' => $file,
    ], ['Accept' => 'application/json']);

    $res->assertStatus(201);
    $path = $res->json('data.arsip.path_digital');
    expect($path)->not->toBeEmpty();

    // Simulasikan disk container Render terhapus -> pastikan PersistentFileService memulihkan dari stored_files
    \Illuminate\Support\Facades\Storage::disk('public')->delete($path);
    expect(\Illuminate\Support\Facades\Storage::disk('public')->exists($path))->toBeFalse();

    $restored = app(\App\Services\PersistentFileService::class)->ensureLocal($path);
    expect($restored)->toBeTrue();
    expect(\Illuminate\Support\Facades\Storage::disk('public')->exists($path))->toBeTrue();
});

<?php

use App\Models\Proyek;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use tests\Support\ProyekUji;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->seed(DatabaseSeeder::class);
    Http::fake(['*' => Http::response([], 500)]);
});

function semuaKeyProyek(array $data): array
{
    $keys = [];
    foreach ($data as $k => $v) {
        if (is_string($k)) {
            $keys[] = $k;
        }
        if (is_array($v)) {
            $keys = array_merge($keys, semuaKeyProyek($v));
        }
    }

    return $keys;
}

test('response API untuk ProjectManager tidak pernah mengandung key finansial', function () {
    $pm = User::where('email', 'pm@pantera.id')->firstOrFail();
    $proyek = ProyekUji::buat($pm);

    Sanctum::actingAs($pm);
    $listBody = $this->getJson('/api/projects')->assertOk()->json('data');
    $detailBody = $this->getJson("/api/projects/{$proyek->id_proyek}")->assertOk()->json('data');

    foreach ([$listBody, $detailBody] as $payload) {
        $keys = semuaKeyProyek($payload);
        foreach (['nilai_kontrak', 'total_pagu', 'sisa_pagu', 'ringkasan_rab', 'nilai_tagihan', 'total_tagihan_cair', 'sisa_tagihan'] as $forbidden) {
            expect($keys)->not->toContain($forbidden);
        }
    }
});

test('PM A tidak bisa melihat atau mengubah proyek milik PM B (prinsip isolasi id_pembuat)', function () {
    $pmA = User::where('email', 'pm@pantera.id')->firstOrFail();
    $pmB = User::factory()->create(['peran' => 'ProjectManager']);

    $proyekA = Proyek::create([
        'id_pembuat' => $pmA->id_pengguna,
        'kode_proyek' => 'P101',
        'nama_proyek' => 'Proyek PM A',
        'dinas_pemberi_kerja' => 'Dinas Uji',
        'tanggal_mulai' => '2026-01-01',
        'tanggal_selesai' => '2026-06-30',
        'status_proyek' => Proyek::STATUS_MENUNGGU_KEUANGAN,
    ]);

    Sanctum::actingAs($pmB);
    expect($this->getJson('/api/projects')->assertOk()->json('data'))->toBe([]);
    $this->getJson("/api/projects/{$proyekA->id_proyek}")->assertForbidden();
    $this->putJson("/api/projects/{$proyekA->id_proyek}", ['nama_proyek' => 'Bajak'])->assertForbidden();
    $this->deleteJson("/api/projects/{$proyekA->id_proyek}")->assertForbidden();
});

test('PM ditolak mengaktifkan proyek sendiri tanpa pengisian data keuangan', function () {
    $pm = User::where('email', 'pm@pantera.id')->firstOrFail();
    $proyek = Proyek::create([
        'id_pembuat' => $pm->id_pengguna,
        'kode_proyek' => 'P102',
        'nama_proyek' => 'Proyek Belum Ada Uang',
        'dinas_pemberi_kerja' => 'Dinas Uji',
        'tanggal_mulai' => '2026-01-01',
        'tanggal_selesai' => '2026-06-30',
        'status_proyek' => Proyek::STATUS_MENUNGGU_KEUANGAN,
    ]);

    Sanctum::actingAs($pm);
    $this->putJson("/api/projects/{$proyek->id_proyek}", ['status_proyek' => 'Aktif'])
        ->assertStatus(422);

    expect($proyek->fresh()->status_proyek)->toBe(Proyek::STATUS_MENUNGGU_KEUANGAN);
});

test('PM tidak dapat menggeser tanggal proyek melewati tenggat termin yang sudah dikunci Keuangan', function () {
    $pm = User::where('email', 'pm@pantera.id')->firstOrFail();
    $proyek = ProyekUji::buat($pm);

    Sanctum::actingAs($pm);
    $this->putJson("/api/projects/{$proyek->id_proyek}", [
        'tanggal_selesai' => '2026-10-01',
    ])->assertStatus(422)->assertJsonValidationErrors(['tanggal_selesai']);
});

test('fitur material termin dan kredit ditolak 422 selama proyek Menunggu Data Keuangan', function () {
    $pm = User::where('email', 'pm@pantera.id')->firstOrFail();
    $keuangan = User::where('email', 'keuangan@pantera.id')->firstOrFail();

    $proyek = Proyek::create([
        'id_pembuat' => $pm->id_pengguna,
        'kode_proyek' => 'P103',
        'nama_proyek' => 'Proyek Baru',
        'dinas_pemberi_kerja' => 'Dinas Uji',
        'tanggal_mulai' => '2026-01-01',
        'tanggal_selesai' => '2026-06-30',
        'status_proyek' => Proyek::STATUS_MENUNGGU_KEUANGAN,
    ]);

    Sanctum::actingAs($pm);
    $this->postJson('/api/material-requests', [
        'id_proyek' => $proyek->id_proyek,
        'sifat_pengajuan' => 'Rutin',
        'items' => [['nama_material' => 'Semen', 'volume' => 10, 'satuan' => 'sak']],
    ])->assertStatus(422);

    Sanctum::actingAs($keuangan);
    $this->postJson('/api/bank-credits', [
        'id_proyek' => $proyek->id_proyek,
        'nama_bank' => 'Bank BNI',
        'plafon_kredit' => 100000000,
        'tenor_bulan' => 6,
    ])->assertStatus(422);
});

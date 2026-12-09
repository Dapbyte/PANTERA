<?php

use App\Models\KendalaLapangan;
use App\Models\Termin;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Http\Client\Factory;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\Support\ProyekUji;

/*
 * Data uji (lihat Tests\Support\ProyekUji): mulai 2026-01-01, Termin 1 target 30% tenggat 2026-03-31
 * (89 hari). Target ekspektasi pada hari ke-N = 30 x N / 89.
 */

beforeEach(function () {
    Cache::flush();
    Http::swap(new Factory);
    Http::preventStrayRequests();
    Http::fake(['*' => Http::response([], 500)]);
    $this->seed(DatabaseSeeder::class);
    $this->proyek = ProyekUji::buat();
    Sanctum::actingAs(ProyekUji::user('Keuangan'));
});

afterEach(fn () => Carbon::setTestNow());

function catatProgres($proyek, string $tanggal, float $persen): void
{
    $proyek->progresFisik()->create([
        'id_pelapor' => ProyekUji::user('ProjectManager')->id_pengguna,
        'tanggal_lapor' => $tanggal,
        'persentase_realisasi' => $persen,
        'deskripsi_pekerjaan' => 'Uji',
    ]);
}

function catatKendala($proyek, string $kategori, string $keparahan, int $hari = 0, string $status = 'Aktif'): void
{
    $progres = $proyek->progresFisik()->latest('id_progres')->first();
    KendalaLapangan::create([
        'id_proyek' => $proyek->id_proyek,
        'id_progres' => $progres?->id_progres,
        'judul_kendala' => "Kendala {$kategori}",
        'tanggal_kejadian' => '2026-02-10',
        'kategori_kendala' => $kategori,
        'tingkat_keparahan' => $keparahan,
        'deskripsi_kendala' => 'Uji',
        'estimasi_hari_tertunda' => $hari,
        'penanggung_jawab' => 'PM Uji',
        'status_penanganan' => $status,
    ]);
}

function ambilEw($test)
{
    return $test->getJson("/api/projects/{$test->proyek->id_proyek}/early-warning")->assertStatus(200)->json('data');
}

test('UC-04 A1: progres sesuai kurva S tanpa kendala berat berstatus Aman', function () {
    Carbon::setTestNow('2026-02-14');           // hari ke-44 => target 14,83%
    catatProgres($this->proyek, '2026-02-14', 15);

    $ew = ambilEw($this);

    expect($ew['status'])->toBe('Aman')
        ->and($ew['progres']['target_ekspektasi'])->toBe(14.83)
        ->and($ew['progres']['deviasi_poin'])->toBe(0.17)
        ->and($ew['termin_berjalan']['nomor_termin'])->toBe(1)
        ->and($ew['termin_berjalan']['hari_ke_tenggat'])->toBe(45)
        ->and($ew['prediksi']['estimasi_hari_terlambat'])->toBe(0)
        ->and($ew['prediksi']['estimasi_kerugian'])->toEqual(0)
        ->and($ew['kurva_s']['target'])->toHaveCount(2)
        ->and($ew['rekomendasi']['sumber'])->toBe('rule');
});

test('UC-04: tertinggal melebihi toleransi berstatus Waspada', function () {
    Carbon::setTestNow('2026-02-14');
    catatProgres($this->proyek, '2026-02-14', 8);

    $ew = ambilEw($this);

    expect($ew['status'])->toBe('Waspada')
        ->and($ew['progres']['deviasi_poin'])->toBe(-6.83)
        ->and($ew['faktor_penyebab'][0])->toContain('tertinggal 6.83 poin');
});

test('UC-04: tertinggal 10 poin atau lebih berstatus Kritis', function () {
    Carbon::setTestNow('2026-03-15');
    catatProgres($this->proyek, '2026-03-15', 10);

    expect(ambilEw($this)['status'])->toBe('Kritis');
});

test('UC-04: tenggat terlewat sementara target belum tercapai berstatus Kritis', function () {
    Carbon::setTestNow('2026-04-05');
    catatProgres($this->proyek, '2026-04-05', 25);

    $ew = ambilEw($this);

    expect($ew['status'])->toBe('Kritis')
        ->and($ew['termin_berjalan']['hari_ke_tenggat'])->toBe(-5)
        ->and($ew['prediksi']['hari_terlambat_progres'])->toBeGreaterThanOrEqual(5)
        ->and($ew['faktor_penyebab'])->toContain('Tenggat termin sudah terlewat 5 hari dan target belum tercapai.');
});

test('UC-04: kendala Berat aktif memicu Waspada walau progres sesuai target', function () {
    Carbon::setTestNow('2026-02-14');
    catatProgres($this->proyek, '2026-02-14', 15);
    catatKendala($this->proyek, 'Cuaca', 'Berat', 0);

    $ew = ambilEw($this);

    expect($ew['status'])->toBe('Waspada')
        ->and($ew['skor_kendala'])->toBe(3)
        ->and($ew['rekomendasi']['teks'])->toContain('rencana cadangan');
});

test('UC-04: skor kendala aktif mencapai ambang kritis berstatus Kritis; kendala Resolved diabaikan', function () {
    Carbon::setTestNow('2026-02-14');
    catatProgres($this->proyek, '2026-02-14', 15);
    catatKendala($this->proyek, 'Material', 'Berat');
    catatKendala($this->proyek, 'Teknis', 'Berat');
    catatKendala($this->proyek, 'Cuaca', 'Berat', 9, 'Resolved');

    $ew = ambilEw($this);

    expect($ew['skor_kendala'])->toBe(6)
        ->and($ew['status'])->toBe('Kritis')
        ->and($ew['kendala_aktif'])->toHaveCount(2);
});

test('UC-04: estimasi hari terlambat dan kerugian dihitung dari laju progres + hari kendala', function () {
    Carbon::setTestNow('2026-03-01');
    catatProgres($this->proyek, '2026-02-01', 5);
    catatProgres($this->proyek, '2026-03-01', 12);
    catatKendala($this->proyek, 'Cuaca', 'Sedang', 3);

    $ew = ambilEw($this);

    expect($ew['progres']['laju_per_hari'])->toBe(0.25)
        ->and($ew['prediksi']['hari_terlambat_progres'])->toBe(42)
        ->and($ew['prediksi']['hari_terlambat_kendala'])->toBe(3)
        ->and($ew['prediksi']['estimasi_hari_terlambat'])->toBe(45)
        ->and($ew['prediksi']['estimasi_kerugian'])->toEqual(13500000);
});

test('UC-04: tanpa laporan progres, realisasi dianggap 0 dan laju rencana dipakai', function () {
    Carbon::setTestNow('2026-02-14');

    $ew = ambilEw($this);

    expect($ew['progres']['realisasi_terakhir'])->toEqual(0)
        ->and($ew['progres']['laju_per_hari'])->toBeNull()
        ->and($ew['prediksi']['hari_terlambat_progres'])->toBeGreaterThan(0)
        ->and($ew['status'])->toBe('Kritis');
});

test('UC-04: setelah termin 1 diajukan ke dinas, termin berjalan berpindah ke termin 2', function () {
    Carbon::setTestNow('2026-04-10');
    catatProgres($this->proyek, '2026-04-10', 35);
    $this->proyek->termin()->where('nomor_termin', 1)->update(['status_penagihan' => Termin::STATUS_DIAJUKAN]);

    $ew = ambilEw($this);

    expect($ew['termin_berjalan']['nomor_termin'])->toBe(2)
        ->and($ew['kurva_s']['target'][0]['persentase'])->toEqual(30);
});

test('UC-04: semua termin cair => tidak ada termin berjalan dan status Aman', function () {
    Carbon::setTestNow('2026-04-10');
    $this->proyek->termin()->update(['status_penagihan' => Termin::STATUS_SP2D_CAIR]);

    $ew = ambilEw($this);

    expect($ew['status'])->toBe('Aman')
        ->and($ew['termin_berjalan'])->toBeNull()
        ->and($ew['rekomendasi']['teks'])->toContain('Seluruh termin telah dicairkan');
});

test('portofolio early warning hanya untuk Direktur dan Keuangan, serta menyembunyikan angka uang untuk PM', function () {
    Carbon::setTestNow('2026-02-14');
    catatProgres($this->proyek, '2026-02-14', 8);

    $this->getJson('/api/early-warning')->assertStatus(200)
        ->assertJsonPath('data.ringkasan.total_proyek', 1)
        ->assertJsonPath('data.ringkasan.proyek_berisiko', 1)
        ->assertJsonPath('data.proyek.0.kode_proyek', 'P001')
        ->assertJsonPath('data.proyek.0.status', 'Waspada');

    Sanctum::actingAs(ProyekUji::user('Direktur'));
    $this->getJson('/api/early-warning')->assertStatus(200);

    Sanctum::actingAs(ProyekUji::user('ProjectManager'));
    $this->getJson('/api/early-warning')->assertStatus(403);

    $pmEw = $this->getJson("/api/projects/{$this->proyek->id_proyek}/early-warning")->assertStatus(200)->json('data');
    expect($pmEw['termin_berjalan'])->not->toHaveKey('nilai_tagihan')
        ->and($pmEw['prediksi'])->not->toHaveKey('estimasi_kerugian')
        ->and($pmEw['rekomendasi']['sumber'])->toBe('rule');
});

test('early warning proyek tidak ditemukan 404 dan tanpa token 401', function () {
    $this->getJson('/api/projects/9999/early-warning')->assertStatus(404);

    $this->app['auth']->forgetGuards();
    $this->withHeaders(['Authorization' => ''])->getJson('/api/early-warning')->assertStatus(401);
});

test('early warning memadukan prakiraan hujan Open-Meteo dan rekomendasi murni aturan tanpa LLM', function () {
    Carbon::setTestNow('2026-02-14');
    catatProgres($this->proyek, '2026-02-14', 15); // progres aman

    Cache::flush();
    Http::swap(new Factory);
    Http::preventStrayRequests();
    Http::fake([
        'api.open-meteo.com/*' => Http::response([
            'daily' => [
                'time' => ['2026-02-14', '2026-02-15', '2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19', '2026-02-20'],
                'weathercode' => [81, 82, 81, 0, 0, 0, 0],
                'temperature_2m_max' => [27, 27, 28, 32, 32, 33, 33],
                'relative_humidity_2m_mean' => [90, 92, 88, 70, 72, 70, 70],
                'precipitation_sum' => [25, 30, 22, 0, 0, 0, 0],
            ],
        ]),
    ]);

    $ew = ambilEw($this);

    expect($ew['status'])->toBe('Kritis')
        ->and($ew['cuaca']['tersedia'])->toBeTrue()
        ->and($ew['cuaca']['hari_hujan_lebat'])->toBe(3)
        ->and($ew['prediksi']['hari_terlambat_cuaca'])->toBe(3)
        ->and($ew['rekomendasi']['sumber'])->toBe('rule')
        ->and($ew['rekomendasi']['teks'])->toContain('hujan lebat');
});

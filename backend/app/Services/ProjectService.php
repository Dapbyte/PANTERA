<?php

namespace App\Services;

use App\Http\Resources\ProyekPmResource;
use App\Models\ArsipDokumen;
use App\Models\DokumenTermin;
use App\Models\FasilitasKredit;
use App\Models\KendalaLapangan;
use App\Models\ProgresFisik;
use App\Models\Proyek;
use App\Models\Rab;
use App\Models\RequestMaterial;
use App\Models\Termin;
use App\Models\TransaksiPembelian;
use App\Models\User;
use App\Support\Tanggal;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ProjectService
{
    public function __construct(
        protected WeatherService $weatherService
    ) {}

    /**
     * Generate kode proyek berurutan (P001, P002, dst.).
     */
    public function generateKodeProyek(): string
    {
        $maxSeq = 0;
        $codes = Proyek::where('kode_proyek', 'like', 'P%')->pluck('kode_proyek');
        foreach ($codes as $code) {
            if (preg_match('/^P(\d+)$/', (string) $code, $matches) === 1) {
                $maxSeq = max($maxSeq, (int) $matches[1]);
            }
        }

        return sprintf('P%03d', $maxSeq + 1);
    }

    /**
     * PM membuat proyek baru non-finansial -> otomatis berstatus 'Menunggu Data Keuangan'.
     *
     * @param  array<string, mixed>  $data
     */
    public function createProject(array $data, int $pembuatId): Proyek
    {
        $coords = $this->weatherService->resolveCoordinates($data['lokasi'] ?? null);

        $proyek = Proyek::create([
            'id_pembuat' => $pembuatId,
            'kode_proyek' => ! empty($data['kode_proyek']) ? $data['kode_proyek'] : $this->generateKodeProyek(),
            'nama_proyek' => $data['nama_proyek'],
            'dinas_pemberi_kerja' => $data['dinas_pemberi_kerja'],
            'lokasi' => $data['lokasi'] ?? null,
            'latitude' => $coords['latitude'],
            'longitude' => $coords['longitude'],
            'deskripsi' => $data['deskripsi'] ?? null,
            'nilai_kontrak' => null,
            'tanggal_mulai' => $data['tanggal_mulai'],
            'tanggal_selesai' => $data['tanggal_selesai'],
            'status_proyek' => Proyek::STATUS_MENUNGGU_KEUANGAN,
        ]);

        return $proyek->load(['pembuat:id_pengguna,nama,email']);
    }

    /**
     * PM memperbarui metadata non-finansial proyek miliknya.
     *
     * @param  array<string, mixed>  $data
     */
    public function updateProject(Proyek $proyek, array $data): Proyek
    {
        if ($proyek->isClosed()) {
            throw ValidationException::withMessages([
                'status_proyek' => "Proyek berstatus {$proyek->status_proyek} bersifat baca-saja dan tidak dapat diubah.",
            ]);
        }

        $updates = [];
        foreach (['nama_proyek', 'dinas_pemberi_kerja', 'lokasi', 'deskripsi', 'tanggal_mulai', 'tanggal_selesai'] as $field) {
            if (array_key_exists($field, $data)) {
                $updates[$field] = $data[$field];
            }
        }

        if (array_key_exists('lokasi', $data) && $data['lokasi'] !== $proyek->lokasi) {
            $coords = $this->weatherService->resolveCoordinates($data['lokasi']);
            $updates['latitude'] = $coords['latitude'];
            $updates['longitude'] = $coords['longitude'];
        }

        if (array_key_exists('status_proyek', $data)) {
            $requestedStatus = (string) $data['status_proyek'];
            if (! $proyek->isFinanciallyReady() && $requestedStatus !== Proyek::STATUS_MENUNGGU_KEUANGAN) {
                throw ValidationException::withMessages([
                    'status_proyek' => 'Status proyek baru dapat diubah setelah Keuangan melengkapi data keuangan.',
                ]);
            }
            if ($proyek->isFinanciallyReady()) {
                $updates['status_proyek'] = $requestedStatus;
            }
        }

        if (! empty($updates)) {
            $proyek->update($updates);
        }

        return $proyek->fresh(['pembuat:id_pengguna,nama,email']) ?? $proyek;
    }

    /**
     * Keuangan mengisi atau memperbarui nilai kontrak, pagu RAB, dan jadwal termin.
     *
     * @param  array<string, mixed>  $data
     */
    public function updateProjectFinance(Proyek $proyek, array $data, ?User $keuangan = null): Proyek
    {
        $updated = DB::transaction(function () use ($proyek, $data) {
            /** @var Proyek $locked */
            $locked = Proyek::whereKey($proyek->id_proyek)->lockForUpdate()->firstOrFail();

            if ($locked->isClosed()) {
                throw ValidationException::withMessages([
                    'status_proyek' => "Data keuangan proyek berstatus {$locked->status_proyek} tidak dapat diubah.",
                ]);
            }

            $pendingDirector = RequestMaterial::where('id_proyek', $locked->id_proyek)
                ->where('status_approval', RequestMaterial::STATUS_MENUNGGU_DIREKTUR)
                ->exists();

            if ($pendingDirector) {
                throw ValidationException::withMessages([
                    'total_pagu' => 'Tidak dapat mengubah pagu RAB saat masih ada pengajuan material berstatus Menunggu Direktur.',
                ]);
            }

            $newTotalPagu = (float) $data['total_pagu'];
            /** @var Rab|null $rab */
            $rab = Rab::where('id_proyek', $locked->id_proyek)->lockForUpdate()->first();
            if ($rab) {
                $poSpend = round((float) TransaksiPembelian::where('id_proyek', $locked->id_proyek)->sum('total_nominal'), 2);
                $rabDelta = max(0.0, round((float) $rab->total_pagu - (float) $rab->sisa_pagu, 2));
                $realisasiTerpakai = max($poSpend, $rabDelta);
                if ($newTotalPagu + 0.001 < $realisasiTerpakai) {
                    throw ValidationException::withMessages([
                        'total_pagu' => 'Total pagu RAB tidak boleh lebih kecil dari realisasi yang sudah terpakai.',
                    ]);
                }
                $newSisaPagu = max(0.0, round($newTotalPagu - $realisasiTerpakai, 2));
                $rab->update([
                    'total_pagu' => $newTotalPagu,
                    'sisa_pagu' => $newSisaPagu,
                    'versi_rab' => (string) (((int) $rab->versi_rab) + 1),
                ]);
            } else {
                $locked->rab()->create([
                    'total_pagu' => $newTotalPagu,
                    'sisa_pagu' => $newTotalPagu,
                    'tanggal_ditetapkan' => now()->toDateString(),
                    'versi_rab' => '1',
                ]);
            }

            $existingTermins = Termin::where('id_proyek', $locked->id_proyek)
                ->lockForUpdate()
                ->get()
                ->keyBy('id_termin');
            $submittedIds = [];

            foreach ($data['termin'] as $item) {
                $idTermin = ! empty($item['id_termin']) ? (int) $item['id_termin'] : null;
                $termin = $idTermin ? $existingTermins->get($idTermin) : null;
                if ($idTermin !== null && ! $termin instanceof Termin) {
                    throw ValidationException::withMessages([
                        'termin' => 'Termin yang dipilih tidak ditemukan pada proyek ini.',
                    ]);
                }
                if ($termin instanceof Termin) {
                    if ($termin->status_penagihan !== Termin::STATUS_BELUM_SIAP) {
                        $sameNominal = abs((float) $termin->nilai_tagihan - (float) $item['nilai_tagihan']) <= 0.01;
                        $sameNomor = (int) $termin->nomor_termin === (int) $item['nomor_termin'];
                        $samePct = abs((float) $termin->target_persentase - (float) $item['target_persentase']) <= 0.01;
                        $sameTenggat = Tanggal::format($termin->tenggat_waktu) === substr((string) $item['tenggat_waktu'], 0, 10);
                        if (! $sameNominal || ! $sameNomor || ! $samePct || ! $sameTenggat) {
                            throw ValidationException::withMessages([
                                'termin' => "Termin {$termin->nomor_termin} berstatus '{$termin->status_penagihan}' tidak boleh diubah.",
                            ]);
                        }
                    }

                    $termin->update([
                        'nomor_termin' => $item['nomor_termin'],
                        'target_persentase' => $item['target_persentase'],
                        'nilai_tagihan' => $item['nilai_tagihan'],
                        'tenggat_waktu' => $item['tenggat_waktu'],
                    ]);
                    $submittedIds[] = $idTermin;
                } else {
                    $created = $locked->termin()->create([
                        'nomor_termin' => $item['nomor_termin'],
                        'target_persentase' => $item['target_persentase'],
                        'nilai_tagihan' => $item['nilai_tagihan'],
                        'tenggat_waktu' => $item['tenggat_waktu'],
                        'status_penagihan' => Termin::STATUS_BELUM_SIAP,
                        'estimasi_kerugian' => 0,
                    ]);
                    $submittedIds[] = (int) $created->id_termin;
                }
            }

            foreach ($existingTermins as $existingId => $termin) {
                if ($termin instanceof Termin && ! in_array((int) $existingId, $submittedIds, true)) {
                    if ($termin->status_penagihan !== Termin::STATUS_BELUM_SIAP) {
                        throw ValidationException::withMessages([
                            'termin' => "Termin {$termin->nomor_termin} berstatus '{$termin->status_penagihan}' sehingga tidak dapat dihapus.",
                        ]);
                    }
                    DokumenTermin::where('id_termin', $termin->id_termin)->delete();
                    $termin->delete();
                }
            }

            $nextStatus = $locked->status_proyek === Proyek::STATUS_MENUNGGU_KEUANGAN
                ? Proyek::STATUS_AKTIF
                : $locked->status_proyek;

            $locked->update([
                'nilai_kontrak' => $data['nilai_kontrak'],
                'status_proyek' => $nextStatus,
            ]);

            return $locked->fresh([
                'pembuat:id_pengguna,nama,email',
                'rab',
                'termin' => fn ($q) => $q->orderBy('nomor_termin'),
            ]) ?? $locked;
        });

        app(EarlyWarningService::class)->refresh($updated);

        return $updated;
    }

    /**
     * Direktur mengalihkan kepemilikan proyek ke ProjectManager aktif lain (Alih PM).
     */
    public function assignPm(Proyek $proyek, User $newPm): Proyek
    {
        if ($proyek->isClosed()) {
            throw ValidationException::withMessages([
                'status_proyek' => "Proyek berstatus {$proyek->status_proyek} tidak dapat dialihkan PM-nya.",
            ]);
        }

        if (! $newPm->isProjectManager() || ! $newPm->status_aktif) {
            throw ValidationException::withMessages([
                'id_pm' => 'Pengganti harus berupa akun Project Manager yang aktif.',
            ]);
        }

        $proyek->update(['id_pembuat' => $newPm->id_pengguna]);

        return $proyek->fresh(['pembuat:id_pengguna,nama,email', 'rab', 'termin']) ?? $proyek;
    }

    /**
     * PM menandai proyek yang sudah aktif menjadi Selesai Normal.
     * Wajib progres fisik mencapai 100% dan seluruh termin berstatus SP2D cair.
     */
    public function markSelesai(Proyek $proyek): Proyek
    {
        if ($proyek->isClosed()) {
            throw ValidationException::withMessages([
                'status_proyek' => "Proyek sudah berstatus {$proyek->status_proyek}.",
            ]);
        }

        if (! $proyek->isFinanciallyReady()) {
            throw ValidationException::withMessages([
                'status_proyek' => 'Proyek berstatus Menunggu Data Keuangan belum dapat ditandai Selesai.',
            ]);
        }

        $realisasiTertinggi = (float) $proyek->progresFisik()->max('persentase_realisasi');
        if ($realisasiTertinggi < 100.0) {
            throw ValidationException::withMessages([
                'status_proyek' => "Proyek belum dapat ditandai Selesai karena progres fisik baru mencapai {$realisasiTertinggi}% (wajib 100%). Jika proyek dihentikan sepihak oleh pemberi kerja, gunakan fitur Batalkan Proyek.",
            ]);
        }

        $terminBelumCair = $proyek->termin()
            ->where('status_penagihan', '!=', Termin::STATUS_SP2D_CAIR)
            ->count();
        if ($terminBelumCair > 0) {
            throw ValidationException::withMessages([
                'status_proyek' => "Proyek belum dapat ditandai Selesai karena masih ada {$terminBelumCair} termin yang belum SP2D cair. Jika proyek dihentikan sepihak oleh pemberi kerja, gunakan fitur Batalkan Proyek.",
            ]);
        }

        $proyek->update(['status_proyek' => Proyek::STATUS_SELESAI]);

        return $proyek->fresh(['pembuat:id_pengguna,nama,email', 'dibatalkanOleh:id_pengguna,nama']) ?? $proyek;
    }

    /**
     * PM pemilik proyek atau Direktur membatalkan proyek (misal pembatalan sepihak pemberi kerja).
     */
    public function markDibatalkan(Proyek $proyek, User $actor, string $alasan): Proyek
    {
        if ($proyek->isClosed()) {
            throw ValidationException::withMessages([
                'status_proyek' => "Proyek sudah berstatus {$proyek->status_proyek} dan tidak dapat dibatalkan lagi.",
            ]);
        }

        $proyek->update([
            'status_proyek' => Proyek::STATUS_DIBATALKAN,
            'alasan_pembatalan' => trim($alasan),
            'dibatalkan_pada' => now(),
            'dibatalkan_oleh' => $actor->id_pengguna,
        ]);

        return $proyek->fresh(['pembuat:id_pengguna,nama,email', 'dibatalkanOleh:id_pengguna,nama']) ?? $proyek;
    }

    /**
     * PM menghapus proyek hanya saat masih Menunggu Data Keuangan & belum punya data turunan.
     */
    public function deleteProject(Proyek $proyek): void
    {
        $hasChildren = $proyek->progresFisik()->exists()
            || $proyek->kendalaLapangan()->exists()
            || $proyek->requestMaterial()->exists()
            || $proyek->termin()->exists()
            || $proyek->arsipDokumen()->exists()
            || $proyek->fasilitasKredit()->exists();

        if ($proyek->status_proyek !== Proyek::STATUS_MENUNGGU_KEUANGAN || $hasChildren) {
            throw ValidationException::withMessages([
                'status_proyek' => 'Proyek yang sudah dilengkapi keuangan atau memiliki riwayat progres/kendala/material/arsip tidak dapat dihapus.',
            ]);
        }

        $progresIds = ProgresFisik::where('id_proyek', $proyek->id_proyek)->pluck('id_progres')->all();
        $terminIds = Termin::where('id_proyek', $proyek->id_proyek)->pluck('id_termin')->all();

        $filesToDelete = array_filter(array_merge(
            ArsipDokumen::where('id_proyek', $proyek->id_proyek)->pluck('path_digital')->all(),
            ProgresFisik::where('id_proyek', $proyek->id_proyek)->pluck('path_foto')->all(),
            KendalaLapangan::where('id_proyek', $proyek->id_proyek)->pluck('path_foto')->all(),
            empty($terminIds) ? [] : DokumenTermin::whereIn('id_termin', $terminIds)->pluck('path_file')->all(),
        ));

        DB::transaction(function () use ($proyek, $progresIds, $terminIds) {
            TransaksiPembelian::where('id_proyek', $proyek->id_proyek)->delete();
            RequestMaterial::where('id_proyek', $proyek->id_proyek)->delete();
            FasilitasKredit::where('id_proyek', $proyek->id_proyek)->delete();

            KendalaLapangan::where('id_proyek', $proyek->id_proyek)->delete();
            if (! empty($progresIds)) {
                KendalaLapangan::whereIn('id_progres', $progresIds)->delete();
            }
            ProgresFisik::where('id_proyek', $proyek->id_proyek)->delete();

            if (! empty($terminIds)) {
                DokumenTermin::whereIn('id_termin', $terminIds)->delete();
            }
            Termin::where('id_proyek', $proyek->id_proyek)->delete();

            ArsipDokumen::where('id_proyek', $proyek->id_proyek)->delete();
            $proyek->rab()->delete();
            $proyek->adminLapanganAkses()->detach();
            $proyek->delete();
        });

        $persistentFiles = app(PersistentFileService::class);
        foreach ($filesToDelete as $path) {
            if (is_string($path) && $path !== '') {
                $persistentFiles->delete($path);
            }
        }
    }

    /**
     * Katalog daftar proyek; otomatis menerapkan ProyekPmResource jika $hideFinancials = true.
     *
     * @param  list<int>|null  $allowedProjectIds
     * @return Collection<int, mixed>|array<int, mixed>
     */
    public function getProjectList(
        ?string $keyword = null,
        ?string $statusProyek = null,
        ?array $allowedProjectIds = null,
        bool $hideFinancials = false
    ): Collection|array {
        if ($allowedProjectIds !== null && empty($allowedProjectIds)) {
            return collect();
        }

        $query = Proyek::with([
            'pembuat:id_pengguna,nama,email',
            'dibatalkanOleh:id_pengguna,nama',
            'rab',
            'termin' => fn ($q) => $q->orderBy('nomor_termin', 'asc'),
            'progresFisik' => fn ($q) => $q->latest('tanggal_lapor')->latest('id_progres'),
        ]);

        if ($allowedProjectIds !== null) {
            $query->whereIn('id_proyek', $allowedProjectIds);
        }

        if ($keyword) {
            $query->where(function ($q) use ($keyword) {
                $q->where('nama_proyek', 'like', "%{$keyword}%")
                    ->orWhere('kode_proyek', 'like', "%{$keyword}%")
                    ->orWhere('dinas_pemberi_kerja', 'like', "%{$keyword}%")
                    ->orWhere('lokasi', 'like', "%{$keyword}%");
            });
        }

        if ($statusProyek) {
            $query->where('status_proyek', $statusProyek);
        }

        $projects = $query->latest('id_proyek')->get();

        if ($hideFinancials) {
            return ProyekPmResource::collection($projects)->resolve();
        }

        return $projects->map(function (Proyek $proyek) {
            /** @var Termin|null $terminBerjalan */
            $terminBerjalan = $proyek->termin->firstWhere('status_penagihan', '!=', 'SP2D cair')
                ?? $proyek->termin->last();

            /** @var ProgresFisik|null $progresTerakhir */
            $progresTerakhir = $proyek->progresFisik->first();
            $persentaseProgres = $progresTerakhir ? (float) $progresTerakhir->persentase_realisasi : 0.0;

            $totalPagu = $proyek->rab ? (float) $proyek->rab->total_pagu : 0.0;
            $sisaPagu = $proyek->rab ? (float) $proyek->rab->sisa_pagu : 0.0;
            $versiRab = $proyek->rab ? (string) $proyek->rab->versi_rab : '1';

            return [
                'id_proyek' => $proyek->id_proyek,
                'id_pembuat' => (int) $proyek->id_pembuat,
                'kode_proyek' => $proyek->kode_proyek,
                'nama_proyek' => $proyek->nama_proyek,
                'dinas_pemberi_kerja' => $proyek->dinas_pemberi_kerja,
                'lokasi' => $proyek->lokasi,
                'deskripsi' => $proyek->deskripsi,
                'nilai_kontrak' => $proyek->nilai_kontrak !== null ? (float) $proyek->nilai_kontrak : null,
                'tanggal_mulai' => Tanggal::format($proyek->tanggal_mulai),
                'tanggal_selesai' => Tanggal::format($proyek->tanggal_selesai),
                'status_proyek' => $proyek->status_proyek,
                'alasan_pembatalan' => $proyek->alasan_pembatalan,
                'dibatalkan_pada' => Tanggal::format($proyek->dibatalkan_pada),
                'dibatalkan_oleh_nama' => $proyek->dibatalkanOleh?->nama,
                'siap_keuangan' => $proyek->isFinanciallyReady(),
                'pembuat' => $proyek->pembuat,
                'ringkasan_rab' => $proyek->rab ? [
                    'total_pagu' => $totalPagu,
                    'sisa_pagu' => $sisaPagu,
                    'versi_rab' => $versiRab,
                ] : null,
                'posisi_termin_berjalan' => $terminBerjalan ? [
                    'id_termin' => $terminBerjalan->id_termin,
                    'nomor_termin' => $terminBerjalan->nomor_termin,
                    'target_persentase' => (float) $terminBerjalan->target_persentase,
                    'nilai_tagihan' => (float) $terminBerjalan->nilai_tagihan,
                    'tenggat_waktu' => Tanggal::format($terminBerjalan->tenggat_waktu),
                    'status_penagihan' => $terminBerjalan->status_penagihan,
                ] : null,
                'progres_fisik_terakhir' => [
                    'persentase_realisasi' => $persentaseProgres,
                    'tanggal_lapor' => Tanggal::format($progresTerakhir?->tanggal_lapor),
                ],
                'created_at' => $proyek->created_at?->toDateTimeString(),
            ];
        });
    }

    /**
     * Detail lengkap satu proyek; memakai allowlist tanpa field finansial saat $hideFinancials = true.
     *
     * @return array<string, mixed>|null
     */
    public function getProjectDetail(int $idProyek, bool $hideFinancials = false): ?array
    {
        $proyek = Proyek::with([
            'pembuat:id_pengguna,nama,email',
            'dibatalkanOleh:id_pengguna,nama',
            'rab',
            'termin' => fn ($q) => $q->orderBy('nomor_termin', 'asc')->with('dokumenTermin'),
            'progresFisik' => fn ($q) => $q->latest('tanggal_lapor')->latest('id_progres')->with(['pelapor:id_pengguna,nama,peran', 'kendalaLapangan']),
        ])->find($idProyek);

        if (! $proyek) {
            return null;
        }

        $progresTerakhir = $proyek->progresFisik->first();
        $persentaseProgres = $progresTerakhir ? (float) $progresTerakhir->persentase_realisasi : 0.0;

        $totalTermin = $proyek->termin->count();
        $terminCair = $proyek->termin->where('status_penagihan', 'SP2D cair')->count();

        if ($hideFinancials) {
            $pmProyek = (new ProyekPmResource($proyek))->resolve();
            $pmProyek['progres_fisik'] = $proyek->progresFisik->values()->all();
            $pmProyek['termin'] = $proyek->termin->map(fn (Termin $t) => [
                'id_termin' => (int) $t->id_termin,
                'id_proyek' => (int) $t->id_proyek,
                'nomor_termin' => (int) $t->nomor_termin,
                'target_persentase' => (float) $t->target_persentase,
                'tenggat_waktu' => Tanggal::format($t->tenggat_waktu),
                'status_penagihan' => (string) $t->status_penagihan,
                'dokumen_termin' => $t->dokumenTermin->values()->all(),
            ])->values()->all();

            return [
                'proyek' => $pmProyek,
                'rekap_progres' => [
                    'persentase_realisasi_terakhir' => $persentaseProgres,
                    'tanggal_lapor_terakhir' => Tanggal::format($progresTerakhir?->tanggal_lapor),
                    'total_laporan_progres' => $proyek->progresFisik->count(),
                ],
                'rekap_termin' => [
                    'total_termin' => $totalTermin,
                    'termin_cair' => $terminCair,
                    'termin_belum_cair' => $totalTermin - $terminCair,
                ],
            ];
        }

        $totalTagihanCair = (float) $proyek->termin->where('status_penagihan', 'SP2D cair')->sum('nilai_tagihan');
        $sisaTagihan = max(0.0, (float) ($proyek->nilai_kontrak ?? 0) - $totalTagihanCair);
        $proyekArray = $proyek->toArray();
        $proyekArray['siap_keuangan'] = $proyek->isFinanciallyReady();
        $proyekArray['dibatalkan_oleh_nama'] = $proyek->dibatalkanOleh?->nama;

        return [
            'proyek' => $proyekArray,
            'rekap_progres' => [
                'persentase_realisasi_terakhir' => $persentaseProgres,
                'tanggal_lapor_terakhir' => Tanggal::format($progresTerakhir?->tanggal_lapor),
                'total_laporan_progres' => $proyek->progresFisik->count(),
            ],
            'rekap_termin' => [
                'total_termin' => $totalTermin,
                'termin_cair' => $terminCair,
                'termin_belum_cair' => $totalTermin - $terminCair,
                'total_tagihan_cair' => $totalTagihanCair,
                'sisa_tagihan' => $sisaTagihan,
            ],
        ];
    }
}

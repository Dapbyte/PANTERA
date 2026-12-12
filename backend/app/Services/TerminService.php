<?php

namespace App\Services;

use App\Models\DokumenTermin;
use App\Models\ProgresFisik;
use App\Models\Proyek;
use App\Models\Termin;
use App\Support\Tanggal;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class TerminService
{
    public function __construct(
        protected EarlyWarningService $earlyWarningService
    ) {}

    public function listForProject(Proyek $proyek, bool $hideFinancials = false): array
    {
        return Termin::where('id_proyek', $proyek->id_proyek)
            ->with('dokumenTermin')
            ->orderBy('nomor_termin')
            ->get()
            ->map(function (Termin $t) use ($hideFinancials): array {
                $row = [
                    'id_termin' => $t->id_termin,
                    'nomor_termin' => $t->nomor_termin,
                    'target_persentase' => (float) $t->target_persentase,
                    'tenggat_waktu' => Tanggal::format($t->tenggat_waktu),
                    'status_penagihan' => $t->status_penagihan,
                    'tanggal_pengajuan' => Tanggal::format($t->tanggal_pengajuan),
                    'nomor_surat_serah' => $t->nomor_surat_serah,
                    'nomor_sp2d' => $t->nomor_sp2d,
                    'tanggal_cair' => Tanggal::format($t->tanggal_cair),
                    'catatan_koreksi_dinas' => $t->catatan_koreksi_dinas,
                    'checklist' => $this->ringkasanChecklist($t),
                ];

                if (! $hideFinancials) {
                    $row['nilai_tagihan'] = (float) $t->nilai_tagihan;
                    $row['estimasi_kerugian'] = (float) $t->estimasi_kerugian;
                }

                return $row;
            })
            ->values()
            ->all();
    }

    public function checklist(Termin $termin, bool $hideFinancials = false): array
    {
        $termin->load('dokumenTermin');
        $wajib = config('pantera.dokumen_termin_wajib');
        $terunggah = $termin->dokumenTermin->keyBy('jenis_dokumen');

        $items = [];
        foreach ($wajib as $jenis => $label) {
            /** @var DokumenTermin|null $dok */
            $dok = $terunggah->get($jenis);
            $items[] = [
                'jenis_dokumen' => $jenis,
                'label' => $label,
                'diunggah' => $dok !== null,
                'id_dokumen' => $dok?->id_dokumen,
                'path_file' => $dok?->path_file,
                'url' => $dok ? Storage::disk('public')->url($dok->path_file) : null,
                'file_api_url' => $dok ? "/api/termin/{$termin->id_termin}/dokumen/{$dok->id_dokumen}/file" : null,
                'status_verifikasi' => (bool) $dok?->status_verifikasi,
                'catatan_revisi' => $dok?->catatan_revisi,
            ];
        }

        $terminPayload = [
            'id_termin' => $termin->id_termin,
            'id_proyek' => $termin->id_proyek,
            'nomor_termin' => $termin->nomor_termin,
            'target_persentase' => (float) $termin->target_persentase,
            'tenggat_waktu' => Tanggal::format($termin->tenggat_waktu),
            'status_penagihan' => $termin->status_penagihan,
            'catatan_koreksi_dinas' => $termin->catatan_koreksi_dinas,
        ];
        if (! $hideFinancials) {
            $terminPayload['nilai_tagihan'] = (float) $termin->nilai_tagihan;
            $terminPayload['estimasi_kerugian'] = (float) $termin->estimasi_kerugian;
        }

        $peringatan = $this->peringatanBerkas($termin);
        if ($hideFinancials && is_array($peringatan)) {
            unset($peringatan['kerugian_per_hari'], $peringatan['estimasi_kerugian']);
        }

        return [
            'termin' => $terminPayload,
            'dokumen_wajib' => $items,
            'ringkasan' => $this->ringkasanChecklist($termin),
            'peringatan' => $peringatan,
        ];
    }

    public function uploadDokumen(
        Termin $termin,
        string $jenisDokumen,
        ?UploadedFile $file,
        ?int $idProgres = null,
        ?string $fotoPath = null
    ): DokumenTermin {
        $this->pastikanBelumDiajukan($termin);

        $persistentFiles = app(PersistentFileService::class);
        $path = $file
            ? $persistentFiles->storeUploadedFile($file, 'dokumen-termin')
            : $this->salinFotoDariProgres($termin, $jenisDokumen, $idProgres, $fotoPath);

        $dokumen = DB::transaction(function () use ($termin, $jenisDokumen, $path, $persistentFiles) {
            $lama = DokumenTermin::where('id_termin', $termin->id_termin)
                ->where('jenis_dokumen', $jenisDokumen)
                ->first();

            if ($lama) {
                // Ganti berkas: hapus file lama, verifikasi diulang dari awal.
                $persistentFiles->delete($lama->path_file);
                $lama->update([
                    'path_file' => $path,
                    'status_verifikasi' => false,
                    'catatan_revisi' => null,
                ]);

                return $lama;
            }

            return DokumenTermin::create([
                'id_termin' => $termin->id_termin,
                'jenis_dokumen' => $jenisDokumen,
                'path_file' => $path,
                'status_verifikasi' => false,
            ]);
        });

        $this->sinkronkanKesiapan($termin);

        return $dokumen->refresh();
    }

    /**
     * Menyalin foto dari laporan progres fisik proyek yang sama menjadi berkas termin tersendiri.
     */
    protected function salinFotoDariProgres(
        Termin $termin,
        string $jenisDokumen,
        ?int $idProgres,
        ?string $fotoPath
    ): string {
        if ($jenisDokumen !== 'foto_progres') {
            throw ValidationException::withMessages([
                'jenis_dokumen' => ['Pemilihan foto dari progres fisik hanya berlaku untuk dokumen foto progres.'],
            ]);
        }

        if (! $idProgres) {
            throw ValidationException::withMessages([
                'file_dokumen' => ['File dokumen wajib diunggah atau pilih foto dari Progres Fisik.'],
            ]);
        }

        $progres = ProgresFisik::find($idProgres);
        if (! $progres || (int) $progres->id_proyek !== (int) $termin->id_proyek) {
            throw ValidationException::withMessages([
                'id_progres' => ['Laporan progres fisik tidak ditemukan pada proyek ini.'],
            ]);
        }

        $available = collect($progres->foto_paths ?? [])
            ->when($progres->path_foto, fn ($col) => $col->prepend($progres->path_foto))
            ->filter(fn ($p) => is_string($p) && trim($p) !== '')
            ->unique()
            ->values()
            ->all();

        if ($available === []) {
            throw ValidationException::withMessages([
                'id_progres' => ['Laporan progres fisik ini belum memiliki foto dokumentasi.'],
            ]);
        }

        $persistentFiles = app(PersistentFileService::class);
        $selectedPath = $fotoPath ?: $available[0];
        if (! in_array($selectedPath, $available, true) || ! $persistentFiles->ensureLocal($selectedPath)) {
            throw ValidationException::withMessages([
                'foto_path' => ['Foto progres fisik tidak ditemukan di penyimpanan.'],
            ]);
        }

        $ext = pathinfo($selectedPath, PATHINFO_EXTENSION) ?: 'jpg';
        $targetPath = 'dokumen-termin/'.Str::uuid().'.'.$ext;
        $persistentFiles->copyFromPublic($selectedPath, $targetPath);

        return $targetPath;
    }

    /**
     * Memberi/mencabut tanda centang verifikasi pada satu dokumen.
     */
    public function verifikasiDokumen(Termin $termin, DokumenTermin $dokumen, bool $terverifikasi, ?string $catatanRevisi): DokumenTermin
    {
        $this->pastikanBelumDiajukan($termin);

        $dokumen->update([
            'status_verifikasi' => $terverifikasi,
            'catatan_revisi' => $terverifikasi ? null : $catatanRevisi,
        ]);

        $this->sinkronkanKesiapan($termin);

        return $dokumen->refresh();
    }

    /**
     * Menyelaraskan status_penagihan dengan kelengkapan checklist:
     * lengkap & terverifikasi -> 'Siap serah'; sebaliknya -> 'Belum siap'.
     * Tidak menyentuh termin yang sudah 'Diajukan ke Dinas' atau 'SP2D cair'.
     */
    public function sinkronkanKesiapan(Termin $termin): Termin
    {
        $termin->refresh();

        if (! in_array($termin->status_penagihan, [Termin::STATUS_BELUM_SIAP, Termin::STATUS_SIAP_SERAH], true)) {
            return $termin;
        }

        $statusBaru = $this->checklistLengkap($termin)
            ? Termin::STATUS_SIAP_SERAH
            : Termin::STATUS_BELUM_SIAP;

        if ($statusBaru !== $termin->status_penagihan) {
            $termin->update(['status_penagihan' => $statusBaru]);
        }

        return $termin;
    }

    /**
     * Seluruh dokumen wajib sudah diunggah DAN terverifikasi.
     */
    public function checklistLengkap(Termin $termin): bool
    {
        $wajib = array_keys(config('pantera.dokumen_termin_wajib'));
        $verified = $termin->dokumenTermin()
            ->whereIn('jenis_dokumen', $wajib)
            ->where('status_verifikasi', true)
            ->pluck('jenis_dokumen')
            ->unique();

        return $verified->count() === count($wajib);
    }

    protected function ringkasanChecklist(Termin $termin): array
    {
        $wajib = array_keys(config('pantera.dokumen_termin_wajib'));
        $dokumen = $termin->relationLoaded('dokumenTermin')
            ? $termin->dokumenTermin
            : $termin->dokumenTermin()->get();
        $dokumen = $dokumen->whereIn('jenis_dokumen', $wajib);

        $total = count($wajib);
        $terverifikasi = $dokumen->where('status_verifikasi', true)->pluck('jenis_dokumen')->unique()->count();

        return [
            'total' => $total,
            'diunggah' => $dokumen->pluck('jenis_dokumen')->unique()->count(),
            'terverifikasi' => $terverifikasi,
            'persen' => round($terverifikasi / $total * 100, 2),
            'lengkap' => $terverifikasi === $total,
        ];
    }

    //  * Peringatan kritis jika berkas belum lengkap menjelang tenggat (UC-10 A1).
    protected function peringatanBerkas(Termin $termin): ?array
    {
        if (! in_array($termin->status_penagihan, [Termin::STATUS_BELUM_SIAP, Termin::STATUS_SIAP_SERAH], true)) {
            return null;
        }
        if ($this->checklistLengkap($termin)) {
            return null;
        }

        $hariKeTenggat = $this->earlyWarningService->selisihHari(now(), Tanggal::carbon($termin->tenggat_waktu));

        if ($hariKeTenggat > (int) config('pantera.checklist.ambang_hari_peringatan')) {
            return null;
        }

        // Hari penundaan: prediksi early warning (jika ini termin berjalan) atau hari yang sudah terlewat.
        $ew = $this->earlyWarningService->evaluate(Proyek::findOrFail($termin->id_proyek));
        $hariTunda = ($ew['termin_berjalan']['id_termin'] ?? null) === $termin->id_termin
            ? $ew['prediksi']['estimasi_hari_terlambat']
            : 0;
        $hariTunda = max($hariTunda, max(0, -$hariKeTenggat));

        $perHari = $this->earlyWarningService->kerugianPerHari($termin);

        return [
            'level' => $hariKeTenggat < 0 ? 'Kritis' : 'Waspada',
            'hari_ke_tenggat' => $hariKeTenggat,
            'kerugian_per_hari' => round($perHari, 2),
            'estimasi_hari_tertunda' => $hariTunda,
            'estimasi_kerugian' => round($perHari * $hariTunda, 2),
            'pesan' => $hariKeTenggat < 0
                ? 'Tenggat termin sudah terlewat dan berkas belum lengkap.'
                : "Tenggat {$hariKeTenggat} hari lagi, berkas belum lengkap.",
        ];
    }

    protected function pastikanBelumDiajukan(Termin $termin): void
    {
        $proyek = Proyek::find($termin->id_proyek);
        if ($proyek && $proyek->isClosed()) {
            throw ValidationException::withMessages([
                'status_proyek' => "Proyek berstatus {$proyek->status_proyek} bersifat baca-saja sehingga dokumen termin tidak dapat diubah.",
            ]);
        }

        if (in_array($termin->status_penagihan, [Termin::STATUS_DIAJUKAN, Termin::STATUS_SP2D_CAIR], true)) {
            throw ValidationException::withMessages([
                'status_penagihan' => 'Dokumen tidak dapat diubah karena termin berstatus '.$termin->status_penagihan.'.',
            ]);
        }
    }
}

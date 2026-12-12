<?php

namespace App\Services;

use App\Models\KendalaLapangan;
use App\Models\ProgresFisik;
use App\Models\Proyek;
use App\Support\Tanggal;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class KendalaService
{
    public function __construct(
        protected EarlyWarningService $earlyWarningService
    ) {}

    /**
     * Mencatat kendala proyek langsung tanpa mewajibkan progres fisik lebih dahulu (foto opsional).
     *
     * @param  array<string, mixed>  $data
     * @param  array<int, UploadedFile>  $fotos
     * @return array<string, mixed>
     */
    public function create(
        Proyek $proyek,
        array $data,
        ?UploadedFile $foto = null,
        array $fotos = [],
        ?string $defaultPenanggungJawab = null
    ): array {
        if ($proyek->isClosed()) {
            throw ValidationException::withMessages([
                'status_proyek' => "Proyek berstatus {$proyek->status_proyek} tidak dapat menerima laporan kendala baru.",
            ]);
        }

        $progres = null;
        if (! empty($data['id_progres'])) {
            $progres = ProgresFisik::where('id_proyek', $proyek->id_proyek)->find($data['id_progres']);
            if (! $progres) {
                throw ValidationException::withMessages([
                    'id_progres' => 'Laporan progres tidak ditemukan pada proyek ini.',
                ]);
            }
        } else {
            $progres = ProgresFisik::where('id_proyek', $proyek->id_proyek)
                ->orderByDesc('tanggal_lapor')
                ->orderByDesc('id_progres')
                ->first();
        }

        $uploadedFiles = [];
        if ($foto instanceof UploadedFile) {
            $uploadedFiles[] = $foto;
        }
        foreach ($fotos as $extra) {
            if ($extra instanceof UploadedFile) {
                $uploadedFiles[] = $extra;
            }
        }

        $penanggungJawab = trim((string) ($data['penanggung_jawab'] ?? ''));
        if ($penanggungJawab === '') {
            $pembuatNama = $proyek->pembuat?->nama;
            $penanggungJawab = $defaultPenanggungJawab ?? $pembuatNama ?? 'Project Manager';
        }

        $kendala = DB::transaction(function () use ($proyek, $progres, $data, $uploadedFiles, $penanggungJawab) {
            $storedPaths = [];
            $persistentFiles = app(PersistentFileService::class);
            foreach ($uploadedFiles as $file) {
                $path = $persistentFiles->storeUploadedFile($file, 'kendala');
                if (is_string($path) && $path !== '') {
                    $storedPaths[] = $path;
                }
            }

            return KendalaLapangan::create([
                'id_proyek' => $proyek->id_proyek,
                'id_progres' => $progres?->id_progres,
                'judul_kendala' => trim((string) $data['judul_kendala']),
                'tanggal_kejadian' => $data['tanggal_kejadian'] ?? now()->toDateString(),
                'kategori_kendala' => $data['kategori_kendala'],
                'tingkat_keparahan' => $data['tingkat_keparahan'],
                'deskripsi_kendala' => $data['deskripsi_kendala'],
                'estimasi_hari_tertunda' => $data['estimasi_hari_tertunda'],
                'status_penanganan' => KendalaLapangan::STATUS_AKTIF,
                'penanggung_jawab' => $penanggungJawab,
                'path_foto' => $storedPaths[0] ?? null,
                'foto_paths' => count($storedPaths) > 0 ? $storedPaths : null,
            ]);
        });

        $earlyWarning = $this->earlyWarningService->refresh($proyek);
        if (isset($earlyWarning['termin_berjalan']) && is_array($earlyWarning['termin_berjalan'])) {
            unset($earlyWarning['termin_berjalan']['nilai_tagihan']);
        }
        if (isset($earlyWarning['prediksi']) && is_array($earlyWarning['prediksi'])) {
            unset($earlyWarning['prediksi']['estimasi_kerugian']);
        }

        return [
            'kendala' => $kendala->load('proyek:id_proyek,kode_proyek,nama_proyek'),
            'early_warning' => $earlyWarning,
        ];
    }

    /**
     * Menandai kendala selesai / Resolved.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function resolve(KendalaLapangan $kendala, array $data): array
    {
        if ($kendala->status_penanganan === KendalaLapangan::STATUS_RESOLVED) {
            throw ValidationException::withMessages([
                'status_penanganan' => 'Kendala ini sudah berstatus Resolved.',
            ]);
        }

        $tanggalResolved = Carbon::parse($data['tanggal_resolved'] ?? now()->toDateString())->startOfDay();

        if ($tanggalResolved->lt(Tanggal::carbon($kendala->tanggal_kejadian)->startOfDay())) {
            throw ValidationException::withMessages([
                'tanggal_resolved' => 'Tanggal penyelesaian tidak boleh sebelum tanggal kejadian.',
            ]);
        }

        $proyekId = $kendala->id_proyek
            ?? ($kendala->id_progres ? ProgresFisik::find($kendala->id_progres)?->id_proyek : null);
        $proyek = Proyek::findOrFail((int) $proyekId);

        DB::transaction(function () use ($kendala, $tanggalResolved, $data): void {
            $kendala->update([
                'status_penanganan' => KendalaLapangan::STATUS_RESOLVED,
                'tanggal_resolved' => $tanggalResolved->toDateString(),
                'catatan_penyelesaian' => $data['catatan_penyelesaian'],
            ]);
        });

        $earlyWarning = $this->earlyWarningService->refresh($proyek);
        if (isset($earlyWarning['termin_berjalan']) && is_array($earlyWarning['termin_berjalan'])) {
            unset($earlyWarning['termin_berjalan']['nilai_tagihan']);
        }
        if (isset($earlyWarning['prediksi']) && is_array($earlyWarning['prediksi'])) {
            unset($earlyWarning['prediksi']['estimasi_kerugian']);
        }

        return [
            'kendala' => $kendala->refresh()->load('proyek:id_proyek,kode_proyek,nama_proyek'),
            'early_warning' => $earlyWarning,
        ];
    }

    /**
     * Daftar kendala proyek (terbaru dulu), dapat difilter status penanganan.
     *
     * @return Collection<int, KendalaLapangan>
     */
    public function listForProject(Proyek $proyek, ?string $status = null): Collection
    {
        return KendalaLapangan::with('proyek:id_proyek,kode_proyek,nama_proyek')
            ->where(function ($q) use ($proyek) {
                $q->where('id_proyek', $proyek->id_proyek)
                    ->orWhereIn(
                        'id_progres',
                        ProgresFisik::where('id_proyek', $proyek->id_proyek)->select('id_progres')
                    );
            })
            ->when($status, fn ($q) => $q->where('status_penanganan', $status))
            ->orderByDesc('tanggal_kejadian')
            ->orderByDesc('id_kendala')
            ->get();
    }
}

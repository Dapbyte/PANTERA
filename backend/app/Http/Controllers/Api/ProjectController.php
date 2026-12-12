<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreProyekRequest;
use App\Http\Requests\UpdateProjectFinanceRequest;
use App\Http\Requests\UpdateProyekRequest;
use App\Http\Resources\ProyekPmResource;
use App\Models\Proyek;
use App\Models\User;
use App\Services\ProjectService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ProjectController extends Controller
{
    use ApiResponse;

    public function __construct(
        protected ProjectService $projectService
    ) {}

    /**
     * Katalog daftar proyek; ProjectManager hanya melihat proyek miliknya tanpa field finansial.
     */
    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $keyword = $request->query('q');
        $statusProyek = $request->query('status_proyek');

        $projects = $this->projectService->getProjectList(
            $keyword,
            $statusProyek,
            $user->allowedProyekIds(),
            $user->isProjectManager()
        );

        return $this->successResponse($projects, 'Katalog daftar proyek berhasil dimuat.');
    }

    /**
     * Detail lengkap proyek sesuai otorisasi peran.
     */
    public function show(Request $request, int $id_proyek): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        if (! Proyek::where('id_proyek', $id_proyek)->exists()) {
            return $this->errorResponse('Proyek tidak ditemukan.', 404);
        }

        if (! $user->canAccessProyek($id_proyek)) {
            return $this->errorResponse('Akses ditolak: Anda tidak memiliki akses ke proyek ini.', 403);
        }

        $detail = $this->projectService->getProjectDetail($id_proyek, $user->isProjectManager());

        return $this->successResponse($detail, 'Detail proyek berhasil dimuat.');
    }

    /**
     * ProjectManager membuat proyek baru non-finansial (otomatis Menunggu Data Keuangan).
     */
    public function store(StoreProyekRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $proyek = $this->projectService->createProject(
            $request->validated(),
            (int) $user->id_pengguna
        );

        return $this->successResponse(
            (new ProyekPmResource($proyek))->resolve(),
            'Proyek berhasil dibuat dan menunggu pengisian data keuangan.',
            201
        );
    }

    /**
     * ProjectManager memperbarui data non-finansial proyek miliknya.
     */
    public function update(UpdateProyekRequest $request, int $id_proyek): JsonResponse
    {
        $proyek = Proyek::find($id_proyek);
        if (! $proyek) {
            return $this->errorResponse('Proyek tidak ditemukan.', 404);
        }

        /** @var User $user */
        $user = $request->user();
        if (! $user->canAccessProyek($id_proyek)) {
            return $this->errorResponse('Akses ditolak: Anda hanya dapat mengubah proyek yang Anda kelola.', 403);
        }

        $updated = $this->projectService->updateProject($proyek, $request->validated());

        return $this->successResponse(
            (new ProyekPmResource($updated))->resolve(),
            'Data proyek berhasil diperbarui.'
        );
    }

    /**
     * Keuangan mengisi atau memperbarui nilai kontrak, pagu RAB, dan jadwal termin.
     */
    public function updateFinance(UpdateProjectFinanceRequest $request, int $id_proyek): JsonResponse
    {
        $proyek = Proyek::find($id_proyek);
        if (! $proyek) {
            return $this->errorResponse('Proyek tidak ditemukan.', 404);
        }

        $updated = $this->projectService->updateProjectFinance(
            $proyek,
            $request->validated(),
            $request->user()
        );

        return $this->successResponse($updated, 'Data keuangan proyek berhasil disimpan dan proyek aktif.');
    }

    /**
     * Daftar Project Manager aktif sebagai kandidat Alih PM untuk Direktur.
     */
    public function pmCandidates(): JsonResponse
    {
        $pms = User::where('peran', 'ProjectManager')
            ->where('status_aktif', true)
            ->orderBy('nama')
            ->get(['id_pengguna', 'nama', 'email', 'lokasi_tugas']);

        return $this->successResponse($pms, 'Daftar Project Manager aktif berhasil dimuat.');
    }

    /**
     * Direktur mengalihkan kepemilikan proyek ke Project Manager lain (Alih PM).
     */
    public function assignPm(Request $request, int $id_proyek): JsonResponse
    {
        $proyek = Proyek::find($id_proyek);
        if (! $proyek) {
            return $this->errorResponse('Proyek tidak ditemukan.', 404);
        }

        $validated = $request->validate([
            'id_pm' => ['required', 'integer', 'exists:pengguna,id_pengguna'],
        ], [
            'id_pm.required' => 'Project Manager pengganti wajib dipilih.',
            'id_pm.exists' => 'Akun Project Manager tidak ditemukan.',
        ]);

        $newPm = User::findOrFail((int) $validated['id_pm']);
        $updated = $this->projectService->assignPm($proyek, $newPm);

        return $this->successResponse($updated, 'Kepemilikan proyek berhasil dialihkan ke Project Manager baru.');
    }

    /**
     * Mengalihkan seluruh proyek milik satu Project Manager ke Project Manager lain.
     */
    public function assignAllPm(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'from_pm_id' => ['required', 'integer', 'exists:pengguna,id_pengguna'],
            'to_pm_id' => ['required', 'integer', 'exists:pengguna,id_pengguna', 'different:from_pm_id'],
        ], [
            'from_pm_id.required' => 'Project Manager asal wajib dipilih.',
            'to_pm_id.required' => 'Project Manager pengganti wajib dipilih.',
            'to_pm_id.different' => 'Project Manager pengganti harus berbeda dari Project Manager asal.',
        ]);

        $newPm = User::findOrFail((int) $validated['to_pm_id']);
        if (! $newPm->isProjectManager() || ! $newPm->status_aktif) {
            return $this->errorResponse('Project Manager pengganti harus akun ProjectManager yang aktif.', 422);
        }

        $projects = Proyek::where('id_pembuat', (int) $validated['from_pm_id'])->get();
        if ($projects->isEmpty()) {
            return $this->errorResponse('Tidak ada proyek yang dipegang oleh Project Manager asal.', 422);
        }

        DB::transaction(function () use ($projects, $newPm): void {
            foreach ($projects as $proyek) {
                $this->projectService->assignPm($proyek, $newPm);
            }
        });

        return $this->successResponse(
            ['count' => $projects->count()],
            "Sebanyak {$projects->count()} proyek berhasil dialihkan ke {$newPm->nama}."
        );
    }

    /**
     * ProjectManager menandai proyek aktif menjadi Selesai.
     */
    public function markSelesai(Request $request, int $id_proyek): JsonResponse
    {
        $proyek = Proyek::find($id_proyek);
        if (! $proyek) {
            return $this->errorResponse('Proyek tidak ditemukan.', 404);
        }

        /** @var User $user */
        $user = $request->user();
        if (! $user->canAccessProyek($id_proyek)) {
            return $this->errorResponse('Akses ditolak: Anda tidak memiliki akses ke proyek ini.', 403);
        }

        $updated = $this->projectService->markSelesai($proyek);

        return $this->successResponse(
            (new ProyekPmResource($updated))->resolve(),
            'Proyek berhasil ditandai Selesai.'
        );
    }

    /**
     * ProjectManager pemilik proyek atau Direktur membatalkan proyek dengan alasan wajib.
     */
    public function markDibatalkan(Request $request, int $id_proyek): JsonResponse
    {
        $proyek = Proyek::find($id_proyek);
        if (! $proyek) {
            return $this->errorResponse('Proyek tidak ditemukan.', 404);
        }

        /** @var User $user */
        $user = $request->user();
        if (! $user->canAccessProyek($id_proyek)) {
            return $this->errorResponse('Akses ditolak: Anda tidak memiliki akses ke proyek ini.', 403);
        }

        $validated = $request->validate([
            'alasan_pembatalan' => ['required', 'string', 'min:10', 'max:1000'],
        ], [
            'alasan_pembatalan.required' => 'Alasan pembatalan proyek wajib diisi.',
            'alasan_pembatalan.min' => 'Alasan pembatalan minimal 10 karakter agar terdokumentasi jelas.',
        ]);

        $updated = $this->projectService->markDibatalkan($proyek, $user, (string) $validated['alasan_pembatalan']);
        $payload = $user->isProjectManager()
            ? (new ProyekPmResource($updated))->resolve()
            : array_merge($updated->toArray(), [
                'siap_keuangan' => $updated->isFinanciallyReady(),
                'dibatalkan_oleh_nama' => $updated->dibatalkanOleh?->nama,
            ]);

        return $this->successResponse(
            $payload,
            'Proyek berhasil ditandai Dibatalkan.'
        );
    }

    /**
     * ProjectManager menghapus proyek miliknya yang masih Menunggu Data Keuangan.
     */
    public function destroy(Request $request, int $id_proyek): JsonResponse
    {
        $proyek = Proyek::find($id_proyek);
        if (! $proyek) {
            return $this->errorResponse('Proyek tidak ditemukan.', 404);
        }

        /** @var User $user */
        $user = $request->user();
        if (! $user->canAccessProyek($id_proyek)) {
            return $this->errorResponse('Akses ditolak: Anda tidak memiliki akses ke proyek ini.', 403);
        }

        $this->projectService->deleteProject($proyek);

        return $this->successResponse(null, 'Proyek berhasil dihapus.');
    }
}

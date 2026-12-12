<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Proyek;
use App\Models\User;
use App\Traits\ApiResponse;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class UserController extends Controller
{
    use ApiResponse;

    /**
     * Menampilkan daftar seluruh pengguna (eksklusif Administrator).
     */
    public function index(): JsonResponse
    {
        $users = User::with('proyekDibuat:id_proyek,id_pembuat,kode_proyek,nama_proyek,status_proyek')
            ->latest('id_pengguna')
            ->get();

        return $this->successResponse($users, 'Daftar pengguna berhasil dimuat.');
    }

    /**
     * Mendaftarkan pengguna baru dengan password sementara (eksklusif Administrator).
     */
    public function store(Request $request): JsonResponse
    {
        if ($request->has('email') && is_string($request->input('email'))) {
            $request->merge(['email' => strtolower(trim($request->input('email')))]);
        }

        $validated = $request->validate([
            'nama' => ['required', 'string', 'max:255', 'regex:/\S/'],
            'email' => 'required|email|unique:pengguna,email',
            'password' => 'nullable|string|min:6',
            'peran' => 'required|in:Administrator,Direktur,Keuangan,ProjectManager',
            'status_aktif' => 'sometimes|boolean',
            'lokasi_tugas' => 'nullable|string|max:255',
            'nomor_kontak' => ['nullable', 'string', 'max:20', 'regex:/^(?=(?:.*\d){8,20})[0-9+\-\s()]{8,20}$/'],
            'divisi' => 'nullable|string|max:255',
        ], [
            'nama.required' => 'Nama lengkap wajib diisi.',
            'nama.regex' => 'Nama lengkap tidak boleh hanya berisi spasi.',
            'email.required' => 'Email perusahaan wajib diisi.',
            'email.email' => 'Format email tidak valid.',
            'email.unique' => 'Email sudah terdaftar pada sistem.',
            'peran.required' => 'Peran pengguna wajib dipilih.',
            'peran.in' => 'Peran harus Administrator, Direktur, Keuangan, atau ProjectManager.',
            'nomor_kontak.regex' => 'Nomor kontak harus berupa angka (8-20 digit) dan hanya boleh memuat +, -, spasi, atau tanda kurung.',
            'nomor_kontak.max' => 'Nomor kontak maksimal 20 karakter.',
        ]);

        $validated = $this->normalizeUserFields($validated);

        $plainPassword = ! empty($validated['password'])
            ? (string) $validated['password']
            : Str::password(10, letters: true, numbers: true, symbols: false);

        unset($validated['password']);
        $validated['password_hash'] = Hash::make($plainPassword);
        $validated['must_change_password'] = true;
        $validated['status_aktif'] = $validated['status_aktif'] ?? true;

        $user = User::create($validated);
        $fresh = $user->fresh(['proyekDibuat:id_proyek,id_pembuat,kode_proyek,nama_proyek,status_proyek']) ?? $user;

        $payload = array_merge($fresh->toArray(), [
            'temporary_password' => $plainPassword,
        ]);

        return $this->successResponse($payload, 'Pengguna baru berhasil ditambahkan.', 201);
    }

    /**
     * Memperbarui data, peran, atau status aktif pengguna (eksklusif Administrator).
     */
    public function update(Request $request, int $id_pengguna): JsonResponse
    {
        $user = User::find($id_pengguna);

        if (! $user) {
            return $this->errorResponse('Pengguna tidak ditemukan.', 404);
        }

        if ($request->has('email') && is_string($request->input('email'))) {
            $request->merge(['email' => strtolower(trim($request->input('email')))]);
        }

        $validated = $request->validate([
            'nama' => ['sometimes', 'required', 'string', 'max:255', 'regex:/\S/'],
            'email' => "sometimes|required|email|unique:pengguna,email,{$id_pengguna},id_pengguna",
            'password' => 'nullable|string|min:6',
            'peran' => 'sometimes|required|in:Administrator,Direktur,Keuangan,ProjectManager',
            'status_aktif' => 'sometimes|boolean',
            'lokasi_tugas' => 'nullable|string|max:255',
            'nomor_kontak' => ['nullable', 'string', 'max:20', 'regex:/^(?=(?:.*\d){8,20})[0-9+\-\s()]{8,20}$/'],
            'divisi' => 'nullable|string|max:255',
        ], [
            'nama.required' => 'Nama lengkap wajib diisi.',
            'nama.regex' => 'Nama lengkap tidak boleh hanya berisi spasi.',
            'email.email' => 'Format email tidak valid.',
            'email.unique' => 'Email sudah terdaftar pada sistem.',
            'nomor_kontak.regex' => 'Nomor kontak harus berupa angka (8-20 digit) dan hanya boleh memuat +, -, spasi, atau tanda kurung.',
            'nomor_kontak.max' => 'Nomor kontak maksimal 20 karakter.',
        ]);

        $validated = $this->normalizeUserFields($validated);

        $isSelf = (int) $request->user()->id_pengguna === (int) $user->id_pengguna;

        if ($isSelf && array_key_exists('status_aktif', $validated) && ! $validated['status_aktif']) {
            return $this->errorResponse('Anda tidak dapat menonaktifkan akun Administrator yang sedang digunakan.', 422);
        }

        if ($isSelf && isset($validated['peran']) && $validated['peran'] !== 'Administrator') {
            return $this->errorResponse('Anda tidak dapat mengubah peran akun Administrator yang sedang aktif.', 422);
        }

        $willDemoteOrDisableAdmin = $user->isAdministrator() && $user->status_aktif && (
            (array_key_exists('status_aktif', $validated) && ! $validated['status_aktif'])
            || (isset($validated['peran']) && $validated['peran'] !== 'Administrator')
        );

        if ($willDemoteOrDisableAdmin) {
            $activeAdminCount = User::where('peran', 'Administrator')
                ->where('status_aktif', true)
                ->count();
            if ($activeAdminCount <= 1) {
                return $this->errorResponse('Administrator aktif terakhir tidak boleh dinonaktifkan atau diubah perannya.', 422);
            }
        }

        $willDisableOrChangePm = $user->isProjectManager() && (
            (array_key_exists('status_aktif', $validated) && ! $validated['status_aktif'])
            || (isset($validated['peran']) && $validated['peran'] !== 'ProjectManager')
        );

        if ($willDisableOrChangePm) {
            $hasOpenProjects = Proyek::where('id_pembuat', $user->id_pengguna)
                ->whereNotIn('status_proyek', [Proyek::STATUS_SELESAI, Proyek::STATUS_DIBATALKAN])
                ->exists();
            if ($hasOpenProjects) {
                return $this->errorResponse(
                    'Project Manager masih memegang proyek yang belum selesai. Alihkan proyek aktif melalui fitur Alih PM terlebih dahulu.',
                    422
                );
            }
        }

        $passwordChanged = ! empty($validated['password']);
        if ($passwordChanged) {
            $validated['password_hash'] = Hash::make($validated['password']);
            $validated['must_change_password'] = true;
        }
        unset($validated['password']);

        $shouldRevokeTokens = $passwordChanged
            || (isset($validated['peran']) && $validated['peran'] !== $user->peran)
            || (array_key_exists('status_aktif', $validated) && ! $validated['status_aktif']);

        DB::transaction(function () use ($user, $validated, $shouldRevokeTokens) {
            $user->update($validated);

            if ($user->peran !== 'ProjectManager') {
                $user->proyekAkses()->detach();
            }

            if ($shouldRevokeTokens) {
                $user->tokens()->delete();
            }
        });

        return $this->successResponse(
            $user->fresh(['proyekDibuat:id_proyek,id_pembuat,kode_proyek,nama_proyek,status_proyek']),
            'Data pengguna berhasil diperbarui.'
        );
    }

    /**
     * Menghapus akun pengguna (eksklusif Administrator).
     */
    public function destroy(Request $request, int $id_pengguna): JsonResponse
    {
        $user = User::find($id_pengguna);

        if (! $user) {
            return $this->errorResponse('Pengguna tidak ditemukan.', 404);
        }

        if ((int) $request->user()->id_pengguna === (int) $user->id_pengguna) {
            return $this->errorResponse('Anda tidak dapat menghapus akun yang sedang digunakan.', 422);
        }

        if ($user->isAdministrator() && User::where('peran', 'Administrator')->count() <= 1) {
            return $this->errorResponse('Administrator terakhir tidak boleh dihapus.', 422);
        }

        if ($user->isDirektur()) {
            return $this->errorResponse(
                'Akun Direktur tidak dapat dihapus permanen. Gunakan fitur Nonaktifkan Akun.',
                422,
                ['can_deactivate' => (bool) $user->status_aktif]
            );
        }

        $historyCounts = [
            'proyek' => $user->proyekDibuat()->count(),
            'arsip dokumen' => $user->arsipDicatat()->count(),
            'pengajuan material' => $user->materialDiajukan()->count(),
            'validasi material' => $user->materialDiperiksaKeuangan()->count(),
            'persetujuan material' => $user->materialDisetujuiDirektur()->count(),
            'laporan progres' => $user->progresDilaporkan()->count(),
            'transaksi pembelian' => $user->transaksiPembelian()->count(),
            'fasilitas kredit' => $user->fasilitasKredit()->count(),
            'riwayat revisi material' => $user->riwayatRevisiMaterial()->count(),
        ];

        $nonZeroHistory = [];
        foreach ($historyCounts as $label => $count) {
            if ($count > 0) {
                $nonZeroHistory[] = "{$count} {$label}";
            }
        }

        if ($nonZeroHistory !== []) {
            $summary = implode(', ', $nonZeroHistory);

            return $this->errorResponse(
                "Akun {$user->nama} tidak dapat dihapus permanen karena masih tercatat pada riwayat sistem ({$summary}). Gunakan fitur Nonaktifkan Akun untuk mencabut akses login tanpa menghapus jejak audit.",
                422,
                [
                    'reasons' => $nonZeroHistory,
                    'can_deactivate' => (bool) $user->status_aktif,
                ]
            );
        }

        try {
            DB::transaction(function () use ($user) {
                $user->tokens()->delete();
                $user->proyekAkses()->detach();
                $user->notifikasiBaca()->delete();
                $user->delete();
            });
        } catch (QueryException) {
            return $this->errorResponse(
                "Akun {$user->nama} masih terhubung dengan data operasional di database sehingga tidak dapat dihapus permanen. Gunakan fitur Nonaktifkan Akun.",
                422,
                ['can_deactivate' => (bool) $user->status_aktif]
            );
        }

        return $this->successResponse(null, 'Akun pengguna berhasil dihapus.');
    }

    /**
     * Normalisasi spasi dan format email/kontak sebelum disimpan.
     *
     * @param  array<string, mixed>  $validated
     * @return array<string, mixed>
     */
    private function normalizeUserFields(array $validated): array
    {
        if (isset($validated['nama'])) {
            $validated['nama'] = trim((string) $validated['nama']);
        }
        if (isset($validated['email'])) {
            $validated['email'] = strtolower(trim((string) $validated['email']));
        }
        foreach (['lokasi_tugas', 'divisi', 'nomor_kontak'] as $opt) {
            if (array_key_exists($opt, $validated)) {
                $trimmed = trim((string) ($validated[$opt] ?? ''));
                $validated[$opt] = $trimmed === '' ? null : $trimmed;
            }
        }

        return $validated;
    }
}

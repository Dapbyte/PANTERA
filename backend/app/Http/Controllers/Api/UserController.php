<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Proyek;
use App\Models\User;
use App\Traits\ApiResponse;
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
        $users = User::with('proyekDibuat:id_proyek,kode_proyek,nama_proyek,status_proyek')
            ->latest('id_pengguna')
            ->get();

        return $this->successResponse($users, 'Daftar pengguna berhasil dimuat.');
    }

    /**
     * Mendaftarkan pengguna baru dengan password sementara (eksklusif Administrator).
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'nama' => 'required|string|max:255',
            'email' => 'required|email|unique:pengguna,email',
            'password' => 'nullable|string|min:6',
            'peran' => 'required|in:Administrator,Direktur,Keuangan,ProjectManager',
            'status_aktif' => 'sometimes|boolean',
            'lokasi_tugas' => 'nullable|string|max:255',
            'nomor_kontak' => 'nullable|string|max:50',
            'divisi' => 'nullable|string|max:255',
        ], [
            'nama.required' => 'Nama lengkap wajib diisi.',
            'email.required' => 'Email perusahaan wajib diisi.',
            'email.email' => 'Format email tidak valid.',
            'email.unique' => 'Email sudah terdaftar pada sistem.',
            'peran.required' => 'Peran pengguna wajib dipilih.',
            'peran.in' => 'Peran harus Administrator, Direktur, Keuangan, atau ProjectManager.',
        ]);

        $plainPassword = ! empty($validated['password'])
            ? (string) $validated['password']
            : Str::password(10, letters: true, numbers: true, symbols: false);

        unset($validated['password']);
        $validated['password_hash'] = Hash::make($plainPassword);
        $validated['must_change_password'] = true;
        $validated['status_aktif'] = $validated['status_aktif'] ?? true;

        $user = User::create($validated);
        $fresh = $user->fresh(['proyekDibuat:id_proyek,kode_proyek,nama_proyek,status_proyek']) ?? $user;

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

        $validated = $request->validate([
            'nama' => 'sometimes|required|string|max:255',
            'email' => "sometimes|required|email|unique:pengguna,email,{$id_pengguna},id_pengguna",
            'password' => 'nullable|string|min:6',
            'peran' => 'sometimes|required|in:Administrator,Direktur,Keuangan,ProjectManager',
            'status_aktif' => 'sometimes|boolean',
            'lokasi_tugas' => 'nullable|string|max:255',
            'nomor_kontak' => 'nullable|string|max:50',
            'divisi' => 'nullable|string|max:255',
        ]);

        $isSelf = (int) $request->user()->id_pengguna === (int) $user->id_pengguna;

        if ($isSelf && array_key_exists('status_aktif', $validated) && ! $validated['status_aktif']) {
            return $this->errorResponse('Anda tidak dapat menonaktifkan akun Administrator yang sedang digunakan.', 422);
        }

        if ($isSelf && isset($validated['peran']) && $validated['peran'] !== 'Administrator') {
            return $this->errorResponse('Anda tidak dapat mengubah peran akun Administrator yang sedang aktif.', 422);
        }

        $willDemoteOrDisableAdmin = $user->isAdministrator() && (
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
                ->where('status_proyek', '!=', Proyek::STATUS_SELESAI)
                ->exists();
            if ($hasOpenProjects) {
                return $this->errorResponse(
                    'Project Manager masih memegang proyek yang belum selesai. Minta Direktur mengalihkan proyek (Alih PM) terlebih dahulu.',
                    422
                );
            }
        }

        if (! empty($validated['password'])) {
            $validated['password_hash'] = Hash::make($validated['password']);
            $validated['must_change_password'] = true;
        }
        unset($validated['password']);

        $roleOrStatusChanged = (isset($validated['peran']) && $validated['peran'] !== $user->peran)
            || (array_key_exists('status_aktif', $validated) && ! $validated['status_aktif']);

        DB::transaction(function () use ($user, $validated, $roleOrStatusChanged) {
            $user->update($validated);

            if ($user->peran !== 'ProjectManager') {
                $user->proyekAkses()->detach();
            }

            if ($roleOrStatusChanged) {
                $user->tokens()->delete();
            }
        });

        return $this->successResponse(
            $user->fresh(['proyekDibuat:id_proyek,kode_proyek,nama_proyek,status_proyek']),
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

        $hasHistory = $user->proyekDibuat()->exists()
            || $user->materialDiajukan()->exists()
            || $user->arsipDicatat()->exists()
            || $user->progresDilaporkan()->exists();

        if ($hasHistory) {
            return $this->errorResponse(
                'Akun ini memiliki riwayat data proyek/arsip/pengajuan. Gunakan fitur Nonaktifkan setelah proyek aktif dialihkan.',
                422
            );
        }

        DB::transaction(function () use ($user) {
            $user->tokens()->delete();
            $user->proyekAkses()->detach();
            $user->notifikasiBaca()->delete();
            $user->delete();
        });

        return $this->successResponse(null, 'Akun pengguna berhasil dihapus.');
    }
}

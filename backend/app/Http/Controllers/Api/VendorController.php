<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Vendor;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

class VendorController extends Controller
{
    use ApiResponse;

    private const CACHE_KEY = 'vendors.list.v2';

    /**
     * Daftar vendor material konstruksi.
     */
    public function index(): JsonResponse
    {
        $vendors = Cache::remember(
            self::CACHE_KEY,
            now()->addHours(6),
            fn (): array => array_values(
                Vendor::query()
                    ->orderBy('nama_vendor')
                    ->get(['id_vendor', 'nama_vendor', 'kontak', 'catatan', 'created_at', 'updated_at'])
                    ->toArray()
            )
        );

        return $this->successResponse($vendors, 'Daftar vendor berhasil dimuat.');
    }

    /**
     * Menambahkan vendor baru ke daftar master. Khusus Keuangan.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'nama_vendor' => ['required', 'string', 'max:150', 'unique:vendors,nama_vendor'],
            'kontak' => ['nullable', 'string', 'max:255'],
            'catatan' => ['nullable', 'string', 'max:500'],
        ], [
            'nama_vendor.required' => 'Nama vendor wajib diisi.',
            'nama_vendor.unique' => 'Nama vendor sudah terdaftar.',
        ]);

        $vendor = Vendor::query()->create([
            'nama_vendor' => trim((string) $validated['nama_vendor']),
            'kontak' => isset($validated['kontak']) && trim((string) $validated['kontak']) !== '' ? trim((string) $validated['kontak']) : null,
            'catatan' => isset($validated['catatan']) && trim((string) $validated['catatan']) !== '' ? trim((string) $validated['catatan']) : null,
        ]);

        Cache::forget(self::CACHE_KEY);
        Cache::forget('vendors.list');

        return $this->successResponse($vendor, 'Vendor berhasil ditambahkan.', 201);
    }
}

<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Menyimpan salinan berkas unggahan ke disk lokal dan database (stored_files)
 * agar berkas tidak hilang saat container produksi restart atau sleep.
 */
class PersistentFileService
{
    /**
     * Simpan UploadedFile ke folder target pada disk public dan database.
     */
    public function storeUploadedFile(UploadedFile $file, string $directory): string
    {
        $path = $file->store($directory, 'public');
        $raw = Storage::disk('public')->get($path);
        if (is_string($raw)) {
            $this->persistBinary($path, $raw, $file->getMimeType() ?: 'application/octet-stream');
        }

        return $path;
    }

    /**
     * Salin berkas yang sudah ada di disk public ke path tujuan dan simpan cadangan di database.
     */
    public function copyFromPublic(string $sourcePath, string $targetPath): bool
    {
        if (! $this->ensureLocal($sourcePath)) {
            return false;
        }

        if (! Storage::disk('public')->copy($sourcePath, $targetPath)) {
            return false;
        }

        $raw = Storage::disk('public')->get($targetPath);
        $mime = Storage::disk('public')->mimeType($targetPath) ?: 'application/octet-stream';
        $this->persistBinary($targetPath, $raw, $mime);

        return true;
    }

    /**
     * Pastikan berkas tersedia di disk public; pulihkan dari database jika hilang.
     */
    public function ensureLocal(?string $path): bool
    {
        if (! $path) {
            return false;
        }

        $disk = Storage::disk('public');
        if ($disk->exists($path)) {
            return true;
        }

        $record = DB::table('stored_files')->where('path', $path)->first(['content_base64']);
        if (! $record || empty($record->content_base64)) {
            return false;
        }

        $decoded = base64_decode((string) $record->content_base64, true);
        if ($decoded === false) {
            return false;
        }

        return $disk->put($path, $decoded);
    }

    /**
     * Hapus berkas dari disk public dan cadangan database.
     */
    public function delete(?string $path): void
    {
        if (! $path) {
            return;
        }

        if (Storage::disk('public')->exists($path)) {
            Storage::disk('public')->delete($path);
        }

        DB::table('stored_files')->where('path', $path)->delete();
    }

    private function persistBinary(string $path, string $rawBytes, string $mimeType): void
    {
        $now = now();
        DB::table('stored_files')->updateOrInsert(
            ['path' => $path],
            [
                'mime_type' => $mimeType,
                'size_bytes' => strlen($rawBytes),
                'content_base64' => base64_encode($rawBytes),
                'updated_at' => $now,
                'created_at' => $now,
            ]
        );
    }
}

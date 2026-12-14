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
     * Berkas di atas 10 MB otomatis dikompres di server sebelum disimpan.
     */
    public function storeUploadedFile(UploadedFile $file, string $directory): string
    {
        $path = $file->store($directory, 'public');
        $disk = Storage::disk('public');
        $absolutePath = $disk->path($path);
        $mime = $file->getMimeType() ?: 'application/octet-stream';

        $this->compressIfLarge($absolutePath, $mime);

        $raw = $disk->get($path);
        if (is_string($raw)) {
            $this->persistBinary($path, $raw, $mime);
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

    private function compressIfLarge(string $absolutePath, string $mimeType): void
    {
        // TiDB Cloud Serverless membatasi ukuran entri baris 6 MB;
        // base64 dari 4 MB biner ~5,3 MB sehingga aman tersimpan di stored_files.
        $thresholdBytes = 4 * 1024 * 1024;
        if (! is_file($absolutePath) || (filesize($absolutePath) ?: 0) <= $thresholdBytes) {
            return;
        }

        $ext = strtolower(pathinfo($absolutePath, PATHINFO_EXTENSION));
        if ($ext === 'pdf' || $mimeType === 'application/pdf') {
            $this->compressPdf($absolutePath, $thresholdBytes);

            return;
        }

        if (in_array($ext, ['jpg', 'jpeg', 'png'], true) || str_starts_with($mimeType, 'image/')) {
            $this->compressImage($absolutePath, $ext);
        }
    }

    private function compressPdf(string $absolutePath, int $targetBytes): void
    {
        $gsBin = trim((string) @shell_exec('command -v gs 2>/dev/null'));
        if ($gsBin === '') {
            return;
        }

        foreach (['/ebook', '/screen'] as $preset) {
            $tmpPath = $absolutePath.'.compressed.pdf';
            $cmd = sprintf(
                '%s -sDEVICE=pdfwrite -dCompatibilityLevel=1.4 -dPDFSETTINGS=%s -dNOPAUSE -dQUIET -dBATCH -sOutputFile=%s %s 2>/dev/null',
                escapeshellcmd($gsBin),
                $preset,
                escapeshellarg($tmpPath),
                escapeshellarg($absolutePath)
            );
            @exec($cmd, $out, $code);

            if ($code === 0 && is_file($tmpPath)) {
                $origSize = filesize($absolutePath) ?: 0;
                $newSize = filesize($tmpPath) ?: 0;
                if ($newSize > 0 && $newSize < $origSize) {
                    @rename($tmpPath, $absolutePath);
                    if ($newSize <= $targetBytes) {
                        return;
                    }
                } else {
                    @unlink($tmpPath);
                }
            } elseif (is_file($tmpPath)) {
                @unlink($tmpPath);
            }
        }
    }

    private function compressImage(string $absolutePath, string $ext): void
    {
        if (! function_exists('imagecreatefromstring') || ! function_exists('imagejpeg')) {
            return;
        }

        $raw = @file_get_contents($absolutePath);
        if (! is_string($raw) || $raw === '') {
            return;
        }

        $src = @imagecreatefromstring($raw);
        if (! $src) {
            return;
        }

        $width = imagesx($src);
        $height = imagesy($src);
        $maxDim = 2400;
        $target = $src;

        if ($width > $maxDim || $height > $maxDim) {
            $ratio = min($maxDim / $width, $maxDim / $height);
            $newW = max(1, (int) round($width * $ratio));
            $newH = max(1, (int) round($height * $ratio));
            $resized = imagecreatetruecolor($newW, $newH);
            if ($resized) {
                imagecopyresampled($resized, $src, 0, 0, 0, 0, $newW, $newH, $width, $height);
                $target = $resized;
            }
        }

        $tmpPath = $absolutePath.'.tmp';
        if ($ext === 'png' && function_exists('imagepng')) {
            @imagepng($target, $tmpPath, 9);
        } else {
            @imagejpeg($target, $tmpPath, 80);
        }

        if ($target !== $src) {
            imagedestroy($target);
        }
        imagedestroy($src);

        if (is_file($tmpPath)) {
            $origSize = filesize($absolutePath) ?: 0;
            $newSize = filesize($tmpPath) ?: 0;
            if ($newSize > 0 && $newSize < $origSize) {
                @rename($tmpPath, $absolutePath);

                return;
            }
            @unlink($tmpPath);
        }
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

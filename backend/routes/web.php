<?php

use App\Services\PersistentFileService;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;

Route::get('/storage/{path}', function (string $path, PersistentFileService $files) {
    $normalized = ltrim($path, '/');
    if ($normalized === '' || str_contains($normalized, '..') || ! $files->ensureLocal($normalized)) {
        abort(404);
    }

    return response()->file(Storage::disk('public')->path($normalized));
})->where('path', '.*');

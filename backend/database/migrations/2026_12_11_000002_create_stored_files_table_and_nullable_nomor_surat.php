<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stored_files', function (Blueprint $table) {
            $table->bigIncrements('id');
            $table->string('path', 500)->unique();
            $table->string('mime_type', 150)->nullable();
            $table->unsignedBigInteger('size_bytes')->default(0);
            $table->longText('content_base64');
            $table->timestamps();
        });

        // Jadikan nomor_surat opsional pada arsip_dokumen
        if (DB::getDriverName() === 'sqlite') {
            Schema::table('arsip_dokumen', function (Blueprint $table) {
                $table->string('nomor_surat')->nullable()->change();
            });
        } else {
            DB::statement('ALTER TABLE arsip_dokumen MODIFY nomor_surat VARCHAR(255) NULL');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('stored_files');

        if (DB::getDriverName() === 'sqlite') {
            Schema::table('arsip_dokumen', function (Blueprint $table) {
                $table->string('nomor_surat')->nullable(false)->change();
            });
        } else {
            DB::table('arsip_dokumen')->whereNull('nomor_surat')->update(['nomor_surat' => '-']);
            DB::statement('ALTER TABLE arsip_dokumen MODIFY nomor_surat VARCHAR(255) NOT NULL');
        }
    }
};

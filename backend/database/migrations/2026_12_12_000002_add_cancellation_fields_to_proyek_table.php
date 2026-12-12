<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('proyek', function (Blueprint $table) {
            $table->text('alasan_pembatalan')->nullable()->after('status_proyek');
            $table->timestamp('dibatalkan_pada')->nullable()->after('alasan_pembatalan');
            $table->unsignedBigInteger('dibatalkan_oleh')->nullable()->after('dibatalkan_pada');

            $table->foreign('dibatalkan_oleh')
                ->references('id_pengguna')
                ->on('pengguna')
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('proyek', function (Blueprint $table) {
            $table->dropForeign(['dibatalkan_oleh']);
            $table->dropColumn(['alasan_pembatalan', 'dibatalkan_pada', 'dibatalkan_oleh']);
        });
    }
};

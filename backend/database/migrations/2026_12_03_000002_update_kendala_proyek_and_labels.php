<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('kendala_lapangan', function (Blueprint $table) {
            $table->unsignedBigInteger('id_proyek')->nullable()->after('id_progres');
            $table->string('judul_kendala')->nullable()->after('id_proyek');
            $table->string('penanggung_jawab')->nullable()->after('status_penanganan');
        });

        Schema::table('kendala_lapangan', function (Blueprint $table) {
            $table->index('id_proyek');
        });

        DB::statement(
            'UPDATE kendala_lapangan SET id_proyek = ('
            .'SELECT p.id_proyek FROM progres_fisik p '
            .'WHERE p.id_progres = kendala_lapangan.id_progres'
            .') WHERE id_proyek IS NULL AND id_progres IS NOT NULL'
        );

        Schema::table('kendala_lapangan', function (Blueprint $table) {
            $table->unsignedBigInteger('id_progres')->nullable()->change();
        });

        if (DB::getDriverName() !== 'sqlite') {
            Schema::table('kendala_lapangan', function (Blueprint $table) {
                $table->foreign('id_proyek')
                    ->references('id_proyek')
                    ->on('proyek')
                    ->cascadeOnDelete();
            });
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'sqlite') {
            Schema::table('kendala_lapangan', function (Blueprint $table) {
                $table->dropForeign(['id_proyek']);
            });
        }

        Schema::table('kendala_lapangan', function (Blueprint $table) {
            $table->dropIndex(['id_proyek']);
            $table->dropColumn(['id_proyek', 'judul_kendala', 'penanggung_jawab']);
        });
    }
};

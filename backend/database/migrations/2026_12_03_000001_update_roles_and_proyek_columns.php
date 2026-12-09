<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Lepaskan enum constraint terlebih dahulu sebelum mengonversi nilai peran
        Schema::table('pengguna', function (Blueprint $table) {
            $table->string('peran', 50)->change();
        });

        DB::table('pengguna')->where('peran', 'AdminLapangan')->update(['peran' => 'ProjectManager']);
        DB::table('pengguna')->where('peran', 'SekretarisKeuangan')->update(['peran' => 'Keuangan']);

        // 2. Buat nilai_kontrak nullable (null = belum diisi Keuangan) dan tambah atribut non-finansial proyek
        Schema::table('proyek', function (Blueprint $table) {
            $table->decimal('nilai_kontrak', 18, 2)->nullable()->change();
        });

        Schema::table('proyek', function (Blueprint $table) {
            $table->string('lokasi')->nullable()->after('dinas_pemberi_kerja');
            $table->decimal('latitude', 10, 7)->nullable()->after('lokasi');
            $table->decimal('longitude', 10, 7)->nullable()->after('latitude');
            $table->text('deskripsi')->nullable()->after('longitude');
        });

        // 3. Backfill kepemilikan proyek legacy yang sebelumnya dibuat Direktur ke PM terkait pada pivot
        $direkturIds = DB::table('pengguna')->where('peran', 'Direktur')->pluck('id_pengguna')->all();
        if (! empty($direkturIds)) {
            $legacyProyeks = DB::table('proyek')->whereIn('id_pembuat', $direkturIds)->get(['id_proyek']);
            foreach ($legacyProyeks as $proj) {
                $assignedPmId = DB::table('proyek_pengguna')
                    ->join('pengguna', 'pengguna.id_pengguna', '=', 'proyek_pengguna.id_pengguna')
                    ->where('proyek_pengguna.id_proyek', $proj->id_proyek)
                    ->where('pengguna.peran', 'ProjectManager')
                    ->value('pengguna.id_pengguna');
                if ($assignedPmId !== null) {
                    DB::table('proyek')
                        ->where('id_proyek', $proj->id_proyek)
                        ->update(['id_pembuat' => $assignedPmId]);
                }
            }
        }
    }

    public function down(): void
    {
        Schema::table('proyek', function (Blueprint $table) {
            $table->dropColumn(['lokasi', 'latitude', 'longitude', 'deskripsi']);
        });

        DB::table('proyek')->whereNull('nilai_kontrak')->update(['nilai_kontrak' => 0]);
        Schema::table('proyek', function (Blueprint $table) {
            $table->decimal('nilai_kontrak', 18, 2)->nullable(false)->change();
        });

        DB::table('pengguna')->where('peran', 'ProjectManager')->update(['peran' => 'AdminLapangan']);
        DB::table('pengguna')->where('peran', 'Keuangan')->update(['peran' => 'SekretarisKeuangan']);
    }
};

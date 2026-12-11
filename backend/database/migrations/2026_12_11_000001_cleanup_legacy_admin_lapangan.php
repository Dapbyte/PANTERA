<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('pengguna')->where('peran', 'AdminLapangan')->update(['peran' => 'ProjectManager']);
        DB::table('pengguna')->where('peran', 'SekretarisKeuangan')->update(['peran' => 'Keuangan']);

        $legacyUser = DB::table('pengguna')->where('email', 'lapangan@pantera.id')->first();
        if (! $legacyUser) {
            return;
        }

        $pmUser = DB::table('pengguna')->where('email', 'pm@pantera.id')->first();
        if (! $pmUser) {
            DB::table('pengguna')
                ->where('id_pengguna', $legacyUser->id_pengguna)
                ->update([
                    'email' => 'pm@pantera.id',
                    'peran' => 'ProjectManager',
                ]);

            return;
        }

        $oldId = (int) $legacyUser->id_pengguna;
        $newId = (int) $pmUser->id_pengguna;

        DB::transaction(function () use ($oldId, $newId): void {
            DB::table('proyek')->where('id_pembuat', $oldId)->update(['id_pembuat' => $newId]);
            DB::table('arsip_dokumen')->where('id_pencatat', $oldId)->update(['id_pencatat' => $newId]);
            DB::table('request_material')->where('id_pengaju', $oldId)->update(['id_pengaju' => $newId]);
            DB::table('progres_fisik')->where('id_pelapor', $oldId)->update(['id_pelapor' => $newId]);
            DB::table('transaksi_pembelian')->where('id_direktur', $oldId)->update(['id_direktur' => $newId]);
            DB::table('fasilitas_kredit')->where('id_pencatat', $oldId)->update(['id_pencatat' => $newId]);
            DB::table('riwayat_revisi_material')->where('id_pengguna', $oldId)->update(['id_pengguna' => $newId]);

            DB::table('proyek_pengguna')->where('id_pengguna', $oldId)->delete();
            DB::table('notifikasi_baca')->where('id_pengguna', $oldId)->delete();
            DB::table('personal_access_tokens')
                ->where('tokenable_id', $oldId)
                ->delete();

            DB::table('pengguna')->where('id_pengguna', $oldId)->delete();
        });
    }

    public function down(): void
    {
        // Pembersihan akun legacy bersifat satu arah.
    }
};

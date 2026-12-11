<?php

namespace Database\Seeders;

use App\Models\ArsipDokumen;
use App\Models\DokumenTermin;
use App\Models\FasilitasKredit;
use App\Models\ItemMaterial;
use App\Models\KendalaLapangan;
use App\Models\LokasiArsipFisik;
use App\Models\ProgresFisik;
use App\Models\Proyek;
use App\Models\Rab;
use App\Models\RequestMaterial;
use App\Models\RiwayatRevisiMaterial;
use App\Models\Termin;
use App\Models\TransaksiPembelian;
use App\Models\User;
use App\Models\Vendor;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;

class DemoDataSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(DatabaseSeeder::class);

        $direktur = User::query()->where('email', 'direktur@pantera.id')->firstOrFail();
        $keuangan = User::query()->where('email', 'keuangan@pantera.id')->firstOrFail();
        $pm1 = User::query()->where('email', 'pm@pantera.id')->firstOrFail();

        $pm2 = User::query()->updateOrCreate(
            ['email' => 'pm2@pantera.id'],
            [
                'nama' => 'Raka Pratama',
                'password_hash' => Hash::make('password123'),
                'peran' => 'ProjectManager',
                'status_aktif' => true,
                'must_change_password' => false,
                'lokasi_tugas' => 'Sidoarjo',
                'nomor_kontak' => '081298765432',
                'divisi' => 'Konstruksi Jalan & Jembatan',
            ]
        );

        User::query()->updateOrCreate(
            ['email' => 'keuangan2@pantera.id'],
            [
                'nama' => 'Sinta Dewi',
                'password_hash' => Hash::make('password123'),
                'peran' => 'Keuangan',
                'status_aktif' => false,
                'must_change_password' => false,
                'lokasi_tugas' => 'Kantor Pusat Surabaya',
                'nomor_kontak' => '081355443322',
                'divisi' => 'Akuntansi & Pajak',
            ]
        );

        $now = now();

        // 1. Proyek
        $proyek1 = Proyek::query()->updateOrCreate(
            ['kode_proyek' => 'PRJ-2026-001'],
            [
                'id_pembuat' => $pm1->id_pengguna,
                'nama_proyek' => 'Pembangunan Gedung Kantor Dinas PU',
                'dinas_pemberi_kerja' => 'Dinas Pekerjaan Umum Provinsi Jawa Timur',
                'lokasi' => 'Surabaya, Jawa Timur',
                'latitude' => -7.2575,
                'longitude' => 112.7521,
                'deskripsi' => 'Pembangunan gedung administrasi 4 lantai lengkap dengan struktur beton bertulang dan instalasi MEP.',
                'nilai_kontrak' => 2500000000,
                'tanggal_mulai' => $now->copy()->subDays(45)->toDateString(),
                'tanggal_selesai' => $now->copy()->addDays(135)->toDateString(),
                'status_proyek' => Proyek::STATUS_AKTIF,
            ]
        );

        $proyek2 = Proyek::query()->updateOrCreate(
            ['kode_proyek' => 'PRJ-2026-002'],
            [
                'id_pembuat' => $pm2->id_pengguna,
                'nama_proyek' => 'Peningkatan Jalan Poros Gedangan - Buduran',
                'dinas_pemberi_kerja' => 'Dinas Bina Marga Kabupaten Sidoarjo',
                'lokasi' => 'Sidoarjo, Jawa Timur',
                'latitude' => -7.4478,
                'longitude' => 112.7183,
                'deskripsi' => 'Rekonstruksi perkerasan kaku dan penguatan bahu jalan sepanjang 2,4 km.',
                'nilai_kontrak' => 1850000000,
                'tanggal_mulai' => $now->copy()->subDays(60)->toDateString(),
                'tanggal_selesai' => $now->copy()->addDays(45)->toDateString(),
                'status_proyek' => Proyek::STATUS_AKTIF,
            ]
        );

        $proyek3 = Proyek::query()->updateOrCreate(
            ['kode_proyek' => 'PRJ-2026-003'],
            [
                'id_pembuat' => $pm1->id_pengguna,
                'nama_proyek' => 'Rehabilitasi Saluran Drainase Kawasan Timur',
                'dinas_pemberi_kerja' => 'Dinas Perumahan & Kawasan Permukiman Gresik',
                'lokasi' => 'Gresik, Jawa Timur',
                'latitude' => -7.1566,
                'longitude' => 112.6555,
                'deskripsi' => 'Normalisasi box culvert dan perbaikan tanggul penahan banjir kawasan industri.',
                'nilai_kontrak' => null,
                'tanggal_mulai' => $now->copy()->addDays(5)->toDateString(),
                'tanggal_selesai' => $now->copy()->addDays(120)->toDateString(),
                'status_proyek' => Proyek::STATUS_MENUNGGU_KEUANGAN,
            ]
        );

        $proyek4 = Proyek::query()->updateOrCreate(
            ['kode_proyek' => 'PRJ-2026-004'],
            [
                'id_pembuat' => $pm2->id_pengguna,
                'nama_proyek' => 'Renovasi Puskesmas Pembantu Sukolilo',
                'dinas_pemberi_kerja' => 'Dinas Kesehatan Kota Surabaya',
                'lokasi' => 'Surabaya, Jawa Timur',
                'latitude' => -7.2892,
                'longitude' => 112.7975,
                'deskripsi' => 'Renovasi atap baja ringan, ruang poli umum, dan sistem tata udara gedung layanan dasar.',
                'nilai_kontrak' => 950000000,
                'tanggal_mulai' => $now->copy()->subDays(150)->toDateString(),
                'tanggal_selesai' => $now->copy()->subDays(10)->toDateString(),
                'status_proyek' => Proyek::STATUS_SELESAI,
            ]
        );

        $proyek1->adminLapanganAkses()->syncWithoutDetaching([$pm1->id_pengguna]);
        $proyek2->adminLapanganAkses()->syncWithoutDetaching([$pm2->id_pengguna]);
        $proyek3->adminLapanganAkses()->syncWithoutDetaching([$pm1->id_pengguna]);
        $proyek4->adminLapanganAkses()->syncWithoutDetaching([$pm2->id_pengguna]);

        // 2. RAB
        Rab::query()->updateOrCreate(
            ['id_proyek' => $proyek1->id_proyek],
            [
                'total_pagu' => 2100000000,
                'sisa_pagu' => 1425000000,
                'tanggal_ditetapkan' => $now->copy()->subDays(40)->toDateString(),
                'versi_rab' => '1.1',
            ]
        );

        Rab::query()->updateOrCreate(
            ['id_proyek' => $proyek2->id_proyek],
            [
                'total_pagu' => 1500000000,
                'sisa_pagu' => 195000000,
                'tanggal_ditetapkan' => $now->copy()->subDays(55)->toDateString(),
                'versi_rab' => '1.0',
            ]
        );

        Rab::query()->updateOrCreate(
            ['id_proyek' => $proyek4->id_proyek],
            [
                'total_pagu' => 820000000,
                'sisa_pagu' => 45000000,
                'tanggal_ditetapkan' => $now->copy()->subDays(145)->toDateString(),
                'versi_rab' => '1.2',
            ]
        );

        // 3. Termin & Dokumen Checklist
        $t1 = Termin::query()->updateOrCreate(
            ['id_proyek' => $proyek1->id_proyek, 'nomor_termin' => 1],
            [
                'target_persentase' => 25,
                'nilai_tagihan' => 625000000,
                'tenggat_waktu' => $now->copy()->subDays(15)->toDateString(),
                'status_penagihan' => Termin::STATUS_SP2D_CAIR,
                'estimasi_kerugian' => 0,
                'tanggal_pengajuan' => $now->copy()->subDays(22)->toDateString(),
                'nomor_surat_serah' => '001/BAST/PU-JTM/2026',
                'nomor_sp2d' => 'SP2D/2026/00418',
                'tanggal_cair' => $now->copy()->subDays(12)->toDateString(),
                'catatan_koreksi_dinas' => null,
            ]
        );

        $t2 = Termin::query()->updateOrCreate(
            ['id_proyek' => $proyek1->id_proyek, 'nomor_termin' => 2],
            [
                'target_persentase' => 50,
                'nilai_tagihan' => 625000000,
                'tenggat_waktu' => $now->copy()->addDays(12)->toDateString(),
                'status_penagihan' => Termin::STATUS_DIAJUKAN,
                'estimasi_kerugian' => 0,
                'tanggal_pengajuan' => $now->copy()->subDays(3)->toDateString(),
                'nomor_surat_serah' => '002/BAST/PU-JTM/2026',
                'nomor_sp2d' => null,
                'tanggal_cair' => null,
                'catatan_koreksi_dinas' => null,
            ]
        );

        $t3 = Termin::query()->updateOrCreate(
            ['id_proyek' => $proyek1->id_proyek, 'nomor_termin' => 3],
            [
                'target_persentase' => 75,
                'nilai_tagihan' => 625000000,
                'tenggat_waktu' => $now->copy()->addDays(55)->toDateString(),
                'status_penagihan' => Termin::STATUS_SIAP_SERAH,
                'estimasi_kerugian' => 0,
                'tanggal_pengajuan' => null,
                'nomor_surat_serah' => null,
                'nomor_sp2d' => null,
                'tanggal_cair' => null,
                'catatan_koreksi_dinas' => 'Lampiran backup hitungan volume tulangan kolom lantai 3 perlu tanda tangan PPK.',
            ]
        );

        Termin::query()->updateOrCreate(
            ['id_proyek' => $proyek1->id_proyek, 'nomor_termin' => 4],
            [
                'target_persentase' => 100,
                'nilai_tagihan' => 625000000,
                'tenggat_waktu' => $now->copy()->addDays(120)->toDateString(),
                'status_penagihan' => Termin::STATUS_BELUM_SIAP,
                'estimasi_kerugian' => 0,
            ]
        );

        $t2_1 = Termin::query()->updateOrCreate(
            ['id_proyek' => $proyek2->id_proyek, 'nomor_termin' => 1],
            [
                'target_persentase' => 30,
                'nilai_tagihan' => 555000000,
                'tenggat_waktu' => $now->copy()->subDays(5)->toDateString(),
                'status_penagihan' => Termin::STATUS_SIAP_SERAH,
                'estimasi_kerugian' => 27750000,
                'catatan_koreksi_dinas' => 'Menunggu hasil uji kuat tekan beton inti dari laboratorium PU.',
            ]
        );

        Termin::query()->updateOrCreate(
            ['id_proyek' => $proyek2->id_proyek, 'nomor_termin' => 2],
            [
                'target_persentase' => 70,
                'nilai_tagihan' => 740000000,
                'tenggat_waktu' => $now->copy()->addDays(35)->toDateString(),
                'status_penagihan' => Termin::STATUS_BELUM_SIAP,
                'estimasi_kerugian' => 0,
            ]
        );

        Termin::query()->updateOrCreate(
            ['id_proyek' => $proyek4->id_proyek, 'nomor_termin' => 1],
            [
                'target_persentase' => 50,
                'nilai_tagihan' => 475000000,
                'tenggat_waktu' => $now->copy()->subDays(75)->toDateString(),
                'status_penagihan' => Termin::STATUS_SP2D_CAIR,
                'estimasi_kerugian' => 0,
                'tanggal_pengajuan' => $now->copy()->subDays(82)->toDateString(),
                'nomor_surat_serah' => '010/BAST/DINKES-SBY/2026',
                'nomor_sp2d' => 'SP2D/2026/00192',
                'tanggal_cair' => $now->copy()->subDays(70)->toDateString(),
            ]
        );

        Termin::query()->updateOrCreate(
            ['id_proyek' => $proyek4->id_proyek, 'nomor_termin' => 2],
            [
                'target_persentase' => 100,
                'nilai_tagihan' => 475000000,
                'tenggat_waktu' => $now->copy()->subDays(12)->toDateString(),
                'status_penagihan' => Termin::STATUS_SP2D_CAIR,
                'estimasi_kerugian' => 0,
                'tanggal_pengajuan' => $now->copy()->subDays(20)->toDateString(),
                'nomor_surat_serah' => '018/BAST/DINKES-SBY/2026',
                'nomor_sp2d' => 'SP2D/2026/00385',
                'tanggal_cair' => $now->copy()->subDays(8)->toDateString(),
            ]
        );

        $docTypes = ['laporan_mingguan', 'backup_hitungan', 'foto_progres', 'berita_acara'];
        foreach ([$t1, $t2] as $terminItem) {
            foreach ($docTypes as $docType) {
                $path = "demo/termin/{$terminItem->id_termin}/{$docType}.pdf";
                $this->ensureSamplePdf($path, "Dokumen Termin {$terminItem->nomor_termin} - {$docType}");
                DokumenTermin::query()->updateOrCreate(
                    ['id_termin' => $terminItem->id_termin, 'jenis_dokumen' => $docType],
                    [
                        'path_file' => $path,
                        'status_verifikasi' => true,
                        'catatan_revisi' => null,
                    ]
                );
            }
        }

        foreach ($docTypes as $index => $docType) {
            $path = "demo/termin/{$t3->id_termin}/{$docType}.pdf";
            $this->ensureSamplePdf($path, "Dokumen Termin 3 - {$docType}");
            DokumenTermin::query()->updateOrCreate(
                ['id_termin' => $t3->id_termin, 'jenis_dokumen' => $docType],
                [
                    'path_file' => $path,
                    'status_verifikasi' => $index < 3,
                    'catatan_revisi' => $index === 3 ? 'Mohon lampirkan tanda tangan basah PPK pada berita acara.' : null,
                ]
            );
        }

        $pathT2 = "demo/termin/{$t2_1->id_termin}/laporan_mingguan.pdf";
        $this->ensureSamplePdf($pathT2, 'Laporan Mingguan Termin 1 Jalan Poros');
        DokumenTermin::query()->updateOrCreate(
            ['id_termin' => $t2_1->id_termin, 'jenis_dokumen' => 'laporan_mingguan'],
            [
                'path_file' => $pathT2,
                'status_verifikasi' => false,
                'catatan_revisi' => 'Perlu penyesuaian deviasi elevasi segmen KM 1+200.',
            ]
        );

        // 4. Progres Fisik & Kendala Proyek
        $prog1 = ProgresFisik::query()->updateOrCreate(
            ['id_proyek' => $proyek1->id_proyek, 'tanggal_lapor' => $now->copy()->subDays(25)->toDateString()],
            [
                'id_pelapor' => $pm1->id_pengguna,
                'persentase_realisasi' => 28.5,
                'deskripsi_pekerjaan' => 'Pekerjaan pondasi tiang pancang, pile cap, dan sloof lantai 1 selesai 100%.',
                'verifikasi_pengawas' => true,
            ]
        );

        $prog2 = ProgresFisik::query()->updateOrCreate(
            ['id_proyek' => $proyek1->id_proyek, 'tanggal_lapor' => $now->copy()->subDays(7)->toDateString()],
            [
                'id_pelapor' => $pm1->id_pengguna,
                'persentase_realisasi' => 54.0,
                'deskripsi_pekerjaan' => 'Pengecoran pelat lantai 3 dan pemasangan bekisting kolom struktur utama.',
                'verifikasi_pengawas' => true,
            ]
        );

        $prog3 = ProgresFisik::query()->updateOrCreate(
            ['id_proyek' => $proyek2->id_proyek, 'tanggal_lapor' => $now->copy()->subDays(4)->toDateString()],
            [
                'id_pelapor' => $pm2->id_pengguna,
                'persentase_realisasi' => 34.0,
                'deskripsi_pekerjaan' => 'Pemadatan lapisan agregat kelas A sepanjang 850 meter sisi utara.',
                'verifikasi_pengawas' => false,
            ]
        );

        $prog4 = ProgresFisik::query()->updateOrCreate(
            ['id_proyek' => $proyek4->id_proyek, 'tanggal_lapor' => $now->copy()->subDays(12)->toDateString()],
            [
                'id_pelapor' => $pm2->id_pengguna,
                'persentase_realisasi' => 100.0,
                'deskripsi_pekerjaan' => 'Serah terima pekerjaan finishing arsitektur, pengecatan, dan uji fungsi AC.',
                'verifikasi_pengawas' => true,
            ]
        );

        KendalaLapangan::query()->updateOrCreate(
            ['id_proyek' => $proyek1->id_proyek, 'judul_kendala' => 'Genangan Hujan Menghambat Pengecoran Pelat Lantai 3'],
            [
                'id_progres' => $prog2->id_progres,
                'tanggal_kejadian' => $now->copy()->subDays(5)->toDateString(),
                'kategori_kendala' => 'Cuaca',
                'tingkat_keparahan' => 'Sedang',
                'deskripsi_kendala' => 'Hujan deras berturut-turut di area Surabaya Pusat memaksa penundaan pengecoran beton ready-mix selama 2 hari.',
                'estimasi_hari_tertunda' => 2,
                'status_penanganan' => KendalaLapangan::STATUS_AKTIF,
                'penanggung_jawab' => 'Odd Dellarobia',
            ]
        );

        KendalaLapangan::query()->updateOrCreate(
            ['id_proyek' => $proyek1->id_proyek, 'judul_kendala' => 'Keterlambatan Pengiriman Besi Ulir D19'],
            [
                'id_progres' => $prog1->id_progres,
                'tanggal_kejadian' => $now->copy()->subDays(22)->toDateString(),
                'kategori_kendala' => 'Material',
                'tingkat_keparahan' => 'Ringan',
                'deskripsi_kendala' => 'Armada pemasok dari Gresik sempat tertahan kemacetan pelabuhan, pengiriman dialihkan lewat vendor cadangan.',
                'estimasi_hari_tertunda' => 1,
                'status_penanganan' => KendalaLapangan::STATUS_RESOLVED,
                'penanggung_jawab' => 'Odd Dellarobia',
                'tanggal_resolved' => $now->copy()->subDays(20)->toDateString(),
                'catatan_penyelesaian' => 'Material pengganti tiba sesuai spesifikasi SNI dan pekerjaan sloof berlanjut normal.',
            ]
        );

        KendalaLapangan::query()->updateOrCreate(
            ['id_proyek' => $proyek2->id_proyek, 'judul_kendala' => 'Kerusakan Hidrolik Vibro Roller Utama'],
            [
                'id_progres' => $prog3->id_progres,
                'tanggal_kejadian' => $now->copy()->subDays(3)->toDateString(),
                'kategori_kendala' => 'Peralatan',
                'tingkat_keparahan' => 'Berat',
                'deskripsi_kendala' => 'Pompa hidrolik vibro roller mengalami kebocoran seal sehingga pemadatan agregat berhenti sementara menunggu unit sewa pengganti.',
                'estimasi_hari_tertunda' => 4,
                'status_penanganan' => KendalaLapangan::STATUS_AKTIF,
                'penanggung_jawab' => 'Raka Pratama',
            ]
        );

        KendalaLapangan::query()->updateOrCreate(
            ['id_proyek' => $proyek4->id_proyek, 'judul_kendala' => 'Penyesuaian Jalur Pipa Limbah Medis'],
            [
                'id_progres' => $prog4->id_progres,
                'tanggal_kejadian' => $now->copy()->subDays(40)->toDateString(),
                'kategori_kendala' => 'Teknis',
                'tingkat_keparahan' => 'Ringan',
                'deskripsi_kendala' => 'Terdapat bentrokan jalur pipa eksisting dengan galian bak kontrol IPAL baru.',
                'estimasi_hari_tertunda' => 2,
                'status_penanganan' => KendalaLapangan::STATUS_RESOLVED,
                'penanggung_jawab' => 'Raka Pratama',
                'tanggal_resolved' => $now->copy()->subDays(36)->toDateString(),
                'catatan_penyelesaian' => 'Sudah disepakati relokasi jalur pipa sesuai shop drawing revisi PPK.',
            ]
        );

        // 5. Arsip Dokumen Keuangan + Lokasi Arsip Fisik
        $arsip1Path = 'demo/arsip/ARS-2026-001.pdf';
        $this->ensureSamplePdf($arsip1Path, 'Nota Pembelian Beton Ready-Mix K300 - PT Semen Jaya');
        $arsip1 = ArsipDokumen::query()->updateOrCreate(
            ['kode_arsip' => 'ARS-2026-001'],
            [
                'id_proyek' => $proyek1->id_proyek,
                'id_pencatat' => $keuangan->id_pengguna,
                'nomor_surat' => 'NT/SJ/2026/0142',
                'jenis_transaksi' => 'Pembelian Beton Ready-Mix K300',
                'pihak_penyedia' => 'PT Semen Jaya Perkasa',
                'judul_dokumen' => 'Nota Pembelian Ready-Mix Lantai 2 & 3',
                'jenis_arsip' => 'Nota',
                'tanggal_arsip' => $now->copy()->subDays(18)->toDateString(),
                'tipe_penyimpanan' => 'Hibrida',
                'path_digital' => $arsip1Path,
            ]
        );
        LokasiArsipFisik::query()->updateOrCreate(
            ['id_arsip' => $arsip1->id_arsip],
            [
                'nomor_binder' => 'BND-2026-A1',
                'nomor_rak' => 'RAK-02',
                'ruang_simpan' => 'Ruang Arsip Keuangan Lantai 2',
                'keterangan_posisi' => 'Map Kuning - Proyek Dinas PU',
            ]
        );

        $arsip2Path = 'demo/arsip/ARS-2026-002.pdf';
        $this->ensureSamplePdf($arsip2Path, 'Invoice Pengadaan Baja Tulangan SNI - CV Baja Nusantara');
        $arsip2 = ArsipDokumen::query()->updateOrCreate(
            ['kode_arsip' => 'ARS-2026-002'],
            [
                'id_proyek' => $proyek1->id_proyek,
                'id_pencatat' => $keuangan->id_pengguna,
                'nomor_surat' => 'INV/BN/2026/0891',
                'jenis_transaksi' => 'Pengadaan Besi Ulir & Wiremesh M8',
                'pihak_penyedia' => 'CV Baja Nusantara Abadi',
                'judul_dokumen' => 'Invoice Tagihan Besi Tulangan Termin 1',
                'jenis_arsip' => 'Invoice',
                'tanggal_arsip' => $now->copy()->subDays(14)->toDateString(),
                'tipe_penyimpanan' => 'Digital',
                'path_digital' => $arsip2Path,
            ]
        );

        $arsip3 = ArsipDokumen::query()->updateOrCreate(
            ['kode_arsip' => 'ARS-2026-003'],
            [
                'id_proyek' => $proyek2->id_proyek,
                'id_pencatat' => $keuangan->id_pengguna,
                'nomor_surat' => 'KWT/ASP/2026/033',
                'jenis_transaksi' => 'Sewa Alat Berat & Pemadatan Jalan',
                'pihak_penyedia' => 'PT Karya Alat Mandiri',
                'judul_dokumen' => 'Kwitansi Pembayaran Sewa Motor Grader',
                'jenis_arsip' => 'Kwitansi',
                'tanggal_arsip' => $now->copy()->subDays(10)->toDateString(),
                'tipe_penyimpanan' => 'Fisik',
                'path_digital' => null,
            ]
        );
        LokasiArsipFisik::query()->updateOrCreate(
            ['id_arsip' => $arsip3->id_arsip],
            [
                'nomor_binder' => 'BND-2026-B3',
                'nomor_rak' => 'RAK-04',
                'ruang_simpan' => 'Ruang Arsip Keuangan Lantai 2',
                'keterangan_posisi' => 'Folder Biru - Jalan Poros Sidoarjo',
            ]
        );

        $arsip4Path = 'demo/arsip/ARS-2026-004.pdf';
        $this->ensureSamplePdf($arsip4Path, 'Bukti Pembayaran Pelunasan Renovasi Puskesmas');
        ArsipDokumen::query()->updateOrCreate(
            ['kode_arsip' => 'ARS-2026-004'],
            [
                'id_proyek' => $proyek4->id_proyek,
                'id_pencatat' => $keuangan->id_pengguna,
                'nomor_surat' => 'TRF/BNI/2026/7721',
                'jenis_transaksi' => 'Pembayaran Finishing & Sanitair',
                'pihak_penyedia' => 'UD Mitra Bangunan Surabaya',
                'judul_dokumen' => 'Bukti Transfer Pelunasan Material Sanitair',
                'jenis_arsip' => 'Bukti Pembayaran',
                'tanggal_arsip' => $now->copy()->subDays(9)->toDateString(),
                'tipe_penyimpanan' => 'Digital',
                'path_digital' => $arsip4Path,
            ]
        );

        $arsip5Path = 'demo/arsip/ARS-2026-005.pdf';
        $this->ensureSamplePdf($arsip5Path, 'Faktur Pajak Pengadaan Agregat Kelas A');
        $arsip5 = ArsipDokumen::query()->updateOrCreate(
            ['kode_arsip' => 'ARS-2026-005'],
            [
                'id_proyek' => $proyek2->id_proyek,
                'id_pencatat' => $keuangan->id_pengguna,
                'nomor_surat' => 'FP/010-26-8841920',
                'jenis_transaksi' => 'Pembelian Batu Pecah & Agregat Kelas A',
                'pihak_penyedia' => 'PT Quarry Pasuruan Sejahtera',
                'judul_dokumen' => 'Faktur Pajak Pengadaan Agregat Jalan',
                'jenis_arsip' => 'Faktur',
                'tanggal_arsip' => $now->copy()->subDays(6)->toDateString(),
                'tipe_penyimpanan' => 'Hibrida',
                'path_digital' => $arsip5Path,
            ]
        );
        LokasiArsipFisik::query()->updateOrCreate(
            ['id_arsip' => $arsip5->id_arsip],
            [
                'nomor_binder' => 'BND-2026-P2',
                'nomor_rak' => 'RAK-01',
                'ruang_simpan' => 'Ruang Pajak & Audit',
                'keterangan_posisi' => 'Laci Pajak Keluaran/Masukan',
            ]
        );

        // 5b. Master Vendor Material
        foreach ([
            ['nama_vendor' => 'PT Citicon Nusantara', 'kontak' => '031-8471200'],
            ['nama_vendor' => 'PT Varia Usaha Beton', 'kontak' => '031-3981122'],
            ['nama_vendor' => 'CV Baja Nusantara Abadi', 'kontak' => '031-7490011'],
            ['nama_vendor' => 'PT Elektro Utama', 'kontak' => '031-5342211'],
            ['nama_vendor' => 'PT Schneider Partner Surabaya', 'kontak' => '031-5618899'],
            ['nama_vendor' => 'PT Kabelindo Murni', 'kontak' => '031-8912233'],
        ] as $vendorRow) {
            Vendor::query()->updateOrCreate(
                ['nama_vendor' => $vendorRow['nama_vendor']],
                ['kontak' => $vendorRow['kontak']]
            );
        }

        // 6. Request Material (Semua 4 tahap persetujuan) + Item Material + Riwayat Revisi + PO
        $req1 = RequestMaterial::query()->updateOrCreate(
            ['no_request' => 'REQ-2026-001'],
            [
                'id_proyek' => $proyek1->id_proyek,
                'id_pengaju' => $pm1->id_pengguna,
                'tanggal_pengajuan' => $now->copy()->subDays(1)->toDateString(),
                'tanggal_butuh' => $now->copy()->addDays(6)->toDateString(),
                'sifat_pengajuan' => 'Rutin',
                'total_estimasi' => null,
                'status_approval' => RequestMaterial::STATUS_DIAJUKAN,
                'catatan_lapangan' => 'Dibutuhkan untuk pemasangan bekisting dan dinding bata ringan lantai 3.',
                'melebihi_rab' => false,
                'skema_pembayaran' => null,
            ]
        );
        ItemMaterial::query()->where('id_request', $req1->id_request)->delete();
        ItemMaterial::query()->create([
            'id_request' => $req1->id_request,
            'nama_material' => 'Bata Ringan AAC 10 cm',
            'volume' => 45,
            'satuan' => 'm³',
            'estimasi_harga' => null,
            'ketersediaan_vendor' => true,
            'vendor_nama' => 'PT Citicon Nusantara',
        ]);
        ItemMaterial::query()->create([
            'id_request' => $req1->id_request,
            'nama_material' => 'Semen Mortar Perekat 40 kg',
            'volume' => 120,
            'satuan' => 'Sak',
            'estimasi_harga' => null,
            'ketersediaan_vendor' => true,
            'vendor_nama' => 'PT Citicon Nusantara',
        ]);

        $req2 = RequestMaterial::query()->updateOrCreate(
            ['no_request' => 'REQ-2026-002'],
            [
                'id_proyek' => $proyek2->id_proyek,
                'id_pengaju' => $pm2->id_pengguna,
                'id_validator' => $keuangan->id_pengguna,
                'id_arsip_ref' => $arsip5->id_arsip,
                'tanggal_pengajuan' => $now->copy()->subDays(2)->toDateString(),
                'tanggal_butuh' => $now->copy()->addDays(2)->toDateString(),
                'sifat_pengajuan' => 'Darurat',
                'total_estimasi' => 245000000,
                'status_approval' => RequestMaterial::STATUS_MENUNGGU_DIREKTUR,
                'catatan_lapangan' => 'Pengadaan mendesak untuk mengejar target pengecoran rigid pavement segmen timur.',
                'catatan_keuangan' => 'Nominal melampaui sisa pagu RAB Rp 195 jt. Direkomendasikan memakai fasilitas kredit Bank BCA.',
                'melebihi_rab' => true,
                'skema_pembayaran' => 'Kredit',
            ]
        );
        ItemMaterial::query()->where('id_request', $req2->id_request)->delete();
        ItemMaterial::query()->create([
            'id_request' => $req2->id_request,
            'nama_material' => 'Beton Ready-Mix Fs 45',
            'volume' => 150,
            'satuan' => 'm³',
            'estimasi_harga' => 1350000,
            'ketersediaan_vendor' => true,
            'vendor_nama' => 'PT Varia Usaha Beton',
        ]);
        ItemMaterial::query()->create([
            'id_request' => $req2->id_request,
            'nama_material' => 'Dowel Besi Polos D32 + Tie Bar',
            'volume' => 85,
            'satuan' => 'Batang',
            'estimasi_harga' => 500000,
            'ketersediaan_vendor' => true,
            'vendor_nama' => 'CV Baja Nusantara Abadi',
        ]);
        RiwayatRevisiMaterial::query()->where('id_request', $req2->id_request)->delete();
        RiwayatRevisiMaterial::query()->create([
            'id_request' => $req2->id_request,
            'id_pengguna' => $keuangan->id_pengguna,
            'peran' => 'Keuangan',
            'aksi' => 'Validasi Keuangan',
            'alasan' => 'Harga satuan diverifikasi terhadap kontrak vendor. Skema Kredit dipilih karena over-RAB.',
            'created_at' => $now->copy()->subDay(),
        ]);

        $req3 = RequestMaterial::query()->updateOrCreate(
            ['no_request' => 'REQ-2026-003'],
            [
                'id_proyek' => $proyek1->id_proyek,
                'id_pengaju' => $pm1->id_pengguna,
                'id_validator' => $keuangan->id_pengguna,
                'tanggal_pengajuan' => $now->copy()->subDays(4)->toDateString(),
                'tanggal_butuh' => $now->copy()->addDays(10)->toDateString(),
                'sifat_pengajuan' => 'Rutin',
                'total_estimasi' => 64000000,
                'status_approval' => RequestMaterial::STATUS_PERLU_REVISI,
                'catatan_lapangan' => 'Pengajuan panel distribusi utama MDP lantai 1.',
                'catatan_keuangan' => 'Mohon sesuaikan spesifikasi breaker ABB dengan dokumen RKS halaman 42.',
                'alasan_penolakan' => 'Spesifikasi kapasitas ampere pada item panel belum sesuai gambar kerja revisi.',
                'melebihi_rab' => false,
                'skema_pembayaran' => 'Kas',
            ]
        );
        ItemMaterial::query()->where('id_request', $req3->id_request)->delete();
        ItemMaterial::query()->create([
            'id_request' => $req3->id_request,
            'nama_material' => 'Box Panel MDP 400A Indoor',
            'volume' => 2,
            'satuan' => 'Unit',
            'estimasi_harga' => 24000000,
            'ketersediaan_vendor' => false,
            'vendor_nama' => 'PT Elektro Utama',
            'vendor_pengganti' => 'PT Schneider Partner Surabaya',
        ]);
        ItemMaterial::query()->create([
            'id_request' => $req3->id_request,
            'nama_material' => 'Kabel NYY 4x70 mm2',
            'volume' => 80,
            'satuan' => 'Meter',
            'estimasi_harga' => 200000,
            'ketersediaan_vendor' => true,
            'vendor_nama' => 'PT Kabelindo Murni',
        ]);
        RiwayatRevisiMaterial::query()->where('id_request', $req3->id_request)->delete();
        RiwayatRevisiMaterial::query()->create([
            'id_request' => $req3->id_request,
            'id_pengguna' => $keuangan->id_pengguna,
            'peran' => 'Keuangan',
            'aksi' => 'Minta Revisi',
            'alasan' => 'Kapasitas breaker pada penawaran vendor belum cocok dengan gambar kerja RKS.',
            'created_at' => $now->copy()->subDays(2),
        ]);

        $req4 = RequestMaterial::query()->updateOrCreate(
            ['no_request' => 'REQ-2026-004'],
            [
                'id_proyek' => $proyek1->id_proyek,
                'id_pengaju' => $pm1->id_pengguna,
                'id_validator' => $keuangan->id_pengguna,
                'id_direktur' => $direktur->id_pengguna,
                'id_arsip_ref' => $arsip2->id_arsip,
                'tanggal_pengajuan' => $now->copy()->subDays(16)->toDateString(),
                'tanggal_butuh' => $now->copy()->subDays(12)->toDateString(),
                'sifat_pengajuan' => 'Rutin',
                'total_estimasi' => 138500000,
                'status_approval' => RequestMaterial::STATUS_SELESAI,
                'catatan_lapangan' => 'Pengadaan besi tulangan utama struktur lantai 2.',
                'catatan_keuangan' => 'Masuk dalam batas pagu RAB, pembayaran tunai dari kas proyek.',
                'catatan_direktur' => 'Disetujui, segera terbitkan PO ke CV Baja Nusantara Abadi.',
                'melebihi_rab' => false,
                'skema_pembayaran' => 'Kas',
            ]
        );
        ItemMaterial::query()->where('id_request', $req4->id_request)->delete();
        ItemMaterial::query()->create([
            'id_request' => $req4->id_request,
            'nama_material' => 'Besi Beton Ulir D19 (12m)',
            'volume' => 350,
            'satuan' => 'Batang',
            'estimasi_harga' => 270000,
            'ketersediaan_vendor' => true,
            'vendor_nama' => 'CV Baja Nusantara Abadi',
        ]);
        ItemMaterial::query()->create([
            'id_request' => $req4->id_request,
            'nama_material' => 'Wiremesh M8 (5.4m x 2.1m)',
            'volume' => 80,
            'satuan' => 'Lembar',
            'estimasi_harga' => 550000,
            'ketersediaan_vendor' => true,
            'vendor_nama' => 'CV Baja Nusantara Abadi',
        ]);
        RiwayatRevisiMaterial::query()->where('id_request', $req4->id_request)->delete();
        RiwayatRevisiMaterial::query()->create([
            'id_request' => $req4->id_request,
            'id_pengguna' => $keuangan->id_pengguna,
            'peran' => 'Keuangan',
            'aksi' => 'Validasi Keuangan',
            'alasan' => 'Harga sesuai kontrak payung vendor.',
            'created_at' => $now->copy()->subDays(15),
        ]);
        RiwayatRevisiMaterial::query()->create([
            'id_request' => $req4->id_request,
            'id_pengguna' => $direktur->id_pengguna,
            'peran' => 'Direktur',
            'aksi' => 'Disetujui',
            'alasan' => 'PO diterbitkan dan dijadwalkan kirim tepat waktu.',
            'created_at' => $now->copy()->subDays(14),
        ]);

        TransaksiPembelian::query()->updateOrCreate(
            ['no_po' => 'PO-2026-001'],
            [
                'id_request' => $req4->id_request,
                'id_proyek' => $proyek1->id_proyek,
                'id_direktur' => $direktur->id_pengguna,
                'id_arsip_ref' => $arsip2->id_arsip,
                'tanggal_po' => $now->copy()->subDays(14)->toDateString(),
                'total_nominal' => 138500000,
                'status_po' => TransaksiPembelian::STATUS_SELESAI,
                'catatan' => 'Pengiriman tahap 1 telah diterima di site Dinas PU Surabaya.',
            ]
        );

        // 7. Fasilitas Kredit & Koordinasi Bank
        FasilitasKredit::query()->updateOrCreate(
            ['id_proyek' => $proyek1->id_proyek, 'nama_bank' => 'Bank BNI'],
            [
                'id_pencatat' => $keuangan->id_pengguna,
                'nomor_fasilitas' => 'BNI/KM/2026/0198',
                'plafon_kredit' => 750000000,
                'suku_bunga' => 9.25,
                'tenor_bulan' => 12,
                'tanggal_koordinasi' => $now->copy()->subDays(28)->toDateString(),
                'tanggal_jatuh_tempo_baru' => $now->copy()->addMonths(11)->toDateString(),
                'status_koordinasi' => FasilitasKredit::STATUS_DISETUJUI,
                'catatan_kesepakatan' => 'Plafon modal kerja konstruksi cair bertahap mengikuti SPK Dinas PU.',
            ]
        );

        FasilitasKredit::query()->updateOrCreate(
            ['id_proyek' => $proyek2->id_proyek, 'nama_bank' => 'Bank BCA'],
            [
                'id_pencatat' => $keuangan->id_pengguna,
                'nomor_fasilitas' => 'BCA/KMK/2026/0412',
                'plafon_kredit' => 500000000,
                'suku_bunga' => 8.75,
                'tenor_bulan' => 9,
                'tanggal_koordinasi' => $now->copy()->subDays(2)->toDateString(),
                'tanggal_jatuh_tempo_baru' => $now->copy()->addMonths(9)->toDateString(),
                'status_koordinasi' => FasilitasKredit::STATUS_DIAJUKAN,
                'catatan_kesepakatan' => 'Pengajuan bridging loan untuk pengadaan beton ready-mix jalan Gedangan.',
            ]
        );

        FasilitasKredit::query()->updateOrCreate(
            ['id_proyek' => $proyek4->id_proyek, 'nama_bank' => 'Bank BRI'],
            [
                'id_pencatat' => $keuangan->id_pengguna,
                'nomor_fasilitas' => 'BRI/KUR-PRO/2026/0077',
                'plafon_kredit' => 300000000,
                'suku_bunga' => 10.50,
                'tenor_bulan' => 6,
                'tanggal_koordinasi' => $now->copy()->subDays(90)->toDateString(),
                'tanggal_jatuh_tempo_baru' => null,
                'status_koordinasi' => FasilitasKredit::STATUS_DITOLAK,
                'catatan_kesepakatan' => 'Ditolak karena rasio agunan kas proyek sudah mencukupi dari SP2D termin 1.',
            ]
        );
    }

    private function ensureSamplePdf(string $relativePath, string $title): void
    {
        if (Storage::disk('public')->exists($relativePath)) {
            return;
        }

        $safeTitle = preg_replace('/[^A-Za-z0-9 \-\.\,\/]/', '', $title) ?: 'Dokumen PANTERA';
        $stream = "BT\n/F1 14 Tf\n50 750 Td\n(PANTERA Demo Document) Tj\n0 -24 Td\n/F1 11 Tf\n({$safeTitle}) Tj\nET";
        $len = strlen($stream);

        $pdf = "%PDF-1.4\n"
            ."1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n"
            ."2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n"
            ."3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>endobj\n"
            ."4 0 obj<< /Length {$len} >>stream\n{$stream}\nendstream\nendobj\n"
            ."5 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj\n"
            ."xref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000241 00000 n \n0000000399 00000 n \ntrailer<< /Size 6 /Root 1 0 R >>\nstartxref\n469\n%%EOF\n";

        Storage::disk('public')->put($relativePath, $pdf);
    }
}

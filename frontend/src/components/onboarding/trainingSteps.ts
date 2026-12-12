import type { UserRole } from '../../types/api';

// Targets are original DOM controls. No replica screens, no invented controls.
export type Target = { selector: string; text?: string; contains?: string };
export type TrainingStep = { title: string; description: string; targets?: Target[]; click?: boolean };
const t = (selector: string, text?: string, contains?: string): Target => ({selector,text,contains});
const marker = (id:string) => t(`[data-tour="${id}"]`);
const button = (text:string,selector='button') => t(selector,text);
const aria = (label:string) => t(`[aria-label="${label}"]`);
const nav = (id:string) => t(`[data-tour-nav="${id}"]`);
const info = (title:string,description:string,...targets:Target[]):TrainingStep=>({title,description,targets:targets.length?targets:undefined});
const act = (title:string,description:string,...targets:Target[]):TrainingStep=>({...info(title,description,...targets),click:true});
const title = t('main h1');
const back = (label:string) => act('Kembali', 'Klik tombol kembali yang disorot untuk melanjutkan ke fitur berikutnya.',aria(label));
const intro = (role:string) => info(`Selamat datang, ${role}`, 'Anda berlatih menggunakan halaman PANTERA yang sebenarnya dengan proyek, dokumen, cuaca dan transaksi fiktif. Data latihan tidak dikirim ke server. Ikuti sorotan dan jangan gunakan data pribadi.');
const finish = info('Latihan selesai!', 'Seluruh data latihan akan dibuang. Klik Selesai untuk kembali ke aplikasi operasional. Panduan dapat dibuka lagi kapan saja.');
const workflow = info('Hubungan data antar-role','PM mendaftarkan proyek dan melaporkan progres, foto, kendala, pengajuan material, serta dokumen termin. Keuangan melengkapi kontrak/RAB, memeriksa material dan dokumen, mengelola penagihan/SP2D, kredit dan arsip. Direktur memantau risiko serta mengambil keputusan material. Administrator mengatur akun dan akses. Informasi terbaru dapat dilihat setelah data dimuat ulang/sinkronisasi sesuai izin. Dokumen checklist tidak otomatis menjadi arsip.');
const weather=aria('Prakiraan Cuaca Lokasi Proyek');
const riskDesc='Aman: indikator risiko masih dalam batas normal. Waspada: perlu perhatian dan mitigasi. Kritis: memerlukan tindakan segera. Analisis mempertimbangkan progres, target, kendala dan cuaca. Angka pada latihan bukan ambang resmi sistem.';
const archiveSteps = (finance:boolean): TrainingStep[] => [
  act('Buka Arsip Keuangan','Klik menu Arsip Keuangan.',nav('arsip')),
  info('Repositori Arsip','Folder mengelompokkan dokumen berdasarkan proyek. Jumlah berkas dan warna folder membantu penelusuran.',marker('arsip-folder-proyek'),aria('Folder proyek mobile')),
  act('Buka folder proyek','Klik folder Rehabilitasi Drainase Surabaya.',t('[data-tour="arsip-folder-item"]',undefined,'Rehabilitasi Drainase Surabaya')),
  info('Digital, Fisik dan Hibrida','Digital memiliki berkas elektronik; Fisik memiliki lokasi rak, binder dan ruang simpan; Hibrida memiliki keduanya. Perhatikan kode arsip, nomor surat, judul, jenis dan proyek.',aria('Daftar dokumen arsip'),aria('Daftar berkas mobile')),
  info('Cari dokumen','Pencarian menyaring dokumen menurut judul, nomor surat, kode atau pihak penyedia. Pada aplikasi asli, ketik kata kunci seperti Invoice, lalu hapus pencarian untuk melihat seluruh daftar.',aria('Cari kode arsip, judul dokumen, nomor surat, atau proyek')),
  act('Buka aksi arsip','Klik menu aksi pada arsip Invoice latihan.',aria('Aksi arsip ARS-SIM-SBY-01-1')),
  act('Buka rincian','Klik Rincian untuk memeriksa dokumen.',button('Rincian','[role="menuitem"]')),
  info('Rincian dokumen','Lihat informasi identitas, lokasi fisik atau pratinjau digital. Dokumen di layar merupakan data dummy. PM, Keuangan dan Direktur dapat meninjau sesuai hak akses.',t('[role="dialog"][aria-label="Rincian dan Pratinjau Arsip"] > div')),
  act('Tutup rincian','Klik X untuk kembali ke daftar arsip.',aria('Tutup rincian arsip')),
  ...(finance?[
    act('Catat Arsip Baru','Klik tombol pencatatan untuk membuka formulir asli.',marker('arsip-catat-baru'),aria('Catat Arsip')),
    info('Identitas dan lokasi arsip','Pilih proyek, isi judul, nomor surat, pihak penyedia, jenis arsip, tanggal dan tipe penyimpanan. Digital memerlukan file; Fisik memerlukan lokasi; Hibrida keduanya. Selama panduan, pelajari formulir tanpa menyimpan.',marker('arsip-form-baru')),
    act('Tutup formulir','Klik X untuk menutup latihan pencatatan. Pada aplikasi asli, tombol simpan akan mencatat dokumen ke proyek terkait.',marker('arsip-tutup-form')),
  ]:[info('Hak akses arsip','Peran ini dapat menelusuri dokumen. Pencatatan baru, perubahan dan penghapusan hanya dilakukan oleh pengguna yang berwenang.',title)]),
];
const requestRow=(code:string)=>[t('main tbody tr',undefined,code),t('main [role="button"]',undefined,code)];
export const trainingSteps:Record<UserRole,TrainingStep[]> = {
  ProjectManager:[intro('Project Manager'),
    info('Proyek Saya','Halaman ini menampilkan proyek yang Anda kelola, termasuk perkembangan pekerjaan dan status.',title),
    info('Early Warning: Aman, Waspada, Kritis',riskDesc,marker('pm-early-warning')),
    act('Filter proyek Waspada','Klik Waspada untuk melihat proyek yang membutuhkan perhatian.',marker('pm-filter-Waspada')),
    info('Hasil filter','Kartu Bandung berstatus Waspada. Gunakan filter untuk menentukan prioritas pekerjaan.',marker('pm-project-SIM-BDG-02')),
    act('Kembali ke semua proyek','Klik Semua untuk menampilkan seluruh proyek latihan.',marker('pm-filter-Semua')),
    act('Buat Proyek Baru','Klik Buat Proyek Baru untuk membuka formulir pendaftaran.',button('Buat Proyek Baru'),aria('Buat Proyek')),
    info('Isi identitas proyek','Masukkan kode/nama proyek, dinas atau pemberi kerja, lokasi, deskripsi, tanggal mulai dan selesai. Lokasi proyek juga menjadi dasar prakiraan cuaca. Contoh: Renovasi Taman Sidoarjo, Sidoarjo, Jawa Timur. Pada aplikasi asli proyek baru menunggu Keuangan melengkapi data kontrak, RAB dan termin.',t('[role="dialog"][aria-label="Buat Proyek Baru"] form')),
    act('Tutup formulir proyek','Klik X setelah mempelajari kolom. Kita akan memakai proyek latihan yang sudah memiliki data lengkap untuk mempelajari fitur berikutnya.',aria('Tutup form buat proyek')),
    act('Buka rincian proyek','Klik kartu Rehabilitasi Drainase Surabaya.',marker('pm-project-SIM-SBY-01')),
    info('Rincian proyek','Periksa nama, kode, lokasi, jadwal dan status proyek. Fitur material dan checklist aktif jika data Keuangan sudah lengkap.',title),
    info('Early Warning proyek','Status proyek memberikan peringatan berdasarkan target dan realisasi pekerjaan, kendala dan risiko lainnya. Aman tidak berarti proyek bebas risiko.',marker('early-warning-banner')),
    act('Buka Input Progres Fisik','Klik kartu Input Progres Fisik.',marker('pm-open-progres')),
    info('Riwayat progres','Laporan memperlihatkan capaian kumulatif, tanggal, catatan dan dokumentasi foto. Keuangan dan Direktur menggunakan informasi ini untuk pemantauan.',marker('pm-progress-history')),
    act('Tambah laporan progres','Klik Form Laporan Progres Kerjaan.',marker('pm-progress-new')),
    info('Form laporan progres','Isi persentase kumulatif, tanggal, deskripsi dan foto jika diperlukan. Gunakan data fiktif saja; saat latihan terpandu ini tidak perlu menyimpan. Progres yang dikirim menjadi sumber pemantauan risiko.',marker('pm-progress-form')),
    act('Kembali ke riwayat','Klik Riwayat untuk meninjau laporan yang sudah tercatat.',marker('pm-progress-history')),
    back('Kembali ke Ringkasan Proyek'),
    act('Buka Request Material','Klik kartu Request Material.',marker('pm-open-material')),
    info('Pengajuan material','PM mengajukan jenis, volume dan satuan material. Keuangan mengisi estimasi harga serta vendor dan mengecek pagu RAB, lalu Direktur memutuskan sesuai alur.',title),
    act('Buka formulir pengajuan','Klik Unggah Ajuan Material.',button('Unggah Ajuan Material'),aria('Ajukan Material')),
    info('Isi kebutuhan material','Pilih sifat pengajuan (Rutin/Darurat), tanggal dibutuhkan, item, volume, satuan dan catatan. Status Diajukan berarti menunggu Keuangan; Perlu Revisi berarti perlu diperbaiki; Menunggu Direktur berarti telah diteruskan; Selesai berarti keputusan selesai.',t('[role="dialog"][aria-label="Form Pengajuan Material"] form')),
    act('Tutup formulir material','Klik X untuk kembali ke daftar pengajuan.',t('[role="dialog"][aria-label="Form Pengajuan Material"] [aria-label="Tutup dialog"]')),
    back('Kembali ke Ringkasan Proyek'),
    act('Buka Ajuan Termin & Checklist','Klik kartu Ajuan Termin & Checklist.',marker('pm-open-checklist')),
    info('Dokumen termin','Empat dokumen wajib untuk penagihan Dinas ditampilkan sesuai ketentuan sistem. PM mengunggah, Keuangan memeriksa dan memverifikasi atau meminta revisi. Status dokumen belum berarti pembayaran cair.',title),
    info('Unggah dan ganti dokumen','Gunakan Unggah berkas atau Ganti berkas. Foto Progres juga dapat mengambil dokumentasi dari riwayat laporan. Jangan pilih file perusahaan atau file pribadi saat latihan.',t('main label',undefined,'Unggah berkas'),t('main label',undefined,'Ganti berkas')),
    info('Verifikasi dan revisi','Perhatikan dokumen yang sudah diunggah, status terverifikasi, dan catatan revisi. Hasil pemeriksaan dari Keuangan akan terlihat setelah pembaruan data.',title),
    act('Buka Kendala Proyek','Klik menu Kendala Proyek.',nav('kendala')),
    info('Prakiraan cuaca lokasi proyek','Prakiraan mengikuti lokasi proyek yang dipilih. Suhu, kelembapan, kondisi dan presipitasi yang ditampilkan saat ini adalah data latihan.',weather),
    act('Pilih proyek lain','Klik pilihan Proyek Terkait untuk membuka daftar proyek.',aria('Pilih proyek terkait kendala')),
    act('Pilih proyek Bandung','Klik proyek Peningkatan Jalan Lingkungan Bandung.',t('[role="option"]',undefined,'Bandung')),
    info('Cuaca mengikuti lokasi','Lokasi dan prakiraan telah berubah dari Surabaya ke Bandung. Pada aplikasi asli, lokasi yang dimasukkan pada data proyek digunakan untuk mengambil prakiraan cuaca.',weather),
    act('Lihat cuaca Per Jam','Klik Per Jam untuk melihat prakiraan dalam satu hari.',button('Per Jam','[aria-label="Filter rentang prakiraan cuaca"] button')),
    info('Perencanaan aktivitas lapangan','Prakiraan membantu mengatur jadwal kerja dan mitigasi risiko, bukan jaminan kondisi cuaca.',weather),
    act('Kembali ke Per Hari','Klik Per Hari untuk melihat prakiraan beberapa hari.',button('Per Hari','[aria-label="Filter rentang prakiraan cuaca"] button')),
    act('Riwayat Kendala','Klik Riwayat Kendala untuk melihat laporan proyek Bandung.',marker('pm-issue-history')),
    info('Riwayat dan dampak kendala','Perhatikan kategori, tingkat keparahan, estimasi hari tertunda, penanggung jawab, dan status penanganan. Laporan PM dapat digunakan Keuangan dan Direktur dalam pemantauan.',t('main article'),marker('pm-issue-history')),
    act('Lapor Kendala Baru','Klik tab Lapor Kendala Baru.',marker('pm-issue-new')),
    info('Isi laporan kendala','Isi judul, kategori, tingkat keparahan, tanggal kejadian, deskripsi, estimasi hari tertunda dan foto apabila diperlukan. Pastikan proyek terkait benar. Laporan dapat memengaruhi perhitungan risiko dan pemantauan antar-role. Tidak perlu menyimpan selama panduan.',marker('pm-issue-form')),
    act('Lihat kembali riwayat','Klik Riwayat Kendala untuk kembali ke daftar laporan.',marker('pm-issue-history')),
    ...archiveSteps(false),workflow,finish],
  Direktur:[intro('Direktur'),
    info('Beranda Eksekutif','Ringkasan menampilkan pengajuan menunggu persetujuan, pengajuan darurat, Early Warning dan jumlah proyek aktif.',title),
    info('Early Warning: Aman, Waspada, Kritis',riskDesc,marker('direktur-early-warning')),
    act('Buka Pemantauan Proyek','Klik kartu Early Warning untuk membuka daftar proyek.',marker('direktur-early-warning')),
    info('Daftar proyek','Periksa nama, lokasi, progres, status dan penanggung jawab. Gunakan aksi Pantau untuk membuka rincian proyek.',title),
    act('Pilih aksi proyek Surabaya','Klik tombol aksi proyek Rehabilitasi Drainase Surabaya.',aria('Aksi proyek SIM-SBY-01')),
    act('Pantau proyek','Klik Pantau pada menu aksi.',button('Pantau','[role="menuitem"]')),
    info('Pemantauan proyek','Panel asli menampilkan realisasi fisik, termin dan SP2D, kendala lapangan serta jumlah laporan. Informasi tersebut berasal dari PM dan Keuangan.',marker('project-monitoring-panel')),
    info('Risiko dan laporan lapangan','Bandingkan progres aktual dengan target termin; periksa kendala aktif dan estimasi dampaknya. Status Early Warning menjadi petunjuk risiko. Kurva S terperinci tersedia pada panel Peringatan Dini Keuangan.',marker('project-monitoring-panel')),
    act('Kembali ke Beranda','Klik Beranda untuk meninjau pengajuan material.',nav('beranda')),
    act('Buka Persetujuan Material','Klik pengajuan SIM-REQ-02 yang menunggu keputusan Direktur.',...requestRow('SIM-REQ-02')),
    info('Periksa pengajuan','Bandingkan kebutuhan, estimasi biaya, hasil validasi Keuangan, skema pembayaran dan pagu RAB. PO adalah Purchase Order atau dokumen pemesanan pembelian.',title),
    info('Keputusan Direktur','Setujui & Terbitkan PO akan menyelesaikan pengajuan, menerbitkan PO dan memperbarui sisa RAB pada aplikasi asli. Tolak / Minta Revisi mengembalikan pengajuan untuk diperbaiki. Saat latihan terpandu tidak perlu menyetujui.',button('Setujui & Terbitkan PO')),
    ...archiveSteps(false),workflow,finish],
  Keuangan:[intro('Keuangan'),
    info('Beranda Keuangan','Pantau sisa pagu RAB, peringatan risiko, proyek aktif dan antrean review material.',title),
    act('Buka Keuangan & Termin','Klik Keuangan & Termin untuk melihat daftar proyek.',nav('termin')),
    info('Daftar proyek','Menunggu Keuangan berarti kontrak/RAB/termin belum lengkap. Proyek latihan yang aktif sudah lengkap untuk membuka seluruh panel.',title),
    act('Pilih proyek Surabaya','Klik baris atau kartu Rehabilitasi Drainase Surabaya.',t('[data-tour="keuangan-buka-proyek"]',undefined,'SIM-SBY-01'),t('main [role="button"]',undefined,'SIM-SBY-01')),
    act('Buka Kelola Keuangan','Klik tab Kelola Keuangan untuk melihat data kontrak dan termin.',marker('keuangan-detail-keuangan')),
    info('Kontrak dan RAB','Nilai kontrak adalah nilai kesepakatan pekerjaan; pagu RAB adalah batas anggaran biaya proyek. Keuangan melengkapi data setelah proyek dibuat PM. Jangan mengubah nominal selama panduan.',marker('keuangan-form')),
    info('Jadwal termin','Perhatikan target kumulatif, nominal tagihan dan tenggat. Jumlah tagihan seluruh termin harus sama dengan kontrak; target termin terakhir mencapai 100%.',marker('keuangan-form')),
    act('Buka Peringatan Dini','Klik tab Peringatan Dini.',marker('keuangan-detail-peringatan')),
    info('Status Peringatan',riskDesc,marker('keuangan-status-peringatan')),
    info('Memahami Kurva S','Garis target merupakan rencana, realisasi merupakan laporan PM. Deviasi negatif berarti realisasi tertinggal. Perhatikan estimasi hari terlambat, kendala, dan dampak keuangan.',marker('keuangan-kurva-s')),
    act('Buka Progres & Kendala','Klik tab Progres & Kendala.',marker('keuangan-detail-monitoring')),
    info('Laporan PM','Progres fisik, catatan, foto, dan kendala yang dilaporkan PM membantu Keuangan menilai kesiapan pekerjaan dan penagihan.',marker('keuangan-progres-kendala')),
    act('Buka Berkas Checklist','Klik tab Berkas Checklist.',marker('keuangan-detail-berkas')),
    info('Status berkas','Dokumen wajib harus diperiksa. Diunggah berarti berkas dikirim; Terverifikasi berarti sudah diperiksa. Minta Revisi jika salah/kurang lengkap. Hasil pemeriksaan dapat terlihat oleh PM.',marker('keuangan-berkas-checklist')),
    info('Pemeriksaan dokumen','Gunakan Lihat Berkas untuk memeriksa isi, lalu verifikasi atau minta revisi sesuai kebutuhan. Dokumen latihan bukan dokumen perusahaan. Tidak perlu menyimpan perubahan selama panduan.',marker('keuangan-berkas-checklist')),
    act('Buka Penagihan & SP2D','Klik tab Penagihan & SP2D.',marker('keuangan-detail-penagihan')),
    info('Tahapan penagihan','Belum Siap berarti persyaratan belum terpenuhi; Siap Serah berarti siap diajukan; Diajukan ke Dinas berarti tagihan sudah disampaikan; Koreksi Dinas berarti perlu perbaikan; SP2D Cair berarti pencairan tercatat. SP2D adalah Surat Perintah Pencairan Dana.',marker('keuangan-penagihan-sp2d')),
    info('Status dan pencairan','Pengajuan tagihan serta pencatatan SP2D tersedia mengikuti status termin. Jangan mengajukan tagihan atau mencatat pencairan perusahaan selama latihan.',marker('keuangan-penagihan-sp2d')),
    act('Kembali ke Beranda','Klik Beranda untuk mempelajari validasi material.',nav('beranda')),
    act('Buka review material','Klik pengajuan SIM-REQ-01 yang menunggu Keuangan.',...requestRow('SIM-REQ-01')),
    info('Validasi material','Periksa item, kebutuhan, vendor, harga satuan dan pagu RAB. Pilih skema kas atau kredit. Keuangan memeriksa kebutuhan dan anggaran sebelum meneruskan ke Direktur.',title),
    info('Hasil validasi','Jika lengkap dan sesuai, Setujui & Teruskan ke Direktur. Jika perlu diperbaiki, pilih Tolak / Minta Revisi. PM dapat melihat status pembaruan. Jangan menyimpan keputusan selama panduan.',button('Setujui & Teruskan ke Direktur')),
    ...archiveSteps(true),
    act('Buka Kredit & Dinas','Klik menu Kredit & Dinas.',nav('contact')),
    info('Koordinasi Kredit Bank & Dinas','Halaman menampilkan mitra bank, fasilitas kredit konstruksi, dan direktori dinas pemberi kerja. Plafon adalah batas kredit, bunga biaya bunga, tenor jangka waktu, dan jatuh tempo batas pembayaran.',title),
    info('Pencarian koordinasi','Cari nama bank, proyek atau dinas untuk menyaring daftar.',marker('keuangan-kredit-cari')),
    act('Tambah Mitra Bank','Klik Tambah Mitra Bank untuk melihat formulir registrasi mitra.',marker('keuangan-tambah-mitra')),
    info('Identitas mitra bank','Nama bank, kontak dan catatan membantu koordinasi fasilitas kredit. Gunakan contoh fiktif, tidak perlu menyimpan.',t('[role="dialog"][aria-label="Tambah Mitra Bank Baru"] form')),
    act('Tutup formulir mitra','Klik X untuk kembali.',aria('Tutup modal bank')),
    act('Catat Koordinasi Bank','Klik Catat Koordinasi Bank untuk membuka formulir pencatatan kredit.',marker('keuangan-catat-koordinasi'),aria('Catat Kredit Bank')),
    info('Form koordinasi kredit','Pilih proyek dan mitra bank, periksa nomor fasilitas, plafon, suku bunga, tenor, tanggal koordinasi, jatuh tempo baru, status dan catatan. Informasi ini mendukung pemantauan pembiayaan.',marker('keuangan-kredit-form')),
    act('Tutup formulir koordinasi','Klik X untuk menutup latihan tanpa menyimpan.',marker('keuangan-kredit-tutup')),
    info('Kredit dan dinas','Catatan fasilitas kredit, informasi dinas dan ekspor laporan mendukung koordinasi pembiayaan proyek. Pada latihan, data tersebut fiktif.',title),workflow,finish],
  Administrator:[intro('Administrator'),
    info('Kelola Akun','Kelola akun, role, status akses dan penanggung jawab proyek.',title),
    info('Peran pengguna','Administrator mengelola akun; PM mengelola proyek; Keuangan mengelola data finansial; Direktur memantau dan memutuskan pengajuan. Hak akses mengikuti role.',title),
    act('Tambah Pengguna','Klik Tambah Pengguna untuk membuka formulir pendaftaran asli.',button('Tambah Pengguna'),aria('Tambah Pengguna')),
    info('Identitas akun dan role','Periksa nama, email, role, divisi, lokasi dan kontak. Sistem membuat password sementara untuk pengguna baru; pengguna mengganti password pada login pertama. Jangan masukkan identitas pribadi.',t('[role="dialog"][aria-label="Tambah Pengguna Baru"] form')),
    act('Tutup formulir pengguna','Klik X untuk menutup tanpa membuat akun.',aria('Tutup form pengguna')),
    act('Lihat proyek PM','Klik tanda perluas pada Raka (Latihan) untuk melihat proyek yang dipegang.',aria('Lihat proyek Raka (Latihan)'),t('main [role="button"]',undefined,'Raka (Latihan)')),
    info('Tanggung jawab proyek','Perhatikan proyek yang dipegang PM. Administrator dapat mengalihkan proyek kepada PM lain sesuai kebutuhan.',button('Alih PM')),
    act('Alih PM','Klik Alih PM pada salah satu proyek latihan.',button('Alih PM')),
    info('Form alih Project Manager','Pilih Project Manager aktif pengganti. Perpindahan tanggung jawab mengubah akses proyek. Dalam latihan terpandu, jangan simpan perubahan.',t('[role="dialog"][aria-label="Alihkan Project Manager"] form')),
    act('Tutup alih PM','Klik X untuk menutup formulir.',aria('Tutup alih PM')),
    act('Buka aksi akun','Klik menu aksi akun Rani (Latihan).',aria('Aksi akun Rani (Latihan)')),
    act('Nonaktifkan akun','Klik Nonaktifkan untuk mempelajari konfirmasi.',button('Nonaktifkan','[role="menuitem"]')),
    info('Status akun','Nonaktifkan akan mencegah login akun tersebut dan memutus sesi aktif pada aplikasi asli, tetapi riwayat proyek tetap tersimpan. Pastikan identitas dan kewenangan benar.',t('[role="dialog"] > div',undefined,'Nonaktifkan Akun')),
    act('Batalkan perubahan','Klik Batal pada konfirmasi.',button('Batal','[role="dialog"] button')),
    workflow,finish]
};

export function visibleTarget(targets:Target[]|undefined, interactive = false):HTMLElement|null {
  if (!targets) return null;
  const normalize=(value:string)=>value.replace(/\s+/g,' ').trim();
  for(const spec of targets) {
    for(const node of Array.from(document.querySelectorAll<HTMLElement>(spec.selector))) {
      if (!node.isConnected || !node.getClientRects().length || node.closest('[aria-hidden="true"]')) continue;
      const style=getComputedStyle(node);
      if(style.display==='none'||style.visibility==='hidden'||Number(style.opacity)===0) continue;
      let hidden=false;
      for(let parent=node.parentElement;parent;parent=parent.parentElement){
        const parentStyle=getComputedStyle(parent);
        if(parentStyle.display==='none'||parentStyle.visibility==='hidden'||Number(parentStyle.opacity)===0){hidden=true;break;}
      }
      if(hidden)continue;
      if(interactive && (node.matches(':disabled')||node.getAttribute('aria-disabled')==='true')) continue;
      const text=normalize(node.textContent??'');
      if(spec.text!==undefined&&text!==spec.text) continue;
      if(spec.contains!==undefined&&!text.includes(spec.contains)) continue;
      return node;
    }
  }
  return null;
}

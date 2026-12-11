
import type { DriveStep } from 'driver.js';
import type { UserRole } from '../../types/api';

type Guide = {
  title: string;
  description: string;
  menu?: string;
  target?: string;
  action?: boolean;
  optional?: boolean;
};

const guides: Record<UserRole, Guide[]> = {
  Administrator: [
    {
      title: 'Kelola Akun',
      description: 'Di sini Anda dapat mengelola akun pegawai, menentukan hak akses, dan mengaktifkan atau menonaktifkan akun.',
      menu: 'Kelola Akun',
    },
    {
      title: 'Mengenal Hak Akses',
      description: 'Hak akses menentukan fitur yang boleh digunakan oleh setiap pegawai. Alih PM berarti memindahkan tanggung jawab proyek ke Project Manager lain.',
    },
  ],
    
  Direktur: [
    {
      title: 'Beranda Eksekutif',
      description: 'Halaman ini menampilkan ringkasan pengajuan material, kebutuhan darurat, peringatan risiko, dan jumlah proyek aktif.',
      menu: 'Beranda',
    },
    {
      title: 'Mengenal Early Warning',
      description: 'Early Warning adalah peringatan dini kondisi proyek. Aman berarti belum ada risiko yang terdeteksi, Waspada berarti perlu perhatian, dan Kritis berarti perlu penanganan segera.',
      target: '[data-tour="direktur-early-warning"]',
      action: true,
    },
    {
      title: 'Pemantauan Proyek',
      description: 'Halaman ini membantu Direktur memantau perkembangan pekerjaan, kondisi anggaran, serta penanggung jawab setiap proyek.',
      menu: 'Pemantauan Proyek',
    },
    {
      title: 'Daftar Proyek',
      description: 'Tabel ini menampilkan proyek yang dipantau. Perhatikan informasi progres, kondisi proyek, dan gunakan fitur Pantau untuk melihat rincian proyek.',
      target: 'main .pantera-card-table',
      optional: true,
    },
    {
      title: 'Persetujuan Material',
      description: 'Direktur memeriksa pengajuan material yang telah ditinjau Keuangan. Pengajuan dapat disetujui atau diminta revisi. PO merupakan dokumen pemesanan pembelian.',
    },
    {
      title: 'Buka Arsip Keuangan',
      description: 'Selanjutnya kita akan mempelajari pengarsipan dokumen perusahaan. Klik menu Arsip Keuangan yang sedang disorot.',
      menu: 'Arsip Keuangan',
      action: true,
    },
   
    {
      title: 'Mengenal Arsip Keuangan',
      description: 'Repositori Arsip menyimpan informasi dokumen proyek. Arsip Digital berbentuk berkas elektronik, Arsip Fisik berbentuk dokumen yang disimpan pada lokasi tertentu, sedangkan Arsip Hibrida memiliki bentuk digital dan fisik. Sebagai Direktur, Anda dapat meninjau arsip tanpa perlu membuat catatan baru.',
    },
    {
      title: 'Mengenal Folder Proyek',
      description: 'Bagian yang disorot menampilkan folder-folder proyek. Setiap folder membantu mengelompokkan dokumen berdasarkan proyek, sehingga arsip tidak tercampur. Perhatikan nama proyek, jumlah berkas, dan warna folder.',
      target: '[data-tour="arsip-folder-proyek"]',
      optional: true,
    },
    {
      title: 'Buka Folder Proyek',
      description: 'Sekarang klik salah satu folder yang disorot untuk melihat arsip yang berkaitan dengan proyek tersebut. Membuka folder tidak mengubah atau menghapus dokumen.',
      target: '[data-tour="arsip-folder-proyek"] [data-tour="arsip-folder-item"]',
      action: true,
      optional: true,
    },
    {
      title: 'Mencari Dokumen Arsip',
      description: 'Gunakan kolom pencarian untuk menemukan dokumen berdasarkan judul, kode arsip, nomor surat, atau informasi proyek. Anda juga dapat menggunakan filter yang tersedia untuk mempersempit hasil pencarian.',
      target: 'input[aria-label="Cari kode arsip, judul dokumen, nomor surat, atau proyek"]',
      optional: true,
    },
    {
      title: 'Memeriksa Informasi Arsip',
      description: 'Saat meninjau dokumen, periksa identitas arsip, proyek terkait, jenis penyimpanan, serta informasi file atau lokasi fisik. Informasi ini membantu Direktur menemukan dokumen pendukung ketika memantau kondisi dan administrasi proyek.',
    },
    {
      title: 'Hak Akses Arsip Direktur',
      description: 'Direktur menggunakan Repositori Arsip terutama untuk menelusuri dan memeriksa dokumen. Pencatatan arsip baru serta perubahan lokasi penyimpanan dilakukan melalui peran yang memiliki izin. Jangan mengubah informasi arsip di luar kewenangan pengguna.',
    },
  ],

  
  Keuangan: [
    {
      title: 'Beranda Keuangan',
      description: 'Ini adalah halaman awal Keuangan. Di sini Anda dapat memantau informasi proyek dan pekerjaan yang membutuhkan perhatian.',
      menu: 'Beranda',
    },
    {
      title: 'Buka Keuangan & Termin',
      description: 'Menu ini digunakan untuk mengelola informasi keuangan dan tahapan pembayaran proyek, serta memantau peringatan risiko, progres, kendala, dan dokumen.',
      menu: 'Keuangan & Termin',
      action: true,
    },
    {
      title: 'Pilih Proyek',
      description: 'Di halaman ini tersedia daftar proyek, pencarian, dan status proyek. Status Menunggu Data Keuangan berarti informasi keuangan proyek belum lengkap. Klik salah satu proyek untuk mempelajari rinciannya.',
      target: '[data-tour="keuangan-buka-proyek"]',
      action: true,
      optional: true,
    },
   
    {
      title: 'Memahami Formulir Keuangan Proyek',
      description: 'Ini adalah formulir untuk melengkapi informasi keuangan proyek. Nilai Kontrak merupakan nilai pekerjaan yang disepakati. Pagu RAB adalah batas anggaran biaya proyek. Jadwal Termin mengatur tahapan pembayaran sesuai kesepakatan. Informasi ini digunakan dalam pemantauan anggaran dan proses pembayaran. Selama tutorial, Anda tidak perlu mengubah data atau menekan tombol Simpan.',
      target: '[data-tour="keuangan-form"]',
      optional: true,
    },
    
    {
      title: 'Peringatan Dini',
      description: 'Fitur ini membantu Keuangan memantau risiko keterlambatan dan kondisi proyek. Klik tab Peringatan Dini untuk melihat hasil analisis sistem.',
      target: '[data-tour="keuangan-detail-peringatan"]',
      action: true,
      optional: true,
    },
    {
      title: 'Memahami Status Peringatan',
      description: 'Perhatikan status proyek yang disorot. Aman berarti indikator risiko masih dalam batas normal. Waspada berarti ada kondisi yang perlu diperhatikan dan dipantau. Kritis berarti ditemukan risiko serius yang memerlukan penanganan segera. Status ini membantu Keuangan dan Direktur menentukan prioritas pemantauan proyek.',
      target: '[data-tour="keuangan-status-peringatan"]',
      optional: true,
    },

    {
      title: 'Memahami Kurva S',
      description: 'Kurva S membandingkan target pekerjaan dengan realisasi di lapangan. Garis target menunjukkan progres yang seharusnya dicapai, sedangkan garis realisasi menunjukkan pekerjaan yang sudah dilaporkan Project Manager. Deviasi adalah selisih keduanya. Jika realisasi tertinggal dari target, proyek berpotensi mengalami keterlambatan. Perhatikan juga estimasi hari terlambat dan dampaknya terhadap keuangan proyek.',
      target: '[data-tour="keuangan-kurva-s"]',
      optional: true,
    },
    
    {
      title: 'Progres & Kendala',
      description: 'Di halaman ini, Keuangan memantau perkembangan pekerjaan dan hambatan yang dilaporkan Project Manager. Klik tab Progres & Kendala untuk melihat informasinya.',
      target: '[data-tour="keuangan-detail-monitoring"]',
      action: true,
      optional: true,
    },
    {
      title: 'Memahami Laporan Progres dan Kendala',
      description: 'Panel ini membantu Keuangan memeriksa laporan perkembangan fisik pekerjaan dan kendala di lapangan. Progres fisik menunjukkan seberapa jauh pekerjaan telah dilaksanakan, sedangkan kendala merupakan hambatan yang memengaruhi pelaksanaan proyek. Informasi dari Project Manager ini membantu Keuangan memantau kondisi proyek dan mempertimbangkan proses pembayaran termin. Perubahan data terkait akan disinkronkan antarakun oleh PANTERA.',
      target: '[data-tour="keuangan-progres-kendala"]',
      optional: true,
    },
    
    {
      title: 'Buka Berkas Checklist',
      description: 'Klik tab Berkas Checklist untuk memeriksa kelengkapan dokumen termin yang dikirim Project Manager. Dokumen ini perlu diperiksa sebelum proses penagihan dilanjutkan.',
      target: '[data-tour="keuangan-detail-berkas"]',
      action: true,
      optional: true,
    },
    {
      title: 'Memahami Berkas Checklist',
      description: 'Panel ini menampilkan dokumen yang diperlukan untuk proses pembayaran termin. Dokumen Wajib menunjukkan jumlah berkas yang dipersyaratkan, Diunggah berarti berkas sudah dikirim, dan Terverifikasi berarti sudah diperiksa serta disetujui Keuangan. Gunakan Lihat Berkas untuk memeriksa dokumen. Jika sesuai, dokumen dapat diverifikasi. Jika masih salah atau kurang lengkap, gunakan Minta Revisi agar Project Manager dapat memperbaikinya. Selama tutorial, Anda tidak perlu melakukan verifikasi atau menyimpan perubahan sungguhan.',
      target: '[data-tour="keuangan-berkas-checklist"]',
      optional: true,
    },
    
    {
      title: 'Buka Penagihan & SP2D',
      description: 'Klik tab Penagihan & SP2D untuk mempelajari proses penagihan pembayaran proyek, mulai dari pemeriksaan kelengkapan dokumen hingga pencatatan pencairan.',
      target: '[data-tour="keuangan-detail-penagihan"]',
      action: true,
      optional: true,
    },
    {
      title: 'Memahami Penagihan & SP2D',
      description: 'Panel ini digunakan untuk mengelola tahapan pembayaran termin. Belum Siap berarti persyaratan belum terpenuhi. Siap Serah berarti dokumen siap diajukan. Diajukan ke Dinas berarti tagihan telah disampaikan kepada dinas terkait. Koreksi Dinas berarti ada dokumen atau informasi yang perlu diperbaiki. SP2D Cair berarti pencairan dana telah dicatat. SP2D adalah Surat Perintah Pencairan Dana. Perubahan status ini membantu pemantauan keuangan proyek. Selama tutorial, Anda tidak perlu mengajukan tagihan atau menyimpan perubahan sungguhan.',
      target: '[data-tour="keuangan-penagihan-sp2d"]',
      optional: true,
    },
    
    {
      title: 'Alur Kerja: Project Manager ke Keuangan',
      description: 'Project Manager mencatat progres fisik, kendala lapangan, pengajuan material, dan dokumen termin proyek. Informasi terkait kemudian dapat dipantau Keuangan melalui Progres & Kendala, Berkas Checklist, serta fitur pengajuan material. Bu Rita tidak perlu mencatat ulang laporan yang sudah dikirim PM.',
    },
    {
      title: 'Alur Kerja: Keuangan ke Direktur',
      description: 'Keuangan melengkapi nilai kontrak dan RAB, memeriksa pengajuan material, memverifikasi berkas, serta mengelola penagihan termin. Informasi yang relevan digunakan dalam pemantauan proyek dan proses persetujuan Direktur. Pengajuan material yang memerlukan keputusan Direktur akan mengikuti alur persetujuan sesuai statusnya.',
    },
    {
      title: 'Pembaruan Data Antar-Akun',
      description: 'PANTERA memiliki mekanisme sinkronisasi data antar-akun. Ketika PM, Keuangan, atau Direktur memperbarui informasi, bagian lain yang berkaitan dapat menampilkan data terbaru setelah proses sinkronisasi. Contohnya, laporan progres PM dapat memengaruhi pemantauan risiko, sedangkan keputusan material Direktur dapat dilihat kembali dalam alur pengajuan. Pembaruan tidak selalu muncul seketika.',
    },

    {
      title: 'Buka Arsip Keuangan',
      description: 'Sekarang kita akan mempelajari penyimpanan dokumen. Klik menu Arsip Keuangan.',
      menu: 'Arsip Keuangan',
      action: true,
    },
    
    
    {
      title: 'Mengenal Repositori Arsip',
      description: 'Repositori Arsip adalah tempat mencatat dan menemukan dokumen perusahaan. Dokumen dapat berupa file digital, berkas fisik, atau keduanya. Gunakan pencarian dan filter untuk menemukan arsip berdasarkan informasi yang tersedia.',
    },
   
    {
      title: 'Memahami Folder Proyek',
      description: 'Bagian ini menampilkan folder-folder proyek. Setiap folder mengelompokkan arsip berdasarkan proyek agar dokumen tidak tercampur. Warna folder membantu membedakan tampilan, sedangkan jumlah berkas menunjukkan banyaknya arsip yang tercatat pada proyek tersebut.',
      target: '[data-tour="arsip-folder-proyek"]',
      optional: true,
    },
    {
      title: 'Buka Salah Satu Folder',
      description: 'Sekarang klik folder yang disorot. PANTERA akan menampilkan arsip berdasarkan proyek yang dipilih. Ini hanya mengubah tampilan daftar arsip, bukan menghapus atau memindahkan dokumen.',
      target: '[data-tour="arsip-folder-proyek"] [data-tour="arsip-folder-item"]',
      action: true,
      optional: true,
    },
    {
      title: 'Buat Catatan Arsip',
      description: 'Sekarang kita akan mencoba membuka formulir pembuatan arsip. Klik tombol Catat Arsip Baru yang disorot. Membuka formulir ini belum menyimpan data apa pun.',
      target: '[data-tour="arsip-catat-baru"]',
      action: true,
    },
    {
      title: 'Mengenal Formulir Arsip',
      description: 'Formulir ini digunakan untuk mencatat identitas dan lokasi penyimpanan dokumen. Pilih proyek yang sesuai, isi identitas dokumen dan jenis penyimpanannya. Digital berarti dokumen berbentuk file elektronik, Fisik berarti dokumen kertas dengan lokasi penyimpanan, sedangkan Hibrida berarti tersedia dalam kedua bentuk. Untuk latihan ini, tidak perlu mengisi atau menyimpan data.',
      target: '[data-tour="arsip-form-baru"]',
      optional: true,
    },
    {
      title: 'Tutup Formulir Arsip',
      description: 'Sekarang klik tombol X yang disorot untuk menutup formulir. Karena tidak ada data yang disimpan, latihan ini tidak akan menambah catatan arsip perusahaan.',
      target: '[data-tour="arsip-tutup-form"]',
      action: true,
    },
    {
      title: 'Buka Kredit & Dinas',
      description: 'Selanjutnya, klik Kredit & Dinas untuk mempelajari informasi bank, fasilitas pembiayaan, dan koordinasi dengan dinas.',
      menu: 'Kredit & Dinas',
      action: true,
    },
    
    {
      title: 'Mengenal Kredit & Dinas',
      description: 'Halaman ini digunakan untuk memantau koordinasi pembiayaan proyek dengan bank serta informasi dinas terkait. Di sini Anda dapat mencari catatan kredit, mengenal mitra bank, dan mencatat koordinasi pembiayaan.',
    },
    {
      title: 'Mencari Informasi Kredit',
      description: 'Gunakan kolom pencarian untuk menemukan catatan berdasarkan nama bank, proyek, atau dinas. Pencarian hanya menyaring informasi yang ditampilkan, bukan mengubah datanya.',
      target: '[data-tour="keuangan-kredit-cari"]',
      optional: true,
    },
    {
      title: 'Mengenal Mitra Bank',
      description: 'Mitra Bank adalah bank yang bekerja sama dalam pembiayaan proyek. Tombol Tambah Mitra Bank digunakan untuk mendaftarkan informasi bank yang belum tercatat. Selama tutorial, Anda tidak perlu menambahkan bank sungguhan.',
      target: '[data-tour="keuangan-tambah-mitra"]',
      optional: true,
    },
    {
      title: 'Buka Form Koordinasi Bank',
      description: 'Sekarang klik Catat Koordinasi Bank untuk mempelajari cara mencatat fasilitas pembiayaan proyek. Membuka formulir tidak akan menyimpan data.',
      target: '[data-tour="keuangan-catat-koordinasi"]',
      action: true,
    },
    {
      title: 'Memahami Form Koordinasi Kredit',
      description: 'Formulir ini digunakan untuk mencatat informasi koordinasi pembiayaan. Plafon adalah batas kredit yang disediakan bank, suku bunga adalah biaya bunga pinjaman, tenor adalah jangka waktu kredit, dan jatuh tempo adalah batas waktu kewajiban pembayaran. Pastikan informasi proyek dan mitra bank sesuai sebelum melakukan pencatatan sungguhan.',
      target: '[data-tour="keuangan-kredit-form"]',
      optional: true,
    },
    {
      title: 'Tutup Formulir Koordinasi',
      description: 'Sekarang klik tombol tutup yang disorot. Kita tidak perlu menyimpan data apa pun selama latihan.',
      target: '[data-tour="keuangan-kredit-tutup"]',
      action: true,
    },
    {
      title: 'Hubungan Kredit, Dinas, dan Proyek',
      description: 'Catatan pembiayaan membantu Keuangan mengetahui fasilitas kredit yang berkaitan dengan proyek. Informasi dinas digunakan untuk memahami pihak pemberi kerja dan koordinasi administratif. Data proyek, progres, dokumen, dan penagihan dari bagian lain PANTERA membantu Keuangan memantau keseluruhan pekerjaan.',
    },
  ],

  ProjectManager: [
    {
      title: 'Beranda Project Manager',
      description: 'Di sini Anda dapat melihat proyek yang menjadi tanggung jawab Anda dan membuka rincian pekerjaan.',
      menu: 'Beranda',
    },
    {
      title: 'Progres dan Material',
      description: 'Progres fisik menunjukkan perkembangan pekerjaan di lapangan. Pengajuan material digunakan untuk meminta kebutuhan bahan proyek.',
    },
    {
      title: 'Kendala Proyek',
      description: 'Gunakan halaman ini untuk mencatat hambatan pekerjaan serta memperbarui status penyelesaiannya.',
      menu: 'Kendala Proyek',
    },
    {
      title: 'Arsip Proyek',
      description: 'Arsip digunakan untuk mencari dokumen pekerjaan. Dokumen dapat disimpan sebagai file digital maupun berkas fisik.',
      menu: 'Arsip Keuangan',
    },
  ],
};

export function getTourSteps(role: UserRole): DriveStep[] {
  const mobile = window.matchMedia('(max-width: 767px)').matches;

  const steps: Guide[] = [
    {
      title: 'Selamat Datang di PANTERA',
      description: 'Panduan ini akan membantu Anda mengenal aplikasi. Ikuti petunjuk pada layar untuk mempelajari fitur-fitur yang tersedia.',
    },
    ...guides[role],
  ];

  return steps.map(({ title, description, menu, target, action, optional }) => ({
    element: target || (menu
      ? mobile
        ? 'nav[aria-label="Navigasi bawah mobile"]'
        : `nav[aria-label="Navigasi utama"] button[aria-label="${menu}"]`
      : undefined),
    ...(target ? { waitForElement: 5000 } : {}),
    ...(optional ? { skipMissingElement: true } : {}),
    ...(action ? { advanceOn: 'click' } : {}),
    popover: {
      title,
      description,
      ...(action ? { instruction: 'Klik bagian yang disorot untuk melanjutkan.' } : {}),
    },
  }));
}

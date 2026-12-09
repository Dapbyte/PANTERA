import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UiFeedbackProvider } from '../src/context/UiFeedbackContext';
import { RealtimeSyncProvider } from '../src/context/RealtimeSyncContext';
import { AdminProyekDetailPage } from '../src/pages/admin/AdminProyekDetailPage';
import {
  earlyWarningService,
  materialService,
  progressService,
  projectService,
  terminService,
} from '../src/services';
import { api } from '../src/lib/api';

vi.mock('../src/services', async () => {
  const actual = await vi.importActual<typeof import('../src/services')>('../src/services');
  return {
    ...actual,
    projectService: {
      ...actual.projectService,
      getProjectDetail: vi.fn(),
    },
    progressService: {
      ...actual.progressService,
      list: vi.fn(),
    },
    materialService: {
      ...actual.materialService,
      list: vi.fn(),
    },
    earlyWarningService: {
      ...actual.earlyWarningService,
      analyzeProject: vi.fn(),
    },
    terminService: {
      ...actual.terminService,
      listByProject: vi.fn(),
      getChecklist: vi.fn(),
      uploadDokumen: vi.fn(),
    },
  };
});

describe('Termin Photo Shortcut from Progres Fisik', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('terminService.uploadDokumen supports reusing progress photo or uploading a File', async () => {
    const postSpy = vi.spyOn(api, 'post').mockResolvedValue({
      data: { data: { dokumen: {}, checklist: {} } },
    });

    const actualServices = await vi.importActual<typeof import('../src/services')>('../src/services');
    await actualServices.terminService.uploadDokumen(10, {
      jenis_dokumen: 'foto_progres',
      id_progres: 77,
      foto_path: 'progres/sample.jpg',
    });

    expect(postSpy).toHaveBeenCalledWith('/termin/10/dokumen', {
      jenis_dokumen: 'foto_progres',
      id_progres: 77,
      foto_path: 'progres/sample.jpg',
    });

    postSpy.mockRestore();
  });

  it('AdminProyekDetailPage lets PM attach a Progres Fisik photo directly to foto_progres termin checklist', async () => {
    vi.mocked(projectService.getProjectDetail).mockResolvedValue({
      proyek: {
        id_proyek: 1,
        kode_proyek: 'PRJ-2026-001',
        nama_proyek: 'Pembangunan Gedung Kantor',
        dinas_pemberi_kerja: 'Dinas PU',
        nilai_kontrak: 1000000000,
        tanggal_mulai: '2026-01-01',
        tanggal_selesai: '2026-12-31',
        status_proyek: 'Aktif',
        lokasi: 'Sidoarjo',
        siap_keuangan: true,
        status_data_keuangan: 'Lengkap',
      },
      rekap_progres: {
        jumlah_laporan: 1,
        persentase_realisasi_terakhir: 35,
        tanggal_lapor_terakhir: '2026-06-10',
      },
      termin: [],
      material_terbaru: [],
      kendala_terbuka: 0,
    } as never);

    vi.mocked(progressService.list).mockResolvedValue([
      {
        id_progres: 501,
        id_proyek: 1,
        id_pelapor: 2,
        tanggal_lapor: '2026-06-10',
        persentase_realisasi: 35,
        deskripsi_pekerjaan: 'Pengecoran pondasi blok A selesai',
        path_foto: 'progres/cor-pondasi.jpg',
        foto_paths: ['progres/cor-pondasi.jpg'],
        verifikasi_pengawas: true,
      },
    ]);

    vi.mocked(materialService.list).mockResolvedValue([]);
    vi.mocked(earlyWarningService.analyzeProject).mockResolvedValue({
      id_proyek: 1,
      kode_proyek: 'PRJ-2026-001',
      nama_proyek: 'Pembangunan Gedung Kantor',
      status: 'Hijau',
      skor_risiko: 10,
      ringkasan: 'Aman',
      faktor: [],
    } as never);

    vi.mocked(terminService.listByProject).mockResolvedValue([
      {
        id_termin: 12,
        nomor_termin: 1,
        target_persentase: 30,
        nilai_tagihan: 300000000,
        tenggat_waktu: '2026-07-01',
        status_penagihan: 'Belum Diajukan',
        estimasi_kerugian: 0,
        tanggal_pengajuan: null,
        nomor_surat_serah: null,
        nomor_sp2d: null,
        tanggal_cair: null,
        catatan_koreksi_dinas: null,
        checklist: { terunggah: 0, terverifikasi: 0, total_wajib: 4 },
      },
    ]);

    vi.mocked(terminService.getChecklist).mockResolvedValue({
      termin: {
        id_termin: 12,
        id_proyek: 1,
        nomor_termin: 1,
        target_persentase: 30,
        nilai_tagihan: 300000000,
        tenggat_waktu: '2026-07-01',
        status_penagihan: 'Belum Diajukan',
        estimasi_kerugian: 0,
        catatan_koreksi_dinas: null,
      },
      dokumen_wajib: [
        {
          jenis_dokumen: 'foto_progres',
          label: 'Dokumentasi foto progres (lampiran berkas dinas)',
          diunggah: false,
          id_dokumen: null,
          path_file: null,
          url: null,
          file_api_url: null,
          status_verifikasi: false,
          catatan_revisi: null,
        },
      ],
      ringkasan: { terunggah: 0, terverifikasi: 0, total_wajib: 4 },
      peringatan: null,
    });

    vi.mocked(terminService.uploadDokumen).mockResolvedValue({
      dokumen: {} as never,
      checklist: {} as never,
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    window.history.replaceState({}, '', '/?view=termin');

    render(
      <QueryClientProvider client={queryClient}>
        <RealtimeSyncProvider>
          <UiFeedbackProvider>
            <AdminProyekDetailPage proyekId={1} onBack={vi.fn()} />
          </UiFeedbackProvider>
        </RealtimeSyncProvider>
      </QueryClientProvider>
    );

    const shortcutBtn = await screen.findByRole('button', {
      name: /Ambil dari Progres \(1\)/i,
    });
    fireEvent.click(shortcutBtn);

    const dialog = await screen.findByRole('dialog', {
      name: /Pilih Foto dari Progres Fisik/i,
    });
    expect(dialog).toBeInTheDocument();

    const photoCardBtn = screen.getByRole('button', {
      name: /Pengecoran pondasi blok A selesai/i,
    });
    fireEvent.click(photoCardBtn);

    await waitFor(() => {
      expect(terminService.uploadDokumen).toHaveBeenCalledWith(12, {
        jenis_dokumen: 'foto_progres',
        id_progres: 501,
        foto_path: 'progres/cor-pondasi.jpg',
      });
    });
  });

  it('AdminProyekDetailPage renders Progres Fisik with top tab navbar, pagination, and without supervisor verification buttons', async () => {
    vi.mocked(projectService.getProjectDetail).mockResolvedValue({
      proyek: {
        id_proyek: 1,
        kode_proyek: 'PRJ-2026-001',
        nama_proyek: 'Pembangunan Gedung Kantor',
        dinas_pemberi_kerja: 'Dinas PU',
        nilai_kontrak: 1000000000,
        tanggal_mulai: '2026-01-01',
        tanggal_selesai: '2026-12-31',
        status_proyek: 'Aktif',
        lokasi: 'Sidoarjo',
        siap_keuangan: true,
        status_data_keuangan: 'Lengkap',
      },
      rekap_progres: {
        jumlah_laporan: 6,
        persentase_realisasi_terakhir: 60,
        tanggal_lapor_terakhir: '2026-06-15',
      },
      termin: [],
      material_terbaru: [],
      kendala_terbuka: 0,
    } as never);

    vi.mocked(progressService.list).mockResolvedValue(
      Array.from({ length: 6 }, (_, idx) => ({
        id_progres: 600 + idx,
        id_proyek: 1,
        id_pelapor: 2,
        tanggal_lapor: `2026-06-1${idx}`,
        persentase_realisasi: (idx + 1) * 10,
        deskripsi_pekerjaan: `Laporan progres ke-${idx + 1}`,
        path_foto: null,
        foto_paths: [],
        verifikasi_pengawas: false,
        pelapor: { id_pengguna: 2, nama: 'Odd Dellarobia' },
      }))
    );

    vi.mocked(materialService.list).mockResolvedValue([]);
    vi.mocked(earlyWarningService.analyzeProject).mockResolvedValue({
      id_proyek: 1,
      kode_proyek: 'PRJ-2026-001',
      nama_proyek: 'Pembangunan Gedung Kantor',
      status: 'Aman',
      skor_risiko: 10,
      ringkasan: 'Aman',
      faktor: [],
    } as never);
    vi.mocked(terminService.listByProject).mockResolvedValue([]);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    window.history.replaceState({}, '', '/?view=progres');

    render(
      <QueryClientProvider client={queryClient}>
        <RealtimeSyncProvider>
          <UiFeedbackProvider>
            <AdminProyekDetailPage proyekId={1} onBack={vi.fn()} />
          </UiFeedbackProvider>
        </RealtimeSyncProvider>
      </QueryClientProvider>
    );

    const riwayatTab = await screen.findByRole('tab', { name: /Riwayat \(6\)/i });
    const formTab = screen.getByRole('tab', { name: /Form Laporan Progres Kerjaan/i });
    expect(riwayatTab).toBeInTheDocument();
    expect(formTab).toBeInTheDocument();

    expect(await screen.findByText('Laporan progres ke-1')).toBeInTheDocument();
    expect(screen.queryByText('Laporan progres ke-6')).not.toBeInTheDocument();
    expect(screen.queryByText(/Verif\. Pengawas/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Berikutnya' }));
    expect(await screen.findByText('Laporan progres ke-6')).toBeInTheDocument();

    fireEvent.click(formTab);
    expect(screen.getByRole('button', { name: /Simpan laporan/i })).toBeInTheDocument();
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UiFeedbackProvider } from '../src/context/UiFeedbackContext';
import { AdminKendalaPage } from '../src/pages/admin/AdminKendalaPage';
import {
  authService,
  earlyWarningService,
  kendalaService,
  projectService,
  type EarlyWarningAnalysis,
  type KendalaLapangan,
  type ProjectListItem,
} from '../src/services';

vi.mock('../src/services', async () => {
  const actual = await vi.importActual<typeof import('../src/services')>('../src/services');
  return {
    ...actual,
    authService: {
      ...actual.authService,
      getCurrentUser: vi.fn(),
    },
    projectService: {
      ...actual.projectService,
      getProjects: vi.fn(),
    },
    kendalaService: {
      ...actual.kendalaService,
      list: vi.fn(),
      create: vi.fn(),
    },
    earlyWarningService: {
      ...actual.earlyWarningService,
      getProjectAnalysis: vi.fn(),
    },
  };
});

describe('AdminKendalaPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(authService.getCurrentUser).mockReturnValue({
      id_pengguna: 2,
      nama: 'Odd Dellarobia',
      email: 'pm@pantera.local',
      peran: 'ProjectManager',
      status_aktif: true,
    });
  });

  it('uses unified single card tabs, submits standalone judul + Tenaga Kerja without required photos, and displays non-clickable backend weather', async () => {
    const mockProjects: ProjectListItem[] = [
      {
        id_proyek: 1,
        kode_proyek: 'P001',
        nama_proyek: 'Jembatan Uji',
        dinas_pemberi_kerja: 'Dinas PUPR',
        lokasi: 'Surabaya',
        tanggal_mulai: '2026-01-01',
        tanggal_selesai: '2026-12-31',
        status_proyek: 'Menunggu Data Keuangan',
        siap_keuangan: false,
        posisi_termin_berjalan: null,
        progres_fisik_terakhir: { persentase_realisasi: 0, tanggal_lapor: null },
      },
    ];

    vi.mocked(projectService.getProjects).mockResolvedValueOnce(mockProjects);
    vi.mocked(kendalaService.list).mockResolvedValue([] as KendalaLapangan[]);
    vi.mocked(earlyWarningService.getProjectAnalysis).mockResolvedValue({
      id_proyek: 1,
      kode_proyek: 'P001',
      nama_proyek: 'Jembatan Uji',
      lokasi: 'Surabaya',
      status_proyek: 'Menunggu Data Keuangan',
      tanggal_evaluasi: '2026-12-03',
      status: 'Waspada',
      termin_berjalan: null,
      cuaca: {
        tersedia: true,
        hari_hujan_ringan: 1,
        hari_hujan_lebat: 0,
        estimasi_hari_tertunda: 1,
        harian: [
          {
            tanggal: '2026-12-03',
            kode_cuaca: 61,
            suhu_maks: 31,
            kelembapan: 80,
            presipitasi_mm: 8.5,
          },
        ],
      },
      progres: {
        realisasi_terakhir: 0,
        tanggal_lapor_terakhir: null,
        target_ekspektasi: null,
        deviasi_poin: null,
        gap_ke_target_termin: null,
        laju_per_hari: null,
      },
      prediksi: {
        hari_terlambat_progres: 0,
        hari_terlambat_kendala: 0,
        hari_terlambat_cuaca: 1,
        estimasi_hari_terlambat: 1,
      },
      skor_kendala: 0,
      kendala_aktif: [],
      faktor_penyebab: [],
      kurva_s: { target: [], realisasi: [] },
      rekomendasi: { sumber: 'rule', teks: 'Pantau cuaca hujan ringan.' },
    });

    vi.mocked(kendalaService.create).mockResolvedValueOnce({
      kendala: {
        id_kendala: 99,
        id_proyek: 1,
        id_progres: null,
        judul_kendala: 'Kekurangan tukang las',
        tanggal_kejadian: '2026-12-03',
        kategori_kendala: 'Tenaga Kerja',
        tingkat_keparahan: 'Berat',
        deskripsi_kendala: 'Kekurangan tukang las bersertifikat',
        estimasi_hari_tertunda: 4,
        penanggung_jawab: 'Mandor Budi',
        status_penanganan: 'Aktif',
        tanggal_resolved: null,
        catatan_penyelesaian: null,
        path_foto: null,
      },
      early_warning: { status: 'Waspada' } as EarlyWarningAnalysis,
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { container } = render(
      <QueryClientProvider client={qc}>
        <UiFeedbackProvider>
          <AdminKendalaPage />
        </UiFeedbackProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Lapor Kendala Baru' })).toBeInTheDocument();
      expect(screen.getByText(/Prakiraan Cuaca Lokasi Proyek/i)).toBeInTheDocument();
    });

    // Weather card harus non-klik dan tidak memiliki button atau link di dalamnya
    const weatherSlider = await screen.findByTestId('weather-cards-slider');
    const weatherCard = weatherSlider.querySelector('.pointer-events-none');
    expect(weatherCard).not.toBeNull();
    expect(weatherSlider.querySelectorAll('button, a').length).toBe(0);

    fireEvent.click(screen.getByRole('tab', { name: 'Lapor Kendala Baru' }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Banjir akses jalan/i)).toBeInTheDocument();
    });

    expect(screen.getByText('Ambil Foto')).toBeInTheDocument();
    expect(screen.getByText('Pilih Galeri')).toBeInTheDocument();
    expect(container.querySelector('input[capture="environment"]')).not.toBeNull();

    fireEvent.change(screen.getByPlaceholderText(/Banjir akses jalan/i), {
      target: { value: 'Kekurangan tukang las' },
    });

    // Pilih Kategori Tenaga Kerja dan Keparahan Berat lewat CustomSelect
    fireEvent.click(screen.getByRole('button', { name: 'Kategori kendala' }));
    fireEvent.click(screen.getByRole('option', { name: 'Tenaga Kerja' }));

    fireEvent.click(screen.getByRole('button', { name: 'Tingkat keparahan' }));
    fireEvent.click(screen.getByRole('option', { name: 'Berat' }));

    fireEvent.change(screen.getByPlaceholderText(/Jelaskan kondisi hambatan lapangan/i), {
      target: { value: 'Kekurangan tukang las bersertifikat' },
    });

    const estimasiInput = screen.getByLabelText('Estimasi hari tertunda');
    fireEvent.focus(estimasiInput);
    fireEvent.change(estimasiInput, { target: { value: '4' } });
    fireEvent.blur(estimasiInput);

    fireEvent.click(screen.getByRole('button', { name: /Kirim laporan/i }));

    await waitFor(() => {
      expect(kendalaService.create).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          judul_kendala: 'Kekurangan tukang las',
          kategori_kendala: 'Tenaga Kerja',
          tingkat_keparahan: 'Berat',
          deskripsi_kendala: 'Kekurangan tukang las bersertifikat',
          estimasi_hari_tertunda: 4,
          penanggung_jawab: 'Odd Dellarobia',
          fotos: [],
        }),
        expect.any(Function)
      );
    });
  });

  it('renders Riwayat Kendala as Facebook-style feed cards with dynamic portrait/landscape photo framing', async () => {
    vi.mocked(projectService.getProjects).mockResolvedValueOnce([
      {
        id_proyek: 1,
        kode_proyek: 'P001',
        nama_proyek: 'Jembatan Uji',
        dinas_pemberi_kerja: 'Dinas PUPR',
        lokasi: 'Surabaya',
        tanggal_mulai: '2026-01-01',
        tanggal_selesai: '2026-12-31',
        status_proyek: 'Aktif',
        siap_keuangan: true,
        posisi_termin_berjalan: null,
        progres_fisik_terakhir: { persentase_realisasi: 20, tanggal_lapor: null },
      },
    ]);

    vi.mocked(kendalaService.list).mockResolvedValue([
      {
        id_kendala: 99,
        id_proyek: 1,
        id_progres: null,
        judul_kendala: 'Akses Material Terendam',
        kategori_kendala: 'Cuaca',
        tingkat_keparahan: 'Sedang',
        tanggal_kejadian: '2026-12-09',
        penanggung_jawab: 'Odd Dellarobia',
        deskripsi_kendala: 'Genangan menghambat truk pengangkut agregat.',
        estimasi_hari_tertunda: 1,
        status_penanganan: 'Aktif',
        path_foto: 'kendala/sample-portrait.jpg',
        foto_paths: ['kendala/sample-portrait.jpg'],
        catatan_penyelesaian: null,
        tanggal_resolved: null,
      },
    ] as KendalaLapangan[]);

    vi.mocked(earlyWarningService.getProjectAnalysis).mockResolvedValue({
      id_proyek: 1,
      kode_proyek: 'P001',
      nama_proyek: 'Jembatan Uji',
      lokasi: 'Surabaya',
      status_proyek: 'Aktif',
      tanggal_evaluasi: '2026-12-09',
      status: 'Aman',
      termin_berjalan: null,
      cuaca: {
        tersedia: false,
        hari_hujan_ringan: 0,
        hari_hujan_lebat: 0,
        estimasi_hari_tertunda: 0,
        harian: [],
      },
      progres: {
        realisasi_terakhir: 20,
        tanggal_lapor_terakhir: null,
        target_ekspektasi: null,
        deviasi_poin: null,
        gap_ke_target_termin: null,
        laju_per_hari: null,
      },
      kendala: { jumlah_aktif: 1, total_hari_tertunda: 1 },
      prediksi: { status: 'Aman', alasan: [], skor_risiko: 10 },
      rekomendasi: [],
    } as unknown as EarlyWarningAnalysis);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <UiFeedbackProvider>
          <AdminKendalaPage />
        </UiFeedbackProvider>
      </QueryClientProvider>
    );

    const postTitle = await screen.findByText('Akses Material Terendam');
    expect(postTitle.closest('article')).not.toBeNull();
    expect(screen.getByText('OD')).toBeInTheDocument();
    expect(screen.getByText('Sedang (Cuaca)')).toBeInTheDocument();
    const akumulasiEl = screen.getByText(/Estimasi akumulasi: 1 hari/i);
    expect(akumulasiEl).toBeInTheDocument();
    expect(akumulasiEl.closest('article')).toBeNull();
    expect(screen.getByText(/Halaman 1 dari 1/i)).toBeInTheDocument();
    const photoImg = screen.getByAltText('Foto Kendala #1');
    expect(photoImg.className).toContain('object-contain');
  });
});

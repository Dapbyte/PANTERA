import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UiFeedbackProvider } from '../src/context/UiFeedbackContext';
import { ProjectFolderCard } from '../src/components/common/ProjectFolderCard';
import { ArchiveWorkspace } from '../src/components/common/ArchiveWorkspace';
import { archiveService, projectService, type ProjectListItem } from '../src/services';

vi.mock('../src/services', async () => {
  const actual = await vi.importActual<typeof import('../src/services')>('../src/services');
  return {
    ...actual,
    archiveService: {
      ...actual.archiveService,
      getCategories: vi.fn(),
      searchArchives: vi.fn(),
      getArchiveDetail: vi.fn(),
    },
    projectService: {
      ...actual.projectService,
      getProjects: vi.fn(),
    },
  };
});

const MOCK_PROJECTS: ProjectListItem[] = [
  {
    id_proyek: 1,
    kode_proyek: 'PRJ-2026-001',
    nama_proyek: 'Pembangunan Gedung Kantor Dinas PU',
    dinas_pemberi_kerja: 'Dinas PU Jatim',
    tanggal_mulai: '2026-01-01',
    tanggal_selesai: '2026-12-31',
    status_proyek: 'Aktif',
    posisi_termin_berjalan: null,
    progres_fisik_terakhir: { persentase_realisasi: 45, tanggal_lapor: '2026-06-01' },
  },
  {
    id_proyek: 2,
    kode_proyek: 'PRJ-2026-003',
    nama_proyek: 'Rehabilitasi Saluran Drainase Timur',
    dinas_pemberi_kerja: 'Dinas Perkim Gresik',
    tanggal_mulai: '2026-07-01',
    tanggal_selesai: '2026-11-30',
    status_proyek: 'Menunggu Data Keuangan',
    posisi_termin_berjalan: null,
    progres_fisik_terakhir: { persentase_realisasi: 0, tanggal_lapor: null },
  },
];

describe('Archive Folder & Repository Redesign', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('ProjectFolderCard uses equal outer height, omits status pills, shows opened flap state when selected, and hides paper when empty', () => {
    const onSelect = vi.fn();
    const onChangeColor = vi.fn();
    const onResetColor = vi.fn();

    const { container, rerender } = render(
      <ProjectFolderCard
        project={MOCK_PROJECTS[1]}
        fileCount={0}
        latestTanggal={null}
        colorHex="#245EDF"
        isSelected={false}
        slideLabel="2 dari 2"
        onSelect={onSelect}
        onChangeColor={onChangeColor}
        onResetColor={onResetColor}
      />
    );

    expect(screen.getByText('Rehabilitasi Saluran Drainase Timur')).toBeInTheDocument();
    expect(screen.queryByText('PRJ-2026-003')).not.toBeInTheDocument();
    expect(screen.getByText('Folder kosong')).toBeInTheDocument();
    expect(screen.queryByText('Buka Berkas')).not.toBeInTheDocument();
    expect(screen.queryByText('Belum Ada Berkas')).not.toBeInTheDocument();
    expect(screen.queryByText('Sedang Difilter')).not.toBeInTheDocument();
    expect(container.querySelector('.h-\\[178px\\]')).not.toBeNull();
    expect(container.querySelector('[data-opened="false"]')).not.toBeNull();

    rerender(
      <ProjectFolderCard
        project={MOCK_PROJECTS[0]}
        fileCount={3}
        latestTanggal="2026-06-15"
        colorHex="#059669"
        isSelected
        slideLabel="1 dari 2"
        onSelect={onSelect}
        onChangeColor={onChangeColor}
        onResetColor={onResetColor}
      />
    );

    expect(screen.getByText('Pembangunan Gedung Kantor Dinas PU')).toBeInTheDocument();
    expect(screen.queryByText('PRJ-2026-001')).not.toBeInTheDocument();
    expect(screen.getByText('3 berkas')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.queryByText('Sedang Difilter')).not.toBeInTheDocument();
    expect(container.querySelector('.h-\\[178px\\]')).not.toBeNull();
    expect(container.querySelector('[data-opened="true"]')).not.toBeNull();
  });

  it('ProjectFolderCard allows customizing folder color without triggering folder selection', () => {
    const onSelect = vi.fn();
    const onChangeColor = vi.fn();
    const onResetColor = vi.fn();

    render(
      <ProjectFolderCard
        project={MOCK_PROJECTS[0]}
        fileCount={2}
        colorHex="#245EDF"
        isSelected={false}
        slideLabel="1 dari 1"
        onSelect={onSelect}
        onChangeColor={onChangeColor}
        onResetColor={onResetColor}
      />
    );

    fireEvent.click(
      screen.getByRole('button', {
        name: /Ubah warna folder Pembangunan Gedung Kantor Dinas PU/i,
      })
    );
    expect(onSelect).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Warna Hijau Zamrud' }));
    expect(onChangeColor).toHaveBeenCalledWith('#059669');
  });

  it('ArchiveWorkspace removes Ringkasan Repositori and mode switcher, displays Ditambahkan Oleh, and filters by clicked folder', async () => {
    vi.mocked(projectService.getProjects).mockResolvedValue(MOCK_PROJECTS);
    vi.mocked(archiveService.getCategories).mockResolvedValue({
      baru: ['Nota', 'Kwitansi', 'Invoice', 'Bukti Pembayaran', 'Faktur'],
      lama: [],
    });
    vi.mocked(archiveService.searchArchives).mockImplementation(async (filters) => {
      if (filters?.q === 'Drainase') {
        return {
          items: [],
          meta: { current_page: 1, last_page: 1, per_page: 10, total: 0 },
          folder_counts: {
            '1': { count: 1, latest_tanggal: '2026-06-15' },
            '2': { count: 0, latest_tanggal: null },
          },
        };
      }
      return {
        items: [
          {
            id_arsip: 101,
            id_proyek: 1,
            id_pencatat: 3,
            nomor_surat: 'INV/001/2026',
            jenis_transaksi: 'Pembelian Besi Beton',
            pihak_penyedia: 'CV Baja Nusantara',
            kode_arsip: 'ARS-2026-001',
            judul_dokumen: 'Invoice Baja Tulangan Termin 1',
            jenis_arsip: 'Invoice',
            tanggal_arsip: '2026-06-15',
            tipe_penyimpanan: 'Digital',
            path_digital: 'demo/arsip/ARS-2026-001.pdf',
            proyek: {
              id_proyek: 1,
              id_pembuat: 4,
              kode_proyek: 'PRJ-2026-001',
              nama_proyek: 'Pembangunan Gedung Kantor Dinas PU',
              dinas_pemberi_kerja: 'Dinas PU Jatim',
              nilai_kontrak: 2500000000,
              tanggal_mulai: '2026-01-01',
              tanggal_selesai: '2026-12-31',
              status_proyek: 'Aktif',
            },
            pencatat: {
              id_pengguna: 3,
              nama: 'Rita Keuangan',
              email: 'keuangan@pantera.id',
              peran: 'Keuangan',
              status_aktif: true,
            },
            lokasi_arsip_fisik: null,
          },
        ],
        meta: { current_page: 1, last_page: 1, per_page: 10, total: 1 },
        folder_counts: {
          '1': { count: 1, latest_tanggal: '2026-06-15' },
          '2': { count: 0, latest_tanggal: null },
        },
      };
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <UiFeedbackProvider>
          <ArchiveWorkspace allowCreate allowDelete allowEditLocation />
        </UiFeedbackProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText('Invoice Baja Tulangan Termin 1').length).toBeGreaterThan(0);
    });

    // Ringkasan Repositori & tombol switch mode sudah dihapus
    expect(screen.queryByText('Ringkasan Repositori')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Folder Proyek' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Daftar Dokumen' })).not.toBeInTheDocument();

    // Kolom Ditambahkan Oleh menampilkan pencatat & peran, tanpa kode arsip/nomor surat yang memenuhi list
    expect(screen.getByText('Ditambahkan Oleh')).toBeInTheDocument();
    expect(screen.getAllByText('Rita Keuangan').length).toBeGreaterThan(0);
    expect(screen.queryByText('ARS-2026-001')).not.toBeInTheDocument();
    expect(screen.queryByText(/INV\/001\/2026/)).not.toBeInTheDocument();
    expect(screen.getAllByText('Hanya Digital').length).toBeGreaterThanOrEqual(1);

    // Folder kosong tampil tanpa kertas sementara folder isi tampil jumlah berkas
    expect(screen.getAllByText('Folder kosong').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('1 berkas').length).toBeGreaterThanOrEqual(1);

    // Klik folder mobile (pertama) masuk ke detail folder dengan tombol Kembali
    const folderButtons = screen.getAllByRole('button', {
      name: /^Folder Pembangunan Gedung Kantor Dinas PU/i,
    });
    fireEvent.click(folderButtons[0]);

    await waitFor(() => {
      expect(vi.mocked(archiveService.searchArchives)).toHaveBeenLastCalledWith(
        expect.objectContaining({ id_proyek: 1 })
      );
      expect(screen.getByRole('button', { name: /Kembali/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Kembali/i }));

    // Pencarian mengeliminasi folder yang tidak relevan
    const searchInput = screen.getByRole('searchbox', {
      name: /Cari kode arsip, judul dokumen, nomor surat, atau proyek/i,
    });
    fireEvent.change(searchInput, { target: { value: 'Drainase' } });

    await waitFor(() => {
      expect(screen.getAllByText('Rehabilitasi Saluran Drainase Timur').length).toBeGreaterThanOrEqual(1);
      expect(screen.queryByText('Pembangunan Gedung Kantor Dinas PU')).not.toBeInTheDocument();
    });
  });

  it('ProjectFolderCard hides color customization button when canEditColor is false', () => {
    render(
      <ProjectFolderCard
        project={MOCK_PROJECTS[0]}
        fileCount={1}
        latestTanggal="2026-06-15"
        colorHex="#245EDF"
        isSelected={false}
        canEditColor={false}
        slideLabel="1 dari 2"
        onSelect={vi.fn()}
        onChangeColor={vi.fn()}
        onResetColor={vi.fn()}
      />
    );

    expect(
      screen.queryByRole('button', {
        name: /Ubah warna folder Pembangunan Gedung Kantor Dinas PU/i,
      })
    ).not.toBeInTheDocument();
  });
});

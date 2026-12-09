import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UiFeedbackProvider } from '../src/context/UiFeedbackContext';
import { ActionMenu, FloatingAddButton, StatusIndicator } from '../src/components/ui';
import { AdministratorUsersPage } from '../src/pages/administrator/AdministratorUsersPage';
import { projectService, userService, type User } from '../src/services';

vi.mock('../src/services', async () => {
  const actual = await vi.importActual<typeof import('../src/services')>('../src/services');
  return {
    ...actual,
    userService: {
      ...actual.userService,
      getUsers: vi.fn(),
      updateUser: vi.fn(),
      deleteUser: vi.fn(),
    },
    projectService: {
      ...actual.projectService,
      getPmCandidates: vi.fn(),
      assignPm: vi.fn(),
    },
  };
});

const MOCK_USERS: User[] = [
  {
    id_pengguna: 1,
    nama: 'Admin Utama',
    email: 'admin@pantera.id',
    peran: 'Administrator',
    status_aktif: true,
    lokasi_tugas: 'Kantor Pusat',
    divisi: 'IT Sistem',
    nomor_kontak: '08111111111',
  },
  {
    id_pengguna: 2,
    nama: 'Budi Santoso',
    email: 'pm@pantera.id',
    peran: 'ProjectManager',
    status_aktif: true,
    lokasi_tugas: 'Surabaya',
    divisi: 'Konstruksi',
    nomor_kontak: '08222222222',
    proyek_dibuat: [
      {
        id_proyek: 10,
        kode_proyek: 'PRJ-2026-010',
        nama_proyek: 'Pembangunan Jalan Raya',
        status_proyek: 'Aktif',
      },
    ],
  },
  {
    id_pengguna: 3,
    nama: 'Siti Rahma',
    email: 'keuangan@pantera.id',
    peran: 'Keuangan',
    status_aktif: false,
    lokasi_tugas: 'Jakarta',
    divisi: 'Akuntansi',
    nomor_kontak: '08333333333',
  },
];

describe('UI Revision v2: Circle StatusIndicator, Filter Popover, Mobile FAB & AdministratorUsersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('StatusIndicator renders solid circle without inner icon to the left of plain status text', () => {
    const { container } = render(
      <>
        <StatusIndicator label="Aktif" tone="success" />
        <StatusIndicator label="Kritis" tone="danger" />
      </>
    );

    expect(screen.getByText('Aktif')).toBeInTheDocument();
    expect(screen.getByText('Kritis')).toBeInTheDocument();
    expect(container.querySelector('.bg-emerald-600.rounded-full')).not.toBeNull();
    expect(container.querySelector('.bg-\\[\\#B91C1C\\].rounded-full')).not.toBeNull();
    expect(container.querySelectorAll('svg').length).toBe(0);
  });

  it('ActionMenu toggles floating portal menu and invokes selected action', () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();

    render(
      <ActionMenu
        ariaLabel="Menu Aksi Uji"
        items={[
          { key: 'edit', label: 'Edit', onClick: onEdit },
          { key: 'delete', label: 'Hapus', variant: 'danger', onClick: onDelete },
        ]}
      />
    );

    const trigger = screen.getByLabelText('Menu Aksi Uji');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    fireEvent.click(trigger);
    expect(screen.getByRole('menu')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('FloatingAddButton renders mobile bottom-right thumb button', () => {
    const onClick = vi.fn();
    render(<FloatingAddButton label="Tambah Data" onClick={onClick} />);

    const btn = screen.getByRole('button', { name: 'Tambah Data' });
    expect(btn.className).toContain('fixed');
    expect(btn.className).toContain('bottom-20');
    expect(btn.className).toContain('right-4');
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('AdministratorUsersPage renders white search bar without count banner, checkbox filter popover, mobile FAB, and 3-dot menu', async () => {
    vi.mocked(userService.getUsers).mockResolvedValue(MOCK_USERS);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <UiFeedbackProvider>
          <AdministratorUsersPage currentUserId={1} />
        </UiFeedbackProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText('Budi Santoso').length).toBeGreaterThan(0);
    });

    // Compact role pill renders beside user name on mobile cards
    expect(screen.getByText('PM')).toBeInTheDocument();
    expect(screen.getByText('Admin')).toBeInTheDocument();

    // No "Menampilkan X dari Y pengguna" banner
    expect(screen.queryByText(/Menampilkan .* dari .* pengguna/i)).not.toBeInTheDocument();

    // Search by city / name
    const searchInput = screen.getByLabelText('Cari akun pengguna');
    fireEvent.change(searchInput, { target: { value: 'Surabaya' } });
    expect(screen.getAllByText('Budi Santoso').length).toBeGreaterThan(0);
    expect(screen.queryByText('Siti Rahma')).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Hapus pencarian'));
    expect(screen.getAllByText('Siti Rahma').length).toBeGreaterThan(0);

    // Open checkbox filter popover beside search bar
    fireEvent.click(screen.getByLabelText('Filter pengguna'));
    const filterDialog = screen.getByRole('dialog', { name: 'Filter Peran dan Status Pengguna' });
    expect(filterDialog).toBeInTheDocument();

    // Check "Keuangan" role checkbox inside popover
    fireEvent.click(screen.getByRole('checkbox', { name: 'Keuangan' }));
    expect(screen.getAllByText('Siti Rahma').length).toBeGreaterThan(0);
    expect(screen.queryByText('Budi Santoso')).not.toBeInTheDocument();

    // Check "Aktif" status checkbox -> Siti Rahma is Nonaktif -> empty state
    fireEvent.click(screen.getByRole('checkbox', { name: 'Aktif' }));
    expect(
      screen.getByText(/Tidak ada akun pengguna yang sesuai pencarian atau filter/i)
    ).toBeInTheDocument();

    // Reset filter restores all users
    const resetButtons = screen.getAllByRole('button', { name: 'Reset Filter' });
    fireEvent.click(resetButtons[0]);
    expect(screen.getAllByText('Budi Santoso').length).toBeGreaterThan(0);

    // Close filter popover
    fireEvent.click(screen.getByLabelText('Tutup filter pengguna'));

    // 3-dot menu for Budi Santoso exposes Edit, Nonaktifkan, Hapus
    const actionTriggers = screen.getAllByLabelText('Aksi akun Budi Santoso');
    fireEvent.click(actionTriggers[0]);

    expect(screen.getByRole('menuitem', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Nonaktifkan' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Hapus' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    expect(screen.getByText(/Edit Pengguna — Budi Santoso/i)).toBeInTheDocument();
  });

  it('AdministratorUsersPage expands PM dropdown to show held projects and transfers ownership via Alih PM', async () => {
    vi.mocked(userService.getUsers).mockResolvedValue(MOCK_USERS);
    vi.mocked(projectService.getPmCandidates).mockResolvedValue([
      {
        id_pengguna: 2,
        nama: 'Budi Santoso',
        email: 'pm@pantera.id',
        lokasi_tugas: 'Surabaya',
        divisi: 'Konstruksi',
      },
      {
        id_pengguna: 9,
        nama: 'Raka Pratama',
        email: 'pm2@pantera.id',
        lokasi_tugas: 'Sidoarjo',
        divisi: 'Jalan',
      },
    ]);
    vi.mocked(projectService.assignPm).mockResolvedValue({
      id_proyek: 10,
      kode_proyek: 'PRJ-2026-010',
      nama_proyek: 'Pembangunan Jalan Raya',
    } as never);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <UiFeedbackProvider>
          <AdministratorUsersPage currentUserId={1} />
        </UiFeedbackProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText('Budi Santoso').length).toBeGreaterThan(0);
    });

    // Proyek belum tampil sebelum PM dropdown diklik
    expect(screen.queryByText('Pembangunan Jalan Raya')).not.toBeInTheDocument();

    // Klik dropdown PM di baris Budi Santoso
    fireEvent.click(screen.getByRole('button', { name: 'Lihat proyek Budi Santoso' }));

    await waitFor(() => {
      expect(screen.getAllByText('Pembangunan Jalan Raya').length).toBeGreaterThan(0);
    });

    // Klik Alih PM
    fireEvent.click(screen.getAllByRole('button', { name: 'Alih PM' })[0]);

    await waitFor(() => {
      expect(screen.getByText('Alihkan Project Manager')).toBeInTheDocument();
    });

    // Pilih kandidat PM lain dan simpan pengalihan
    fireEvent.click(screen.getByRole('button', { name: 'Pilih Project Manager Baru' }));
    await waitFor(() => {
      expect(screen.getByText('Raka Pratama (pm2@pantera.id)')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Raka Pratama (pm2@pantera.id)'));
    fireEvent.click(screen.getByRole('button', { name: 'Simpan Pengalihan' }));

    await waitFor(() => {
      expect(vi.mocked(projectService.assignPm)).toHaveBeenCalledWith(10, 9);
    });
  });
});

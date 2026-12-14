import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AnimatePresence, motion } from 'motion/react';
import { DESKTOP_BUTTON_SPRING, DESKTOP_SPRING, useIsDesktop } from '../../lib/motionPresets';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  authService,
  userService,
  type CreateUserResponseData,
  type User,
  type UserProjectAccessSummary,
  type UserRole,
} from '../../services';
import { AssignPmModal, type AssignPmTarget } from '../../components/common/AssignPmModal';
import { getProjectStatusProps } from '../../lib/statusMaps';
import { applyServerErrorsToForm, extractApiError } from '../../lib/api';
import { userFormSchema, type UserFormValues } from '../../lib/validationSchemas';
import { useUiFeedback } from '../../context/uiFeedbackStore';
import { useRealtimeSync } from '../../context/realtimeSyncStore';
import {
  ActionMenu,
  CustomCheckbox,
  CustomSelect,
  ErrorAlert,
  FieldError,
  FloatingAddButton,
  MotionModal,
  MobileEntityCard,
  SearchInput,
  SkeletonTable,
  StatusIndicator,
  type ActionMenuItem,
} from '../../components/ui';
import {
  Plus,
  SlidersHorizontal,
  X,
  AlertCircle,
  UserCheck,
  UserX,
  Edit3,
  Trash2,
  Copy,
  Check,
  KeyRound,
  Building2,
  MapPin,
  Phone,
  Mail,
  ChevronDown,
  ArrowRightLeft,
  FolderKanban,
} from 'lucide-react';

interface AdministratorUsersPageProps {
  currentUserId: number;
}

const ROLE_OPTIONS: Array<{ value: UserRole; label: string }> = [
  { value: 'ProjectManager', label: 'Project Manager (PM)' },
  { value: 'Keuangan', label: 'Keuangan' },
  { value: 'Direktur', label: 'Direktur' },
  { value: 'Administrator', label: 'Administrator' },
];

const generateTemporaryPassword = (length = 10): string => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let result = '';
  for (let i = 0; i < length; i += 1) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

export const AdministratorUsersPage: React.FC<AdministratorUsersPageProps> = ({ currentUserId }) => {
  const queryClient = useQueryClient();
  const { confirm, showToast } = useUiFeedback();
  const { triggerSyncNow } = useRealtimeSync();
  const isDesktop = useIsDesktop();

  const {
    data: users = [],
    isLoading,
    error: queryError,
  } = useQuery<User[]>({
    queryKey: ['users', 'list'],
    queryFn: () => userService.getUsers(),
  });

  const [expandedPmIds, setExpandedPmIds] = useState<Record<number, boolean>>({});
  const [assignTarget, setAssignTarget] = useState<AssignPmTarget | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteBlockedModal, setDeleteBlockedModal] = useState<{ user: User; reason: string } | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<UserFormValues>({
    resolver: zodResolver(userFormSchema),
    defaultValues: {
      nama: '',
      email: '',
      peran: 'ProjectManager',
      divisi: '',
      lokasi_tugas: '',
      nomor_kontak: '',
    },
  });

  const [createdCredential, setCreatedCredential] = useState<CreateUserResponseData | null>(null);
  const [copiedCred, setCopiedCred] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilters, setRoleFilters] = useState<UserRole[]>([]);
  const [statusFilters, setStatusFilters] = useState<Array<'AKTIF' | 'NONAKTIF'>>([]);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [filterCoords, setFilterCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const filterBtnRef = useRef<HTMLButtonElement>(null);
  const filterPopoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isFilterOpen) return;

    const updateCoords = () => {
      const btn = filterBtnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const popWidth = 320;
      const estimatedHeight = 360;
      const left = Math.max(12, Math.min(rect.right - popWidth, window.innerWidth - popWidth - 12));
      const openUpward =
        window.innerHeight - rect.bottom < estimatedHeight && rect.top > estimatedHeight;
      const top = openUpward
        ? Math.max(12, rect.top - estimatedHeight - 8)
        : Math.min(window.innerHeight - estimatedHeight - 12, rect.bottom + 8);
      setFilterCoords({ top, left });
    };

    updateCoords();

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (filterBtnRef.current?.contains(target) || filterPopoverRef.current?.contains(target)) {
        return;
      }
      setIsFilterOpen(false);
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFilterOpen(false);
        filterBtnRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    window.addEventListener('resize', updateCoords);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
      window.removeEventListener('resize', updateCoords);
    };
  }, [isFilterOpen]);

  const openCreateModal = () => {
    setEditingUser(null);
    reset({
      nama: '',
      email: '',
      peran: 'ProjectManager',
      divisi: '',
      lokasi_tugas: '',
      nomor_kontak: '',
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (u: User) => {
    setEditingUser(u);
    reset({
      nama: u.nama,
      email: u.email,
      peran: u.peran,
      divisi: u.divisi || '',
      lokasi_tugas: u.lokasi_tugas || '',
      nomor_kontak: u.nomor_kontak || '',
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleToggleStatus = async (user: User) => {
    const actionLabel = user.status_aktif ? 'Nonaktifkan' : 'Aktifkan';
    const message = user.status_aktif
      ? `Yakin ingin menonaktifkan akun ${user.nama}? Sesi login yang sedang aktif akan langsung diputus dan pengguna tidak dapat masuk kembali, namun seluruh riwayat proyek, arsip, dan pengajuan tetap tersimpan.`
      : `Aktifkan kembali akun ${user.nama} agar dapat masuk ke sistem PANTERA?`;
    const ok = await confirm({
      title: `${actionLabel} Akun`,
      message,
      confirmLabel: actionLabel,
      cancelLabel: 'Batal',
      variant: user.status_aktif ? 'danger' : 'primary',
    });
    if (!ok) return;

    try {
      await userService.updateUser(user.id_pengguna, {
        status_aktif: !user.status_aktif,
      });
      showToast({
        type: 'success',
        message: `Akun ${user.nama} berhasil di${user.status_aktif ? 'nonaktifkan' : 'aktifkan'}.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['users'] });
      await triggerSyncNow();
    } catch (err: unknown) {
      showToast({
        type: 'error',
        message: extractApiError(err, 'Gagal memperbarui status pengguna.'),
      });
    }
  };

  const handleDeleteUser = async (user: User) => {
    const ok = await confirm({
      title: 'Hapus Akun Permanen',
      message: `Hapus akun ${user.nama} (${user.email}) secara permanen? Penghapusan permanen hanya bisa dilakukan jika akun belum memiliki riwayat proyek, arsip, pengajuan material, validasi, atau transaksi. Jika sudah memiliki riwayat, gunakan Nonaktifkan Akun.`,
      confirmLabel: 'Ya, Hapus Permanen',
      cancelLabel: 'Batal',
      variant: 'danger',
    });
    if (!ok) return;

    try {
      await userService.deleteUser(user.id_pengguna);
      showToast({ type: 'success', message: `Akun ${user.nama} berhasil dihapus.` });
      await queryClient.invalidateQueries({ queryKey: ['users'] });
      await triggerSyncNow();
    } catch (err: unknown) {
      const reason = extractApiError(err, 'Gagal menghapus akun pengguna.');
      setDeleteBlockedModal({ user, reason });
    }
  };

  const onSubmitUser = async (values: UserFormValues) => {
    setFormError(null);

    try {
      if (editingUser) {
        await userService.updateUser(editingUser.id_pengguna, {
          nama: values.nama.trim(),
          email: values.email.trim(),
          peran: values.peran,
          divisi: values.divisi?.trim() || null,
          lokasi_tugas: values.lokasi_tugas?.trim() || null,
          nomor_kontak: values.nomor_kontak?.trim() || null,
        });
        if (editingUser.id_pengguna === currentUserId) {
          await authService.getMe();
        }
        setIsModalOpen(false);
        showToast({ type: 'success', message: `Data pengguna ${values.nama.trim()} berhasil diperbarui.` });
      } else {
        const res = await userService.createUser({
          nama: values.nama.trim(),
          email: values.email.trim(),
          peran: values.peran,
          lokasi_tugas: values.lokasi_tugas?.trim() || undefined,
          divisi: values.divisi?.trim() || undefined,
          nomor_kontak: values.nomor_kontak?.trim() || undefined,
          status_aktif: true,
        });
        setIsModalOpen(false);
        setCopiedCred(false);
        setCreatedCredential(res);
      }

      await queryClient.invalidateQueries({ queryKey: ['users'] });
      await triggerSyncNow();
    } catch (err: unknown) {
      if (
        !applyServerErrorsToForm(err, setError, [
          'nama',
          'email',
          'peran',
          'divisi',
          'lokasi_tugas',
          'nomor_kontak',
        ])
      ) {
        setFormError(extractApiError(err, 'Gagal menyimpan data pengguna.'));
      }
    }
  };

  const handleCopyCredentials = async () => {
    if (!createdCredential) return;
    const text = `Akun PANTERA\nNama: ${createdCredential.nama}\nEmail: ${createdCredential.email}\nPassword Sementara: ${createdCredential.temporary_password}\n(Harap segera ganti password saat login pertama)`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCred(true);
      showToast({ type: 'success', message: 'Kredensial sementara disalin ke clipboard.' });
    } catch {
      showToast({ type: 'info', message: 'Silakan salin manual password sementara di modal.' });
    }
  };

  const handleResetPassword = async (u: User) => {
    const ok = await confirm({
      title: 'Reset Password Pengguna',
      message: `Buat password sementara baru untuk ${u.nama} (${u.email})? Pengguna wajib mengganti password pada saat login berikutnya.`,
      confirmLabel: 'Ya, Reset Password',
      cancelLabel: 'Batal',
      variant: 'primary',
    });
    if (!ok) return;

    const temporaryPassword = generateTemporaryPassword(10);
    try {
      await userService.updateUser(u.id_pengguna, { password: temporaryPassword });
      setCreatedCredential({
        ...(u as CreateUserResponseData),
        temporary_password: temporaryPassword,
      });
      setCopiedCred(false);
      await queryClient.invalidateQueries({ queryKey: ['users'] });
      await triggerSyncNow();
      showToast({
        type: 'success',
        message: `Password sementara baru untuk ${u.nama} berhasil dibuat.`,
      });
    } catch (err: unknown) {
      showToast({
        type: 'error',
        message: extractApiError(err, 'Gagal mereset password pengguna.'),
      });
    }
  };

  const toggleExpandPm = (idPengguna: number) => {
    setExpandedPmIds((prev) => ({ ...prev, [idPengguna]: !prev[idPengguna] }));
  };

  const openAlihPmModal = (project: UserProjectAccessSummary, currentPm: User) => {
    setAssignTarget({
      mode: 'single',
      idProyek: project.id_proyek,
      namaProyek: project.nama_proyek,
      currentPmId: currentPm.id_pengguna,
      currentPmName: currentPm.nama,
    });
  };

  const openAlihSemuaPmModal = (count: number, currentPm: User) => {
    setAssignTarget({
      mode: 'all',
      count,
      currentPmId: currentPm.id_pengguna,
      currentPmName: currentPm.nama,
    });
  };

  const roleLabel = (role: UserRole) =>
    ROLE_OPTIONS.find((opt) => opt.value === role)?.label ?? role;

  const shortRoleLabel = (role: UserRole) => {
    switch (role) {
      case 'ProjectManager':
        return 'PM';
      case 'Administrator':
        return 'Admin';
      default:
        return role;
    }
  };

  const getInitials = (fullName: string) => {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'PN';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  };

  const getAvatarTone = (role: UserRole) => {
    switch (role) {
      case 'Administrator':
        return 'bg-indigo-100 text-indigo-700';
      case 'Direktur':
        return 'bg-blue-100 text-[#245EDF]';
      case 'Keuangan':
        return 'bg-emerald-100 text-emerald-700';
      case 'ProjectManager':
        return 'bg-amber-100 text-amber-800';
    }
  };

  const buildUserActions = (u: User): ActionMenuItem[] => {
    const items: ActionMenuItem[] = [
      {
        key: 'edit',
        label: 'Edit',
        icon: <Edit3 className="h-4 w-4 text-[#245EDF]" />,
        onClick: () => openEditModal(u),
      },
    ];

    if (u.id_pengguna !== currentUserId) {
      items.push({
        key: 'reset-password',
        label: 'Reset Password',
        icon: <KeyRound className="h-4 w-4" />,
        variant: 'warning',
        onClick: () => void handleResetPassword(u),
      });

      items.push({
        key: 'toggle-status',
        label: u.status_aktif ? 'Nonaktifkan' : 'Aktifkan',
        icon: u.status_aktif ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />,
        variant: u.status_aktif ? 'warning' : 'success',
        onClick: () => void handleToggleStatus(u),
      });

      if (u.peran !== 'Direktur') {
        items.push({
          key: 'delete',
          label: 'Hapus',
          icon: <Trash2 className="h-4 w-4" />,
          variant: 'danger',
          onClick: () => void handleDeleteUser(u),
        });
      }
    }

    return items;
  };

  const toggleRoleFilter = (role: UserRole) => {
    setRoleFilters((prev) =>
      prev.includes(role) ? prev.filter((item) => item !== role) : [...prev, role]
    );
  };

  const toggleStatusFilter = (status: 'AKTIF' | 'NONAKTIF') => {
    setStatusFilters((prev) =>
      prev.includes(status) ? prev.filter((item) => item !== status) : [...prev, status]
    );
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredUsers = users.filter((u) => {
    if (roleFilters.length > 0 && !roleFilters.includes(u.peran)) return false;
    if (statusFilters.length > 0) {
      const matchesAktif = statusFilters.includes('AKTIF') && u.status_aktif;
      const matchesNonaktif = statusFilters.includes('NONAKTIF') && !u.status_aktif;
      if (!matchesAktif && !matchesNonaktif) return false;
    }
    if (!normalizedQuery) return true;

    const haystack = [
      u.nama,
      u.email,
      u.peran,
      roleLabel(u.peran),
      u.divisi ?? '',
      u.lokasi_tugas ?? '',
      u.nomor_kontak ?? '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });

  const activeCheckboxCount = roleFilters.length + statusFilters.length;
  const hasActiveFilter = Boolean(normalizedQuery || activeCheckboxCount > 0);
  const errorMessage = queryError ? extractApiError(queryError, 'Gagal memuat daftar pengguna.') : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#245EDF] tracking-tight">
            Manajemen Akun Pengguna
          </h1>
          <p className="text-xs text-gray-500">
            Kelola akun pengguna sistem (Administrator, Direktur, Keuangan, dan Project Manager)
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="hidden items-center justify-center gap-2 rounded-full bg-[#245EDF] px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-500/20 hover:bg-blue-600 md:inline-flex"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Pengguna</span>
        </button>
      </div>

      {/* White Search Bar + Filter Icon Button */}
      <SearchInput
        value={searchQuery}
        onChange={setSearchQuery}
        ariaLabel="Cari akun pengguna"
        clearAriaLabel="Hapus pencarian"
        placeholder="Cari nama, email, divisi, lokasi, atau nomor kontak..."
        rightSlot={
          <motion.button
            ref={filterBtnRef}
            type="button"
            aria-label="Filter pengguna"
            aria-haspopup="dialog"
            aria-expanded={isFilterOpen}
            whileHover={isDesktop ? { scale: 1.06 } : undefined}
            whileTap={isDesktop ? { scale: 0.94 } : undefined}
            transition={DESKTOP_BUTTON_SPRING}
            onClick={() => setIsFilterOpen((prev) => !prev)}
            className={`relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition ${
              isFilterOpen || activeCheckboxCount > 0
                ? 'bg-blue-50 text-[#245EDF]'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <SlidersHorizontal className="h-5 w-5" />
            {activeCheckboxCount > 0 && (
              <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#245EDF] px-1 text-[10px] font-bold text-white">
                {activeCheckboxCount}
              </span>
            )}
          </motion.button>
        }
      />

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isFilterOpen && (
              <motion.div
                ref={filterPopoverRef}
                initial={isDesktop ? { opacity: 0, y: -8, scale: 0.97 } : false}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={isDesktop ? { opacity: 0, y: -6, scale: 0.97 } : undefined}
                transition={DESKTOP_SPRING}
                role="dialog"
                aria-label="Filter Peran dan Status Pengguna"
                style={{ top: filterCoords.top, left: filterCoords.left }}
                className="fixed z-[90] w-80 max-w-[calc(100vw-24px)] rounded-3xl border border-slate-200 bg-white p-6 shadow-[0_20px_50px_rgba(15,23,42,0.18)] space-y-5"
              >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Filter Pengguna</h3>
              <button
                type="button"
                aria-label="Tutup filter pengguna"
                onClick={() => setIsFilterOpen(false)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Peran
              </div>
              <div className="space-y-2">
                {ROLE_OPTIONS.map((opt) => (
                  <CustomCheckbox
                    key={opt.value}
                    checked={roleFilters.includes(opt.value)}
                    onChange={() => toggleRoleFilter(opt.value)}
                    label={opt.label}
                    className="w-full py-1 text-sm font-medium"
                  />
                ))}
              </div>
            </div>

            <div className="space-y-2.5 border-t border-slate-100 pt-4">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Status
              </div>
              <div className="space-y-2">
                <CustomCheckbox
                  checked={statusFilters.includes('AKTIF')}
                  onChange={() => toggleStatusFilter('AKTIF')}
                  label="Aktif"
                  className="w-full py-1 text-sm font-medium"
                />
                <CustomCheckbox
                  checked={statusFilters.includes('NONAKTIF')}
                  onChange={() => toggleStatusFilter('NONAKTIF')}
                  label="Nonaktif"
                  className="w-full py-1 text-sm font-medium"
                />
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              {activeCheckboxCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setRoleFilters([]);
                    setStatusFilters([]);
                  }}
                  className="min-h-[40px] rounded-full px-3 text-xs font-semibold text-[#245EDF] hover:bg-blue-50"
                >
                  Reset Filter
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setIsFilterOpen(false)}
                className="min-h-[42px] rounded-full bg-[#245EDF] px-5 py-2 text-xs font-semibold text-white hover:bg-blue-600"
              >
                Terapkan
              </button>
            </div>
          </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      <ErrorAlert message={errorMessage} />

      {isLoading ? (
        <SkeletonTable rows={5} cols={6} />
      ) : filteredUsers.length === 0 ? (
        <div className="rounded-3xl border border-gray-100 bg-white p-10 text-center text-sm text-gray-500 shadow-sm space-y-3">
          <p className="font-semibold text-gray-700">
            {hasActiveFilter
              ? 'Tidak ada akun pengguna yang sesuai pencarian atau filter.'
              : 'Belum ada akun pengguna terdaftar.'}
          </p>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setRoleFilters([]);
                setStatusFilters([]);
              }}
              className="inline-flex min-h-[44px] items-center rounded-full border border-blue-200 bg-blue-50 px-5 py-2 text-xs font-semibold text-[#245EDF] hover:bg-blue-100"
            >
              Reset Filter
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile Pill/Rounded Cards */}
          <div className="space-y-3 pb-16 md:hidden">
            {filteredUsers.map((u) => {
              const isPm = u.peran === 'ProjectManager';
              const isExpanded = Boolean(expandedPmIds[u.id_pengguna]);
              const heldProjects = u.proyek_dibuat ?? [];

              return (
                <MobileEntityCard
                  key={u.id_pengguna}
                  onClick={isPm ? () => toggleExpandPm(u.id_pengguna) : undefined}
                  leading={
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-full text-xs font-bold ${getAvatarTone(
                        u.peran
                      )}`}
                    >
                      {getInitials(u.nama)}
                    </div>
                  }
                  title={
                    <div className="flex w-full min-w-0 items-center justify-between gap-2">
                      <span className="min-w-0 truncate">{u.nama}</span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="inline-flex items-center whitespace-nowrap rounded-full bg-[#245EDF] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                          {shortRoleLabel(u.peran)}
                        </span>
                        {isPm && (
                          <ChevronDown
                            aria-hidden="true"
                            className={`h-4 w-4 text-slate-500 transition-transform duration-200 ${
                              isExpanded ? 'rotate-180 text-[#245EDF]' : ''
                            }`}
                          />
                        )}
                      </div>
                    </div>
                  }
                  topRight={
                    <ActionMenu
                      items={buildUserActions(u)}
                      ariaLabel={`Aksi akun ${u.nama}`}
                    />
                  }
                  subtitle={
                    <span className="inline-flex min-w-0 items-start gap-1.5">
                      <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="break-all">{u.email}</span>
                    </span>
                  }
                  meta={
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          {u.divisi && (
                            <div className="flex items-start gap-1.5 text-slate-600">
                              <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <span>{u.divisi}</span>
                            </div>
                          )}
                          {u.lokasi_tugas && (
                            <div className="flex items-start gap-1.5 text-slate-600">
                              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <span>{u.lokasi_tugas}</span>
                            </div>
                          )}
                        </div>
                        <div className="shrink-0">
                          <StatusIndicator
                            tone={u.status_aktif ? 'success' : 'danger'}
                            label={u.status_aktif ? 'Aktif' : 'Nonaktif'}
                            size="xs"
                          />
                        </div>
                      </div>
                      {u.nomor_kontak && (
                        <div className="flex items-start gap-1.5 text-slate-600">
                          <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>{u.nomor_kontak}</span>
                        </div>
                      )}
                    </div>
                  }
                  footer={
                    isPm && isExpanded ? (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="mt-1 space-y-2 border-t border-slate-100 pt-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-700">
                          <span className="inline-flex items-center gap-1.5">
                            <FolderKanban className="h-3.5 w-3.5 text-[#245EDF]" />
                            <span>Proyek Dipegang ({heldProjects.length})</span>
                          </span>
                          {heldProjects.length > 0 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openAlihSemuaPmModal(heldProjects.length, u);
                              }}
                              className="inline-flex items-center gap-1 rounded-full bg-[#245EDF] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                            >
                              <ArrowRightLeft className="h-3 w-3" />
                              <span>Alihkan Semua</span>
                            </button>
                          )}
                        </div>
                        {heldProjects.length === 0 ? (
                          <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">
                            Belum ada proyek yang dipegang.
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {heldProjects.map((proj) => (
                              <div
                                key={proj.id_proyek}
                                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2"
                              >
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="truncate text-xs font-semibold text-slate-900">
                                    {proj.nama_proyek}
                                  </div>
                                  {proj.status_proyek && (
                                    <StatusIndicator
                                      {...getProjectStatusProps(proj.status_proyek)}
                                      size="xs"
                                    />
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openAlihPmModal(proj, u);
                                  }}
                                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full bg-[#245EDF] px-3 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                                >
                                  <ArrowRightLeft className="h-3 w-3" />
                                  <span>Alih PM</span>
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : undefined
                  }
                />
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block">
            <div className="overflow-x-auto px-0.5 pb-1">
              <table className="pantera-card-table w-full min-w-[760px] table-fixed">
                <colgroup>
                  <col className="w-[29%]" />
                  <col className="w-[17%]" />
                  <col className="w-[19%]" />
                  <col className="w-[14%]" />
                  <col className="w-[12%]" />
                  <col className="w-[9%]" />
                </colgroup>
                <thead>
                  <tr>
                    <th className="pl-6 pr-3">Nama &amp; Email</th>
                    <th className="px-3">Peran</th>
                    <th className="px-3">Divisi / Lokasi</th>
                    <th className="px-3">Kontak</th>
                    <th className="px-3">Status</th>
                    <th className="px-3 pr-6 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="text-xs text-gray-800">
                  {filteredUsers.map((u) => {
                    const isPm = u.peran === 'ProjectManager';
                    const isExpanded = Boolean(expandedPmIds[u.id_pengguna]);
                    const heldProjects = u.proyek_dibuat ?? [];

                    return (
                      <React.Fragment key={u.id_pengguna}>
                        <tr
                          onClick={isPm ? () => toggleExpandPm(u.id_pengguna) : undefined}
                          className={isPm ? 'cursor-pointer' : undefined}
                        >
                          <td className="py-3.5 pl-6 pr-3">
                            <div className="flex items-center gap-2">
                              <div className="min-w-0">
                                <div className="font-semibold text-gray-900">{u.nama}</div>
                                <div className="text-[11px] text-gray-400">{u.email}</div>
                              </div>
                              {isPm && (
                                <button
                                  type="button"
                                  aria-label={`Lihat proyek ${u.nama}`}
                                  aria-expanded={isExpanded}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleExpandPm(u.id_pengguna);
                                  }}
                                  className="ml-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-blue-50 hover:text-[#245EDF]"
                                >
                                  <ChevronDown
                                    className={`h-4 w-4 transition-transform duration-200 ${
                                      isExpanded ? 'rotate-180 text-[#245EDF]' : ''
                                    }`}
                                  />
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-3 font-medium text-[#245EDF]">
                            {roleLabel(u.peran)}
                          </td>
                          <td className="py-3.5 px-3 text-gray-600">
                            {u.divisi || u.lokasi_tugas || '—'}
                          </td>
                          <td className="py-3.5 px-3 text-gray-600">{u.nomor_kontak || '—'}</td>
                          <td className="py-3.5 px-3">
                            <StatusIndicator
                              tone={u.status_aktif ? 'success' : 'danger'}
                              label={u.status_aktif ? 'Aktif' : 'Nonaktif'}
                              size="xs"
                            />
                          </td>
                          <td
                            onClick={(e) => e.stopPropagation()}
                            className="py-2.5 px-3 pr-6 text-center"
                          >
                            <ActionMenu
                              items={buildUserActions(u)}
                              ariaLabel={`Aksi akun ${u.nama}`}
                            />
                          </td>
                        </tr>
                        {isPm && isExpanded && (
                          <tr>
                            <td colSpan={6} className="!bg-slate-50/70 px-6 py-4">
                              <div className="space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                                    <FolderKanban className="h-4 w-4 text-[#245EDF]" />
                                    <span>
                                      Proyek Dipegang oleh {u.nama} ({heldProjects.length})
                                    </span>
                                  </div>
                                  {heldProjects.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => openAlihSemuaPmModal(heldProjects.length, u)}
                                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[#245EDF] px-3.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                                    >
                                      <ArrowRightLeft className="h-3.5 w-3.5" />
                                      <span>Alihkan Semua</span>
                                    </button>
                                  )}
                                </div>
                                {heldProjects.length === 0 ? (
                                  <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500">
                                    Belum ada proyek yang dipegang.
                                  </div>
                                ) : (
                                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                                    {heldProjects.map((proj) => (
                                      <div
                                        key={proj.id_proyek}
                                        className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs"
                                      >
                                        <div className="min-w-0 flex-1 space-y-1">
                                          <div className="truncate text-xs font-bold text-slate-900">
                                            {proj.nama_proyek}
                                          </div>
                                          {proj.status_proyek && (
                                            <StatusIndicator
                                              {...getProjectStatusProps(proj.status_proyek)}
                                              size="xs"
                                            />
                                          )}
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => openAlihPmModal(proj, u)}
                                          className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full bg-[#245EDF] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                                        >
                                          <ArrowRightLeft className="h-3.5 w-3.5" />
                                          <span>Alih PM</span>
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <FloatingAddButton label="Tambah Pengguna" onClick={openCreateModal} />

      <MotionModal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        backdropClassName="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 text-sm shadow-2xl sm:max-w-2xl sm:p-8"
        ariaLabel={editingUser ? `Edit Pengguna — ${editingUser.nama}` : 'Tambah Pengguna Baru'}
      >
        <form
          onSubmit={handleSubmit(onSubmitUser)}
          noValidate
          className="space-y-5"
        >
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <h3 className="text-lg font-bold text-gray-900 sm:text-xl">
                {editingUser ? `Edit Pengguna — ${editingUser.nama}` : 'Tambah Pengguna Baru'}
              </h3>
              <button
                type="button"
                aria-label="Tutup form pengguna"
                onClick={() => setIsModalOpen(false)}
                className="rounded-full p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {formError}
              </div>
            )}

            {!editingUser && (
              <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-xs sm:text-sm text-blue-900">
                Password sementara acak akan dibuat otomatis oleh sistem dan pengguna wajib
                mengganti password saat login pertama.
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block font-semibold text-gray-700">Nama Lengkap</label>
                <input
                  type="text"
                  {...register('nama')}
                  placeholder="Nama lengkap pengguna"
                  className="min-h-[44px] w-full rounded-xl border border-gray-200 bg-slate-50 px-4 py-2.5 text-sm focus:border-[#245EDF] focus:bg-white focus:outline-none"
                />
                <FieldError message={errors.nama?.message} />
              </div>

              <div>
                <label className="mb-1.5 block font-semibold text-gray-700">Email Perusahaan</label>
                <input
                  type="email"
                  {...register('email')}
                  placeholder="nama@pantera.id"
                  className="min-h-[44px] w-full rounded-xl border border-gray-200 bg-slate-50 px-4 py-2.5 text-sm focus:border-[#245EDF] focus:bg-white focus:outline-none"
                />
                <FieldError message={errors.email?.message} />
              </div>

              <div>
                <label className="mb-1.5 block font-semibold text-gray-700">Peran</label>
                <Controller
                  name="peran"
                  control={control}
                  render={({ field }) => (
                    <CustomSelect
                      ariaLabel="Peran pengguna"
                      value={field.value}
                      disabled={editingUser?.id_pengguna === currentUserId}
                      onChange={(val) => field.onChange(val as UserRole)}
                      options={ROLE_OPTIONS}
                    />
                  )}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block font-semibold text-gray-700">
                    Divisi (opsional)
                  </label>
                  <input
                    type="text"
                    {...register('divisi')}
                    placeholder="Divisi pengguna"
                    className="min-h-[44px] w-full rounded-xl border border-gray-200 bg-slate-50 px-4 py-2.5 text-sm focus:border-[#245EDF] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block font-semibold text-gray-700">
                    Lokasi Tugas (opsional)
                  </label>
                  <input
                    type="text"
                    {...register('lokasi_tugas')}
                    placeholder="Lokasi tugas"
                    className="min-h-[44px] w-full rounded-xl border border-gray-200 bg-slate-50 px-4 py-2.5 text-sm focus:border-[#245EDF] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block font-semibold text-gray-700">
                  Nomor Kontak (opsional)
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  {...register('nomor_kontak')}
                  placeholder="08xxxxxxxxxx"
                  className="min-h-[44px] w-full rounded-xl border border-gray-200 bg-slate-50 px-4 py-2.5 text-sm focus:border-[#245EDF] focus:bg-white focus:outline-none"
                />
                <FieldError message={errors.nomor_kontak?.message} />
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-gray-100 pt-4">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="min-h-[44px] rounded-full border border-gray-200 px-5 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-100"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-[44px] rounded-full bg-[#245EDF] px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-600 disabled:opacity-60"
              >
                {isSubmitting
                  ? 'Menyimpan…'
                  : editingUser
                    ? 'Simpan Perubahan'
                    : 'Buat Akun'}
              </button>
            </div>
          </form>
      </MotionModal>

      <MotionModal
        open={Boolean(createdCredential)}
        onClose={() => setCreatedCredential(null)}
        backdropClassName="fixed inset-0 z-[65] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        className="w-full max-w-xl rounded-3xl bg-white p-6 text-sm shadow-2xl space-y-5 sm:p-8"
        ariaLabel="Akun Berhasil Dibuat"
      >
        {createdCredential && (
          <>
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white">
                <KeyRound className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-900 sm:text-xl">Akun Berhasil Dibuat</h3>
                <p className="text-xs sm:text-sm text-gray-500">
                  Bagikan kredensial sementara ini kepada pengguna terkait
                </p>
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-blue-100 bg-blue-50/60 p-5 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-gray-500">Nama:</span>
                <span className="font-semibold text-gray-900">{createdCredential.nama}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-gray-500">Email:</span>
                <span className="font-mono font-semibold text-gray-900">
                  {createdCredential.email}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-blue-200/60 pt-3">
                <span className="text-gray-500">Password Sementara:</span>
                <span className="rounded-lg bg-white px-3 py-1.5 font-mono text-base font-bold text-[#245EDF]">
                  {createdCredential.temporary_password}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => void handleCopyCredentials()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-5 py-2.5 font-semibold text-[#245EDF] hover:bg-blue-100"
              >
                {copiedCred ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>{copiedCred ? 'Tersalin' : 'Salin Kredensial'}</span>
              </button>
              <button
                type="button"
                onClick={() => setCreatedCredential(null)}
                className="min-h-[44px] rounded-full bg-[#245EDF] px-6 py-2.5 font-semibold text-white hover:bg-blue-600"
              >
                Selesai
              </button>
            </div>
          </>
        )}
      </MotionModal>
      <AssignPmModal target={assignTarget} onClose={() => setAssignTarget(null)} />

      {/* Modal Penjelasan Penghapusan Ditolak + Opsi Nonaktifkan */}
      <MotionModal
        open={Boolean(deleteBlockedModal)}
        onClose={() => setDeleteBlockedModal(null)}
        backdropClassName="fixed inset-0 z-[130] flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
        className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 text-sm shadow-2xl"
        ariaLabel="Akun Tidak Dapat Dihapus Permanen"
      >
        {deleteBlockedModal && (
          <>
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-500 text-white">
                <AlertCircle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-slate-900">
                  Akun Tidak Dapat Dihapus Permanen
                </h3>
                <p className="mt-1 text-slate-700 leading-relaxed">
                  {deleteBlockedModal.reason}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setDeleteBlockedModal(null)}
                className="min-h-[42px] rounded-full border border-slate-200 bg-white px-5 py-2 font-semibold text-slate-700 hover:bg-slate-50"
              >
                Tutup
              </button>
              {deleteBlockedModal.user.status_aktif && (
                <button
                  type="button"
                  onClick={() => {
                    const targetUser = deleteBlockedModal.user;
                    setDeleteBlockedModal(null);
                    void handleToggleStatus(targetUser);
                  }}
                  className="min-h-[42px] rounded-full bg-amber-600 px-5 py-2 font-semibold text-white hover:bg-amber-700"
                >
                  Nonaktifkan Akun Ini
                </button>
              )}
            </div>
          </>
        )}
      </MotionModal>
    </div>
  );
};

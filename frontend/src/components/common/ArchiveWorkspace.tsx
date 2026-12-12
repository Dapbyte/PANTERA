import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  archiveService,
  authService,
  projectService,
  type ArchiveDetailResponseData,
  type ArchivePaginatedResponse,
  type ArsipDokumen,
  type CreateArchiveResponseData,
  type ProjectListItem,
  type StorageType,
} from '../../services';
import { extractApiError } from '../../lib/api';
import { formatTanggal } from '../../lib/formatters';
import {
  DESKTOP_BUTTON_SPRING,
  DESKTOP_SPRING,
  useIsDesktop,
} from '../../lib/motionPresets';
import { useUiFeedback } from '../../context/uiFeedbackStore';
import { useRealtimeSync } from '../../context/realtimeSyncStore';
import { DocumentPreviewModal } from './DocumentPreviewModal';
import { DEFAULT_FOLDER_COLOR } from '../../lib/folderTheme';
import { ProjectFolderCard } from './ProjectFolderCard';
import { formatFileSize } from '../../lib/mediaHelpers';
import {
  JENIS_ARSIP_KEUANGAN,
  type ArchiveCategoriesResponse,
} from '../../types/contracts';
import {
  ActionMenu,
  BackButton,
  CustomSelect,
  ErrorAlert,
  FieldError,
  MotionModal,
  SearchInput,
  UploadProgressBar,
  type UploadProgressState,
  FloatingAddButton,
  SkeletonCards,
  SkeletonTable,
  StatusIndicator,
  WheelDatePicker,
  type ActionMenuItem,
} from '../ui';
import {
  SlidersHorizontal,
  Trash2,
  Plus,
  X,
  FolderArchive,
  FileText,
  Printer,
  Edit3,
  Download,
  Upload,
  Loader2,
  CheckCircle2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Eye,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  User as UserIcon,
  Building2,
  Layers,
  BookOpen,
  Cloud,
  StickyNote,
} from 'lucide-react';

const FOLDER_COLORS_STORAGE_KEY = 'pantera_archive_folder_colors_v1';

function readStoredFolderColors(): Record<string, string> {
  if (/\/onboarding\/?$/.test(window.location.pathname)) return {};
  try {
    const raw = window.localStorage.getItem(FOLDER_COLORS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return Object.fromEntries(
        Object.entries(parsed as Record<string, unknown>).filter(
          (entry): entry is [string, string] =>
            typeof entry[1] === 'string' && /^#[0-9A-Fa-f]{6}$/.test(entry[1])
        )
      );
    }
  } catch {
    // Abaikan error storage di browser terbatas
  }
  return {};
}

function saveStoredFolderColors(colors: Record<string, string>): void {
  if (/\/onboarding\/?$/.test(window.location.pathname)) return;
  try {
    window.localStorage.setItem(FOLDER_COLORS_STORAGE_KEY, JSON.stringify(colors));
  } catch {
    // Abaikan error storage di browser terbatas
  }
}

function getUploaderInitials(nama?: string | null): string {
  if (!nama) return '??';
  const parts = nama.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function getUploaderRoleMeta(peran?: string | null): { label: string; badgeClass: string; avatarClass: string } {
  switch (peran) {
    case 'ProjectManager':
      return {
        label: 'PM',
        badgeClass: 'bg-amber-50 text-amber-700',
        avatarClass: 'bg-amber-100 text-amber-800',
      };
    case 'Keuangan':
      return {
        label: 'Keuangan',
        badgeClass: 'bg-emerald-50 text-emerald-700',
        avatarClass: 'bg-emerald-100 text-emerald-800',
      };
    case 'Direktur':
      return {
        label: 'Direktur',
        badgeClass: 'bg-blue-50 text-[#245EDF]',
        avatarClass: 'bg-blue-100 text-[#245EDF]',
      };
    default:
      return {
        label: peran || 'Staf',
        badgeClass: 'bg-slate-100 text-slate-700',
        avatarClass: 'bg-slate-200 text-slate-700',
      };
  }
}

interface ArchiveWorkspaceProps {
  allowCreate?: boolean;
  allowDelete?: boolean;
  allowEditLocation?: boolean;
  allowEditFolderColor?: boolean;
}

const JENIS_ARSIP_OPTIONS = [...JENIS_ARSIP_KEUANGAN];

interface UploadedArchiveFileCardProps {
  file: File;
  onPreview: () => void;
  onPickFile: (f: File | null) => void;
  onRemove: () => void;
}

const UploadedArchiveFileCard: React.FC<UploadedArchiveFileCardProps> = ({
  file,
  onPreview,
  onPickFile,
  onRemove,
}) => {
  const isImage =
    file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp)$/i.test(file.name);
  const extMatch = /\.([A-Za-z0-9]+)$/.exec(file.name);
  const extLabel = extMatch ? extMatch[1].toUpperCase() : 'FILE';
  const [thumbState, setThumbState] = useState<{ file: File; url: string } | null>(null);

  // Buat dan cabut Object URL di dalam useEffect agar tetap valid pada React StrictMode
  useEffect(() => {
    if (!isImage) return;
    let cancelled = false;
    const url = URL.createObjectURL(file);
    void Promise.resolve().then(() => {
      if (!cancelled) {
        setThumbState({ file, url });
      }
    });
    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [file, isImage]);

  const thumbUrl = isImage && thumbState?.file === file ? thumbState.url : null;

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-blue-200 bg-blue-50/50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={file.name}
            className="h-14 w-14 shrink-0 rounded-xl border border-blue-200 bg-white object-cover"
          />
        ) : (
          <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl border border-blue-200 bg-white text-[#245EDF]">
            <FileText className="h-5 w-5" />
            <span className="mt-0.5 text-[9px] font-bold">{extLabel}</span>
          </div>
        )}

        <div className="min-w-0 space-y-0.5">
          <div className="truncate text-xs font-bold text-gray-900">{file.name}</div>
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-gray-500">
            <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-[#245EDF] border border-blue-100">
              {extLabel}
            </span>
            <span>{formatFileSize(file.size)}</span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onPreview}
          className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#245EDF] hover:bg-blue-50"
        >
          <Eye className="h-3 w-3" />
          <span>Pratinjau</span>
        </button>

        <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-gray-700 hover:bg-gray-100">
          <span>Ganti</span>
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={(e) => {
              onPickFile(e.target.files?.[0] ?? null);
              e.target.value = '';
            }}
            className="hidden"
          />
        </label>

        <button
          type="button"
          onClick={onRemove}
          className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-100"
        >
          <Trash2 className="h-3 w-3" />
          <span>Hapus</span>
        </button>
      </div>
    </div>
  );
};

export const ArchiveWorkspace: React.FC<ArchiveWorkspaceProps> = ({
  allowCreate = true,
  allowDelete = false,
  allowEditLocation = true,
  allowEditFolderColor = true,
}) => {
  const queryClient = useQueryClient();
  const { confirm, showToast } = useUiFeedback();
  const { triggerSyncNow } = useRealtimeSync();
  const isDesktop = useIsDesktop();
  const userRole = authService.getUserRole();
  const canEditFolderColor =
    allowEditFolderColor &&
    (userRole === null || userRole === 'Direktur' || userRole === 'Keuangan');

  // Filter, slider folder, sort & pagination state (ARS-03..06)
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterProjectId, setFilterProjectId] = useState('');
  const [jenisArsip, setJenisArsip] = useState('');
  const [tipePenyimpanan, setTipePenyimpanan] = useState('');
  const [lokasiFisik, setLokasiFisik] = useState('');
  const [debouncedLokasi, setDebouncedLokasi] = useState('');
  const [sortOrder, setSortOrder] = useState<'terbaru' | 'terlama'>('terbaru');
  const [perPage, setPerPage] = useState<'10' | '25' | '50' | 'all'>('10');
  const [page, setPage] = useState(1);
  const [localPreviewOpen, setLocalPreviewOpen] = useState(false);
  const [mobileFolderViewId, setMobileFolderViewId] = useState<string>('');

  // Kustom warna folder per proyek (tersimpan di localStorage)
  const [folderColors, setFolderColors] = useState<Record<string, string>>(() =>
    readStoredFolderColors()
  );

  // Popover filter repositori arsip
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [filterCoords, setFilterCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });
  const filterBtnRef = useRef<HTMLButtonElement>(null);
  const filterPopoverRef = useRef<HTMLDivElement>(null);

  // Kontrol slide horizontal folder proyek
  const folderTrackRef = useRef<HTMLDivElement>(null);
  const prevSlideBtnRef = useRef<HTMLButtonElement>(null);
  const nextSlideBtnRef = useRef<HTMLButtonElement>(null);
  const [canSlidePrev, setCanSlidePrev] = useState(false);
  const [canSlideNext, setCanSlideNext] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
    }, 250);
    return () => window.clearTimeout(t);
  }, [searchTerm]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedLokasi(lokasiFisik.trim());
    }, 250);
    return () => window.clearTimeout(t);
  }, [lokasiFisik]);

  const {
    data: archiveData,
    isLoading,
    error: queryError,
  } = useQuery<ArchivePaginatedResponse>({
    queryKey: [
      'archives',
      {
        id_proyek: filterProjectId,
        q: debouncedSearch,
        jenis_arsip: jenisArsip,
        tipe_penyimpanan: tipePenyimpanan,
        lokasi_fisik: debouncedLokasi,
        sort: sortOrder,
        per_page: perPage,
        page,
      },
    ],
    queryFn: () =>
      archiveService.searchArchives({
        id_proyek: filterProjectId ? Number(filterProjectId) : undefined,
        q: debouncedSearch || undefined,
        jenis_arsip: jenisArsip || undefined,
        tipe_penyimpanan: tipePenyimpanan || undefined,
        lokasi_fisik: debouncedLokasi || undefined,
        sort: sortOrder,
        per_page: perPage === 'all' ? 'all' : Number(perPage),
        page,
      }),
  });

  const { data: projects = [], isLoading: loadingProjects } = useQuery<ProjectListItem[]>({
    queryKey: ['projects', 'for-archive'],
    queryFn: () => projectService.getProjects(),
  });

  const { data: categoriesData } = useQuery<ArchiveCategoriesResponse>({
    queryKey: ['archives', 'categories'],
    queryFn: () => archiveService.getCategories(),
  });

  const filterJenisOptions = [
    ...(categoriesData?.baru ?? JENIS_ARSIP_OPTIONS).map((opt) => ({
      value: opt,
      label: opt,
    })),
    ...(categoriesData?.lama ?? []).map((opt) => ({
      value: opt,
      label: `${opt} (Arsip Lama)`,
    })),
  ];

  const archives = archiveData?.items ?? [];
  const meta = archiveData?.meta ?? { current_page: 1, last_page: 1, per_page: 10, total: 0 };

  // Detail + inline preview + edit lokasi + cetak label (ARS-12, ARS-13, ARS-14)
  const [selectedDetail, setSelectedDetail] = useState<ArchiveDetailResponseData | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);
  const [previewContentType, setPreviewContentType] = useState<string>('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewZoom, setPreviewZoom] = useState(100);
  const [editLocationMode, setEditLocationMode] = useState(false);
  const [editRuang, setEditRuang] = useState('');
  const [editRak, setEditRak] = useState('');
  const [editBinder, setEditBinder] = useState('');
  const [editKeterangan, setEditKeterangan] = useState('');
  const [editLocError, setEditLocError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [stickerModalData, setStickerModalData] = useState<{
    label_stiker: string;
    koordinat_label: string;
    judul_dokumen: string;
    nomor_surat: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
      }
    };
  }, [previewObjectUrl]);

  // Create form modal state (ARS-07..ARS-11, GLB-12)
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<CreateArchiveResponseData | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});

  const [formProjectId, setFormProjectId] = useState<string>('');
  const [formJudul, setFormJudul] = useState('');
  const [formNomorSurat, setFormNomorSurat] = useState('');
  const [formJenisArsip, setFormJenisArsip] = useState('Nota');
  const [formJenisTransaksi, setFormJenisTransaksi] = useState('Pembelian Material');
  const [formPihakPenyedia, setFormPihakPenyedia] = useState('');
  const [formTanggal, setFormTanggal] = useState(() => new Date().toISOString().slice(0, 10));
  const [formTipe, setFormTipe] = useState<StorageType>('Hibrida');
  const [formRuang, setFormRuang] = useState('');
  const [formRak, setFormRak] = useState('');
  const [formBinder, setFormBinder] = useState('');
  const [formKeterangan, setFormKeterangan] = useState('');
  const [formFile, setFormFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<UploadProgressState | null>(null);

  const effectiveProjectId = formProjectId || (projects[0] ? String(projects[0].id_proyek) : '');

  const detailRequestSeqRef = useRef(0);

  const closeDetailModal = () => {
    detailRequestSeqRef.current += 1;
    setLoadingDetail(false);
    setPreviewLoading(false);
    setSelectedDetail(null);
    setEditLocationMode(false);
    setPreviewError(null);
    setPreviewContentType('');
    setPreviewZoom(100);
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      setPreviewObjectUrl(null);
    }
  };

  useEffect(() => {
    if (!selectedDetail && !loadingDetail) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        detailRequestSeqRef.current += 1;
        setLoadingDetail(false);
        setPreviewLoading(false);
        setSelectedDetail(null);
        setEditLocationMode(false);
        setPreviewError(null);
        setPreviewContentType('');
        setPreviewZoom(100);
        setPreviewObjectUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
      }
    };
    window.addEventListener('keydown', handleEsc, true);
    return () => window.removeEventListener('keydown', handleEsc, true);
  }, [selectedDetail, loadingDetail]);

  const handleOpenDetail = async (item: ArsipDokumen) => {
    const reqId = ++detailRequestSeqRef.current;
    setLoadingDetail(true);
    setEditLocationMode(false);
    setEditLocError(null);
    setPreviewError(null);
    setPreviewZoom(100);
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      setPreviewObjectUrl(null);
    }

    try {
      const detail = await archiveService.getArchiveDetail(item.id_arsip);
      if (detailRequestSeqRef.current !== reqId) return;
      setSelectedDetail(detail);
      setEditRuang(detail.lokasi_arsip_fisik?.ruang_simpan || '');
      setEditRak(detail.lokasi_arsip_fisik?.nomor_rak || '');
      setEditBinder(detail.lokasi_arsip_fisik?.nomor_binder || '');
      setEditKeterangan(detail.lokasi_arsip_fisik?.keterangan_posisi || '');
      setLoadingDetail(false);

      if (detail.path_digital) {
        setPreviewLoading(true);
        try {
          const { blob, contentType } = await archiveService.fetchArchiveFileBlob(item.id_arsip);
          if (detailRequestSeqRef.current !== reqId) return;
          const url = URL.createObjectURL(blob);
          setPreviewObjectUrl(url);
          setPreviewContentType(contentType);
        } catch (err: unknown) {
          if (detailRequestSeqRef.current !== reqId) return;
          setPreviewError(extractApiError(err, 'Gagal memuat preview dokumen digital.'));
        } finally {
          if (detailRequestSeqRef.current === reqId) {
            setPreviewLoading(false);
          }
        }
      }
    } catch (err: unknown) {
      if (detailRequestSeqRef.current !== reqId) return;
      setLoadingDetail(false);
      showToast({
        type: 'error',
        message: extractApiError(err, 'Gagal membuka detail arsip.'),
      });
    }
  };

  const handleDownloadArchive = async (detail: ArchiveDetailResponseData) => {
    try {
      const { blob } = await archiveService.fetchArchiveFileBlob(detail.id_arsip, true);
      const url = URL.createObjectURL(blob);
      const extMatch = detail.path_digital ? /\.([A-Za-z0-9]+)$/.exec(detail.path_digital) : null;
      const ext = extMatch ? `.${extMatch[1]}` : '';
      const a = document.createElement('a');
      a.href = url;
      a.download = `${detail.kode_arsip}${ext}`;
      a.click();
      URL.revokeObjectURL(url);
      showToast({ type: 'success', message: `Berkas ${detail.kode_arsip} berhasil diunduh.` });
    } catch (err: unknown) {
      showToast({
        type: 'error',
        message: extractApiError(err, 'Gagal mengunduh berkas arsip.'),
      });
    }
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDetail) return;
    if (!editRuang.trim() || !editRak.trim() || !editBinder.trim()) {
      setEditLocError('Ruang simpan, nomor rak, dan nomor binder wajib diisi.');
      return;
    }

    setEditLocError(null);
    setSavingEdit(true);
    try {
      const updated = await archiveService.updateArchive(selectedDetail.id_arsip, {
        ruang_simpan: editRuang.trim(),
        nomor_rak: editRak.trim(),
        nomor_binder: editBinder.trim(),
        keterangan_posisi: editKeterangan.trim() || null,
      });
      setSelectedDetail({
        ...selectedDetail,
        lokasi_arsip_fisik: updated.arsip.lokasi_arsip_fisik,
      });
      setEditLocationMode(false);
      showToast({ type: 'success', message: 'Koordinat lokasi fisik arsip berhasil diperbarui.' });
      await queryClient.invalidateQueries({ queryKey: ['archives'] });
      await triggerSyncNow();
    } catch (err: unknown) {
      setEditLocError(extractApiError(err, 'Gagal memperbarui lokasi fisik arsip.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (item: ArsipDokumen) => {
    const ok = await confirm({
      title: 'Hapus Arsip Dokumen',
      message: `Yakin ingin menghapus arsip ${item.kode_arsip} (${item.judul_dokumen})? Tindakan ini tidak dapat dibatalkan.`,
      confirmLabel: 'Ya, Hapus',
      cancelLabel: 'Batal',
      variant: 'danger',
    });
    if (!ok) return;

    try {
      await archiveService.deleteArchive(item.id_arsip);
      showToast({ type: 'success', message: `Arsip ${item.kode_arsip} berhasil dihapus.` });
      await queryClient.invalidateQueries({ queryKey: ['archives'] });
      await triggerSyncNow();
    } catch (err: unknown) {
      showToast({ type: 'error', message: extractApiError(err, 'Gagal menghapus arsip.') });
    }
  };

  const handlePickedFile = (file: File | null) => {
    if (!file) return;
    const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
    const extOk = /\.(pdf|jpe?g|png)$/i.test(file.name);
    if (!allowed.includes(file.type) && !extOk) {
      setFieldErrors((prev) => ({
        ...prev,
        file: 'Format file harus PDF, JPG, JPEG, atau PNG.',
      }));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setFieldErrors((prev) => ({
        ...prev,
        file: 'Ukuran file melebihi batas maksimal 10 MB.',
      }));
      return;
    }
    setFormFile(file);
    setFieldErrors((prev) => ({ ...prev, file: undefined }));
  };

  const handleCreateArchive = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string | undefined> = {};

    if (!effectiveProjectId) errs.project = 'Proyek wajib dipilih.';
    if (!formJudul.trim()) errs.judul = 'Judul dokumen wajib diisi.';
    if (!formJenisTransaksi.trim()) errs.jenisTransaksi = 'Jenis transaksi wajib diisi.';
    if (!formPihakPenyedia.trim()) errs.pihakPenyedia = 'Pihak/penyedia wajib diisi.';

    if (!/^\d{4}-\d{2}-\d{2}$/.test(formTanggal)) {
      errs.tanggal = 'Pilih tanggal yang valid menggunakan pemilih tanggal.';
    } else {
      const year = Number(formTanggal.slice(0, 4));
      if (year < 1990 || year > 2100) {
        errs.tanggal = 'Tahun tanggal arsip harus di antara 1990 hingga 2100.';
      }
    }

    if (formTipe !== 'Digital') {
      if (!formRuang.trim()) errs.ruang = 'Ruang simpan wajib diisi.';
      if (!formRak.trim()) errs.rak = 'Nomor rak wajib diisi.';
      if (!formBinder.trim()) errs.binder = 'Nomor binder wajib diisi.';
    }

    // ARS-10: Digital Murni dan Hibrida wajib mengunggah file
    if (formTipe !== 'Fisik' && !formFile) {
      errs.file = `Berkas digital wajib diunggah untuk tipe ${formTipe === 'Digital' ? 'Digital Murni' : 'Hibrida'
        }.`;
    }

    if (Object.values(errs).some(Boolean)) {
      setFieldErrors(errs);
      return;
    }

    setFieldErrors({});
    setCreating(true);
    setCreateError(null);
    setUploadProgress(
      formTipe !== 'Fisik' && formFile
        ? { loaded: 0, total: formFile.size, remainingBytes: formFile.size, percent: 0 }
        : null
    );
    try {
      const res = await archiveService.createArchive(
        {
          id_proyek: Number(effectiveProjectId),
          judul_dokumen: formJudul.trim(),
          nomor_surat: formNomorSurat.trim(),
          jenis_arsip: formJenisArsip,
          jenis_transaksi: formJenisTransaksi.trim(),
          pihak_penyedia: formPihakPenyedia.trim(),
          tanggal_arsip: formTanggal,
          tipe_penyimpanan: formTipe,
          ruang_simpan: formTipe === 'Digital' ? undefined : formRuang.trim(),
          nomor_rak: formTipe === 'Digital' ? undefined : formRak.trim(),
          nomor_binder: formTipe === 'Digital' ? undefined : formBinder.trim(),
          keterangan_posisi: formTipe === 'Digital' ? undefined : formKeterangan.trim() || undefined,
          file_dokumen: formTipe === 'Fisik' ? null : formFile,
        },
        (progress) => {
          if (formTipe !== 'Fisik' && formFile) {
            setUploadProgress(progress);
          }
        }
      );
      setCreatedResult(res);
      setIsCreateOpen(false);
      setFormJudul('');
      setFormNomorSurat('');
      setFormPihakPenyedia('');
      setFormRuang('');
      setFormRak('');
      setFormBinder('');
      setFormKeterangan('');
      setFormFile(null);
      setPage(1);
      await queryClient.invalidateQueries({ queryKey: ['archives'] });
      await triggerSyncNow();
    } catch (err: unknown) {
      setCreateError(extractApiError(err, 'Gagal menyimpan arsip baru.'));
    } finally {
      setCreating(false);
      setUploadProgress(null);
    }
  };

  const stripPrefix = (raw: string, prefix: 'rak' | 'binder') =>
    raw.trim().replace(new RegExp(`^${prefix}\\s*[:.-]?\\s*`, 'i'), '').trim() || raw.trim();

  const getStorageIndicatorProps = (tipe: StorageType) => {
    switch (tipe) {
      case 'Hibrida':
        return { label: tipe, tone: 'info' as const };
      case 'Fisik':
        return { label: tipe, tone: 'warning' as const };
      case 'Digital':
        return { label: tipe, tone: 'success' as const };
    }
  };

  const updateSlideBounds = useCallback(() => {
    const el = folderTrackRef.current;
    if (!el) {
      setCanSlidePrev(false);
      setCanSlideNext(false);
      return;
    }
    const maxScroll = el.scrollWidth - el.clientWidth;
    const prevAllowed = el.scrollLeft > 4;
    const nextAllowed = maxScroll - el.scrollLeft > 4;

    if (!prevAllowed && document.activeElement === prevSlideBtnRef.current && nextAllowed) {
      nextSlideBtnRef.current?.focus();
    } else if (!nextAllowed && document.activeElement === nextSlideBtnRef.current && prevAllowed) {
      prevSlideBtnRef.current?.focus();
    }

    setCanSlidePrev(prevAllowed);
    setCanSlideNext(nextAllowed);
  }, []);

  useEffect(() => {
    if (!isFilterOpen) return;

    const updateFilterPosition = () => {
      const btn = filterBtnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const width = Math.min(360, window.innerWidth - 24);
      const estimatedHeight = 460;
      const rawLeft = rect.right - width;
      const clampedLeft = Math.max(12, Math.min(rawLeft, window.innerWidth - width - 12));
      const openUpward =
        window.innerHeight - rect.bottom < estimatedHeight + 12 &&
        rect.top > estimatedHeight + 12;
      const top = openUpward
        ? Math.max(12, rect.top - estimatedHeight - 8)
        : Math.min(window.innerHeight - estimatedHeight - 12, rect.bottom + 8);
      setFilterCoords({ top, left: clampedLeft });
    };

    updateFilterPosition();

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (filterBtnRef.current?.contains(target) || filterPopoverRef.current?.contains(target)) {
        return;
      }
      setIsFilterOpen(false);
    };

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFilterOpen(false);
        filterBtnRef.current?.focus();
      }
    };

    const handleViewport = () => setIsFilterOpen(false);

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    window.addEventListener('resize', handleViewport);

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
      window.removeEventListener('resize', handleViewport);
    };
  }, [isFilterOpen]);

  const slideFolders = (direction: 'prev' | 'next') => {
    const el = folderTrackRef.current;
    if (!el) return;
    const step = Math.max(248, Math.round(el.clientWidth * 0.72));
    el.scrollBy({
      left: direction === 'next' ? step : -step,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  };

  const handleSetFolderColor = (projectId: number, hex: string) => {
    setFolderColors((prev) => {
      const next = { ...prev, [String(projectId)]: hex };
      saveStoredFolderColors(next);
      return next;
    });
  };

  const handleResetFolderColor = (projectId: number) => {
    setFolderColors((prev) => {
      const next = { ...prev };
      delete next[String(projectId)];
      saveStoredFolderColors(next);
      return next;
    });
  };

  const buildArchiveActions = (item: ArsipDokumen): ActionMenuItem[] => {
    const items: ActionMenuItem[] = [
      {
        key: 'detail',
        label: 'Rincian',
        icon: <FileText className="h-4 w-4 text-[#245EDF]" />,
        onClick: () => void handleOpenDetail(item),
      },
    ];
    if (allowDelete) {
      items.push({
        key: 'delete',
        label: 'Hapus',
        icon: <Trash2 className="h-4 w-4" />,
        variant: 'danger',
        onClick: () => void handleDelete(item),
      });
    }
    return items;
  };

  const serverError = queryError ? extractApiError(queryError, 'Gagal memuat daftar arsip.') : null;
  const normalizedSearch = searchTerm.trim().toLowerCase();
  const isSearchSynced = Boolean(
    normalizedSearch && debouncedSearch.toLowerCase() === normalizedSearch
  );
  const matchedArchiveProjectIds = new Set(
    isSearchSynced ? archives.map((a) => a.id_proyek) : []
  );
  const visibleProjects = normalizedSearch
    ? projects.filter(
      (proj) =>
        proj.nama_proyek.toLowerCase().includes(normalizedSearch) ||
        proj.kode_proyek.toLowerCase().includes(normalizedSearch) ||
        (proj.dinas_pemberi_kerja?.toLowerCase().includes(normalizedSearch) ?? false) ||
        matchedArchiveProjectIds.has(proj.id_proyek)
    )
    : projects;

  useEffect(() => {
    const raf = window.requestAnimationFrame(updateSlideBounds);
    window.addEventListener('resize', updateSlideBounds);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateSlideBounds);
    };
  }, [visibleProjects.length, loadingProjects, updateSlideBounds]);

  const activeProject = projects.find((p) => String(p.id_proyek) === filterProjectId) ?? null;
  const mobileActiveProject =
    projects.find((p) => String(p.id_proyek) === mobileFolderViewId) ?? null;
  const folderCounts = archiveData?.folder_counts ?? {};
  const activeFilterCount =
    (filterProjectId ? 1 : 0) +
    (jenisArsip ? 1 : 0) +
    (tipePenyimpanan ? 1 : 0) +
    (debouncedLokasi ? 1 : 0) +
    (sortOrder !== 'terbaru' ? 1 : 0);
  const hasAnySearchOrFilter = Boolean(debouncedSearch || activeFilterCount > 0);
  const isPdfPreview =
    previewContentType.includes('pdf') ||
    (selectedDetail?.path_digital?.toLowerCase().endsWith('.pdf') ?? false);
  const isImagePreview =
    previewContentType.startsWith('image/') ||
    /\.(png|jpe?g|gif|webp|bmp)$/i.test(selectedDetail?.path_digital ?? '');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#245EDF] text-white shadow-xs">
            <FolderArchive className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#245EDF] tracking-tight">
              Repositori Arsip
            </h1>
            <p className="text-xs text-gray-500">
              Kelola folder proyek, salinan digital, dan posisi rak penyimpanan keuangan
            </p>
          </div>
        </div>
        {allowCreate && (
          <button
            data-tour="arsip-catat-baru"
            type="button"
            onClick={() => {
              setCreateError(null);
              setFieldErrors({});
              if (filterProjectId) {
                setFormProjectId(filterProjectId);
              }
              setIsCreateOpen(true);
            }}
            className="hidden items-center justify-center gap-2 rounded-full bg-[#245EDF] px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-500/20 hover:bg-blue-600 md:inline-flex"
          >
            <Plus className="h-4 w-4" />
            <span>Catat Arsip Baru</span>
          </button>
        )}
      </div>


      {/* White Search Bar + Filter Icon Button */}
      <div className="space-y-2.5">
        <SearchInput
          value={searchTerm}
          onChange={(val) => {
            setSearchTerm(val);
            setPage(1);
          }}
          ariaLabel="Cari kode arsip, judul dokumen, nomor surat, atau proyek"
          clearAriaLabel="Hapus pencarian arsip"
          placeholder="Cari judul dokumen, nomor surat, kode arsip, atau penyedia..."
          rightSlot={
            <motion.button
              ref={filterBtnRef}
              type="button"
              aria-label="Filter arsip dokumen"
              aria-haspopup="dialog"
              aria-expanded={isFilterOpen}
              onClick={() => setIsFilterOpen((prev) => !prev)}
              whileHover={isDesktop ? { scale: 1.05 } : undefined}
              whileTap={isDesktop ? { scale: 0.94 } : undefined}
              transition={DESKTOP_BUTTON_SPRING}
              className={`relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition ${isFilterOpen || activeFilterCount > 0
                ? 'bg-blue-50 text-[#245EDF]'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
          >
            <SlidersHorizontal className="h-5 w-5" />
            {activeFilterCount > 0 && (
              <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#245EDF] px-1 text-[10px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
            </motion.button>
          }
        />

        {/* Active Filter Chips */}
        {hasAnySearchOrFilter && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {activeProject && (
              <motion.button
                type="button"
                whileHover={isDesktop ? { y: -1, scale: 1.02 } : undefined}
                whileTap={isDesktop ? { scale: 0.96 } : undefined}
                transition={DESKTOP_BUTTON_SPRING}
                onClick={() => {
                  setFilterProjectId('');
                  setMobileFolderViewId('');
                  setPage(1);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 font-semibold text-[#245EDF] hover:bg-blue-100"
              >
                <span>Folder: {activeProject.nama_proyek}</span>
                <X className="h-3.5 w-3.5" />
              </motion.button>
            )}
            {jenisArsip && (
              <motion.button
                type="button"
                whileHover={isDesktop ? { y: -1, scale: 1.02 } : undefined}
                whileTap={isDesktop ? { scale: 0.96 } : undefined}
                transition={DESKTOP_BUTTON_SPRING}
                onClick={() => {
                  setJenisArsip('');
                  setPage(1);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50"
              >
                <span>Jenis: {jenisArsip}</span>
                <X className="h-3.5 w-3.5 text-slate-400" />
              </motion.button>
            )}
            {tipePenyimpanan && (
              <motion.button
                type="button"
                whileHover={isDesktop ? { y: -1, scale: 1.02 } : undefined}
                whileTap={isDesktop ? { scale: 0.96 } : undefined}
                transition={DESKTOP_BUTTON_SPRING}
                onClick={() => {
                  setTipePenyimpanan('');
                  setPage(1);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50"
              >
                <span>Tipe: {tipePenyimpanan}</span>
                <X className="h-3.5 w-3.5 text-slate-400" />
              </motion.button>
            )}
            {debouncedLokasi && (
              <motion.button
                type="button"
                whileHover={isDesktop ? { y: -1, scale: 1.02 } : undefined}
                whileTap={isDesktop ? { scale: 0.96 } : undefined}
                transition={DESKTOP_BUTTON_SPRING}
                onClick={() => {
                  setLokasiFisik('');
                  setPage(1);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50"
              >
                <span>Lokasi: {debouncedLokasi}</span>
                <X className="h-3.5 w-3.5 text-slate-400" />
              </motion.button>
            )}
            {sortOrder !== 'terbaru' && (
              <motion.button
                type="button"
                whileHover={isDesktop ? { y: -1, scale: 1.02 } : undefined}
                whileTap={isDesktop ? { scale: 0.96 } : undefined}
                transition={DESKTOP_BUTTON_SPRING}
                onClick={() => {
                  setSortOrder('terbaru');
                  setPage(1);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50"
              >
                <span>Urutan: Terlama</span>
                <X className="h-3.5 w-3.5 text-slate-400" />
              </motion.button>
            )}
            <motion.button
              type="button"
              whileHover={isDesktop ? { scale: 1.03 } : undefined}
              whileTap={isDesktop ? { scale: 0.96 } : undefined}
              transition={DESKTOP_BUTTON_SPRING}
              onClick={() => {
                setSearchTerm('');
                setFilterProjectId('');
                setMobileFolderViewId('');
                setJenisArsip('');
                setTipePenyimpanan('');
                setLokasiFisik('');
                setSortOrder('terbaru');
                setPage(1);
              }}
              className="px-2 py-1 font-semibold text-[#245EDF] hover:underline"
            >
              Reset Semua
            </motion.button>
          </div>
        )}
      </div>

      {/* Filter Popover */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isFilterOpen && (
              <motion.div
                ref={filterPopoverRef}
                role="dialog"
                aria-label="Filter Arsip Dokumen"
                style={{ top: filterCoords.top, left: filterCoords.left, transformOrigin: 'top right' }}
                initial={isDesktop ? { opacity: 0, scale: 0.94, y: -8 } : false}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={isDesktop ? { opacity: 0, scale: 0.94, y: -8 } : undefined}
                transition={DESKTOP_SPRING}
                className="fixed z-[90] w-[360px] max-w-[calc(100vw-24px)] rounded-3xl border border-slate-200 bg-white p-5 shadow-[0_20px_50px_rgba(15,23,42,0.18)] space-y-4"
              >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Filter Arsip</h3>
              <button
                type="button"
                aria-label="Tutup filter arsip"
                onClick={() => setIsFilterOpen(false)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Proyek
                </span>
                <CustomSelect
                  ariaLabel="Filter proyek arsip"
                  searchable
                  value={filterProjectId}
                  onChange={(val) => {
                    setFilterProjectId(val);
                    setMobileFolderViewId(val);
                    setPage(1);
                  }}
                  options={[
                    { value: '', label: 'Semua Proyek' },
                    ...projects.map((p) => ({
                      value: String(p.id_proyek),
                      label: p.nama_proyek,
                    })),
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Jenis Dokumen
                  </span>
                  <CustomSelect
                    ariaLabel="Filter jenis arsip"
                    value={jenisArsip}
                    onChange={(val) => {
                      setJenisArsip(val);
                      setPage(1);
                    }}
                    options={[
                      { value: '', label: 'Semua Jenis' },
                      ...filterJenisOptions,
                    ]}
                  />
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Tipe Simpan
                  </span>
                  <CustomSelect
                    ariaLabel="Filter tipe penyimpanan"
                    value={tipePenyimpanan}
                    onChange={(val) => {
                      setTipePenyimpanan(val);
                      setPage(1);
                    }}
                    options={[
                      { value: '', label: 'Semua Tipe' },
                      { value: 'Hibrida', label: 'Hibrida' },
                      { value: 'Fisik', label: 'Fisik' },
                      { value: 'Digital', label: 'Digital' },
                    ]}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Lokasi Fisik
                </span>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    aria-label="Filter lokasi fisik ruang rak atau binder"
                    value={lokasiFisik}
                    onChange={(e) => {
                      setLokasiFisik(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Ruang / Rak / Binder..."
                    className="w-full rounded-xl border border-gray-200 bg-slate-50 py-2.5 pl-8 pr-3 text-xs text-gray-800 placeholder:text-gray-400 focus:border-[#245EDF] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Urutan
                </span>
                <CustomSelect
                  ariaLabel="Urutkan tanggal arsip"
                  value={sortOrder}
                  onChange={(val) => {
                    setSortOrder(val as 'terbaru' | 'terlama');
                    setPage(1);
                  }}
                  options={[
                    { value: 'terbaru', label: 'Terbaru' },
                    { value: 'terlama', label: 'Terlama' },
                  ]}
                />
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 pt-3">
              {activeFilterCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setFilterProjectId('');
                    setMobileFolderViewId('');
                    setJenisArsip('');
                    setTipePenyimpanan('');
                    setLokasiFisik('');
                    setSortOrder('terbaru');
                    setPage(1);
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

      <ErrorAlert message={serverError} />

      {/* ===================================================================== */}
      {/* TAMPILAN MOBILE: Folder Mini + Drill-Down ke Halaman Detail Berkas    */}
      {/* ===================================================================== */}
      <div className="space-y-4 pb-20 md:hidden">
        {mobileFolderViewId && mobileActiveProject ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <BackButton
                onClick={() => {
                  setMobileFolderViewId('');
                  setFilterProjectId('');
                  setPage(1);
                }}
                title="Kembali ke Daftar Folder"
              />
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                {meta.total} berkas
              </span>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <span
                aria-hidden="true"
                style={{
                  backgroundColor:
                    folderColors[String(mobileActiveProject.id_proyek)] ?? DEFAULT_FOLDER_COLOR,
                }}
                className="h-9 w-9 shrink-0 rounded-xl shadow-xs"
              />
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-bold leading-snug text-slate-900">
                  {mobileActiveProject.nama_proyek}
                </h2>
                <p className="truncate text-xs text-slate-500">
                  {mobileActiveProject.dinas_pemberi_kerja}
                </p>
              </div>
            </div>
          </>
        ) : (
          <section aria-roledescription="carousel" aria-label="Folder proyek mobile" className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">Folder</h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                  {visibleProjects.length}
                </span>
              </div>
            </div>

            {loadingProjects ? (
              <SkeletonCards count={2} />
            ) : visibleProjects.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center space-y-1.5 shadow-xs">
                <FolderArchive className="mx-auto h-7 w-7 text-slate-300" />
                <p className="text-xs font-semibold text-slate-700">
                  {normalizedSearch
                    ? `Tidak ada folder yang sesuai dengan "${searchTerm.trim()}"`
                    : 'Belum ada folder proyek tersedia'}
                </p>
              </div>
            ) : (
              <div
                role="group"
                aria-label="Daftar folder proyek mobile"
                className="pantera-folder-carousel-track"
              >
                {visibleProjects.map((proj, index) => {
                  const stat = folderCounts[String(proj.id_proyek)];
                  const fallbackCount = archives.filter((a) => a.id_proyek === proj.id_proyek).length;
                  const fileCount = stat ? stat.count : fallbackCount;
                  const latestTanggal = stat?.latest_tanggal ?? null;
                  const isSelected = filterProjectId === String(proj.id_proyek);
                  const colorHex = folderColors[String(proj.id_proyek)] ?? DEFAULT_FOLDER_COLOR;

                  return (
                    <ProjectFolderCard
                      key={`mob-${proj.id_proyek}`}
                      project={proj}
                      fileCount={fileCount}
                      latestTanggal={latestTanggal}
                      colorHex={colorHex}
                      isSelected={isSelected}
                      compact
                      canEditColor={canEditFolderColor}
                      slideLabel={`${index + 1} dari ${visibleProjects.length}`}
                      onSelect={() => {
                        setMobileFolderViewId(String(proj.id_proyek));
                        setFilterProjectId(String(proj.id_proyek));
                        setPage(1);
                      }}
                      onChangeColor={(hex) => handleSetFolderColor(proj.id_proyek, hex)}
                      onResetColor={() => handleResetFolderColor(proj.id_proyek)}
                    />
                  );
                })}
              </div>
            )}
          </section>
        )}

        <section aria-label="Daftar berkas mobile" className="space-y-2.5">
          {!mobileFolderViewId && (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">Berkas Dokumen</h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                  {meta.total} berkas
                </span>
              </div>
            </div>
          )}

          {isLoading ? (
            <SkeletonCards count={3} />
          ) : archives.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-2.5 shadow-xs">
              <FolderArchive className="mx-auto h-7 w-7 text-slate-300" />
              <p className="text-sm font-semibold text-slate-700">
                {activeProject
                  ? `Folder ${activeProject.nama_proyek} masih kosong`
                  : 'Arsip tidak ditemukan di repositori'}
              </p>
              <p className="text-xs text-slate-500">
                {activeProject
                  ? 'Belum ada dokumen arsip keuangan yang tercatat pada proyek ini.'
                  : 'Coba ubah kata kunci pencarian atau filter arsip.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {archives.map((item) => {
                const uploaderName = item.pencatat?.nama || 'Tidak diketahui';
                const uploaderMeta = getUploaderRoleMeta(item.pencatat?.peran);
                return (
                  <div
                    key={`mob-card-${item.id_arsip}`}
                    className="rounded-2xl border border-slate-200/80 bg-white px-3.5 py-3 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#245EDF] text-white">
                          <FileText className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="line-clamp-1 text-[13px] font-bold text-slate-900">
                            {item.judul_dokumen}
                          </div>
                          <div className="truncate text-[11px] text-slate-500">
                            {mobileFolderViewId
                              ? item.jenis_arsip
                              : item.proyek?.nama_proyek
                                ? `${item.proyek.nama_proyek} • ${item.jenis_arsip}`
                                : item.jenis_arsip}
                          </div>
                        </div>
                      </div>
                      <ActionMenu
                        items={buildArchiveActions(item)}
                        ariaLabel={`Aksi arsip ${item.kode_arsip}`}
                      />
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="inline-flex min-w-0 items-center gap-1">
                          <UserIcon className="h-3 w-3 shrink-0 text-slate-400" />
                          <span className="truncate font-medium text-slate-700">{uploaderName}</span>
                          <span
                            className={`inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${uploaderMeta.badgeClass}`}
                          >
                            {uploaderMeta.label}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <Calendar className="h-3 w-3 shrink-0 text-slate-400" />
                          <span>{formatTanggal(item.tanggal_arsip)}</span>
                        </span>
                      </div>
                      <StatusIndicator {...getStorageIndicatorProps(item.tipe_penyimpanan)} size="xs" />
                    </div>

                    {item.tipe_penyimpanan !== 'Digital' ? (
                      <div className="mt-1.5 flex items-center gap-1.5 truncate text-[11px] text-slate-600">
                        <Building2 className="h-3 w-3 shrink-0 text-[#245EDF]" />
                        <span className="truncate">
                          {item.lokasi_arsip_fisik?.ruang_simpan || 'Belum dicatat'}
                        </span>
                      </div>
                    ) : (
                      <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                        <Cloud className="h-3 w-3 shrink-0 text-emerald-600" />
                        <span>Hanya Digital</span>
                      </div>
                    )}
                  </div>
                );
              })}

              {meta.last_page > 1 && (
                <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600 shadow-xs">
                  <button
                    type="button"
                    disabled={meta.current_page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Prev</span>
                  </button>
                  <span className="font-semibold text-slate-700">
                    {meta.current_page} / {meta.last_page}
                  </span>
                  <button
                    type="button"
                    disabled={meta.current_page >= meta.last_page}
                    onClick={() => setPage((p) => Math.min(meta.last_page, p + 1))}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 disabled:opacity-40"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* ===================================================================== */}
      {/* TAMPILAN DESKTOP: Carousel Folder + Tabel Berkas Mudah Dibaca         */}
      {/* ===================================================================== */}
      <div className="hidden space-y-6 md:block"> 
        <section
          data-tour="arsip-folder-proyek"
          aria-roledescription="carousel"
          aria-label="Folder proyek"
          className="space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold text-slate-900">Folder</h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                {visibleProjects.length}
              </span>
              {activeProject && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterProjectId('');
                    setMobileFolderViewId('');
                    setPage(1);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-[#245EDF] hover:bg-blue-100"
                >
                  <span>Semua Folder</span>
                </button>
              )}
            </div>

            {visibleProjects.length > 0 && (
              <div className="flex items-center gap-1.5">
                <button
                  ref={prevSlideBtnRef}
                  type="button"
                  aria-label="Geser folder ke kiri"
                  disabled={!canSlidePrev}
                  onClick={() => slideFolders('prev')}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  ref={nextSlideBtnRef}
                  type="button"
                  aria-label="Geser folder ke kanan"
                  disabled={!canSlideNext}
                  onClick={() => slideFolders('next')}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {loadingProjects ? (
            <SkeletonCards count={3} />
          ) : visibleProjects.length === 0 ? (
            <div className="rounded-2xl border border-gray-100 bg-white p-8 text-center space-y-2 shadow-sm">
              <FolderArchive className="mx-auto h-8 w-8 text-gray-300" />
              <p className="text-sm font-semibold text-gray-700">
                {normalizedSearch
                  ? `Tidak ada folder yang sesuai dengan pencarian "${searchTerm.trim()}"`
                  : 'Belum ada folder proyek tersedia'}
              </p>
              <p className="text-xs text-gray-400">
                {normalizedSearch
                  ? 'Hapus atau ubah kata kunci pencarian untuk menampilkan kembali seluruh folder proyek.'
                  : 'Folder proyek akan muncul secara otomatis saat Project Manager membuat proyek baru.'}
              </p>
            </div>
          ) : (
            <div
              ref={folderTrackRef}
              onScroll={updateSlideBounds}
              role="group"
              aria-label="Daftar folder proyek dapat digeser"
              className="pantera-folder-carousel-track"
            >
              {visibleProjects.map((proj, index) => {
                const stat = folderCounts[String(proj.id_proyek)];
                const fallbackCount = archives.filter((a) => a.id_proyek === proj.id_proyek).length;
                const fileCount = stat ? stat.count : fallbackCount;
                const latestTanggal = stat?.latest_tanggal ?? null;
                const isSelected = filterProjectId === String(proj.id_proyek);
                const colorHex = folderColors[String(proj.id_proyek)] ?? DEFAULT_FOLDER_COLOR;

                return (
                  <ProjectFolderCard
                    key={proj.id_proyek}
                    project={proj}
                    fileCount={fileCount}
                    latestTanggal={latestTanggal}
                    colorHex={colorHex}
                    isSelected={isSelected}
                    canEditColor={canEditFolderColor}
                    slideLabel={`${index + 1} dari ${visibleProjects.length}`}
                    onSelect={() => {
                      setFilterProjectId((prev) =>
                        prev === String(proj.id_proyek) ? '' : String(proj.id_proyek)
                      );
                      setPage(1);
                    }}
                    onChangeColor={(hex) => handleSetFolderColor(proj.id_proyek, hex)}
                    onResetColor={() => handleResetFolderColor(proj.id_proyek)}
                  />
                );
              })}
            </div>
          )}
        </section>

        <section aria-label="Daftar dokumen arsip" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                {activeProject ? `Berkas — ${activeProject.nama_proyek}` : 'Berkas Dokumen'}
              </h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                {meta.total} berkas
              </span>
            </div>
          </div>

          {isLoading ? (
            <SkeletonTable rows={6} cols={6} />
          ) : archives.length === 0 ? (
            <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center space-y-3 shadow-sm">
              <FolderArchive className="mx-auto h-8 w-8 text-gray-300" />
              <p className="text-sm font-semibold text-gray-700">
                {activeProject
                  ? `Folder ${activeProject.nama_proyek} masih kosong`
                  : 'Arsip tidak ditemukan di repositori'}
              </p>
              <p className="text-xs text-gray-400">
                {activeProject
                  ? 'Belum ada dokumen arsip keuangan yang tercatat pada proyek ini.'
                  : 'Coba ubah filter pencarian atau catat dokumen arsip baru.'}
              </p>
              {activeProject && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterProjectId('');
                    setMobileFolderViewId('');
                    setPage(1);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-[#245EDF] hover:bg-blue-100"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Lihat Semua Berkas</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div
                tabIndex={0}
                role="region"
                aria-label="Daftar dokumen arsip keuangan"
                className="overflow-x-auto px-0.5 pb-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#245EDF]"
              >
                <table className="pantera-card-table min-w-[920px]">
                  <caption className="sr-only">
                    Daftar dokumen arsip keuangan proyek
                  </caption>
                  <thead>
                    <tr>
                      <th className="pl-5 pr-3">
                        Dokumen
                      </th>
                      <th className="px-3">
                        Ditambahkan Oleh
                      </th>
                      <th className="px-3">
                        Jenis &amp; Tanggal
                      </th>
                      <th className="px-3">
                        Tipe
                      </th>
                      <th className="px-3">
                        Lokasi Fisik
                      </th>
                      <th className="pl-2 pr-5 text-center">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody className="text-sm text-slate-800">
                    {archives.map((item) => {
                      const uploaderName = item.pencatat?.nama || 'Tidak diketahui';
                      const uploaderMeta = getUploaderRoleMeta(item.pencatat?.peran);
                      return (
                        <tr key={item.id_arsip}>
                          <td className="py-4 pl-5 pr-3">
                            <div className="text-[15px] font-semibold leading-snug text-slate-900">
                              {item.judul_dokumen}
                            </div>
                            <div className="mt-0.5 text-xs font-medium text-slate-600">
                              {item.proyek?.nama_proyek || `Proyek #${item.id_proyek}`}
                            </div>
                          </td>
                          <td className="py-4 px-3">
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${uploaderMeta.avatarClass}`}
                              >
                                {getUploaderInitials(uploaderName)}
                              </div>
                              <div className="min-w-0">
                                <div className="truncate text-sm font-semibold text-slate-900">
                                  {uploaderName}
                                </div>
                                <div className="text-xs font-medium text-slate-500">
                                  {uploaderMeta.label}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-4 px-3 whitespace-nowrap">
                            <div className="text-sm font-semibold text-slate-800">
                              {item.jenis_arsip}
                            </div>
                            <div className="mt-0.5 text-xs text-slate-500">
                              {formatTanggal(item.tanggal_arsip)}
                            </div>
                          </td>
                          <td className="py-4 px-3 whitespace-nowrap">
                            <StatusIndicator {...getStorageIndicatorProps(item.tipe_penyimpanan)} size="sm" />
                          </td>
                          <td className="py-4 px-3 text-sm leading-snug text-slate-700">
                            {item.lokasi_arsip_fisik ? (
                              <div className="space-y-1">
                                <div className="flex items-start gap-1.5 font-medium text-slate-800">
                                  <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#245EDF]" />
                                  <span>{item.lokasi_arsip_fisik.ruang_simpan}</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                                  <span className="inline-flex items-center gap-1">
                                    <Layers className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                    <span>
                                      Rak {stripPrefix(item.lokasi_arsip_fisik.nomor_rak, 'rak')}
                                    </span>
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <BookOpen className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                    <span>
                                      Binder{' '}
                                      {stripPrefix(item.lokasi_arsip_fisik.nomor_binder, 'binder')}
                                    </span>
                                  </span>
                                </div>
                              </div>
                            ) : item.tipe_penyimpanan === 'Digital' ? (
                              <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
                                <Cloud className="h-4 w-4 shrink-0 text-emerald-600" />
                                <span>Hanya Digital</span>
                              </span>
                            ) : (
                              <span className="text-slate-400">Belum dicatat</span>
                            )}
                          </td>
                          <td className="py-3 pl-2 pr-5 text-center">
                            <ActionMenu
                              items={buildArchiveActions(item)}
                              ariaLabel={`Aksi arsip ${item.kode_arsip}`}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer (ARS-04) */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-100 bg-white px-5 py-3.5 text-sm text-gray-600 shadow-sm">
                <div className="flex items-center gap-2.5">
                  <span>Tampilkan</span>
                  <div className="w-32">
                    <CustomSelect
                      ariaLabel="Jumlah item per halaman"
                      value={perPage}
                      onChange={(val) => {
                        setPerPage(val as '10' | '25' | '50' | 'all');
                        setPage(1);
                      }}
                      options={[
                        { value: '10', label: '10 item' },
                        { value: '25', label: '25 item' },
                        { value: '50', label: '50 item' },
                        { value: 'all', label: 'Semua' },
                      ]}
                    />
                  </div>
                  <span className="text-gray-500">
                    Total <strong>{meta.total}</strong> arsip
                  </span>
                </div>

                {meta.last_page > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={meta.current_page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 rounded-xl border border-gray-200 px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      <span>Prev</span>
                    </button>
                    <span className="px-2.5 text-xs font-semibold text-gray-700">
                      {meta.current_page} / {meta.last_page}
                    </span>
                    <button
                      type="button"
                      disabled={meta.current_page >= meta.last_page}
                      onClick={() => setPage((p) => Math.min(meta.last_page, p + 1))}
                      className="inline-flex items-center gap-1 rounded-xl border border-gray-200 px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Modal Detail + Preview Inline + Cetak Label (ARS-12, ARS-13, ARS-14) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <MotionModal
            open={Boolean(selectedDetail || loadingDetail)}
            onClose={closeDetailModal}
            backdropClassName="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 px-2 pt-3 pb-0 backdrop-blur-sm sm:px-4 sm:pt-4 sm:pb-0"
            className="flex h-[96dvh] max-h-[96dvh] w-[96vw] max-w-[1280px] flex-col overflow-hidden rounded-t-3xl rounded-b-none bg-white shadow-2xl"
            ariaLabel="Rincian dan Pratinjau Arsip"
          >
            <div className="flex items-center justify-between border-b border-slate-100 bg-white px-6 py-4 sm:px-7 sm:py-5">
              <div className="min-w-0 pr-3">
                <h3 className="text-lg font-bold text-slate-900 sm:text-xl">
                  Rincian &amp; Pratinjau Arsip
                </h3>
                {selectedDetail && (
                  <p className="mt-0.5 truncate font-mono text-sm font-medium text-[#245EDF]">
                    {selectedDetail.kode_arsip} • No. Surat: {selectedDetail.nomor_surat}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Tutup rincian arsip"
                onClick={closeDetailModal}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-rose-50 hover:text-rose-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {loadingDetail || !selectedDetail ? (
              <div className="flex flex-1 items-center justify-center gap-2 py-16 text-sm text-slate-500">
                <Loader2 className="h-5 w-5 animate-spin text-[#245EDF]" />
                <span>Memuat detail arsip…</span>
              </div>
            ) : (
              <div className="grid min-h-0 flex-1 grid-cols-1 gap-6 overflow-y-auto bg-white p-5 sm:p-7 lg:grid-cols-12 lg:overflow-hidden">
                {/* Panel Kiri: Preview Dokumen (Putih Konsisten & Full Height) */}
                <div className="flex min-h-[380px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white lg:col-span-7 lg:h-full">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 text-sm">
                    <span className="flex items-center gap-2 font-bold text-slate-900">
                      <FileText className="h-4 w-4 text-[#245EDF]" />
                      <span>Pratinjau Dokumen</span>
                    </span>
                    {selectedDetail.path_digital && (
                      <div className="flex flex-wrap items-center gap-2">
                        {previewObjectUrl && (
                          <>
                            {!isPdfPreview && isImagePreview && (
                              <div className="inline-flex items-center rounded-full border border-slate-200 bg-white p-0.5 text-xs">
                                <button
                                  type="button"
                                  aria-label="Perkecil pratinjau arsip"
                                  onClick={() => setPreviewZoom((z) => Math.max(50, z - 25))}
                                  className="rounded-full p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#245EDF]"
                                >
                                  <ZoomOut className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Reset zoom pratinjau arsip"
                                  onClick={() => setPreviewZoom(100)}
                                  className="px-2 font-mono text-xs font-semibold text-slate-700"
                                >
                                  {previewZoom}%
                                </button>
                                <button
                                  type="button"
                                  aria-label="Perbesar pratinjau arsip"
                                  onClick={() => setPreviewZoom((z) => Math.min(200, z + 25))}
                                  className="rounded-full p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#245EDF]"
                                >
                                  <ZoomIn className="h-4 w-4" />
                                </button>
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                window.open(previewObjectUrl, '_blank', 'noopener,noreferrer')
                              }
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:text-sm"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">Tab Baru</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDownloadArchive(selectedDetail)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#245EDF] px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-600 sm:text-sm"
                        >
                          <Download className="h-4 w-4" />
                          <span>Unduh</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-white p-4">
                    {!selectedDetail.path_digital ? (
                      <div className="space-y-2 p-6 text-center text-sm text-slate-500">
                        <FolderArchive className="mx-auto h-12 w-12 text-slate-300" />
                        <div className="font-bold text-slate-800">Arsip Fisik Murni</div>
                        <p>Dokumen ini disimpan dalam binder fisik tanpa lampiran digital.</p>
                      </div>
                    ) : previewLoading ? (
                      <div className="flex items-center gap-2 text-sm text-slate-500">
                        <Loader2 className="h-5 w-5 animate-spin text-[#245EDF]" />
                        <span>Memuat berkas dokumen…</span>
                      </div>
                    ) : previewError ? (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                        {previewError}
                      </div>
                    ) : previewObjectUrl ? (
                      isPdfPreview ? (
                        <>
                          <div className="hidden h-full w-full sm:block">
                            <div className="relative isolate h-[460px] w-full overflow-hidden rounded-xl border border-slate-200 bg-white lg:h-full">
                              <iframe
                                title={`Preview ${selectedDetail.judul_dokumen}`}
                                src={previewObjectUrl}
                                className="h-full w-full border-0 bg-white"
                              />
                            </div>
                          </div>
                          <div className="w-full sm:hidden">
                            <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-xs">
                              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#245EDF] text-white">
                                <FileText className="h-6 w-6" />
                              </div>
                              <div className="w-full truncate text-sm font-bold text-slate-900">
                                {selectedDetail.judul_dokumen}
                              </div>
                              <div className="mt-0.5 w-full truncate font-mono text-xs text-[#245EDF]">
                                {selectedDetail.kode_arsip}
                              </div>
                              <p className="mt-2 text-xs text-slate-500">
                                Pratinjau PDF di layar kecil dibuka di tab baru agar tampilan tetap rapi.
                              </p>
                              <div className="mt-4 flex w-full flex-col gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    window.open(previewObjectUrl, '_blank', 'noopener,noreferrer')
                                  }
                                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full bg-[#245EDF] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-600"
                                >
                                  <ExternalLink className="h-4 w-4" />
                                  <span>Buka PDF di Tab Baru</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDownloadArchive(selectedDetail)}
                                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                  <Download className="h-4 w-4" />
                                  <span>Unduh</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="flex max-h-full w-full items-center justify-center overflow-auto">
                          <img
                            src={previewObjectUrl}
                            alt={selectedDetail.judul_dokumen}
                            style={{ width: previewZoom === 100 ? undefined : `${previewZoom}%` }}
                            className={
                              previewZoom === 100
                                ? 'max-h-[480px] w-auto rounded-xl object-contain shadow-xs'
                                : 'h-auto max-w-none rounded-xl object-contain shadow-xs'
                            }
                          />
                        </div>
                      )
                    ) : null}
                  </div>
                </div>

                {/* Panel Kanan: Satu Card Putih Utuh Full Height (Metadata, Koordinat & Aksi) */}
                <div className="flex min-h-0 flex-col lg:col-span-5 lg:h-full">
                  <div className="flex min-h-0 flex-1 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6">
                    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
                      <div className="flex items-center justify-between gap-2">
                        <StatusIndicator
                          {...getStorageIndicatorProps(selectedDetail.tipe_penyimpanan)}
                          size="sm"
                        />
                        <span className="text-sm font-semibold text-slate-600">
                          {selectedDetail.jenis_arsip}
                        </span>
                      </div>

                      <h4 className="text-lg font-bold leading-snug text-slate-900 sm:text-xl">
                        {selectedDetail.judul_dokumen}
                      </h4>

                      <dl className="grid grid-cols-2 gap-x-5 gap-y-4 border-t border-slate-100 pt-4">
                        <div>
                          <dt className="text-xs font-medium text-slate-500">Nomor Surat</dt>
                          <dd className="mt-1 break-words font-mono text-sm font-semibold text-slate-900">
                            {selectedDetail.nomor_surat}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs font-medium text-slate-500">Tanggal Arsip</dt>
                          <dd className="mt-1 text-sm font-semibold text-slate-900">
                            {formatTanggal(selectedDetail.tanggal_arsip)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs font-medium text-slate-500">Penyedia / Pihak</dt>
                          <dd className="mt-1 break-words text-sm font-semibold text-slate-900">
                            {selectedDetail.pihak_penyedia}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs font-medium text-slate-500">Proyek</dt>
                          <dd className="mt-1 break-words text-sm font-semibold text-slate-900">
                            {selectedDetail.proyek?.nama_proyek || `Proyek #${selectedDetail.id_proyek}`}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs font-medium text-slate-500">Ditambahkan Oleh</dt>
                          <dd className="mt-1 break-words text-sm font-semibold text-slate-900">
                            {selectedDetail.pencatat?.nama || 'Tidak diketahui'}
                            {selectedDetail.pencatat?.peran
                              ? ` (${getUploaderRoleMeta(selectedDetail.pencatat.peran).label})`
                              : ''}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs font-medium text-slate-500">Jenis Transaksi</dt>
                          <dd className="mt-1 break-words text-sm font-semibold text-slate-900">
                            {selectedDetail.jenis_transaksi}
                          </dd>
                        </div>
                      </dl>

                      {/* Lokasi Fisik terintegrasi rapi dalam card putih yang sama */}
                      {selectedDetail.tipe_penyimpanan !== 'Digital' && (
                        <div className="space-y-3 border-t border-slate-100 pt-5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                              <MapPin className="h-4 w-4 text-[#245EDF]" />
                              <span>Lokasi Fisik</span>
                            </span>
                            {allowEditLocation && !editLocationMode && (
                              <button
                                type="button"
                                onClick={() => setEditLocationMode(true)}
                                className="flex items-center gap-1 text-sm font-semibold text-[#245EDF] hover:underline"
                              >
                                <Edit3 className="h-4 w-4" />
                                <span>Ubah Lokasi</span>
                              </button>
                            )}
                          </div>

                          {editLocError && <FieldError message={editLocError} />}

                          {editLocationMode ? (
                            <form onSubmit={handleSaveLocation} className="space-y-3">
                              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                                <label className="space-y-1">
                                  <span className="text-xs font-medium text-slate-600">Ruang</span>
                                  <input
                                    type="text"
                                    value={editRuang}
                                    onChange={(e) => setEditRuang(e.target.value)}
                                    placeholder="Ruang simpan"
                                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#245EDF] focus:outline-none"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-xs font-medium text-slate-600">No. Rak</span>
                                  <input
                                    type="text"
                                    value={editRak}
                                    onChange={(e) => setEditRak(e.target.value)}
                                    placeholder="No. Rak"
                                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#245EDF] focus:outline-none"
                                  />
                                </label>
                                <label className="space-y-1">
                                  <span className="text-xs font-medium text-slate-600">
                                    No. Binder
                                  </span>
                                  <input
                                    type="text"
                                    value={editBinder}
                                    onChange={(e) => setEditBinder(e.target.value)}
                                    placeholder="No. Binder"
                                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#245EDF] focus:outline-none"
                                  />
                                </label>
                              </div>
                              <label className="block space-y-1">
                                <span className="text-xs font-medium text-slate-600">
                                  Catatan Posisi
                                </span>
                                <input
                                  type="text"
                                  value={editKeterangan}
                                  onChange={(e) => setEditKeterangan(e.target.value)}
                                  placeholder="Keterangan posisi tambahan (opsional)"
                                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#245EDF] focus:outline-none"
                                />
                              </label>
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditLocationMode(false)}
                                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                  Batal
                                </button>
                                <button
                                  type="submit"
                                  disabled={savingEdit}
                                  className="rounded-xl bg-[#245EDF] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-600 disabled:opacity-60"
                                >
                                  {savingEdit ? 'Menyimpan…' : 'Simpan Lokasi'}
                                </button>
                              </div>
                            </form>
                          ) : selectedDetail.lokasi_arsip_fisik ? (
                            <div className="space-y-2.5">
                              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                                <div className="rounded-xl border border-slate-200 bg-white p-3">
                                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                                    <Building2 className="h-3.5 w-3.5 shrink-0 text-[#245EDF]" />
                                    <span>Ruang</span>
                                  </div>
                                  <div className="mt-1 break-words text-sm font-semibold text-slate-900">
                                    {selectedDetail.lokasi_arsip_fisik.ruang_simpan}
                                  </div>
                                </div>
                                <div className="rounded-xl border border-slate-200 bg-white p-3">
                                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                                    <Layers className="h-3.5 w-3.5 shrink-0 text-[#245EDF]" />
                                    <span>Rak</span>
                                  </div>
                                  <div className="mt-1 break-words text-sm font-semibold text-slate-900">
                                    {stripPrefix(selectedDetail.lokasi_arsip_fisik.nomor_rak, 'rak')}
                                  </div>
                                </div>
                                <div className="rounded-xl border border-slate-200 bg-white p-3">
                                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                                    <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#245EDF]" />
                                    <span>Binder</span>
                                  </div>
                                  <div className="mt-1 break-words text-sm font-semibold text-slate-900">
                                    {stripPrefix(
                                      selectedDetail.lokasi_arsip_fisik.nomor_binder,
                                      'binder'
                                    )}
                                  </div>
                                </div>
                              </div>
                              {selectedDetail.lokasi_arsip_fisik.keterangan_posisi && (
                                <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-600">
                                  <StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                                  <span>{selectedDetail.lokasi_arsip_fisik.keterangan_posisi}</span>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="text-sm text-slate-400">
                              Lokasi fisik belum dicatat.
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Aksi Rincian menempel rapi di bagian bawah card penuh */}
                    <div className="mt-5 flex shrink-0 flex-wrap gap-2 sm:gap-3 border-t border-slate-100 pt-5">
                      <button
                        type="button"
                        onClick={() => {
                          const loc = selectedDetail.lokasi_arsip_fisik;
                          setStickerModalData({
                            label_stiker: `LABEL-${selectedDetail.kode_arsip}`,
                            koordinat_label: loc
                              ? `${loc.ruang_simpan}/${loc.nomor_rak}/${loc.nomor_binder}`
                              : 'DIGITAL-ONLY',
                            judul_dokumen: selectedDetail.judul_dokumen,
                            nomor_surat: selectedDetail.nomor_surat ?? '',
                          });
                        }}
                        className="inline-flex min-h-[42px] sm:min-h-[46px] flex-1 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-full border border-blue-200 bg-blue-50 px-2.5 sm:px-5 py-2 sm:py-2.5 text-[11px] sm:text-sm font-semibold text-[#245EDF] hover:bg-blue-100"
                      >
                        <Printer className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                        <span>Cetak Label</span>
                      </button>

                      {selectedDetail.path_digital && (
                        <button
                          type="button"
                          onClick={() => void handleDownloadArchive(selectedDetail)}
                          className="inline-flex min-h-[42px] sm:min-h-[46px] flex-1 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-full bg-[#245EDF] px-2.5 sm:px-5 py-2 sm:py-2.5 text-[11px] sm:text-sm font-semibold text-white hover:bg-blue-600"
                        >
                          <Download className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                          <span>Unduh Berkas</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </MotionModal>,
          document.body
        )}

      {allowCreate && (
        <FloatingAddButton
          label="Catat Arsip"
          onClick={() => {
            setCreateError(null);
            setFieldErrors({});
            const targetProjId = mobileFolderViewId || filterProjectId;
            if (targetProjId) {
              setFormProjectId(targetProjId);
            }
            setIsCreateOpen(true);
          }}
        />
      )}

      {/* Modal Catat Arsip Baru (ARS-07..ARS-11, GLB-01, GLB-06, GLB-07, GLB-12) */}
      <MotionModal
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        backdropClassName="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-6 text-sm shadow-2xl sm:rounded-3xl sm:p-8"
        ariaLabel="Catat Arsip Baru"
      >
        <form
          data-tour="arsip-form-baru"
          onSubmit={handleCreateArchive}
          noValidate
          className="space-y-5"
        >
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <h3 className="text-lg font-bold text-gray-900 sm:text-xl">Catat Arsip Baru</h3> 
              <button
                data-tour="arsip-tutup-form"
                type="button"
                aria-label="Tutup form arsip"
                onClick={() => setIsCreateOpen(false)}
                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {createError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {createError}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-gray-700">Proyek</label>
                <CustomSelect
                  ariaLabel="Pilih Proyek"
                  searchable
                  hasError={Boolean(fieldErrors.project)}
                  value={effectiveProjectId}
                  onChange={(val) => {
                    setFormProjectId(val);
                    setFieldErrors((prev) => ({ ...prev, project: undefined }));
                  }}
                  options={projects.map((p) => ({
                    value: String(p.id_proyek),
                    label: `${p.kode_proyek} — ${p.nama_proyek}`,
                  }))}
                  placeholder="Pilih proyek..."
                />
                <FieldError message={fieldErrors.project} />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-gray-700">Judul Dokumen</label>
                <input
                  type="text"
                  value={formJudul}
                  onChange={(e) => {
                    setFormJudul(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, judul: undefined }));
                  }}
                  placeholder="Misal: Nota Pembelian Semen 50 Sak"
                  className="w-full rounded-xl border border-gray-200 bg-slate-50 px-3 py-2 focus:border-[#245EDF] focus:bg-white focus:outline-none"
                />
                <FieldError message={fieldErrors.judul} />
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-gray-700">Nomor Surat (opsional)</label>
                  <input
                    type="text"
                    value={formNomorSurat}
                    onChange={(e) => {
                      setFormNomorSurat(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, nomorSurat: undefined }));
                    }}
                    placeholder="INV/2026/001"
                    className="w-full rounded-xl border border-gray-200 bg-slate-50 px-3 py-2 focus:border-[#245EDF] focus:bg-white focus:outline-none"
                  />
                  <FieldError message={fieldErrors.nomorSurat} />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-gray-700">Tanggal Arsip</label>
                  <WheelDatePicker
                    ariaLabel="Tanggal Arsip"
                    hasError={Boolean(fieldErrors.tanggal)}
                    value={formTanggal}
                    onChange={(val) => {
                      setFormTanggal(val);
                      setFieldErrors((prev) => ({ ...prev, tanggal: undefined }));
                    }}
                  />
                  <FieldError message={fieldErrors.tanggal} />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-gray-700">Jenis Arsip</label>
                  <CustomSelect
                    ariaLabel="Jenis Arsip"
                    value={formJenisArsip}
                    onChange={(val) => setFormJenisArsip(val)}
                    options={JENIS_ARSIP_OPTIONS.map((opt) => ({ value: opt, label: opt }))}
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-gray-700">Tipe Penyimpanan</label>
                  <CustomSelect
                    ariaLabel="Tipe Penyimpanan"
                    value={formTipe}
                    onChange={(val) => {
                      setFormTipe(val as StorageType);
                      setFieldErrors((prev) => ({
                        ...prev,
                        file: undefined,
                        ruang: undefined,
                        rak: undefined,
                        binder: undefined,
                      }));
                    }}
                    options={[
                      { value: 'Hibrida', label: 'Hibrida (Fisik + Digital)' },
                      { value: 'Fisik', label: 'Fisik Murni' },
                      { value: 'Digital', label: 'Digital Murni' },
                    ]}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-gray-700">Jenis Transaksi</label>
                  <input
                    type="text"
                    value={formJenisTransaksi}
                    onChange={(e) => {
                      setFormJenisTransaksi(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, jenisTransaksi: undefined }));
                    }}
                    className="w-full rounded-xl border border-gray-200 bg-slate-50 px-3 py-2 focus:border-[#245EDF] focus:bg-white focus:outline-none"
                  />
                  <FieldError message={fieldErrors.jenisTransaksi} />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-gray-700">Pihak / Penyedia</label>
                  <input
                    type="text"
                    value={formPihakPenyedia}
                    onChange={(e) => {
                      setFormPihakPenyedia(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, pihakPenyedia: undefined }));
                    }}
                    placeholder="PT / Dinas terkait"
                    className="w-full rounded-xl border border-gray-200 bg-slate-50 px-3 py-2 focus:border-[#245EDF] focus:bg-white focus:outline-none"
                  />
                  <FieldError message={fieldErrors.pihakPenyedia} />
                </div>
              </div>

              {/* ARS-07: Biru tema + teks label putih + input putih */}
              {formTipe !== 'Digital' && (
                <div className="rounded-2xl bg-[#245EDF] p-4 shadow-sm space-y-2.5">
                  <div className="font-bold text-white">Koordinat Penyimpanan Fisik</div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <input
                        type="text"
                        value={formRuang}
                        onChange={(e) => {
                          setFormRuang(e.target.value);
                          setFieldErrors((prev) => ({ ...prev, ruang: undefined }));
                        }}
                        placeholder="Ruang simpan"
                        className="w-full rounded-xl border border-white/80 bg-white px-2.5 py-2 text-xs text-gray-900 placeholder-gray-400 focus:outline-none"
                      />
                      {fieldErrors.ruang && (
                        <p className="mt-1 text-[10px] font-semibold text-rose-100">
                          {fieldErrors.ruang}
                        </p>
                      )}
                    </div>
                    <div>
                      <input
                        type="text"
                        value={formRak}
                        onChange={(e) => {
                          setFormRak(e.target.value);
                          setFieldErrors((prev) => ({ ...prev, rak: undefined }));
                        }}
                        placeholder="Rak (B-02)"
                        className="w-full rounded-xl border border-white/80 bg-white px-2.5 py-2 text-xs text-gray-900 placeholder-gray-400 focus:outline-none"
                      />
                      {fieldErrors.rak && (
                        <p className="mt-1 text-[10px] font-semibold text-rose-100">
                          {fieldErrors.rak}
                        </p>
                      )}
                    </div>
                    <div>
                      <input
                        type="text"
                        value={formBinder}
                        onChange={(e) => {
                          setFormBinder(e.target.value);
                          setFieldErrors((prev) => ({ ...prev, binder: undefined }));
                        }}
                        placeholder="Binder (01)"
                        className="w-full rounded-xl border border-white/80 bg-white px-2.5 py-2 text-xs text-gray-900 placeholder-gray-400 focus:outline-none"
                      />
                      {fieldErrors.binder && (
                        <p className="mt-1 text-[10px] font-semibold text-rose-100">
                          {fieldErrors.binder}
                        </p>
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={formKeterangan}
                    onChange={(e) => setFormKeterangan(e.target.value)}
                    placeholder="Keterangan posisi (opsional)"
                    className="w-full rounded-xl border border-white/80 bg-white px-3 py-2 text-xs text-gray-900 placeholder-gray-400 focus:outline-none"
                  />
                </div>
              )}

              {/* ARS-08, ARS-09, ARS-10, A2: Kartu pratinjau file ringkas menggantikan kotak dropzone setelah file diunggah */}
              {formTipe !== 'Fisik' ? (
                <div>
                  <label className="mb-1 block font-semibold text-gray-700">
                    Unggah Salinan Digital (Wajib — PDF / JPG / PNG, maks. 10 MB)
                  </label>
                  {formFile ? (
                    <UploadedArchiveFileCard
                      file={formFile}
                      onPreview={() => setLocalPreviewOpen(true)}
                      onPickFile={handlePickedFile}
                      onRemove={() => setFormFile(null)}
                    />
                  ) : (
                    <label
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDraggingFile(true);
                      }}
                      onDragLeave={() => setIsDraggingFile(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDraggingFile(false);
                        handlePickedFile(e.dataTransfer.files?.[0] ?? null);
                      }}
                      className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed p-5 text-center transition ${isDraggingFile
                        ? 'border-[#245EDF] bg-blue-50'
                        : fieldErrors.file
                          ? 'border-rose-400 bg-rose-50/40'
                          : 'border-gray-300 bg-slate-50 hover:border-[#245EDF] hover:bg-blue-50/30'
                        }`}
                    >
                      <Upload className="h-5 w-5 text-[#245EDF]" />
                      <span className="font-semibold text-gray-700">
                        Tarik &amp; lepas file ke sini, atau klik untuk memilih berkas
                      </span>
                      <span className="text-[10px] text-gray-400">
                        PDF, JPG, JPEG, atau PNG (maks. 10 MB)
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        onChange={(e) => {
                          handlePickedFile(e.target.files?.[0] ?? null);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                  )}
                  <FieldError message={fieldErrors.file} />
                  {creating && uploadProgress && (
                    <UploadProgressBar progress={uploadProgress} fileName={formFile?.name} />
                  )}
                </div>
              ) : (
                formFile && (
                  <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-[11px] text-[#245EDF]">
                    <span className="truncate">
                      File tersimpan sementara ({formFile.name}, {formatFileSize(formFile.size)})
                    </span>
                    <button
                      type="button"
                      onClick={() => setFormFile(null)}
                      className="ml-2 font-semibold text-rose-600 hover:underline"
                    >
                      Hapus
                    </button>
                  </div>
                )
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-gray-100 pt-3">
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="rounded-full border border-gray-200 px-4 py-2 text-xs font-medium text-gray-600 hover:bg-gray-100"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={creating}
                className="rounded-full bg-[#245EDF] px-5 py-2 text-xs font-semibold text-white hover:bg-blue-600 disabled:opacity-60"
              >
                {creating ? 'Menyimpan…' : 'Simpan & Buat Label'}
              </button>
            </div>
          </form>
      </MotionModal>

      {/* Modal Label Stiker Arsip (dipicu setelah Catat atau dari Rincian ARS-14) */}
      <MotionModal
        open={Boolean(createdResult || stickerModalData)}
        onClose={() => {
          setCreatedResult(null);
          setStickerModalData(null);
        }}
        backdropClassName="fixed inset-0 z-[65] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl space-y-4"
        ariaLabel={createdResult ? 'Arsip Berhasil Dicatat' : 'Label Stiker Binder Arsip'}
      >
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
            <h3 className="text-base font-bold text-gray-900">
              {createdResult ? 'Arsip Berhasil Dicatat' : 'Label Stiker Binder Arsip'}
            </h3>
            <div className="rounded-2xl border-2 border-dashed border-gray-300 bg-slate-50 p-4 space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                Label Stiker Binder
              </div>
              <div className="font-mono text-base font-black text-gray-900">
                {createdResult?.label_stiker ?? stickerModalData?.label_stiker}
              </div>
              <div className="text-xs font-semibold text-[#245EDF]">
                {createdResult?.koordinat_label ?? stickerModalData?.koordinat_label}
              </div>
              <div className="text-[11px] text-gray-500">
                {createdResult?.arsip.judul_dokumen ?? stickerModalData?.judul_dokumen}
              </div>
              {stickerModalData?.nomor_surat && (
                <div className="text-[10px] font-mono text-gray-400">
                  No. {stickerModalData.nomor_surat}
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-gray-200 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Cetak Label</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreatedResult(null);
                  setStickerModalData(null);
                }}
                className="flex-1 rounded-full bg-[#245EDF] py-2 text-xs font-semibold text-white hover:bg-blue-600"
              >
                Tutup
              </button>
            </div>
      </MotionModal>

      {localPreviewOpen && formFile && (
        <DocumentPreviewModal
          title={formFile.name}
          subtitle={`Pratinjau berkas sebelum disimpan (${formatFileSize(formFile.size)})`}
          localFile={formFile}
          fileNameHint={formFile.name}
          onClose={() => setLocalPreviewOpen(false)}
        />
      )}
    </div>
  );
};

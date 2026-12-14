import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { DESKTOP_SPRING, useIsDesktop } from '../../lib/motionPresets';
import {
  archiveService,
  earlyWarningService,
  materialService,
  progressService,
  projectService,
  terminService,
  type EarlyWarningAnalysis,
  type MilestoneTercapai,
  type ProgresFisik,
  type ProjectDetailResponse,
  type RequestMaterial,
  type TerminChecklistResponse,
  type TerminListItem,
} from '../../services';
import { extractApiError } from '../../lib/api';
import { formatSatuan, formatTanggal } from '../../lib/formatters';
import {
  prepareUploadFile,
  prepareUploadImages,
  validateDocumentFile,
  validateImageFiles,
} from '../../lib/fileValidation';
import { EarlyWarningStatusBanner } from '../../components/common/EarlyWarningVisuals';
import {
  CancelProjectModal,
  ClosedProjectBanner,
  type CancelProjectTarget,
} from '../../components/common/CancelProjectModal';
import { MaterialRequestModal } from '../../components/admin/MaterialRequestModal';
import { WeatherForecastWidget } from '../../components/admin/WeatherForecastWidget';
import { DocumentPreviewModal } from '../../components/common/DocumentPreviewModal';
import {
  FeedPhotoCollage,
  MultiPhotoPicker,
} from '../../components/common/MultiPhotoPicker';
import { normalizeFotoPaths } from '../../lib/mediaHelpers';
import { useUrlParam } from '../../lib/urlState';
import { useProyekStatusSync } from '../../lib/useProyekStatusSync';
import { useUiFeedback } from '../../context/uiFeedbackStore';
import { useRealtimeSync } from '../../context/realtimeSyncStore';
import {
  BackButton,
  CustomSelect,
  ErrorAlert,
  FieldError,
  FloatingAddButton,
  MotionModal,
  NumberInput,
  PaginationBar,
  SkeletonDashboard,
  StatusIndicator,
  UploadPhotoProgressOverlay,
  UploadProgressBar,
  WheelDatePicker,
  type UploadProgressState,
} from '../../components/ui';
import {
  getMaterialApprovalProps,
  getProjectStatusProps,
  getTerminStatusProps,
} from '../../lib/statusMaps';
import {
  Activity,
  AlertTriangle,
  Ban,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Edit3,
  Eye,
  FileCheck2,
  FileText,
  Flag,
  Images,
  Lock,
  Package,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';

interface AdminProyekDetailPageProps {
  proyekId: number;
  onBack: () => void;
  onGoToKendala: () => void;
}

type FeatureView = 'overview' | 'progres' | 'material' | 'termin';

export const AdminProyekDetailPage: React.FC<AdminProyekDetailPageProps> = ({
  proyekId,
  onBack,
  onGoToKendala,
}) => {
  const queryClient = useQueryClient();
  const { confirm, showToast } = useUiFeedback();
  const { triggerSyncNow } = useRealtimeSync();
  const isDesktop = useIsDesktop();

  const [rawView, setRawView] = useUrlParam('view');
  const featureView: FeatureView =
    rawView === 'progres' || rawView === 'material' || rawView === 'termin'
      ? rawView
      : 'overview';
  const setFeatureView = (next: FeatureView) => {
    setRawView(next === 'overview' ? null : next);
  };
  const [userSelectedTerminId, setUserSelectedTerminId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [milestones, setMilestones] = useState<MilestoneTercapai[]>([]);

  // Modal edit info non-finansial proyek PM
  const [isEditProyekOpen, setIsEditProyekOpen] = useState(false);
  const [editNamaProyek, setEditNamaProyek] = useState('');
  const [editDinas, setEditDinas] = useState('');
  const [editLokasi, setEditLokasi] = useState('');
  const [editDeskripsi, setEditDeskripsi] = useState('');
  const [editMulai, setEditMulai] = useState('');
  const [editSelesai, setEditSelesai] = useState('');
  const [editStatusProyek, setEditStatusProyek] = useState<'Aktif' | 'Ditunda' | 'Selesai'>('Aktif');
  const [savingProyek, setSavingProyek] = useState(false);
  const [editProyekError, setEditProyekError] = useState<string | null>(null);

  // Form progres fisik (mendukung multi-foto - 2.1)
  const [progresTab, setProgresTab] = useState<'riwayat' | 'form'>('riwayat');
  const [progresPage, setProgresPage] = useState(1);
  const [tanggalLapor, setTanggalLapor] = useState(() => new Date().toISOString().slice(0, 10));
  const [capaian, setCapaian] = useState<number>(0);
  const [capaianInitialized, setCapaianInitialized] = useState(false);
  const [deskripsi, setDeskripsi] = useState('');
  const [fotosProgres, setFotosProgres] = useState<File[]>([]);
  const [submittingProgres, setSubmittingProgres] = useState(false);
  const [progresErrs, setProgresErrs] = useState<{ deskripsi?: string }>({});
  const [uploadingProgres, setUploadingProgres] = useState<{
    tanggal: string;
    capaian: number;
    deskripsi: string;
    previewUrls: string[];
    progress: UploadProgressState;
  } | null>(null);

  // Modal request material
  const [isMaterialModalOpen, setIsMaterialModalOpen] = useState(false);
  const [editingRevisionReq, setEditingRevisionReq] = useState<RequestMaterial | null>(null);
  const [cancelTarget, setCancelTarget] = useState<CancelProjectTarget | null>(null);

  // Termin upload & inline preview state
  const [busyDocType, setBusyDocType] = useState<string | null>(null);
  const [terminUploadProgress, setTerminUploadProgress] = useState<{
    jenisDokumen: string;
    fileName: string;
    progress: UploadProgressState;
  } | null>(null);
  const [isProgressPhotoPickerOpen, setIsProgressPhotoPickerOpen] = useState(false);
  const [previewTerminDoc, setPreviewTerminDoc] = useState<{
    idTermin: number;
    idDokumen: number;
    title: string;
    subtitle: string;
    fileNameHint: string;
  } | null>(null);

  const { data: detail, isLoading: loadingDetail } = useQuery<ProjectDetailResponse>({
    queryKey: ['projects', 'detail', proyekId],
    queryFn: () => projectService.getProjectDetail(proyekId),
  });

  const { data: terminList = [], isLoading: loadingTermin } = useQuery<TerminListItem[]>({
    queryKey: ['termin', 'list', proyekId],
    queryFn: () => terminService.listByProject(proyekId),
  });

  const { data: progressList = [], isLoading: loadingProg } = useQuery<ProgresFisik[]>({
    queryKey: ['progress', 'list', proyekId],
    queryFn: () => progressService.list(proyekId),
  });

  const { data: materialList = [], isLoading: loadingMat } = useQuery<RequestMaterial[]>({
    queryKey: ['material-requests', 'project', proyekId],
    queryFn: () => materialService.list({ id_proyek: proyekId }),
  });

  const { data: ew } = useQuery<EarlyWarningAnalysis>({
    queryKey: ['early-warning', 'project', proyekId],
    queryFn: () => earlyWarningService.getProjectAnalysis(proyekId),
  });

  useProyekStatusSync(
    proyekId,
    detail?.proyek.status_proyek,
    detail?.proyek.siap_keuangan
  );

  const siapKeuangan = detail?.proyek
    ? Boolean(
        detail.proyek.siap_keuangan ??
          detail.proyek.status_proyek !== 'Menunggu Data Keuangan'
      )
    : true;

  const openEditProyek = () => {
    if (!detail?.proyek) return;
    const p = detail.proyek;
    setEditNamaProyek(p.nama_proyek);
    setEditDinas(p.dinas_pemberi_kerja);
    setEditLokasi(p.lokasi ?? '');
    setEditDeskripsi(p.deskripsi ?? '');
    setEditMulai(p.tanggal_mulai);
    setEditSelesai(p.tanggal_selesai);
    setEditStatusProyek(
      p.status_proyek === 'Ditunda' || p.status_proyek === 'Selesai'
        ? p.status_proyek
        : 'Aktif'
    );
    setEditProyekError(null);
    setIsEditProyekOpen(true);
  };

  const handleSaveProyekInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editNamaProyek.trim() || !editDinas.trim() || !editLokasi.trim()) {
      setEditProyekError('Nama proyek, dinas pemberi kerja, dan lokasi wajib diisi.');
      return;
    }
    if (editSelesai < editMulai) {
      setEditProyekError('Tanggal selesai harus sama atau setelah tanggal mulai.');
      return;
    }
    setSavingProyek(true);
    setEditProyekError(null);
    try {
      await projectService.updateProject(proyekId, {
        nama_proyek: editNamaProyek.trim(),
        dinas_pemberi_kerja: editDinas.trim(),
        lokasi: editLokasi.trim(),
        deskripsi: editDeskripsi.trim() || null,
        tanggal_mulai: editMulai,
        tanggal_selesai: editSelesai,
        ...(siapKeuangan ? { status_proyek: editStatusProyek } : {}),
      });
      setIsEditProyekOpen(false);
      showToast({ type: 'success', message: 'Informasi proyek berhasil diperbarui.' });
      await invalidateProjectData();
    } catch (err: unknown) {
      setEditProyekError(extractApiError(err, 'Gagal memperbarui informasi proyek.'));
    } finally {
      setSavingProyek(false);
    }
  };

  const handleMarkSelesai = async () => {
    const realisasi = detail?.rekap_progres.persentase_realisasi_terakhir ?? 0;
    const terminBelumCair = detail?.rekap_termin.termin_belum_cair ?? 0;
    if (realisasi < 100 || terminBelumCair > 0) {
      const reasons: string[] = [];
      if (realisasi < 100) reasons.push(`progres fisik baru ${realisasi}% (wajib 100%)`);
      if (terminBelumCair > 0) reasons.push(`masih ada ${terminBelumCair} termin belum SP2D cair`);
      showToast({
        type: 'error',
        message: `Belum dapat ditandai Selesai: ${reasons.join(' dan ')}. Gunakan tombol Batalkan Proyek jika proyek dihentikan sepihak oleh pemberi kerja.`,
      });
      return;
    }

    const ok = await confirm({
      title: 'Selesaikan Proyek',
      message: `Tandai proyek ${detail?.proyek.kode_proyek} sebagai Selesai? Proyek yang sudah selesai akan dikunci menjadi baca-saja.`,
      confirmLabel: 'Ya, Tandai Selesai',
      cancelLabel: 'Batal',
      variant: 'primary',
    });
    if (!ok) return;
    try {
      await projectService.markSelesai(proyekId);
      showToast({ type: 'success', message: 'Status proyek berhasil diubah menjadi Selesai.' });
      await invalidateProjectData();
    } catch (err: unknown) {
      showToast({
        type: 'error',
        message: extractApiError(err, 'Gagal menandai proyek selesai.'),
      });
    }
  };

  const handleDeleteDraft = async () => {
    const ok = await confirm({
      title: 'Hapus Draft Proyek',
      message: `Hapus draft proyek ${detail?.proyek.kode_proyek}? Hanya proyek baru tanpa data keuangan atau riwayat yang dapat dihapus.`,
      confirmLabel: 'Ya, Hapus',
      cancelLabel: 'Batal',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await projectService.deleteProject(proyekId);
      showToast({ type: 'success', message: 'Draft proyek berhasil dihapus.' });
      await queryClient.invalidateQueries({ queryKey: ['projects'] });
      await triggerSyncNow();
      onBack();
    } catch (err: unknown) {
      showToast({
        type: 'error',
        message: extractApiError(err, 'Gagal menghapus draft proyek.'),
      });
    }
  };

  useEffect(() => {
    if (capaianInitialized || loadingProg) return;
    const nextVal = progressList.length > 0 ? Number(progressList[0].persentase_realisasi) : 0;
    const t = window.setTimeout(() => {
      setCapaian(nextVal);
      setCapaianInitialized(true);
    }, 0);
    return () => window.clearTimeout(t);
  }, [capaianInitialized, loadingProg, progressList]);

  const defaultTerminId =
    ew?.termin_berjalan?.id_termin ??
    terminList.find((t) => t.status_penagihan !== 'SP2D cair')?.id_termin ??
    terminList[0]?.id_termin ??
    null;

  const selectedTerminId = userSelectedTerminId ?? defaultTerminId;

  const { data: checklist = null } = useQuery<TerminChecklistResponse>({
    queryKey: ['termin', 'checklist', selectedTerminId],
    queryFn: () => terminService.getChecklist(selectedTerminId!),
    enabled: Boolean(selectedTerminId),
  });

  const invalidateProjectData = async () => {
    await queryClient.invalidateQueries({ queryKey: ['projects'] });
    await queryClient.invalidateQueries({ queryKey: ['termin'] });
    await queryClient.invalidateQueries({ queryKey: ['progress'] });
    await queryClient.invalidateQueries({ queryKey: ['material-requests'] });
    await queryClient.invalidateQueries({ queryKey: ['early-warning'] });
    await triggerSyncNow();
  };

  const handleSimpanProgres = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deskripsi.trim()) {
      setProgresErrs({ deskripsi: 'Deskripsi realisasi pekerjaan wajib diisi.' });
      return;
    }

    const fileErr = validateImageFiles(fotosProgres);
    if (fileErr) {
      setError(fileErr);
      return;
    }

    setProgresErrs({});
    setSubmittingProgres(true);
    setError(null);

    const preparedFotos = await prepareUploadImages(fotosProgres);
    const totalBytes = preparedFotos.reduce((acc, f) => acc + f.size, 0);
    const previewUrls = preparedFotos.map((f) => URL.createObjectURL(f));
    if (preparedFotos.length > 0) {
      setUploadingProgres({
        tanggal: tanggalLapor,
        capaian,
        deskripsi: deskripsi.trim(),
        previewUrls,
        progress: { loaded: 0, total: totalBytes, remainingBytes: totalBytes, percent: 0 },
      });
      setProgresPage(1);
      setProgresTab('riwayat');
    }

    try {
      const res = await progressService.create(
        proyekId,
        {
          tanggal_lapor: tanggalLapor,
          persentase_realisasi: capaian,
          deskripsi_pekerjaan: deskripsi.trim(),
          fotos: preparedFotos,
        },
        (progress) => {
          setUploadingProgres((prev) => (prev ? { ...prev, progress } : prev));
        }
      );
      setMilestones(res.milestone_tercapai);
      setDeskripsi('');
      setFotosProgres([]);
      setProgresPage(1);
      setProgresTab('riwayat');
      showToast({
        type: 'success',
        message: `Laporan progres (${res.progres.persentase_realisasi}%) tersimpan.`,
      });
      await invalidateProjectData();
    } catch (err: unknown) {
      setError(extractApiError(err, 'Gagal menyimpan laporan progres fisik.'));
    } finally {
      previewUrls.forEach((u) => URL.revokeObjectURL(u));
      setUploadingProgres(null);
      setSubmittingProgres(false);
    }
  };

  const handleUploadDokumenTermin = async (jenisDokumen: string, file: File | null) => {
    if (!file || !selectedTerminId) return;
    const fileErr = validateDocumentFile(file);
    if (fileErr) {
      setError(fileErr);
      return;
    }
    const preparedFile = await prepareUploadFile(file);
    setBusyDocType(jenisDokumen);
    setTerminUploadProgress({
      jenisDokumen,
      fileName: preparedFile.name,
      progress: { loaded: 0, total: preparedFile.size, remainingBytes: preparedFile.size, percent: 0 },
    });
    setError(null);
    try {
      await terminService.uploadDokumen(
        selectedTerminId,
        {
          jenis_dokumen: jenisDokumen,
          file_dokumen: preparedFile,
        },
        (progress) => {
          setTerminUploadProgress((prev) => (prev ? { ...prev, progress } : prev));
        }
      );
      showToast({ type: 'success', message: 'Dokumen termin berhasil diunggah.' });
      await invalidateProjectData();
    } catch (err: unknown) {
      setError(extractApiError(err, 'Gagal mengunggah dokumen termin.'));
    } finally {
      setTerminUploadProgress(null);
      setBusyDocType(null);
    }
  };

  const availableProgressPhotos = progressList.flatMap((prog) =>
    normalizeFotoPaths(prog).map((fotoPath, idx) => ({
      key: `${prog.id_progres}-${idx}-${fotoPath}`,
      idProgres: prog.id_progres,
      fotoPath,
      tanggalLapor: prog.tanggal_lapor,
      persentase: prog.persentase_realisasi,
      deskripsi: prog.deskripsi_pekerjaan,
    }))
  );

  const handleAttachProgressPhoto = async (idProgres: number, fotoPath: string) => {
    if (!selectedTerminId) return;
    setBusyDocType('foto_progres');
    setError(null);
    try {
      await terminService.uploadDokumen(selectedTerminId, {
        jenis_dokumen: 'foto_progres',
        id_progres: idProgres,
        foto_path: fotoPath,
      });
      setIsProgressPhotoPickerOpen(false);
      showToast({ type: 'success', message: 'Foto progres fisik berhasil dilampirkan ke termin.' });
      await invalidateProjectData();
    } catch (err: unknown) {
      setError(extractApiError(err, 'Gagal melampirkan foto progres fisik.'));
    } finally {
      setBusyDocType(null);
    }
  };

  const handleDownloadDokumenTermin = async (
    idTermin: number,
    idDokumen: number,
    fileNameHint: string
  ) => {
    try {
      const { blob } = await terminService.fetchDokumenBlob(idTermin, idDokumen, true);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileNameHint || `dokumen-termin-${idDokumen}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setError(extractApiError(err, 'Gagal mengunduh dokumen termin.'));
    }
  };

  if ((loadingDetail || loadingTermin || loadingMat) && !detail) {
    return <SkeletonDashboard />;
  }

  const selectedTermin = terminList.find((t) => t.id_termin === selectedTerminId) ?? terminList[0];
  const isTerminLocked =
    selectedTermin?.status_penagihan === 'Diajukan ke Dinas' ||
    selectedTermin?.status_penagihan === 'SP2D cair';

  const revisiCount = materialList.filter((m) => m.status_approval === 'Perlu Revisi').length;

  return (
    <div className="space-y-5">
      {/* Header dengan BackButton (GLB-09) — kembali ke ringkasan proyek atau daftar proyek */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BackButton
            onClick={() => {
              if (featureView !== 'overview') {
                setFeatureView('overview');
              } else {
                onBack();
              }
            }}
            title={
              featureView !== 'overview'
                ? 'Kembali ke Ringkasan Proyek'
                : 'Kembali ke Daftar Proyek'
            }
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-gray-900">
                <span className="text-[#245EDF]">{detail?.proyek.kode_proyek}</span> —{' '}
                {detail?.proyek.nama_proyek}
              </h1>
              {detail?.proyek.status_proyek && (
                <StatusIndicator {...getProjectStatusProps(detail.proyek.status_proyek)} size="xs" />
              )}
            </div>
            <p className="text-xs text-gray-500">
              {detail?.proyek.dinas_pemberi_kerja}
              {detail?.proyek.lokasi ? ` • ${detail.proyek.lokasi}` : ''} • Realisasi Fisik:{' '}
              <strong>{detail?.rekap_progres.persentase_realisasi_terakhir ?? 0}%</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {detail?.proyek.status_proyek !== 'Selesai' &&
            detail?.proyek.status_proyek !== 'Dibatalkan' && (
              <>
                <button
                  type="button"
                  onClick={openEditProyek}
                  className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 shadow-sm hover:bg-gray-50"
                >
                  <Edit3 className="h-3.5 w-3.5 text-[#245EDF]" />
                  <span>Edit Info Proyek</span>
                </button>

                {detail?.proyek.status_proyek === 'Aktif' && (
                  <button
                    type="button"
                    onClick={() => void handleMarkSelesai()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Tandai Selesai</span>
                  </button>
                )}

                {detail?.proyek && (
                  <button
                    type="button"
                    onClick={() =>
                      setCancelTarget({
                        idProyek: detail.proyek.id_proyek,
                        kodeProyek: detail.proyek.kode_proyek,
                        namaProyek: detail.proyek.nama_proyek,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    <span>Batalkan Proyek</span>
                  </button>
                )}

                {detail?.proyek.status_proyek === 'Menunggu Data Keuangan' &&
                  progressList.length === 0 &&
                  materialList.length === 0 && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteDraft()}
                      className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Hapus Draft</span>
                    </button>
                  )}
              </>
            )}
        </div>
      </div>

      <ClosedProjectBanner
        statusProyek={detail?.proyek.status_proyek}
        alasanPembatalan={detail?.proyek.alasan_pembatalan}
        dibatalkanOlehNama={detail?.proyek.dibatalkan_oleh_nama}
        dibatalkanPada={detail?.proyek.dibatalkan_pada}
      />

      {!siapKeuangan &&
        detail?.proyek &&
        detail.proyek.status_proyek !== 'Selesai' &&
        detail.proyek.status_proyek !== 'Dibatalkan' && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <strong>Menunggu Kelengkapan Data Keuangan.</strong> Anda sudah dapat melaporkan
            progres fisik dan kendala lapangan. Fitur Request Material dan Pengajuan Termin akan
            aktif otomatis setelah tim Keuangan melengkapi Nilai Kontrak, Pagu RAB, dan Termin.
          </div>
        </div>
      )}

      <ErrorAlert message={error} />

      {milestones.length > 0 && (
        <div className="space-y-1 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-xs text-blue-900">
          <div className="font-bold">Milestone Termin Tercapai!</div>
          {milestones.map((m) => (
            <div key={m.id_termin}>{m.pesan}</div>
          ))}
        </div>
      )}

      {/* VIEW: RINGKASAN PROYEK + 3 FEATURE CARDS (LAP-03) */}
      {featureView === 'overview' && (
        <div className="space-y-5">
          {/* Termin Cards (Tanpa menampilkan nilai rupiah/anggaran) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
            {terminList.map((t) => {
              const isSelected = selectedTermin?.id_termin === t.id_termin;
              return (
                <button
                  key={t.id_termin}
                  type="button"
                  onClick={() => setUserSelectedTerminId(t.id_termin)}
                  className={`flex flex-col gap-1.5 rounded-2xl p-4 text-left shadow-sm transition sm:p-5 ${
                    isSelected
                      ? 'bg-[#245EDF] text-white shadow-blue-400/30'
                      : 'border border-gray-100 bg-white text-gray-900 hover:border-blue-200'
                  }`}
                >
                  <div className="flex w-full flex-wrap items-center justify-between gap-1">
                    <span
                      className={`text-xs font-semibold ${isSelected ? 'text-white' : 'text-gray-700'}`}
                    >
                      Termin {t.nomor_termin} ({t.target_persentase}%)
                    </span>
                    <StatusIndicator
                      {...getTerminStatusProps(t.status_penagihan)}
                      size="xs"
                      className={isSelected ? '[&_span:last-child]:text-white' : ''}
                    />
                  </div>
                  <div className={`text-xs ${isSelected ? 'text-white/90' : 'text-gray-600'}`}>
                    Berkas Terverifikasi:{' '}
                    <strong>
                      {t.checklist.terverifikasi}/{t.checklist.total}
                    </strong>
                  </div>
                  <div
                    className={`text-[10px] sm:text-xs ${
                      isSelected ? 'text-white/80' : 'text-gray-400'
                    }`}
                  >
                    Tenggat: {formatTanggal(t.tenggat_waktu)}
                  </div>
                </button>
              );
            })}
          </div>

          {ew &&
            detail?.proyek.status_proyek !== 'Selesai' &&
            detail?.proyek.status_proyek !== 'Dibatalkan' && (
              <EarlyWarningStatusBanner analysis={ew} />
            )}

          {/* LAP-03: 3 Card Menu Fitur Operasional Proyek */}
          <div>
            <div className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              Menu Operasional Lapangan
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <button
                type="button"
                data-tour="pm-open-progres"
                onClick={() => setFeatureView('progres')}
                className="group flex flex-col justify-between gap-4 rounded-2xl border border-gray-100 bg-white p-5 text-left shadow-sm transition hover:border-blue-300 hover:bg-blue-50/30 hover:shadow-md"
              >
                <div className="flex w-full items-start justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#245EDF] text-white">
                    <Activity className="h-5 w-5" />
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-gray-700">
                    {progressList.length} Laporan
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900">Input Progres Fisik</h3>
                  <p className="mt-1 text-xs text-gray-500">
                    Laporkan capaian kumulatif, unggah foto dokumentasi, dan tandai pengawas.
                  </p>
                </div>
                <div className="flex items-center justify-between border-t border-gray-100 pt-3 text-xs font-semibold text-[#245EDF]">
                  <span>Buka Fitur</span>
                  <ChevronRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                </div>
              </button>

              <button
                type="button"
                disabled={!siapKeuangan}
                data-tour="pm-open-material"
                onClick={() => siapKeuangan && setFeatureView('material')}
                className={`group flex flex-col justify-between gap-4 rounded-2xl border p-5 text-left shadow-sm transition ${
                  siapKeuangan
                    ? 'border-gray-100 bg-white hover:border-blue-300 hover:bg-blue-50/30 hover:shadow-md'
                    : 'cursor-not-allowed border-gray-100 bg-gray-50/80 opacity-65'
                }`}
              >
                <div className="flex w-full items-start justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#245EDF] text-white">
                    {siapKeuangan ? <Package className="h-5 w-5" /> : <Lock className="h-5 w-5 text-amber-600" />}
                  </div>
                  <div className="flex items-center gap-1">
                    {revisiCount > 0 && (
                      <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        {revisiCount} Revisi
                      </span>
                    )}
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-gray-700">
                      {siapKeuangan ? `${materialList.length} Ajuan` : 'Terkunci'}
                    </span>
                  </div>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900">Request Material</h3>
                  <p className="mt-1 text-xs text-gray-500">
                    {siapKeuangan
                      ? 'Ajukan kebutuhan item dan volume material untuk diproses Keuangan.'
                      : 'Aktif setelah Keuangan melengkapi Nilai Kontrak, RAB, dan jadwal Termin.'}
                  </p>
                </div>
                <div className="flex items-center justify-between border-t border-gray-100 pt-3 text-xs font-semibold text-[#245EDF]">
                  <span>{siapKeuangan ? 'Buka Fitur' : 'Menunggu Data Keuangan'}</span>
                  {siapKeuangan ? (
                    <ChevronRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 text-amber-600" />
                  )}
                </div>
              </button>

              <button
                type="button"
                disabled={!siapKeuangan}
                data-tour="pm-open-checklist"
                onClick={() => siapKeuangan && setFeatureView('termin')}
                className={`group flex flex-col justify-between gap-4 rounded-2xl border p-5 text-left shadow-sm transition ${
                  siapKeuangan
                    ? 'border-gray-100 bg-white hover:border-blue-300 hover:bg-blue-50/30 hover:shadow-md'
                    : 'cursor-not-allowed border-gray-100 bg-gray-50/80 opacity-65'
                }`}
              >
                <div className="flex w-full items-start justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#245EDF] text-white">
                    {siapKeuangan ? (
                      <FileCheck2 className="h-5 w-5" />
                    ) : (
                      <Lock className="h-5 w-5 text-amber-600" />
                    )}
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-gray-700">
                    {!siapKeuangan
                      ? 'Terkunci'
                      : checklist
                        ? `${checklist.ringkasan.terverifikasi}/${checklist.ringkasan.total} Berkas`
                        : 'Checklist'}
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900">Ajuan Termin &amp; Checklist</h3>
                  <p className="mt-1 text-xs text-gray-500">
                    {siapKeuangan
                      ? 'Unggah 4 berkas administrasi resmi penagihan Dinas untuk diverifikasi Keuangan.'
                      : 'Aktif setelah Keuangan menetapkan jadwal dan nominal termin proyek.'}
                  </p>
                </div>
                <div className="flex items-center justify-between border-t border-gray-100 pt-3 text-xs font-semibold text-[#245EDF]">
                  <span>{siapKeuangan ? 'Buka Fitur' : 'Menunggu Data Keuangan'}</span>
                  {siapKeuangan ? (
                    <ChevronRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 text-amber-600" />
                  )}
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUB-HALAMAN 1: INPUT PROGRES FISIK */}
      {featureView === 'progres' && (
        <div className="space-y-5">
          <WeatherForecastWidget
            cuaca={ew?.cuaca ?? null}
            lokasi={detail?.proyek.lokasi}
          />

          <div className="rounded-2xl border border-gray-100 bg-white shadow-sm">
            <div className="border-b border-gray-200 px-4 pt-3.5 sm:px-6 sm:pt-4">
              <div
                role="tablist"
                aria-label="Navigasi progres fisik"
                className="-mb-px flex items-center gap-6 overflow-x-auto"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={progresTab === 'riwayat'}
                  data-tour="pm-progress-history"
                  onClick={() => setProgresTab('riwayat')}
                  className={`relative shrink-0 whitespace-nowrap pb-3 text-xs font-semibold transition-colors sm:text-sm ${
                    progresTab === 'riwayat'
                      ? 'text-[#245EDF]'
                      : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  <span>Riwayat ({progressList.length})</span>
                  {progresTab === 'riwayat' &&
                    (isDesktop ? (
                      <motion.span
                        layoutId="progres-tab-underline"
                        transition={DESKTOP_SPRING}
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-0.5 bg-[#245EDF]"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-0.5 bg-[#245EDF]"
                      />
                    ))}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={progresTab === 'form'}
                  data-tour="pm-progress-new"
                  onClick={() => setProgresTab('form')}
                  className={`relative shrink-0 whitespace-nowrap pb-3 text-xs font-semibold transition-colors sm:text-sm ${
                    progresTab === 'form'
                      ? 'text-[#245EDF]'
                      : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  <span>Form Laporan Progres Kerjaan</span>
                  {progresTab === 'form' &&
                    (isDesktop ? (
                      <motion.span
                        layoutId="progres-tab-underline"
                        transition={DESKTOP_SPRING}
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-0.5 bg-[#245EDF]"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-0.5 bg-[#245EDF]"
                      />
                    ))}
                </button>
              </div>
            </div>

            <div className="p-3.5 sm:p-6">
              {progresTab === 'riwayat' ? (
                progressList.length === 0 && !uploadingProgres ? (
                  <div className="rounded-xl border border-gray-100 bg-slate-50 p-8 text-center text-xs text-gray-500 sm:text-sm">
                    Belum ada laporan progres fisik pada proyek ini. Gunakan tab{' '}
                    <strong>Form Laporan Progres Kerjaan</strong> untuk menambahkan laporan.
                  </div>
                ) : (
                  (() => {
                    const pageSize = 5;
                    const totalPages = Math.max(1, Math.ceil(progressList.length / pageSize));
                    const safePage = Math.min(Math.max(1, progresPage), totalPages);
                    const startIndex = (safePage - 1) * pageSize;
                    const visibleItems = progressList.slice(startIndex, startIndex + pageSize);

                    return (
                      <div className="mx-auto max-w-3xl space-y-4">
                        {uploadingProgres && (
                          <article className="overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-sm">
                            <div className="flex items-start justify-between gap-2.5 px-3.5 pt-3.5 sm:px-5 sm:pt-4">
                              <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#245EDF] text-xs font-bold text-white sm:h-10 sm:w-10">
                                  PM
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs font-bold text-gray-900 sm:text-sm">
                                      {detail?.proyek.pembuat?.nama || 'Project Manager'}
                                    </span>
                                    <span className="rounded-full bg-[#245EDF] px-2.5 py-0.5 text-[11px] font-bold text-white">
                                      Realisasi {uploadingProgres.capaian}%
                                    </span>
                                    <StatusIndicator label="Mengunggah" tone="info" size="xs" />
                                  </div>
                                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-gray-600 sm:text-xs">
                                    <Calendar className="h-3 w-3 shrink-0 text-[#245EDF]" />
                                    <span>{formatTanggal(uploadingProgres.tanggal)}</span>
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="px-3.5 py-3 sm:px-5 sm:py-3.5">
                              <p className="whitespace-pre-line text-xs leading-relaxed text-gray-800 sm:text-sm">
                                {uploadingProgres.deskripsi}
                              </p>
                            </div>

                            {uploadingProgres.previewUrls.length > 0 && (
                              <div
                                className={`grid gap-1 bg-slate-100 ${
                                  uploadingProgres.previewUrls.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                                }`}
                              >
                                {uploadingProgres.previewUrls.slice(0, 4).map((url, idx) => (
                                  <div
                                    key={url}
                                    className="relative aspect-video overflow-hidden bg-slate-900"
                                  >
                                    <img
                                      src={url}
                                      alt={`Mengunggah foto progres ${idx + 1}`}
                                      className="h-full w-full scale-105 object-cover blur-xs"
                                    />
                                    <UploadPhotoProgressOverlay progress={uploadingProgres.progress} />
                                  </div>
                                ))}
                              </div>
                            )}

                            <div className="flex items-center justify-between border-t border-gray-100 px-3.5 py-2.5 text-[11px] text-gray-600 sm:px-5 sm:text-xs">
                              <span>{uploadingProgres.previewUrls.length} foto sedang diunggah</span>
                            </div>
                          </article>
                        )}
                        {visibleItems.map((prog) => {
                          const fotoPaths = normalizeFotoPaths(prog);
                          const reporterName =
                            prog.pelapor?.nama || detail?.proyek.pembuat?.nama || 'Project Manager';
                          const initials = reporterName
                            .split(/\s+/)
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((part: string) => part[0]?.toUpperCase() ?? '')
                            .join('');

                          return (
                            <article
                              key={prog.id_progres}
                              className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
                            >
                              <div className="flex items-start justify-between gap-2.5 px-3.5 pt-3.5 sm:px-5 sm:pt-4">
                                <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#245EDF] text-xs font-bold text-white sm:h-10 sm:w-10">
                                    {initials || 'PM'}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-xs font-bold text-gray-900 sm:text-sm">
                                        {reporterName}
                                      </span>
                                      <span className="rounded-full bg-[#245EDF] px-2.5 py-0.5 text-[11px] font-bold text-white">
                                        Realisasi {prog.persentase_realisasi}%
                                      </span>
                                    </div>
                                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-gray-600 sm:text-xs">
                                      <Calendar className="h-3 w-3 shrink-0 text-[#245EDF]" />
                                      <span>{formatTanggal(prog.tanggal_lapor)}</span>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              <div className="px-3.5 py-3 sm:px-5 sm:py-3.5">
                                <p className="whitespace-pre-line text-xs leading-relaxed text-gray-800 sm:text-sm">
                                  {prog.deskripsi_pekerjaan}
                                </p>
                              </div>

                              {fotoPaths.length > 0 && (
                                <FeedPhotoCollage
                                  paths={fotoPaths}
                                  altPrefix={`Foto Progres ${prog.persentase_realisasi}%`}
                                />
                              )}

                              <div className="flex items-center justify-between border-t border-gray-100 px-3.5 py-2.5 text-[11px] text-gray-600 sm:px-5 sm:text-xs">
                                <span>{fotoPaths.length} foto terlampir</span>
                              </div>
                            </article>
                          );
                        })}

                        <PaginationBar
                          page={safePage}
                          totalPages={totalPages}
                          onPageChange={setProgresPage}
                        />
                      </div>
                    );
                  })()
                )
              ) : (
                <form data-tour="pm-progress-form" onSubmit={handleSimpanProgres} noValidate className="space-y-5 text-sm">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block font-semibold text-gray-700">
                        Tanggal Lapor
                      </label>
                      <WheelDatePicker
                        ariaLabel="Tanggal Lapor Progres"
                        value={tanggalLapor}
                        onChange={(val) => setTanggalLapor(val)}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block font-semibold text-gray-700">
                        Capaian kumulatif (%)
                      </label>
                      <div className="relative">
                        <NumberInput
                          ariaLabel="Capaian kumulatif persen"
                          allowDecimal
                          min={0}
                          max={100}
                          value={capaian}
                          onChange={(val) => setCapaian(val)}
                          className="pr-8 font-semibold"
                        />
                        <span className="pointer-events-none absolute right-3.5 top-2.5 font-bold text-[#245EDF]">
                          %
                        </span>
                      </div>
                      {ew?.termin_berjalan && (
                        <div className="mt-1 flex items-center gap-1 text-[11px] text-[#245EDF]">
                          <Flag className="h-3 w-3" />
                          <span>
                            Target Termin {ew.termin_berjalan.nomor_termin}:{' '}
                            {ew.termin_berjalan.target_persentase}%
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <MultiPhotoPicker
                    files={fotosProgres}
                    onChange={setFotosProgres}
                    label="Foto bukti lapangan (opsional, dapat memilih beberapa foto)"
                  />

                  <div>
                    <label className="mb-1.5 block font-semibold text-gray-700">
                      Deskripsi pekerjaan
                    </label>
                    <textarea
                      rows={4}
                      value={deskripsi}
                      onChange={(e) => {
                        setDeskripsi(e.target.value);
                        setProgresErrs({});
                      }}
                      placeholder="Tuliskan rincian realisasi pekerjaan di lokasi proyek..."
                      className={`w-full resize-none rounded-xl border bg-slate-50 p-3.5 text-sm leading-relaxed focus:bg-white focus:outline-none ${
                        progresErrs.deskripsi
                          ? 'border-rose-400'
                          : 'border-gray-200 focus:border-[#245EDF]'
                      }`}
                    />
                    <FieldError message={progresErrs.deskripsi} />
                  </div>

                  <div className="flex flex-col items-start justify-between gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:items-center">
                    <div className="text-xs text-gray-600">
                      <span>Jika kendala menghambat, laporkan di menu </span>
                      <button
                        type="button"
                        onClick={onGoToKendala}
                        className="font-semibold text-[#245EDF] hover:underline"
                      >
                        Kendala Proyek
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={
                        submittingProgres ||
                        detail?.proyek.status_proyek === 'Selesai' ||
                        detail?.proyek.status_proyek === 'Dibatalkan'
                      }
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#245EDF] px-6 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-500/20 hover:bg-blue-600 disabled:opacity-60 sm:w-auto"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{submittingProgres ? 'Menyimpan…' : 'Simpan laporan'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUB-HALAMAN 2: REQUEST MATERIAL (TANPA HARGA SAMA SEKALI) */}
      {featureView === 'material' && !siapKeuangan && (
        <div className="flex min-h-[36vh] flex-col items-center justify-center px-4 py-10 text-center">
          <Lock className="mb-3 h-14 w-14 text-slate-400" strokeWidth={1.75} />
          <h3 className="text-base font-bold text-slate-900">Pengajuan Material Terkunci</h3>
          <p className="mt-1.5 max-w-md text-xs text-slate-500">
            Menunggu tim Keuangan melengkapi nilai kontrak, pagu RAB, dan jadwal termin proyek ini.
          </p>
        </div>
      )}
      {featureView === 'material' && siapKeuangan && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-gray-900">Pengajuan Kebutuhan Material</h2>
              <p className="text-[11px] text-gray-500">
                Daftar ajuan item dan volume material lapangan (estimasi harga dikelola Keuangan)
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingRevisionReq(null);
                setIsMaterialModalOpen(true);
              }}
              className="hidden items-center justify-center gap-2 rounded-full bg-[#245EDF] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-600 md:inline-flex"
            >
              <Plus className="h-4 w-4" />
              <span>Unggah Ajuan Material</span>
            </button>
          </div>

          {materialList.length === 0 ? (
            <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center text-xs text-gray-400">
              Belum ada pengajuan material pada proyek ini.
            </div>
          ) : (
            <div className="space-y-3">
              {materialList.map((req) => (
                <div
                  key={req.id_request}
                  className="space-y-3 rounded-2xl border border-gray-100 bg-white p-4 text-xs shadow-sm sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold text-[#245EDF]">{req.no_request}</span>
                      <StatusIndicator
                        label={req.sifat_pengajuan}
                        tone={req.sifat_pengajuan === 'Darurat' ? 'danger' : 'info'}
                        size="xs"
                      />
                    </div>
                    <StatusIndicator {...getMaterialApprovalProps(req.status_approval)} size="xs" />
                  </div>

                  <div className="text-[11px] text-gray-500">
                    Diajukan: {formatTanggal(req.tanggal_pengajuan)} • Dibutuhkan:{' '}
                    <strong>{formatTanggal(req.tanggal_butuh)}</strong>
                  </div>

                  {/* Daftar item + volume + satuan (TANPA kolom harga) */}
                  <div className="flex flex-wrap gap-1.5">
                    {(req.item_material ?? []).map((it) => (
                      <span
                        key={it.id_item}
                        className="rounded-xl border border-gray-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-gray-800"
                      >
                        {it.nama_material} —{' '}
                        <strong className="text-[#245EDF]">
                          {it.volume} {formatSatuan(it.satuan)}
                        </strong>
                      </span>
                    ))}
                  </div>

                  {req.transaksi_pembelian && (
                    <div className="text-[11px] font-semibold text-emerald-700">
                      PO Terbit: {req.transaksi_pembelian.no_po} ({req.transaksi_pembelian.status_po})
                    </div>
                  )}

                  {req.status_approval === 'Perlu Revisi' && (
                    <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3">
                      <div className="text-rose-800">
                        <strong>Alasan Penolakan / Revisi:</strong>{' '}
                        {req.alasan_penolakan ||
                          req.catatan_direktur ||
                          req.catatan_keuangan ||
                          'Harap perbaiki volume atau spesifikasi item material.'}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRevisionReq(req);
                          setIsMaterialModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-4 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-700"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Perbaiki &amp; Ajukan Ulang</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-HALAMAN 3: AJUAN TERMIN & CHECKLIST */}
      {featureView === 'termin' && !siapKeuangan && (
        <div className="flex min-h-[36vh] flex-col items-center justify-center px-4 py-10 text-center">
          <Lock className="mb-3 h-14 w-14 text-slate-400" strokeWidth={1.75} />
          <h3 className="text-base font-bold text-slate-900">Berkas Termin Terkunci</h3>
          <p className="mt-1.5 max-w-md text-xs text-slate-500">
            Menunggu tim Keuangan melengkapi nilai kontrak, pagu RAB, dan jadwal termin proyek ini.
          </p>
        </div>
      )}
      {featureView === 'termin' && siapKeuangan && checklist && (
        <div className="space-y-5 rounded-2xl border border-gray-100 bg-white p-5 text-xs shadow-sm sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                Checklist Dokumen Termin {checklist.termin.nomor_termin} (
                {checklist.termin.target_persentase}%)
              </h3>
              <p className="text-[11px] text-gray-500">
                Status Penagihan: <strong>{checklist.termin.status_penagihan}</strong> • Berkas
                administrasi resmi penagihan Dinas (diverifikasi oleh Keuangan)
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-semibold text-[#245EDF]">
                {checklist.ringkasan.persen}% ({checklist.ringkasan.terverifikasi}/
                {checklist.ringkasan.total} terverifikasi)
              </span>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 px-3 py-1.5 font-semibold text-gray-700 hover:bg-gray-100"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Cetak Lembar Kendali</span>
              </button>
            </div>
          </div>

          {terminList.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {terminList.map((t) => (
                <button
                  key={t.id_termin}
                  type="button"
                  onClick={() => setUserSelectedTerminId(t.id_termin)}
                  className={`rounded-full px-3.5 py-1.5 text-[11px] font-semibold transition ${
                    selectedTermin?.id_termin === t.id_termin
                      ? 'bg-[#245EDF] text-white'
                      : 'border border-gray-200 bg-slate-50 text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  Termin {t.nomor_termin} ({t.target_persentase}%)
                </button>
              ))}
            </div>
          )}

          {checklist.termin.catatan_koreksi_dinas && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-rose-800">
              <strong>Koreksi Dinas:</strong> {checklist.termin.catatan_koreksi_dinas}
            </div>
          )}

          <div className="divide-y divide-gray-100">
            {checklist.dokumen_wajib.map((dok) => {
              const isBusy = busyDocType === dok.jenis_dokumen;
              return (
                <div
                  key={dok.jenis_dokumen}
                  className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                        dok.status_verifikasi
                          ? 'bg-emerald-600 text-white'
                          : dok.catatan_revisi
                            ? 'bg-rose-100 text-rose-600'
                            : dok.diunggah
                              ? 'bg-sky-100 text-[#245EDF]'
                              : 'border-2 border-gray-300 text-gray-400'
                      }`}
                    >
                      {dok.status_verifikasi ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <Clock className="h-3.5 w-3.5" />
                      )}
                    </div>

                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-[#245EDF]" />
                        <span className="font-semibold text-gray-900">{dok.label}</span>
                      </div>
                      {dok.catatan_revisi && (
                        <div className="text-[11px] font-medium text-rose-600">
                          Catatan Revisi Keuangan/Dinas: {dok.catatan_revisi}
                        </div>
                      )}
                      {dok.diunggah && dok.id_dokumen && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewTerminDoc({
                              idTermin: checklist.termin.id_termin,
                              idDokumen: dok.id_dokumen as number,
                              title: dok.label,
                              subtitle: `Termin ${checklist.termin.nomor_termin} (${checklist.termin.target_persentase}%)`,
                              fileNameHint: dok.path_file ?? dok.jenis_dokumen,
                            })
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#245EDF] hover:underline"
                        >
                          <Eye className="h-3 w-3" />
                          <span>Lihat berkas terunggah</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pl-9 sm:pl-0">
                    {!isTerminLocked && dok.jenis_dokumen === 'foto_progres' && (
                      <button
                        type="button"
                        disabled={isBusy || availableProgressPhotos.length === 0}
                        onClick={() => setIsProgressPhotoPickerOpen(true)}
                        title={
                          availableProgressPhotos.length === 0
                            ? 'Belum ada foto pada laporan progres fisik'
                            : 'Pilih foto dari laporan progres fisik'
                        }
                        className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50/70 px-3.5 py-1.5 font-semibold text-[#245EDF] transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Images className="h-3.5 w-3.5" />
                        <span>
                          Ambil dari Progres ({availableProgressPhotos.length})
                        </span>
                      </button>
                    )}

                    {!isTerminLocked && (
                      <label className="flex cursor-pointer items-center gap-1.5 rounded-full border border-gray-200 px-3.5 py-1.5 font-medium text-gray-700 hover:bg-gray-100">
                        <span>{isBusy ? 'Mengunggah…' : dok.diunggah ? 'Ganti berkas' : 'Unggah berkas'}</span>
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0] ?? null;
                            void handleUploadDokumenTermin(dok.jenis_dokumen, f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}

                    <StatusIndicator
                      label={
                        dok.status_verifikasi
                          ? 'Terverifikasi Keuangan'
                          : dok.catatan_revisi
                            ? 'Perlu Revisi'
                            : dok.diunggah
                              ? 'Menunggu Verifikasi Keuangan'
                              : 'Belum Diunggah'
                      }
                      tone={
                        dok.status_verifikasi
                          ? 'success'
                          : dok.catatan_revisi
                            ? 'danger'
                            : dok.diunggah
                              ? 'info'
                              : 'warning'
                      }
                      size="xs"
                    />
                  </div>
                  {terminUploadProgress && terminUploadProgress.jenisDokumen === dok.jenis_dokumen && (
                    <div className="w-full basis-full">
                      <UploadProgressBar
                        progress={terminUploadProgress.progress}
                        fileName={terminUploadProgress.fileName}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {checklist.peringatan ? (
            <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-amber-900">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-500" />
              <span>{checklist.peringatan.pesan}</span>
            </div>
          ) : checklist.ringkasan.lengkap ? (
            <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              <span>
                Seluruh 4 berkas termin lengkap &amp; terverifikasi! Status termin siap ditagihkan
                oleh tim Keuangan.
              </span>
            </div>
          ) : null}
        </div>
      )}

      {isMaterialModalOpen && (
        <MaterialRequestModal
          idProyek={proyekId}
          initialRequest={editingRevisionReq}
          onClose={() => {
            setIsMaterialModalOpen(false);
            setEditingRevisionReq(null);
          }}
          onSubmitted={() => {
            setIsMaterialModalOpen(false);
            setEditingRevisionReq(null);
            showToast({ type: 'success', message: 'Pengajuan kebutuhan material berhasil dikirim.' });
            void invalidateProjectData();
          }}
        />
      )}
      {previewTerminDoc && (
        <DocumentPreviewModal
          title={previewTerminDoc.title}
          subtitle={previewTerminDoc.subtitle}
          fileNameHint={previewTerminDoc.fileNameHint}
          fetchBlob={() =>
            terminService.fetchDokumenBlob(previewTerminDoc.idTermin, previewTerminDoc.idDokumen)
          }
          onDownload={() =>
            void handleDownloadDokumenTermin(
              previewTerminDoc.idTermin,
              previewTerminDoc.idDokumen,
              previewTerminDoc.fileNameHint
            )
          }
          onClose={() => setPreviewTerminDoc(null)}
        />
      )}

      {/* Modal Checklist Item Upload */}
      {featureView === 'material' && siapKeuangan && (
        <FloatingAddButton
          label="Ajukan Material"
          onClick={() => {
            setEditingRevisionReq(null);
            setIsMaterialModalOpen(true);
          }}
        />
      )}

      <MotionModal
        open={isProgressPhotoPickerOpen}
        onClose={() => setIsProgressPhotoPickerOpen(false)}
        backdropClassName="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
        ariaLabel="Pilih Foto dari Progres Fisik"
      >
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  Pilih Foto dari Progres Fisik
                </h3>
                <p className="text-xs text-gray-600">
                  Klik satu foto dokumentasi proyek untuk melampirkannya ke dokumen foto progres termin.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup pemilih foto progres"
                onClick={() => setIsProgressPhotoPickerOpen(false)}
                className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 overflow-y-auto p-6 sm:grid-cols-2">
              {availableProgressPhotos.map((item) => {
                const imgUrl = archiveService.getDigitalFileUrl(item.fotoPath);
                const isAttaching = busyDocType === 'foto_progres';
                return (
                  <button
                    key={item.key}
                    type="button"
                    disabled={isAttaching}
                    onClick={() => void handleAttachProgressPhoto(item.idProgres, item.fotoPath)}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white text-left transition hover:border-[#245EDF] hover:shadow-md disabled:opacity-60"
                  >
                    <div className="relative h-40 w-full overflow-hidden bg-slate-100">
                      {imgUrl ? (
                        <img
                          src={imgUrl}
                          alt={`Foto Progres ${item.persentase}%`}
                          className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
                        />
                      ) : null}
                      <span className="absolute left-2.5 top-2.5 rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-bold text-[#245EDF] shadow-sm">
                        {item.persentase}%
                      </span>
                    </div>
                    <div className="space-y-1 p-3.5">
                      <div className="text-xs font-semibold text-gray-600">
                        {formatTanggal(item.tanggalLapor)}
                      </div>
                      <p className="line-clamp-2 text-sm font-medium text-gray-900">
                        {item.deskripsi}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex justify-end border-t border-gray-100 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setIsProgressPhotoPickerOpen(false)}
                className="rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
              >
                Batal
              </button>
            </div>
      </MotionModal>

      <MotionModal
        open={isEditProyekOpen}
        onClose={() => setIsEditProyekOpen(false)}
        backdropClassName="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 text-sm shadow-2xl sm:p-8"
        ariaLabel="Edit Informasi Proyek"
      >
        <form
          onSubmit={handleSaveProyekInfo}
          noValidate
          className="space-y-5"
        >
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <h3 className="text-lg font-bold text-gray-900 sm:text-xl">
                Edit Informasi Proyek — {detail?.proyek.kode_proyek}
              </h3>
              <button
                type="button"
                aria-label="Tutup edit proyek"
                onClick={() => setIsEditProyekOpen(false)}
                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {editProyekError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
                {editProyekError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="mb-1 block font-semibold text-gray-700">Nama Proyek</label>
                <input
                  type="text"
                  value={editNamaProyek}
                  onChange={(e) => setEditNamaProyek(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 bg-slate-50 px-3 py-2 focus:border-[#245EDF] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-gray-700">
                    Dinas / Pemberi Kerja
                  </label>
                  <input
                    type="text"
                    value={editDinas}
                    onChange={(e) => setEditDinas(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 bg-slate-50 px-3 py-2 focus:border-[#245EDF] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-gray-700">Lokasi Proyek</label>
                  <input
                    type="text"
                    value={editLokasi}
                    onChange={(e) => setEditLokasi(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 bg-slate-50 px-3 py-2 focus:border-[#245EDF] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-gray-700">Tanggal Mulai</label>
                  <WheelDatePicker
                    ariaLabel="Tanggal Mulai Edit"
                    value={editMulai}
                    onChange={(val) => setEditMulai(val)}
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-gray-700">Tanggal Selesai</label>
                  <WheelDatePicker
                    ariaLabel="Tanggal Selesai Edit"
                    value={editSelesai}
                    onChange={(val) => setEditSelesai(val)}
                  />
                </div>
              </div>

              {siapKeuangan && detail?.proyek.status_proyek !== 'Selesai' && (
                <div>
                  <label className="mb-1 block font-semibold text-gray-700">Status Proyek</label>
                  <CustomSelect
                    ariaLabel="Status Proyek"
                    value={editStatusProyek}
                    onChange={(val) =>
                      setEditStatusProyek(val as 'Aktif' | 'Ditunda' | 'Selesai')
                    }
                    options={[
                      { value: 'Aktif', label: 'Aktif' },
                      { value: 'Ditunda', label: 'Ditunda' },
                    ]}
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block font-semibold text-gray-700">
                  Deskripsi (opsional)
                </label>
                <textarea
                  rows={3}
                  value={editDeskripsi}
                  onChange={(e) => setEditDeskripsi(e.target.value)}
                  className="w-full resize-none rounded-xl border border-gray-200 bg-slate-50 p-3 focus:border-[#245EDF] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-gray-100 pt-3">
              <button
                type="button"
                onClick={() => setIsEditProyekOpen(false)}
                className="rounded-full border border-gray-200 px-4 py-2 text-gray-600 hover:bg-gray-100"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingProyek}
                className="rounded-full bg-[#245EDF] px-5 py-2 font-semibold text-white hover:bg-blue-600 disabled:opacity-60"
              >
                {savingProyek ? 'Menyimpan…' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
      </MotionModal>

      <CancelProjectModal
        target={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onCancelled={() => void invalidateProjectData()}
      />
    </div>
  );
};

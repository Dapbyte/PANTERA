import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { DESKTOP_SPRING, useIsDesktop } from '../../lib/motionPresets';
import {
  authService,
  earlyWarningService,
  kendalaService,
  projectService,
  type EarlyWarningAnalysis,
  type KategoriKendala,
  type KendalaLapangan,
  type ProjectListItem,
  type TingkatKeparahan,
} from '../../services';
import { extractApiError } from '../../lib/api';
import { formatTanggal } from '../../lib/formatters';
import { prepareUploadImages, validateImageFiles } from '../../lib/fileValidation';
import {
  FeedPhotoCollage,
  MultiPhotoPicker,
} from '../../components/common/MultiPhotoPicker';
import { normalizeFotoPaths } from '../../lib/mediaHelpers';
import { useUiFeedback } from '../../context/uiFeedbackStore';
import { useRealtimeSync } from '../../context/realtimeSyncStore';
import {
  CustomSelect,
  ErrorAlert,
  FieldError,
  MotionModal,
  NumberInput,
  PaginationBar,
  SkeletonTable,
  StatusIndicator,
  UploadPhotoProgressOverlay,
  type UploadProgressState,
  WheelDatePicker,
} from '../../components/ui';
import { WeatherForecastWidget } from '../../components/admin/WeatherForecastWidget';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Send,
  X,
} from 'lucide-react';

const KATEGORI_LIST: KategoriKendala[] = [
  'Cuaca',
  'Material',
  'Tenaga Kerja',
  'Peralatan',
  'Teknis',
];

const KEPARAHAN_LIST: TingkatKeparahan[] = ['Ringan', 'Sedang', 'Berat'];

export const AdminKendalaPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { showToast } = useUiFeedback();
  const { triggerSyncNow } = useRealtimeSync();
  const currentUser = authService.getCurrentUser();
  const isDesktop = useIsDesktop();

  const [activeTab, setActiveTab] = useState<'riwayat' | 'lapor'>('riwayat');
  const [kendalaPage, setKendalaPage] = useState(1);
  const [userProjectId, setUserProjectId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [judulKendala, setJudulKendala] = useState('');
  const [kategori, setKategori] = useState<KategoriKendala>('Cuaca');
  const [keparahan, setKeparahan] = useState<TingkatKeparahan>('Sedang');
  const [tanggalKejadian, setTanggalKejadian] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [deskripsi, setDeskripsi] = useState('');
  const [estimasiHari, setEstimasiHari] = useState(1);
  const [fotos, setFotos] = useState<File[]>([]);
  const [uploadingKendala, setUploadingKendala] = useState<{
    judul: string;
    deskripsi: string;
    kategori: KategoriKendala;
    keparahan: TingkatKeparahan;
    tanggal: string;
    estimasi: number;
    picName: string;
    projectLabel: string;
    previewUrls: string[];
    progress: UploadProgressState;
  } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    judul?: string;
    deskripsi?: string;
  }>({});

  // Resolve modal
  const [resolvingItem, setResolvingItem] = useState<KendalaLapangan | null>(null);
  const [catatanSelesai, setCatatanSelesai] = useState('');
  const [tanggalResolved, setTanggalResolved] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [resolvingSubmit, setResolvingSubmit] = useState(false);
  const [resolveErr, setResolveErr] = useState<string | null>(null);

  const { data: projects = [], isLoading: loadingProjects } = useQuery<ProjectListItem[]>({
    queryKey: ['projects', 'pm-kendala'],
    queryFn: () => projectService.getProjects(),
  });

  const selectedProjectId = userProjectId ?? (projects[0]?.id_proyek ?? null);
  const selectedProject =
    projects.find((p) => p.id_proyek === selectedProjectId) ?? projects[0] ?? null;

  const { data: kendalaList = [], isLoading: loadingKendala } = useQuery<KendalaLapangan[]>({
    queryKey: ['kendala', 'list', selectedProjectId],
    enabled: Boolean(selectedProjectId),
    queryFn: () => kendalaService.list(selectedProjectId!),
  });

  const { data: ew = null, isLoading: loadingEw } = useQuery<EarlyWarningAnalysis>({
    queryKey: ['early-warning', 'kendala-weather', selectedProjectId],
    enabled: Boolean(selectedProjectId),
    queryFn: () => earlyWarningService.getProjectAnalysis(selectedProjectId!),
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    const errs: { judul?: string; deskripsi?: string } = {};
    if (!judulKendala.trim()) {
      errs.judul = 'Judul kendala wajib diisi.';
    }
    if (!deskripsi.trim()) {
      errs.deskripsi = 'Deskripsi kendala wajib diisi.';
    }
    if (errs.judul || errs.deskripsi) {
      setFieldErrors(errs);
      return;
    }

    const fileErr = validateImageFiles(fotos);
    if (fileErr) {
      setError(fileErr);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    setError(null);

    const preparedFotos = await prepareUploadImages(fotos);
    const totalBytes = preparedFotos.reduce((acc, f) => acc + f.size, 0);
    const previewUrls = preparedFotos.map((f) => URL.createObjectURL(f));
    if (preparedFotos.length > 0) {
      setUploadingKendala({
        judul: judulKendala.trim(),
        deskripsi: deskripsi.trim(),
        kategori,
        keparahan,
        tanggal: tanggalKejadian,
        estimasi: estimasiHari,
        picName: currentUser?.nama || 'Project Manager',
        projectLabel: selectedProject
          ? `${selectedProject.kode_proyek} — ${selectedProject.nama_proyek}`
          : '-',
        previewUrls,
        progress: { loaded: 0, total: totalBytes, remainingBytes: totalBytes, percent: 0 },
      });
      setKendalaPage(1);
      setActiveTab('riwayat');
    }

    try {
      const res = await kendalaService.create(
        selectedProjectId,
        {
          judul_kendala: judulKendala.trim(),
          kategori_kendala: kategori,
          tingkat_keparahan: keparahan,
          tanggal_kejadian: tanggalKejadian,
          deskripsi_kendala: deskripsi.trim(),
          estimasi_hari_tertunda: estimasiHari,
          penanggung_jawab: currentUser?.nama || undefined,
          fotos: preparedFotos,
        },
        (progress) => {
          setUploadingKendala((prev) => (prev ? { ...prev, progress } : prev));
        }
      );
      setJudulKendala('');
      setDeskripsi('');
      setFotos([]);
      setKendalaPage(1);
      setActiveTab('riwayat');
      showToast({
        type: 'success',
        message: `Kendala dilaporkan. Status Early Warning proyek: ${res.early_warning.status}.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['kendala'] });
      await queryClient.invalidateQueries({ queryKey: ['early-warning'] });
      await triggerSyncNow();
    } catch (err: unknown) {
      setError(extractApiError(err, 'Gagal melaporkan kendala proyek.'));
    } finally {
      previewUrls.forEach((u) => URL.revokeObjectURL(u));
      setUploadingKendala(null);
      setSubmitting(false);
    }
  };

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingItem || !selectedProjectId) return;
    if (!catatanSelesai.trim()) {
      setResolveErr('Catatan solusi penanganan wajib diisi.');
      return;
    }

    setResolveErr(null);
    setResolvingSubmit(true);
    setError(null);

    try {
      const res = await kendalaService.resolve(resolvingItem.id_kendala, {
        catatan_penyelesaian: catatanSelesai.trim(),
        tanggal_resolved: tanggalResolved,
      });
      setResolvingItem(null);
      setCatatanSelesai('');
      showToast({
        type: 'success',
        message: `Kendala ditandai selesai. Status Early Warning terbaru: ${res.early_warning.status}.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['kendala'] });
      await queryClient.invalidateQueries({ queryKey: ['early-warning'] });
      await triggerSyncNow();
    } catch (err: unknown) {
      setError(extractApiError(err, 'Gagal menyelesaikan kendala.'));
    } finally {
      setResolvingSubmit(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-[#245EDF] sm:text-2xl">
          Kendala Proyek
        </h1>
        <p className="text-xs text-gray-500">
          Pelaporan hambatan lapangan berbasis proyek serta pemantauan prakiraan cuaca Open-Meteo
        </p>
      </div>

      {/* Weather Forecast Widget (Informasi non-klik dari backend) */}
      <WeatherForecastWidget
        cuaca={ew?.cuaca ?? null}
        lokasi={ew?.lokasi ?? selectedProject?.lokasi}
        loading={Boolean(selectedProjectId) && loadingEw}
      />

      <ErrorAlert message={error} />

      {/* Unified Single Card dengan Top Tab Navbar */}
      <div className="rounded-2xl border border-gray-100 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-gray-200 px-5 pt-4 sm:flex-row sm:items-end sm:justify-between">
          <div
            role="tablist"
            aria-label="Navigasi kendala proyek"
            className="-mb-px flex items-center gap-6 overflow-x-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'riwayat'}
              data-tour="pm-issue-history"
              onClick={() => setActiveTab('riwayat')}
              className={`relative shrink-0 whitespace-nowrap pb-3 text-xs font-semibold transition-colors ${
                activeTab === 'riwayat'
                  ? 'text-[#245EDF]'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <span>Riwayat Kendala ({kendalaList.length})</span>
              {activeTab === 'riwayat' &&
                (isDesktop ? (
                  <motion.span
                    layoutId="kendala-tab-underline"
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
              aria-selected={activeTab === 'lapor'}
              data-tour="pm-issue-new"
              onClick={() => setActiveTab('lapor')}
              className={`relative shrink-0 whitespace-nowrap pb-3 text-xs font-semibold transition-colors ${
                activeTab === 'lapor'
                  ? 'text-[#245EDF]'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <span>Lapor Kendala Baru</span>
              {activeTab === 'lapor' &&
                (isDesktop ? (
                  <motion.span
                    layoutId="kendala-tab-underline"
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

          <div className="w-full pb-3 sm:w-72">
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-gray-400">
              Proyek Terkait
            </label>
            <CustomSelect
              ariaLabel="Pilih proyek terkait kendala"
              disabled={loadingProjects || projects.length === 0}
              value={selectedProjectId ? String(selectedProjectId) : ''}
              onChange={(val) => {
                setUserProjectId(val ? Number(val) : null);
                setKendalaPage(1);
              }}
              placeholder={loadingProjects ? 'Memuat proyek...' : 'Pilih proyek Anda...'}
              options={projects.map((p) => ({
                value: String(p.id_proyek),
                label: `${p.kode_proyek} — ${p.nama_proyek}`,
              }))}
            />
          </div>
        </div>

        <div className="p-3.5 sm:p-6">
          {activeTab === 'riwayat' ? (
            loadingKendala ? (
              <SkeletonTable rows={3} cols={2} />
            ) : kendalaList.length === 0 && !uploadingKendala ? (
              <div className="rounded-xl border border-gray-100 bg-slate-50 p-8 text-center text-xs text-gray-500">
                Belum ada laporan kendala pada proyek ini. Gunakan tab{' '}
                <strong>Lapor Kendala Baru</strong> untuk menambahkan laporan.
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-4">
                {uploadingKendala && (
                  <article className="overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-sm">
                    <div className="flex items-start justify-between gap-2.5 px-3.5 pt-3.5 sm:px-5 sm:pt-4">
                      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#245EDF] text-xs font-bold text-white sm:h-10 sm:w-10">
                          {uploadingKendala.picName
                            .split(/\s+/)
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((p) => p[0]?.toUpperCase() ?? '')
                            .join('') || 'PM'}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-gray-900 sm:text-sm">
                              {uploadingKendala.picName}
                            </span>
                            <StatusIndicator label="Mengunggah" tone="info" size="xs" />
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-gray-600 sm:text-xs">
                            <span className="inline-flex shrink-0 items-center gap-1">
                              <Calendar className="h-3 w-3 shrink-0 text-[#245EDF]" />
                              <span>{formatTanggal(uploadingKendala.tanggal)}</span>
                            </span>
                            <span className="inline-flex min-w-0 items-center gap-1">
                              <Building2 className="h-3 w-3 shrink-0 text-[#245EDF]" />
                              <span className="truncate">{uploadingKendala.projectLabel}</span>
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5 px-3.5 py-3 sm:px-5 sm:py-3.5">
                      <h4 className="text-sm font-bold text-gray-900 sm:text-base">
                        {uploadingKendala.judul}
                      </h4>
                      <p className="whitespace-pre-line text-xs leading-relaxed text-gray-800 sm:text-sm">
                        {uploadingKendala.deskripsi}
                      </p>
                    </div>

                    {uploadingKendala.previewUrls.length > 0 && (
                      <div
                        className={`grid gap-1 bg-slate-100 ${
                          uploadingKendala.previewUrls.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                        }`}
                      >
                        {uploadingKendala.previewUrls.slice(0, 4).map((url, idx) => (
                          <div
                            key={url}
                            className="relative aspect-video overflow-hidden bg-slate-900"
                          >
                            <img
                              src={url}
                              alt={`Mengunggah foto ${idx + 1}`}
                              className="h-full w-full scale-105 object-cover blur-xs"
                            />
                            <UploadPhotoProgressOverlay progress={uploadingKendala.progress} />
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-3.5 py-2.5 text-[11px] text-gray-700 sm:px-5 sm:text-xs">
                      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-gray-700">
                        {uploadingKendala.keparahan} ({uploadingKendala.kategori})
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 font-semibold text-white">
                        <Clock className="h-3 w-3 text-white" />
                        <span>Estimasi tertunda: {uploadingKendala.estimasi} hari</span>
                      </span>
                    </div>
                  </article>
                )}
                {(() => {
                  const activeTotal = kendalaList
                    .filter((item) => item.status_penanganan === 'Aktif')
                    .reduce((sum, item) => sum + Number(item.estimasi_hari_tertunda || 0), 0);
                  const allTotal = kendalaList.reduce(
                    (sum, item) => sum + Number(item.estimasi_hari_tertunda || 0),
                    0
                  );
                  const estimasiAkumulasi = activeTotal > 0 ? activeTotal : allTotal;
                  const pageSize = 5;
                  const totalPages = Math.max(1, Math.ceil(kendalaList.length / pageSize));
                  const safePage = Math.min(Math.max(1, kendalaPage), totalPages);
                  const startIndex = (safePage - 1) * pageSize;
                  const visibleKendala = kendalaList.slice(startIndex, startIndex + pageSize);

                  return (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-xs sm:text-sm">
                        <div className="flex items-center gap-2 font-semibold text-gray-800">
                          <Clock className="h-4 w-4 shrink-0 text-[#245EDF]" />
                          <span>Akumulasi Estimasi Tertunda Proyek</span>
                        </div>
                        <span className="rounded-full bg-[#245EDF] px-3 py-1 text-xs font-bold text-white">
                          Estimasi akumulasi: {estimasiAkumulasi} hari
                        </span>
                      </div>

                      {visibleKendala.map((k) => {
                        const photos = normalizeFotoPaths(k);
                        const isAktif = k.status_penanganan === 'Aktif';
                        const picName: string =
                          k.penanggung_jawab || currentUser?.nama || 'Project Manager';
                        const picInitials = picName
                          .split(/\s+/)
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((p: string) => p[0]?.toUpperCase() ?? '')
                          .join('');
                        const projectLabel = `${k.proyek?.kode_proyek ?? selectedProject?.kode_proyek ?? '-'} — ${k.proyek?.nama_proyek ?? selectedProject?.nama_proyek ?? '-'}`;

                        return (
                          <article
                            key={k.id_kendala}
                            className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
                          >
                            <div className="flex items-start justify-between gap-2.5 px-3.5 pt-3.5 sm:px-5 sm:pt-4">
                              <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#245EDF] text-xs font-bold text-white sm:h-10 sm:w-10">
                                  {picInitials || 'PM'}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs font-bold text-gray-900 sm:text-sm">
                                      {picName}
                                    </span>
                                    <StatusIndicator
                                      label={k.status_penanganan}
                                      tone={isAktif ? 'warning' : 'success'}
                                      size="xs"
                                    />
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-gray-600 sm:text-xs">
                                    <span className="inline-flex items-center gap-1 shrink-0">
                                      <Calendar className="h-3 w-3 shrink-0 text-[#245EDF]" />
                                      <span>{formatTanggal(k.tanggal_kejadian)}</span>
                                    </span>
                                    <span className="inline-flex min-w-0 items-center gap-1">
                                      <Building2 className="h-3 w-3 shrink-0 text-[#245EDF]" />
                                      <span className="truncate">{projectLabel}</span>
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {isAktif && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResolvingItem(k);
                                    setResolveErr(null);
                                  }}
                                  className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 sm:min-h-[34px] sm:px-3.5 sm:text-xs"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>Tandai Selesai</span>
                                </button>
                              )}
                            </div>

                            <div className="space-y-1.5 px-3.5 py-3 sm:px-5 sm:py-3.5">
                              <h4 className="text-sm font-bold text-gray-900 sm:text-base">
                                {k.judul_kendala || k.kategori_kendala}
                              </h4>
                              <p className="whitespace-pre-line text-xs leading-relaxed text-gray-800 sm:text-sm">
                                {k.deskripsi_kendala}
                              </p>
                            </div>

                            {photos.length > 0 && (
                              <FeedPhotoCollage paths={photos} altPrefix="Foto Kendala" />
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-3.5 py-2.5 text-[11px] text-gray-700 sm:px-5 sm:text-xs">
                              <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-gray-700">
                                {k.tingkat_keparahan} ({k.kategori_kendala})
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 font-semibold text-white">
                                <Clock className="h-3 w-3 text-white" />
                                <span>Estimasi tertunda: {k.estimasi_hari_tertunda} hari</span>
                              </span>
                            </div>

                            {!isAktif && k.catatan_penyelesaian && (
                              <div className="border-t border-emerald-100 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900 sm:px-5">
                                <strong>Solusi ({formatTanggal(k.tanggal_resolved)}):</strong>{' '}
                                {k.catatan_penyelesaian}
                              </div>
                            )}
                          </article>
                        );
                      })}

                      <PaginationBar
                        page={safePage}
                        totalPages={totalPages}
                        onPageChange={setKendalaPage}
                      />
                    </div>
                  );
                })()}
              </div>
            )
          ) : (
            <form data-tour="pm-issue-form" onSubmit={handleSubmit} noValidate className="space-y-5 text-sm">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block font-semibold text-gray-700">Judul Kendala</label>
                  <input
                    type="text"
                    value={judulKendala}
                    onChange={(e) => {
                      setJudulKendala(e.target.value);
                      setFieldErrors((p) => ({ ...p, judul: undefined }));
                    }}
                    placeholder="Contoh: Banjir akses jalan menuju jembatan"
                    className={`min-h-[44px] w-full rounded-xl border bg-slate-50 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none ${
                      fieldErrors.judul
                        ? 'border-rose-400'
                        : 'border-gray-200 focus:border-[#245EDF]'
                    }`}
                  />
                  <FieldError message={fieldErrors.judul} />
                </div>

                <div>
                  <label className="mb-1.5 block font-semibold text-gray-700">
                    Penanggung Jawab
                  </label>
                  <div className="flex min-h-[44px] w-full items-center rounded-xl border border-gray-200 bg-slate-100/80 px-3.5 py-2.5 text-sm font-medium text-gray-700">
                    {currentUser?.nama || 'Akun Pelapor'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1.5 block font-semibold text-gray-700">
                    Kategori Kendala
                  </label>
                  <CustomSelect
                    ariaLabel="Kategori kendala"
                    value={kategori}
                    onChange={(val) => setKategori(val as KategoriKendala)}
                    options={KATEGORI_LIST.map((kat) => ({ value: kat, label: kat }))}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block font-semibold text-gray-700">
                    Tingkat Keparahan
                  </label>
                  <CustomSelect
                    ariaLabel="Tingkat keparahan"
                    value={keparahan}
                    onChange={(val) => setKeparahan(val as TingkatKeparahan)}
                    options={KEPARAHAN_LIST.map((kep) => ({ value: kep, label: kep }))}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block font-semibold text-gray-700">Tanggal Kejadian</label>
                  <WheelDatePicker
                    ariaLabel="Tanggal kejadian kendala"
                    value={tanggalKejadian}
                    onChange={(val) => setTanggalKejadian(val)}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block font-semibold text-gray-700">
                    Estimasi Hari Tertunda
                  </label>
                  <NumberInput
                    ariaLabel="Estimasi hari tertunda"
                    min={0}
                    value={estimasiHari}
                    onChange={(val) => setEstimasiHari(val)}
                    className="font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block font-semibold text-gray-700">
                  Deskripsi Detail Kendala
                </label>
                <textarea
                  rows={4}
                  value={deskripsi}
                  onChange={(e) => {
                    setDeskripsi(e.target.value);
                    setFieldErrors((p) => ({ ...p, deskripsi: undefined }));
                  }}
                  placeholder="Jelaskan kondisi hambatan lapangan dan dampaknya..."
                  className={`w-full rounded-xl border bg-slate-50 p-3.5 text-sm focus:bg-white focus:outline-none ${
                    fieldErrors.deskripsi
                      ? 'border-rose-400'
                      : 'border-gray-200 focus:border-[#245EDF]'
                  }`}
                />
                <FieldError message={fieldErrors.deskripsi} />
              </div>

              <MultiPhotoPicker
                files={fotos}
                onChange={setFotos}
                label="Upload foto kendala (opsional — laporan tetap dapat dikirim tanpa foto)"
              />

              <div className="flex justify-end border-t border-gray-100 pt-4">
                <button
                  type="submit"
                  disabled={submitting || !selectedProjectId}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#245EDF] px-6 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-500/20 hover:bg-blue-600 disabled:opacity-60 sm:w-auto"
                >
                  <Send className="h-4 w-4" />
                  <span>{submitting ? 'Mengirim…' : 'Kirim laporan'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Modal Resolve Kendala */}
      <MotionModal
        open={Boolean(resolvingItem)}
        onClose={() => setResolvingItem(null)}
        backdropClassName="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        className="w-full max-w-xl rounded-3xl bg-white p-6 text-sm shadow-2xl sm:p-8"
        ariaLabel="Tandai Kendala Selesai"
      >
        <form
          onSubmit={handleResolveSubmit}
          noValidate
          className="space-y-5"
        >
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <h3 className="text-lg font-bold text-gray-900 sm:text-xl">Tandai Kendala Selesai</h3>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setResolvingItem(null)}
                className="rounded-full p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block font-semibold text-gray-700">Tanggal Selesai</label>
                <WheelDatePicker
                  ariaLabel="Tanggal Selesai Kendala"
                  value={tanggalResolved}
                  onChange={(val) => setTanggalResolved(val)}
                />
              </div>
              <div>
                <label className="mb-1.5 block font-semibold text-gray-700">
                  Catatan Solusi Penanganan
                </label>
                <textarea
                  rows={4}
                  value={catatanSelesai}
                  onChange={(e) => {
                    setCatatanSelesai(e.target.value);
                    setResolveErr(null);
                  }}
                  placeholder="Jelaskan tindakan penyelesaian yang telah dilakukan..."
                  className={`w-full rounded-xl border bg-slate-50 p-3.5 text-sm focus:bg-white focus:outline-none ${
                    resolveErr ? 'border-rose-400' : 'border-gray-200 focus:border-[#245EDF]'
                  }`}
                />
                <FieldError message={resolveErr} />
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-gray-100 pt-4">
              <button
                type="button"
                onClick={() => setResolvingItem(null)}
                className="min-h-[44px] rounded-full border border-gray-200 px-5 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-100"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={resolvingSubmit}
                className="min-h-[44px] rounded-full bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {resolvingSubmit ? 'Menyimpan…' : 'Simpan Penyelesaian'}
              </button>
            </div>
          </form>
      </MotionModal>
    </div>
  );
};

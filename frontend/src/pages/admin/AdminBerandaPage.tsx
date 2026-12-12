import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { DESKTOP_BUTTON_SPRING, DESKTOP_CARD_SPRING, useIsDesktop } from '../../lib/motionPresets';
import {
  earlyWarningService,
  projectService,
  type EarlyWarningStatus,
  type ProjectListItem,
} from '../../services';
import { extractApiError } from '../../lib/api';
import { formatTanggal } from '../../lib/formatters';
import { EarlyWarningStatusBadge } from '../../components/common/EarlyWarningVisuals';
import { getEarlyWarningTone } from '../../lib/earlyWarningTheme';
import { useUiFeedback } from '../../context/uiFeedbackStore';
import { useRealtimeSync } from '../../context/realtimeSyncStore';
import { FieldError, FloatingAddButton, MotionModal, SkeletonDashboard, StatusIndicator, WheelDatePicker } from '../../components/ui';
import { getProjectStatusProps } from '../../lib/statusMaps';
import {
  AlertCircle,
  Building2,
  Calendar,
  ChevronRight,
  FolderPlus,
  MapPin,
  Plus,
  Search,
  TrendingUp,
  X,
} from 'lucide-react';

interface AdminBerandaPageProps {
  onSelectProyek: (idProyek: number) => void;
}

export const AdminBerandaPage: React.FC<AdminBerandaPageProps> = ({ onSelectProyek }) => {
  const queryClient = useQueryClient();
  const { showToast } = useUiFeedback();
  const { triggerSyncNow } = useRealtimeSync();
  const isDesktop = useIsDesktop();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<'Semua' | EarlyWarningStatus>('Semua');

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [kodeProyek, setKodeProyek] = useState('');
  const [namaProyek, setNamaProyek] = useState('');
  const [dinas, setDinas] = useState('');
  const [lokasi, setLokasi] = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [tanggalMulai, setTanggalMulai] = useState(() => new Date().toISOString().slice(0, 10));
  const [tanggalSelesai, setTanggalSelesai] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 6);
    return d.toISOString().slice(0, 10);
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});

  const {
    data: projects = [],
    isLoading: loadingProj,
    error: errProj,
  } = useQuery<ProjectListItem[]>({
    queryKey: ['projects', 'pm-beranda'],
    queryFn: () => projectService.getProjects(),
  });

  const { data: statusMap = {} } = useQuery<Record<number, EarlyWarningStatus>>({
    queryKey: ['early-warning', 'pm-map', projects.map((p) => p.id_proyek).join(',')],
    enabled: projects.length > 0,
    queryFn: async () => {
      const settled = await Promise.allSettled(
        projects.map((p) => earlyWarningService.getProjectAnalysis(p.id_proyek))
      );
      const map: Record<number, EarlyWarningStatus> = {};
      settled.forEach((res, idx) => {
        if (res.status === 'fulfilled') {
          map[projects[idx].id_proyek] = res.value.status;
        }
      });
      return map;
    },
  });

  const openCreateModal = () => {
    setKodeProyek('');
    setNamaProyek('');
    setDinas('');
    setLokasi('');
    setDeskripsi('');
    const today = new Date().toISOString().slice(0, 10);
    const sixMonths = new Date();
    sixMonths.setMonth(sixMonths.getMonth() + 6);
    setTanggalMulai(today);
    setTanggalSelesai(sixMonths.toISOString().slice(0, 10));
    setFormError(null);
    setFieldErrors({});
    setIsCreateOpen(true);
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string | undefined> = {};
    if (!namaProyek.trim()) errs.namaProyek = 'Nama proyek wajib diisi.';
    if (!dinas.trim()) errs.dinas = 'Dinas atau pemberi kerja wajib diisi.';
    if (!lokasi.trim()) errs.lokasi = 'Lokasi proyek wajib diisi untuk pantauan cuaca.';
    if (!tanggalMulai || !tanggalSelesai || tanggalSelesai < tanggalMulai) {
      errs.tanggal = 'Tanggal selesai harus sama atau sesudah tanggal mulai.';
    }
    if (Object.values(errs).some(Boolean)) {
      setFieldErrors(errs);
      return;
    }

    setFieldErrors({});
    setFormError(null);
    setSubmitting(true);
    try {
      const created = await projectService.createProject({
        kode_proyek: kodeProyek.trim() || undefined,
        nama_proyek: namaProyek.trim(),
        dinas_pemberi_kerja: dinas.trim(),
        lokasi: lokasi.trim(),
        deskripsi: deskripsi.trim() || undefined,
        tanggal_mulai: tanggalMulai,
        tanggal_selesai: tanggalSelesai,
      });
      setIsCreateOpen(false);
      showToast({
        type: 'success',
        message: `Proyek ${created.kode_proyek} dibuat dengan status Menunggu Data Keuangan.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['projects'] });
      await queryClient.invalidateQueries({ queryKey: ['early-warning'] });
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
      await triggerSyncNow();
    } catch (err: unknown) {
      setFormError(extractApiError(err, 'Gagal mendaftarkan proyek baru.'));
    } finally {
      setSubmitting(false);
    }
  };

  const enriched = projects.map((p) => {
    const isClosed = p.status_proyek === 'Selesai' || p.status_proyek === 'Dibatalkan';
    return {
      ...p,
      isClosed,
      ewStatus: isClosed ? ('Aman' as EarlyWarningStatus) : (statusMap[p.id_proyek] ?? ('Aman' as EarlyWarningStatus)),
    };
  });

  const filteredList = enriched.filter((item) => {
    const q = searchTerm.toLowerCase();
    const matchSearch =
      item.nama_proyek.toLowerCase().includes(q) ||
      item.dinas_pemberi_kerja.toLowerCase().includes(q) ||
      item.kode_proyek.toLowerCase().includes(q) ||
      (item.lokasi ?? '').toLowerCase().includes(q);
    const matchStatus =
      selectedStatus === 'Semua'
        ? true
        : !item.isClosed && item.ewStatus === selectedStatus;
    return matchSearch && matchStatus;
  });

  const activeProjects = enriched.filter((p) => !p.isClosed);
  const riskyCount = activeProjects.filter((p) => p.ewStatus !== 'Aman').length;
  const hasKritis = activeProjects.some((p) => p.ewStatus === 'Kritis');
  const overallStatus: EarlyWarningStatus = hasKritis
    ? 'Kritis'
    : riskyCount > 0
      ? 'Waspada'
      : 'Aman';
  const tone = getEarlyWarningTone(overallStatus);

  const errorMsg = errProj
    ? extractApiError(errProj, 'Gagal memuat daftar proyek milik Anda.')
    : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#245EDF] sm:text-2xl">
            Proyek Saya
          </h1>
          <p className="text-xs text-gray-500">
            Kelola proyek yang Anda buat, laporkan progres fisik, material, dan kelengkapan berkas
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="hidden items-center justify-center gap-2 rounded-full bg-[#245EDF] px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-500/20 hover:bg-blue-600 md:inline-flex"
        >
          <Plus className="h-4 w-4" />
          <span>Buat Proyek Baru</span>
        </button>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loadingProj ? (
        <SkeletonDashboard />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
              <div className="text-[9px] font-semibold uppercase tracking-wider text-gray-400">
                Total Proyek Saya
              </div>
              <div className="text-xl font-bold leading-tight tracking-tight text-gray-900">
                {projects.length} Proyek
              </div>
            </div>

            <div data-tour="pm-early-warning" className={`flex flex-col gap-1 rounded-2xl p-4 shadow-md ${tone.cardBg}`}>
              <div className="flex items-start justify-between gap-1">
                <span
                  className={`text-[9px] font-semibold uppercase tracking-wider leading-tight ${tone.cardSubtext}`}
                >
                  Status Early Warning
                </span>
                <span className={`mt-0.5 h-2 w-2 shrink-0 rounded-full ring-2 ${tone.dot}`} />
              </div>
              <div className="text-xl font-bold leading-tight tracking-tight">
                {riskyCount === 0 ? 'Aman (0 Berisiko)' : `${riskyCount} Proyek Berisiko`}
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-1 shadow-sm">
              <Search className="h-4 w-4 shrink-0 text-gray-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari kode, nama proyek, atau lokasi..."
                className="min-h-[44px] w-full flex-1 bg-white py-2 text-sm text-gray-800 placeholder-gray-400 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(['Semua', 'Aman', 'Waspada', 'Kritis'] as const).map((st) => (
                <motion.button
                  key={st}
                  type="button"
                  whileHover={isDesktop ? { y: -1, scale: 1.03 } : undefined}
                  whileTap={isDesktop ? { scale: 0.95 } : undefined}
                  transition={DESKTOP_BUTTON_SPRING}
                  data-tour={`pm-filter-${st}`}
                  onClick={() => setSelectedStatus(st)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                    selectedStatus === st
                      ? 'bg-gray-900 text-white shadow-sm'
                      : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  {st}
                </motion.button>
              ))}
            </div>
          </div>

          {projects.length === 0 ? (
            <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-8 text-center text-xs text-blue-950 space-y-3">
              <FolderPlus className="mx-auto h-8 w-8 text-[#245EDF]" />
              <div className="font-bold text-sm">Belum Ada Proyek Anda</div>
              <p className="text-gray-600">
                Klik tombol Buat Proyek Baru untuk mendaftarkan proyek baru tanpa input angka
                keuangan. Tim Keuangan akan melengkapi nilai kontrak dan RAB setelah proyek dibuat.
              </p>
            </div>
          ) : filteredList.length === 0 ? (
            <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center text-xs text-gray-400">
              Tidak ada proyek yang sesuai pencarian.
            </div>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {filteredList.map((item) => (
                <motion.button
                  key={item.id_proyek}
                  type="button"
                  whileHover={isDesktop ? { x: 5, y: -2 } : undefined}
                  whileTap={isDesktop ? { scale: 0.985 } : undefined}
                  transition={DESKTOP_CARD_SPRING}
                  data-tour={`pm-project-${item.kode_proyek}`}
                  onClick={() => onSelectProyek(item.id_proyek)}
                  className="w-full rounded-2xl border border-gray-100 bg-white p-4 text-left shadow-sm transition hover:border-blue-300 hover:bg-blue-50/20"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#245EDF]">
                        {item.kode_proyek}
                      </span>
                      <StatusIndicator {...getProjectStatusProps(item.status_proyek)} size="xs" />
                    </div>
                    {!item.isClosed && <EarlyWarningStatusBadge status={item.ewStatus} />}
                  </div>

                  <div className="mb-2.5">
                    <h4 className="text-sm font-bold leading-snug text-gray-900">
                      {item.nama_proyek}
                    </h4>
                    <p className="mt-1 flex flex-wrap items-start gap-x-3 gap-y-1 text-xs text-gray-500">
                      <span className="inline-flex items-start gap-1">
                        <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{item.dinas_pemberi_kerja}</span>
                      </span>
                      {item.lokasi && (
                        <span className="inline-flex items-start gap-1 text-gray-600">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#245EDF]" />
                          <span>{item.lokasi}</span>
                        </span>
                      )}
                      <span className="inline-flex items-start gap-1 font-semibold text-gray-700">
                        <TrendingUp className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>{item.progres_fisik_terakhir.persentase_realisasi}%</span>
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-gray-50 pt-2">
                    <div className="space-y-0.5">
                      <div className="text-[9px] font-semibold uppercase tracking-wider text-gray-400">
                        Termin Berjalan
                      </div>
                      <div className="text-xs font-semibold text-gray-800">
                        {item.status_proyek === 'Menunggu Data Keuangan'
                          ? 'Menunggu Keuangan'
                          : item.posisi_termin_berjalan
                            ? `Termin ${item.posisi_termin_berjalan.nomor_termin} (${item.posisi_termin_berjalan.status_penagihan})`
                            : 'Selesai'}
                      </div>
                    </div>

                    <div className="space-y-0.5 text-right">
                      <div className="text-[9px] font-semibold uppercase tracking-wider text-gray-400">
                        Tenggat
                      </div>
                      <div className="inline-flex items-center gap-1 text-xs font-medium text-gray-700">
                        <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{formatTanggal(item.posisi_termin_berjalan?.tenggat_waktu)}</span>
                      </div>
                    </div>

                    <ChevronRight className="ml-2 h-4 w-4 shrink-0 text-gray-400" />
                  </div>
                </motion.button>
              ))}
            </div>
          )}
        </>
      )}

      <FloatingAddButton label="Buat Proyek" onClick={openCreateModal} />

      <MotionModal
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        backdropClassName="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 text-sm shadow-2xl sm:p-8"
        ariaLabel="Buat Proyek Baru"
      >
        <form
          onSubmit={handleCreateProject}
          noValidate
          className="space-y-5"
        >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-gray-900">Buat Proyek Baru</h3>
                <p className="text-[11px] text-gray-500">
                  Isi data non-finansial proyek. Anggaran, RAB, dan termin dilengkapi oleh Keuangan.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup form buat proyek"
                onClick={() => setIsCreateOpen(false)}
                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
                {formError}
              </div>
            )}

            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold text-gray-700">
                    Kode Proyek (opsional)
                  </label>
                  <input
                    type="text"
                    value={kodeProyek}
                    onChange={(e) => setKodeProyek(e.target.value)}
                    placeholder="Otomatis jika kosong"
                    className="w-full rounded-xl border border-gray-200 bg-slate-50 px-3 py-2 font-mono focus:border-[#245EDF] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-gray-700">Nama Proyek</label>
                  <input
                    type="text"
                    value={namaProyek}
                    onChange={(e) => {
                      setNamaProyek(e.target.value);
                      setFieldErrors((p) => ({ ...p, namaProyek: undefined }));
                    }}
                    placeholder="Contoh: Pembangunan Jembatan Kali Brantas"
                    className="w-full rounded-xl border border-gray-200 bg-slate-50 px-3 py-2 focus:border-[#245EDF] focus:bg-white focus:outline-none"
                  />
                  <FieldError message={fieldErrors.namaProyek} />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-gray-700">
                    Dinas / Pemberi Kerja
                  </label>
                  <input
                    type="text"
                    value={dinas}
                    onChange={(e) => {
                      setDinas(e.target.value);
                      setFieldErrors((p) => ({ ...p, dinas: undefined }));
                    }}
                    placeholder="Contoh: Dinas PU Bina Marga"
                    className="w-full rounded-xl border border-gray-200 bg-slate-50 px-3 py-2 focus:border-[#245EDF] focus:bg-white focus:outline-none"
                  />
                  <FieldError message={fieldErrors.dinas} />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-gray-700">Lokasi Proyek</label>
                  <input
                    type="text"
                    value={lokasi}
                    onChange={(e) => {
                      setLokasi(e.target.value);
                      setFieldErrors((p) => ({ ...p, lokasi: undefined }));
                    }}
                    placeholder="Contoh: Surabaya"
                    className="w-full rounded-xl border border-gray-200 bg-slate-50 px-3 py-2 focus:border-[#245EDF] focus:bg-white focus:outline-none"
                  />
                  <FieldError message={fieldErrors.lokasi} />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-gray-700">Tanggal Mulai</label>
                  <WheelDatePicker
                    ariaLabel="Tanggal Mulai Proyek"
                    value={tanggalMulai}
                    onChange={(val) => {
                      setTanggalMulai(val);
                      setFieldErrors((p) => ({ ...p, tanggal: undefined }));
                    }}
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-gray-700">Tanggal Selesai</label>
                  <WheelDatePicker
                    ariaLabel="Tanggal Selesai Proyek"
                    value={tanggalSelesai}
                    onChange={(val) => {
                      setTanggalSelesai(val);
                      setFieldErrors((p) => ({ ...p, tanggal: undefined }));
                    }}
                  />
                </div>
              </div>
              <FieldError message={fieldErrors.tanggal} />

              <div>
                <label className="mb-1 block font-semibold text-gray-700">
                  Deskripsi / Ruang Lingkup (opsional)
                </label>
                <textarea
                  rows={3}
                  value={deskripsi}
                  onChange={(e) => setDeskripsi(e.target.value)}
                  placeholder="Ringkasan pekerjaan fisik atau catatan lokasi lapangan..."
                  className="w-full resize-none rounded-xl border border-gray-200 bg-slate-50 p-3 focus:border-[#245EDF] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-gray-100 pt-4">
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="min-h-[44px] rounded-full border border-gray-200 px-5 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-100"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] rounded-full bg-[#245EDF] px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-600 disabled:opacity-60"
              >
                {submitting ? 'Menyimpan…' : 'Simpan Proyek'}
              </button>
            </div>
          </form>
      </MotionModal>
    </div>
  );
};

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  earlyWarningService,
  projectService,
  type EarlyWarningAnalysis,
  type PmCandidate,
  type ProjectListItem,
} from '../../services';
import { extractApiError } from '../../lib/api';
import { formatRupiah, formatTanggal } from '../../lib/formatters';
import { useUrlId } from '../../lib/urlState';
import { useUiFeedback } from '../../context/uiFeedbackStore';
import { useRealtimeSync } from '../../context/realtimeSyncStore';
import { ActionMenu, CustomSelect, MobileEntityCard, SkeletonTable, StatusIndicator } from '../../components/ui';
import { getProjectStatusProps } from '../../lib/statusMaps';
import { EarlyWarningStatusBadge } from '../../components/common/EarlyWarningVisuals';
import { ProjectMonitoringPanel } from '../../components/common/ProjectMonitoringPanel';
import {
  AlertCircle,
  Banknote,
  Building2,
  Eye,
  FolderKanban,
  MapPin,
  TrendingUp,
  User,
  UserCog,
  X,
} from 'lucide-react';

export const DirekturProyekPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { showToast } = useUiFeedback();
  const { triggerSyncNow } = useRealtimeSync();
  const [monitoringProjectId, setMonitoringProjectId] = useUrlId('proyek');

  const {
    data: projects = [],
    isLoading,
    error: queryError,
  } = useQuery<ProjectListItem[]>({
    queryKey: ['projects', 'direktur-list'],
    queryFn: () => projectService.getProjects(),
  });

  const monitoringProject =
    monitoringProjectId !== null
      ? projects.find((item) => item.id_proyek === monitoringProjectId) ?? null
      : null;

  const { data: monitoringEw } = useQuery<EarlyWarningAnalysis>({
    queryKey: ['early-warning', 'direktur-modal', monitoringProject?.id_proyek],
    queryFn: () => earlyWarningService.getProjectAnalysis(monitoringProject!.id_proyek),
    enabled: Boolean(monitoringProject),
  });

  const [assignModalProject, setAssignModalProject] = useState<ProjectListItem | null>(null);
  const [selectedPmId, setSelectedPmId] = useState<string>('');
  const [assigning, setAssigning] = useState(false);

  const { data: pmCandidates = [] } = useQuery<PmCandidate[]>({
    queryKey: ['projects', 'pm-candidates'],
    queryFn: () => projectService.getPmCandidates(),
    enabled: Boolean(assignModalProject),
  });

  const openAssignModal = (proj: ProjectListItem) => {
    setAssignModalProject(proj);
    setSelectedPmId(proj.id_pembuat ? String(proj.id_pembuat) : '');
  };

  const handleAssignPm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalProject || !selectedPmId) return;
    setAssigning(true);
    try {
      await projectService.assignPm(assignModalProject.id_proyek, Number(selectedPmId));
      showToast({
        type: 'success',
        message: `Project Manager proyek ${assignModalProject.kode_proyek} berhasil dialihkan.`,
      });
      setAssignModalProject(null);
      await queryClient.invalidateQueries({ queryKey: ['projects'] });
      await triggerSyncNow();
    } catch (err: unknown) {
      showToast({
        type: 'error',
        message: extractApiError(err, 'Gagal mengalihkan Project Manager.'),
      });
    } finally {
      setAssigning(false);
    }
  };

  const errorMsg = queryError ? extractApiError(queryError, 'Gagal memuat daftar proyek.') : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#245EDF] tracking-tight">
            Pemantauan Proyek
          </h1>
          <p className="text-xs text-gray-500">
            Pantau progres fisik, kesiapan data keuangan, dan penanggung jawab Project Manager
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {isLoading ? (
        <SkeletonTable rows={5} cols={7} />
      ) : projects.length === 0 ? (
        <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center space-y-2 shadow-sm">
          <FolderKanban className="mx-auto h-8 w-8 text-gray-300" />
          <p className="text-sm font-semibold text-gray-700">Belum ada proyek terdaftar</p>
          <p className="text-xs text-gray-400">
            Proyek baru akan muncul otomatis setelah didaftarkan oleh Project Manager.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Pill Cards */}
          <div className="space-y-3 md:hidden">
            {projects.map((p) => {
              const actions = [
                {
                  key: 'pantau',
                  label: 'Pantau',
                  icon: <Eye className="h-4 w-4 text-[#245EDF]" />,
                  onClick: () => setMonitoringProjectId(p.id_proyek),
                },
                {
                  key: 'alih-pm',
                  label: 'Alih PM',
                  icon: <UserCog className="h-4 w-4 text-[#245EDF]" />,
                  onClick: () => openAssignModal(p),
                },
              ];
              return (
                <MobileEntityCard
                  key={p.id_proyek}
                  leading={
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 font-mono text-[10px] font-bold text-[#245EDF]">
                      {p.kode_proyek.slice(0, 4)}
                    </div>
                  }
                  title={p.nama_proyek}
                  subtitle={
                    <span className="inline-flex items-start gap-1.5">
                      <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>
                        {p.kode_proyek} • {p.dinas_pemberi_kerja}
                      </span>
                    </span>
                  }
                  topRight={
                    <ActionMenu items={actions} ariaLabel={`Aksi proyek ${p.kode_proyek}`} />
                  }
                  subtitleRight={
                    <StatusIndicator {...getProjectStatusProps(p.status_proyek)} size="xs" />
                  }
                  meta={
                    <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
                      <span className="inline-flex items-start gap-1">
                        <User className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{p.pembuat?.nama ?? '—'}</span>
                      </span>
                      {p.lokasi && (
                        <span className="inline-flex items-start gap-1">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>{p.lokasi}</span>
                        </span>
                      )}
                      <span className="inline-flex items-start gap-1 font-semibold text-slate-700">
                        <TrendingUp className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#245EDF]" />
                        <span>{p.progres_fisik_terakhir.persentase_realisasi}%</span>
                      </span>
                    </div>
                  }
                  footer={
                    <>
                      <span className="inline-flex items-center gap-1.5 text-slate-600">
                        <Banknote className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <strong className="font-mono text-slate-800">
                          {p.nilai_kontrak && Number(p.nilai_kontrak) > 0
                            ? formatRupiah(p.nilai_kontrak)
                            : 'Belum diisi'}
                        </strong>
                      </span>
                      {p.ringkasan_rab ? (
                        <span className="font-mono font-semibold text-[#245EDF]">
                          Sisa: {formatRupiah(p.ringkasan_rab.sisa_pagu)}
                        </span>
                      ) : (
                        <StatusIndicator label="Menunggu Keuangan" tone="warning" size="xs" />
                      )}
                    </>
                  }
                />
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block">
            <div className="overflow-x-auto px-0.5 pb-1">
              <table className="pantera-card-table min-w-[880px]">
                <thead>
                  <tr>
                    <th className="pl-6 pr-3">Kode</th>
                    <th className="px-3">Proyek &amp; Dinas</th>
                    <th className="px-3">Project Manager</th>
                    <th className="px-3">Nilai Kontrak</th>
                    <th className="px-3">Sisa / Total Pagu RAB</th>
                    <th className="px-3">Progres</th>
                    <th className="px-3">Status</th>
                    <th className="px-3 pr-6 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="text-xs text-gray-800">
                  {projects.map((p) => (
                    <tr key={p.id_proyek}>
                      <td className="py-3.5 pl-6 pr-3 font-mono font-bold text-[#245EDF]">
                        {p.kode_proyek}
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="font-semibold text-gray-900">{p.nama_proyek}</div>
                        <div className="text-[10px] text-gray-400">
                          {p.dinas_pemberi_kerja}
                          {p.lokasi ? ` • ${p.lokasi}` : ''} • {formatTanggal(p.tanggal_mulai)} s/d{' '}
                          {formatTanggal(p.tanggal_selesai)}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 font-medium text-slate-700">
                        {p.pembuat ? p.pembuat.nama : '—'}
                      </td>
                      <td className="py-3.5 px-3 font-mono font-semibold">
                        {p.nilai_kontrak && Number(p.nilai_kontrak) > 0
                          ? formatRupiah(p.nilai_kontrak)
                          : 'Belum diisi Keuangan'}
                      </td>
                      <td className="py-3.5 px-3">
                        {p.ringkasan_rab ? (
                          <>
                            <div className="font-mono font-bold text-[#245EDF]">
                              {formatRupiah(p.ringkasan_rab.sisa_pagu)}
                            </div>
                            <div className="font-mono text-[10px] text-gray-400">
                              dari {formatRupiah(p.ringkasan_rab.total_pagu)} (v{p.ringkasan_rab.versi_rab})
                            </div>
                          </>
                        ) : (
                          <StatusIndicator label="Menunggu Keuangan" tone="warning" size="xs" />
                        )}
                      </td>
                      <td className="py-3.5 px-3 font-bold text-gray-900">
                        {p.progres_fisik_terakhir.persentase_realisasi}%
                      </td>
                      <td className="py-3.5 px-3">
                        <StatusIndicator {...getProjectStatusProps(p.status_proyek)} size="xs" />
                      </td>
                      <td className="py-2.5 px-3 pr-6 text-center">
                        <ActionMenu
                          ariaLabel={`Aksi proyek ${p.kode_proyek}`}
                          items={[
                            {
                              key: 'pantau',
                              label: 'Pantau',
                              icon: <Eye className="h-4 w-4 text-[#245EDF]" />,
                              onClick: () => setMonitoringProjectId(p.id_proyek),
                            },
                            {
                              key: 'alih-pm',
                              label: 'Alih PM',
                              icon: <UserCog className="h-4 w-4 text-[#245EDF]" />,
                              onClick: () => openAssignModal(p),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {assignModalProject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          onClick={() => setAssignModalProject(null)}
        >
          <form
            onSubmit={handleAssignPm}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-3xl bg-white p-6 text-sm shadow-2xl space-y-5 sm:p-8"
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <h3 className="text-lg font-bold text-gray-900 sm:text-xl">
                Alihkan Project Manager — {assignModalProject.kode_proyek}
              </h3>
              <button
                type="button"
                aria-label="Tutup alih PM"
                onClick={() => setAssignModalProject(null)}
                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-gray-600">
              Pilih akun Project Manager aktif yang bertanggung jawab mengelola{' '}
              <span className="font-semibold text-gray-900">{assignModalProject.nama_proyek}</span>.
            </p>

            <div>
              <label className="mb-1 block font-semibold text-gray-700">Project Manager Baru</label>
              <CustomSelect
                ariaLabel="Pilih Project Manager"
                value={selectedPmId}
                onChange={(val) => setSelectedPmId(val)}
                placeholder="Pilih Project Manager aktif..."
                options={pmCandidates.map((pm) => ({
                  value: String(pm.id_pengguna),
                  label: `${pm.nama} (${pm.email})`,
                }))}
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-gray-100 pt-3">
              <button
                type="button"
                onClick={() => setAssignModalProject(null)}
                className="rounded-full border border-gray-200 px-4 py-2 text-gray-600 hover:bg-gray-100"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={assigning || !selectedPmId}
                className="rounded-full bg-[#245EDF] px-5 py-2 font-semibold text-white hover:bg-blue-600 disabled:opacity-60"
              >
                {assigning ? 'Menyimpan…' : 'Simpan Pengalihan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {monitoringProject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-sm sm:p-5"
          role="dialog"
          aria-modal="true"
          onClick={() => setMonitoringProjectId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl bg-[#F8FAFC] shadow-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-white px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  Pemantauan Lapangan: {monitoringProject.kode_proyek} — {monitoringProject.nama_proyek}
                </h3>
                <p className="text-[11px] text-gray-500">{monitoringProject.dinas_pemberi_kerja}</p>
              </div>
              <div className="flex items-center gap-2.5">
                {monitoringEw && <EarlyWarningStatusBadge status={monitoringEw.status} />}
                <button
                  type="button"
                  aria-label="Tutup pemantauan proyek"
                  onClick={() => setMonitoringProjectId(null)}
                  className="rounded-full bg-slate-100 p-2 text-gray-600 hover:bg-rose-50 hover:text-rose-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6">
              <ProjectMonitoringPanel proyekId={monitoringProject.id_proyek} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

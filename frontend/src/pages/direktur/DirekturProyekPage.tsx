import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  earlyWarningService,
  projectService,
  type EarlyWarningAnalysis,
  type ProjectListItem,
} from '../../services';
import { extractApiError } from '../../lib/api';
import { formatRupiah, formatTanggal } from '../../lib/formatters';
import { useUrlId } from '../../lib/urlState';
import {
  ActionMenu,
  BackButton,
  CustomSelect,
  MobileEntityCard,
  SkeletonTable,
  StatusIndicator,
} from '../../components/ui';
import { getProjectStatusProps } from '../../lib/statusMaps';
import { EarlyWarningStatusBadge } from '../../components/common/EarlyWarningVisuals';
import { ProjectMonitoringPanel } from '../../components/common/ProjectMonitoringPanel';
import { AssignPmModal, type AssignPmTarget } from '../../components/common/AssignPmModal';
import {
  CancelProjectModal,
  ClosedProjectBanner,
  type CancelProjectTarget,
} from '../../components/common/CancelProjectModal';
import {
  AlertCircle,
  Ban,
  Banknote,
  Building2,
  Calendar,
  Eye,
  FolderKanban,
  MapPin,
  TrendingUp,
  User,
  UserCog,
} from 'lucide-react';

export const DirekturProyekPage: React.FC = () => {
  const [monitoringProjectId, setMonitoringProjectId] = useUrlId('pantau');
  const [statusFilter, setStatusFilter] = useState<
    'Aktif' | 'Selesai' | 'Dibatalkan' | 'Menunggu Keuangan' | 'Semua'
  >('Aktif');
  const [cancelTarget, setCancelTarget] = useState<CancelProjectTarget | null>(null);

  const {
    data: projects = [],
    isLoading,
    error: queryError,
  } = useQuery<ProjectListItem[]>({
    queryKey: ['projects', 'direktur-list'],
    queryFn: () => projectService.getProjects(),
  });

  const filteredProjects = projects.filter((item) => {
    if (statusFilter === 'Semua') return true;
    if (statusFilter === 'Menunggu Keuangan') return !item.ringkasan_rab;
    return item.status_proyek === statusFilter;
  });

  const monitoringProject =
    monitoringProjectId !== null
      ? projects.find((item) => item.id_proyek === monitoringProjectId) ?? null
      : null;

  const monitoringIsClosed =
    monitoringProject?.status_proyek === 'Selesai' ||
    monitoringProject?.status_proyek === 'Dibatalkan';

  const { data: monitoringEw } = useQuery<EarlyWarningAnalysis>({
    queryKey: ['early-warning', 'direktur-modal', monitoringProject?.id_proyek],
    queryFn: () => earlyWarningService.getProjectAnalysis(monitoringProject!.id_proyek),
    enabled: Boolean(monitoringProject) && !monitoringIsClosed,
  });

  const [assignTarget, setAssignTarget] = useState<AssignPmTarget | null>(null);

  const openAssignModal = (proj: ProjectListItem) => {
    setAssignTarget({
      mode: 'single',
      idProyek: proj.id_proyek,
      namaProyek: proj.nama_proyek,
      currentPmId: proj.id_pembuat,
      currentPmName: proj.pembuat?.nama ?? null,
    });
  };

  const errorMsg = queryError ? extractApiError(queryError, 'Gagal memuat daftar proyek.') : null;

  if (monitoringProject) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-start gap-3">
            <BackButton
              onClick={() => setMonitoringProjectId(null)}
              title="Kembali ke Pemantauan Proyek"
              className="shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-slate-900 sm:text-xl">
                {monitoringProject.nama_proyek}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-[#245EDF]" />
                  <span>{monitoringProject.dinas_pemberi_kerja}</span>
                </span>
                {monitoringProject.lokasi && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#245EDF]" />
                    <span>{monitoringProject.lokasi}</span>
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {monitoringIsClosed ? (
              <StatusIndicator {...getProjectStatusProps(monitoringProject.status_proyek)} size="xs" />
            ) : (
              <>
                {monitoringEw && <EarlyWarningStatusBadge status={monitoringEw.status} />}
                <button
                  type="button"
                  onClick={() =>
                    setCancelTarget({
                      idProyek: monitoringProject.id_proyek,
                      kodeProyek: monitoringProject.kode_proyek,
                      namaProyek: monitoringProject.nama_proyek,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Ban className="h-3.5 w-3.5" />
                  <span>Batalkan Proyek</span>
                </button>
              </>
            )}
          </div>
        </div>

        <ClosedProjectBanner
          statusProyek={monitoringProject.status_proyek}
          alasanPembatalan={monitoringProject.alasan_pembatalan}
          dibatalkanOlehNama={monitoringProject.dibatalkan_oleh_nama}
          dibatalkanPada={monitoringProject.dibatalkan_pada}
        />

        <ProjectMonitoringPanel proyekId={monitoringProject.id_proyek} />

        <CancelProjectModal target={cancelTarget} onClose={() => setCancelTarget(null)} />
      </div>
    );
  }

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

        <div className="w-full sm:w-52">
          <CustomSelect
            ariaLabel="Filter status proyek"
            value={statusFilter}
            onChange={(val) =>
              setStatusFilter(
                val as 'Aktif' | 'Selesai' | 'Dibatalkan' | 'Menunggu Keuangan' | 'Semua'
              )
            }
            options={[
              { value: 'Aktif', label: 'Proyek Aktif' },
              { value: 'Selesai', label: 'Proyek Selesai' },
              { value: 'Dibatalkan', label: 'Proyek Dibatalkan' },
              { value: 'Menunggu Keuangan', label: 'Menunggu Keuangan' },
              { value: 'Semua', label: 'Semua Status' },
            ]}
          />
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
      ) : filteredProjects.length === 0 ? (
        <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center space-y-2 shadow-sm">
          <FolderKanban className="mx-auto h-8 w-8 text-gray-300" />
          <p className="text-sm font-semibold text-gray-700">
            {statusFilter === 'Semua'
              ? 'Belum ada proyek terdaftar'
              : `Tidak ada proyek berstatus ${statusFilter}`}
          </p>
          <p className="text-xs text-gray-400">
            Ubah filter status atau tunggu proyek baru didaftarkan oleh Project Manager.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Pill Cards */}
          <div className="space-y-3 md:hidden">
            {filteredProjects.map((p) => {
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
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#245EDF] text-[10px] font-bold text-white">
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
              <table className="pantera-card-table min-w-[980px]">
                <thead>
                  <tr>
                    <th className="pl-6 pr-3">Proyek &amp; Dinas</th>
                    <th className="px-3">Lokasi &amp; Periode</th>
                    <th className="px-3">Project Manager</th>
                    <th className="px-3 whitespace-nowrap">Nilai Kontrak</th>
                    <th className="px-3 whitespace-nowrap">Sisa / Total Pagu RAB</th>
                    <th className="px-3">Progres</th>
                    <th className="px-3">Status</th>
                    <th className="px-3 pr-6 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="text-xs text-slate-800">
                  {filteredProjects.map((p) => (
                    <tr key={p.id_proyek}>
                      <td className="py-3.5 pl-6 pr-3 min-w-[220px]">
                        <div className="text-sm font-semibold text-slate-900">{p.nama_proyek}</div>
                        <div className="mt-0.5 text-xs text-slate-600">{p.dinas_pemberi_kerja}</div>
                      </td>
                      <td className="py-3.5 px-3 min-w-[200px]">
                        <div className="flex items-center gap-1.5 font-medium text-slate-800">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#245EDF]" />
                          <span>{p.lokasi || 'Belum diisi'}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                          <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="whitespace-nowrap">
                            {formatTanggal(p.tanggal_mulai)} s/d {formatTanggal(p.tanggal_selesai)}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 font-medium text-slate-800 whitespace-nowrap">
                        {p.pembuat ? p.pembuat.nama : '—'}
                      </td>
                      <td className="py-3.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                        {p.nilai_kontrak && Number(p.nilai_kontrak) > 0
                          ? formatRupiah(p.nilai_kontrak)
                          : 'Belum diisi Keuangan'}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {p.ringkasan_rab ? (
                          <>
                            <div className="font-bold text-[#245EDF]">
                              {formatRupiah(p.ringkasan_rab.sisa_pagu)}
                            </div>
                            <div className="mt-0.5 text-xs text-slate-600">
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
                            ...(p.status_proyek !== 'Selesai' && p.status_proyek !== 'Dibatalkan'
                              ? [
                                  {
                                    key: 'alih-pm',
                                    label: 'Alih PM',
                                    icon: <UserCog className="h-4 w-4 text-[#245EDF]" />,
                                    onClick: () => openAssignModal(p),
                                  },
                                  {
                                    key: 'batalkan',
                                    label: 'Batalkan Proyek',
                                    icon: <Ban className="h-4 w-4 text-rose-600" />,
                                    variant: 'danger' as const,
                                    onClick: () =>
                                      setCancelTarget({
                                        idProyek: p.id_proyek,
                                        kodeProyek: p.kode_proyek,
                                        namaProyek: p.nama_proyek,
                                      }),
                                  },
                                ]
                              : []),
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

      <AssignPmModal target={assignTarget} onClose={() => setAssignTarget(null)} />
      <CancelProjectModal target={cancelTarget} onClose={() => setCancelTarget(null)} />
    </div>
  );
};

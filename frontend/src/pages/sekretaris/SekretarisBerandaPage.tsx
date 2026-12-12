import React, { useState } from 'react';
import { motion } from 'motion/react';
import { useQuery } from '@tanstack/react-query';
import {
  earlyWarningService,
  materialService,
  projectService,
  type EarlyWarningPortfolio,
  type EarlyWarningStatus,
  type ProjectListItem,
  type RequestMaterial,
  type StatusApprovalMaterial,
} from '../../services';
import { extractApiError } from '../../lib/api';
import { formatRupiah, formatTanggal } from '../../lib/formatters';
import { getEarlyWarningTone } from '../../lib/earlyWarningTheme';
import { DESKTOP_BUTTON_SPRING, useIsDesktop } from '../../lib/motionPresets';
import { MobileEntityCard, SkeletonDashboard, StatusIndicator } from '../../components/ui';
import { getMaterialApprovalProps } from '../../lib/statusMaps';
import { AlertCircle, Banknote, Calendar, ChevronRight, User } from 'lucide-react';

interface SekretarisBerandaPageProps {
  onSelectPengajuan: (idRequest: number) => void;
}

export const SekretarisBerandaPage: React.FC<SekretarisBerandaPageProps> = ({
  onSelectPengajuan,
}) => {
  const isDesktop = useIsDesktop();
  const [filterTab, setFilterTab] = useState<StatusApprovalMaterial | 'Semua'>('Diajukan');

  const {
    data: requests = [],
    isLoading: loadingReq,
    error: errReq,
  } = useQuery<RequestMaterial[]>({
    queryKey: ['material-requests', 'keuangan'],
    queryFn: () => materialService.list(),
  });

  const { data: projects = [], isLoading: loadingProj } = useQuery<ProjectListItem[]>({
    queryKey: ['projects', 'keuangan-summary'],
    queryFn: () => projectService.getProjects(),
  });

  const { data: portfolio = null, isLoading: loadingPortfolio } = useQuery<EarlyWarningPortfolio>({
    queryKey: ['early-warning', 'portfolio'],
    queryFn: () => earlyWarningService.getPortfolio(),
  });

  const totalSisaPagu = projects.reduce((sum, p) => sum + (p.ringkasan_rab?.sisa_pagu ?? 0), 0);
  const diajukanList = requests.filter((r) => r.status_approval === 'Diajukan');
  const menungguDirekturCount = requests.filter(
    (r) => r.status_approval === 'Menunggu Direktur'
  ).length;
  const revisiCount = requests.filter((r) => r.status_approval === 'Perlu Revisi').length;
  const daruratCount = diajukanList.filter((r) => r.sifat_pengajuan === 'Darurat').length;
  const displayedList =
    filterTab === 'Semua'
      ? requests
      : requests.filter((r) => r.status_approval === filterTab);

  const hasKritis = portfolio?.proyek.some((p) => p.status === 'Kritis') ?? false;
  const hasWaspada = portfolio?.proyek.some((p) => p.status === 'Waspada') ?? false;
  const portfolioStatus: EarlyWarningStatus = hasKritis
    ? 'Kritis'
    : hasWaspada
      ? 'Waspada'
      : 'Aman';
  const ewTone = getEarlyWarningTone(portfolioStatus);

  const loading = loadingReq || loadingProj;
  const errorMsg = errReq ? extractApiError(errReq, 'Gagal memuat dasbor Keuangan.') : null;

  return (
    <div className="space-y-6">
      <h1 className="text-xl sm:text-2xl font-bold text-[#245EDF] tracking-tight">
        Beranda Keuangan
      </h1>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <SkeletonDashboard />
      ) : (
        <>
          <div>
            <div className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              Ringkasan
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              <div className="flex h-[125px] flex-col justify-between rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <div className="text-[10px] font-medium uppercase tracking-wider text-gray-400">
                  Total Sisa Pagu RAB
                </div>
                <div className="text-2xl font-bold tracking-tight text-gray-900">
                  {formatRupiah(totalSisaPagu)}
                </div>
                <div className="text-xs text-gray-400">
                  Tersebar pada {projects.length} proyek terdaftar
                </div>
              </div>

              <div
                className={`flex h-[125px] flex-col justify-between rounded-2xl p-5 shadow-md ${
                  loadingPortfolio && !portfolio
                    ? 'border border-gray-100 bg-white text-gray-500'
                    : ewTone.cardBg
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[10px] font-medium uppercase tracking-wider ${
                      loadingPortfolio && !portfolio ? 'text-gray-400' : ewTone.cardSubtext
                    }`}
                  >
                    Peringatan Dini
                  </span>
                  {!(loadingPortfolio && !portfolio) && (
                    <span className={`h-2.5 w-2.5 rounded-full ring-2 ${ewTone.dot}`} />
                  )}
                </div>
                {loadingPortfolio && !portfolio ? (
                  <>
                    <div className="h-7 w-32 animate-pulse rounded-lg bg-slate-200" />
                    <div className="h-3.5 w-44 animate-pulse rounded bg-slate-100" />
                  </>
                ) : (
                  <>
                    <div className="text-2xl font-bold tracking-tight">
                      {portfolioStatus === 'Aman'
                        ? 'Aman'
                        : portfolioStatus === 'Waspada'
                          ? 'Perlu Perhatian'
                          : 'Kondisi Kritis'}
                    </div>
                    <div className={`text-xs ${ewTone.cardSubtext}`}>
                      {portfolio?.ringkasan.proyek_berisiko
                        ? `${portfolio.ringkasan.proyek_berisiko} proyek berpotensi terlambat`
                        : '0 proyek berisiko • Semua aman sesuai Kurva S'}
                    </div>
                  </>
                )}
              </div>

              <div className="flex h-[125px] flex-col justify-between rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <div className="text-[10px] font-medium uppercase tracking-wider text-gray-400">
                  Antrean Review Keuangan
                </div>
                <div className="text-2xl font-bold tracking-tight text-gray-900">
                  {diajukanList.length} pengajuan
                </div>
                <div>
                  <span
                    className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                      daruratCount > 0
                        ? 'bg-rose-600 text-white'
                        : 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {daruratCount > 0
                      ? `${daruratCount} pengajuan sifat darurat`
                      : 'Tidak ada antrean darurat'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                Review Harga &amp; Vendor Pengajuan Material
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { key: 'Diajukan', label: `Perlu Review (${diajukanList.length})` },
                    { key: 'Menunggu Direktur', label: `Menunggu Direktur (${menungguDirekturCount})` },
                    { key: 'Perlu Revisi', label: `Perlu Revisi (${revisiCount})` },
                    { key: 'Selesai', label: 'Selesai' },
                    { key: 'Semua', label: 'Semua' },
                  ] as const
                ).map((tab) => (
                  <motion.button
                    key={tab.key}
                    type="button"
                    whileHover={isDesktop ? { y: -1, scale: 1.03 } : undefined}
                    whileTap={isDesktop ? { scale: 0.95 } : undefined}
                    transition={DESKTOP_BUTTON_SPRING}
                    onClick={() => setFilterTab(tab.key)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                      filterTab === tab.key
                        ? 'bg-gray-900 text-white shadow-sm'
                        : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    {tab.label}
                  </motion.button>
                ))}
              </div>
            </div>

            <div>
              {displayedList.length === 0 ? (
                <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center text-xs text-gray-400 shadow-sm">
                  Tidak ada pengajuan material pada filter ini.
                </div>
              ) : (
                <>
                  <div className="space-y-3 md:hidden">
                    {displayedList.map((item) => (
                      <MobileEntityCard
                        key={item.id_request}
                        onClick={() => onSelectPengajuan(item.id_request)}
                        leading={
                          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#245EDF] text-[10px] font-bold text-white">
                            {item.no_request.slice(-4)}
                          </div>
                        }
                        title={item.proyek?.nama_proyek || `Proyek #${item.id_proyek}`}
                        subtitle={
                          <span className="inline-flex items-center gap-1.5">
                            <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span>
                              {item.no_request} • {item.pengaju?.nama || '—'}
                            </span>
                          </span>
                        }
                        meta={
                          <span className="inline-flex items-center gap-1 font-mono font-semibold text-slate-700">
                            <Banknote className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span>
                              {item.total_estimasi !== null
                                ? formatRupiah(item.total_estimasi)
                                : 'Perlu diisi Keuangan'}
                            </span>
                          </span>
                        }
                        trailing={
                          <>
                            <StatusIndicator {...getMaterialApprovalProps(item.status_approval)} size="xs" />
                            <ChevronRight className="h-4 w-4 text-gray-400" />
                          </>
                        }
                        footer={
                          <>
                            <StatusIndicator
                              label={item.sifat_pengajuan}
                              tone={item.sifat_pengajuan === 'Darurat' ? 'danger' : 'info'}
                              size="xs"
                            />
                            {item.melebihi_rab && item.status_approval !== 'Selesai' && (
                              <StatusIndicator label="Melebihi RAB" tone="danger" size="xs" />
                            )}
                            <span className="inline-flex items-center gap-1 text-slate-500">
                              <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <span>{formatTanggal(item.tanggal_butuh ?? item.tanggal_pengajuan)}</span>
                            </span>
                          </>
                        }
                      />
                    ))}
                  </div>

                  <div className="hidden overflow-x-auto px-0.5 pb-1 md:block">
                    <table className="pantera-card-table min-w-[760px]">
                      <thead>
                        <tr>
                          <th className="px-4 pl-6">No. Request</th>
                          <th className="px-4">Proyek / Dinas</th>
                          <th className="px-4">Pengaju</th>
                          <th className="px-4">Sifat</th>
                          <th className="px-4">Status</th>
                          <th className="px-4">Total Harga</th>
                          <th className="px-4">Tgl Butuh</th>
                          <th className="w-12 pl-2 pr-4"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {displayedList.map((item) => (
                          <tr
                            key={item.id_request}
                            onClick={() => onSelectPengajuan(item.id_request)}
                            className="group cursor-pointer text-xs text-gray-800"
                          >
                            <td className="py-3.5 px-4 pl-6 font-mono font-semibold text-[#245EDF]">
                              <div>{item.no_request}</div>
                              {item.melebihi_rab && item.status_approval !== 'Selesai' && (
                                <div className="mt-1">
                                  <StatusIndicator label="Melebihi RAB" tone="danger" size="xs" />
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-medium text-gray-900">
                                {item.proyek?.nama_proyek || `Proyek #${item.id_proyek}`}
                              </div>
                              <div className="text-[10px] text-gray-400">
                                {item.proyek?.dinas_pemberi_kerja}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-gray-600">{item.pengaju?.nama || '—'}</td>
                            <td className="py-3.5 px-4">
                              <StatusIndicator
                                label={item.sifat_pengajuan}
                                tone={item.sifat_pengajuan === 'Darurat' ? 'danger' : 'info'}
                                size="xs"
                              />
                            </td>
                            <td className="py-3.5 px-4">
                              <StatusIndicator {...getMaterialApprovalProps(item.status_approval)} size="xs" />
                            </td>
                            <td className="py-3.5 px-4 font-semibold text-gray-900">
                              {item.total_estimasi !== null
                                ? formatRupiah(item.total_estimasi)
                                : 'Perlu diisi Keuangan'}
                            </td>
                            <td className="py-3.5 px-4 text-gray-600">
                              {formatTanggal(item.tanggal_butuh ?? item.tanggal_pengajuan)}
                            </td>
                            <td className="py-3.5 pl-2 pr-5 text-right">
                              <ChevronRight className="inline-block h-4 w-4 text-gray-400 transition group-hover:text-[#245EDF]" />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

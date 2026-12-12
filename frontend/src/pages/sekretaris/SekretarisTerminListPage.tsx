import React, { useState } from 'react';
import { motion } from 'motion/react';
import { useQuery } from '@tanstack/react-query';
import {
  earlyWarningService,
  projectService,
  type EarlyWarningPortfolio,
  type EarlyWarningStatus,
  type ProjectListItem,
} from '../../services';
import { extractApiError } from '../../lib/api';
import { formatRupiah, formatTanggal } from '../../lib/formatters';
import { EarlyWarningStatusBadge } from '../../components/common/EarlyWarningVisuals';
import { getEarlyWarningTone } from '../../lib/earlyWarningTheme';
import { DESKTOP_BUTTON_SPRING, useIsDesktop } from '../../lib/motionPresets';
import { MobileEntityCard, SkeletonDashboard, StatusIndicator } from '../../components/ui';
import { getProjectStatusProps } from '../../lib/statusMaps';
import { AlertCircle, Building2, Calendar, ChevronRight, FileCheck2, Search } from 'lucide-react';

interface SekretarisTerminListPageProps {
  onSelectProyek: (idProyek: number) => void;
}

export const SekretarisTerminListPage: React.FC<SekretarisTerminListPageProps> = ({
  onSelectProyek,
}) => {
  const isDesktop = useIsDesktop();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<
    'Semua' | 'Menunggu Keuangan' | EarlyWarningStatus
  >('Semua');

  const {
    data: projects = [],
    isLoading: loadingProj,
    error: errProj,
  } = useQuery<ProjectListItem[]>({
    queryKey: ['projects', 'keuangan-termin-list'],
    queryFn: () => projectService.getProjects(),
  });

  const { data: portfolio = null, isLoading: loadingEw } = useQuery<EarlyWarningPortfolio>({
    queryKey: ['early-warning', 'portfolio'],
    queryFn: () => earlyWarningService.getPortfolio(),
  });

  const ewByProject = new Map(
    (portfolio?.proyek ?? []).map((item) => [item.id_proyek, item])
  );

  const enriched = projects.map((proj) => {
    const isClosed = proj.status_proyek === 'Selesai' || proj.status_proyek === 'Dibatalkan';
    const ew = ewByProject.get(proj.id_proyek);
    const status: EarlyWarningStatus = isClosed ? 'Aman' : (ew?.status ?? 'Aman');
    const menungguKeuangan =
      !isClosed && (proj.status_proyek === 'Menunggu Data Keuangan' || proj.siap_keuangan === false);
    return {
      ...proj,
      isClosed,
      menungguKeuangan,
      ewStatus: status,
      estimasiTelat: isClosed ? 0 : (ew?.estimasi_hari_terlambat ?? 0),
      estimasiKerugian: isClosed ? 0 : (ew?.estimasi_kerugian ?? 0),
    };
  });

  const menungguKeuanganCount = enriched.filter((p) => p.menungguKeuangan).length;

  const filteredList = enriched.filter((item) => {
    const q = searchTerm.toLowerCase();
    const matchSearch =
      item.nama_proyek.toLowerCase().includes(q) ||
      item.dinas_pemberi_kerja.toLowerCase().includes(q) ||
      item.kode_proyek.toLowerCase().includes(q);
    const matchStatus =
      selectedStatus === 'Semua'
        ? true
        : selectedStatus === 'Menunggu Keuangan'
          ? item.menungguKeuangan
          : !item.isClosed && item.ewStatus === selectedStatus;
    return matchSearch && matchStatus;
  });

  const activeEnriched = enriched.filter((p) => !p.isClosed);
  const hasKritis = activeEnriched.some((p) => p.ewStatus === 'Kritis');
  const hasWaspada = activeEnriched.some((p) => p.ewStatus === 'Waspada');
  const summaryStatus: EarlyWarningStatus = hasKritis
    ? 'Kritis'
    : hasWaspada
      ? 'Waspada'
      : 'Aman';
  const summaryTone = getEarlyWarningTone(summaryStatus);

  const loading = loadingProj || loadingEw;
  const errorMsg = errProj ? extractApiError(errProj, 'Gagal memuat portofolio proyek.') : null;

  return (
    <div className="space-y-6">
      <h1 className="text-xl sm:text-2xl font-bold text-[#245EDF] tracking-tight">
        Pemantauan Proyek &amp; Termin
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
              Ringkasan Portofolio
            </div>

            <div className="grid max-w-3xl grid-cols-1 gap-5 md:grid-cols-2">
              <div className="flex h-[125px] flex-col justify-between rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
                <div className="text-[10px] font-medium uppercase tracking-wider text-gray-400">
                  Total Proyek Terdaftar
                </div>
                <div className="text-3xl font-bold tracking-tight text-gray-900">
                  {projects.length} Proyek
                </div>
              </div>

              <div
                className={`flex h-[125px] flex-col justify-between rounded-2xl p-6 shadow-md ${summaryTone.cardBg}`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[10px] font-medium uppercase tracking-wider ${summaryTone.cardSubtext}`}
                  >
                    Proyek Dengan Estimasi Keterlambatan
                  </span>
                  <span className={`h-2.5 w-2.5 rounded-full ring-2 ${summaryTone.dot}`} />
                </div>
                <div>
                  <div className="text-3xl font-bold tracking-tight">
                    {portfolio?.ringkasan.proyek_berisiko ?? 0} Proyek
                  </div>
                  <div className={`mt-0.5 text-xs ${summaryTone.cardSubtext}`}>
                    {(portfolio?.ringkasan.proyek_berisiko ?? 0) === 0
                      ? 'Semua proyek aman sesuai Kurva S'
                      : `Potensi dampak kas: ${formatRupiah(
                          portfolio?.ringkasan.total_estimasi_kerugian ?? 0
                        )}`}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Filter and Search Bar */}
          <div className="flex flex-col gap-3 border-b border-gray-200 pb-0 pt-2 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex w-full items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-0.5 shadow-sm sm:mb-2 sm:w-72">
              <Search className="h-4 w-4 shrink-0 text-gray-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari kode, dinas, atau judul..."
                className="min-h-[42px] w-full flex-1 bg-white py-2 text-sm text-gray-800 placeholder-gray-400 focus:outline-none"
              />
            </div>

            <div
              role="tablist"
              aria-label="Filter status pemantauan proyek"
              className="-mb-px flex items-center gap-4 overflow-x-auto overflow-y-hidden px-1 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-5"
            >
              {(['Semua', 'Menunggu Keuangan', 'Aman', 'Waspada', 'Kritis'] as const).map((st) => {
                const isActive = selectedStatus === st;
                return (
                  <motion.button
                    key={st}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    whileHover={isDesktop ? { scale: 1.02 } : undefined}
                    whileTap={isDesktop ? { scale: 0.96 } : undefined}
                    transition={DESKTOP_BUTTON_SPRING}
                    onClick={() => setSelectedStatus(st)}
                    className={`shrink-0 whitespace-nowrap border-b-2 pb-2.5 pt-1 text-xs font-semibold transition ${
                      isActive
                        ? 'border-[#245EDF] text-[#245EDF]'
                        : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-800'
                    }`}
                  >
                    {st === 'Menunggu Keuangan' && menungguKeuanganCount > 0
                      ? `${st} (${menungguKeuanganCount})`
                      : st}
                  </motion.button>
                );
              })}
            </div>
          </div>

          {menungguKeuanganCount > 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Terdapat <strong>{menungguKeuanganCount} proyek baru</strong> dari Project Manager
                yang menunggu kelengkapan Nilai Kontrak, Pagu RAB, dan Termin. Klik baris proyek
                untuk mengisi data keuangan.
              </span>
            </div>
          )}

          <div>
            {filteredList.length === 0 ? (
              <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center text-xs text-gray-400 shadow-sm">
                Tidak ada proyek yang sesuai filter.
              </div>
            ) : (
              <>
                <div className="space-y-3 md:hidden">
                  {filteredList.map((item) => (
                    <MobileEntityCard
                      key={item.id_proyek}
                      onClick={() => onSelectProyek(item.id_proyek)}
                      leading={
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#245EDF] text-[10px] font-bold text-white">
                          {item.kode_proyek.slice(0, 4)}
                        </div>
                      }
                      title={item.nama_proyek}
                      subtitle={
                        <span className="inline-flex items-center gap-1.5">
                          <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>
                            {item.kode_proyek} • {item.dinas_pemberi_kerja}
                          </span>
                        </span>
                      }
                      meta={
                        <span className="inline-flex items-center gap-1">
                          <FileCheck2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>
                            {item.menungguKeuangan
                              ? 'Menunggu Data Keuangan'
                              : item.posisi_termin_berjalan
                                ? `Termin ${item.posisi_termin_berjalan.nomor_termin} (${item.posisi_termin_berjalan.status_penagihan})`
                                : 'Selesai'}
                          </span>
                        </span>
                      }
                      trailing={
                        <>
                          {item.isClosed ? (
                            <StatusIndicator {...getProjectStatusProps(item.status_proyek)} size="xs" />
                          ) : (
                            <EarlyWarningStatusBadge status={item.ewStatus} />
                          )}
                          <ChevronRight className="h-4 w-4 text-gray-400" />
                        </>
                      }
                      footer={
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>Tenggat: {formatTanggal(item.posisi_termin_berjalan?.tenggat_waktu)}</span>
                        </span>
                      }
                    />
                  ))}
                </div>

                <div className="hidden overflow-x-auto px-0.5 pb-1 md:block">
                  <table className="pantera-card-table min-w-[740px]">
                    <thead>
                      <tr>
                        <th className="px-4 pl-6">Kode</th>
                        <th className="px-4">Dinas Pemberi Kerja</th>
                        <th className="px-4">Nama Proyek</th>
                        <th className="px-4">Termin Berjalan</th>
                        <th className="px-4">Tenggat</th>
                        <th className="px-4">Early Warning</th>
                        <th className="w-12 pl-2 pr-4"></th>
                      </tr>
                    </thead>
                    <tbody className="text-xs text-gray-800">
                      {filteredList.map((item) => (
                        <tr
                          key={item.id_proyek}
                          data-tour="keuangan-buka-proyek"
                          onClick={() => onSelectProyek(item.id_proyek)}
                          className="group cursor-pointer"
                        >

                          <td className="py-3.5 px-4 pl-6 font-mono font-bold text-[#245EDF]">
                            {item.kode_proyek}
                          </td>
                          <td className="py-3.5 px-4">{item.dinas_pemberi_kerja}</td>
                          <td className="py-3.5 px-4 font-medium text-gray-900">
                            {item.nama_proyek}
                          </td>
                          <td className="py-3.5 px-4 text-gray-700">
                            {item.menungguKeuangan ? (
                              <StatusIndicator
                                label="Menunggu Data Keuangan"
                                tone="warning"
                                size="xs"
                              />
                            ) : item.posisi_termin_berjalan ? (
                              `Termin ${item.posisi_termin_berjalan.nomor_termin} (${item.posisi_termin_berjalan.status_penagihan})`
                            ) : (
                              <StatusIndicator label="Selesai" tone="success" size="xs" />
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-gray-700">
                            {formatTanggal(item.posisi_termin_berjalan?.tenggat_waktu)}
                          </td>
                          <td className="py-3.5 px-4">
                            {item.isClosed ? (
                              <StatusIndicator {...getProjectStatusProps(item.status_proyek)} size="xs" />
                            ) : (
                              <EarlyWarningStatusBadge status={item.ewStatus} />
                            )}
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
        </>
      )}
    </div>
  );
};

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  kendalaService,
  progressService,
  terminService,
  type KendalaLapangan,
  type ProgresFisik,
  type TerminListItem,
} from '../../services';
import { formatRupiahCompact, formatTanggal } from '../../lib/formatters';
import { SkeletonTable, StatusIndicator } from '../ui';
import { getTerminStatusProps } from '../../lib/statusMaps';
import { FeedPhotoCollage } from './MultiPhotoPicker';
import { normalizeFotoPaths } from '../../lib/mediaHelpers';
import {
  Activity,
  AlertTriangle,
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  FileCheck2,
  User,
} from 'lucide-react';

interface ProjectMonitoringPanelProps {
  proyekId: number;
}

/**
 * Panel pemantauan eksekutif 1 halaman bersih tanpa card bertumpuk:
 * 1 strip KPI terpadu, daftar datar Termin & SP2D, serta 2 kolom Riwayat Progres & Kendala.
 */
export const ProjectMonitoringPanel: React.FC<ProjectMonitoringPanelProps> = ({ proyekId }) => {
  const { data: progressList = [], isLoading: loadingProg } = useQuery<ProgresFisik[]>({
    queryKey: ['progress', 'list', proyekId],
    queryFn: () => progressService.list(proyekId),
  });

  const { data: kendalaList = [], isLoading: loadingKendala } = useQuery<KendalaLapangan[]>({
    queryKey: ['kendala', 'list', proyekId],
    queryFn: () => kendalaService.list(proyekId),
  });

  const { data: terminList = [], isLoading: loadingTermin } = useQuery<TerminListItem[]>({
    queryKey: ['termin', 'list', proyekId],
    queryFn: () => terminService.listByProject(proyekId),
  });

  const latestProgress = progressList[0] ?? null;
  const currentPercent = latestProgress ? Number(latestProgress.persentase_realisasi) : 0;

  const sp2dCairCount = terminList.filter((t) => t.status_penagihan === 'SP2D cair').length;
  const totalNilaiCair = terminList
    .filter((t) => t.status_penagihan === 'SP2D cair')
    .reduce((sum, t) => sum + Number(t.nilai_tagihan || 0), 0);

  const activeKendala = kendalaList.filter((k) => k.status_penanganan === 'Aktif');
  const totalDelayDays = activeKendala.reduce(
    (sum, k) => sum + Number(k.estimasi_hari_tertunda || 0),
    0
  );

  return (
    <div data-tour="project-monitoring-panel" className="space-y-6 text-sm">
      {/* 1. Strip Ringkasan Terpadu (1 container dengan pemisah tipis, bukan 4 card terpisah) */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="p-4 sm:px-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Realisasi Fisik</span>
            <Activity className="h-4 w-4 text-[#245EDF]" />
          </div>
          <div className="mt-1 text-xl font-bold text-slate-900">{currentPercent}%</div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-[#245EDF] transition-all"
              style={{ width: `${Math.min(100, Math.max(0, currentPercent))}%` }}
            />
          </div>
        </div>

        <div className="p-4 sm:px-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Termin &amp; SP2D</span>
            <Banknote className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1 text-xl font-bold text-slate-900">
            {sp2dCairCount} / {terminList.length} Cair
          </div>
          <div className="mt-0.5 text-xs font-medium text-slate-700">
            Cair: {formatRupiahCompact(totalNilaiCair)}
          </div>
        </div>

        <div className="p-4 sm:px-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Kendala Lapangan</span>
            <AlertTriangle
              className={`h-4 w-4 ${activeKendala.length > 0 ? 'text-amber-500' : 'text-emerald-600'}`}
            />
          </div>
          <div className="mt-1 text-xl font-bold text-slate-900">
            {activeKendala.length > 0 ? `${activeKendala.length} Aktif` : 'Terkendali'}
          </div>
          <div className="mt-0.5 text-xs font-medium text-slate-700">
            {activeKendala.length > 0
              ? `Tertunda: ${totalDelayDays} hari`
              : `${kendalaList.length} riwayat selesai`}
          </div>
        </div>

        <div className="p-4 sm:px-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Laporan Masuk</span>
            <FileCheck2 className="h-4 w-4 text-[#245EDF]" />
          </div>
          <div className="mt-1 text-xl font-bold text-slate-900">{progressList.length} Progres</div>
          <div className="mt-0.5 text-xs font-medium text-slate-700">
            {latestProgress
              ? `Terakhir ${formatTanggal(latestProgress.tanggal_lapor)}`
              : 'Belum ada laporan'}
          </div>
        </div>
      </div>

      {/* 2. Daftar Termin & SP2D (baris datar dalam 1 container) */}
      <section className="rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3.5 text-sm font-bold text-slate-900">
          <Banknote className="h-4 w-4 text-emerald-600" />
          <span>Termin &amp; SP2D ({terminList.length})</span>
        </div>

        {loadingTermin ? (
          <div className="p-5">
            <SkeletonTable rows={2} cols={3} />
          </div>
        ) : terminList.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-600">
            Belum ada jadwal termin terdaftar pada proyek ini.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {terminList.map((t) => (
              <div
                key={t.id_termin}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-sm font-bold text-slate-900">
                      Termin {t.nomor_termin} ({t.target_persentase}%)
                    </span>
                    <StatusIndicator {...getTerminStatusProps(t.status_penagihan)} size="xs" />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-[#245EDF]" />
                      <span>Tenggat: {formatTanggal(t.tenggat_waktu)}</span>
                    </span>
                    <span>
                      Berkas: {t.checklist.terverifikasi}/{t.checklist.total}
                    </span>
                    {t.nomor_sp2d && (
                      <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                        SP2D: {t.nomor_sp2d}
                        {t.tanggal_cair ? ` (${formatTanggal(t.tanggal_cair)})` : ''}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-base font-bold text-slate-900">
                  {formatRupiahCompact(t.nilai_tagihan)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. Progres Fisik & Kendala Lapangan (2 kolom datar dalam 1 container masing-masing) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3.5 text-sm font-bold text-slate-900">
            <Activity className="h-4 w-4 text-[#245EDF]" />
            <span>Riwayat Progres Fisik ({progressList.length})</span>
          </div>

          {loadingProg ? (
            <div className="p-5">
              <SkeletonTable rows={3} cols={2} />
            </div>
          ) : progressList.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-600">
              Belum ada laporan progres fisik yang diunggah Project Manager.
            </div>
          ) : (
            <div className="max-h-[480px] divide-y divide-slate-100 overflow-y-auto scrollbar-thin">
              {progressList.map((prog) => {
                const photos = normalizeFotoPaths(prog);
                return (
                  <article key={prog.id_progres} className="space-y-2.5 p-4 sm:px-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#245EDF] px-2.5 py-0.5 text-xs font-bold text-white">
                          {prog.persentase_realisasi}%
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-800">
                          <User className="h-3.5 w-3.5 text-[#245EDF]" />
                          <span>{prog.pelapor?.nama ?? 'Project Manager'}</span>
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs text-slate-600">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        <span>{formatTanggal(prog.tanggal_lapor)}</span>
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-800 sm:text-sm">
                      {prog.deskripsi_pekerjaan}
                    </p>

                    {photos.length > 0 && (
                      <div className="overflow-hidden rounded-xl border border-slate-200">
                        <FeedPhotoCollage
                          paths={photos}
                          altPrefix={`Foto Progres ${prog.persentase_realisasi}%`}
                        />
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3.5 text-sm font-bold text-slate-900">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <span>Riwayat Kendala Lapangan ({kendalaList.length})</span>
          </div>

          {loadingKendala ? (
            <div className="p-5">
              <SkeletonTable rows={3} cols={2} />
            </div>
          ) : kendalaList.length === 0 ? (
            <div className="p-6 text-center text-xs text-emerald-800">
              <div className="text-sm font-bold">Tidak Ada Kendala Dilaporkan</div>
              <p className="mt-1">
                Belum ada hambatan operasional yang tercatat pada proyek ini.
              </p>
            </div>
          ) : (
            <div className="max-h-[480px] divide-y divide-slate-100 overflow-y-auto scrollbar-thin">
              {kendalaList.map((k) => {
                const photos = normalizeFotoPaths(k);
                const isAktif = k.status_penanganan === 'Aktif';
                return (
                  <article key={k.id_kendala} className="space-y-2.5 p-4 sm:px-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-bold text-slate-900 sm:text-sm">
                          {k.judul_kendala || k.kategori_kendala}
                        </h4>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5 text-[#245EDF]" />
                            <span>{formatTanggal(k.tanggal_kejadian)}</span>
                          </span>
                          {k.penanggung_jawab && (
                            <span className="inline-flex items-center gap-1">
                              <User className="h-3.5 w-3.5 text-[#245EDF]" />
                              <span>{k.penanggung_jawab}</span>
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-amber-600" />
                            <span>
                              {k.tingkat_keparahan} ({k.estimasi_hari_tertunda} hari)
                            </span>
                          </span>
                        </div>
                      </div>
                      <StatusIndicator
                        label={k.status_penanganan}
                        tone={isAktif ? 'warning' : 'success'}
                        size="xs"
                      />
                    </div>

                    <p className="text-xs leading-relaxed text-slate-800 sm:text-sm">
                      {k.deskripsi_kendala}
                    </p>

                    {photos.length > 0 && (
                      <div className="overflow-hidden rounded-xl border border-slate-200">
                        <FeedPhotoCollage
                          paths={photos}
                          altPrefix={`Foto Kendala ${k.kategori_kendala}`}
                        />
                      </div>
                    )}

                    {!isAktif && k.catatan_penyelesaian && (
                      <div className="flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        <div>
                          <span className="font-bold">
                            Solusi ({formatTanggal(k.tanggal_resolved)}):
                          </span>{' '}
                          {k.catatan_penyelesaian}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

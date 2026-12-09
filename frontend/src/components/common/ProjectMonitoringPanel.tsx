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
import { PhotoThumbnailGrid } from './MultiPhotoPicker';
import { normalizeFotoPaths } from '../../lib/mediaHelpers';
import { Activity, AlertTriangle, Banknote, CheckCircle2, Info } from 'lucide-react';

interface ProjectMonitoringPanelProps {
  proyekId: number;
}

/**
 * Panel pemantauan Progres Fisik, Riwayat Kendala Lapangan (multi-foto), & Status Termin/SP2D
 * yang dipakai bersama oleh Keuangan dan Direktur agar tidak ada blind-spot.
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

  return (
    <div className="space-y-5 text-xs">
      {/* Penjelasan peran Progres & Kendala vs Termin agar tidak rancu (A4) */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-blue-100 bg-blue-50/60 p-3.5 text-slate-700">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#245EDF]" />
        <div className="space-y-0.5 text-[11px] leading-relaxed">
          <strong className="text-gray-900">Keterkaitan Data Lapangan &amp; Termin:</strong>
          <p>
            <strong>Progres Fisik</strong> menggerakkan Kurva S realisasi proyek, sedangkan{' '}
            <strong>Kendala Lapangan</strong> memicu peringatan keterlambatan &amp; estimasi risiko kas
            pada <em>Early Warning</em>. Kelengkapan penagihan termin tetap mengikuti verifikasi{' '}
            <em>Berkas Checklist</em>.
          </p>
        </div>
      </div>

      {/* Ringkasan Status Termin & SP2D agar Direktur & Keuangan melihat status pencairan */}
      <div className="space-y-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
          <div className="flex items-center gap-2 font-bold text-gray-900">
            <Banknote className="h-4 w-4 text-emerald-600" />
            <span>Status Penagihan Termin &amp; SP2D ({terminList.length})</span>
          </div>
        </div>

        {loadingTermin ? (
          <SkeletonTable rows={2} cols={3} />
        ) : terminList.length === 0 ? (
          <div className="rounded-xl border border-gray-100 bg-slate-50 p-4 text-center text-gray-400">
            Belum ada jadwal termin terdaftar pada proyek ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {terminList.map((t) => (
              <div
                key={t.id_termin}
                className="flex flex-col justify-between gap-2 rounded-2xl border border-gray-100 bg-slate-50/80 p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-bold text-gray-900">
                    Termin {t.nomor_termin} ({t.target_persentase}%)
                  </span>
                  <StatusIndicator {...getTerminStatusProps(t.status_penagihan)} size="xs" />
                </div>
                <div className="font-mono text-sm font-bold text-gray-900">
                  {formatRupiahCompact(t.nilai_tagihan)}
                </div>
                <div className="text-[11px] text-gray-500">
                  Tenggat: {formatTanggal(t.tenggat_waktu)} • Berkas {t.checklist.terverifikasi}/
                  {t.checklist.total}
                </div>
                {t.nomor_sp2d && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-800">
                    SP2D: {t.nomor_sp2d}
                    {t.tanggal_cair ? ` (${formatTanggal(t.tanggal_cair)})` : ''}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Kolom 1: Riwayat Progres Fisik + Multi-Foto */}
        <div className="space-y-3 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
            <div className="flex items-center gap-2 font-bold text-gray-900">
              <Activity className="h-4 w-4 text-[#245EDF]" />
              <span>Riwayat Progres Fisik ({progressList.length})</span>
            </div>
          </div>

          {loadingProg ? (
            <SkeletonTable rows={3} cols={2} />
          ) : progressList.length === 0 ? (
            <div className="rounded-xl border border-gray-100 bg-slate-50 p-6 text-center text-gray-400">
              Belum ada laporan progres fisik yang diunggah Project Manager.
            </div>
          ) : (
            <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1 scrollbar-thin">
              {progressList.map((prog) => {
                const photos = normalizeFotoPaths(prog);
                return (
                  <div
                    key={prog.id_progres}
                    className="space-y-2.5 rounded-2xl border border-gray-100 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-[#245EDF] px-2.5 py-0.5 font-bold text-white">
                        {prog.persentase_realisasi}%
                      </span>
                      <span className="text-[11px] text-gray-500">
                        {formatTanggal(prog.tanggal_lapor)} • {prog.pelapor?.nama ?? 'Lapangan'}
                      </span>
                    </div>

                    <p className="leading-relaxed text-gray-800">{prog.deskripsi_pekerjaan}</p>

                    <PhotoThumbnailGrid
                      paths={photos}
                      altPrefix={`Foto Progres ${prog.persentase_realisasi}%`}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Kolom 2: Riwayat Kendala (Aktif & Resolved) + Multi-Foto */}
        <div className="space-y-3 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
            <div className="flex items-center gap-2 font-bold text-gray-900">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              <span>Riwayat Kendala Lapangan ({kendalaList.length})</span>
            </div>
          </div>

          {loadingKendala ? (
            <SkeletonTable rows={3} cols={2} />
          ) : kendalaList.length === 0 ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-800">
              <div className="font-bold">Tidak Ada Kendala Dilaporkan</div>
              <p className="mt-0.5 text-[11px]">
                Belum ada hambatan operasional yang tercatat pada proyek ini.
              </p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1 scrollbar-thin">
              {kendalaList.map((k) => {
                const photos = normalizeFotoPaths(k);
                const isAktif = k.status_penanganan === 'Aktif';
                return (
                  <div
                    key={k.id_kendala}
                    className={`space-y-2 rounded-2xl border p-3.5 ${
                      isAktif
                        ? 'border-amber-200 bg-amber-50/60'
                        : 'border-gray-200 bg-slate-50/70'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-gray-900">
                        {k.judul_kendala || k.kategori_kendala}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          isAktif
                            ? 'bg-amber-400 text-amber-950'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {!isAktif && <CheckCircle2 className="h-3 w-3" />}
                        <span>{k.status_penanganan}</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1 text-[11px] text-gray-600">
                      <div>
                        <span className="text-gray-400">Tingkat Keparahan:</span>{' '}
                        <strong>{k.tingkat_keparahan}</strong> ({k.estimasi_hari_tertunda} hari)
                      </div>
                      <div>
                        <span className="text-gray-400">Tanggal:</span>{' '}
                        {formatTanggal(k.tanggal_kejadian)}
                      </div>
                      {k.penanggung_jawab && (
                        <div className="col-span-2">
                          <span className="text-gray-400">Penanggung Jawab:</span>{' '}
                          {k.penanggung_jawab}
                        </div>
                      )}
                    </div>

                    <p className="leading-relaxed text-gray-800">{k.deskripsi_kendala}</p>

                    <PhotoThumbnailGrid
                      paths={photos}
                      altPrefix={`Foto Kendala ${k.kategori_kendala}`}
                    />

                    {!isAktif && k.catatan_penyelesaian && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] text-emerald-800">
                        <strong>Solusi ({formatTanggal(k.tanggal_resolved)}):</strong>{' '}
                        {k.catatan_penyelesaian}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

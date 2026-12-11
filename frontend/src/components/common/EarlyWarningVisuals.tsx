import React from 'react';
import { motion } from 'motion/react';
import type { EarlyWarningAnalysis, EarlyWarningStatus } from '../../types/api';
import { formatRupiah } from '../../lib/formatters';
import { DESKTOP_VIEW_SPRING, useIsDesktop } from '../../lib/motionPresets';
import { StatusIndicator } from '../ui/StatusIndicator';
import { CloudRain, Clock, TrendingUp, Wallet } from 'lucide-react';

export const EarlyWarningStatusBadge: React.FC<{ status: EarlyWarningStatus }> = ({ status }) => {
  const tone =
    status === 'Aman' ? 'success' : status === 'Waspada' ? 'warning' : 'danger';
  return <StatusIndicator label={status} tone={tone} size="xs" />;
};

interface EarlyWarningStatusBannerProps {
  analysis: EarlyWarningAnalysis;
}

function getStatusAccent(status: EarlyWarningStatus) {
  switch (status) {
    case 'Aman':
      return {
        borderLeft: 'border-l-emerald-600',
        dotBg: 'bg-emerald-600',
        statusText: 'text-emerald-700',
        barFill: 'bg-emerald-600',
        headline: 'Proyek Berjalan Sesuai Kurva S',
      };
    case 'Waspada':
      return {
        borderLeft: 'border-l-amber-500',
        dotBg: 'bg-amber-500',
        statusText: 'text-amber-700',
        barFill: 'bg-amber-500',
        headline: 'Potensi Keterlambatan Terdeteksi',
      };
    case 'Kritis':
      return {
        borderLeft: 'border-l-[#B91C1C]',
        dotBg: 'bg-[#B91C1C]',
        statusText: 'text-[#B91C1C]',
        barFill: 'bg-[#B91C1C]',
        headline: 'Risiko Tinggi Penundaan Termin',
      };
  }
}

export const EarlyWarningStatusBanner: React.FC<EarlyWarningStatusBannerProps> = ({
  analysis,
}) => {
  const isDesktop = useIsDesktop();
  const accent = getStatusAccent(analysis.status);
  const { status, termin_berjalan, progres, prediksi, faktor_penyebab, rekomendasi, cuaca } =
    analysis;

  const targetPersen = termin_berjalan?.target_persentase ?? 100;
  const realisasiPct = Math.min(100, Math.max(0, Number(progres.realisasi_terakhir || 0)));
  const hasDampakKas =
    prediksi.estimasi_kerugian !== undefined && prediksi.estimasi_kerugian !== null;

  const content = (
    <div data-tour="early-warning-banner"
      className={`rounded-2xl border border-slate-200 border-l-4 bg-white p-5 shadow-sm sm:p-6 ${accent.borderLeft}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${accent.dotBg}`} />
          <span className={accent.statusText}>{status}</span>
          <span className="text-slate-400">•</span>
          <span className="text-slate-600">Early Warning Proyek</span>
        </div>
        <EarlyWarningStatusBadge status={status} />
      </div>

      <div className="mt-2.5 space-y-1.5">
        <h3 className="text-base font-bold text-gray-900 sm:text-lg">{accent.headline}</h3>
        <p className="text-sm leading-relaxed text-gray-700">
          {rekomendasi?.teks ||
            (status === 'Aman'
              ? 'Progres fisik berada dalam batas aman. Pertahankan ritme pekerjaan dan lengkapi berkas termin sejak dini.'
              : 'Perlu tindak lanjut mitigasi progres dan kelengkapan berkas termin.')}
        </p>
      </div>

      <div
        className={`mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 ${
          hasDampakKas ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
        }`}
      >
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-gray-600">
            <TrendingUp className="h-3.5 w-3.5 text-[#245EDF]" />
            <span>
              {termin_berjalan
                ? `Realisasi (Termin ${termin_berjalan.nomor_termin})`
                : 'Realisasi Progres'}
            </span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-lg font-bold text-gray-900">{progres.realisasi_terakhir}%</span>
            {termin_berjalan && (
              <span className="text-xs font-medium text-gray-500">/ {targetPersen}%</span>
            )}
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${accent.barFill}`}
              style={{ width: `${realisasiPct}%` }}
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-gray-600">
            <Clock className="h-3.5 w-3.5 text-[#245EDF]" />
            <span>Estimasi Keterlambatan</span>
          </div>
          <div className={`text-lg font-bold ${accent.statusText}`}>
            {prediksi.estimasi_hari_terlambat > 0
              ? `+${prediksi.estimasi_hari_terlambat} hari`
              : '0 hari'}
          </div>
          <div className="text-xs text-gray-500">
            {prediksi.estimasi_hari_terlambat > 0 ? 'Risiko mundur jadwal' : 'Sesuai target'}
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-gray-600">
            <CloudRain className="h-3.5 w-3.5 text-[#245EDF]" />
            <span>Cuaca (7 Hari)</span>
          </div>
          <div className="text-lg font-bold text-gray-900">
            {cuaca?.tersedia ? `${cuaca.hari_hujan_ringan} ringan` : 'Tidak tersedia'}
          </div>
          <div className="text-xs text-gray-500">
            {cuaca?.tersedia ? `${cuaca.hari_hujan_lebat} hujan lebat • Open-Meteo` : 'Offline'}
          </div>
        </div>

        {hasDampakKas && (
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-600">
              <Wallet className="h-3.5 w-3.5 text-[#245EDF]" />
              <span>Estimasi Dampak Kas</span>
            </div>
            <div className="text-lg font-bold text-gray-900">
              {formatRupiah(prediksi.estimasi_kerugian as number)}
            </div>
            <div className="text-xs text-gray-500">Potensi tertahan termin</div>
          </div>
        )}
      </div>

      {faktor_penyebab.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
          {faktor_penyebab.map((f, idx) => (
            <span
              key={idx}
              className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-gray-700"
            >
              {f}
            </span>
          ))}
        </div>
      )}
    </div>
  );

  if (!isDesktop) {
    return content;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={DESKTOP_VIEW_SPRING}
    >
      {content}
    </motion.div>
  );
};

import React, { useId, useRef, useState } from 'react';
import { motion } from 'motion/react';
import type { EarlyWarningCuaca } from '../../types/contracts';
import { DESKTOP_SPRING, useIsDesktop } from '../../lib/motionPresets';
import { SkeletonWeather } from '../ui';
import { ChevronLeft, ChevronRight, MapPin } from 'lucide-react';

interface WeatherForecastWidgetProps {
  cuaca?: EarlyWarningCuaca | null;
  lokasi?: string | null;
  loading?: boolean;
}

type WeatherFilterMode = 'harian' | 'jam';
type WeatherSeverity = 'sunny' | 'partly-cloudy' | 'cloudy' | 'rain' | 'storm';

function classifyWeather(
  code: number,
  precipMm = 0
): { label: string; severity: WeatherSeverity } {
  if (precipMm >= 20 || code >= 80) {
    return { label: 'Hujan Lebat', severity: 'storm' };
  }
  if (precipMm >= 5 || code >= 51) {
    return { label: 'Hujan Ringan', severity: 'rain' };
  }
  if (code >= 3) {
    return { label: 'Berawan', severity: 'cloudy' };
  }
  if (code === 2) {
    return { label: 'Cerah Berawan', severity: 'partly-cloudy' };
  }
  return { label: 'Cerah', severity: 'sunny' };
}

function formatDayLabelId(isoDate: string, idx: number): {
  dayName: string;
  shortDate: string;
  topTag: string;
} {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(isoDate);
  const fullDayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const monthNames = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];

  const dayName = fullDayNames[d.getDay()] ?? 'Hari';
  const shortDate = `${d.getDate()} ${monthNames[d.getMonth()] ?? ''}`;
  const topTag = idx === 0 ? `Hari Ini • ${shortDate}` : shortDate;

  return { dayName, shortDate, topTag };
}

function getCardTheme(severity: WeatherSeverity): {
  peekBg: string;
  cardBg: string;
} {
  switch (severity) {
    case 'sunny':
    case 'partly-cloudy':
      return {
        peekBg: 'bg-[#3B82F6]',
        cardBg: 'bg-gradient-to-b from-[#49A5FA] via-[#3182F6] to-[#245EDF]',
      };
    case 'cloudy':
    case 'rain':
      return {
        peekBg: 'bg-[#2563EB]',
        cardBg: 'bg-gradient-to-b from-[#245EDF] via-[#1B4EC4] to-[#133B96]',
      };
    case 'storm':
      return {
        peekBg: 'bg-[#1D5B9B]',
        cardBg: 'bg-gradient-to-b from-[#1A518B] via-[#133E6D] to-[#0D2B4E]',
      };
  }
}

const WeatherArtwork: React.FC<{ severity: WeatherSeverity }> = ({ severity }) => {
  const uid = useId().replace(/:/g, '');
  const cloudGradId = `cloud-${uid}`;
  const sunGradId = `sun-${uid}`;
  const boltGradId = `bolt-${uid}`;

  return (
    <svg
      viewBox="0 0 120 88"
      className="h-20 w-28 drop-shadow-[0_10px_14px_rgba(15,23,42,0.22)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={cloudGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
          <stop offset="100%" stopColor="#DCEBFF" stopOpacity="0.78" />
        </linearGradient>
        <linearGradient id={sunGradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFE14D" />
          <stop offset="100%" stopColor="#FF8A00" />
        </linearGradient>
        <linearGradient id={boltGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#93C5FD" stopOpacity="0.45" />
        </linearGradient>
      </defs>

      {(severity === 'sunny' || severity === 'partly-cloudy') && (
        <circle
          cx={severity === 'sunny' ? 60 : 79}
          cy={severity === 'sunny' ? 42 : 28}
          r={severity === 'sunny' ? 22 : 15}
          fill={`url(#${sunGradId})`}
        />
      )}

      {severity !== 'sunny' && (
        <path
          d="M36 62h47a15 15 0 0 0 1.4-29.9A20 20 0 0 0 46 28a17 17 0 0 0-10 34Z"
          fill={`url(#${cloudGradId})`}
        />
      )}

      {severity === 'rain' && (
        <g stroke="#DCEBFF" strokeWidth="4.2" strokeLinecap="round" opacity="0.9">
          <line x1="42" y1="68" x2="42" y2="78" />
          <line x1="54" y1="68" x2="54" y2="83" />
          <line x1="66" y1="68" x2="66" y2="75" />
          <line x1="78" y1="68" x2="78" y2="81" />
        </g>
      )}

      {severity === 'storm' && (
        <polygon
          points="62,56 50,72 60,72 56,85 73,66 62,66"
          fill={`url(#${boltGradId})`}
        />
      )}
    </svg>
  );
};

interface StackedWeatherCardProps {
  temperature: number;
  primaryLabel: string;
  humidity: number;
  precipMm: number;
  kodeCuaca: number;
  compact?: boolean;
}

const StackedWeatherCard: React.FC<StackedWeatherCardProps> = ({
  temperature,
  primaryLabel,
  humidity,
  precipMm,
  kodeCuaca,
  compact = false,
}) => {
  const { label, severity } = classifyWeather(kodeCuaca, precipMm);
  const theme = getCardTheme(severity);

  return (
    <div
      className={`pointer-events-none select-none relative flex flex-col justify-between overflow-hidden text-white shadow-[0_12px_22px_-10px_rgba(36,94,223,0.42)] ${theme.cardBg} ${compact
          ? 'h-[214px] w-full rounded-[22px] px-2.5 py-3.5'
          : 'h-[238px] w-[172px] rounded-[26px] px-3.5 py-4'
        }`}
    >
      <div
        aria-hidden="true"
        className="absolute -bottom-24 left-1/2 h-52 w-52 -translate-x-1/2 rounded-full bg-white/[0.06]"
      />

      <div className="relative truncate text-center text-[10px] font-medium text-white/80">
        {label}
      </div>

      <div className="relative flex flex-col items-center text-center">
        <div className={compact ? 'scale-75 -my-2' : 'scale-90 -my-1'}>
          <WeatherArtwork severity={severity} />
        </div>
        <div
          className={`font-extrabold leading-none tracking-tight text-white ${compact ? 'text-[34px]' : 'text-[40px]'
            }`}
        >
          {temperature}°
        </div>
        <div
          className={`mt-1 font-semibold tracking-tight text-white/95 ${compact ? 'text-xs' : 'text-sm'
            }`}
        >
          {primaryLabel}
        </div>
      </div>

      <div className="relative grid grid-cols-2 gap-1 pt-1 text-center">
        <div>
          <div className="text-[9px] font-medium text-white/75">Kelembapan</div>
          <div className="mt-0.5 leading-none text-white">
            <span className={compact ? 'text-sm font-bold' : 'text-base font-bold'}>
              {humidity}
            </span>
            <span className="ml-0.5 text-[10px] font-medium text-white/85">%</span>
          </div>
        </div>
        <div>
          <div className="text-[9px] font-medium text-white/75">Hujan</div>
          <div className="mt-0.5 leading-none text-white">
            <span className={compact ? 'text-sm font-bold' : 'text-base font-bold'}>
              {precipMm}
            </span>
            <span className="ml-0.5 text-[10px] font-medium text-white/85">mm</span>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Widget informasi prakiraan cuaca berbasis data Open-Meteo backend.
 * Kartu cuaca bersifat non-klik (hanya baca); pengguna dapat mengganti filter Per Hari / Per Jam dan menggeser slider.
 */
export const WeatherForecastWidget: React.FC<WeatherForecastWidgetProps> = ({
  cuaca = null,
  lokasi = null,
  loading = false,
}) => {
  const [filterMode, setFilterMode] = useState<WeatherFilterMode>('harian');
  const sliderRef = useRef<HTMLDivElement | null>(null);
  const isDesktop = useIsDesktop();

  const weatherDays = cuaca?.harian ?? [];
  const hourlyToday = cuaca?.per_jam ?? [];
  const isAvailable = Boolean(cuaca?.tersedia) && weatherDays.length > 0;

  const slideBy = (direction: -1 | 1) => {
    const el = sliderRef.current;
    if (!el) return;
    const distance = Math.max(240, Math.round(el.clientWidth * 0.75));
    if (typeof el.scrollBy === 'function') {
      el.scrollBy({ left: direction * distance, behavior: 'smooth' });
    } else {
      el.scrollLeft += direction * distance;
    }
  };

  return (
    <section
      aria-label="Prakiraan Cuaca Lokasi Proyek"
      className="space-y-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="flex flex-col gap-3 border-b border-gray-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-bold text-gray-900">Prakiraan Cuaca Lokasi Proyek</h3>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-gray-600">
            <MapPin className="h-4 w-4 shrink-0 text-[#245EDF]" />
            <span>
              {lokasi ? lokasi : 'Lokasi proyek'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
          <div
            role="group"
            aria-label="Filter rentang prakiraan cuaca"
            className="inline-flex rounded-full border border-gray-200 bg-slate-50 p-1"
          >
            {(['harian', 'jam'] as const).map((mode) => {
              const active = filterMode === mode;
              const labelText = mode === 'harian' ? 'Per Hari' : 'Per Jam';
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilterMode(mode)}
                  aria-pressed={active}
                  className={`relative rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active ? 'text-white' : 'text-gray-700 hover:text-gray-900'
                  }`}
                >
                  {active &&
                    (isDesktop ? (
                      <motion.span
                        layoutId="weather-filter-pill"
                        transition={DESKTOP_SPRING}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full bg-[#245EDF] shadow-sm"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full bg-[#245EDF] shadow-sm"
                      />
                    ))}
                  <span className="relative z-10">{labelText}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {loading ? (
        <SkeletonWeather />
      ) : !isAvailable ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-gray-700">
          Prakiraan cuaca sedang tidak tersedia (offline) — Anda tetap dapat melanjutkan
          pelaporan lapangan.
        </div>
      ) : filterMode === 'harian' ? (
        <div className="relative flex items-center">
          <button
            type="button"
            aria-label="Geser prakiraan cuaca ke kiri"
            onClick={() => slideBy(-1)}
            className="absolute left-1 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-gray-200 bg-white/95 text-gray-700 shadow-md backdrop-blur-sm transition hover:border-[#245EDF] hover:text-[#245EDF] lg:hidden"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div
            ref={sliderRef}
            data-testid="weather-cards-slider"
            className="mx-auto flex w-full snap-x snap-mandatory gap-3.5 overflow-x-auto px-12 pb-2 scroll-smooth lg:grid lg:grid-cols-7 lg:gap-2.5 lg:overflow-visible lg:px-0 lg:pb-0"
          >
            {weatherDays.map((w, idx) => {
              const { dayName } = formatDayLabelId(w.tanggal, idx);
              return (
                <div
                  key={w.tanggal}
                  className="w-[172px] shrink-0 snap-center sm:snap-start lg:w-full"
                >
                  <StackedWeatherCard
                    compact
                    temperature={w.suhu_maks}
                    primaryLabel={idx === 0 ? 'Hari Ini' : dayName}
                    humidity={w.kelembapan}
                    precipMm={w.presipitasi_mm}
                    kodeCuaca={w.kode_cuaca}
                  />
                </div>
              );
            })}
          </div>

          <button
            type="button"
            aria-label="Geser prakiraan cuaca ke kanan"
            onClick={() => slideBy(1)}
            className="absolute right-1 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-gray-200 bg-white/95 text-gray-700 shadow-md backdrop-blur-sm transition hover:border-[#245EDF] hover:text-[#245EDF] lg:hidden"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      ) : hourlyToday.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-gray-700">
          Prakiraan per jam untuk hari ini belum tersedia.
        </div>
      ) : (
        <div className="relative flex items-center">
          <button
            type="button"
            aria-label="Geser prakiraan cuaca ke kiri"
            onClick={() => slideBy(-1)}
            className="absolute left-1 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-gray-200 bg-white/95 text-gray-700 shadow-md backdrop-blur-sm transition hover:border-[#245EDF] hover:text-[#245EDF] lg:-left-4"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div
            ref={sliderRef}
            data-testid="weather-cards-slider"
            className="mx-auto flex w-full snap-x snap-mandatory gap-3.5 overflow-x-auto px-12 pb-2 scroll-smooth lg:gap-2.5 lg:px-0"
          >
            {hourlyToday.map((slot) => (
              <div
                key={slot.waktu}
                className="w-[172px] shrink-0 snap-center sm:snap-start lg:w-[calc((100%-3.75rem)/7)]"
              >
                <StackedWeatherCard
                  compact
                  temperature={slot.suhu}
                  primaryLabel={slot.jam}
                  humidity={slot.kelembapan}
                  precipMm={slot.presipitasi_mm}
                  kodeCuaca={slot.kode_cuaca}
                />
              </div>
            ))}
          </div>

          <button
            type="button"
            aria-label="Geser prakiraan cuaca ke kanan"
            onClick={() => slideBy(1)}
            className="absolute right-1 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-gray-200 bg-white/95 text-gray-700 shadow-md backdrop-blur-sm transition hover:border-[#245EDF] hover:text-[#245EDF] lg:-right-4"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </section>
  );
};

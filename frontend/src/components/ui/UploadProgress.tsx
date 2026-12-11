import React from 'react';
import { formatBytesToMb } from '../../lib/fileValidation';

export interface UploadProgressState {
  loaded: number;
  total: number;
  remainingBytes: number;
  percent: number;
}

export function buildUploadProgress(loaded: number, total?: number): UploadProgressState {
  const safeTotal = total && total > 0 ? total : loaded;
  const safeLoaded = Math.min(loaded, safeTotal);
  const remainingBytes = Math.max(0, safeTotal - safeLoaded);
  const percent = safeTotal > 0 ? Math.min(100, Math.round((safeLoaded / safeTotal) * 100)) : 0;

  return {
    loaded: safeLoaded,
    total: safeTotal,
    remainingBytes,
    percent,
  };
}

interface UploadProgressBarProps {
  progress: UploadProgressState;
  fileName?: string;
}

export const UploadProgressBar: React.FC<UploadProgressBarProps> = ({ progress, fileName }) => {
  const isDoneSending = progress.percent >= 100;
  const statusText = isDoneSending
    ? `Terkirim ${formatBytesToMb(progress.total)} dari ${formatBytesToMb(progress.total)} — Memproses di server...`
    : `Mengunggah ${formatBytesToMb(progress.loaded)} dari ${formatBytesToMb(progress.total)} (sisa ${formatBytesToMb(progress.remainingBytes)})`;

  return (
    <div className="mt-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs">
      <div className="mb-1 flex items-center justify-between gap-2 text-slate-700">
        <span className="truncate font-semibold">
          {fileName ? `Mengunggah ${fileName}` : 'Sedang mengunggah berkas...'}
        </span>
        <span className="shrink-0 font-bold text-[#245EDF]">{progress.percent}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-blue-100">
        <div
          className="h-full rounded-full bg-[#245EDF] transition-all duration-150"
          style={{ width: `${progress.percent}%` }}
        />
      </div>
      <p className="mt-1 text-[11px] font-medium text-slate-600">{statusText}</p>
    </div>
  );
};

interface UploadPhotoProgressOverlayProps {
  progress: UploadProgressState;
}

export const UploadPhotoProgressOverlay: React.FC<UploadPhotoProgressOverlayProps> = ({ progress }) => {
  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (progress.percent / 100) * circumference;

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 px-2 text-center text-white backdrop-blur-sm">
      <div className="relative flex h-14 w-14 items-center justify-center">
        <svg className="h-14 w-14 -rotate-90" viewBox="0 0 48 48">
          <circle
            cx="24"
            cy="24"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.28)"
            strokeWidth="3.5"
          />
          <circle
            cx="24"
            cy="24"
            r={radius}
            fill="none"
            stroke="#ffffff"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="transition-all duration-150"
          />
        </svg>
        <span className="absolute text-[11px] font-bold text-white">{progress.percent}%</span>
      </div>
      <span className="mt-1 text-[10px] font-medium text-white/95">
        {progress.percent >= 100
          ? 'Menyimpan...'
          : `Sisa ${formatBytesToMb(progress.remainingBytes)} / ${formatBytesToMb(progress.total)}`}
      </span>
    </div>
  );
};

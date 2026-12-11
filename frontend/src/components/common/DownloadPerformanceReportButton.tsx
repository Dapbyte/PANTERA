import React, { useState } from 'react';
import { bankCreditService } from '../../services';
import { extractApiError } from '../../lib/api';
import { buildPerformanceReportXlsx } from '../../lib/xlsxExport';
import { useUiFeedback } from '../../context/uiFeedbackStore';
import { CheckCircle2, Download, Loader2 } from 'lucide-react';

interface DownloadPerformanceReportButtonProps {
  proyekId: number;
  kodeProyek?: string;
  label?: string;
  filePrefix?: string;
  variant?: 'pill' | 'block';
  className?: string;
  onError?: (message: string) => void;
}

interface ExportProgressState {
  percent: number;
  stage: 'downloading' | 'validating' | 'done';
  text: string;
}

/**
 * Komponen tombol unduh laporan performa proyek (.xlsx) reusable
 * dengan progres unduh hingga validasi berhasil.
 */
export const DownloadPerformanceReportButton: React.FC<DownloadPerformanceReportButtonProps> = ({
  proyekId,
  kodeProyek,
  label = 'Unduh Laporan Performa (.xlsx)',
  filePrefix = 'laporan-performa',
  variant = 'pill',
  className = '',
  onError,
}) => {
  const { showAutoPopup, showToast } = useUiFeedback();
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<ExportProgressState | null>(null);

  const handleClick = async () => {
    if (downloading) return;
    setDownloading(true);
    setProgress({ percent: 25, stage: 'downloading', text: 'Mengunduh data laporan...' });
    try {
      const report = await bankCreditService.getPerformanceReport(proyekId);
      setProgress({ percent: 75, stage: 'validating', text: 'Memvalidasi & menyusun .xlsx...' });

      const kode = kodeProyek || report.proyek_detail?.proyek?.kode_proyek || String(proyekId);
      const blob = buildPerformanceReportXlsx(report);

      if (blob.size <= 0) {
        throw new Error('Berkas Excel kosong.');
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${filePrefix}-${kode}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);

      setProgress({ percent: 100, stage: 'done', text: 'Validasi berhasil • .xlsx diunduh' });
      showAutoPopup({
        title: 'Laporan Performa Diunduh',
        message: `Laporan performa proyek ${kode} untuk bank (.xlsx) berhasil divalidasi dan diunduh.`,
        autoCloseSeconds: 10,
      });

      window.setTimeout(() => {
        setProgress(null);
      }, 3000);
    } catch (err: unknown) {
      setProgress(null);
      const msg = extractApiError(err, 'Gagal mengunduh laporan performa proyek.');
      if (onError) {
        onError(msg);
      } else {
        showToast({ type: 'error', message: msg });
      }
    } finally {
      setDownloading(false);
    }
  };

  const baseClass =
    variant === 'block'
      ? 'inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white py-2 px-3 text-xs font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-60'
      : 'inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 shadow-sm hover:bg-gray-100 disabled:opacity-60';

  return (
    <div className={variant === 'block' ? 'w-full space-y-2' : 'inline-flex flex-col gap-1.5'}>
      <button
        type="button"
        disabled={downloading}
        onClick={() => void handleClick()}
        className={`${baseClass} ${className}`}
      >
        {downloading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#245EDF]" />
        ) : progress?.stage === 'done' ? (
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
        ) : (
          <Download className="h-3.5 w-3.5 text-[#245EDF]" />
        )}
        <span>{downloading ? 'Mengunduh .xlsx…' : label}</span>
      </button>

      {progress && (
        <div className="w-full min-w-[200px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px]">
          <div className="mb-1 flex items-center justify-between gap-2 font-semibold">
            <span className={progress.stage === 'done' ? 'text-emerald-700' : 'text-slate-700'}>
              {progress.text}
            </span>
            <span className={progress.stage === 'done' ? 'text-emerald-700' : 'text-[#245EDF]'}>
              {progress.percent}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full rounded-full transition-all duration-200 ${
                progress.stage === 'done' ? 'bg-emerald-600' : 'bg-[#245EDF]'
              }`}
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
};

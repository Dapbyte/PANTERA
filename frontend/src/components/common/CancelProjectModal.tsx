import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { projectService } from '../../services';
import { extractApiError, extractApiFieldErrors } from '../../lib/api';
import { formatTanggal } from '../../lib/formatters';
import { useUiFeedback } from '../../context/uiFeedbackStore';
import { useRealtimeSync } from '../../context/realtimeSyncStore';
import { FieldError, MotionModal } from '../ui';
import { Ban, CheckCircle2, Lock, X } from 'lucide-react';

export interface CancelProjectTarget {
  idProyek: number;
  kodeProyek: string;
  namaProyek: string;
}

interface CancelProjectModalProps {
  target: CancelProjectTarget | null;
  onClose: () => void;
  onCancelled?: () => void;
}

export const CancelProjectModal: React.FC<CancelProjectModalProps> = ({
  target,
  onClose,
  onCancelled,
}) => {
  const queryClient = useQueryClient();
  const { showToast } = useUiFeedback();
  const { triggerSyncNow } = useRealtimeSync();

  const [alasan, setAlasan] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleClose = () => {
    if (submitting) return;
    setAlasan('');
    setError(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    const trimmed = alasan.trim();
    if (trimmed.length < 10) {
      setError('Alasan pembatalan wajib diisi minimal 10 karakter.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await projectService.markDibatalkan(target.idProyek, trimmed);
      showToast({
        type: 'success',
        message: `Proyek ${target.kodeProyek} berhasil ditandai Dibatalkan.`,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['project', target.idProyek] }),
        queryClient.invalidateQueries({ queryKey: ['early-warning'] }),
      ]);
      await triggerSyncNow();
      setAlasan('');
      onClose();
      onCancelled?.();
    } catch (err: unknown) {
      const fields = extractApiFieldErrors(err);
      setError(
        fields.alasan_pembatalan ||
          fields.status_proyek ||
          extractApiError(err, 'Gagal membatalkan proyek.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MotionModal
      open={target !== null}
      onClose={handleClose}
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
      className="w-full max-w-lg rounded-3xl bg-white p-6 text-sm shadow-2xl sm:p-8"
      ariaLabel="Batalkan Proyek"
    >
      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-4">
          <div>
            <h3 className="text-lg font-bold text-gray-900 sm:text-xl">Batalkan Proyek</h3>
            {target && (
              <p className="mt-1 text-xs text-gray-500">
                {target.kodeProyek} — {target.namaProyek}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Tutup modal batalkan proyek"
            onClick={handleClose}
            className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs text-rose-900">
          Gunakan tindakan ini bila proyek dihentikan atau dibatalkan sepihak oleh pemberi kerja.
          Proyek akan dikunci menjadi baca-saja dan pemantauan Early Warning otomatis dimatikan.
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-gray-700">
            Alasan Pembatalan / Penghentian Proyek (Wajib)
          </label>
          <textarea
            rows={4}
            value={alasan}
            onChange={(e) => {
              setAlasan(e.target.value);
              setError(null);
            }}
            placeholder="Misal: Pemberi kerja menerbitkan surat pembatalan kontrak sepihak nomor..."
            className={`w-full rounded-xl border p-3 text-xs focus:outline-none ${
              error
                ? 'border-rose-400 bg-rose-50/40'
                : 'border-gray-200 bg-slate-50 focus:border-[#245EDF] focus:bg-white'
            }`}
          />
          <FieldError message={error} />
        </div>

        <div className="flex justify-end gap-2 border-t border-gray-100 pt-2">
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className="rounded-full border border-gray-200 px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            <Ban className="h-3.5 w-3.5" />
            <span>{submitting ? 'Memproses…' : 'Konfirmasi Batalkan Proyek'}</span>
          </button>
        </div>
      </form>
    </MotionModal>
  );
};

interface ClosedProjectBannerProps {
  statusProyek?: string;
  alasanPembatalan?: string | null;
  dibatalkanOlehNama?: string | null;
  dibatalkanPada?: string | null;
}

export const ClosedProjectBanner: React.FC<ClosedProjectBannerProps> = ({
  statusProyek,
  alasanPembatalan,
  dibatalkanOlehNama,
  dibatalkanPada,
}) => {
  if (statusProyek === 'Dibatalkan') {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-xs text-rose-900">
        <Ban className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
        <div className="space-y-1">
          <div className="font-bold text-rose-800">
            Proyek Dibatalkan (Mode Baca-Saja)
          </div>
          {alasanPembatalan && <p className="leading-relaxed text-rose-900">{alasanPembatalan}</p>}
          <p className="text-[11px] text-rose-700">
            {dibatalkanOlehNama ? `Dibatalkan oleh ${dibatalkanOlehNama}` : 'Proyek telah dihentikan'}
            {dibatalkanPada ? ` pada ${formatTanggal(dibatalkanPada)}` : ''}. Seluruh input progres,
            kendala, material, dan penagihan dikunci serta pemantauan Early Warning dinonaktifkan.
          </p>
        </div>
      </div>
    );
  }

  if (statusProyek === 'Selesai') {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-3.5 text-xs text-blue-950">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#245EDF]" />
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 font-bold text-[#245EDF]">
            <span>Proyek Selesai</span>
            <Lock className="h-3.5 w-3.5" />
          </div>
          <p className="text-slate-700">
            Seluruh realisasi fisik dan pencairan termin telah tuntas. Proyek ini bersifat baca-saja
            dan tidak lagi dipantau oleh Early Warning.
          </p>
        </div>
      </div>
    );
  }

  return null;
};

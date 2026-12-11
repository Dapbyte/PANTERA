import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { projectService, type PmCandidate } from '../../services';
import { extractApiError } from '../../lib/api';
import { useUiFeedback } from '../../context/uiFeedbackStore';
import { useRealtimeSync } from '../../context/realtimeSyncStore';
import { CustomSelect, MotionModal } from '../ui';
import { X } from 'lucide-react';

export type AssignPmTarget =
  | {
      mode: 'single';
      idProyek: number;
      namaProyek: string;
      currentPmId?: number | null;
      currentPmName?: string | null;
    }
  | {
      mode: 'all';
      count: number;
      currentPmId: number;
      currentPmName: string;
    };

interface AssignPmModalProps {
  target: AssignPmTarget | null;
  onClose: () => void;
}

export const AssignPmModal: React.FC<AssignPmModalProps> = ({ target, onClose }) => {
  const queryClient = useQueryClient();
  const { showToast } = useUiFeedback();
  const { triggerSyncNow } = useRealtimeSync();

  const [selectedNewPmId, setSelectedNewPmId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (target) {
      setSelectedNewPmId(
        target.mode === 'single' && target.currentPmId ? String(target.currentPmId) : ''
      );
    } else {
      setSelectedNewPmId('');
    }
  }, [target]);

  const { data: pmCandidates = [] } = useQuery<PmCandidate[]>({
    queryKey: ['projects', 'pm-candidates'],
    queryFn: () => projectService.getPmCandidates(),
    enabled: Boolean(target),
  });

  if (!target) return null;

  const availableCandidates =
    target.mode === 'all'
      ? pmCandidates.filter((pm) => pm.id_pengguna !== target.currentPmId)
      : pmCandidates;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNewPmId) return;
    setSubmitting(true);
    try {
      if (target.mode === 'all') {
        const res = await projectService.assignAllPm(target.currentPmId, Number(selectedNewPmId));
        showToast({
          type: 'success',
          message: `Sebanyak ${res.count} proyek milik ${target.currentPmName} berhasil dialihkan.`,
        });
      } else {
        await projectService.assignPm(target.idProyek, Number(selectedNewPmId));
        showToast({
          type: 'success',
          message: `Proyek ${target.namaProyek} berhasil dialihkan.`,
        });
      }
      await queryClient.invalidateQueries({ queryKey: ['users'] });
      await queryClient.invalidateQueries({ queryKey: ['projects'] });
      await triggerSyncNow();
      onClose();
    } catch (err: unknown) {
      showToast({
        type: 'error',
        message: extractApiError(err, 'Gagal mengalihkan Project Manager.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MotionModal
      open
      onClose={onClose}
      backdropClassName="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      className="w-full max-w-xl rounded-3xl bg-white p-6 text-sm shadow-2xl sm:p-8"
      ariaLabel={
        target.mode === 'all'
          ? `Alihkan Semua Proyek (${target.count} proyek)`
          : 'Alihkan Project Manager'
      }
    >
      <form
        onSubmit={handleSubmit}
        className="space-y-5"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="min-w-0 pr-2">
            <h3 className="text-lg font-bold text-slate-900 sm:text-xl">
              {target.mode === 'all'
                ? `Alihkan Semua Proyek (${target.count} proyek)`
                : 'Alihkan Project Manager'}
            </h3>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {target.mode === 'all'
                ? `Seluruh proyek milik ${target.currentPmName}`
                : target.namaProyek}
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup alih PM"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-rose-50 hover:text-rose-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-slate-700">
          {target.mode === 'all' ? (
            <>
              Alihkan seluruh{' '}
              <span className="font-semibold text-slate-900">{target.count} proyek</span> dari{' '}
              <span className="font-semibold text-slate-900">{target.currentPmName}</span> ke
              Project Manager aktif lainnya:
            </>
          ) : target.currentPmName ? (
            <>
              Alihkan tanggung jawab proyek dari{' '}
              <span className="font-semibold text-slate-900">{target.currentPmName}</span> ke
              Project Manager aktif lainnya:
            </>
          ) : (
            <>
              Pilih akun Project Manager aktif yang bertanggung jawab mengelola{' '}
              <span className="font-semibold text-slate-900">{target.namaProyek}</span>.
            </>
          )}
        </p>

        <div>
          <label className="mb-1.5 block font-semibold text-slate-800">
            Project Manager Baru
          </label>
          <CustomSelect
            ariaLabel="Pilih Project Manager Baru"
            searchable
            value={selectedNewPmId}
            onChange={(val) => setSelectedNewPmId(val)}
            buttonClassName="min-h-[46px] !bg-white !text-sm border-slate-300"
            placeholder="Pilih Project Manager aktif..."
            options={availableCandidates.map((pm) => ({
              value: String(pm.id_pengguna),
              label: `${pm.nama} (${pm.email})`,
            }))}
          />
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-full border border-slate-200 bg-white px-5 py-2 font-semibold text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting || !selectedNewPmId}
            className="min-h-[44px] rounded-full bg-[#245EDF] px-6 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {submitting ? 'Menyimpan…' : 'Simpan Pengalihan'}
          </button>
        </div>
      </form>
    </MotionModal>
  );
};

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';

/**
 * Menyelaraskan cache React Query secara otomatis ketika status finansial proyek
 * berubah dari 'Menunggu Data Keuangan' menjadi 'Aktif' (siap_keuangan: true).
 */
export function useProyekStatusSync(
  idProyek: number | null | undefined,
  statusProyek?: string | null,
  siapKeuangan?: boolean
): void {
  const queryClient = useQueryClient();
  const prevReadyRef = useRef<{ id: number; ready: boolean } | null>(null);

  useEffect(() => {
    if (!idProyek) return;
    const isReady = Boolean(siapKeuangan) || statusProyek === 'Aktif';
    const prev = prevReadyRef.current;

    if (prev && prev.id === idProyek && !prev.ready && isReady) {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['project', idProyek] }),
        queryClient.invalidateQueries({ queryKey: ['material-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['termin'] }),
        queryClient.invalidateQueries({ queryKey: ['early-warning'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      ]);
    }

    prevReadyRef.current = { id: idProyek, ready: isReady };
  }, [idProyek, statusProyek, siapKeuangan, queryClient]);
}

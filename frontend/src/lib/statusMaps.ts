import type { StatusTone } from '../components/ui/StatusIndicator';

export interface StatusIndicatorMeta {
  label: string;
  tone: StatusTone;
}

export function getProjectStatusProps(status: string): StatusIndicatorMeta {
  switch (status) {
    case 'Aktif':
      return { label: status, tone: 'success' };
    case 'Menunggu Data Keuangan':
      return { label: status, tone: 'warning' };
    case 'Ditunda':
      return { label: status, tone: 'neutral' };
    case 'Selesai':
      return { label: status, tone: 'info' };
    case 'Dibatalkan':
      return { label: status, tone: 'danger' };
    default:
      return { label: status, tone: 'neutral' };
  }
}

export function getMaterialApprovalProps(status: string): StatusIndicatorMeta {
  switch (status) {
    case 'Selesai':
      return { label: status, tone: 'success' };
    case 'Menunggu Direktur':
      return { label: status, tone: 'info' };
    case 'Diajukan':
      return { label: status, tone: 'warning' };
    case 'Perlu Revisi':
      return { label: status, tone: 'danger' };
    default:
      return { label: status, tone: 'neutral' };
  }
}

export function getTerminStatusProps(status: string): StatusIndicatorMeta {
  switch (status) {
    case 'SP2D cair':
      return { label: status, tone: 'success' };
    case 'Siap serah':
      return { label: status, tone: 'warning' };
    case 'Diajukan ke Dinas':
      return { label: status, tone: 'info' };
    default:
      return { label: status, tone: 'neutral' };
  }
}

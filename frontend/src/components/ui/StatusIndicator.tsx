import React from 'react';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

interface StatusIndicatorProps {
  label: string;
  tone: StatusTone;
  size?: 'xs' | 'sm';
  className?: string;
}

const CIRCLE_BG: Record<StatusTone, string> = {
  success: 'bg-emerald-600',
  warning: 'bg-amber-500',
  danger: 'bg-[#B91C1C]',
  info: 'bg-[#245EDF]',
  neutral: 'bg-slate-400',
};

const LABEL_COLOR: Record<StatusTone, string> = {
  success: 'text-slate-800',
  warning: 'text-slate-800',
  danger: 'text-[#991B1B]',
  info: 'text-slate-800',
  neutral: 'text-slate-600',
};

export const StatusIndicator: React.FC<StatusIndicatorProps> = ({
  label,
  tone,
  size = 'sm',
  className = '',
}) => {
  const circleSize = size === 'xs' ? 'h-2.5 w-2.5' : 'h-3 w-3';
  const textSize = size === 'xs' ? 'text-xs' : 'text-sm';

  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap ${className}`}>
      <span
        aria-hidden="true"
        className={`inline-block ${circleSize} shrink-0 rounded-full ${CIRCLE_BG[tone]}`}
      />
      <span className={`${textSize} font-semibold ${LABEL_COLOR[tone]}`}>{label}</span>
    </span>
  );
};

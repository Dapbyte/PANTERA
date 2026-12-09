import React from 'react';

interface MobileEntityCardProps {
  leading?: React.ReactNode;
  title: React.ReactNode;
  topRight?: React.ReactNode;
  subtitle?: React.ReactNode;
  subtitleRight?: React.ReactNode;
  meta?: React.ReactNode;
  trailing?: React.ReactNode;
  footer?: React.ReactNode;
  onClick?: () => void;
  className?: string;
}

/**
 * Kartu mobile elevasi membulat (pill/soft-rounded) untuk menggantikan tabel horizontal pada layar kecil.
 */
export const MobileEntityCard: React.FC<MobileEntityCardProps> = ({
  leading,
  title,
  topRight,
  subtitle,
  subtitleRight,
  meta,
  trailing,
  footer,
  onClick,
  className = '',
}) => {
  const interactiveClasses = onClick
    ? 'cursor-pointer hover:border-blue-200 hover:shadow-[0_8px_24px_rgba(24,119,242,0.08)] active:scale-[0.99]'
    : '';

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`rounded-[26px] border border-slate-100/90 bg-white px-4 py-3.5 shadow-[0_6px_20px_rgba(15,23,42,0.05)] transition ${interactiveClasses} ${className}`}
    >
      {topRight ? (
        <>
          <div className="flex items-center gap-3.5">
            {leading && <div className="shrink-0">{leading}</div>}
            <div className="flex min-w-0 flex-1 items-center gap-x-2 text-sm font-bold leading-snug text-slate-900">
              {title}
            </div>
            <div className="-mr-2 shrink-0">{topRight}</div>
          </div>

          {(subtitle || subtitleRight || meta) && (
            <div className={`mt-1.5 space-y-1 text-left ${leading ? 'pl-[58px]' : ''}`}>
              {(subtitle || subtitleRight) && (
                <div className="flex items-start justify-between gap-3 text-xs font-medium text-slate-500">
                  <div className="min-w-0 flex-1">{subtitle}</div>
                  {subtitleRight && <div className="shrink-0">{subtitleRight}</div>}
                </div>
              )}

              {meta && (
                <div className="flex flex-col gap-1 pt-0.5 text-xs text-slate-600">{meta}</div>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="flex items-start gap-3.5">
          {leading && <div className="mt-0.5 shrink-0">{leading}</div>}

          <div className="min-w-0 flex-1 space-y-1 text-left">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold leading-snug text-slate-900">
              {title}
            </div>

            {(subtitle || subtitleRight) && (
              <div className="flex items-start justify-between gap-3 text-xs font-medium text-slate-500">
                <div className="min-w-0 flex-1">{subtitle}</div>
                {subtitleRight && <div className="shrink-0">{subtitleRight}</div>}
              </div>
            )}

            {meta && (
              <div className="flex flex-col gap-1 pt-0.5 text-xs text-slate-600">{meta}</div>
            )}
          </div>

          {trailing && <div className="flex shrink-0 items-center gap-1.5 self-center">{trailing}</div>}
        </div>
      )}

      {footer && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-slate-100 pt-2.5 text-xs">
          {footer}
        </div>
      )}
    </div>
  );
};

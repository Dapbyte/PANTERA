import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical } from 'lucide-react';

export interface ActionMenuItem {
  key: string;
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  variant?: 'default' | 'warning' | 'danger' | 'success';
  disabled?: boolean;
}

interface ActionMenuProps {
  items: ActionMenuItem[];
  ariaLabel?: string;
  align?: 'left' | 'right';
}

const VARIANT_CLASSES: Record<NonNullable<ActionMenuItem['variant']>, string> = {
  default: 'text-slate-700 hover:bg-slate-100 hover:text-slate-900',
  warning: 'text-amber-700 hover:bg-amber-50 hover:text-amber-800',
  danger: 'text-[#B91C1C] hover:bg-rose-50 hover:text-[#991B1B]',
  success: 'text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800',
};

export const ActionMenu: React.FC<ActionMenuProps> = ({
  items,
  ariaLabel = 'Buka menu aksi',
  align = 'right',
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const visibleItems = items.filter(Boolean);

  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const btn = triggerRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const menuWidth = 224;
      const estimatedHeight = Math.max(64, visibleItems.length * 48 + 16);
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUpward = spaceBelow < estimatedHeight + 12 && rect.top > estimatedHeight + 12;

      const rawLeft = align === 'right' ? rect.right - menuWidth : rect.left;
      const clampedLeft = Math.max(12, Math.min(rawLeft, window.innerWidth - menuWidth - 12));
      const top = openUpward
        ? Math.max(12, rect.top - estimatedHeight - 6)
        : Math.min(window.innerHeight - estimatedHeight - 12, rect.bottom + 6);

      setCoords({ top, left: clampedLeft });
    };

    updatePosition();

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleViewportChange = () => setOpen(false);

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [open, align, visibleItems.length]);

  if (visibleItems.length === 0) {
    return null;
  }

  return (
    <div
      className="inline-flex items-center justify-center"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={`inline-flex h-11 w-11 items-center justify-center rounded-full transition focus:outline-none focus:ring-2 focus:ring-[#245EDF]/30 ${
          open
            ? 'bg-blue-50 text-[#245EDF]'
            : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
        }`}
      >
        <MoreVertical className="h-5 w-5" />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ top: coords.top, left: coords.left }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-[90] w-56 rounded-2xl border border-slate-200/90 bg-white p-2 shadow-[0_16px_38px_rgba(15,23,42,0.18)]"
          >
            {visibleItems.map((item) => {
              const toneClass = VARIANT_CLASSES[item.variant ?? 'default'];
              return (
                <button
                  key={item.key}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (item.disabled) return;
                    setOpen(false);
                    item.onClick();
                  }}
                  className={`flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${toneClass}`}
                >
                  {item.icon && <span className="shrink-0">{item.icon}</span>}
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
};

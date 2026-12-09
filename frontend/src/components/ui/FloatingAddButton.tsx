import React from 'react';
import { Plus } from 'lucide-react';

interface FloatingAddButtonProps {
  label: string;
  onClick: () => void;
  ariaLabel?: string;
}

/**
 * Tombol tambah melayang di kanan bawah khusus mobile agar mudah dijangkau ibu jari.
 */
export const FloatingAddButton: React.FC<FloatingAddButtonProps> = ({
  label,
  onClick,
  ariaLabel,
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={ariaLabel ?? label}
    className="fixed bottom-20 right-4 z-40 inline-flex min-h-[52px] items-center gap-2 rounded-full bg-[#245EDF] px-5 py-3 text-sm font-semibold text-white shadow-[0_12px_28px_rgba(24,119,242,0.38)] transition hover:bg-blue-600 active:scale-95 md:hidden"
  >
    <Plus className="h-5 w-5 shrink-0" />
    <span>{label}</span>
  </button>
);

import React from 'react';
import { Search, X } from 'lucide-react';

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  clearAriaLabel?: string;
  rightSlot?: React.ReactNode;
  className?: string;
}

export const SearchInput: React.FC<SearchInputProps> = ({
  value,
  onChange,
  placeholder = 'Cari...',
  ariaLabel = 'Pencarian',
  clearAriaLabel = 'Hapus pencarian',
  rightSlot,
  className = '',
}) => (
  <div
    className={`flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-1.5 shadow-sm ${className}`}
  >
    <Search className="h-4 w-4 shrink-0 text-gray-400" />
    <input
      type="text"
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="min-h-[44px] w-full flex-1 bg-white py-2 text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none"
    />
    {value && (
      <button
        type="button"
        aria-label={clearAriaLabel}
        onClick={() => onChange('')}
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-gray-400 hover:bg-slate-100 hover:text-gray-700"
      >
        <X className="h-4 w-4" />
      </button>
    )}
    {rightSlot}
  </div>
);

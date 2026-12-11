import React from 'react';

interface PaginationBarProps {
  page: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
  className?: string;
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  page,
  totalPages,
  onPageChange,
  className = '',
}) => {
  const safeTotal = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotal);

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-slate-50/70 px-4 py-3 text-xs sm:text-sm ${className}`}
    >
      <span className="font-medium text-gray-700">
        Halaman {safePage} dari {safeTotal}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          className="min-h-[36px] rounded-full border border-gray-200 bg-white px-3.5 py-1 text-xs font-semibold text-gray-700 hover:border-[#245EDF] hover:text-[#245EDF] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Sebelumnya
        </button>
        {Array.from({ length: safeTotal }, (_, i) => i + 1).map((pageNum) => (
          <button
            key={pageNum}
            type="button"
            onClick={() => onPageChange(pageNum)}
            aria-current={pageNum === safePage ? 'page' : undefined}
            className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold transition ${
              pageNum === safePage
                ? 'bg-[#245EDF] text-white shadow-sm'
                : 'border border-gray-200 bg-white text-gray-700 hover:border-[#245EDF] hover:text-[#245EDF]'
            }`}
          >
            {pageNum}
          </button>
        ))}
        <button
          type="button"
          disabled={safePage >= safeTotal}
          onClick={() => onPageChange(Math.min(safeTotal, safePage + 1))}
          className="min-h-[36px] rounded-full border border-gray-200 bg-white px-3.5 py-1 text-xs font-semibold text-gray-700 hover:border-[#245EDF] hover:text-[#245EDF] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Berikutnya
        </button>
      </div>
    </div>
  );
};

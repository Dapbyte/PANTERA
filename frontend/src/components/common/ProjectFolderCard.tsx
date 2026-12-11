import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { Check, Palette, RotateCcw, X } from 'lucide-react';
import type { ProjectListItem } from '../../types/api';
import { formatTanggal } from '../../lib/formatters';
import { DESKTOP_FOLDER_SPRING, useIsDesktop } from '../../lib/motionPresets';
import {
  DEFAULT_FOLDER_COLOR,
  FOLDER_COLOR_PRESETS,
  getReadableFolderInk,
  mixFolderHex,
} from '../../lib/folderTheme';

interface ProjectFolderCardProps {
  project: ProjectListItem;
  fileCount: number;
  latestTanggal?: string | null;
  colorHex: string;
  isSelected: boolean;
  compact?: boolean;
  canEditColor?: boolean;
  slideLabel: string;
  onSelect: () => void;
  onChangeColor: (hex: string) => void;
  onResetColor: () => void;
}

export const ProjectFolderCard: React.FC<ProjectFolderCardProps> = ({
  project,
  fileCount,
  latestTanggal,
  colorHex,
  isSelected,
  compact = false,
  canEditColor = true,
  slideLabel,
  onSelect,
  onChangeColor,
  onResetColor,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const isDesktop = useIsDesktop();
  const [popoverCoords, setPopoverCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  const colorBtnRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const safeColor = /^#[0-9A-Fa-f]{6}$/.test(colorHex) ? colorHex : DEFAULT_FOLDER_COLOR;
  const tabColor = mixFolderHex(safeColor, [15, 23, 42], 0.22);
  const innerPocketColor = mixFolderHex(safeColor, [15, 23, 42], 0.34);
  const topHighlightColor = mixFolderHex(safeColor, [255, 255, 255], 0.14);
  const inkColor = getReadableFolderInk(safeColor);
  const isLightInk = inkColor === '#FFFFFF';
  const hasFiles = fileCount > 0;

  useEffect(() => {
    if (!pickerOpen) return;

    const updatePosition = () => {
      const btn = colorBtnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const width = 264;
      const height = 228;
      const rawLeft = rect.right - width;
      const clampedLeft = Math.max(12, Math.min(rawLeft, window.innerWidth - width - 12));
      const openUpward =
        window.innerHeight - rect.bottom < height + 12 && rect.top > height + 12;
      const top = openUpward
        ? Math.max(12, rect.top - height - 8)
        : Math.min(window.innerHeight - height - 12, rect.bottom + 8);
      setPopoverCoords({ top, left: clampedLeft });
    };

    updatePosition();

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (colorBtnRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      setPickerOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPickerOpen(false);
        colorBtnRef.current?.focus();
      }
    };

    const handleViewport = () => setPickerOpen(false);

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleViewport, true);
    window.addEventListener('resize', handleViewport);

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleViewport, true);
      window.removeEventListener('resize', handleViewport);
    };
  }, [pickerOpen]);

  const flapHeightClass = compact
    ? hasFiles
      ? 'h-[84px]'
      : isSelected
        ? 'h-[90px]'
        : 'h-[106px]'
    : hasFiles
      ? 'h-[118px]'
      : isSelected
        ? 'h-[126px]'
        : 'h-[150px]';

  const paletteTopClass = compact
    ? hasFiles
      ? 'top-[56px]'
      : isSelected
        ? 'top-[50px]'
        : 'top-[34px]'
    : hasFiles
      ? 'top-[70px]'
      : isSelected
        ? 'top-[62px]'
        : 'top-[38px]';

  return (
    <div
      role="group"
      aria-roledescription="slide"
      aria-label={slideLabel}
      className={compact ? 'w-[156px] shrink-0 snap-start' : 'w-[232px] shrink-0 snap-start sm:w-[248px]'}
    >
      <motion.div
        whileHover={isDesktop ? { y: -4, scale: 1.015 } : undefined}
        whileTap={isDesktop ? { scale: 0.98 } : undefined}
        transition={DESKTOP_FOLDER_SPRING}
        onHoverStart={() => setHovered(true)}
        onHoverEnd={() => setHovered(false)}
        className="group relative"
      >
        {/* Main clickable folder surface with fixed uniform height for empty & filled folders */}
        <div
          data-tour="arsip-folder-item"
          role="button"
          tabIndex={0}
          aria-pressed={isSelected}
          aria-label={`Folder ${project.nama_proyek}, ${
            hasFiles ? `${fileCount} berkas` : 'kosong'
          }`}
          title={project.nama_proyek}
          onClick={onSelect}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelect();
            }
          }}
          className={`relative cursor-pointer rounded-[22px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#245EDF] focus-visible:ring-offset-2 ${
            compact ? 'h-[132px]' : 'h-[178px]'
          }`}
        >
          {/* Top-left folder ear tab */}
          <div
            aria-hidden="true"
            style={{ backgroundColor: tabColor }}
            className={`absolute top-0 left-0 rounded-br-none shadow-xs ${
              compact ? 'h-4 w-16 rounded-t-[11px]' : 'h-5 w-20 sm:w-24 rounded-t-[13px]'
            }`}
          />

          {/* Full back plate */}
          <div
            aria-hidden="true"
            style={{ backgroundColor: tabColor }}
            className={`absolute inset-x-0 bottom-0 rounded-[20px] rounded-tl-none ${
              compact ? 'top-2.5' : 'top-3'
            }`}
          />

          {/* Darker inner pocket shadow cavity */}
          <div
            aria-hidden="true"
            style={{ backgroundColor: innerPocketColor }}
            className={`absolute inset-x-2 bottom-3 rounded-[16px] ${
              compact ? 'top-4' : 'top-5'
            }`}
          />

          {/* Conditional Paper Inside Pocket: ONLY when fileCount > 0 */}
          {hasFiles && (
            <motion.div
              aria-hidden="true"
              initial={false}
              animate={
                isDesktop
                  ? {
                      y: isSelected ? -12 : hovered ? -5 : 0,
                      scale: isSelected ? 1.03 : 1,
                    }
                  : { y: isSelected ? -8 : 0 }
              }
              transition={DESKTOP_FOLDER_SPRING}
              className={`absolute inset-x-3 ${
                compact ? 'top-[14px]' : 'top-[18px]'
              }`}
            >
              <div
                className={`mx-1.5 rounded-t-lg bg-white/80 shadow-xs ${
                  compact ? 'h-2' : 'h-2.5'
                }`}
              />
              <div
                className={`-mt-1 flex items-center justify-between gap-1.5 rounded-t-xl border border-slate-200/80 bg-white shadow-xs ${
                  compact ? 'px-2 py-1 text-[9px]' : 'px-3 py-2 text-[10px]'
                } font-semibold text-slate-600`}
              >
                <span className="truncate">
                  {latestTanggal ? formatTanggal(latestTanggal) : 'Ada berkas'}
                </span>
                <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 font-bold text-slate-700">
                  {fileCount}
                </span>
              </div>
            </motion.div>
          )}

          {/* Front Folder Flap (opens via perspective tilt when selected) */}
          <motion.div
            data-opened={isSelected ? 'true' : 'false'}
            initial={false}
            animate={
              isDesktop
                ? {
                    rotateX: isSelected ? -24 : hovered ? -8 : 0,
                    y: isSelected ? 2 : 0,
                  }
                : { rotateX: isSelected ? -16 : 0 }
            }
            transition={DESKTOP_FOLDER_SPRING}
            style={
              {
                '--folder-bg': safeColor,
                '--folder-ink': inkColor,
                transformPerspective: 800,
                transformOrigin: 'bottom center',
                background: `linear-gradient(155deg, ${topHighlightColor} 0%, ${safeColor} 58%, ${tabColor} 100%)`,
                boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 8px 20px rgba(15, 23, 42, 0.12)',
              } as React.CSSProperties
            }
            className={`pantera-folder-ink absolute inset-x-0 bottom-0 flex flex-col justify-end rounded-[20px] ${flapHeightClass} ${
              compact ? 'p-3' : 'p-4'
            }`}
          >
            <div className={compact ? 'min-w-0 pr-7' : 'min-w-0 pr-9'}>
              <h3
                className={`line-clamp-2 font-bold leading-snug tracking-tight ${
                  compact ? 'text-xs' : 'text-sm'
                }`}
              >
                {project.nama_proyek}
              </h3>
              <p
                className={`mt-1 font-medium ${compact ? 'text-[11px]' : 'text-xs'} ${
                  isLightInk ? 'text-white/85' : 'text-slate-900/75'
                }`}
              >
                {hasFiles ? `${fileCount} berkas` : 'Folder kosong'}
              </p>
            </div>
          </motion.div>
        </div>

        {/* Dedicated Color Customizer Button positioned cleanly inside front flap top-right */}
        {canEditColor && (
          <button
            ref={colorBtnRef}
            type="button"
            aria-label={`Ubah warna folder ${project.nama_proyek}`}
            aria-expanded={pickerOpen}
            aria-haspopup="dialog"
            onClick={(e) => {
              e.stopPropagation();
              setPickerOpen((prev) => !prev);
            }}
            style={{ color: inkColor }}
            className={`absolute right-2.5 z-10 inline-flex items-center justify-center rounded-full transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${paletteTopClass} ${
              compact ? 'h-8 w-8' : 'h-9 w-9'
            } ${
              isLightInk
                ? 'bg-white/15 hover:bg-white/25'
                : 'bg-slate-900/10 hover:bg-slate-900/20'
            }`}
            title="Sesuaikan warna folder"
          >
            <Palette className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
          </button>
        )}
      </motion.div>

      {canEditColor &&
        pickerOpen &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={`Pilih warna folder ${project.nama_proyek}`}
            style={{ top: popoverCoords.top, left: popoverCoords.left }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-[95] w-[264px] rounded-3xl border border-slate-200 bg-white p-4 shadow-[0_20px_50px_rgba(15,23,42,0.20)] space-y-3.5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div className="min-w-0 pr-2">
                <div className="text-xs font-bold text-slate-900">Warna Folder</div>
                <div className="truncate text-[11px] text-slate-500">{project.nama_proyek}</div>
              </div>
              <button
                type="button"
                aria-label="Tutup pemilih warna folder"
                onClick={() => setPickerOpen(false)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {FOLDER_COLOR_PRESETS.map((preset) => {
                const active = safeColor.toUpperCase() === preset.hex.toUpperCase();
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    aria-label={`Warna ${preset.name}`}
                    title={preset.name}
                    onClick={() => {
                      onChangeColor(preset.hex);
                      setPickerOpen(false);
                    }}
                    style={{ backgroundColor: preset.hex }}
                    className={`flex h-10 w-full items-center justify-center rounded-xl transition hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#245EDF] focus-visible:ring-offset-1 ${
                      active ? 'ring-2 ring-slate-900 ring-offset-2' : ''
                    }`}
                  >
                    {active && <Check className="h-4 w-4 text-white drop-shadow-xs" />}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                <input
                  type="color"
                  aria-label="Pilih warna kustom"
                  value={safeColor}
                  onChange={(e) => onChangeColor(e.target.value.toUpperCase())}
                  className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
                />
                <span>Kustom</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  onResetColor();
                  setPickerOpen(false);
                }}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-full px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Default</span>
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

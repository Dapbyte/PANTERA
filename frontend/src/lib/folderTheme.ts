export const DEFAULT_FOLDER_COLOR = '#245EDF';

export const FOLDER_COLOR_PRESETS: Array<{ name: string; hex: string }> = [
  { name: 'Biru Cobalt', hex: '#245EDF' },
  { name: 'Indigo', hex: '#4F46E5' },
  { name: 'Toska', hex: '#0D9488' },
  { name: 'Hijau Zamrud', hex: '#059669' },
  { name: 'Kuning Amber', hex: '#D97706' },
  { name: 'Merah Mawar', hex: '#E11D48' },
  { name: 'Ungu Violet', hex: '#7C3AED' },
  { name: 'Abu Slate', hex: '#475569' },
];

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const expanded =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => `${c}${c}`)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = Number.parseInt(expanded.slice(0, 2), 16);
  const g = Number.parseInt(expanded.slice(2, 4), 16);
  const b = Number.parseInt(expanded.slice(4, 6), 16);
  return [
    Number.isFinite(r) ? r : 37,
    Number.isFinite(g) ? g : 99,
    Number.isFinite(b) ? b : 235,
  ];
}

export function mixFolderHex(
  hex: string,
  target: [number, number, number],
  amount: number
): string {
  const [r, g, b] = parseHexRgb(hex);
  const clamped = Math.max(0, Math.min(1, amount));
  const mix = (c: number, t: number) =>
    Math.round(c + (t - c) * clamped)
      .toString(16)
      .padStart(2, '0');
  return `#${mix(r, target[0])}${mix(g, target[1])}${mix(b, target[2])}`;
}

export function getReadableFolderInk(hex: string): string {
  const [r, g, b] = parseHexRgb(hex);
  const linearize = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
  return lum > 0.36 ? '#0F172A' : '#FFFFFF';
}

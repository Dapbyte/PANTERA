export type RolePantera = 'Administrator' | 'Direktur' | 'Keuangan' | 'ProjectManager';

export const VALID_ROLES_PANTERA: readonly RolePantera[] = [
  'Administrator',
  'Direktur',
  'Keuangan',
  'ProjectManager',
] as const;

export const JENIS_ARSIP_KEUANGAN = [
  'Nota',
  'Kwitansi',
  'Invoice',
  'Bukti Pembayaran',
  'Faktur',
] as const;

export type JenisArsipKeuangan = (typeof JENIS_ARSIP_KEUANGAN)[number];

export interface ArchiveCategoriesResponse {
  baru: string[];
  lama: string[];
}

export interface CuacaHarianItem {
  tanggal: string;
  kode_cuaca: number;
  suhu_maks: number;
  kelembapan: number;
  presipitasi_mm: number;
}

export interface CuacaPerJamItem {
  waktu: string;
  jam: string;
  kode_cuaca: number;
  suhu: number;
  kelembapan: number;
  presipitasi_mm: number;
}

export interface EarlyWarningCuaca {
  tersedia: boolean;
  hari_hujan_ringan: number;
  hari_hujan_lebat: number;
  estimasi_hari_tertunda: number;
  harian: CuacaHarianItem[];
  per_jam?: CuacaPerJamItem[];
}

export interface ProyekBaseItem {
  id_proyek: number;
  id_pembuat?: number;
  kode_proyek: string;
  nama_proyek: string;
  dinas_pemberi_kerja: string;
  lokasi?: string | null;
  deskripsi?: string | null;
  tanggal_mulai: string;
  tanggal_selesai: string;
  status_proyek: string;
  siap_keuangan?: boolean;
  pembuat?: {
    id_pengguna: number;
    nama: string;
    email: string;
  } | null;
  progres_fisik_terakhir: {
    persentase_realisasi: number;
    tanggal_lapor: string | null;
  };
  created_at?: string | null;
}

export interface ProyekPmView extends ProyekBaseItem {
  posisi_termin_berjalan: {
    id_termin: number;
    nomor_termin: number;
    target_persentase: number;
    tenggat_waktu: string | null;
    status_penagihan: 'Belum siap' | 'Siap serah' | 'Diajukan ke Dinas' | 'SP2D cair';
  } | null;
}

export interface ProyekFinansialView extends ProyekBaseItem {
  nilai_kontrak: number | null;
  ringkasan_rab: {
    total_pagu: number;
    sisa_pagu: number;
    versi_rab: string;
  } | null;
  posisi_termin_berjalan: {
    id_termin: number;
    nomor_termin: number;
    target_persentase: number;
    nilai_tagihan: number;
    tenggat_waktu: string | null;
    status_penagihan: 'Belum siap' | 'Siap serah' | 'Diajukan ke Dinas' | 'SP2D cair';
  } | null;
}

export type ProyekItem = ProyekPmView | ProyekFinansialView;

export function isFinansialView(
  proyek: ProyekItem | Record<string, unknown> | null | undefined
): proyek is ProyekFinansialView {
  return Boolean(proyek && typeof proyek === 'object' && 'nilai_kontrak' in proyek);
}

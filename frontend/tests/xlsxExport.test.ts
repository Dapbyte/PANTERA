import { describe, it, expect } from 'vitest';
import { buildPerformanceReportXlsx } from '../src/lib/xlsxExport';
import type { PerformanceReport } from '../src/types/api';

describe('buildPerformanceReportXlsx', () => {
  it('generates a clean 4-sheet XLSX with Pagu RAB opening balance, LR formulas, and semantic credit status styles', async () => {
    const sampleReport = {
      generated_at: '2026-12-14T11:30:00+07:00',
      nama_direktur: 'Daniel Sipahutar',
      proyek_detail: {
        proyek: {
          id_proyek: 1,
          id_pembuat: 1,
          kode_proyek: 'PRJ-2026-001',
          nama_proyek: 'Pembangunan Gedung Kantor Dinas PU',
          dinas_pemberi_kerja: 'Dinas Pekerjaan Umum Provinsi Jawa Timur',
          nilai_kontrak: 1110000000,
          tanggal_mulai: '2026-01-10',
          tanggal_selesai: '2026-12-20',
          status_proyek: 'Aktif',
          rab: {
            id_rab: 1,
            id_proyek: 1,
            total_pagu: 900000000,
            sisa_pagu: 400000000,
            tanggal_ditetapkan: '2026-01-15',
            versi_rab: '1.0',
          },
          termin: [
            {
              id_termin: 1,
              id_proyek: 1,
              nomor_termin: 1,
              target_persentase: 30,
              nilai_tagihan: 333000000,
              tenggat_waktu: '2026-04-30',
              status_penagihan: 'SP2D cair',
              estimasi_kerugian: 0,
              tanggal_pengajuan: '2026-04-20',
              nomor_surat_serah: '001/BAST/2026',
              nomor_sp2d: 'SP2D/2026/001',
              tanggal_cair: '2026-04-28',
              catatan_koreksi_dinas: null,
            },
          ],
        },
        rekap_progres: {
          persentase_realisasi_terakhir: 45,
          total_laporan: 3,
          kendala_aktif: 0,
        },
        rekap_termin: {
          total_termin: 1,
          termin_cair: 1,
          total_tagihan_cair: 333000000,
          sisa_tagihan: 0,
        },
      },
      early_warning: {
        id_proyek: 1,
        kode_proyek: 'PRJ-2026-001',
        nama_proyek: 'Pembangunan Gedung Kantor Dinas PU',
        tanggal_evaluasi: '2026-12-14',
        status: 'Aman',
        termin_berjalan: null,
        progres: {
          realisasi_terakhir: 45,
          tanggal_lapor_terakhir: '2026-12-10',
          target_ekspektasi: 45,
          deviasi_poin: 0,
          gap_ke_target_termin: 0,
          laju_per_hari: 1,
        },
        prediksi: {
          hari_terlambat_progres: 0,
          hari_terlambat_kendala: 0,
          estimasi_hari_terlambat: 0,
          estimasi_kerugian: 0,
        },
        skor_kendala: 0,
        kendala_aktif: [],
        faktor_penyebab: [],
        kurva_s: { target: [], realisasi: [] },
        rekomendasi: { teks: 'Progres sesuai jadwal.', sumber: 'rule' },
      },
      riwayat_progres: [],
      riwayat_kendala: [],
      fasilitas_kredit: [
        {
          id_kredit: 1,
          id_proyek: 1,
          id_pencatat: 2,
          nama_bank: 'Bank DKI',
          nomor_fasilitas: 'KMK-DMP-001',
          plafon_kredit: 500000000,
          suku_bunga: 9.25,
          tenor_bulan: 12,
          tanggal_koordinasi: '2026-02-01',
          tanggal_jatuh_tempo_baru: '2027-02-01',
          status_koordinasi: 'Disetujui',
          catatan_kesepakatan: 'Disetujui sesuai SPK',
        },
        {
          id_kredit: 2,
          id_proyek: 1,
          id_pencatat: 2,
          nama_bank: 'Bank BRI',
          nomor_fasilitas: 'BRI-002',
          plafon_kredit: 200000000,
          suku_bunga: 10.5,
          tenor_bulan: 6,
          tanggal_koordinasi: '2026-02-10',
          tanggal_jatuh_tempo_baru: null,
          status_koordinasi: 'Ditolak',
          catatan_kesepakatan: 'Agunan tidak memenuhi syarat',
        },
      ],
      transaksi_pembelian: [
        {
          id_transaksi: 1,
          no_po: 'PO-2026-001',
          id_request: 1,
          id_proyek: 1,
          id_direktur: 1,
          id_arsip_ref: null,
          tanggal_po: '2026-05-05',
          total_nominal: 150000000,
          status_po: 'Selesai',
          catatan: 'Pengadaan beton K300',
        },
      ],
    } as unknown as PerformanceReport;

    const blob = buildPerformanceReportXlsx(sampleReport);
    expect(blob.size).toBeGreaterThan(2000);

    const rawText = await blob.text();
    expect(rawText).toContain('Laba Rugi Proyek');
    expect(rawText).toContain('Mutasi Kas &amp; Bank');
    expect(rawText).toContain('Jadwal Termin &amp; SP2D');
    expect(rawText).toContain('Fasilitas Kredit Bank');
    expect(rawText).toContain('PT. DJASIPA MITRA PERKASA');
    expect(rawText).toContain('SALDO AWAL (PAGU RAB)');
    expect(rawText).toContain('<v>900000000</v>');
    expect(rawText).toContain('ROUND(C14*11/111,0)');
    expect(rawText).toContain('ROUND((C14-C16)*0.0265,0)');
    expect(rawText).toContain('FFDCFCE7'); // Disetujui green fill
    expect(rawText).toContain('FFFEE2E2'); // Ditolak red fill
    expect(rawText).not.toContain('SUMBER DATA / CATATAN');
    expect(rawText).not.toContain('Acuan template');
    expect(rawText).not.toContain('Otomatis dari data Proyek');
  });
});

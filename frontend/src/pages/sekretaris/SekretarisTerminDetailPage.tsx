import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  billingService,
  earlyWarningService,
  projectService,
  terminService,
  type CreateTerminItemPayload,
  type EarlyWarningAnalysis,
  type ProjectDetailResponse,
  type TerminChecklistResponse,
  type TerminListItem,
} from '../../services';
import { extractApiError } from '../../lib/api';
import { formatRupiah, formatRupiahCompact, formatTanggal } from '../../lib/formatters';
import { useUrlParam } from '../../lib/urlState';
import { useProyekStatusSync } from '../../lib/useProyekStatusSync';
import { DownloadPerformanceReportButton } from '../../components/common/DownloadPerformanceReportButton';
import { DocumentPreviewModal } from '../../components/common/DocumentPreviewModal';
import { ProjectMonitoringPanel } from '../../components/common/ProjectMonitoringPanel';
import { ClosedProjectBanner } from '../../components/common/CancelProjectModal';
import { useUiFeedback } from '../../context/uiFeedbackStore';
import { useRealtimeSync } from '../../context/realtimeSyncStore';
import {
  EarlyWarningStatusBadge,
  EarlyWarningStatusBanner,
} from '../../components/common/EarlyWarningVisuals';
import {
  ActionMenu,
  BackButton,
  CurrencyInput,
  CustomCheckbox,
  FieldError,
  MobileEntityCard,
  NumberInput,
  SkeletonDashboard,
  StatusIndicator,
  WheelDatePicker,
  type ActionMenuItem,
} from '../../components/ui';
import { getProjectStatusProps, getTerminStatusProps } from '../../lib/statusMaps';
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Eye,
  FileCheck2,
  Lock,
  Phone,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

interface SekretarisTerminDetailPageProps {
  proyekId: number;
  onBack: () => void;
  onOpenBankCoordination: () => void;
}

export const SekretarisTerminDetailPage: React.FC<SekretarisTerminDetailPageProps> = ({
  proyekId,
  onBack,
  onOpenBankCoordination,
}) => {
  const queryClient = useQueryClient();
  const { prompt, showToast } = useUiFeedback();
  const { triggerSyncNow } = useRealtimeSync();

  const [rawTab, setRawTab] = useUrlParam('view');
  const activeTab: 'keuangan' | 'peringatan' | 'monitoring' | 'berkas' | 'penagihan' =
    rawTab === 'keuangan' ||
    rawTab === 'monitoring' ||
    rawTab === 'berkas' ||
    rawTab === 'penagihan'
      ? rawTab
      : 'peringatan';
  const setActiveTab = (
    next: 'keuangan' | 'peringatan' | 'monitoring' | 'berkas' | 'penagihan'
  ) => setRawTab(next === 'peringatan' ? null : next);
  const [userSelectedTerminId, setUserSelectedTerminId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [verifyingDocId, setVerifyingDocId] = useState<number | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{
    idTermin: number;
    idDokumen: number;
    title: string;
    subtitle: string;
    fileNameHint: string;
  } | null>(null);

  // Finance setup state (PUT /projects/{id}/keuangan)
  const [nilaiKontrak, setNilaiKontrak] = useState<number>(0);
  const [totalPagu, setTotalPagu] = useState<number>(0);
  const [terminSetupList, setTerminSetupList] = useState<CreateTerminItemPayload[]>([]);
  const [financeInitProjectId, setFinanceInitProjectId] = useState<number | null>(null);
  const [savingFinance, setSavingFinance] = useState(false);
  const [financeErr, setFinanceErr] = useState<string | null>(null);

  // Billing forms
  const [nomorSuratSerah, setNomorSuratSerah] = useState('');
  const [tanggalPengajuan, setTanggalPengajuan] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [nomorSp2d, setNomorSp2d] = useState('');
  const [tanggalCair, setTanggalCair] = useState(() => new Date().toISOString().slice(0, 10));
  const [catatanKoreksi, setCatatanKoreksi] = useState('');
  const [koreksiDocIds, setKoreksiDocIds] = useState<Record<number, string>>({});
  const [billingErrs, setBillingErrs] = useState<Record<string, string | undefined>>({});

  const { data: detail, isLoading: loadingDetail } = useQuery<ProjectDetailResponse>({
    queryKey: ['projects', 'detail', proyekId],
    queryFn: () => projectService.getProjectDetail(proyekId),
  });

  const { data: terminList = [], isLoading: loadingTermin } = useQuery<TerminListItem[]>({
    queryKey: ['termin', 'list', proyekId],
    queryFn: () => terminService.listByProject(proyekId),
  });

  const { data: ew, isLoading: loadingEw } = useQuery<EarlyWarningAnalysis>({
    queryKey: ['early-warning', 'project', proyekId],
    queryFn: () => earlyWarningService.getProjectAnalysis(proyekId),
  });

  const defaultTerminId =
    ew?.termin_berjalan?.id_termin ??
    terminList.find((t) => t.status_penagihan !== 'SP2D cair')?.id_termin ??
    terminList[0]?.id_termin ??
    null;

  const selectedTerminId = userSelectedTerminId ?? defaultTerminId;

  const { data: checklist = null } = useQuery<TerminChecklistResponse>({
    queryKey: ['termin', 'checklist', selectedTerminId],
    queryFn: () => terminService.getChecklist(selectedTerminId!),
    enabled: Boolean(selectedTerminId),
  });

  useProyekStatusSync(
    proyekId,
    detail?.proyek.status_proyek,
    detail?.proyek.siap_keuangan
  );

  const siapKeuangan = detail?.proyek
    ? Boolean(
        detail.proyek.siap_keuangan ??
          detail.proyek.status_proyek !== 'Menunggu Data Keuangan'
      )
    : true;

  useEffect(() => {
    if (!detail?.proyek || financeInitProjectId === detail.proyek.id_proyek) return;
    const p = detail.proyek;
    const kontrak = Number(p.nilai_kontrak ?? 0);
    const pagu = Number(p.rab?.total_pagu ?? 0);
    const existingTermins = p.termin ?? [];
    const timer = window.setTimeout(() => {
      setNilaiKontrak(kontrak);
      setTotalPagu(pagu);
      setTerminSetupList(
        existingTermins.length > 0
          ? existingTermins.map((t) => ({
              id_termin: t.id_termin,
              nomor_termin: t.nomor_termin,
              target_persentase: Number(t.target_persentase),
              nilai_tagihan: Number(t.nilai_tagihan ?? 0),
              tenggat_waktu: t.tenggat_waktu.slice(0, 10),
            }))
          : [
              {
                nomor_termin: 1,
                target_persentase: 100,
                nilai_tagihan: kontrak,
                tenggat_waktu: p.tanggal_selesai.slice(0, 10),
              },
            ]
      );
      setFinanceInitProjectId(p.id_proyek);
      if (p.status_proyek === 'Menunggu Data Keuangan' && !rawTab) {
        setRawTab('keuangan');
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [detail, financeInitProjectId, rawTab, setRawTab]);

  const sumSetupTagihan = terminSetupList.reduce(
    (acc, t) => acc + (Number(t.nilai_tagihan) || 0),
    0
  );
  const diffSetupTagihan = nilaiKontrak - sumSetupTagihan;
  const maxSetupPct =
    terminSetupList.length > 0
      ? Number(terminSetupList[terminSetupList.length - 1].target_persentase) || 0
      : 0;

  const handleSaveFinance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail?.proyek) return;
    if (nilaiKontrak <= 0 || totalPagu <= 0) {
      setFinanceErr('Nilai kontrak dan total pagu RAB harus lebih besar dari Rp 0.');
      return;
    }
    if (totalPagu > nilaiKontrak) {
      setFinanceErr('Total pagu RAB tidak boleh melebihi nilai kontrak.');
      return;
    }
    if (terminSetupList.length === 0 || Math.abs(diffSetupTagihan) > 0.01) {
      setFinanceErr('Akumulasi nilai tagihan termin harus sama dengan nilai kontrak.');
      return;
    }
    if (Math.abs(maxSetupPct - 100) > 0.01) {
      setFinanceErr('Persentase kumulatif termin terakhir harus mencapai 100%.');
      return;
    }

    setFinanceErr(null);
    setSavingFinance(true);
    try {
      await projectService.updateFinance(proyekId, {
        nilai_kontrak: nilaiKontrak,
        total_pagu: totalPagu,
        termin: terminSetupList,
      });
      await invalidateAll();
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
      setFinanceInitProjectId(null);
      showToast({
        type: 'success',
        message: 'Data keuangan proyek berhasil disimpan. Status proyek kini Aktif.',
      });
    } catch (err: unknown) {
      setFinanceErr(extractApiError(err, 'Gagal menyimpan data keuangan proyek.'));
    } finally {
      setSavingFinance(false);
    }
  };

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ['projects'] });
    await queryClient.invalidateQueries({ queryKey: ['termin'] });
    await queryClient.invalidateQueries({ queryKey: ['early-warning'] });
    await triggerSyncNow();
  };

  const handleVerifikasiDokumen = async (
    idTermin: number,
    idDokumen: number,
    approve: boolean,
    labelDokumen: string
  ) => {
    let catatanRevisi: string | undefined;
    if (!approve) {
      const reason = await prompt({
        title: 'Tolak & Minta Revisi Berkas',
        message: `Tuliskan alasan penolakan / koreksi untuk "${labelDokumen}" agar segera diperbaiki Project Manager:`,
        placeholder: 'Misal: Tanda tangan belum lengkap atau hasil scan buram',
        confirmLabel: 'Kembalikan ke Lapangan',
        required: true,
      });
      if (!reason) return;
      catatanRevisi = reason;
    }

    setVerifyingDocId(idDokumen);
    setUserSelectedTerminId(idTermin);
    setError(null);
    try {
      await terminService.verifikasiDokumen(idTermin, idDokumen, {
        status_verifikasi: approve,
        catatan_revisi: catatanRevisi,
      });
      showToast({
        type: 'success',
        message: approve
          ? `${labelDokumen} berhasil diverifikasi.`
          : `${labelDokumen} dikembalikan ke Lapangan untuk revisi.`,
      });
      await invalidateAll();
    } catch (err: unknown) {
      setError(extractApiError(err, 'Gagal memperbarui status verifikasi berkas termin.'));
    } finally {
      setVerifyingDocId(null);
    }
  };

  const handleDownloadDokumenTermin = async (
    idTermin: number,
    idDokumen: number,
    fileNameHint: string
  ) => {
    try {
      const { blob } = await terminService.fetchDokumenBlob(idTermin, idDokumen, true);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileNameHint || `dokumen-termin-${idDokumen}`;
      a.click();
      URL.revokeObjectURL(url);
      showToast({ type: 'success', message: 'Berkas dokumen termin berhasil diunduh.' });
    } catch (err: unknown) {
      showToast({
        type: 'error',
        message: extractApiError(err, 'Gagal mengunduh berkas dokumen termin.'),
      });
    }
  };

  const handleAjukan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTerminId) return;
    if (!nomorSuratSerah.trim()) {
      setBillingErrs({ nomorSuratSerah: 'Nomor surat penyerahan wajib diisi.' });
      return;
    }

    setBillingErrs({});
    setUserSelectedTerminId(selectedTerminId);
    setSubmitting(true);
    setError(null);
    try {
      await billingService.ajukan(selectedTerminId, {
        nomor_surat_serah: nomorSuratSerah.trim(),
        tanggal_pengajuan: tanggalPengajuan,
      });
      setNomorSuratSerah('');
      showToast({ type: 'success', message: 'Tagihan termin berhasil diajukan ke dinas.' });
      await invalidateAll();
    } catch (err: unknown) {
      setError(extractApiError(err, 'Gagal mengajukan tagihan termin ke dinas.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSp2d = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTerminId) return;
    if (!nomorSp2d.trim()) {
      setBillingErrs({ nomorSp2d: 'Nomor SP2D wajib diisi.' });
      return;
    }

    setBillingErrs({});
    setUserSelectedTerminId(selectedTerminId);
    setSubmitting(true);
    setError(null);
    try {
      await billingService.sp2d(selectedTerminId, {
        nomor_sp2d: nomorSp2d.trim(),
        tanggal_cair: tanggalCair,
      });
      setNomorSp2d('');
      showToast({ type: 'success', message: 'Pencairan SP2D berhasil dicatat!' });
      await invalidateAll();
    } catch (err: unknown) {
      setError(extractApiError(err, 'Gagal mencatat pencairan SP2D.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleKoreksi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTerminId) return;
    if (!catatanKoreksi.trim()) {
      setBillingErrs({ catatanKoreksi: 'Catatan koreksi dinas wajib diisi.' });
      return;
    }

    setBillingErrs({});
    setUserSelectedTerminId(selectedTerminId);
    setSubmitting(true);
    setError(null);
    try {
      const dokumenRevisi = Object.entries(koreksiDocIds)
        .filter(([, note]) => note.trim() !== '')
        .map(([idDok, note]) => ({
          id_dokumen: Number(idDok),
          catatan_revisi: note.trim(),
        }));

      await billingService.koreksi(selectedTerminId, {
        catatan_koreksi_dinas: catatanKoreksi.trim(),
        dokumen: dokumenRevisi.length > 0 ? dokumenRevisi : undefined,
      });
      setCatatanKoreksi('');
      setKoreksiDocIds({});
      showToast({ type: 'success', message: 'Catatan koreksi dinas berhasil disimpan.' });
      await invalidateAll();
    } catch (err: unknown) {
      setError(extractApiError(err, 'Gagal mencatat koreksi dinas.'));
    } finally {
      setSubmitting(false);
    }
  };

  if ((loadingDetail || loadingTermin || loadingEw) && !detail) {
    return <SkeletonDashboard />;
  }

  const selectedTermin = terminList.find((t) => t.id_termin === selectedTerminId) ?? terminList[0];

  const kurvaChartData = (() => {
    if (!ew) return [];
    const targetPoints =
      ew.kurva_s.target_proyek && ew.kurva_s.target_proyek.length > 0
        ? ew.kurva_s.target_proyek
        : ew.kurva_s.target;
    const map = new Map<string, { tanggal: string; target?: number; realisasi?: number }>();
    for (const pt of targetPoints) {
      if (!pt.tanggal) continue;
      map.set(pt.tanggal, { ...(map.get(pt.tanggal) ?? { tanggal: pt.tanggal }), target: pt.persentase });
    }
    for (const pt of ew.kurva_s.realisasi) {
      if (!pt.tanggal) continue;
      map.set(pt.tanggal, {
        ...(map.get(pt.tanggal) ?? { tanggal: pt.tanggal }),
        realisasi: pt.persentase,
      });
    }
    return Array.from(map.values()).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  })();

  const renderLockedKeuanganCard = (title: string, description: string) => (
    <div className="flex min-h-[44vh] flex-col items-center justify-center px-4 py-12 text-center">
      <Lock className="mb-4 h-16 w-16 text-slate-400" strokeWidth={1.75} />
      <h3 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">{title}</h3>
      <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-500 sm:text-sm">
        {description}
      </p>
      <button
        type="button"
        onClick={() => setActiveTab('keuangan')}
        className="mt-6 inline-flex min-h-[46px] w-full max-w-xs items-center justify-center rounded-full bg-[#245EDF] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 sm:w-auto"
      >
        <span>Lengkapi Keuangan Sekarang</span>
      </button>
    </div>
  );

  const isClosed =
    detail?.proyek.status_proyek === 'Selesai' || detail?.proyek.status_proyek === 'Dibatalkan';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BackButton onClick={onBack} title="Kembali ke Daftar Proyek" />
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#245EDF] tracking-tight">
              {detail?.proyek.kode_proyek} — {detail?.proyek.nama_proyek}
            </h1>
            <p className="text-xs text-gray-500">{detail?.proyek.dinas_pemberi_kerja}</p>
          </div>
        </div>
        {isClosed && detail?.proyek.status_proyek ? (
          <StatusIndicator {...getProjectStatusProps(detail.proyek.status_proyek)} size="xs" />
        ) : (
          ew && <EarlyWarningStatusBadge status={ew.status} />
        )}
      </div>

      <ClosedProjectBanner
        statusProyek={detail?.proyek.status_proyek}
        alasanPembatalan={detail?.proyek.alasan_pembatalan}
        dibatalkanOlehNama={detail?.proyek.dibatalkan_oleh_nama}
        dibatalkanPada={detail?.proyek.dibatalkan_pada}
      />

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Termin Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {terminList.map((t) => {
          const isSelected = selectedTermin?.id_termin === t.id_termin;
          return (
            <button
              key={t.id_termin}
              type="button"
              onClick={() => setUserSelectedTerminId(t.id_termin)}
              className={`flex h-[122px] flex-col justify-between rounded-2xl p-5 text-left transition ${
                isSelected
                  ? 'bg-[#245EDF] text-white shadow-md shadow-blue-500/20'
                  : 'border border-gray-100 bg-white text-gray-900 shadow-sm hover:border-blue-200'
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span
                  className={`text-xs font-semibold ${isSelected ? 'text-white' : 'text-gray-700'}`}
                >
                  Termin {t.nomor_termin} ({t.target_persentase}%)
                </span>
                <StatusIndicator
                  {...getTerminStatusProps(t.status_penagihan)}
                  size="xs"
                  className={isSelected ? '[&_span:last-child]:text-white' : ''}
                />
              </div>
              <div className="text-2xl font-bold tracking-tight">
                {formatRupiahCompact(t.nilai_tagihan)}
              </div>
              <div className={`text-xs ${isSelected ? 'text-white/80' : 'text-gray-400'}`}>
                Tenggat: {formatTanggal(t.tenggat_waktu)} • Berkas {t.checklist.terverifikasi}/
                {t.checklist.total}
              </div>
            </button>
          );
        })}
      </div>

      
      {/* Top Navbar Tabs dengan underline biru aktif (1.2 UI/UX) */}
      <div className="border-b border-gray-200">
        <div
          role="tablist"
          aria-label="Navigasi fitur pemantauan proyek"
          data-tour="keuangan-detail-tabs"
          className="-mb-px flex items-center gap-6 overflow-x-auto overflow-y-hidden px-1 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {(
            [
              { key: 'keuangan', label: siapKeuangan ? 'Kelola Keuangan' : 'Lengkapi Keuangan (!)' },
              { key: 'peringatan', label: 'Peringatan Dini' },
              { key: 'monitoring', label: 'Progres & Kendala' },
              { key: 'berkas', label: 'Berkas Checklist' },
              { key: 'penagihan', label: 'Penagihan & SP2D' },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                data-tour={`keuangan-detail-${tab.key}`}
                role="tab"
                aria-selected={isActive}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`shrink-0 whitespace-nowrap border-b-2 pb-3 pt-1 text-xs font-semibold transition ${
                  isActive
                    ? 'border-[#245EDF] text-[#245EDF]'
                    : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-800'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>


      {/* TAB 0: KELOLA / LENGKAPI DATA KEUANGAN PROYEK */}
      {activeTab === 'keuangan' && detail?.proyek && (
        <form
          data-tour="keuangan-form"
          onSubmit={handleSaveFinance}
          noValidate
          className="space-y-5 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-gray-900">
                Pengaturan Nilai Kontrak, Pagu RAB, &amp; Jadwal Termin
              </h2>
              <p className="text-xs text-gray-500">
                Setelah disimpan, proyek otomatis berstatus Aktif dan fitur material/termin dapat
                berjalan.
              </p>
            </div>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                siapKeuangan
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-700'
              }`}
            >
              {detail.proyek.status_proyek}
            </span>
          </div>

          {financeErr && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {financeErr}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">
                Nilai Kontrak (Rp)
              </label>
              <CurrencyInput
                ariaLabel="Nilai Kontrak Proyek"
                value={nilaiKontrak}
                onChange={(val) => {
                  setNilaiKontrak(val);
                  if (totalPagu === 0) setTotalPagu(Math.round(val * 0.9));
                  setTerminSetupList((prev) =>
                    prev.map((row, idx) => {
                      const prevPct =
                        idx === 0 ? 0 : Number(prev[idx - 1].target_persentase) || 0;
                      const deltaPct = Math.max(0, (Number(row.target_persentase) || 0) - prevPct);
                      return { ...row, nilai_tagihan: Math.round((val * deltaPct) / 100) };
                    })
                  );
                }}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">
                Total Pagu RAB (Rp)
              </label>
              <CurrencyInput
                ariaLabel="Total Pagu RAB"
                value={totalPagu}
                onChange={(val) => setTotalPagu(val)}
              />
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-gray-100 bg-slate-50/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-gray-800">
                Jadwal &amp; Nominal Termin ({terminSetupList.length} tahap)
              </div>
              <button
                type="button"
                onClick={() =>
                  setTerminSetupList((prev) => [
                    ...prev,
                    {
                      nomor_termin: prev.length + 1,
                      target_persentase: 100,
                      nilai_tagihan: 0,
                      tenggat_waktu: detail.proyek.tanggal_selesai.slice(0, 10),
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#245EDF] shadow-sm ring-1 ring-blue-200 hover:bg-blue-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Termin</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {terminSetupList.map((t, idx) => (
                <div
                  key={`${t.nomor_termin}-${idx}`}
                  className="grid grid-cols-1 items-end gap-3 rounded-xl border border-gray-200 bg-white p-3 sm:grid-cols-12"
                >
                  <div className="sm:col-span-2">
                    <div className="text-[10px] font-semibold uppercase text-gray-400">Termin</div>
                    <div className="text-xs font-bold text-[#245EDF]">Ke-{t.nomor_termin}</div>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-[11px] font-medium text-gray-600">
                      Target Kumulatif (%)
                    </label>
                    <NumberInput
                      ariaLabel={`Target persen termin ${t.nomor_termin}`}
                      allowDecimal
                      min={0}
                      max={100}
                      value={t.target_persentase}
                      onChange={(pct) =>
                        setTerminSetupList((prev) => {
                          const updated = prev.map((item, i) =>
                            i === idx
                              ? { ...item, target_persentase: Math.min(100, Math.max(0, pct)) }
                              : item
                          );
                          return updated.map((row, rIdx) => {
                            const prevPct =
                              rIdx === 0 ? 0 : Number(updated[rIdx - 1].target_persentase) || 0;
                            const deltaPct = Math.max(0, Number(row.target_persentase) - prevPct);
                            return {
                              ...row,
                              nilai_tagihan: Math.round((nilaiKontrak * deltaPct) / 100),
                            };
                          });
                        })
                      }
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-[11px] font-medium text-gray-600">
                      Nilai Tagihan (Rp)
                    </label>
                    <CurrencyInput
                      ariaLabel={`Nilai tagihan termin ${t.nomor_termin}`}
                      value={t.nilai_tagihan}
                      onChange={(nom) =>
                        setTerminSetupList((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, nilai_tagihan: nom } : item
                          )
                        )
                      }
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-[11px] font-medium text-gray-600">
                      Tenggat ({formatTanggal(detail.proyek.tanggal_mulai)} s/d{' '}
                      {formatTanggal(detail.proyek.tanggal_selesai)})
                    </label>
                    <WheelDatePicker
                      ariaLabel={`Tenggat termin ${t.nomor_termin}`}
                      value={t.tenggat_waktu}
                      onChange={(dateStr) =>
                        setTerminSetupList((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, tenggat_waktu: dateStr } : item
                          )
                        )
                      }
                    />
                  </div>
                  <div className="flex justify-end sm:col-span-1">
                    {terminSetupList.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Hapus termin ${t.nomor_termin}`}
                        onClick={() =>
                          setTerminSetupList((prev) =>
                            prev
                              .filter((_, i) => i !== idx)
                              .map((row, i) => ({ ...row, nomor_termin: i + 1 }))
                          )
                        }
                        className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 pt-2 text-xs">
              <span>
                Total Tagihan Termin:{' '}
                <strong className="font-mono">{formatRupiah(sumSetupTagihan)}</strong>
              </span>
              <span
                className={
                  Math.abs(diffSetupTagihan) <= 0.01 && nilaiKontrak > 0
                    ? 'font-semibold text-emerald-700'
                    : 'font-semibold text-rose-600'
                }
              >
                {Math.abs(diffSetupTagihan) <= 0.01 && nilaiKontrak > 0
                  ? '✓ Sesuai Nilai Kontrak'
                  : `Selisih: ${formatRupiah(diffSetupTagihan)}`}
              </span>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingFinance || isClosed}
              className="rounded-full bg-[#245EDF] px-6 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-600 disabled:opacity-60"
            >
              {savingFinance ? 'Menyimpan…' : 'Simpan Data Keuangan'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 1: PERINGATAN DINI */}
      {activeTab === 'peringatan' && (
        !siapKeuangan ? (
          renderLockedKeuanganCard(
            'Peringatan Dini Terkunci',
            'Data keuangan, pagu RAB, dan jadwal termin proyek ini belum dilengkapi. Lengkapi data keuangan terlebih dahulu untuk membuka analisis peringatan dini dan Kurva S.'
          )
        ) : ew ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <DownloadPerformanceReportButton
              proyekId={proyekId}
              kodeProyek={detail?.proyek.kode_proyek}
              onError={(msg) => setError(msg)}
            />

            <button
              type="button"
              onClick={onOpenBankCoordination}
              className="flex items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 shadow-sm hover:bg-gray-100"
            >
              <Phone className="h-3.5 w-3.5 text-[#245EDF]" />
              <span>Koordinasi Kredit Bank</span>
            </button>
          </div>

          
        {!isClosed && (
          <div data-tour="keuangan-status-peringatan">
            <EarlyWarningStatusBanner analysis={ew} />
          </div>
        )}


          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <div className="space-y-1 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                Deviasi Progres Kurva S
              </div>
              <div
                className={`text-2xl font-bold ${
                  ew.status === 'Aman'
                    ? 'text-emerald-600'
                    : ew.status === 'Waspada'
                      ? 'text-amber-600'
                      : 'text-rose-600'
                }`}
              >
                {ew.progres.deviasi_poin !== null
                  ? `${ew.progres.deviasi_poin > 0 ? '+' : ''}${ew.progres.deviasi_poin} poin`
                  : 'Tuntas'}
              </div>
              <div className="text-xs text-gray-500">
                Realisasi {ew.progres.realisasi_terakhir}% vs target ekspektasi{' '}
                {ew.progres.target_ekspektasi ?? 100}%
              </div>
            </div>

            <div className="space-y-1 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                Estimasi Hari Telat
              </div>
              <div className="text-2xl font-bold text-gray-900">
                {ew.prediksi.estimasi_hari_terlambat} hari
              </div>
              <div className="text-xs text-gray-500">
                {ew.termin_berjalan
                  ? `Tenggat Termin ${ew.termin_berjalan.nomor_termin}: ${formatTanggal(
                      ew.termin_berjalan.tenggat_waktu
                    )}`
                  : 'Semua termin telah diajukan/cair'}
              </div>
            </div>

            <div className="space-y-1 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                Dampak Ke Kas
              </div>
              <div className="text-2xl font-bold text-gray-900">
                {formatRupiah(ew.prediksi.estimasi_kerugian)}
              </div>
              <div className="text-xs text-gray-500">
                {ew.prediksi.estimasi_kerugian === 0
                  ? 'Tidak ada potensi denda/penundaan pencairan'
                  : 'Potensi keterlambatan pencairan termin'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div
            data-tour="keuangan-kurva-s"
            className="space-y-4 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm lg:col-span-7"
          >
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <h3 className="text-sm font-bold text-gray-800">
                  Kurva target vs realisasi fisik
                </h3>
                <div className="text-xs text-gray-500">
                  Laju:{' '}
                  {ew.progres.laju_per_hari !== null ? `${ew.progres.laju_per_hari}%/hari` : '—'}
                </div>
              </div>

              {kurvaChartData.length === 0 ? (
                <div className="flex h-56 items-center justify-center text-xs text-gray-400">
                  Belum ada data laporan progres fisik untuk menampilkan Kurva S.
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={kurvaChartData}
                      margin={{ top: 10, right: 20, left: -20, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis
                        dataKey="tanggal"
                        tickLine={false}
                        axisLine={false}
                        tick={{ fontSize: 10, fill: '#94a3b8' }}
                      />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        tick={{ fontSize: 11, fill: '#94a3b8' }}
                        unit="%"
                        domain={[0, 100]}
                      />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="target"
                        name="Target (%)"
                        stroke="#94a3b8"
                        strokeDasharray="4 4"
                        strokeWidth={2}
                        connectNulls
                      />
                      <Line
                        type="monotone"
                        dataKey="realisasi"
                        name="Realisasi (%)"
                        stroke="#245EDF"
                        strokeWidth={2.5}
                        dot={{ r: 3, fill: '#245EDF' }}
                        connectNulls
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="space-y-3 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm lg:col-span-5">
              <h3 className="border-b border-gray-100 pb-3 text-sm font-bold text-gray-800">
                Kendala Aktif &amp; Mitigasi
              </h3>

              {ew.kendala_aktif.length === 0 ? (
                <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <div>
                    <div className="font-bold">Tidak Ada Kendala Aktif</div>
                    <p className="mt-0.5 text-[11px]">
                      Seluruh aktivitas lapangan berjalan lancar tanpa hambatan tertunda.
                    </p>
                  </div>
                </div>
              ) : (
                ew.kendala_aktif.map((k) => (
                  <div
                    key={k.id_kendala}
                    className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div className="space-y-1">
                      <div className="font-semibold text-gray-900">
                        [{k.kategori_kendala} • {k.tingkat_keparahan}] — Tertunda{' '}
                        {k.estimasi_hari_tertunda} hari
                      </div>
                      <p className="text-[11px] text-gray-600">{k.deskripsi_kendala}</p>
                    </div>
                  </div>
                ))
              )}

              {ew.rekomendasi && (
                <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 text-xs">
                  <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-[#245EDF]" />
                  <div>
                    <div className="font-bold text-gray-900">Rekomendasi Sistem</div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-gray-700">
                      {ew.rekomendasi.teks}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        ) : (
          <SkeletonDashboard />
        )
      )}

      {/* TAB 2: PROGRES FISIK & KENDALA LAPANGAN (2.1 / A4) */}
      {activeTab === 'monitoring' && (
        siapKeuangan ? (
          <div data-tour="keuangan-progres-kendala">
            <ProjectMonitoringPanel proyekId={proyekId} />
          </div>
        ) : (
          renderLockedKeuanganCard(
            'Progres & Kendala Terkunci',
            'Data keuangan, pagu RAB, dan jadwal termin proyek ini belum dilengkapi. Lengkapi data keuangan terlebih dahulu untuk membuka pemantauan progres fisik dan kendala lapangan.'
          )
        )
      )}

      {/* TAB 3: BERKAS CHECKLIST (Preview Inline + Verifikasi oleh Keuangan) */} 
      {activeTab === 'berkas' && (
        !siapKeuangan ? (
          renderLockedKeuanganCard(
            'Berkas Checklist Terkunci',
            'Data keuangan, pagu RAB, dan jadwal termin proyek ini belum dilengkapi. Lengkapi data keuangan terlebih dahulu untuk membuka verifikasi berkas checklist.'
          )
        ) : checklist ? (
        <div
          data-tour="keuangan-berkas-checklist"
          className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="text-[10px] font-semibold uppercase text-gray-400">Dokumen Wajib</div>
              <div className="mt-1 text-2xl font-bold text-gray-900">
                {checklist.ringkasan.total} berkas
              </div>
            </div>
            <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="text-[10px] font-semibold uppercase text-gray-400">Terverifikasi</div>
              <div className="mt-1 text-2xl font-bold text-emerald-600">
                {checklist.ringkasan.terverifikasi} berkas ({checklist.ringkasan.persen}%)
              </div>
            </div>
            <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="text-[10px] font-semibold uppercase text-gray-400">Diunggah</div>
              <div className="mt-1 text-2xl font-bold text-[#245EDF]">
                {checklist.ringkasan.diunggah} dari {checklist.ringkasan.total} berkas
              </div>
            </div>
          </div>

          {checklist.peringatan && (
            <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
              <span>
                {checklist.peringatan.pesan} Estimasi kerugian keterlambatan:{' '}
                <strong>{formatRupiah(checklist.peringatan.estimasi_kerugian)}</strong>.
              </span>
            </div>
          )}

          {/* Mobile Pill Cards for Checklist Dokumen */}
          <div className="space-y-3 md:hidden">
            {checklist.dokumen_wajib.map((dok) => {
              const isTerminLocked =
                checklist.termin.status_penagihan === 'Diajukan ke Dinas' ||
                checklist.termin.status_penagihan === 'SP2D cair';
              const isBusy = verifyingDocId === dok.id_dokumen;

              const docMenuItems: ActionMenuItem[] = [];
              if (dok.id_dokumen && !isTerminLocked) {
                if (!dok.status_verifikasi) {
                  docMenuItems.push({
                    key: 'verify',
                    label: 'Verifikasi',
                    icon: <CheckCircle2 className="h-4 w-4" />,
                    variant: 'success',
                    disabled: isBusy,
                    onClick: () =>
                      void handleVerifikasiDokumen(
                        checklist.termin.id_termin,
                        dok.id_dokumen as number,
                        true,
                        dok.label
                      ),
                  });
                }
                docMenuItems.push({
                  key: 'reject',
                  label: dok.status_verifikasi ? 'Cabut / Revisi' : 'Tolak',
                  icon: <XCircle className="h-4 w-4" />,
                  variant: 'danger',
                  disabled: isBusy,
                  onClick: () =>
                    void handleVerifikasiDokumen(
                      checklist.termin.id_termin,
                      dok.id_dokumen as number,
                      false,
                      dok.label
                    ),
                });
              }

              return (
                <MobileEntityCard
                  key={dok.jenis_dokumen}
                  leading={
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#245EDF] text-white">
                      <FileCheck2 className="h-5 w-5" />
                    </div>
                  }
                  title={dok.label}
                  topRight={
                    docMenuItems.length > 0 ? (
                      <ActionMenu items={docMenuItems} ariaLabel={`Aksi berkas ${dok.label}`} />
                    ) : undefined
                  }
                  subtitle={
                    <span className="inline-flex items-start gap-1.5">
                      <Upload className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>{dok.diunggah ? 'Berkas sudah diunggah' : 'Belum diunggah'}</span>
                    </span>
                  }
                  subtitleRight={
                    <StatusIndicator
                      label={
                        dok.status_verifikasi
                          ? 'Terverifikasi'
                          : dok.catatan_revisi
                            ? 'Perlu Revisi'
                            : 'Menunggu'
                      }
                      tone={
                        dok.status_verifikasi
                          ? 'success'
                          : dok.catatan_revisi
                            ? 'danger'
                            : 'warning'
                      }
                      size="xs"
                    />
                  }
                  meta={
                    dok.catatan_revisi ? (
                      <span className="inline-flex items-start gap-1 text-[#B91C1C]">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>Revisi: {dok.catatan_revisi}</span>
                      </span>
                    ) : undefined
                  }
                  footer={
                    dok.diunggah && dok.id_dokumen ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewDoc({
                            idTermin: checklist.termin.id_termin,
                            idDokumen: dok.id_dokumen as number,
                            title: dok.label,
                            subtitle: `Termin ${checklist.termin.nomor_termin} (${checklist.termin.target_persentase}%)`,
                            fileNameHint: dok.path_file ?? dok.jenis_dokumen,
                          })
                        }
                        className="inline-flex items-center gap-1.5 font-semibold text-[#245EDF] hover:underline"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Lihat Berkas</span>
                      </button>
                    ) : (
                      <span className="text-slate-400">
                        {isTerminLocked ? 'Terkunci' : 'Menunggu unggahan'}
                      </span>
                    )
                  }
                />
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block">
            <div className="overflow-x-auto px-0.5 pb-1">
              <table className="pantera-card-table min-w-[720px] text-xs">
                <thead>
                  <tr>
                    <th className="px-5">Dokumen Wajib</th>
                    <th className="px-4">Unggah</th>
                    <th className="px-4">Verifikasi</th>
                    <th className="px-4 text-center">Berkas</th>
                    <th className="px-5 text-center">Aksi Verifikasi Keuangan</th>
                  </tr>
                </thead>
                <tbody>
                  {checklist.dokumen_wajib.map((dok) => {
                    const isTerminLocked =
                      checklist.termin.status_penagihan === 'Diajukan ke Dinas' ||
                      checklist.termin.status_penagihan === 'SP2D cair';
                    const isBusy = verifyingDocId === dok.id_dokumen;

                    const docMenuItems: ActionMenuItem[] = [];
                    if (dok.id_dokumen && !isTerminLocked) {
                      if (!dok.status_verifikasi) {
                        docMenuItems.push({
                          key: 'verify',
                          label: 'Verifikasi',
                          icon: <CheckCircle2 className="h-4 w-4" />,
                          variant: 'success',
                          disabled: isBusy,
                          onClick: () =>
                            void handleVerifikasiDokumen(
                              checklist.termin.id_termin,
                              dok.id_dokumen as number,
                              true,
                              dok.label
                            ),
                        });
                      }
                      docMenuItems.push({
                        key: 'reject',
                        label: dok.status_verifikasi ? 'Cabut / Revisi' : 'Tolak',
                        icon: <XCircle className="h-4 w-4" />,
                        variant: 'danger',
                        disabled: isBusy,
                        onClick: () =>
                          void handleVerifikasiDokumen(
                            checklist.termin.id_termin,
                            dok.id_dokumen as number,
                            false,
                            dok.label
                          ),
                      });
                    }

                    return (
                      <tr key={dok.jenis_dokumen}>
                        <td className="py-3.5 px-5">
                          <div className="font-semibold text-gray-900">{dok.label}</div>
                          {dok.catatan_revisi && (
                            <div className="mt-0.5 text-[11px] text-[#B91C1C]">
                              Revisi: {dok.catatan_revisi}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusIndicator
                            label={dok.diunggah ? 'Sudah diunggah' : 'Belum diunggah'}
                            tone={dok.diunggah ? 'info' : 'neutral'}
                            size="xs"
                          />
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusIndicator
                            label={
                              dok.status_verifikasi
                                ? 'Terverifikasi'
                                : dok.catatan_revisi
                                  ? 'Perlu Revisi'
                                  : 'Menunggu'
                            }
                            tone={
                              dok.status_verifikasi
                                ? 'success'
                                : dok.catatan_revisi
                                  ? 'danger'
                                  : 'warning'
                            }
                            size="xs"
                          />
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          {dok.diunggah && dok.id_dokumen ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDoc({
                                  idTermin: checklist.termin.id_termin,
                                  idDokumen: dok.id_dokumen as number,
                                  title: dok.label,
                                  subtitle: `Termin ${checklist.termin.nomor_termin} (${checklist.termin.target_persentase}%)`,
                                  fileNameHint: dok.path_file ?? dok.jenis_dokumen,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 font-semibold text-[#245EDF] hover:bg-blue-100"
                            >
                              <Eye className="h-3 w-3" />
                              <span>Lihat Berkas</span>
                            </button>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-5 text-center">
                          {docMenuItems.length > 0 ? (
                            <ActionMenu
                              items={docMenuItems}
                              ariaLabel={`Aksi verifikasi ${dok.label}`}
                            />
                          ) : (
                            <span className="text-[11px] text-gray-400">
                              {isTerminLocked ? 'Terkunci' : 'Menunggu unggahan'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        ) : (
          <SkeletonDashboard />
        )
      )}

      {/* TAB 3: PENAGIHAN & SP2D */}
      
{activeTab === 'penagihan' && (
  !siapKeuangan ? (
    renderLockedKeuanganCard(
      'Penagihan & SP2D Terkunci',
      'Data keuangan, pagu RAB, dan jadwal termin proyek ini belum dilengkapi. Lengkapi data keuangan terlebih dahulu untuk membuka proses penagihan dan pencairan SP2D.'
    )
  ) : selectedTermin ? (
  <div
    data-tour="keuangan-penagihan-sp2d"
    className="space-y-6 rounded-2xl border border-gray-100 bg-white p-6 text-xs shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-4">
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                Penagihan Termin {selectedTermin.nomor_termin} —{' '}
                {formatRupiah(selectedTermin.nilai_tagihan)}
              </h3>
              <p className="mt-0.5 text-gray-500">
                Status saat ini: <strong>{selectedTermin.status_penagihan}</strong>
              </p>
            </div>
          </div>

          {selectedTermin.catatan_koreksi_dinas && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
              <div className="font-bold">Catatan Koreksi Dinas Sebelumnya:</div>
              <p className="mt-0.5">{selectedTermin.catatan_koreksi_dinas}</p>
            </div>
          )}

          {selectedTermin.status_penagihan === 'Belum siap' && (
            <div className="flex items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-700">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <span>
                Berkas persyaratan termin belum lengkap/terverifikasi semua (
                {selectedTermin.checklist.terverifikasi}/{selectedTermin.checklist.total}). Admin
                Lapangan harus mengunggah 4 berkas wajib dan tim Keuangan memverifikasinya pada tab
                Berkas Checklist sebelum penagihan ke dinas dapat diajukan.
              </span>
            </div>
          )}

          {selectedTermin.status_penagihan === 'Siap serah' && (
            <form onSubmit={handleAjukan} noValidate className="max-w-lg space-y-4">
              <h4 className="text-sm font-bold text-gray-800">
                Ajukan Penagihan Resmi ke Dinas
              </h4>
              <div>
                <label className="mb-1 block font-semibold text-gray-700">
                  Nomor Surat Penyerahan Tagihan
                </label>
                <input
                  type="text"
                  value={nomorSuratSerah}
                  onChange={(e) => {
                    setNomorSuratSerah(e.target.value);
                    setBillingErrs({});
                  }}
                  placeholder="Misal: 027/DMP/XI/2026"
                  className="w-full rounded-xl border border-gray-200 bg-slate-50 px-3.5 py-2.5 focus:border-[#245EDF] focus:bg-white focus:outline-none"
                />
                <FieldError message={billingErrs.nomorSuratSerah} />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-gray-700">Tanggal Pengajuan</label>
                <WheelDatePicker
                  ariaLabel="Tanggal Pengajuan Tagihan"
                  value={tanggalPengajuan}
                  onChange={(val) => setTanggalPengajuan(val)}
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-full bg-[#245EDF] px-6 py-2.5 font-semibold text-white hover:bg-blue-600 disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{submitting ? 'Memproses…' : 'Submit Penagihan ke Dinas'}</span>
              </button>
            </form>
          )}

          {selectedTermin.status_penagihan === 'Diajukan ke Dinas' && (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <form
                onSubmit={handleSp2d}
                noValidate
                className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5"
              >
                <h4 className="flex items-center gap-2 text-sm font-bold text-emerald-900">
                  <Banknote className="h-4 w-4 text-emerald-600" />
                  <span>Catat Pencairan SP2D</span>
                </h4>
                <p className="text-[11px] text-gray-600">
                  Surat Serah: <strong>{selectedTermin.nomor_surat_serah}</strong> (
                  {formatTanggal(selectedTermin.tanggal_pengajuan)})
                </p>
                <div>
                  <label className="mb-1 block font-semibold text-gray-700">Nomor SP2D</label>
                  <input
                    type="text"
                    value={nomorSp2d}
                    onChange={(e) => {
                      setNomorSp2d(e.target.value);
                      setBillingErrs({});
                    }}
                    placeholder="SP2D-001/2026"
                    className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 focus:border-[#245EDF] focus:outline-none"
                  />
                  <FieldError message={billingErrs.nomorSp2d} />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-gray-700">Tanggal Cair</label>
                  <WheelDatePicker
                    ariaLabel="Tanggal Cair SP2D"
                    value={tanggalCair}
                    onChange={(val) => setTanggalCair(val)}
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-full bg-emerald-600 py-2.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  Simpan Pencairan SP2D
                </button>
              </form>

              <form
                onSubmit={handleKoreksi}
                noValidate
                className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50/30 p-5"
              >
                <h4 className="flex items-center gap-2 text-sm font-bold text-rose-900">
                  <RotateCcw className="h-4 w-4 text-rose-600" />
                  <span>Catat Pengembalian / Koreksi Dinas</span>
                </h4>
                <div>
                  <label className="mb-1 block font-semibold text-gray-700">
                    Catatan Koreksi Administratif Dinas
                  </label>
                  <textarea
                    rows={2}
                    value={catatanKoreksi}
                    onChange={(e) => {
                      setCatatanKoreksi(e.target.value);
                      setBillingErrs({});
                    }}
                    placeholder="Jelaskan koreksi yang diminta dinas..."
                    className="w-full rounded-xl border border-gray-200 bg-white p-2.5 focus:border-[#245EDF] focus:outline-none"
                  />
                  <FieldError message={billingErrs.catatanKoreksi} />
                </div>
                {checklist && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold text-gray-600">
                      Tandai dokumen yang perlu direvisi (opsional):
                    </div>
                    {checklist.dokumen_wajib
                      .filter((d) => d.id_dokumen !== null)
                      .map((d) => {
                        const docId = d.id_dokumen as number;
                        const checked = docId in koreksiDocIds;
                        return (
                          <div key={docId} className="space-y-1">
                            <CustomCheckbox
                              checked={checked}
                              onChange={(nextChecked) => {
                                if (nextChecked) {
                                  setKoreksiDocIds((prev) => ({
                                    ...prev,
                                    [docId]: 'Perlu perbaikan sesuai koreksi dinas',
                                  }));
                                } else {
                                  setKoreksiDocIds((prev) => {
                                    const copy = { ...prev };
                                    delete copy[docId];
                                    return copy;
                                  });
                                }
                              }}
                              label={d.label}
                            />
                            {checked && (
                              <input
                                type="text"
                                value={koreksiDocIds[docId]}
                                onChange={(e) =>
                                  setKoreksiDocIds((prev) => ({ ...prev, [docId]: e.target.value }))
                                }
                                placeholder="Catatan revisi dokumen..."
                                className="w-full rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-[11px]"
                              />
                            )}
                          </div>
                        );
                      })}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-full bg-rose-600 py-2.5 font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  Kembalikan ke Lapangan (Koreksi)
                </button>
              </form>
            </div>
          )}

          {selectedTermin.status_penagihan === 'SP2D cair' && (
            <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
              <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
              <div>
                <div className="text-sm font-bold">
                  Termin Lunas / SP2D Cair ({selectedTermin.nomor_sp2d})
                </div>
                <p className="text-xs text-emerald-700">
                  Dicairkan pada {formatTanggal(selectedTermin.tanggal_cair)}.
                </p>
              </div>
            </div>
          )}
        </div>
        ) : (
          <SkeletonDashboard />
        )
      )}
      {previewDoc && (
        <DocumentPreviewModal
          title={previewDoc.title}
          subtitle={previewDoc.subtitle}
          fileNameHint={previewDoc.fileNameHint}
          fetchBlob={() => terminService.fetchDokumenBlob(previewDoc.idTermin, previewDoc.idDokumen)}
          onDownload={() =>
            void handleDownloadDokumenTermin(
              previewDoc.idTermin,
              previewDoc.idDokumen,
              previewDoc.fileNameHint
            )
          }
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </div>
  );
};

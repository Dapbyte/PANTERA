import type { PerformanceReport } from '../types/api';

type CellPrimitive = string | number | null | undefined;

export interface StyledCell {
  v: CellPrimitive;
  s?: number;
  f?: string;
}

type SheetCell = CellPrimitive | StyledCell;

export interface SheetRowDef {
  cells: SheetCell[];
  height?: number;
}

export interface SheetDef {
  name: string;
  rows: Array<SheetCell[] | SheetRowDef>;
  colWidths?: number[];
  merges?: string[];
  orientation?: 'portrait' | 'landscape';
}

// Style index constants matching xl/styles.xml
const S = {
  DEFAULT: 0,
  TABLE_HEADER: 1,
  KOP_COMPANY: 2,
  KOP_ADDRESS: 3,
  KOP_RULE: 4,
  REPORT_TITLE: 5,
  REPORT_SUBTITLE: 6,
  DATA_LEFT: 7,
  DATA_CENTER: 8,
  DATA_CURRENCY: 9,
  DATA_PERCENT: 10,
  SECTION_LABEL: 11,
  SUBTOTAL_LABEL: 12,
  SUBTOTAL_CURRENCY: 13,
  GRAND_TOTAL_LABEL: 14,
  GRAND_TOTAL_CURRENCY: 15,
  PLAIN_BOLD: 16,
  PLAIN_CENTER: 17,
  META_LABEL: 18,
  META_VALUE: 19,
  STATUS_APPROVED: 20,
  STATUS_REJECTED: 21,
  STATUS_PENDING: 22,
} as const;

const COMPANY_NAME = 'PT. DJASIPA MITRA PERKASA';
const COMPANY_ADDR_1 = 'JL. JATI PADANG RAYA NO. 03 PEJATEN';
const COMPANY_ADDR_2 = 'PASAR MINGGU, JAKARTA SELATAN';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(indexZeroBased: number): string {
  let n = indexZeroBased + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function isStyledCell(cell: SheetCell): cell is StyledCell {
  return typeof cell === 'object' && cell !== null && 'v' in cell;
}

function isRowDef(row: SheetCell[] | SheetRowDef): row is SheetRowDef {
  return !Array.isArray(row);
}

function formatDateId(dateInput?: string | null): string {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return dateInput;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function formatDateShort(dateInput?: string | null): string {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return dateInput;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

function toNum(val: number | string | null | undefined): number {
  if (val === null || val === undefined || val === '') return 0;
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : 0;
}

function getCreditStatusStyle(status: string): number {
  if (status === 'Disetujui') return S.STATUS_APPROVED;
  if (status === 'Ditolak') return S.STATUS_REJECTED;
  if (status === 'Diajukan') return S.STATUS_PENDING;
  return S.DATA_CENTER;
}

function buildWorksheetXml(sheet: SheetDef): string {
  const colsXml =
    sheet.colWidths && sheet.colWidths.length > 0
      ? `<cols>${sheet.colWidths
          .map(
            (w, idx) =>
              `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`
          )
          .join('')}</cols>`
      : '';

  const rowXml = sheet.rows
    .map((rawRow, rIdx) => {
      const rowNum = rIdx + 1;
      const cells = isRowDef(rawRow) ? rawRow.cells : rawRow;
      const heightAttr =
        isRowDef(rawRow) && rawRow.height
          ? ` ht="${rawRow.height}" customHeight="1"`
          : '';

      const cellXml = cells
        .map((rawCell, cIdx) => {
          const ref = `${colLetter(cIdx)}${rowNum}`;
          const styled = isStyledCell(rawCell)
            ? rawCell
            : { v: rawCell, s: rIdx === 0 ? S.TABLE_HEADER : S.DEFAULT };
          const styleIdx = styled.s ?? S.DEFAULT;

          if (styled.f) {
            const cachedVal =
              typeof styled.v === 'number' && Number.isFinite(styled.v)
                ? `<v>${styled.v}</v>`
                : '';
            return `<c r="${ref}" s="${styleIdx}"><f>${escapeXml(styled.f)}</f>${cachedVal}</c>`;
          }

          if (typeof styled.v === 'number' && Number.isFinite(styled.v)) {
            return `<c r="${ref}" s="${styleIdx}"><v>${styled.v}</v></c>`;
          }

          const text = styled.v === null || styled.v === undefined ? '' : String(styled.v);
          return `<c r="${ref}" t="inlineStr" s="${styleIdx}"><is><t xml:space="preserve">${escapeXml(
            text
          )}</t></is></c>`;
        })
        .join('');

      return `<row r="${rowNum}"${heightAttr}>${cellXml}</row>`;
    })
    .join('');

  const mergesXml =
    sheet.merges && sheet.merges.length > 0
      ? `<mergeCells count="${sheet.merges.length}">${sheet.merges
          .map((m) => `<mergeCell ref="${m}"/>`)
          .join('')}</mergeCells>`
      : '';

  const orientation = sheet.orientation ?? 'portrait';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
  <sheetViews><sheetView workbookViewId="0"/></sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  ${colsXml}
  <sheetData>${rowXml}</sheetData>
  ${mergesXml}
  <pageMargins left="0.55" right="0.55" top="0.65" bottom="0.65" header="0.3" footer="0.3"/>
  <pageSetup paperSize="9" orientation="${orientation}" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
}

function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="#,##0;(#,##0);&quot;-&quot;"/>
    <numFmt numFmtId="165" formatCode="0.00&quot;%&quot;"/>
  </numFmts>
  <fonts count="10">
    <font><sz val="10"/><color rgb="FF1E293B"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="13"/><color rgb="FF1A48B3"/><name val="Calibri"/></font>
    <font><sz val="9"/><color rgb="FF475569"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF1E3A8A"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF166534"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF991B1B"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF92400E"/><name val="Calibri"/></font>
  </fonts>
  <fills count="9">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1A48B3"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDBEAFE"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEE2E2"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/></patternFill></fill>
  </fills>
  <borders count="6">
    <border/>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
    </border>
    <border>
      <left style="thin"><color rgb="FF1E3A8A"/></left>
      <right style="thin"><color rgb="FF1E3A8A"/></right>
      <top style="thin"><color rgb="FF1E3A8A"/></top>
      <bottom style="medium"><color rgb="FF1E3A8A"/></bottom>
    </border>
    <border>
      <left style="thin"><color rgb="FF94A3B8"/></left>
      <right style="thin"><color rgb="FF94A3B8"/></right>
      <top style="thin"><color rgb="FF1E3A8A"/></top>
      <bottom style="double"><color rgb="FF1E3A8A"/></bottom>
    </border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FF94A3B8"/></top>
      <bottom style="thin"><color rgb="FF475569"/></bottom>
    </border>
    <border>
      <bottom style="medium"><color rgb="FF1A48B3"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="23">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="5" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="3" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="1" fillId="3" borderId="4" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="6" fillId="4" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="6" fillId="4" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="7" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="8" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="9" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;
}

function createZipBlob(entries: Array<{ name: string; content: string }>): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const crc = crc32(dataBytes);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    localParts.push(local, dataBytes);
    centralParts.push(central);
    offset += local.length + dataBytes.length;
  }

  let centralSize = 0;
  for (const c of centralParts) centralSize += c.length;

  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const allParts: BlobPart[] = [
    ...localParts.map((u) => new Uint8Array(u)),
    ...centralParts.map((u) => new Uint8Array(u)),
    new Uint8Array(end),
  ];

  return new Blob(allParts, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export function buildXlsxBlob(sheets: SheetDef[]): Blob {
  const safeSheets = sheets.map((s, i) => ({
    ...s,
    name: s.name.replace(/[\\/?*[\]:]/g, '').slice(0, 31) || `Sheet${i + 1}`,
  }));

  const entries: Array<{ name: string; content: string }> = [
    {
      name: '[Content_Types].xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${safeSheets
    .map(
      (_, idx) =>
        `<Override PartName="/xl/worksheets/sheet${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('\n  ')}
</Types>`,
    },
    {
      name: '_rels/.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${safeSheets
      .map(
        (s, idx) =>
          `<sheet name="${escapeXml(s.name)}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`
      )
      .join('\n    ')}
  </sheets>
</workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${safeSheets
    .map(
      (_, idx) =>
        `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx + 1}.xml"/>`
    )
    .join('\n  ')}
  <Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
    },
    {
      name: 'xl/styles.xml',
      content: buildStylesXml(),
    },
    ...safeSheets.map((s, idx) => ({
      name: `xl/worksheets/sheet${idx + 1}.xml`,
      content: buildWorksheetXml(s),
    })),
  ];

  return createZipBlob(entries);
}

function buildKopRows(colCount: number, title: string, subtitle: string): {
  rows: SheetRowDef[];
  merges: string[];
} {
  const lastCol = colLetter(colCount - 1);
  const pad = (first: StyledCell, restStyle?: number): StyledCell[] => [
    first,
    ...Array.from({ length: colCount - 1 }, () => ({ v: '', s: restStyle ?? S.DEFAULT })),
  ];

  const rows: SheetRowDef[] = [
    { cells: pad({ v: COMPANY_NAME, s: S.KOP_COMPANY }), height: 22 },
    { cells: pad({ v: COMPANY_ADDR_1, s: S.KOP_ADDRESS }), height: 15 },
    { cells: pad({ v: COMPANY_ADDR_2, s: S.KOP_RULE }, S.KOP_RULE), height: 16 },
    { cells: [{ v: '', s: S.DEFAULT }], height: 8 },
    { cells: pad({ v: title, s: S.REPORT_TITLE }), height: 22 },
    { cells: pad({ v: subtitle, s: S.REPORT_SUBTITLE }), height: 16 },
    { cells: [{ v: '', s: S.DEFAULT }], height: 8 },
  ];

  const merges = [
    `A1:${lastCol}1`,
    `A2:${lastCol}2`,
    `A3:${lastCol}3`,
    `A5:${lastCol}5`,
    `A6:${lastCol}6`,
  ];

  return { rows, merges };
}

/**
 * Mengekspor laporan keuangan & performa proyek resmi PT. Djasipa Mitra Perkasa (.xlsx).
 */
export function buildPerformanceReportXlsx(report: PerformanceReport): Blob {
  const proyek = report.proyek_detail.proyek;
  const rekapProgres = report.proyek_detail.rekap_progres;
  const rekapTermin = report.proyek_detail.rekap_termin;
  const ew = report.early_warning;
  const pembelianList = report.transaksi_pembelian ?? [];
  const kreditList = report.fasilitas_kredit ?? [];

  const nilaiKontrak = toNum(proyek.nilai_kontrak);
  const totalPaguRab = toNum(proyek.rab?.total_pagu);
  const sisaPaguRab = toNum(proyek.rab?.sisa_pagu);
  const realisasiRab = Math.max(0, totalPaguRab - sisaPaguRab);
  const totalPo = pembelianList.reduce((acc, po) => acc + toNum(po.total_nominal), 0);
  const biayaProyek = realisasiRab > 0 ? realisasiRab : totalPo;

  const adendum = 0;
  const totalKontrak = nilaiKontrak + adendum;
  const ppn = Math.round((totalKontrak * 11) / 111);
  const pph = Math.round((totalKontrak - ppn) * 0.0265);
  const totalPajak = ppn + pph;
  const kontrakSetelahPajak = totalKontrak - totalPajak;
  const labaPraOperasional = kontrakSetelahPajak - biayaProyek;
  const biayaAdmUmum = 0;
  const totalBiayaAll = biayaProyek + biayaAdmUmum;
  const labaOperasional = kontrakSetelahPajak - totalBiayaAll;
  const pendapatanGiro = 0;
  const labaBersih = labaOperasional + pendapatanGiro;

  const tanggalCetak = formatDateId(report.generated_at);
  const periodeLabel = `${formatDateId(proyek.tanggal_mulai)} s/d ${formatDateId(proyek.tanggal_selesai)}`;
  const namaDirektur = report.nama_direktur?.trim() || 'Direktur';

  // =========================================================================
  // SHEET 1: LABA RUGI PROYEK (3 kolom bersih: NO | KETERANGAN | NOMINAL)
  // =========================================================================
  const kopLr = buildKopRows(
    3,
    'LAPORAN LABA - RUGI PROYEK',
    `${proyek.kode_proyek} — ${proyek.nama_proyek} | Periode: ${periodeLabel}`
  );

  // Row indices (1-based) after 7 kop rows:
  // R8: Dinas, R9: Status & Progres, R10: Blank, R11: Header
  // R12: NILAI KONTRAK PROYEK (C12)
  // R13: ADENDUM (C13)
  // R14: TOTAL (=SUM(C12:C13))
  // R15: Potongan :
  // R16: PPN (=ROUND(C14*11/111,0))
  // R17: PPh (=ROUND((C14-C16)*0.0265,0))
  // R18: Total Potongan Pajak (=SUM(C16:C17))
  // R19: NILAI KONTRAK SETELAH PAJAK (=C14-C18)
  // R20: BIAYA - BIAYA :
  // R21: 1. PROYEK (C21)
  // R22: TOTAL BIAYA PROYEK (=C21)
  // R23: LABA PRA OPERASIONAL (=C19-C22)
  // R24: BIAYA ADM & UMUM (C24)
  // R25: TOTAL BIAYA PROYEK + ADM & UMUM (=C22+C24)
  // R26: LABA-RUGI OPERASIONAL (=C19-C25)
  // R27: PENDAPATAN JASA GIRO & LAIN-LAIN (C27)
  // R28: LABA (=C26+C27)
  const lrRows: SheetRowDef[] = [
    ...kopLr.rows,
    {
      cells: [
        { v: 'Dinas', s: S.META_LABEL },
        { v: proyek.dinas_pemberi_kerja, s: S.META_VALUE },
        { v: `${proyek.status_proyek} (${rekapProgres.persentase_realisasi_terakhir}%)`, s: S.META_VALUE },
      ],
      height: 20,
    },
    {
      cells: [
        { v: 'Tanggal', s: S.META_LABEL },
        { v: tanggalCetak, s: S.META_VALUE },
        { v: `Early Warning: ${ew.status}`, s: S.META_VALUE },
      ],
      height: 20,
    },
    { cells: [{ v: '', s: S.DEFAULT }], height: 8 },
    {
      cells: [
        { v: 'NO', s: S.TABLE_HEADER },
        { v: 'KETERANGAN', s: S.TABLE_HEADER },
        { v: 'NOMINAL (Rp)', s: S.TABLE_HEADER },
      ],
      height: 26,
    },
    {
      cells: [
        { v: 'A', s: S.DATA_CENTER },
        { v: 'NILAI KONTRAK PROYEK', s: S.DATA_LEFT },
        { v: nilaiKontrak, s: S.DATA_CURRENCY },
      ],
      height: 21,
    },
    {
      cells: [
        { v: '', s: S.DATA_CENTER },
        { v: 'ADENDUM', s: S.DATA_LEFT },
        { v: adendum, s: S.DATA_CURRENCY },
      ],
      height: 21,
    },
    {
      cells: [
        { v: '', s: S.SUBTOTAL_LABEL },
        { v: 'TOTAL', s: S.SUBTOTAL_LABEL },
        { v: totalKontrak, f: 'SUM(C12:C13)', s: S.SUBTOTAL_CURRENCY },
      ],
      height: 22,
    },
    {
      cells: [
        { v: 'B', s: S.SECTION_LABEL },
        { v: 'POTONGAN :', s: S.SECTION_LABEL },
        { v: '', s: S.SECTION_LABEL },
      ],
      height: 21,
    },
    {
      cells: [
        { v: '1', s: S.DATA_CENTER },
        { v: 'PPN', s: S.DATA_LEFT },
        { v: ppn, f: 'ROUND(C14*11/111,0)', s: S.DATA_CURRENCY },
      ],
      height: 21,
    },
    {
      cells: [
        { v: '2', s: S.DATA_CENTER },
        { v: 'PPh', s: S.DATA_LEFT },
        { v: pph, f: 'ROUND((C14-C16)*0.0265,0)', s: S.DATA_CURRENCY },
      ],
      height: 21,
    },
    {
      cells: [
        { v: '', s: S.SUBTOTAL_LABEL },
        { v: 'Total Potongan Pajak', s: S.SUBTOTAL_LABEL },
        { v: totalPajak, f: 'SUM(C16:C17)', s: S.SUBTOTAL_CURRENCY },
      ],
      height: 22,
    },
    {
      cells: [
        { v: '', s: S.SUBTOTAL_LABEL },
        { v: 'NILAI KONTRAK SETELAH PAJAK', s: S.SUBTOTAL_LABEL },
        { v: kontrakSetelahPajak, f: 'C14-C18', s: S.SUBTOTAL_CURRENCY },
      ],
      height: 23,
    },
    {
      cells: [
        { v: 'C', s: S.SECTION_LABEL },
        { v: 'BIAYA - BIAYA :', s: S.SECTION_LABEL },
        { v: '', s: S.SECTION_LABEL },
      ],
      height: 21,
    },
    {
      cells: [
        { v: '1', s: S.DATA_CENTER },
        { v: '1. PROYEK', s: S.DATA_LEFT },
        { v: biayaProyek, s: S.DATA_CURRENCY },
      ],
      height: 21,
    },
    {
      cells: [
        { v: '', s: S.SUBTOTAL_LABEL },
        { v: 'TOTAL BIAYA PROYEK', s: S.SUBTOTAL_LABEL },
        { v: biayaProyek, f: 'C21', s: S.SUBTOTAL_CURRENCY },
      ],
      height: 22,
    },
    {
      cells: [
        { v: '', s: S.SUBTOTAL_LABEL },
        { v: 'LABA PRA OPERASIONAL', s: S.SUBTOTAL_LABEL },
        { v: labaPraOperasional, f: 'C19-C22', s: S.SUBTOTAL_CURRENCY },
      ],
      height: 23,
    },
    {
      cells: [
        { v: '2', s: S.DATA_CENTER },
        { v: 'BIAYA ADM & UMUM', s: S.DATA_LEFT },
        { v: biayaAdmUmum, s: S.DATA_CURRENCY },
      ],
      height: 21,
    },
    {
      cells: [
        { v: '', s: S.SUBTOTAL_LABEL },
        { v: 'TOTAL BIAYA PROYEK + ADM & UMUM', s: S.SUBTOTAL_LABEL },
        { v: totalBiayaAll, f: 'C22+C24', s: S.SUBTOTAL_CURRENCY },
      ],
      height: 22,
    },
    {
      cells: [
        { v: '', s: S.SUBTOTAL_LABEL },
        { v: 'LABA-RUGI OPERASIONAL', s: S.SUBTOTAL_LABEL },
        { v: labaOperasional, f: 'C19-C25', s: S.SUBTOTAL_CURRENCY },
      ],
      height: 23,
    },
    {
      cells: [
        { v: 'D', s: S.DATA_CENTER },
        { v: 'PENDAPATAN JASA GIRO & LAIN-LAIN', s: S.DATA_LEFT },
        { v: pendapatanGiro, s: S.DATA_CURRENCY },
      ],
      height: 21,
    },
    {
      cells: [
        { v: '', s: S.GRAND_TOTAL_LABEL },
        { v: 'LABA', s: S.GRAND_TOTAL_LABEL },
        { v: labaBersih, f: 'C26+C27', s: S.GRAND_TOTAL_CURRENCY },
      ],
      height: 26,
    },
    { cells: [{ v: '', s: S.DEFAULT }], height: 18 },
    {
      cells: [
        { v: '', s: S.DEFAULT },
        { v: '', s: S.DEFAULT },
        { v: `Jakarta, ${tanggalCetak}`, s: S.PLAIN_CENTER },
      ],
      height: 18,
    },
    {
      cells: [
        { v: '', s: S.DEFAULT },
        { v: '', s: S.DEFAULT },
        { v: COMPANY_NAME, s: S.PLAIN_CENTER },
      ],
      height: 18,
    },
    { cells: [{ v: '', s: S.DEFAULT }], height: 34 },
    {
      cells: [
        { v: '', s: S.DEFAULT },
        { v: '', s: S.DEFAULT },
        { v: namaDirektur, s: S.PLAIN_CENTER },
      ],
      height: 18,
    },
    {
      cells: [
        { v: '', s: S.DEFAULT },
        { v: '', s: S.DEFAULT },
        { v: 'Direktur', s: S.REPORT_SUBTITLE },
      ],
      height: 16,
    },
  ];

  // =========================================================================
  // SHEET 2: MUTASI KAS & BANK (SALDO AWAL = TOTAL PAGU RAB)
  // =========================================================================
  const primaryKredit = kreditList[0];
  const kopMutasi = buildKopRows(
    8,
    'LAPORAN MUTASI KAS & REKENING PROYEK',
    `${proyek.kode_proyek} — ${proyek.nama_proyek} | Periode: ${periodeLabel}`
  );

  interface MutasiEntry {
    sortDate: string;
    tgl: string;
    noBukti: string;
    keterangan: string;
    noCek: string;
    ca: string;
    debet: number;
    kredit: number;
  }

  const mutasiEntries: MutasiEntry[] = [];

  for (const t of proyek.termin ?? []) {
    if (t.status_penagihan === 'SP2D cair') {
      const tglRaw = t.tanggal_cair ?? t.tanggal_pengajuan ?? proyek.tanggal_mulai;
      mutasiEntries.push({
        sortDate: tglRaw || '9999-12-31',
        tgl: formatDateShort(tglRaw),
        noBukti: t.nomor_sp2d || t.nomor_surat_serah || `TRM-${t.nomor_termin}`,
        keterangan: `Termin ${t.nomor_termin} (${t.target_persentase}%) — ${proyek.nama_proyek}`,
        noCek: '',
        ca: proyek.kode_proyek,
        debet: toNum(t.nilai_tagihan),
        kredit: 0,
      });
    }
  }

  for (const po of pembelianList) {
    const tglRaw = po.tanggal_po || proyek.tanggal_mulai;
    mutasiEntries.push({
      sortDate: tglRaw || '9999-12-31',
      tgl: formatDateShort(tglRaw),
      noBukti: po.no_po,
      keterangan: po.catatan ? `Pembelian Material — ${po.catatan}` : `Pembelian Material (${po.no_po})`,
      noCek: '',
      ca: proyek.kode_proyek,
      debet: 0,
      kredit: toNum(po.total_nominal),
    });
  }

  mutasiEntries.sort((a, b) => a.sortDate.localeCompare(b.sortDate));

  const mutasiRows: SheetRowDef[] = [
    ...kopMutasi.rows,
    {
      cells: [
        { v: 'BANK', s: S.META_LABEL },
        { v: '', s: S.META_LABEL },
        { v: primaryKredit?.nama_bank ?? '', s: S.META_VALUE },
        { v: '', s: S.META_VALUE },
        { v: 'NO. REKENING', s: S.META_LABEL },
        { v: '', s: S.META_VALUE },
        { v: '', s: S.META_VALUE },
        { v: '', s: S.META_VALUE },
      ],
      height: 20,
    },
    {
      cells: [
        { v: 'NO. FASILITAS', s: S.META_LABEL },
        { v: '', s: S.META_LABEL },
        { v: primaryKredit?.nomor_fasilitas ?? '', s: S.META_VALUE },
        { v: '', s: S.META_VALUE },
        { v: 'KODE REKENING', s: S.META_LABEL },
        { v: '', s: S.META_VALUE },
        { v: '', s: S.META_VALUE },
        { v: '', s: S.META_VALUE },
      ],
      height: 20,
    },
    { cells: [{ v: '', s: S.DEFAULT }], height: 8 },
    {
      cells: [
        { v: 'TGL', s: S.TABLE_HEADER },
        { v: 'NO BUKTI', s: S.TABLE_HEADER },
        { v: 'KETERANGAN', s: S.TABLE_HEADER },
        { v: 'NO CEK / BLYT GIRO', s: S.TABLE_HEADER },
        { v: 'C/A', s: S.TABLE_HEADER },
        { v: 'DEBET (Rp)', s: S.TABLE_HEADER },
        { v: 'KREDIT (Rp)', s: S.TABLE_HEADER },
        { v: 'SALDO (Rp)', s: S.TABLE_HEADER },
      ],
      height: 26,
    },
    {
      cells: [
        { v: formatDateShort(proyek.rab?.tanggal_ditetapkan ?? proyek.tanggal_mulai), s: S.DATA_CENTER },
        { v: '', s: S.DATA_CENTER },
        { v: 'SALDO AWAL (PAGU RAB)', s: S.SUBTOTAL_LABEL },
        { v: '', s: S.DATA_CENTER },
        { v: proyek.kode_proyek, s: S.DATA_CENTER },
        { v: 0, s: S.DATA_CURRENCY },
        { v: 0, s: S.DATA_CURRENCY },
        { v: totalPaguRab, s: S.SUBTOTAL_CURRENCY },
      ],
      height: 22,
    },
  ];

  let runningSaldo = totalPaguRab;
  let totalDebet = 0;
  let totalKredit = 0;
  const firstTxRow = 13;

  if (mutasiEntries.length === 0) {
    mutasiRows.push({
      cells: [
        { v: '', s: S.DATA_CENTER },
        { v: '', s: S.DATA_CENTER },
        { v: '-', s: S.DATA_LEFT },
        { v: '', s: S.DATA_CENTER },
        { v: proyek.kode_proyek, s: S.DATA_CENTER },
        { v: 0, s: S.DATA_CURRENCY },
        { v: 0, s: S.DATA_CURRENCY },
        { v: runningSaldo, f: 'H12+F13-G13', s: S.DATA_CURRENCY },
      ],
      height: 21,
    });
  } else {
    mutasiEntries.forEach((item, idx) => {
      const rowNum = firstTxRow + idx;
      const prevRow = rowNum - 1;
      runningSaldo += item.debet - item.kredit;
      totalDebet += item.debet;
      totalKredit += item.kredit;

      mutasiRows.push({
        cells: [
          { v: item.tgl, s: S.DATA_CENTER },
          { v: item.noBukti, s: S.DATA_CENTER },
          { v: item.keterangan, s: S.DATA_LEFT },
          { v: item.noCek, s: S.DATA_CENTER },
          { v: item.ca, s: S.DATA_CENTER },
          { v: item.debet, s: S.DATA_CURRENCY },
          { v: item.kredit, s: S.DATA_CURRENCY },
          { v: runningSaldo, f: `H${prevRow}+F${rowNum}-G${rowNum}`, s: S.DATA_CURRENCY },
        ],
        height: 22,
      });
    });
  }

  const lastTxRow = firstTxRow + Math.max(mutasiEntries.length, 1) - 1;
  mutasiRows.push({
    cells: [
      { v: '', s: S.GRAND_TOTAL_LABEL },
      { v: '', s: S.GRAND_TOTAL_LABEL },
      { v: 'TOTAL MUTASI & SALDO AKHIR', s: S.GRAND_TOTAL_LABEL },
      { v: '', s: S.GRAND_TOTAL_LABEL },
      { v: '', s: S.GRAND_TOTAL_LABEL },
      { v: totalDebet, f: `SUM(F${firstTxRow}:F${lastTxRow})`, s: S.GRAND_TOTAL_CURRENCY },
      { v: totalKredit, f: `SUM(G${firstTxRow}:G${lastTxRow})`, s: S.GRAND_TOTAL_CURRENCY },
      { v: runningSaldo, f: `H${lastTxRow}`, s: S.GRAND_TOTAL_CURRENCY },
    ],
    height: 25,
  });

  // =========================================================================
  // SHEET 3: JADWAL TERMIN & SP2D
  // =========================================================================
  const kopTermin = buildKopRows(
    7,
    'REKAP JADWAL TERMIN, PENAGIHAN & SP2D',
    `${proyek.kode_proyek} — ${proyek.nama_proyek} | Realisasi Fisik: ${rekapProgres.persentase_realisasi_terakhir}%`
  );

  const terminList = proyek.termin ?? [];
  const totalNilaiTagihan = terminList.reduce((acc, t) => acc + toNum(t.nilai_tagihan), 0);

  const terminRows: SheetRowDef[] = [
    ...kopTermin.rows,
    {
      cells: [
        { v: 'Termin Cair', s: S.META_LABEL },
        { v: `${rekapTermin.termin_cair} / ${rekapTermin.total_termin}`, s: S.META_VALUE },
        { v: 'Total Cair (Rp)', s: S.META_LABEL },
        { v: toNum(rekapTermin.total_tagihan_cair), s: S.DATA_CURRENCY },
        { v: 'Sisa Tagihan (Rp)', s: S.META_LABEL },
        { v: toNum(rekapTermin.sisa_tagihan), s: S.DATA_CURRENCY },
        { v: `Status: ${ew.status}`, s: S.META_VALUE },
      ],
      height: 20,
    },
    { cells: [{ v: '', s: S.DEFAULT }], height: 8 },
    {
      cells: [
        { v: 'NO TERMIN', s: S.TABLE_HEADER },
        { v: 'TARGET (%)', s: S.TABLE_HEADER },
        { v: 'NILAI TAGIHAN (Rp)', s: S.TABLE_HEADER },
        { v: 'TENGGAT WAKTU', s: S.TABLE_HEADER },
        { v: 'STATUS PENAGIHAN', s: S.TABLE_HEADER },
        { v: 'NOMOR SP2D', s: S.TABLE_HEADER },
        { v: 'TANGGAL CAIR', s: S.TABLE_HEADER },
      ],
      height: 26,
    },
  ];

  const firstTerminRow = 11;
  if (terminList.length === 0) {
    terminRows.push({
      cells: [
        { v: '-', s: S.DATA_CENTER },
        { v: 0, s: S.DATA_PERCENT },
        { v: 0, s: S.DATA_CURRENCY },
        { v: '-', s: S.DATA_CENTER },
        { v: '-', s: S.DATA_CENTER },
        { v: '-', s: S.DATA_CENTER },
        { v: '-', s: S.DATA_CENTER },
      ],
      height: 21,
    });
  } else {
    for (const t of terminList) {
      terminRows.push({
        cells: [
          { v: t.nomor_termin, s: S.DATA_CENTER },
          { v: toNum(t.target_persentase), s: S.DATA_PERCENT },
          { v: toNum(t.nilai_tagihan), s: S.DATA_CURRENCY },
          { v: formatDateShort(t.tenggat_waktu), s: S.DATA_CENTER },
          { v: t.status_penagihan, s: S.DATA_CENTER },
          { v: t.nomor_sp2d ?? '-', s: S.DATA_CENTER },
          { v: formatDateShort(t.tanggal_cair), s: S.DATA_CENTER },
        ],
        height: 21,
      });
    }
  }

  const lastTerminRow = firstTerminRow + Math.max(terminList.length, 1) - 1;
  terminRows.push({
    cells: [
      { v: 'TOTAL', s: S.GRAND_TOTAL_LABEL },
      { v: '', s: S.GRAND_TOTAL_LABEL },
      { v: totalNilaiTagihan, f: `SUM(C${firstTerminRow}:C${lastTerminRow})`, s: S.GRAND_TOTAL_CURRENCY },
      { v: '', s: S.GRAND_TOTAL_LABEL },
      { v: '', s: S.GRAND_TOTAL_LABEL },
      { v: '', s: S.GRAND_TOTAL_LABEL },
      { v: '', s: S.GRAND_TOTAL_LABEL },
    ],
    height: 25,
  });

  // =========================================================================
  // SHEET 4: FASILITAS KREDIT BANK (Status: Disetujui=Hijau, Ditolak=Merah, Diajukan=Kuning)
  // =========================================================================
  const kopKredit = buildKopRows(
    8,
    'REKAP KOORDINASI & FASILITAS KREDIT BANK',
    `${proyek.kode_proyek} — ${proyek.nama_proyek} | Periode: ${periodeLabel}`
  );

  const totalPlafon = kreditList.reduce((acc, k) => acc + toNum(k.plafon_kredit), 0);

  const kreditRows: SheetRowDef[] = [
    ...kopKredit.rows,
    {
      cells: [
        { v: 'NAMA BANK', s: S.TABLE_HEADER },
        { v: 'NO. FASILITAS', s: S.TABLE_HEADER },
        { v: 'PLAFON KREDIT (Rp)', s: S.TABLE_HEADER },
        { v: 'TENOR (BLN)', s: S.TABLE_HEADER },
        { v: 'BUNGA (%)', s: S.TABLE_HEADER },
        { v: 'JATUH TEMPO BARU', s: S.TABLE_HEADER },
        { v: 'STATUS', s: S.TABLE_HEADER },
        { v: 'CATATAN KESEPAKATAN', s: S.TABLE_HEADER },
      ],
      height: 26,
    },
  ];

  const firstKreditRow = 9;
  if (kreditList.length === 0) {
    kreditRows.push({
      cells: [
        { v: '-', s: S.DATA_CENTER },
        { v: '-', s: S.DATA_CENTER },
        { v: 0, s: S.DATA_CURRENCY },
        { v: 0, s: S.DATA_CENTER },
        { v: '-', s: S.DATA_CENTER },
        { v: '-', s: S.DATA_CENTER },
        { v: '-', s: S.DATA_CENTER },
        { v: '-', s: S.DATA_LEFT },
      ],
      height: 21,
    });
  } else {
    for (const k of kreditList) {
      kreditRows.push({
        cells: [
          { v: k.nama_bank, s: S.DATA_LEFT },
          { v: k.nomor_fasilitas ?? '-', s: S.DATA_CENTER },
          { v: toNum(k.plafon_kredit), s: S.DATA_CURRENCY },
          { v: toNum(k.tenor_bulan), s: S.DATA_CENTER },
          {
            v: k.suku_bunga !== null ? toNum(k.suku_bunga) : '-',
            s: k.suku_bunga !== null ? S.DATA_PERCENT : S.DATA_CENTER,
          },
          { v: formatDateShort(k.tanggal_jatuh_tempo_baru), s: S.DATA_CENTER },
          { v: k.status_koordinasi, s: getCreditStatusStyle(k.status_koordinasi) },
          { v: k.catatan_kesepakatan ?? '-', s: S.DATA_LEFT },
        ],
        height: 22,
      });
    }
  }

  const lastKreditRow = firstKreditRow + Math.max(kreditList.length, 1) - 1;
  kreditRows.push({
    cells: [
      { v: 'TOTAL PLAFON', s: S.GRAND_TOTAL_LABEL },
      { v: '', s: S.GRAND_TOTAL_LABEL },
      { v: totalPlafon, f: `SUM(C${firstKreditRow}:C${lastKreditRow})`, s: S.GRAND_TOTAL_CURRENCY },
      { v: '', s: S.GRAND_TOTAL_LABEL },
      { v: '', s: S.GRAND_TOTAL_LABEL },
      { v: '', s: S.GRAND_TOTAL_LABEL },
      { v: '', s: S.GRAND_TOTAL_LABEL },
      { v: '', s: S.GRAND_TOTAL_LABEL },
    ],
    height: 25,
  });

  return buildXlsxBlob([
    {
      name: 'Laba Rugi Proyek',
      rows: lrRows,
      colWidths: [10, 48, 28],
      merges: kopLr.merges,
      orientation: 'portrait',
    },
    {
      name: 'Mutasi Kas & Bank',
      rows: mutasiRows,
      colWidths: [14, 22, 42, 20, 16, 20, 20, 22],
      merges: [...kopMutasi.merges, 'A8:B8', 'C8:D8', 'F8:H8', 'A9:B9', 'C9:D9', 'F9:H9'],
      orientation: 'landscape',
    },
    {
      name: 'Jadwal Termin & SP2D',
      rows: terminRows,
      colWidths: [13, 14, 24, 18, 20, 24, 18],
      merges: kopTermin.merges,
      orientation: 'landscape',
    },
    {
      name: 'Fasilitas Kredit Bank',
      rows: kreditRows,
      colWidths: [20, 22, 22, 13, 13, 18, 16, 38],
      merges: kopKredit.merges,
      orientation: 'landscape',
    },
  ]);
}

import {
  type IRunOptions,
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { strToU8, zipSync } from 'fflate';
import PDFDocument from 'pdfkit';

export type Cell = string | number | null | undefined;

/** A table to export, with a title and a short summary line. */
export interface ExportTable {
  title: string;
  subtitle: string;
  headers: readonly string[];
  rows: Cell[][];
  /** Column indexes shown in page-based formats (PDF, Word, PowerPoint), which cannot fit every column. */
  summaryColumns: readonly number[];
  /** Counts shown on the PowerPoint title slide, e.g. tasks per status. */
  highlights: { label: string; value: number }[];
}

const BRAND = '4F46E5';
const INK = '1F2937';
const MUTED = '6B7280';

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

function text(v: Cell): string {
  if (v === null || v === undefined) return '';
  return typeof v === 'number' ? String(v) : v;
}

function allowedInXml(code: number): boolean {
  // Tab, LF and CR are the only control characters XML 1.0 allows.
  if (code === 0x09 || code === 0x0a || code === 0x0d) return true;
  if (code < 0x20) return false;
  if (code >= 0xd800 && code <= 0xdfff) return false;
  return code !== 0xfffe && code !== 0xffff;
}

/** Escapes XML and drops characters XML 1.0 does not allow. */
function xml(v: string): string {
  let clean = '';
  for (const ch of v) if (allowedInXml(ch.codePointAt(0) ?? 0)) clean += ch;
  return clean
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function zip(files: Record<string, string>): Uint8Array {
  return zipSync(
    Object.fromEntries(Object.entries(files).map(([name, body]) => [name, strToU8(body)])),
    { level: 6 },
  );
}

const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

function pick(table: ExportTable, row: readonly Cell[]): string[] {
  return table.summaryColumns.map((i) => text(row[i]));
}

// ---------------------------------------------------------------------------
// Excel (.xlsx): one sheet, bold frozen header with a filter, sized columns.
// ---------------------------------------------------------------------------

function columnName(index: number): string {
  let n = index + 1;
  let name = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    name = String.fromCharCode(65 + r) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

export function toXlsx(table: ExportTable): Uint8Array {
  const all = [table.headers.map(String), ...table.rows.map((r) => r.map(text))];
  const lastCol = columnName(table.headers.length - 1);
  const lastRow = all.length;
  const widths = table.headers.map((_h, c) =>
    Math.min(60, Math.max(8, ...all.slice(0, 200).map((r) => (r[c] ?? '').length + 2))),
  );
  const cell = (r: number, c: number, raw: Cell, header: boolean) => {
    const ref = `${columnName(c)}${String(r + 1)}`;
    if (!header && typeof raw === 'number' && Number.isFinite(raw))
      return `<c r="${ref}"><v>${String(raw)}</v></c>`;
    const value = text(raw);
    if (!header && value === '') return '';
    return `<c r="${ref}" t="inlineStr"${header ? ' s="1"' : ' s="2"'}><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
  };
  const rows = [
    `<row r="1">${table.headers.map((h, c) => cell(0, c, h, true)).join('')}</row>`,
    ...table.rows.map(
      (row, i) =>
        `<row r="${String(i + 2)}">${row.map((v, c) => cell(i + 1, c, v, false)).join('')}</row>`,
    ),
  ];
  const sheet = `${XML_HEAD}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths
    .map(
      (w, i) =>
        `<col min="${String(i + 1)}" max="${String(i + 1)}" width="${String(w)}" customWidth="1"/>`,
    )
    .join(
      '',
    )}</cols><sheetData>${rows.join('')}</sheetData><autoFilter ref="A1:${lastCol}${String(lastRow)}"/></worksheet>`;
  return zip({
    '[Content_Types].xml': `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML_HEAD}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Tasks" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">Tasks!$A$1:$${lastCol}$${String(lastRow)}</definedName></definedNames></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${XML_HEAD}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${BRAND}"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="0"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    'xl/worksheets/sheet1.xml': sheet,
  });
}

// ---------------------------------------------------------------------------
// PowerPoint (.pptx): a title slide with highlights, then table slides.
// ---------------------------------------------------------------------------

const NS =
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const SLIDE_W = 12192000;
const SLIDE_H = 6858000;
const ROWS_PER_SLIDE = 10;
const EMPTY_TREE =
  '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';

/** Word text run; options are typed so `bold` is not read as String.prototype.bold. */
function wordRun(options: IRunOptions): TextRun {
  return new TextRun(options);
}

function run(value: string, size: number, color: string, bold = false): string {
  return `<a:r><a:rPr lang="en-US" sz="${String(size)}"${bold ? ' b="1"' : ''} dirty="0"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${xml(value)}</a:t></a:r>`;
}

function shape(
  id: number,
  x: number,
  y: number,
  w: number,
  h: number,
  paragraphs: string[],
  fill?: string,
  anchor = 't',
): string {
  return `<p:sp><p:nvSpPr><p:cNvPr id="${String(id)}" name="Shape ${String(id)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${String(x)}" y="${String(y)}"/><a:ext cx="${String(w)}" cy="${String(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${
    fill ? `<a:solidFill><a:srgbClr val="${fill}"/></a:solidFill>` : '<a:noFill/>'
  }</p:spPr><p:txBody><a:bodyPr wrap="square" lIns="91440" tIns="45720" rIns="91440" bIns="45720" anchor="${anchor}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paragraphs
    .map((p) => `<a:p>${p}</a:p>`)
    .join('')}</p:txBody></p:sp>`;
}

function tableFrame(id: number, headers: string[], rows: string[][]): string {
  const x = 457200;
  const y = 1371600;
  const w = SLIDE_W - 2 * x;
  const weights = headers.map((h) => (h === 'Title' ? 3.2 : h === 'Assignees' ? 2 : 1.2));
  const total = weights.reduce((a, b) => a + b, 0);
  const cols = weights.map((wt) => Math.floor((w * wt) / total));
  const rowH = 420000;
  const tc = (value: string, header: boolean, band: boolean) =>
    `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p>${run(value, header ? 1200 : 1100, header ? 'FFFFFF' : INK, header)}</a:p></a:txBody><a:tcPr marL="76200" marR="76200" marT="45720" marB="45720" anchor="ctr"><a:solidFill><a:srgbClr val="${
      header ? BRAND : band ? 'F3F4F6' : 'FFFFFF'
    }"/></a:solidFill></a:tcPr></a:tc>`;
  const tr = (cells: string[], header: boolean, band: boolean) =>
    `<a:tr h="${String(rowH)}">${cells.map((c) => tc(c, header, band)).join('')}</a:tr>`;
  return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${String(id)}" name="Tasks table"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${String(x)}" y="${String(y)}"/><a:ext cx="${String(w)}" cy="${String(rowH * (rows.length + 1))}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>${cols
    .map((c) => `<a:gridCol w="${String(c)}"/>`)
    .join(
      '',
    )}</a:tblGrid>${tr(headers, true, false)}${rows.map((r, i) => tr(r, false, i % 2 === 1)).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
}

function slide(tree: string): string {
  return `${XML_HEAD}<p:sld ${NS}><p:cSld><p:spTree>${EMPTY_TREE}${tree}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
}

const THEME = `${XML_HEAD}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="TaskForge"><a:themeElements><a:clrScheme name="TaskForge"><a:dk1><a:srgbClr val="${INK}"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="111827"/></a:dk2><a:lt2><a:srgbClr val="F3F4F6"/></a:lt2><a:accent1><a:srgbClr val="${BRAND}"/></a:accent1><a:accent2><a:srgbClr val="A855F7"/></a:accent2><a:accent3><a:srgbClr val="0EA5E9"/></a:accent3><a:accent4><a:srgbClr val="10B981"/></a:accent4><a:accent5><a:srgbClr val="F59E0B"/></a:accent5><a:accent6><a:srgbClr val="EF4444"/></a:accent6><a:hlink><a:srgbClr val="${BRAND}"/></a:hlink><a:folHlink><a:srgbClr val="7C3AED"/></a:folHlink></a:clrScheme><a:fontScheme name="TaskForge"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="TaskForge"><a:fillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${'<a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>'.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;

export function toPptx(table: ExportTable): Uint8Array {
  const headers = table.summaryColumns.map((i) => table.headers[i] ?? '');
  const rows = table.rows.map((r) =>
    pick(table, r).map((v) => (v.length > 80 ? `${v.slice(0, 77)}…` : v)),
  );
  const pages: string[][][] = [];
  for (let i = 0; i < rows.length; i += ROWS_PER_SLIDE)
    pages.push(rows.slice(i, i + ROWS_PER_SLIDE));
  if (pages.length === 0) pages.push([]);

  const highlights = table.highlights.slice(0, 4);
  const cardW = 2560320;
  const gap = 228600;
  const cardsX = (SLIDE_W - highlights.length * cardW - (highlights.length - 1) * gap) / 2;
  const titleSlide = slide(
    shape(2, 0, 0, SLIDE_W, SLIDE_H, [''], BRAND) +
      shape(
        3,
        685800,
        1600200,
        SLIDE_W - 1371600,
        1143000,
        [run(table.title, 4400, 'FFFFFF', true)],
        undefined,
        'b',
      ) +
      shape(4, 685800, 2743200, SLIDE_W - 1371600, 640080, [run(table.subtitle, 2000, 'E0E7FF')]) +
      highlights
        .map((h, i) =>
          shape(
            5 + i,
            Math.round(cardsX + i * (cardW + gap)),
            4114800,
            cardW,
            1280160,
            [run(String(h.value), 3600, BRAND, true), run(h.label, 1400, MUTED)],
            'FFFFFF',
            'ctr',
          ),
        )
        .join(''),
  );
  const tableSlides = pages.map((page, i) =>
    slide(
      shape(2, 0, 0, SLIDE_W, 1097280, [''], BRAND) +
        shape(
          3,
          457200,
          228600,
          SLIDE_W - 914400,
          685800,
          [
            run(
              `${table.title} — ${String(i + 1)} of ${String(pages.length)}`,
              2400,
              'FFFFFF',
              true,
            ),
          ],
          undefined,
          'ctr',
        ) +
        (page.length > 0
          ? tableFrame(4, headers, page)
          : shape(4, 457200, 1371600, SLIDE_W - 914400, 914400, [
              run('No tasks to show.', 1800, MUTED),
            ])),
    ),
  );
  const slides = [titleSlide, ...tableSlides];

  const files: Record<string, string> = {
    '[Content_Types].xml': `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${slides
      .map(
        (_s, i) =>
          `<Override PartName="/ppt/slides/slide${String(i + 1)}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`,
      )
      .join('')}</Types>`,
    '_rels/.rels': `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>`,
    'ppt/presentation.xml': `${XML_HEAD}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides
      .map((_s, i) => `<p:sldId id="${String(256 + i)}" r:id="rId${String(i + 3)}"/>`)
      .join(
        '',
      )}</p:sldIdLst><p:sldSz cx="${String(SLIDE_W)}" cy="${String(SLIDE_H)}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
    'ppt/_rels/presentation.xml.rels': `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>${slides
      .map(
        (_s, i) =>
          `<Relationship Id="rId${String(i + 3)}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${String(i + 1)}.xml"/>`,
      )
      .join('')}</Relationships>`,
    'ppt/slideMasters/slideMaster1.xml': `${XML_HEAD}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${EMPTY_TREE}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`,
    'ppt/slideMasters/_rels/slideMaster1.xml.rels': `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>`,
    'ppt/slideLayouts/slideLayout1.xml': `${XML_HEAD}<p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${EMPTY_TREE}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`,
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels': `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`,
    'ppt/theme/theme1.xml': THEME,
  };
  slides.forEach((body, i) => {
    files[`ppt/slides/slide${String(i + 1)}.xml`] = body;
    files[`ppt/slides/_rels/slide${String(i + 1)}.xml.rels`] =
      `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`;
  });
  return zip(files);
}

// ---------------------------------------------------------------------------
// PDF: landscape A4 with a repeating header row and page numbers.
// ---------------------------------------------------------------------------

// The built-in PDF fonts use Windows-1252; other characters would print as
// garbage, so they become "?". Word, Excel and PowerPoint exports keep them.
const CP1252_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');

export function pdfText(v: string): string {
  let out = '';
  for (const ch of v) {
    const code = ch.codePointAt(0) ?? 0;
    out += code === 0x0a || (code >= 0x20 && code < 0x100) || CP1252_EXTRA.has(ch) ? ch : '?';
  }
  return out;
}

export function toPdf(table: ExportTable): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 36,
      bufferPages: true,
      info: { Title: table.title, Producer: 'TaskForge' },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => {
      resolve(Buffer.concat(chunks));
    });
    doc.on('error', reject);

    const headers = table.summaryColumns.map((i) => table.headers[i] ?? '');
    const weights = headers.map((h) => (h === 'Title' ? 3.4 : h === 'Assignees' ? 2.2 : 1.1));
    const left = doc.page.margins.left;
    const width = doc.page.width - left - doc.page.margins.right;
    const total = weights.reduce((a, b) => a + b, 0);
    const cols = weights.map((w) => (width * w) / total);
    const pad = 5;
    const bottom = () => doc.page.height - doc.page.margins.bottom - 20;

    doc.rect(0, 0, doc.page.width, 78).fill(`#${BRAND}`);
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(20)
      .text(pdfText(table.title), left, 22);
    doc.font('Helvetica').fontSize(10).fillColor('#E0E7FF').text(pdfText(table.subtitle), left, 50);
    let y = 96;

    const drawHeader = () => {
      doc.rect(left, y, width, 22).fill(`#${BRAND}`);
      let x = left;
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#FFFFFF');
      headers.forEach((h, i) => {
        doc.text(pdfText(h), x + pad, y + 7, {
          width: (cols[i] ?? 0) - 2 * pad,
          lineBreak: false,
          ellipsis: true,
        });
        x += cols[i] ?? 0;
      });
      y += 22;
    };
    drawHeader();

    doc.font('Helvetica').fontSize(9);
    table.rows.forEach((row, r) => {
      const cells = pick(table, row).map(pdfText);
      const heights = cells.map((c, i) =>
        doc.heightOfString(c, { width: (cols[i] ?? 0) - 2 * pad }),
      );
      const h = Math.min(Math.max(...heights, 10) + 2 * pad, 120);
      if (y + h > bottom()) {
        doc.addPage();
        y = doc.page.margins.top;
        drawHeader();
        doc.font('Helvetica').fontSize(9);
      }
      if (r % 2 === 1) doc.rect(left, y, width, h).fill('#F3F4F6');
      let x = left;
      doc.fillColor(`#${INK}`);
      cells.forEach((c, i) => {
        doc.text(c, x + pad, y + pad, {
          width: (cols[i] ?? 0) - 2 * pad,
          height: h - 2 * pad,
          ellipsis: true,
        });
        x += cols[i] ?? 0;
      });
      y += h;
    });
    if (table.rows.length === 0) {
      doc.fillColor(`#${MUTED}`).text('No tasks to show.', left, y + 12);
    }

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(`#${MUTED}`)
        .text(
          `Page ${String(i + 1)} of ${String(range.count)} · TaskForge`,
          left,
          doc.page.height - doc.page.margins.bottom - 10,
          { width, align: 'right', lineBreak: false },
        );
    }
    doc.end();
  });
}

// ---------------------------------------------------------------------------
// Word (.docx): landscape document with a title, summary and a styled table.
// ---------------------------------------------------------------------------

export function toDocx(table: ExportTable): Promise<Buffer> {
  const headers = table.summaryColumns.map((i) => table.headers[i] ?? '');
  const border = { style: BorderStyle.SINGLE, size: 4, color: 'E5E7EB' };
  const borders = { top: border, bottom: border, left: border, right: border };
  const cell = (value: string, header: boolean, band: boolean) =>
    new TableCell({
      borders,
      shading: {
        type: ShadingType.CLEAR,
        color: 'auto',
        fill: header ? BRAND : band ? 'F3F4F6' : 'FFFFFF',
      },
      margins: { top: 60, bottom: 60, left: 100, right: 100 },
      children: [
        new Paragraph({
          children: [
            wordRun({ text: value, bold: header, color: header ? 'FFFFFF' : INK, size: 18 }),
          ],
        }),
      ],
    });
  const doc = new Document({
    creator: 'TaskForge',
    title: table.title,
    sections: [
      {
        properties: { page: { size: { orientation: PageOrientation.LANDSCAPE } } },
        children: [
          new Paragraph({
            heading: HeadingLevel.TITLE,
            children: [wordRun({ text: table.title, color: BRAND, bold: true })],
          }),
          new Paragraph({
            spacing: { after: 200 },
            children: [wordRun({ text: table.subtitle, color: MUTED })],
          }),
          new Paragraph({
            spacing: { after: 200 },
            children: table.highlights.flatMap((h, i) => [
              wordRun({ text: `${i === 0 ? '' : '   ·   '}${h.label}: `, color: MUTED }),
              wordRun({ text: String(h.value), bold: true }),
            ]),
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                tableHeader: true,
                children: headers.map((h) => cell(h, true, false)),
              }),
              ...table.rows.map(
                (row, i) =>
                  new TableRow({
                    cantSplit: true,
                    children: pick(table, row).map((v) => cell(v, false, i % 2 === 1)),
                  }),
              ),
            ],
          }),
          ...(table.rows.length === 0
            ? [
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  children: [new TextRun('No tasks to show.')],
                }),
              ]
            : []),
        ],
      },
    ],
  });
  return Packer.toBuffer(doc);
}

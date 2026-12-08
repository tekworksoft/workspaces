import { AI_DOCUMENT_MAX_CHARS } from '@taskforge/shared';
import { strFromU8, unzipSync } from 'fflate';

/** Largest file the AI assistant will read in the browser. */
export const READABLE_MAX_BYTES = 10 * 1024 * 1024;

const TEXT_EXTENSIONS = [
  'txt',
  'md',
  'markdown',
  'csv',
  'tsv',
  'json',
  'xml',
  'yaml',
  'yml',
  'log',
];
const OFFICE_EXTENSIONS = ['docx', 'pptx', 'xlsx', 'pdf'];

function extension(name: string): string {
  const i = name.lastIndexOf('.');
  return i === -1 ? '' : name.slice(i + 1).toLowerCase();
}

/** Whether the assistant can read this attachment's text. */
export function isReadable(fileName: string, mimeType: string, sizeBytes: number): boolean {
  if (sizeBytes > READABLE_MAX_BYTES) return false;
  const ext = extension(fileName);
  return (
    TEXT_EXTENSIONS.includes(ext) || OFFICE_EXTENSIONS.includes(ext) || mimeType.startsWith('text/')
  );
}

function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, '&');
}

/** Text of the elements named `tag` (e.g. "w:t"), one paragraph per `para` element. */
function xmlText(xml: string, para: string, tag: string): string {
  const open = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g');
  return xml
    .split(`</${para}>`)
    .map((chunk) => [...chunk.matchAll(open)].map((m) => decodeEntities(m[1] ?? '')).join(''))
    .filter((line) => line.trim() !== '')
    .join('\n');
}

function docxText(bytes: Uint8Array): string {
  const files = unzipSync(bytes, { filter: (f) => f.name === 'word/document.xml' });
  const doc = files['word/document.xml'];
  return doc ? xmlText(strFromU8(doc), 'w:p', 'w:t') : '';
}

function pptxText(bytes: Uint8Array): string {
  const files = unzipSync(bytes, { filter: (f) => /^ppt\/slides\/slide\d+\.xml$/.test(f.name) });
  return Object.keys(files)
    .sort((a, b) => Number(/\d+/.exec(a)?.[0]) - Number(/\d+/.exec(b)?.[0]))
    .map((name, i) => {
      const body = files[name];
      return `Slide ${String(i + 1)}:\n${body ? xmlText(strFromU8(body), 'a:p', 'a:t') : ''}`;
    })
    .join('\n\n');
}

async function xlsxText(blob: Blob): Promise<string> {
  const { readSheet } = await import('read-excel-file/browser');
  const rows = await readSheet(blob);
  return rows
    .slice(0, 2000)
    .map((row) =>
      row
        .map((c) =>
          c instanceof Date ? c.toISOString().slice(0, 10) : c === null ? '' : String(c),
        )
        .join('\t'),
    )
    .join('\n');
}

async function pdfText(bytes: Uint8Array): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).toString();
  const loading = pdfjs.getDocument({ data: bytes });
  const doc = await loading.promise;
  const pages: string[] = [];
  let total = 0;
  for (let n = 1; n <= Math.min(doc.numPages, 100) && total < AI_DOCUMENT_MAX_CHARS; n += 1) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : ''))
      .join('')
      .trim();
    pages.push(`Page ${String(n)}:\n${text}`);
    total += text.length;
  }
  await loading.destroy();
  return pages.join('\n\n');
}

/**
 * Extracts readable text from a downloaded attachment, capped at the length
 * the AI accepts. Returns null for formats that cannot be read.
 */
export async function extractText(blob: Blob, fileName: string): Promise<string | null> {
  const ext = extension(fileName);
  let text: string;
  if (ext === 'docx') text = docxText(new Uint8Array(await blob.arrayBuffer()));
  else if (ext === 'pptx') text = pptxText(new Uint8Array(await blob.arrayBuffer()));
  else if (ext === 'xlsx') text = await xlsxText(blob);
  else if (ext === 'pdf') text = await pdfText(new Uint8Array(await blob.arrayBuffer()));
  else if (TEXT_EXTENSIONS.includes(ext) || blob.type.startsWith('text/')) text = await blob.text();
  else return null;
  const clean = text.replace(/\r\n/g, '\n').trim();
  return clean.length > AI_DOCUMENT_MAX_CHARS
    ? `${clean.slice(0, AI_DOCUMENT_MAX_CHARS - 40)}\n…(rest of the file not included)`
    : clean;
}

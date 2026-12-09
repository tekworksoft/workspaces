import { formatMoney, type Currency } from '@taskforge/shared';
import PDFDocument from 'pdfkit';
import { pdfText } from '../data/exporters.js';

export interface InvoiceData {
  number: string;
  issuedAt: string;
  paidAt: string | null;
  status: string;
  currency: Currency;
  amount: number;
  subtotal: number | null;
  tax: number;
  lineItems: { description: string; amount: number }[];
  periodStart: string | null;
  periodEnd: string | null;
  workspaceName: string;
  ownerName: string | null;
  ownerEmail: string;
  method: string | null;
  reference: string | null;
  sellerDetails: string;
}

const BRAND = '#4A4EDB';
const INK = '#12161F';
const MUTED = '#515561';

const day = (iso: string | null) => (iso ? iso.slice(0, 10) : '—');

/** A one-page A4 invoice. */
export function invoicePdf(inv: InvoiceData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 50,
      info: { Title: `Invoice ${inv.number}`, Producer: 'TaskForge' },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => {
      resolve(Buffer.concat(chunks));
    });
    doc.on('error', reject);

    const left = doc.page.margins.left;
    const width = doc.page.width - left - doc.page.margins.right;

    doc.rect(0, 0, doc.page.width, 90).fill(BRAND);
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(24).text('TaskForge', left, 30);
    doc
      .font('Helvetica')
      .fontSize(10)
      .text(pdfText(`Invoice ${inv.number}`), left, 36, { width, align: 'right' })
      .text(inv.status === 'paid' ? 'PAID' : inv.status.toUpperCase(), left, 52, {
        width,
        align: 'right',
      });

    let y = 115;
    doc.fillColor(MUTED).fontSize(9).text('FROM', left, y);
    doc.text('BILLED TO', left + width / 2, y);
    y += 14;
    doc.fillColor(INK).fontSize(10);
    const seller = inv.sellerDetails.trim() || 'TaskForge by Tekworksoft';
    doc.text(pdfText(seller), left, y, { width: width / 2 - 10 });
    const sellerBottom = doc.y;
    doc.text(
      pdfText([inv.workspaceName, inv.ownerName ?? '', inv.ownerEmail].filter(Boolean).join('\n')),
      left + width / 2,
      y,
      { width: width / 2 },
    );
    y = Math.max(sellerBottom, doc.y) + 24;

    const meta: [string, string][] = [
      ['Issued', day(inv.issuedAt)],
      ['Paid', day(inv.paidAt)],
      ['Service period', `${day(inv.periodStart)} to ${day(inv.periodEnd)}`],
      ['Payment', [inv.method, inv.reference].filter(Boolean).join(' · ') || '—'],
    ];
    for (const [k, v] of meta) {
      doc.fillColor(MUTED).fontSize(9).text(k, left, y, { width: 110 });
      doc
        .fillColor(INK)
        .fontSize(10)
        .text(pdfText(v), left + 110, y, { width: width - 110 });
      y = doc.y + 6;
    }

    y += 14;
    doc.rect(left, y, width, 24).fill('#F1F4FF');
    doc.fillColor(INK).font('Helvetica-Bold').fontSize(10);
    doc.text('Description', left + 10, y + 7);
    doc.text('Amount', left, y + 7, { width: width - 10, align: 'right' });
    y += 32;
    doc.font('Helvetica');
    for (const line of inv.lineItems) {
      doc.text(pdfText(line.description), left + 10, y, { width: width - 140 });
      doc.text(formatMoney(line.amount, inv.currency), left, y, {
        width: width - 10,
        align: 'right',
      });
      y = doc.y + 10;
    }
    doc
      .moveTo(left, y)
      .lineTo(left + width, y)
      .strokeColor('#E0E6FF')
      .stroke();
    y += 10;
    doc.font('Helvetica-Bold').fontSize(12);
    doc.text('Total', left + 10, y);
    doc.text(formatMoney(inv.amount, inv.currency), left, y, { width: width - 10, align: 'right' });

    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(MUTED)
      .text(
        'Thank you for using TaskForge. Questions about this invoice? Reply to your receipt email.',
        left,
        doc.page.height - doc.page.margins.bottom - 20,
        { width, align: 'center' },
      );
    doc.end();
  });
}

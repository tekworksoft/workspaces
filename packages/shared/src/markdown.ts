import { sanitizeRichText, type RichTextMark, type RichTextNode } from './rich-text.js';

/**
 * Converts the Markdown subset produced by AI responses (headings, lists, task
 * lists, code fences, quotes, bold/italic/code/links) into a rich-text document.
 * The result always goes through `sanitizeRichText`.
 */
export function markdownToDoc(markdown: string): RichTextNode {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const blocks: RichTextNode[] = [];
  let i = 0;

  const paragraph = (text: string): RichTextNode => {
    const content = parseInline(text);
    return content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' };
  };

  while (i < lines.length) {
    const line = lines[i] ?? '';
    const fence = /^```\s*([\w+-]*)\s*$/.exec(line);
    if (fence) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i] ?? '')) code.push(lines[i++] ?? '');
      i++;
      const text = code.join('\n');
      blocks.push({
        type: 'codeBlock',
        ...(fence[1] ? { attrs: { language: fence[1] } } : {}),
        ...(text ? { content: [{ type: 'text', text }] } : {}),
      });
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push({
        type: 'heading',
        attrs: { level: (heading[1] ?? '#').length },
        content: parseInline(heading[2] ?? ''),
      });
      i++;
      continue;
    }
    if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) {
      blocks.push({ type: 'horizontalRule' });
      i++;
      continue;
    }
    if (/^>\s?/.test(line)) {
      const quoted: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i] ?? ''))
        quoted.push((lines[i++] ?? '').replace(/^>\s?/, ''));
      blocks.push({ type: 'blockquote', content: [paragraph(quoted.join(' '))] });
      continue;
    }
    if (/^\s*[-*+]\s+\[[ xX]\]\s+/.test(line)) {
      const items: RichTextNode[] = [];
      while (i < lines.length && /^\s*[-*+]\s+\[[ xX]\]\s+/.test(lines[i] ?? '')) {
        const m = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(lines[i++] ?? '');
        items.push({
          type: 'taskItem',
          attrs: { checked: (m?.[1] ?? ' ') !== ' ' },
          content: [paragraph(m?.[2] ?? '')],
        });
      }
      blocks.push({ type: 'taskList', content: items });
      continue;
    }
    const listMatch = /^\s*([-*+]|\d+[.)])\s+/.exec(line);
    if (listMatch) {
      const ordered = /\d/.test(listMatch[1] ?? '');
      const pattern = ordered ? /^\s*\d+[.)]\s+(.*)$/ : /^\s*[-*+]\s+(.*)$/;
      const items: RichTextNode[] = [];
      while (i < lines.length && pattern.test(lines[i] ?? '')) {
        items.push({
          type: 'listItem',
          content: [paragraph(pattern.exec(lines[i++] ?? '')?.[1] ?? '')],
        });
      }
      blocks.push({ type: ordered ? 'orderedList' : 'bulletList', content: items });
      continue;
    }
    if (line.trim() === '') {
      i++;
      continue;
    }
    const para: string[] = [];
    while (
      i < lines.length &&
      (lines[i] ?? '').trim() !== '' &&
      !/^(#{1,6}\s|```|>|\s*([-*+]|\d+[.)])\s+)/.test(lines[i] ?? '')
    ) {
      para.push((lines[i++] ?? '').trim());
    }
    blocks.push(paragraph(para.join(' ')));
  }
  return sanitizeRichText({
    type: 'doc',
    content: blocks.length > 0 ? blocks : [{ type: 'paragraph' }],
  });
}

const INLINE =
  /(`[^`]+`)|(\*\*[^*]+\*\*)|(__[^_]+__)|(\*[^*\s][^*]*\*)|(_[^_\s][^_]*_)|(\[[^\]]+\]\([^)\s]+\))/;

function parseInline(text: string, marks: RichTextMark[] = []): RichTextNode[] {
  const out: RichTextNode[] = [];
  let rest = text;
  while (rest.length > 0) {
    const m = INLINE.exec(rest);
    if (!m) {
      out.push(textNode(rest, marks));
      break;
    }
    if (m.index > 0) out.push(textNode(rest.slice(0, m.index), marks));
    const token = m[0];
    if (m[1]) out.push(textNode(token.slice(1, -1), [...marks, { type: 'code' }]));
    else if (m[2] || m[3])
      out.push(...parseInline(token.slice(2, -2), [...marks, { type: 'bold' }]));
    else if (m[4] || m[5])
      out.push(...parseInline(token.slice(1, -1), [...marks, { type: 'italic' }]));
    else if (m[6]) {
      const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
      const label = link?.[1] ?? token;
      const href = link?.[2];
      out.push(...parseInline(label, href ? [...marks, { type: 'link', attrs: { href } }] : marks));
    }
    rest = rest.slice(m.index + token.length);
  }
  return out.filter((n) => n.text);
}

function textNode(text: string, marks: RichTextMark[]): RichTextNode {
  return marks.length > 0 ? { type: 'text', text, marks } : { type: 'text', text };
}

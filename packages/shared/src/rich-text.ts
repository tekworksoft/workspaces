/**
 * Rich text is stored as ProseMirror/TipTap JSON, never as HTML. Every document is
 * passed through `sanitizeRichText` on the server before it is stored and on the
 * client before it is rendered: unknown node and mark types are dropped, attributes
 * are filtered to an allowlist, and URLs must use a safe scheme.
 */
export interface RichTextMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface RichTextNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: RichTextNode[];
  marks?: RichTextMark[];
  text?: string;
}

type AttrRule = 'string' | 'number' | 'boolean' | 'url' | 'color' | 'fontSize' | 'enum' | 'widths';

interface AttrSpec {
  rule: AttrRule;
  values?: readonly string[];
  max?: number;
}

const ALIGN = ['left', 'center', 'right', 'justify'] as const;
const CALLOUT = ['info', 'success', 'warning', 'danger', 'note'] as const;

const NODE_ATTRS: Readonly<Record<string, Readonly<Record<string, AttrSpec>>>> = {
  doc: {},
  paragraph: { textAlign: { rule: 'enum', values: ALIGN } },
  text: {},
  heading: {
    level: { rule: 'number', max: 6 },
    textAlign: { rule: 'enum', values: ALIGN },
  },
  bulletList: {},
  orderedList: { start: { rule: 'number', max: 100_000 } },
  listItem: {},
  taskList: {},
  taskItem: { checked: { rule: 'boolean' } },
  blockquote: {},
  codeBlock: { language: { rule: 'string', max: 40 } },
  horizontalRule: {},
  hardBreak: {},
  image: {
    src: { rule: 'url' },
    alt: { rule: 'string', max: 500 },
    title: { rule: 'string', max: 500 },
    width: { rule: 'number', max: 4000 },
    attachmentId: { rule: 'string', max: 64 },
  },
  table: {},
  tableRow: {},
  tableHeader: {
    colspan: { rule: 'number', max: 50 },
    rowspan: { rule: 'number', max: 500 },
    colwidth: { rule: 'widths' },
  },
  tableCell: {
    colspan: { rule: 'number', max: 50 },
    rowspan: { rule: 'number', max: 500 },
    colwidth: { rule: 'widths' },
  },
  mention: {
    id: { rule: 'string', max: 64 },
    label: { rule: 'string', max: 200 },
    kind: { rule: 'enum', values: ['user', 'task'] },
  },
  emoji: { name: { rule: 'string', max: 64 } },
  callout: { variant: { rule: 'enum', values: CALLOUT } },
  details: { open: { rule: 'boolean' } },
  detailsSummary: {},
  detailsContent: {},
  mathInline: { latex: { rule: 'string', max: 4000 } },
  mathBlock: { latex: { rule: 'string', max: 20_000 } },
};

const MARK_ATTRS: Readonly<Record<string, Readonly<Record<string, AttrSpec>>>> = {
  bold: {},
  italic: {},
  underline: {},
  strike: {},
  code: {},
  subscript: {},
  superscript: {},
  link: { href: { rule: 'url' }, title: { rule: 'string', max: 500 } },
  highlight: { color: { rule: 'color' } },
  textStyle: { color: { rule: 'color' }, fontSize: { rule: 'fontSize' } },
};

const SAFE_URL = /^(https?:|mailto:|\/(?!\/)|#)/i;
const SAFE_COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|var\(--[a-z0-9-]+\))$/i;
const SAFE_FONT_SIZE = /^\d{1,2}(px|pt|rem|em)$/;

export const RICH_TEXT_LIMITS = {
  maxDepth: 40,
  maxNodes: 50_000,
  maxTextLength: 1_000_000,
} as const;

export function isSafeUrl(value: string): boolean {
  const trimmed = value.trim();
  // Reject control characters and whitespace tricks such as "java\tscript:".
  for (const char of trimmed) {
    const code = char.charCodeAt(0);
    if (code < 0x20 || code === 0x7f) return false;
  }
  return SAFE_URL.test(trimmed);
}

function sanitizeAttrs(
  attrs: Record<string, unknown> | undefined,
  spec: Readonly<Record<string, AttrSpec>>,
): Record<string, unknown> | undefined {
  if (!attrs) return undefined;
  const out: Record<string, unknown> = {};
  for (const [key, rule] of Object.entries(spec)) {
    const value = attrs[key];
    if (value === undefined || value === null) continue;
    switch (rule.rule) {
      case 'string':
        if (typeof value === 'string') out[key] = value.slice(0, rule.max ?? 1000);
        break;
      case 'widths':
        if (
          Array.isArray(value) &&
          value.length <= 50 &&
          value.every((w) => typeof w === 'number' && Number.isFinite(w) && w >= 0 && w <= 4000)
        ) {
          out[key] = value;
        }
        break;
      case 'fontSize':
        if (typeof value === 'string' && SAFE_FONT_SIZE.test(value)) out[key] = value;
        break;
      case 'number':
        if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
          out[key] = Math.min(value, rule.max ?? Number.MAX_SAFE_INTEGER);
        }
        break;
      case 'boolean':
        if (typeof value === 'boolean') out[key] = value;
        break;
      case 'url':
        if (typeof value === 'string' && value.length <= 2048 && isSafeUrl(value)) {
          out[key] = value.trim();
        }
        break;
      case 'color':
        if (typeof value === 'string' && SAFE_COLOR.test(value.trim())) out[key] = value.trim();
        break;
      case 'enum':
        if (typeof value === 'string' && rule.values?.includes(value)) out[key] = value;
        break;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export class RichTextTooLargeError extends Error {
  constructor() {
    super('Rich-text document exceeds the allowed size');
    this.name = 'RichTextTooLargeError';
  }
}

export function sanitizeRichText(input: unknown): RichTextNode {
  const counter = { nodes: 0, text: 0 };

  const visit = (raw: unknown, depth: number): RichTextNode | null => {
    if (depth > RICH_TEXT_LIMITS.maxDepth) throw new RichTextTooLargeError();
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
    const node = raw as Record<string, unknown>;
    const type = node.type;
    if (typeof type !== 'string' || !Object.hasOwn(NODE_ATTRS, type)) return null;
    counter.nodes += 1;
    if (counter.nodes > RICH_TEXT_LIMITS.maxNodes) throw new RichTextTooLargeError();

    const spec = NODE_ATTRS[type] ?? {};
    const out: RichTextNode = { type };
    const attrs = sanitizeAttrs(node.attrs as Record<string, unknown> | undefined, spec);
    if (attrs) out.attrs = attrs;

    if (type === 'image' && !out.attrs?.src) return null;

    if (type === 'text') {
      if (typeof node.text !== 'string' || node.text.length === 0) return null;
      counter.text += node.text.length;
      if (counter.text > RICH_TEXT_LIMITS.maxTextLength) throw new RichTextTooLargeError();
      out.text = node.text;
      if (Array.isArray(node.marks)) {
        const marks = node.marks.flatMap((m): RichTextMark[] => {
          if (typeof m !== 'object' || m === null) return [];
          const mark = m as Record<string, unknown>;
          if (typeof mark.type !== 'string' || !Object.hasOwn(MARK_ATTRS, mark.type)) return [];
          const markSpec = MARK_ATTRS[mark.type] ?? {};
          const markAttrs = sanitizeAttrs(
            mark.attrs as Record<string, unknown> | undefined,
            markSpec,
          );
          if (mark.type === 'link' && !markAttrs?.href) return [];
          return [markAttrs ? { type: mark.type, attrs: markAttrs } : { type: mark.type }];
        });
        if (marks.length > 0) out.marks = marks;
      }
      return out;
    }

    if (Array.isArray(node.content)) {
      const children = node.content
        .map((child) => visit(child, depth + 1))
        .filter((c): c is RichTextNode => c !== null);
      if (children.length > 0) out.content = children;
    }
    return out;
  };

  const result = visit(input, 0);
  if (!result || result.type !== 'doc') return emptyDoc();
  return result;
}

export function emptyDoc(): RichTextNode {
  return { type: 'doc', content: [{ type: 'paragraph' }] };
}

function stringAttr(node: RichTextNode, key: string): string {
  const value = node.attrs?.[key];
  return typeof value === 'string' ? value : '';
}

/** Plain-text projection used for search indexing, AI context, notifications and counts. */
export function richTextToPlainText(doc: RichTextNode): string {
  const parts: string[] = [];
  const BLOCKS = new Set([
    'paragraph',
    'heading',
    'listItem',
    'taskItem',
    'blockquote',
    'codeBlock',
    'tableRow',
    'callout',
    'mathBlock',
  ]);
  const walk = (node: RichTextNode): void => {
    if (node.type === 'text' && node.text) parts.push(node.text);
    else if (node.type === 'mention') parts.push(`@${stringAttr(node, 'label')}`);
    else if (node.type === 'hardBreak') parts.push('\n');
    else if (node.type === 'mathInline' || node.type === 'mathBlock') {
      parts.push(stringAttr(node, 'latex'));
    } else if (node.type === 'taskItem') {
      parts.push(node.attrs?.checked ? '[x] ' : '[ ] ');
    }
    node.content?.forEach((child, i) => {
      walk(child);
      if (node.type === 'tableRow' && i < (node.content?.length ?? 0) - 1) parts.push(' | ');
    });
    if (BLOCKS.has(node.type)) parts.push('\n');
  };
  walk(doc);
  return parts
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed.length === 0 ? 0 : trimmed.split(/\s+/u).length;
}

export function collectMentions(doc: RichTextNode, kind: 'user' | 'task'): string[] {
  const ids = new Set<string>();
  const walk = (node: RichTextNode): void => {
    if (node.type === 'mention' && node.attrs?.kind === kind && typeof node.attrs.id === 'string') {
      ids.add(node.attrs.id);
    }
    node.content?.forEach(walk);
  };
  walk(doc);
  return [...ids];
}

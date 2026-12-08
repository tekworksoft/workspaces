import { describe, expect, it } from 'vitest';
import {
  collectMentions,
  isSafeUrl,
  richTextToPlainText,
  RichTextTooLargeError,
  sanitizeRichText,
} from '../src/rich-text.js';

const p = (...content: unknown[]) => ({ type: 'paragraph', content });
const t = (text: string, marks?: unknown[]) => ({
  type: 'text',
  text,
  ...(marks ? { marks } : {}),
});

describe('sanitizeRichText', () => {
  it('keeps allowed nodes, marks and attributes', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [t('Title')] },
        p(
          t('bold', [{ type: 'bold' }]),
          t('link', [{ type: 'link', attrs: { href: 'https://x.io' } }]),
        ),
      ],
    };
    expect(sanitizeRichText(doc)).toEqual(doc);
  });

  it('drops unknown node types such as raw HTML or iframes', () => {
    const out = sanitizeRichText({
      type: 'doc',
      content: [
        { type: 'iframe', attrs: { src: 'https://evil' } },
        { type: 'html', html: '<script>' },
        p(t('ok')),
      ],
    });
    expect(out.content).toEqual([p(t('ok'))]);
  });

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,x',
    '//evil.com',
    'vbscript:x',
  ])('rejects unsafe link %s', (href) => {
    const out = sanitizeRichText({
      type: 'doc',
      content: [p(t('x', [{ type: 'link', attrs: { href } }]))],
    });
    expect(out.content?.[0]?.content?.[0]?.marks).toBeUndefined();
  });

  it('removes images with unsafe sources', () => {
    const out = sanitizeRichText({
      type: 'doc',
      content: [{ type: 'image', attrs: { src: 'javascript:alert(1)' } }],
    });
    expect(out.content).toBeUndefined();
  });

  it('strips unknown attributes and event handlers', () => {
    const out = sanitizeRichText({
      type: 'doc',
      content: [{ type: 'paragraph', attrs: { onclick: 'x', style: 'x', textAlign: 'center' } }],
    });
    expect(out.content?.[0]?.attrs).toEqual({ textAlign: 'center' });
  });

  it('rejects CSS injection in colours and font sizes', () => {
    const out = sanitizeRichText({
      type: 'doc',
      content: [
        p(
          t('x', [
            { type: 'textStyle', attrs: { color: 'red;background:url(x)', fontSize: '12px' } },
          ]),
        ),
      ],
    });
    expect(out.content?.[0]?.content?.[0]?.marks).toEqual([
      { type: 'textStyle', attrs: { fontSize: '12px' } },
    ]);
  });

  it('returns an empty document for non-documents', () => {
    expect(sanitizeRichText('<p>hi</p>').type).toBe('doc');
    expect(sanitizeRichText({ type: 'paragraph' }).type).toBe('doc');
  });

  it('rejects documents nested too deeply', () => {
    let node: Record<string, unknown> = p(t('x'));
    for (let i = 0; i < 60; i++) node = { type: 'blockquote', content: [node] };
    expect(() => sanitizeRichText({ type: 'doc', content: [node] })).toThrow(RichTextTooLargeError);
  });

  it('does not treat prototype keys as node types', () => {
    const out = sanitizeRichText({
      type: 'doc',
      content: [{ type: '__proto__' }, { type: 'constructor' }],
    });
    expect(out.content).toBeUndefined();
  });
});

describe('isSafeUrl', () => {
  it('allows http, https, mailto, relative and anchors', () => {
    for (const u of ['https://a.b', 'http://a.b', 'mailto:a@b.c', '/w/acme', '#top']) {
      expect(isSafeUrl(u)).toBe(true);
    }
  });
});

describe('plain text projection', () => {
  it('renders text, mentions and task items', () => {
    const doc = sanitizeRichText({
      type: 'doc',
      content: [
        p(t('Hello '), { type: 'mention', attrs: { id: 'u1', label: 'Sara', kind: 'user' } }),
        {
          type: 'taskList',
          content: [{ type: 'taskItem', attrs: { checked: true }, content: [p(t('Done'))] }],
        },
      ],
    });
    expect(richTextToPlainText(doc)).toBe('Hello @Sara\n[x] Done');
    expect(collectMentions(doc, 'user')).toEqual(['u1']);
  });
});

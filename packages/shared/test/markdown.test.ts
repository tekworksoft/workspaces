import { describe, expect, it } from 'vitest';
import { markdownToDoc, richTextToPlainText } from '../src/index.js';

describe('markdownToDoc', () => {
  it('converts common block structures', () => {
    const doc = markdownToDoc(
      '# Plan\n\n1. First **step**\n2. Second\n\n- [ ] todo\n- [x] done\n\n```ts\nconst a = 1;\n```',
    );
    expect(doc.content?.map((n) => n.type)).toEqual([
      'heading',
      'orderedList',
      'taskList',
      'codeBlock',
    ]);
    expect(doc.content?.[1]?.content?.[0]?.content?.[0]?.content?.[1]).toEqual({
      type: 'text',
      text: 'step',
      marks: [{ type: 'bold' }],
    });
    expect(richTextToPlainText(doc)).toContain('const a = 1;');
  });

  it('drops unsafe links produced by a model', () => {
    const doc = markdownToDoc('[click](javascript:alert(1)) and [ok](https://example.com)');
    const texts = doc.content?.[0]?.content ?? [];
    expect(texts[0]?.marks).toBeUndefined();
    expect(texts.at(-1)?.marks).toEqual([{ type: 'link', attrs: { href: 'https://example.com' } }]);
  });

  it('treats embedded HTML as plain text', () => {
    const doc = markdownToDoc('<img src=x onerror=alert(1)>');
    expect(doc.content?.[0]?.content?.[0]).toEqual({
      type: 'text',
      text: '<img src=x onerror=alert(1)>',
    });
  });
});

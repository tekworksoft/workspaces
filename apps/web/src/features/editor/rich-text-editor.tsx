import { sanitizeRichText, isSafeUrl, type RichTextNode } from '@taskforge/shared';
import type { JSONContent } from '@tiptap/core';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  ImageIcon,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Table as TableIcon,
  Underline,
  Undo2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { editorExtensions } from './extensions';

function toContent(doc: RichTextNode | null | undefined): JSONContent | undefined {
  if (!doc) return undefined;
  return sanitizeRichText(doc);
}

function ToolButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => {
        e.preventDefault();
      }}
      onClick={onClick}
      className={cn(
        'rounded p-1.5 text-fg-muted hover:bg-surface-muted hover:text-fg disabled:opacity-40 [&_svg]:size-4',
        active && 'bg-surface-muted text-fg',
      )}
    >
      {children}
    </button>
  );
}

function Sep() {
  return <span className="mx-1 h-5 w-px bg-border" aria-hidden />;
}

function promptLink(editor: Editor) {
  const previous = editor.getAttributes('link') as { href?: string };
  const url = window.prompt('Link URL (https://…)', previous.href ?? 'https://');
  if (url === null) return;
  if (url.trim() === '') {
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
    return;
  }
  if (!isSafeUrl(url)) {
    window.alert('Only http, https and mailto links are allowed.');
    return;
  }
  editor.chain().focus().extendMarkRange('link').setLink({ href: url.trim() }).run();
}

function promptImage(editor: Editor) {
  const url = window.prompt('Image URL (https://…)');
  if (!url) return;
  if (!/^https:\/\//i.test(url.trim())) {
    window.alert('Images must use an https:// URL.');
    return;
  }
  editor.chain().focus().setImage({ src: url.trim() }).run();
}

function Toolbar({ editor, compact }: { editor: Editor; compact: boolean }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      code: e.isActive('code'),
      highlight: e.isActive('highlight'),
      link: e.isActive('link'),
      h1: e.isActive('heading', { level: 1 }),
      h2: e.isActive('heading', { level: 2 }),
      h3: e.isActive('heading', { level: 3 }),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      task: e.isActive('taskList'),
      quote: e.isActive('blockquote'),
      codeBlock: e.isActive('codeBlock'),
      table: e.isActive('table'),
      left: e.isActive({ textAlign: 'left' }),
      center: e.isActive({ textAlign: 'center' }),
      right: e.isActive({ textAlign: 'right' }),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const c = () => editor.chain().focus();
  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="flex flex-wrap items-center gap-0.5 border-b border-border p-1"
    >
      {compact ? null : (
        <>
          <ToolButton
            label="Heading 1"
            active={s.h1}
            onClick={() => c().toggleHeading({ level: 1 }).run()}
          >
            <Heading1 />
          </ToolButton>
          <ToolButton
            label="Heading 2"
            active={s.h2}
            onClick={() => c().toggleHeading({ level: 2 }).run()}
          >
            <Heading2 />
          </ToolButton>
          <ToolButton
            label="Heading 3"
            active={s.h3}
            onClick={() => c().toggleHeading({ level: 3 }).run()}
          >
            <Heading3 />
          </ToolButton>
          <Sep />
        </>
      )}
      <ToolButton label="Bold (Ctrl+B)" active={s.bold} onClick={() => c().toggleBold().run()}>
        <Bold />
      </ToolButton>
      <ToolButton
        label="Italic (Ctrl+I)"
        active={s.italic}
        onClick={() => c().toggleItalic().run()}
      >
        <Italic />
      </ToolButton>
      <ToolButton
        label="Underline (Ctrl+U)"
        active={s.underline}
        onClick={() => c().toggleUnderline().run()}
      >
        <Underline />
      </ToolButton>
      <ToolButton label="Strikethrough" active={s.strike} onClick={() => c().toggleStrike().run()}>
        <Strikethrough />
      </ToolButton>
      <ToolButton label="Inline code" active={s.code} onClick={() => c().toggleCode().run()}>
        <Code />
      </ToolButton>
      <ToolButton
        label="Highlight"
        active={s.highlight}
        onClick={() => c().toggleHighlight().run()}
      >
        <Highlighter />
      </ToolButton>
      <ToolButton
        label="Link"
        active={s.link}
        onClick={() => {
          promptLink(editor);
        }}
      >
        <Link2 />
      </ToolButton>
      <Sep />
      <ToolButton
        label="Bulleted list"
        active={s.bullet}
        onClick={() => c().toggleBulletList().run()}
      >
        <List />
      </ToolButton>
      <ToolButton
        label="Numbered list"
        active={s.ordered}
        onClick={() => c().toggleOrderedList().run()}
      >
        <ListOrdered />
      </ToolButton>
      <ToolButton label="Checklist" active={s.task} onClick={() => c().toggleTaskList().run()}>
        <ListChecks />
      </ToolButton>
      <ToolButton label="Quote" active={s.quote} onClick={() => c().toggleBlockquote().run()}>
        <Quote />
      </ToolButton>
      <ToolButton
        label="Code block"
        active={s.codeBlock}
        onClick={() => c().toggleCodeBlock().run()}
      >
        <Code2 />
      </ToolButton>
      {compact ? null : (
        <>
          <ToolButton label="Divider" onClick={() => c().setHorizontalRule().run()}>
            <Minus />
          </ToolButton>
          <ToolButton
            label={s.table ? 'Delete table' : 'Insert table'}
            active={s.table}
            onClick={() =>
              s.table
                ? c().deleteTable().run()
                : c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
            }
          >
            <TableIcon />
          </ToolButton>
          <ToolButton
            label="Image from URL"
            onClick={() => {
              promptImage(editor);
            }}
          >
            <ImageIcon />
          </ToolButton>
          <Sep />
          <ToolButton
            label="Align left"
            active={s.left}
            onClick={() => c().setTextAlign('left').run()}
          >
            <AlignLeft />
          </ToolButton>
          <ToolButton
            label="Align center"
            active={s.center}
            onClick={() => c().setTextAlign('center').run()}
          >
            <AlignCenter />
          </ToolButton>
          <ToolButton
            label="Align right"
            active={s.right}
            onClick={() => c().setTextAlign('right').run()}
          >
            <AlignRight />
          </ToolButton>
        </>
      )}
      <span className="ml-auto flex">
        <ToolButton label="Undo (Ctrl+Z)" disabled={!s.canUndo} onClick={() => c().undo().run()}>
          <Undo2 />
        </ToolButton>
        <ToolButton
          label="Redo (Ctrl+Shift+Z)"
          disabled={!s.canRedo}
          onClick={() => c().redo().run()}
        >
          <Redo2 />
        </ToolButton>
      </span>
    </div>
  );
}

export interface RichTextEditorProps {
  value: RichTextNode | null | undefined;
  onChange?: (doc: RichTextNode) => void;
  placeholder?: string;
  compact?: boolean;
  autoFocus?: boolean;
  label: string;
  className?: string;
  /** Changing this key replaces the editor content with the current `value` (e.g. after a restore). */
  resetKey?: string | number;
}

export function RichTextEditor({
  value,
  onChange,
  placeholder = 'Write something…',
  compact = false,
  autoFocus = false,
  label,
  className,
  resetKey,
}: RichTextEditorProps) {
  const extensions = useMemo(() => editorExtensions(placeholder), [placeholder]);
  const editor = useEditor({
    extensions,
    content: toContent(value),
    autofocus: autoFocus ? 'end' : false,
    editorProps: {
      attributes: {
        class: 'prose-tf min-h-28 px-3 py-2 focus:outline-none',
        'aria-label': label,
        role: 'textbox',
        'aria-multiline': 'true',
      },
    },
    onUpdate: ({ editor: e }) => onChange?.(e.getJSON() as RichTextNode),
  });

  // The latest value is read through a ref so that only an explicit reset
  // (not every keystroke echoed back through `value`) replaces the content.
  const latestValue = useRef(value);
  useEffect(() => {
    latestValue.current = value;
  }, [value]);
  const firstReset = useRef(true);
  useEffect(() => {
    if (firstReset.current) {
      firstReset.current = false;
      return;
    }
    editor.commands.setContent(toContent(latestValue.current) ?? '', { emitUpdate: false });
  }, [resetKey, editor]);

  const words = useEditorState({
    editor,
    selector: ({ editor: e }) => e.storage.characterCount.words(),
  });

  return (
    <div
      className={cn(
        'rounded-lg border border-border bg-surface focus-within:border-brand-500',
        className,
      )}
    >
      <Toolbar editor={editor} compact={compact} />
      <EditorContent editor={editor} />
      {compact ? null : (
        <div className="px-3 pb-1 text-right text-xs text-fg-muted">{words} words</div>
      )}
    </div>
  );
}

/** Read-only rendering of stored rich text (sanitized again on the client). */
export function RichTextView({
  value,
  className,
}: {
  value: RichTextNode | null | undefined;
  className?: string;
}) {
  const extensions = useMemo(() => editorExtensions(''), []);
  const editor = useEditor(
    {
      extensions,
      editable: false,
      content: toContent(value),
      editorProps: { attributes: { class: cn('prose-tf', className) } },
    },
    [value],
  );
  return <EditorContent editor={editor} />;
}

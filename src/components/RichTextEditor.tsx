"use client";

import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Highlight from "@tiptap/extension-highlight";
import Placeholder from "@tiptap/extension-placeholder";

/** Saran isi otomatis, mis. nama karyawan → "Nama Lengkap (PT)" */
export type TextSuggestion = { label: string; hint?: string; insert: string };

type SuggestState = {
  items: TextSuggestion[];
  index: number;
  from: number;
  to: number;
  left: number;
  top: number;
  /** Dipilih lewat panah atau diawali "@" → Enter boleh memilih */
  enterPicks: boolean;
};

/** Kata yang sedang diketik sebelum kursor: "@an" atau minimal 3 huruf. */
function currentToken(ed: Editor) {
  const { empty, from, $from } = ed.state.selection;
  if (!empty) return null;
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, " ");
  const m = before.match(/(?:^|\s)(@?[\p{L}][\p{L}.'-]*)$/u);
  if (!m) return null;
  const raw = m[1];
  const query = raw.replace(/^@/, "").toLowerCase();
  if (!raw.startsWith("@") && query.length < 3) return null;
  return { raw, query, from: from - raw.length, to: from };
}

function matchSuggestions(list: TextSuggestion[], query: string) {
  return list
    .filter((s) => {
      const label = s.label.toLowerCase();
      return label.startsWith(query) || label.split(/\s+/).some((w) => w.startsWith(query));
    })
    .slice(0, 6);
}

type Props = {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
  className?: string;
  /** Aktifkan saran nama/PT saat mengetik */
  suggestions?: TextSuggestion[];
};

function ToolbarBtn({
  active,
  onClick,
  children,
  title,
}: {
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  title: string;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`rounded px-2 py-1 text-xs font-semibold transition-colors ${
        active
          ? "bg-[#503200] text-white"
          : "text-slate-600 hover:bg-slate-100"
      }`}
    >
      {children}
    </button>
  );
}

export function RichTextEditor({
  value,
  onChange,
  placeholder = "Tulis di sini...",
  minHeight = 140,
  className = "",
  suggestions,
}: Props) {
  const [suggest, setSuggest] = useState<SuggestState | null>(null);
  // Ref dibaca oleh handler tiptap yang dibuat sekali saat editor dibuat
  const suggestRef = useRef<SuggestState | null>(null);
  const listRef = useRef(suggestions);
  const editorRef = useRef<Editor | null>(null);
  const dismissedRef = useRef("");

  useEffect(() => {
    listRef.current = suggestions;
  }, [suggestions]);

  function showSuggest(next: SuggestState | null) {
    suggestRef.current = next;
    setSuggest(next);
  }

  function refreshSuggest(ed: Editor) {
    const list = listRef.current;
    const token = list?.length ? currentToken(ed) : null;
    const items = token && token.raw !== dismissedRef.current ? matchSuggestions(list!, token.query) : [];
    if (!token || !items.length) {
      if (suggestRef.current) showSuggest(null);
      return;
    }
    const coords = ed.view.coordsAtPos(token.to);
    showSuggest({
      items,
      index: 0,
      from: token.from,
      to: token.to,
      left: coords.left,
      top: coords.bottom + 4,
      enterPicks: token.raw.startsWith("@"),
    });
  }

  function accept(ed: Editor, item: TextSuggestion) {
    const s = suggestRef.current;
    if (!s) return;
    ed.chain().focus().insertContentAt({ from: s.from, to: s.to }, `${item.insert} `).run();
    showSuggest(null);
  }

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      Highlight.configure({ multicolor: false }),
      Placeholder.configure({ placeholder }),
    ],
    content: value || "",
    editorProps: {
      handleKeyDown: (_view, event) => {
        const s = suggestRef.current;
        const ed = editorRef.current;
        if (!s || !ed) return false;
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          const step = event.key === "ArrowDown" ? 1 : -1;
          showSuggest({ ...s, enterPicks: true, index: (s.index + step + s.items.length) % s.items.length });
          return true;
        }
        // Enter hanya memilih setelah navigasi panah / pakai "@", supaya ganti baris tetap normal
        if (event.key === "Tab" || (event.key === "Enter" && s.enterPicks)) {
          accept(ed, s.items[s.index]);
          return true;
        }
        if (event.key === "Escape") {
          dismissedRef.current = ed.state.doc.textBetween(s.from, s.to);
          showSuggest(null);
          return true;
        }
        return false;
      },
      attributes: {
        class: `prose prose-sm max-w-none focus:outline-none px-3 py-2 text-slate-800 [&_mark]:bg-yellow-200`,
        style: `min-height:${minHeight}px`,
      },
    },
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML());
      refreshSuggest(ed);
    },
    onSelectionUpdate: ({ editor: ed }) => refreshSuggest(ed),
    onBlur: () => setTimeout(() => showSuggest(null), 150),
  });

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    const current = editor.getHTML();
    const next = value || "";
    if (current !== next) {
      editor.commands.setContent(next, { emitUpdate: false });
    }
  }, [value, editor]);

  if (!editor) {
    return (
      <div
        className={`rounded-lg border border-slate-200 bg-white ${className}`}
        style={{ minHeight }}
      />
    );
  }

  return (
    <div className={`rounded-lg border border-slate-200 bg-white overflow-hidden ${className}`}>
      <div className="flex flex-wrap gap-0.5 border-b border-slate-200 bg-slate-50 px-2 py-1.5">
        <ToolbarBtn
          title="Heading 1"
          active={editor.isActive("heading", { level: 1 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        >
          H1
        </ToolbarBtn>
        <ToolbarBtn
          title="Heading 2"
          active={editor.isActive("heading", { level: 2 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          H2
        </ToolbarBtn>
        <ToolbarBtn
          title="Heading 3"
          active={editor.isActive("heading", { level: 3 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        >
          H3
        </ToolbarBtn>
        <span className="mx-1 w-px self-stretch bg-slate-200" />
        <ToolbarBtn
          title="Bold"
          active={editor.isActive("bold")}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          B
        </ToolbarBtn>
        <ToolbarBtn
          title="Italic"
          active={editor.isActive("italic")}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <span className="italic">I</span>
        </ToolbarBtn>
        <ToolbarBtn
          title="Underline"
          active={editor.isActive("underline")}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <span className="underline">U</span>
        </ToolbarBtn>
        <ToolbarBtn
          title="Highlight"
          active={editor.isActive("highlight")}
          onClick={() => editor.chain().focus().toggleHighlight().run()}
        >
          HL
        </ToolbarBtn>
        <span className="mx-1 w-px self-stretch bg-slate-200" />
        <ToolbarBtn
          title="Bullet list"
          active={editor.isActive("bulletList")}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          • List
        </ToolbarBtn>
        <ToolbarBtn
          title="Numbered list"
          active={editor.isActive("orderedList")}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          1. List
        </ToolbarBtn>
      </div>
      <EditorContent editor={editor} />
      {suggest && (
        <div
          role="listbox"
          className="fixed z-[200] w-72 overflow-hidden rounded-lg border border-slate-200 bg-white text-sm shadow-xl"
          style={{ left: Math.max(8, Math.min(suggest.left, window.innerWidth - 296)), top: suggest.top }}
        >
          {suggest.items.map((item, i) => (
            <button
              key={item.insert}
              type="button"
              role="option"
              aria-selected={i === suggest.index}
              onMouseDown={(e) => {
                e.preventDefault();
                accept(editor, item);
              }}
              className={`block w-full px-3 py-1.5 text-left ${i === suggest.index ? "bg-orange-50" : "hover:bg-slate-50"}`}
            >
              <span className="font-medium text-slate-800">{item.label}</span>
              {item.hint && <span className="block text-xs text-slate-500">{item.hint}</span>}
            </button>
          ))}
          <p className="border-t bg-slate-50 px-3 py-1 text-[11px] text-slate-400">Tab / klik untuk pilih · ↑↓ lalu Enter · Esc tutup</p>
        </div>
      )}
    </div>
  );
}

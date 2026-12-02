"use client";

import { useEffect, useRef } from "react";

interface RichTextEditorProps {
  id?: string;
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}

const COLOR_PRESETS = [
  { label: "Hitam", value: "#111827" },
  { label: "Biru Navy", value: "#2A2B2D" },
  { label: "Merah", value: "#BE123C" },
  { label: "Hijau", value: "#047857" },
  { label: "Abu-abu", value: "#4B5563" },
];

export function RichTextEditor({
  id,
  value,
  onChange,
  placeholder = "Tulis info rekening dan catatan kaki invoice...",
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const isInternalChange = useRef(false);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (isInternalChange.current) {
      isInternalChange.current = false;
      return;
    }
    const normalized =
      value && !/<[a-z][\s\S]*>/i.test(value)
        ? value.replace(/\r?\n/g, "<br>")
        : value;
    if (el.innerHTML !== normalized) {
      el.innerHTML = normalized || "";
    }
  }, [value]);

  function emitChange() {
    if (!editorRef.current) return;
    isInternalChange.current = true;
    const html = editorRef.current.innerHTML;
    onChange(html === "<br>" ? "" : html);
  }

  function exec(command: string, commandValue?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, commandValue);
    emitChange();
  }

  return (
    <div className="rounded-lg border border-gray-300 bg-white overflow-hidden focus-within:border-[#2A2B2D] focus-within:ring-1 focus-within:ring-[#2A2B2D]">
      {/* Toolbar */}
      <div
        role="toolbar"
        aria-label="Pemformatan teks"
        className="flex flex-wrap items-center gap-1 px-2.5 py-2 bg-gray-50 border-b border-gray-200"
      >
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            exec("bold");
          }}
          title="Tebal (Bold)"
          aria-label="Tebal"
          className="h-8 min-w-[32px] px-2 rounded border border-gray-200 bg-white hover:bg-gray-100 text-xs font-bold text-gray-800"
        >
          B
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            exec("italic");
          }}
          title="Miring (Italic)"
          aria-label="Miring"
          className="h-8 min-w-[32px] px-2 rounded border border-gray-200 bg-white hover:bg-gray-100 text-xs italic font-serif text-gray-800"
        >
          I
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            exec("underline");
          }}
          title="Garis Bawah (Underline)"
          aria-label="Garis bawah"
          className="h-8 min-w-[32px] px-2 rounded border border-gray-200 bg-white hover:bg-gray-100 text-xs underline text-gray-800"
        >
          U
        </button>

        <span className="h-5 w-px bg-gray-300 mx-1" aria-hidden="true" />

        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            exec("insertUnorderedList");
          }}
          title="Daftar Poin (Bullet List)"
          aria-label="Daftar poin"
          className="h-8 px-2.5 rounded border border-gray-200 bg-white hover:bg-gray-100 text-xs font-medium text-gray-800"
        >
          • List
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            exec("insertOrderedList");
          }}
          title="Daftar Angka (Numbered List)"
          aria-label="Daftar angka"
          className="h-8 px-2.5 rounded border border-gray-200 bg-white hover:bg-gray-100 text-xs font-medium text-gray-800"
        >
          1. List
        </button>

        <span className="h-5 w-px bg-gray-300 mx-1" aria-hidden="true" />

        <div className="flex items-center gap-1" aria-label="Warna teks">
          {COLOR_PRESETS.map((c) => (
            <button
              key={c.value}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                exec("foreColor", c.value);
              }}
              title={`Warna ${c.label}`}
              aria-label={`Warna ${c.label}`}
              className="h-6 w-6 rounded-full border border-gray-300 hover:scale-110 transition-transform"
              style={{ backgroundColor: c.value }}
            />
          ))}
        </div>

        <span className="h-5 w-px bg-gray-300 mx-1" aria-hidden="true" />

        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            exec("removeFormat");
          }}
          title="Hapus Format"
          aria-label="Hapus format"
          className="h-8 px-2.5 rounded border border-gray-200 bg-white hover:bg-gray-100 text-xs font-medium text-gray-600"
        >
          Reset
        </button>
      </div>

      {/* Editable Area */}
      <div
        id={id}
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={emitChange}
        onBlur={emitChange}
        data-placeholder={placeholder}
        className="min-h-[120px] p-3 text-sm text-gray-900 focus:outline-none [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-1 empty:before:content-[attr(data-placeholder)] empty:before:text-gray-400"
      />
    </div>
  );
}

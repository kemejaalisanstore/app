"use client";

import { useEffect, useId, useRef, useState } from "react";

export interface ModernSelectOption {
  value: string;
  label: string;
  searchText?: string;
}

interface ModernSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: ModernSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
  className?: string;
  triggerClassName?: string;
  menuAlign?: "left" | "right";
  searchable?: boolean;
  searchPlaceholder?: string;
}

export function ModernSelect({
  value,
  onChange,
  options,
  placeholder = "Pilih...",
  disabled = false,
  id,
  ariaLabel,
  className = "",
  triggerClassName,
  menuAlign = "left",
  searchable = false,
  searchPlaceholder = "Cari...",
}: ModernSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const generatedId = useId();
  const listboxId = `${id || generatedId}-listbox`;

  const selected = options.find((opt) => opt.value === value);

  const filteredOptions =
    searchable && query.trim()
      ? options.filter((opt) => {
          const q = query.trim().toLowerCase();
          return (
            opt.label.toLowerCase().includes(q) ||
            (opt.searchText ? opt.searchText.toLowerCase().includes(q) : false)
          );
        })
      : options;

  useEffect(() => {
    if (!open) return;

    if (searchable) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }

    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
        setQuery("");
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        setQuery("");
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, searchable]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        className={
          triggerClassName
            ? `flex items-center justify-between gap-1.5 transition-colors outline-none ${
                disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer"
              } ${triggerClassName}`
            : `w-full min-h-[44px] flex items-center justify-between gap-2 rounded-lg border px-3.5 text-sm text-left transition-colors outline-none ${
                disabled
                  ? "bg-zinc-100 border-zinc-200 text-zinc-400 cursor-not-allowed"
                  : open
                    ? "bg-white border-zinc-900 ring-1 ring-zinc-900 text-zinc-900 cursor-pointer"
                    : "bg-white border-zinc-200 text-zinc-900 hover:border-zinc-300 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 cursor-pointer"
              }`
        }
      >
        <span
          className={`truncate ${
            triggerClassName
              ? ""
              : selected
                ? "text-zinc-900"
                : "text-zinc-400"
          }`}
        >
          {selected ? selected.label : placeholder}
        </span>
        <svg
          className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
            triggerClassName ? "opacity-75" : open ? "text-zinc-900" : "text-zinc-500"
          } ${open ? "rotate-180" : ""}`}
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path
            d="M5.5 7.75L10 12.25L14.5 7.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && !disabled && (
        <div
          id={listboxId}
          role="listbox"
          className={`absolute ${
            menuAlign === "right" ? "right-0" : "left-0 right-0"
          } z-50 mt-1.5 min-w-[200px] rounded-xl border border-zinc-200 bg-white shadow-lg overflow-hidden`}
        >
          {searchable && (
            <div className="p-2 border-b border-zinc-100 bg-zinc-50/70">
              <div className="relative">
                <svg
                  className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <circle cx="9" cy="9" r="5.5" />
                  <path d="M13.5 13.5L17 17" strokeLinecap="round" />
                </svg>
                <input
                  ref={searchInputRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full min-h-[36px] rounded-lg border border-zinc-200 bg-white pl-8 pr-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 outline-none"
                />
              </div>
            </div>
          )}

          <div className="max-h-60 overflow-y-auto p-1">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-2.5 text-xs text-zinc-400 text-center">
                {searchable && query.trim()
                  ? "Produk tidak ditemukan"
                  : "Tidak ada pilihan"}
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                      setQuery("");
                    }}
                    className={`w-full min-h-[40px] flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-zinc-100 font-semibold text-zinc-950"
                        : "text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950"
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && (
                      <svg
                        className="w-4 h-4 text-zinc-900 shrink-0"
                        viewBox="0 0 20 20"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <path
                          d="M4.5 10.5L8.2 14.2L15.5 6.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

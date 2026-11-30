"use client";

import type { CSSProperties } from "react";

export type SelectOption = {
  value: string;
  label: string;
  /** Warna titik/avatar di kiri */
  color?: string;
  /** Inisial; membuat titik menjadi avatar */
  badge?: string;
};

/**
 * <select> asli dengan tampilan modern (gaya .select-* di globals.css), jadi keyboard & pembaca layar tetap bawaan.
 * Browser tanpa `appearance: base-select` memakai daftar bawaannya sendiri.
 */
export function Select({
  value,
  onChange,
  options,
  label,
  pill = false,
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  label: string;
  /** Bentuk kapsul kecil dengan warna pilihan */
  pill?: boolean;
  className?: string;
}) {
  const selected = options.find((o) => o.value === value);
  const mark = (color?: string) => ({ "--mark": color }) as CSSProperties;

  return (
    <span
      className={`select-box ${pill ? "select-pill" : ""} ${selected?.color ? "select-marked" : ""} ${className}`}
      style={mark(selected?.color)}
    >
      {selected?.color && (
        <span aria-hidden className="select-mark" data-badge={selected.badge}>
          {selected.badge}
        </span>
      )}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          // Esc hanya menutup daftar, bukan popup tempat select ini berada
          if (e.key === "Escape" && CSS.supports("selector(:open)") && e.currentTarget.matches(":open")) {
            e.stopPropagation();
          }
        }}
        aria-label={label}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} data-mark={o.color && ""} data-badge={o.badge} style={mark(o.color)}>
            {o.label}
          </option>
        ))}
      </select>
      <svg aria-hidden className="select-chevron" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="m6 8 4 4 4-4" />
      </svg>
    </span>
  );
}

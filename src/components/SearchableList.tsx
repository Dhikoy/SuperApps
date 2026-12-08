"use client";

import { useEffect, useRef, useState } from "react";
import { matchesSearch } from "@/lib/search-match";

/** Teks baris tanpa daftar pilihan dropdown (hanya nilai yang terpilih) agar tidak semua baris cocok. */
function rowText(row: HTMLElement): string {
  const parts: string[] = [];
  const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement?.closest("select")) parts.push(node.textContent ?? "");
  }
  row.querySelectorAll("select").forEach((sel) => parts.push(sel.selectedOptions[0]?.text ?? ""));
  row.querySelectorAll("input").forEach((input) => parts.push(input.value));
  return parts.join(" ");
}

/**
 * Kotak pencarian di atas daftar. Menyaring baris yang sudah dirender:
 * elemen `[data-search-row]` bila ada, lalu `tbody > tr`, lalu anak langsung dari daftar yang dibungkus (kartu).
 * shortcut: hanya menyaring baris yang sedang tampil (halaman tabel berpaginasi tidak ikut), pindah ke filter data bila daftarnya dipaginasi server.
 */
export function SearchableList({
  children,
  placeholder = "Cari…",
  className = "",
}: {
  children: React.ReactNode;
  placeholder?: string;
  className?: string;
}) {
  const [query, setQuery] = useState("");
  const [counts, setCounts] = useState({ shown: 0, total: 0 });
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const apply = () => {
      const marked = box.querySelectorAll<HTMLElement>("[data-search-row]");
      const tableRows = box.querySelectorAll<HTMLElement>("tbody > tr");
      const rows = marked.length ? marked : tableRows.length ? tableRows : box.querySelectorAll<HTMLElement>(":scope > * > *");
      let shown = 0;
      let total = 0;
      rows.forEach((row) => {
        const hit = matchesSearch(row.dataset.searchText ?? rowText(row), query);
        const display = hit ? "" : "none";
        if (row.style.display !== display) row.style.display = display;
        // Daftar mobile/desktop kembar: hanya hitung yang wadahnya tampil.
        if (!row.parentElement?.getClientRects().length) return;
        total += 1;
        if (hit) shown += 1;
      });
      setCounts((c) => (c.shown === shown && c.total === total ? c : { shown, total }));
    };
    apply();
    // Daftar bisa berubah (muat ulang data, tambah/hapus) tanpa komponen ini ikut render ulang.
    const observer = new MutationObserver(apply);
    observer.observe(box, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [query]);

  const searching = query.trim().length > 0;

  return (
    <div className={className}>
      <SearchInput
        value={query}
        onChange={setQuery}
        placeholder={placeholder}
        status={searching ? `${counts.shown} dari ${counts.total} ditemukan` : undefined}
      />
      <div ref={boxRef}>{children}</div>
      {searching && counts.shown === 0 && counts.total > 0 && (
        <p className="py-6 text-center text-sm italic text-slate-400">
          Tidak ada hasil untuk &ldquo;{query.trim()}&rdquo;
        </p>
      )}
    </div>
  );
}

/** Input pencarian saja, untuk halaman yang menyaring datanya sendiri. */
export function SearchInput({
  value,
  onChange,
  placeholder = "Cari…",
  status,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  status?: string;
}) {
  return (
    <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
      <div className="relative flex-1">
        <svg
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 focus:border-[#503200] focus:outline-none focus:ring-2 focus:ring-[#503200]/20"
        />
      </div>
      {status && <p className="text-xs text-slate-500 sm:shrink-0">{status}</p>}
    </div>
  );
}

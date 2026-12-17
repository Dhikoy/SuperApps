"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

const ICONS = {
  akun: "M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z",
  keamanan: "M7 11V7a5 5 0 0 1 10 0v4M5 11h14v10H5z",
  notifikasi: "M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0",
} as const;

export type SettingsTab = { id: keyof typeof ICONS; label: string; content: ReactNode };

/**
 * Tab pengaturan akun dengan pil yang bergeser. Semua panel tetap terpasang (hanya disembunyikan)
 * supaya isian form dan status Telegram tidak hilang saat pindah tab.
 */
export function SettingsTabs({ tabs, initial }: { tabs: SettingsTab[]; initial: SettingsTab["id"] }) {
  const [tab, setTab] = useState(initial);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const uid = useId();
  const at = Math.max(0, tabs.findIndex((t) => t.id === tab));

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    const j = step !== undefined ? (at + step + tabs.length) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
    if (j < 0) return;
    e.preventDefault();
    setTab(tabs[j].id);
    refs.current[j]?.focus();
  }

  return (
    <div>
      <div
        role="tablist"
        aria-label="Pengaturan akun"
        onKeyDown={onKey}
        className="relative flex rounded-full border border-slate-200/80 bg-white p-[5px] shadow-sm"
      >
        <span
          aria-hidden
          className="absolute inset-y-[5px] left-[5px] rounded-full bg-[linear-gradient(180deg,#6b4500,#2d1f0a)] transition-transform duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{ width: `calc((100% - 10px) / ${tabs.length})`, transform: `translateX(${at * 100}%)` }}
        />
        {tabs.map((t, i) => {
          const on = i === at;
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${uid}-tab-${t.id}`}
              aria-selected={on}
              aria-controls={`${uid}-pane-${t.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => setTab(t.id)}
              className={`relative flex h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-full px-2 text-[13px] font-medium transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#f7c200] sm:text-sm ${
                on ? "text-white" : "text-slate-500 hover:text-slate-900"
              }`}
            >
              <svg className="hidden h-4 w-4 shrink-0 sm:block" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d={ICONS[t.id]} />
              </svg>
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </div>

      {tabs.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`${uid}-pane-${t.id}`}
          aria-labelledby={`${uid}-tab-${t.id}`}
          hidden={t.id !== tab}
          // display:none → tampil memulai ulang animasi, jadi panel naik pelan tiap kali dibuka
          className="animate-rise mt-4"
        >
          {t.content}
        </div>
      ))}
    </div>
  );
}

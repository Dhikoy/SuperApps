"use client";

import { useSyncExternalStore } from "react";

const KEY = "theme";

/** Dijalankan di <head> sebelum render: pasang class "dark" tanpa kedip terang. Default terang. */
export const THEME_SCRIPT = `(function(){try{document.documentElement.classList.toggle('dark',localStorage.getItem('${KEY}')==='dark')}catch(e){}})()`;

export function resolveDark(choice: string | null): boolean {
  return choice === "dark";
}

// Sumber kebenaran = class "dark" di <html> (dipasang THEME_SCRIPT), jadi tidak ada beda server/klien.
function subscribe(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => mo.disconnect();
}
const isDark = () => document.documentElement.classList.contains("dark");

function SunIcon({ className }: { className: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden>
      <circle cx="12" cy="12" r="4" />
      <path strokeLinecap="round" d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41" />
    </svg>
  );
}

function MoonIcon({ className }: { className: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />
    </svg>
  );
}

/** Saklar terang/gelap di navbar atas: pil yang meluncur ke ikon matahari atau bulan. */
export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);

  function toggle() {
    const next = !dark;
    localStorage.setItem(KEY, next ? "dark" : "light");
    document.documentElement.classList.toggle("dark", next);
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label={dark ? "Mode gelap aktif, ganti ke mode terang" : "Mode terang aktif, ganti ke mode gelap"}
      title={dark ? "Mode gelap" : "Mode terang"}
      onClick={toggle}
      className="relative flex h-9 w-[4.25rem] shrink-0 items-center rounded-full bg-slate-100 p-1 ring-1 ring-[#503200]/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#503200]/40"
    >
      {/* pil yang meluncur */}
      <span
        aria-hidden
        className={`absolute left-1 top-1 h-7 w-7 rounded-full shadow-md transition-[translate,background-color] duration-300 ease-[cubic-bezier(0.34,1.4,0.64,1)] motion-reduce:transition-none ${
          dark ? "translate-x-8 bg-[#503200]" : "translate-x-0 bg-white"
        }`}
      />
      <span className="relative z-10 flex w-7 justify-center">
        <SunIcon className={`h-4 w-4 transition-colors duration-300 ${dark ? "text-slate-400" : "text-[#d99a00]"}`} />
      </span>
      <span className="relative z-10 ml-1 flex w-7 justify-center">
        <MoonIcon className={`h-4 w-4 transition-colors duration-300 ${dark ? "text-[#f7c200]" : "text-slate-400"}`} />
      </span>
    </button>
  );
}

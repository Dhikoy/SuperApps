"use client";

import { useCallback, useEffect, useState, type ComponentType } from "react";
import type { GlassIconRevealProps } from "@/components/ui/liquid-glass-logo-reveal";

// Efek kaca (WebGL) diunduh lewat import() hanya saat dipakai; next/dynamic justru mem-preload-nya
const loadGlass = () => import("@/components/ui/liquid-glass-logo-reveal").then((m) => m.GlassIconReveal);

const BG = "#0a0704"; // sama dengan dasar .login-mesh
const FADE_MS = 600;
// Waktu muat efek + bangun bentuk logo kira-kira; animasi kaca baru mulai setelah itu
const LOAD_MS = 300;
// Satu putaran efek kaca "dark": present 2.4 dtk + tail 1.1 dtk (lihat liquid-glass-logo-reveal)
const REVEAL_SECONDS = 3.5;

type Mode = "full" | "short";
const MODES: Record<Mode, { speed: number; holdMs: number }> = {
  full: { speed: 1, holdMs: 700 }, // belum login: diputar utuh
  short: { speed: 2.4, holdMs: 250 }, // sudah login: sekilas saja
};

/**
 * Dijalankan di <head> sebelum halaman tergambar (sekali per sesi tab), lewat html[data-splash]:
 * off | full (belum login) | short (sudah login). Efek kaca dipakai di semua perangkat.
 */
export const SPLASH_DECIDE_SCRIPT = `(function(){var d=document.documentElement;try{var k='bci-splash-seen';var seen=sessionStorage.getItem(k)==='1';var calm=matchMedia('(prefers-reduced-motion: reduce)').matches;sessionStorage.setItem(k,'1');var p=location.pathname;d.dataset.splash=(seen||calm)?'off':(p.indexOf('/login')===0||p.indexOf('/lupa-password')===0?'full':'short');}catch(e){d.dataset.splash='off';}})();`;

/** Animasi logo saat web dibuka; utuh sebelum login, singkat bila sudah login. Bisa dilewati. */
export function AppSplash() {
  const [phase, setPhase] = useState<"show" | "leaving" | "done">("show");
  const [mode, setMode] = useState<Mode | null>(null);
  const [lite, setLite] = useState(false);
  const [Glass, setGlass] = useState<ComponentType<GlassIconRevealProps> | null>(null);

  const leave = useCallback(() => {
    setPhase((p) => (p === "show" ? "leaving" : p));
  }, []);

  useEffect(() => {
    const { splash } = document.documentElement.dataset;
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (splash !== "full" && splash !== "short") {
      timers.push(setTimeout(() => setPhase("done"), 0));
    } else {
      const { speed, holdMs } = MODES[splash];
      loadGlass()
        .then((component) => setGlass(() => component))
        .catch(() => setLite(true)); // gagal unduh: logo fade sebagai cadangan
      timers.push(setTimeout(() => setMode(splash), 0));
      timers.push(setTimeout(leave, LOAD_MS + (REVEAL_SECONDS / speed) * 1000 + holdMs));
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") leave();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener("keydown", onKey);
    };
  }, [leave]);

  useEffect(() => {
    if (phase !== "leaving") return;
    const t = setTimeout(() => {
      setPhase("done");
      document.documentElement.dataset.splash = "off";
    }, FADE_MS);
    return () => clearTimeout(t);
  }, [phase]);

  if (phase === "done") return null;

  return (
    <div
      onClick={leave}
      className={`app-splash fixed inset-0 z-[200] cursor-pointer transition-opacity ease-out ${
        phase === "leaving" ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
      style={{ backgroundColor: BG, transitionDuration: `${FADE_MS}ms` }}
    >
      {mode && lite && (
        // Versi ringan: logo emas muncul pelan, cukup CSS (tanpa WebGL)
        <span
          role="img"
          aria-label="Brown Cinnamons International"
          className="app-splash-lite pointer-events-none absolute inset-0 m-auto block aspect-square w-[min(82vw,460px)]"
        />
      )}

      {mode && !lite && Glass && (
        <Glass
          logo="/logo-bci.png"
          label="Brown Cinnamons International"
          look="dark"
          background={BG}
          plateColor="#1c1309"
          logoColor="#f2cf7a"
          tileSize={340}
          logoScale={0.85}
          finalScale={1.35}
          loop={false}
          speed={MODES[mode].speed}
          // weight: garis logo BCI sangat tipis, ditebalkan sedikit supaya tetap tegas saat kecil
          tuning={{ swell: 0.9, halo: 0.8, weight: 0.008 }}
          className="pointer-events-none h-full w-full"
        />
      )}

      {mode === "full" && (
        <p
          className="login-splash-tagline pointer-events-none absolute inset-x-0 bottom-[22%] text-center text-[11px] font-semibold uppercase tracking-[0.4em] text-[#f2cf7a]/70"
          style={{ animationDelay: `${lite ? 700 : LOAD_MS + 2400}ms` }}
        >
          SuperApps Enterprise
        </p>
      )}

      {mode === "full" && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            leave();
          }}
          className="absolute bottom-[calc(1.5rem+env(safe-area-inset-bottom,0px))] right-6 rounded-full px-4 py-2 text-xs font-medium text-white/50 ring-1 ring-white/10 transition-colors hover:text-white/80 hover:ring-white/25"
        >
          Lewati
        </button>
      )}
    </div>
  );
}

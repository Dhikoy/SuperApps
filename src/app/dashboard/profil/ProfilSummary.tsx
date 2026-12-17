"use client";

import { useEffect, useState, type ReactNode } from "react";
import { RECAP_STATUSES, type RecapCounts } from "@/lib/attendance-recap";

const EASE = "cubic-bezier(0.22,1,0.36,1)";

/** Angka naik dari 0 ke `to` (easeOutQuart). Langsung selesai bila pengguna mematikan animasi. */
function useCountUp(to: number, delay = 350, duration = 1300) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now() + (reduce ? 0 : delay);
    const span = reduce ? 1 : duration;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / span));
      setV(Math.round(to * (1 - (1 - p) ** 4)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, delay, duration]);
  return v;
}

function StatTile({
  title,
  value,
  note,
  hero,
  index,
}: {
  title: string;
  value: number;
  note: string;
  hero?: boolean;
  index: number;
}) {
  const shown = useCountUp(value);
  return (
    <article
      style={{ animationDelay: `${120 + index * 70}ms` }}
      className={`animate-rise relative flex min-h-[148px] min-w-0 flex-col overflow-hidden rounded-[20px] p-4 transition-transform duration-500 hover:-translate-y-1 motion-reduce:transition-none sm:p-5 ${
        hero
          ? "bg-[linear-gradient(135deg,#503200_0%,#1a1208_100%)] text-white shadow-[0_14px_30px_-16px_rgba(80,50,0,0.7)] ring-1 ring-white/10"
          : "border border-slate-200/80 bg-white text-slate-900 shadow-sm"
      }`}
    >
      {hero && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_80%_at_100%_100%,rgba(247,194,0,0.28),transparent_60%)]"
        />
      )}
      <div className="relative flex items-start justify-between gap-2">
        <h3 className="text-sm font-medium tracking-tight sm:text-base">{title}</h3>
        <a
          href="#presensi"
          aria-label={`Lihat tabel presensi (${title})`}
          className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition-[transform,background-color,color] duration-300 hover:rotate-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f7c200] sm:h-9 sm:w-9 ${
            hero
              ? "bg-[#f7c200] text-black hover:bg-[#ffd23d]"
              : "text-slate-600 ring-[1.5px] ring-inset ring-slate-300 hover:bg-[#f7c200] hover:text-black hover:ring-[#f7c200]"
          }`}
          style={{ transitionTimingFunction: EASE }}
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
            <path d="M7 17 17 7M8 7h9v9" />
          </svg>
        </a>
      </div>
      <p className="relative mt-auto pt-3 text-4xl font-semibold leading-none tracking-[-0.04em] tabular-nums sm:text-5xl">
        <span aria-hidden>{shown}</span>
        <span className="sr-only">{value}</span>
      </p>
      <p className={`relative mt-2 truncate text-xs sm:text-[13px] ${hero ? "text-[#f7d97a]" : "text-slate-500"}`}>{note}</p>
    </article>
  );
}

const ARC = "M32 120a98 98 0 0 1 196 0";

/** Setengah lingkaran: bagian tiap status presensi bulan terpilih. */
function AttendanceGauge({ counts }: { counts: RecapCounts }) {
  const total = RECAP_STATUSES.reduce((n, s) => n + counts[s.key], 0);
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(raf);
  }, []);
  const pct = useCountUp(total ? Math.round((counts.HADIR / total) * 100) : 0, 450);

  const lens = RECAP_STATUSES.map((s) => (total ? (counts[s.key] / total) * 100 : 0));
  const segs = RECAP_STATUSES.map((s, i) => ({
    ...s,
    len: lens[i],
    off: -lens.slice(0, i).reduce((a, b) => a + b, 0),
  }));

  return (
    <div className="relative mx-auto mt-2 grid w-full max-w-[300px] place-items-end">
      <svg viewBox="0 0 260 142" className="h-auto w-full overflow-visible" role="img" aria-label="Komposisi status presensi">
        <path d={ARC} pathLength={100} fill="none" strokeWidth={36} strokeLinecap="round" className="stroke-slate-100" />
        {/* Digambar terbalik agar ujung bulat segmen awal menimpa segmen sesudahnya */}
        {[...segs].reverse().map((s, i) => (
          <path
            key={s.key}
            d={ARC}
            pathLength={100}
            fill="none"
            stroke={s.color}
            strokeWidth={36}
            strokeLinecap="round"
            strokeDasharray={drawn ? `${s.len} 100` : "0 100"}
            strokeDashoffset={s.off}
            opacity={s.len < 0.5 ? 0 : 1}
            className="motion-reduce:transition-none"
            style={{
              transition: `stroke-dasharray 1.3s cubic-bezier(0.65,0,0.35,1) ${450 + (segs.length - 1 - i) * 80}ms`,
            }}
          >
            <title>{`${s.label}: ${counts[s.key]} hari`}</title>
          </path>
        ))}
      </svg>
      <p className="absolute inset-x-0 bottom-0 grid justify-items-center">
        <span className="text-4xl font-semibold leading-none tracking-[-0.05em] text-slate-900 tabular-nums sm:text-5xl">
          {total ? `${pct}%` : "–"}
        </span>
        <span className="mt-1 text-xs text-slate-500">{total ? "Hadir tepat waktu" : "Belum ada data"}</span>
      </p>
    </div>
  );
}

export function ProfilGaugeCard({
  counts,
  periodLabel,
  picker,
  className = "",
}: {
  counts: RecapCounts;
  periodLabel: string;
  picker: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-labelledby="ringkasan-h"
      style={{ animationDelay: "60ms" }}
      className={`animate-rise flex min-w-0 flex-col rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="ringkasan-h" className="text-lg font-semibold tracking-tight text-slate-900">
            Ringkasan presensi
          </h2>
          <p className="text-sm text-slate-500">{periodLabel}</p>
        </div>
        {picker}
      </div>
      <div className="flex flex-1 flex-col justify-center">
        <AttendanceGauge counts={counts} />
      </div>
      <ul className="mt-5 grid grid-cols-2 gap-2 text-sm">
        {RECAP_STATUSES.map((s) => (
          <li key={s.key} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2">
            <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ background: s.color }} />
            <span className="min-w-0 flex-1 truncate text-slate-600">{s.label}</span>
            <span className="font-semibold tabular-nums text-slate-900">{counts[s.key]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ProfilStatTiles({ counts, totalMasuk, periodLabel }: { counts: RecapCounts; totalMasuk: number; periodLabel: string }) {
  const tiles = [
    { title: "Total Masuk", value: totalMasuk, note: periodLabel, hero: true },
    { title: "Hadir", value: counts.HADIR, note: "Masuk tepat waktu" },
    { title: "Terlambat", value: counts.TERLAMBAT, note: "Lewat jam masuk shift" },
    { title: "Izin / Alpha", value: counts.IZIN + counts.ALPHA, note: `${counts.IZIN} izin · ${counts.ALPHA} alpha` },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {tiles.map((t, i) => (
        <StatTile key={t.title} index={i} {...t} />
      ))}
    </div>
  );
}

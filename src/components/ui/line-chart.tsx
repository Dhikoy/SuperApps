"use client";

import { useEffect, useId, useRef, useState } from "react";
import { monotonePath, niceScale } from "@/lib/attendance-recap";

// Diadaptasi dari "line-charts-9": latar titik, garis bantu putus-putus, garis berpendar yang
// digambar dari kiri ke kanan, dan titik aktif bertepi putih. SVG biasa, tanpa recharts.

export type LineSeries = { key: string; label: string; color: string; values: number[] };

const HEIGHT = 280;
const PAD = { top: 16, right: 18, bottom: 32, left: 40 };
const LABEL_WIDTH = 64;

export function LineChart({
  labels,
  titles,
  series,
  ariaLabel,
}: {
  /** Label sumbu X (pendek) dan judul tooltip (lengkap), satu per titik. */
  labels: string[];
  titles: string[];
  series: LineSeries[];
  ariaLabel: string;
}) {
  const id = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    if (boxRef.current) ro.observe(boxRef.current);
    return () => ro.disconnect();
  }, []);

  const n = labels.length;
  const innerW = Math.max(0, width - PAD.left - PAD.right);
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const { step, top } = niceScale(Math.max(0, ...series.flatMap((s) => s.values)));
  const x = (i: number) => PAD.left + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const y = (v: number) => PAD.top + innerH - (v / top) * innerH;
  // Label terakhir selalu tampil; sisanya dijarangkan supaya tidak bertumpuk di HP.
  const every = Math.max(1, Math.ceil((n * LABEL_WIDTH) / Math.max(1, innerW)));
  const current = active !== null && active < n ? active : null;

  function nearest(clientX: number) {
    const left = boxRef.current?.getBoundingClientRect().left ?? 0;
    const i = n === 1 ? 0 : Math.round(((clientX - left - PAD.left) / innerW) * (n - 1));
    setActive(Math.max(0, Math.min(n - 1, i)));
  }

  return (
    <div
      ref={boxRef}
      role="group"
      aria-label={`${ariaLabel}. Pakai panah kiri dan kanan untuk membaca tiap titik.`}
      tabIndex={0}
      className="relative touch-pan-y rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#503200]/40"
      style={{ height: HEIGHT }}
      onPointerMove={(e) => nearest(e.clientX)}
      onPointerDown={(e) => nearest(e.clientX)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
      onBlur={() => setActive(null)}
      onKeyDown={(e) => {
        const move = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!move) return;
        e.preventDefault();
        setActive(Math.max(0, Math.min(n - 1, (current ?? (move > 0 ? -1 : n)) + move)));
      }}
    >
      {width > 0 && (
        <svg width={width} height={HEIGHT} aria-hidden className="block overflow-visible text-slate-400">
          <defs>
            <pattern id={`${id}-dots`} width="20" height="20" patternUnits="userSpaceOnUse">
              <circle cx="10" cy="10" r="1" fill="currentColor" fillOpacity="0.25" />
            </pattern>
          </defs>
          <rect x={PAD.left} y={PAD.top} width={innerW} height={innerH} fill={`url(#${id}-dots)`} />

          {Array.from({ length: top / step + 1 }, (_, i) => i * step).map((v) => (
            <g key={v}>
              <line
                x1={PAD.left}
                x2={PAD.left + innerW}
                y1={y(v)}
                y2={y(v)}
                stroke="currentColor"
                strokeOpacity={v === 0 ? 0.5 : 0.25}
                strokeDasharray={v === 0 ? undefined : "4 8"}
              />
              <text x={PAD.left - 10} y={y(v) + 4} textAnchor="end" className="fill-slate-500 text-[11px] tabular-nums">
                {v.toLocaleString("id-ID")}
              </text>
            </g>
          ))}

          {labels.map(
            (label, i) =>
              (n - 1 - i) % every === 0 && (
                <text
                  key={label}
                  x={x(i)}
                  y={HEIGHT - 10}
                  textAnchor={n > 1 && i === n - 1 ? "end" : "middle"}
                  className="fill-slate-500 text-[11px]"
                >
                  {label}
                </text>
              ),
          )}

          {current !== null && (
            <line
              x1={x(current)}
              x2={x(current)}
              y1={PAD.top}
              y2={PAD.top + innerH}
              stroke="currentColor"
              strokeDasharray="3 3"
            />
          )}

          {series.map((s) => (
            <g key={s.key}>
              {n > 1 ? (
                <path
                  d={monotonePath(s.values.map((v, i) => ({ x: x(i), y: y(v) })))}
                  pathLength={1}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  className="animate-line-draw"
                  style={{ filter: `drop-shadow(0 5px 7px ${s.color}80)` }}
                />
              ) : (
                // Baru satu titik: garis putus-putus menandai tingginya.
                <line
                  x1={PAD.left}
                  x2={PAD.left + innerW}
                  y1={y(s.values[0])}
                  y2={y(s.values[0])}
                  stroke={s.color}
                  strokeOpacity={0.45}
                  strokeDasharray="4 6"
                />
              )}
              {s.values.map(
                (v, i) =>
                  (i === current || n <= 12) && (
                    <circle
                      key={i}
                      cx={x(i)}
                      cy={y(v)}
                      r={i === current ? 6 : 4}
                      fill={s.color}
                      strokeWidth={2}
                      className={i === current ? "stroke-white" : "animate-fade-in motion-reduce:animate-none"}
                      style={i === current ? undefined : { stroke: "var(--surface)" }}
                    />
                  ),
              )}
            </g>
          ))}
        </svg>
      )}

      {current !== null && width > 0 && (
        <div
          role="status"
          className="pointer-events-none absolute top-2 z-10 w-44 rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg"
          style={{
            left: x(current) > width / 2 ? Math.max(0, x(current) - 176 - 14) : Math.min(width - 176, x(current) + 14),
          }}
        >
          <p className="mb-1.5 font-medium text-slate-500">{titles[current]}</p>
          {series.map((s) => (
            <p key={s.key} className="flex items-center gap-2 py-0.5">
              <span className="h-0.5 w-3 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
              <span className="flex-1 text-slate-500">{s.label}</span>
              <span className="font-bold text-slate-900 tabular-nums">{s.values[current].toLocaleString("id-ID")}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

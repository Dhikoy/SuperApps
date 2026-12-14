"use client";

import { useEffect, useRef } from "react";

// Diadaptasi dari komponen DitherDonutChart: kanvas titik "dither" bergelombang,
// tanpa motion/lucide (tidak terpasang) dan dengan data dari props.

export type DonutSegment = { key: string; label: string; color: string; value: number };

const R_IN = 55;
const R_OUT = 86;
const GAP = 0.07;
const CELL = 4.6;
const TOP = -Math.PI / 2;

const smoothstep = (min: number, max: number, value: number) => {
  const x = Math.max(0, Math.min(1, (value - min) / (max - min)));
  return x * x * (3 - 2 * x);
};

const hash = (x: number, y: number) => {
  const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return h - Math.floor(h);
};

/** Sudut awal/akhir tiap segmen, mulai dari jam 12 searah jarum jam (rentang -π/2 … 3π/2). */
export function segmentAngles(values: number[]) {
  const total = values.reduce((a, b) => a + b, 0);
  let start = TOP;
  return values.map((v) => {
    const sweep = total ? (v / total) * Math.PI * 2 : 0;
    const seg = { start, end: start + sweep };
    start += sweep;
    return seg;
  });
}

/** Indeks segmen pada titik (koordinat logis 0–200), atau -1 bila di luar cincin. */
export function segmentIndexAt(values: number[], x: number, y: number) {
  const dx = x - 100;
  const dy = y - 100;
  const dist = Math.hypot(dx, dy);
  if (dist < R_IN || dist > R_OUT + 6) return -1;
  let a = Math.atan2(dy, dx);
  if (a < TOP) a += Math.PI * 2;
  return segmentAngles(values).findIndex((s, i) => values[i] > 0 && a >= s.start && a < s.end);
}

function drawRoundedWedge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rIn: number,
  rOut: number,
  aStart: number,
  aEnd: number,
  cr: number,
) {
  const sweep = aEnd - aStart;
  if (sweep <= 0.001) return;
  const c = Math.min(cr, (rOut - rIn) / 2, (sweep * rIn) / 2);
  const p = (r: number, a: number) => [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;

  ctx.moveTo(...p(rIn, aStart + c / rIn));
  ctx.arc(cx, cy, rIn, aStart + c / rIn, aEnd - c / rIn);
  ctx.arcTo(...p(rIn, aEnd), ...p(rOut, aEnd), c);
  ctx.arcTo(...p(rOut, aEnd), ...p(rOut, aEnd - c / rOut), c);
  ctx.arc(cx, cy, rOut, aEnd - c / rOut, aStart + c / rOut, true);
  ctx.arcTo(...p(rOut, aStart), ...p(rIn, aStart), c);
  ctx.arcTo(...p(rIn, aStart), ...p(rIn, aStart + c / rIn), c);
}

export function DitherDonutChart({
  segments,
  hoverKey = null,
  onHover,
  onSelect,
  label,
  className = "",
  children,
}: {
  segments: DonutSegment[];
  hoverKey?: string | null;
  onHover?: (key: string | null) => void;
  onSelect?: (key: string) => void;
  /** Ringkasan untuk pembaca layar (kanvas tidak terbaca). */
  label: string;
  className?: string;
  /** Isi di tengah donut. */
  children?: React.ReactNode;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const segRef = useRef(segments);
  const hoverRef = useRef(hoverKey);
  useEffect(() => {
    segRef.current = segments;
    hoverRef.current = hoverKey;
  }, [segments, hoverKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const born = performance.now();
    let size = 0;
    let visible = true;
    let time = 0;
    let raf = 0;

    const ro = new ResizeObserver(([entry]) => {
      size = entry.contentRect.width;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = canvas.height = Math.round(size * dpr);
    });
    ro.observe(canvas);
    // Hemat baterai HP: berhenti menggambar saat kanvas tidak terlihat.
    const io = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting));
    io.observe(canvas);

    const draw = () => {
      raf = requestAnimationFrame(draw);
      if (!visible || document.hidden || !size) return;
      if (!reduced) time += 0.02;
      const grow = reduced ? 1 : 1 - Math.pow(2, (-10 * Math.min(1, (performance.now() - born) / 700)));

      ctx.setTransform(canvas.width / 200, 0, 0, canvas.height / 200, 0, 0);
      ctx.clearRect(0, 0, 200, 200);

      // Semua nol: tampilkan cincin abu-abu tipis supaya kartu tidak kosong.
      const empty = segRef.current.every((s) => !s.value);
      const segs = empty ? [{ key: "", label: "", color: "#94a3b8", value: 1 }] : segRef.current;
      const hover = hoverRef.current;
      const angles = segmentAngles(segs.map((s) => s.value));

      segs.forEach((seg, i) => {
        if (!seg.value) return;
        const aStart = TOP + (angles[i].start - TOP) * grow + GAP / 2;
        const aEnd = TOP + (angles[i].end - TOP) * grow - GAP / 2;
        if (aEnd <= aStart) return;

        const isHovered = hover === seg.key;
        ctx.save();
        if (isHovered) {
          const mid = (aStart + aEnd) / 2;
          ctx.translate(Math.cos(mid) * 6, Math.sin(mid) * 6);
          ctx.shadowColor = seg.color;
          ctx.shadowBlur = 5;
        }
        ctx.beginPath();
        drawRoundedWedge(ctx, 100, 100, R_IN, R_OUT, aStart, aEnd, 6);
        ctx.clip();
        ctx.globalAlpha = empty ? 0.3 : isHovered ? 1 : hover ? 0.22 : 0.8;
        ctx.fillStyle = seg.color;

        for (let x = 14; x <= 186; x += CELL) {
          for (let y = 14; y <= 186; y += CELL) {
            const dx = x - 100;
            const dy = y - 100;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < R_IN - CELL || dist > R_OUT + CELL) continue;
            let rel = Math.atan2(dy, dx) - aStart;
            while (rel < 0) rel += Math.PI * 2;
            if (rel > aEnd - aStart) continue;

            const fullness = smoothstep(0.62, 1, (dist - R_IN) / (R_OUT - R_IN));
            const a = Math.atan2(dy, dx);
            const waveRaw = reduced
              ? 0
              : Math.sin(dist * 0.1 - time) + Math.sin(a * 3 + time * 1.5) + Math.sin(dx * 0.05 + dy * 0.05 + time * 2);
            const wave = smoothstep(-1.5, 1.5, waveRaw);
            const s = CELL * ((isHovered ? 0.46 : 0.34) + 0.36 * fullness + 0.26 * wave) * (0.78 + 0.42 * hash(x, y));
            ctx.fillRect(x - s / 2, y - s / 2, s, s);
          }
        }
        ctx.restore();
      });
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  const indexAt = (e: React.PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return segmentIndexAt(
      segments.map((s) => s.value),
      ((e.clientX - r.left) / r.width) * 200,
      ((e.clientY - r.top) / r.height) * 200,
    );
  };

  return (
    <div role="img" aria-label={label} className={`relative ${className}`}>
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        onPointerMove={(e) => {
          const i = indexAt(e);
          e.currentTarget.style.cursor = i >= 0 && onSelect ? "pointer" : "";
          onHover?.(i >= 0 ? segments[i].key : null);
        }}
        onPointerLeave={() => onHover?.(null)}
        onClick={(e) => {
          const i = indexAt(e);
          if (i >= 0) onSelect?.(segments[i].key);
        }}
      />
      {children && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          {children}
        </div>
      )}
    </div>
  );
}

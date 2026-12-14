"use client";

import { useState } from "react";
import { DitherDonutChart } from "@/components/ui/dither-donut-chart";
import { formatRupiah } from "@/lib/payroll-policy";

type Summary = {
  pendapatanUsaha: number;
  pendapatanLuar: number;
  hpp: number;
  bebanOperasional: number;
  bebanLain: number;
  labaBersih: number;
};

const compact = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });

/** Ke mana pendapatan bulan ini: HPP + beban + laba = pendapatan (saat untung). */
export function LabaRugiChart({ summary }: { summary: Summary }) {
  const [hover, setHover] = useState<string | null>(null);
  const pendapatan = summary.pendapatanUsaha + summary.pendapatanLuar;
  const beban = summary.hpp + summary.bebanOperasional + summary.bebanLain;
  const laba = summary.labaBersih;

  // Nilai negatif (jurnal balik) tidak bisa digambar sebagai potongan donut.
  const segments = [
    { key: "hpp", label: "HPP", color: "#f97316", amount: summary.hpp },
    { key: "ops", label: "Beban operasional", color: "#ef4444", amount: summary.bebanOperasional },
    { key: "lain", label: "Beban lain-lain", color: "#a855f7", amount: summary.bebanLain },
    { key: "laba", label: "Laba bersih", color: "#10b981", amount: laba },
  ].map((s) => ({ ...s, value: Math.max(0, s.amount) }));
  const total = segments.reduce((a, s) => a + s.value, 0);

  return (
    <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row">
      <DitherDonutChart
        className="h-44 w-44 shrink-0"
        segments={segments}
        hoverKey={hover}
        onHover={setHover}
        label={`Pendapatan ${formatRupiah(pendapatan)}, beban ${formatRupiah(beban)}, laba bersih ${formatRupiah(laba)}`}
      >
        <p className="text-xs text-slate-500">{laba < 0 ? "Rugi bersih" : "Laba bersih"}</p>
        <p className={`text-2xl font-bold tracking-tight tabular-nums ${laba < 0 ? "text-red-600" : "text-slate-900"}`}>
          {laba < 0 ? "-" : ""}
          Rp {compact.format(Math.abs(laba))}
        </p>
        {pendapatan > 0 && (
          <p className="text-[11px] text-slate-400">margin {Math.round((laba / pendapatan) * 100)}%</p>
        )}
      </DitherDonutChart>

      <div className="w-full flex-1 text-sm">
        <div className="mb-2 flex items-baseline justify-between rounded-xl bg-slate-50 px-3 py-2">
          <span className="font-medium text-slate-600">Pendapatan</span>
          <span className="text-lg font-bold text-emerald-600 tabular-nums">{formatRupiah(pendapatan)}</span>
        </div>
        <ul className="space-y-1">
          {segments.map((s) => (
            <li
              key={s.key}
              onMouseEnter={() => setHover(s.key)}
              onMouseLeave={() => setHover(null)}
              className={`flex items-center justify-between gap-3 rounded-xl px-3 py-1.5 transition-colors ${
                hover === s.key ? "bg-slate-100" : ""
              }`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                <span className="truncate text-slate-700">{s.label}</span>
              </span>
              <span className="flex shrink-0 items-center gap-3">
                <span className="font-semibold text-slate-900 tabular-nums">
                  {formatRupiah(s.amount)}
                </span>
                <span className="w-9 text-right font-mono text-xs text-slate-400">
                  {total ? Math.round((s.value / total) * 100) : 0}%
                </span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 px-3 text-xs text-slate-500">
          Total beban <span className="font-semibold text-red-600">{formatRupiah(beban)}</span>
        </p>
      </div>
    </div>
  );
}

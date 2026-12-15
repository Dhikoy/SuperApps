"use client";

import { useState } from "react";
import { Card } from "@/components/ui";
import { LineChart } from "@/components/ui/line-chart";
import {
  RECAP_STATUSES,
  presenceRate,
  recapBuckets,
  recapLabel,
  recapPeriods,
  sumRecap,
  type RecapDay,
  type RecapMode,
  type RecapStatus,
} from "@/lib/attendance-recap";

const MODES: { key: RecapMode; label: string; column: string; unit: string }[] = [
  { key: "harian", label: "Harian", column: "Tanggal", unit: "Jumlah karyawan per tanggal. Hari tanpa catatan absen tidak ditampilkan." },
  { key: "bulanan", label: "Bulanan", column: "Bulan", unit: "Total hari absen semua karyawan per bulan (1 karyawan × 1 hari = 1)." },
  { key: "tahunan", label: "Tahunan", column: "Tahun", unit: "Total hari absen semua karyawan per tahun (1 karyawan × 1 hari = 1)." },
];

const ARROW_CLASS =
  "flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40";

export function RekapKehadiran({ days }: { days: RecapDay[] }) {
  const [mode, setMode] = useState<RecapMode>("harian");
  /** Mundur berapa rentang dari yang terbaru. */
  const [back, setBack] = useState(0);
  const [hidden, setHidden] = useState<RecapStatus[]>([]);

  const { column, unit } = MODES.find((m) => m.key === mode)!;
  const periods = recapPeriods(days, mode);
  const index = periods.length - 1 - back;
  const period = periods[index] ?? "";
  const buckets = recapBuckets(days, mode, period);
  const totals = sumRecap(buckets);
  const rate = presenceRate(totals);

  // Tahunan menampilkan semua tahun sekaligus, jadi tidak ada rentang pembanding.
  const prev = index > 0 ? periods[index - 1] : null;
  const prevRate = prev !== null ? presenceRate(sumRecap(recapBuckets(days, mode, prev))) : null;
  const diff = rate !== null && prevRate !== null ? rate - prevRate : null;

  const first = buckets[0]?.key;
  const last = buckets.at(-1)?.key;
  const shown = RECAP_STATUSES.filter((s) => !hidden.includes(s.key));

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-slate-900">Rekap Kehadiran</h2>
        <div role="group" aria-label="Rentang rekap" className="flex rounded-full bg-slate-100 p-1 text-xs font-semibold">
          {MODES.map((m) => (
            <button
              key={m.key}
              type="button"
              aria-pressed={mode === m.key}
              onClick={() => {
                setMode(m.key);
                setBack(0);
              }}
              className={`rounded-full px-3.5 py-1.5 transition-colors ${
                mode === m.key ? "bg-[#503200] text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {!first || !last ? (
        <p className="py-10 text-center text-sm text-slate-500">Belum ada data presensi.</p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500">Tingkat kehadiran (hadir + terlambat)</p>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-3">
                <span className="text-4xl font-bold tracking-tight text-slate-900">{rate}%</span>
                {diff !== null && prev !== null && (
                  <span className="text-sm text-slate-500">
                    <span className={`font-semibold ${diff < 0 ? "text-red-600" : diff > 0 ? "text-emerald-600" : ""}`}>
                      {diff < 0 ? "▼" : diff > 0 ? "▲" : "="} {Math.abs(diff)} poin
                    </span>{" "}
                    dari {recapLabel(prev, "long")}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {first === last ? recapLabel(first, "long") : `${recapLabel(first, "long")} – ${recapLabel(last, "long")}`}
              </p>
            </div>
            {mode !== "tahunan" && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Periode sebelumnya"
                  disabled={index <= 0}
                  onClick={() => setBack(back + 1)}
                  className={ARROW_CLASS}
                >
                  ‹
                </button>
                <span className="min-w-28 text-center text-sm font-semibold text-slate-800">{recapLabel(period, "long")}</span>
                <button
                  type="button"
                  aria-label="Periode berikutnya"
                  disabled={back === 0}
                  onClick={() => setBack(back - 1)}
                  className={ARROW_CLASS}
                >
                  ›
                </button>
              </div>
            )}
          </div>

          {/* Legenda sekaligus total; klik untuk menyembunyikan garis */}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {RECAP_STATUSES.map((s) => {
              const off = hidden.includes(s.key);
              return (
                <button
                  key={s.key}
                  type="button"
                  aria-pressed={!off}
                  title={off ? "Tampilkan garis" : "Sembunyikan garis"}
                  onClick={() => setHidden(off ? hidden.filter((k) => k !== s.key) : [...hidden, s.key])}
                  className={`flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2 text-left transition-opacity hover:bg-slate-100 ${
                    off ? "opacity-45" : ""
                  }`}
                >
                  <span className="h-1 w-4 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                  <span className="min-w-0">
                    <span className="block truncate text-xs text-slate-500">{s.label}</span>
                    <span className="block font-bold text-slate-900 tabular-nums">{totals[s.key].toLocaleString("id-ID")}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-4">
            {/* key: animasi garis diulang saat rentang berganti */}
            <LineChart
              key={`${mode}:${period}`}
              labels={buckets.map((b) => recapLabel(b.key, "short"))}
              titles={buckets.map((b) => recapLabel(b.key, "long"))}
              series={shown.map((s) => ({ ...s, values: buckets.map((b) => b[s.key]) }))}
              ariaLabel={`Grafik rekap kehadiran ${mode} ${period && recapLabel(period, "long")}`}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500">{unit}</p>

          <details className="group mt-3 text-sm">
            <summary className="cursor-pointer text-xs font-semibold text-amber-700 hover:underline">Lihat angka dalam tabel</summary>
            <div className="mt-2 max-h-72 overflow-auto rounded-xl border border-slate-200">
              {/* Batalkan lebar minimum 720px dari globals.css: lima kolom ini muat di HP */}
              <table className="w-full text-xs sm:text-sm" style={{ minWidth: 0 }}>
                <thead className="sticky top-0 bg-slate-100 text-[10px] text-slate-600 sm:text-xs">
                  <tr>
                    <th className="px-2 py-2 text-left font-semibold sm:px-3">{column}</th>
                    {RECAP_STATUSES.map((s) => (
                      <th key={s.key} className="px-1 py-2 text-right font-semibold sm:px-3">{s.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {buckets.map((b) => (
                    <tr key={b.key} className="border-t border-slate-200">
                      <td className="whitespace-nowrap px-2 py-2 sm:px-3 text-slate-700">{recapLabel(b.key, "short")}</td>
                      {RECAP_STATUSES.map((s) => (
                        <td key={s.key} className="px-1 py-2 text-right text-slate-900 sm:px-3 tabular-nums">
                          {b[s.key].toLocaleString("id-ID")}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </Card>
  );
}

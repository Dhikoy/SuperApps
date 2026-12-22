"use client";

import { useState } from "react";
import Link from "next/link";
import { Card, StatCard } from "@/components/ui";
import { Modal } from "@/components/ui/Modal";
import { RECAP_STATUSES } from "@/lib/attendance-recap";
import { DitherDonutChart } from "@/components/ui/dither-donut-chart";

export type KehadiranRow = {
  nik: string;
  name: string;
  company: string | null;
  status: string;
  leaveType: string | null;
  clockInTime: string | null;
};

// Warna sama dengan grafik rekap; "Belum Absen" memakai emas brand (#f7c200), "Bebas Absen" abu netral.
const STATUSES = [
  ...RECAP_STATUSES,
  { key: "BELUM_ABSEN", label: "Belum Absen", color: "#f7c200" },
  { key: "BEBAS_ABSEN", label: "Bebas Absen", color: "#94a3b8" },
];

/** Donut kehadiran hari ini + kartu "Belum Absen"; `children` = kartu indikator lain. */
export function KehadiranHariIni({
  dateLabel,
  rows: allRows,
  children,
}: {
  dateLabel: string;
  rows: KehadiranRow[];
  children: React.ReactNode;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [showExempt, setShowExempt] = useState(false);

  // Karyawan bebas absen disembunyikan dari grafik kecuali dimunculkan lewat tombol
  const exemptCount = allRows.filter((r) => r.status === "BEBAS_ABSEN").length;
  const rows = showExempt ? allRows : allRows.filter((r) => r.status !== "BEBAS_ABSEN");
  const segments = STATUSES.filter((s) => showExempt || s.key !== "BEBAS_ABSEN").map((s) => ({ ...s, value: rows.filter((r) => r.status === s.key).length }));
  const count = (key: string) => segments.find((s) => s.key === key)?.value ?? 0;
  const present = count("HADIR") + count("TERLAMBAT");
  // Karyawan bebas absen tidak ikut dihitung "sudah hadir x dari y"
  const required = rows.length - count("BEBAS_ABSEN");
  const opened = STATUSES.find((s) => s.key === open);
  const list = rows.filter((r) => r.status === open);

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Kehadiran Hari Ini</h2>
              <p className="text-xs text-slate-500">{dateLabel} · klik status untuk melihat nama</p>
            </div>
            <Link
              href="/dashboard/presensi/harian"
              className="shrink-0 text-xs font-semibold text-amber-700 hover:underline"
            >
              Detail →
            </Link>
          </div>

          <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row">
            <DitherDonutChart
              className="h-44 w-44 shrink-0"
              segments={segments}
              hoverKey={hover}
              onHover={setHover}
              onSelect={setOpen}
              label={segments.map((s) => `${s.label} ${s.value}`).join(", ")}
            >
              <p className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                {present}
                <span className="text-base font-semibold text-slate-400">/{required}</span>
              </p>
              <p className="text-xs text-slate-500">sudah hadir</p>
              {count("BEBAS_ABSEN") > 0 && (
                <p className="text-[11px] text-slate-400">+{count("BEBAS_ABSEN")} bebas absen</p>
              )}
            </DitherDonutChart>

            <ul className="w-full flex-1 space-y-1">
              {segments.map((s) => (
                <li key={s.key}>
                  <button
                    type="button"
                    disabled={!s.value}
                    onClick={() => setOpen(s.key)}
                    onMouseEnter={() => setHover(s.key)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(s.key)}
                    onBlur={() => setHover(null)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm transition-colors disabled:cursor-default disabled:opacity-50 ${
                      hover === s.key ? "bg-slate-100" : "hover:bg-slate-50"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                      <span className="font-medium text-slate-700">{s.label}</span>
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="font-semibold text-slate-900 tabular-nums">{s.value}</span>
                      <span className="w-9 text-right font-mono text-xs text-slate-400">
                        {rows.length ? Math.round((s.value / rows.length) * 100) : 0}%
                      </span>
                    </span>
                  </button>
                </li>
              ))}
              {exemptCount > 0 && (
                <li>
                  <button
                    type="button"
                    aria-pressed={showExempt}
                    onClick={() => setShowExempt((v) => !v)}
                    className="w-full rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#7a4f00] hover:underline"
                  >
                    {showExempt ? "Sembunyikan bebas absen" : `Tampilkan bebas absen (${exemptCount})`}
                  </button>
                </li>
              )}
            </ul>
          </div>
        </Card>

        <div className="grid grid-cols-2 content-start gap-4">
          <button
            type="button"
            onClick={() => setOpen("BELUM_ABSEN")}
            className="rounded-2xl text-left transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#503200]/40"
          >
            <StatCard title="Belum Absen" value={count("BELUM_ABSEN")} accent="gold" />
          </button>
          {children}
        </div>
      </div>

      {opened && (
        <Modal
          title={`${opened.label} hari ini`}
          subtitle={`${list.length} karyawan · ${dateLabel}`}
          onClose={() => setOpen(null)}
        >
          {list.length === 0 ? (
            <p className="text-sm text-slate-500">Tidak ada karyawan.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {list.map((r) => (
                <li key={r.nik} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-slate-800">{r.name}</span>
                    <span className="block text-xs text-slate-500">{r.company ?? "-"}</span>
                  </span>
                  <span className="shrink-0 text-xs text-slate-500 tabular-nums">
                    {r.clockInTime ? `Masuk ${r.clockInTime.slice(0, 5)}` : (r.leaveType ?? "")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}
    </>
  );
}

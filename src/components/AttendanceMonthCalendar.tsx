"use client";

import { useState } from "react";
import { MONTHS_ID } from "@/lib/period";
import { jakartaWeekday } from "@/lib/workdays";
import type { AttendanceDay } from "@/lib/staff-dashboard";

const WEEKDAYS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

type Tone = "hadir" | "terlambat" | "alpha" | "izin";

const TONES: Record<Tone, { label: string; cell: string; dot: string }> = {
  hadir: { label: "Hadir", cell: "bg-emerald-50 border-emerald-200", dot: "bg-emerald-500" },
  terlambat: { label: "Terlambat", cell: "bg-amber-50 border-amber-200", dot: "bg-amber-500" },
  izin: { label: "Izin/Cuti", cell: "bg-sky-50 border-sky-200", dot: "bg-sky-500" },
  alpha: { label: "Alpha", cell: "bg-rose-50 border-rose-200", dot: "bg-rose-500" },
};

function toneOf(d: AttendanceDay | undefined): Tone | null {
  if (!d) return null;
  if (d.leave || d.status === "IZIN") return "izin";
  if (d.status === "ALPHA") return "alpha";
  if (d.status === "TERLAMBAT") return "terlambat";
  if (d.clockIn || d.status === "HADIR") return "hadir";
  return null;
}

type Calendar = { year: number; month: number; days: Record<number, AttendanceDay> };

/** Kalender presensi beberapa bulan (terbaru dulu) dengan tombol ganti bulan. */
export function AttendanceCalendars({ calendars, today }: { calendars: Calendar[]; today: string }) {
  const [index, setIndex] = useState(0);
  const cal = calendars[index];
  if (!cal) return null;
  const { year, month, days } = cal;

  const lastDay = new Date(year, month, 0).getDate();
  const firstWeekday = jakartaWeekday(new Date(`${year}-${String(month).padStart(2, "0")}-01T12:00:00+07:00`));
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: lastDay }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const counts: Record<Tone, number> = { hadir: 0, terlambat: 0, izin: 0, alpha: 0 };
  for (const d of Object.values(days)) {
    const t = toneOf(d);
    if (t) counts[t] += 1;
  }
  const prefix = `${year}-${String(month).padStart(2, "0")}-`;

  const navBtn =
    "flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:hover:bg-transparent";

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          className={navBtn}
          onClick={() => setIndex((i) => i + 1)}
          disabled={index >= calendars.length - 1}
          aria-label="Bulan sebelumnya"
        >
          ‹
        </button>
        <h3 className="text-base font-bold text-slate-800">
          {MONTHS_ID[month - 1]} {year}
        </h3>
        <button
          type="button"
          className={navBtn}
          onClick={() => setIndex((i) => i - 1)}
          disabled={index === 0}
          aria-label="Bulan berikutnya"
        >
          ›
        </button>
      </div>

      <div className="mb-3 grid grid-cols-4 gap-2">
        {(Object.keys(TONES) as Tone[]).map((t) => (
          <div key={t} className="rounded-lg border border-slate-200 px-2 py-1.5 text-center">
            <p className="text-lg font-bold leading-tight text-slate-800">{counts[t]}</p>
            <p className="flex items-center justify-center gap-1 text-[11px] text-slate-500">
              <span className={`h-2 w-2 rounded-full ${TONES[t].dot}`} />
              {TONES[t].label}
            </p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((d, i) => (
          <div
            key={d}
            className={`py-1 text-[11px] font-semibold uppercase tracking-wide ${
              i === 0 || i === 6 ? "text-rose-400" : "text-slate-500"
            }`}
          >
            {d}
          </div>
        ))}
        {cells.map((day, idx) => {
          if (!day) return <div key={idx} />;
          const data = days[day];
          const tone = toneOf(data);
          const weekend = idx % 7 === 0 || idx % 7 === 6;
          const isToday = `${prefix}${String(day).padStart(2, "0")}` === today;
          return (
            <div
              key={idx}
              title={data?.leave ?? (tone ? TONES[tone].label : undefined)}
              className={`flex min-h-[56px] flex-col rounded-lg border p-1 text-left sm:min-h-[64px] sm:p-1.5 ${
                tone ? TONES[tone].cell : weekend ? "border-slate-100 bg-slate-50" : "border-slate-100 bg-white"
              } ${isToday ? "ring-2 ring-[#503200] ring-offset-1" : ""}`}
            >
              <span
                className={`text-xs font-semibold ${
                  isToday ? "text-[#503200]" : weekend && !tone ? "text-rose-400" : "text-slate-700"
                }`}
              >
                {day}
              </span>
              {data?.leave ? (
                <span className="mt-auto truncate text-[10px] font-medium text-sky-700">{data.leave}</span>
              ) : data?.clockIn ? (
                <span className="mt-auto font-mono text-[10px] leading-tight text-slate-600">
                  {data.clockIn}
                  {data.clockOut && <span className="hidden sm:inline">–{data.clockOut}</span>}
                  {data.clockOut && <span className="block sm:hidden">{data.clockOut}</span>}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

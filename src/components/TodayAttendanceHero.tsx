import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { resolvePresensiForUser } from "@/lib/resolve-presensi";
import { getJakartaTodayStart } from "@/lib/timezone";
import { LiveClock } from "@/components/LiveClock";

const dayLabel = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", weekday: "short", day: "numeric" });
const MODES = ["Masuk", "Pulang", "Selesai"] as const;
const ROW = "grid h-9 grid-cols-3 items-center border-b border-[#e6d9c2] px-4 text-sm tabular-nums";
const INK = "font-mono text-xs font-semibold uppercase tracking-wide text-[#3d2600] -rotate-1 translate-y-px whitespace-nowrap";

export async function TodayAttendanceHero({ nik }: { nik: string }) {
  const today = getJakartaTodayStart();
  const [record, user, history] = await Promise.all([
    prisma.attendance.findFirst({
      where: { userId: nik, date: today },
      select: {
        clockInTime: true,
        clockOutTime: true,
        status: true,
        jamKerja: { select: { shiftName: true, standardClockIn: true, standardClockOut: true } },
      },
    }),
    prisma.user.findUnique({
      where: { nik },
      select: { company: true, officeLocationId: true, workScheduleId: true, officeLocation: true, workSchedule: true, attendanceExempt: true },
    }),
    prisma.attendance.findMany({
      where: { userId: nik, date: { lt: today } },
      orderBy: { date: "desc" },
      take: 3,
      select: { id: true, date: true, clockInTime: true, clockOutTime: true, status: true },
    }),
  ]);

  const presensi = user ? await resolvePresensiForUser(user) : null;
  const schedule = record?.jamKerja ?? presensi?.schedule ?? null;

  const state = !record?.clockInTime ? "in" : !record.clockOutTime ? "out" : "done";

  // Bebas absen & belum clock in: tidak ada lampu menyala, clock in hanya opsional
  const exempt = Boolean(user?.attendanceExempt) && state === "in";
  const mode = exempt ? -1 : state === "in" ? 0 : state === "out" ? 1 : 2;

  // Gaya mesin absen: kartu absen terselip di slot, turun-naik sekali saat dibuka (lihat .punch-card di globals.css).
  return (
    <div className="punch-clock">
      <div className="punch-card relative mx-4 -mb-5 overflow-hidden rounded-t-xl pb-5 text-[#2d1f0a] shadow-xl sm:mx-auto sm:max-w-md">
        <div className="flex items-center justify-between px-4 py-2.5">
          <span className="text-sm font-semibold">Kartu Absen</span>
          <span className="text-xs font-medium text-[#8a7a66]">{schedule?.shiftName ?? "Hari ini"}</span>
        </div>
        <div className="grid h-7 grid-cols-3 items-center bg-[#f3e6cc] px-4 text-xs font-medium text-[#8a7a66]">
          <span>Hari</span>
          <span>Masuk</span>
          <span>Pulang</span>
        </div>
        {[...history].reverse().map((h) => (
          <div key={h.id} className={`${ROW} text-[#8a7a66]`}>
            <span>{dayLabel.format(h.date)}</span>
            {h.status === "IZIN" || h.status === "ALPHA" ? (
              <span className="col-span-2 text-xs font-medium">{h.status === "IZIN" ? "Izin / Cuti" : "Alpha"}</span>
            ) : (
              <>
                <span className={h.status === "TERLAMBAT" ? "text-[#c2410c]" : undefined}>{h.clockInTime ?? "–"}</span>
                <span>{h.clockOutTime ?? "–"}</span>
              </>
            )}
          </div>
        ))}
        <div className={`${ROW} font-medium`}>
          <span>{dayLabel.format(today)}</span>
          <span>
            {record?.clockInTime && (
              <span className={`${INK} inline-block ${record.status === "TERLAMBAT" ? "text-[#b91c1c]" : ""}`}>
                In {record.clockInTime}
              </span>
            )}
          </span>
          <span>{record?.clockOutTime && <span className={`${INK} inline-block`}>Out {record.clockOutTime}</span>}</span>
        </div>
      </div>

      <div className="punch-body relative overflow-hidden rounded-2xl bg-gradient-to-b from-[#503200] to-[#2d1f0a] text-white shadow-2xl ring-1 ring-white/10">
        <span aria-hidden className="mx-2.5 block h-2.5 rounded-b-md bg-[#0f0a04] sm:mx-auto sm:max-w-[29.5rem]" />
        <div className="grid gap-4 p-5 pt-4 sm:p-6 sm:pt-5 lg:grid-cols-2 lg:items-center">
          <div className="rounded-xl bg-[#1a1208] px-5 py-4 text-center shadow-[inset_0_2px_10px_rgb(0_0_0/0.8)]">
            <LiveClock className="block font-mono text-5xl font-bold tracking-tight text-[#f7c200] tabular-nums [text-shadow:0_0_18px_rgb(247_194_0/0.45)]" />
            <LiveClock dateOnly className="mt-1.5 block text-xs text-[#fdf6e8]/60" />
          </div>

          <div className="space-y-3">
            <ul aria-hidden className="grid grid-cols-3 gap-2 text-center text-xs font-semibold">
              {MODES.map((m, i) => (
                <li
                  key={m}
                  className={`rounded-md py-1.5 transition-colors ${i === mode ? "bg-[#f7c200] text-black shadow-[0_0_14px_rgb(247_194_0/0.45)]" : "bg-black/25 text-[#fdf6e8]/50"}`}
                >
                  {m}
                </li>
              ))}
            </ul>
            {schedule && (
              <p className="flex items-center justify-between text-xs text-[#fdf6e8]/70">
                <span className="font-semibold text-[#fdf6e8]">{schedule.shiftName}</span>
                <span className="font-mono">
                  {schedule.standardClockIn} – {schedule.standardClockOut}
                </span>
              </p>
            )}
            {exempt ? (
              <div className="space-y-2 text-center">
                <p className="rounded-xl bg-white/10 py-3.5 text-sm font-semibold text-[#fdf6e8] ring-1 ring-white/15">
                  Anda bebas absen — clock in tidak wajib
                </p>
                <Link
                  href="/dashboard/presensi/clock-in"
                  className="punch-btn inline-block text-xs font-semibold text-[#f7c200] hover:underline"
                >
                  Tetap clock in (opsional)
                </Link>
              </div>
            ) : state === "done" ? (
              <p className="rounded-xl bg-emerald-500/15 py-3.5 text-center text-sm font-semibold text-[#6ee7b7] ring-1 ring-emerald-400/30">
                Presensi hari ini lengkap ✓
              </p>
            ) : (
              <Link
                href="/dashboard/presensi/clock-in"
                className="punch-btn flex w-full items-center justify-center gap-2 rounded-2xl bg-[#f7c200] py-3.5 text-base font-bold text-black shadow-[0_6px_20px_-6px_rgb(247_194_0/0.6)] transition-all hover:bg-[#ffd23d] active:scale-[0.98]"
              >
                {state === "in" ? "Clock In Sekarang" : "Clock Out"}
                {state === "out" && schedule && (
                  <span className="text-sm font-medium text-black/60">· jadwal pulang {schedule.standardClockOut}</span>
                )}
              </Link>
            )}
          </div>
        </div>
        <div className="flex items-center justify-between px-5 pb-4 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#fdf6e8]/45 sm:px-6">
          Brown Cinnamon
          <span aria-hidden className="flex gap-1.5">
            <span className="size-1.5 rounded-full bg-[#f7c200]/40" />
            <span className="size-1.5 rounded-full bg-[#f7c200]/40" />
          </span>
        </div>
      </div>
    </div>
  );
}

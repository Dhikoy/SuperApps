import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { PageHeader, StatCard, Card } from "@/components/ui";
import { HR_MODULES } from "@/lib/hr-modules";
import { filterModulesForRole } from "@/lib/module-access";
import { hasAnyPermission, hasPermission, canManageHrSettings } from "@/lib/roles";
import { safePendingLeaveCount } from "@/lib/safe-db";
import { getJakartaTodayEnd, getJakartaTodayStart } from "@/lib/timezone";
import { buildDailyAttendanceReport } from "@/lib/daily-attendance-report";
import { toRecapDays } from "@/lib/attendance-recap";
import { KehadiranHariIni } from "./KehadiranHariIni";
import { RekapKehadiran } from "./RekapKehadiran";

export default async function HrDashboardPage() {
  const session = await getSession();
  if (!session) return null;

  const role = session.role;
  const canManageHr = hasPermission(role, "hr:manage");
  const canViewUsers = hasPermission(role, "users:view");
  const canViewAttendance = hasAnyPermission(role, ["attendance:view", "attendance:manage"]);
  // Daftar nama per status hanya untuk yang boleh melihat presensi semua karyawan (sama seperti Presensi Harian).
  const canSeeAllAttendance = hasPermission(role, "attendance:manage");
  const canApproveLeave = hasAnyPermission(role, ["leave:approve_atasan", "leave:approve_hrd"]);

  // Tanggal presensi disimpan per 00:00 WIB; jam server bisa UTC.
  const today = getJakartaTodayStart();

  const [userCount, openRecruitment, activeContracts, pendingExit, todayAttendance, pendingLeave, noPushUsers, todayReport, recapGroups] =
    await Promise.all([
      canViewUsers ? prisma.user.count({ where: { role: { not: "SUPER_ADMIN" } } }) : 0,
      canManageHr ? prisma.recruitment.count({ where: { status: { in: ["OPEN", "INTERVIEW", "OFFER"] } } }) : 0,
      canManageHr ? prisma.employmentContract.count({ where: { status: "ACTIVE" } }) : 0,
      canManageHr ? prisma.exitRequest.count({ where: { status: { in: ["PENDING", "APPROVED", "CLEARANCE"] } } }) : 0,
      canViewAttendance && !canSeeAllAttendance ? prisma.attendance.count({ where: { date: today } }) : 0,
      canApproveLeave ? safePendingLeaveCount() : Promise.resolve(0),
      canViewUsers
        ? prisma.user.findMany({
            where: { role: { not: "SUPER_ADMIN" }, pushSubscriptions: { none: {} } },
            select: { nik: true, name: true, company: true },
            orderBy: { name: "asc" },
          })
        : [],
      canSeeAllAttendance ? buildDailyAttendanceReport(today) : null,
      // Izin yang disetujui sudah punya baris di tanggal mendatang; rekap hanya sampai hari ini.
      // shortcut: seluruh riwayat dikirim sekali (±250 hari kerja/tahun), pindah ke API per tahun bila sudah >5 tahun.
      canSeeAllAttendance
        ? prisma.attendance.groupBy({
            by: ["date", "status"],
            where: { date: { lte: getJakartaTodayEnd() }, user: { attendanceExempt: false } },
            _count: { _all: true },
          })
        : null,
    ]);

  const canHrSettings = canManageHrSettings(role);

  const visibleModules = filterModulesForRole(role, HR_MODULES);

  const statCards = [
    canViewUsers && { title: "Total Karyawan", value: userCount, accent: "blue" as const, href: "/dashboard/karyawan" },
    canViewAttendance && !todayReport && { title: "Hadir Hari Ini", value: todayAttendance, accent: "green" as const, href: "/dashboard/presensi/harian" },
    canManageHr && { title: "Rekrutmen Aktif", value: openRecruitment, accent: "orange" as const, href: "/dashboard/hr/rekrutmen" },
    canManageHr && { title: "Exit Pending", value: pendingExit, accent: "red" as const, href: "/dashboard/hr/exit" },
  ].filter(Boolean) as { title: string; value: number; accent: "blue" | "green" | "orange" | "red"; href: string }[];

  return (
    <div className="space-y-6 p-8">
      <PageHeader
        title="Dashboard HR"
        subtitle="Pusat modul Human Resources BCI Group"
        badge={`${visibleModules.length} modul`}
      />

      {todayReport ? (
        <KehadiranHariIni
          dateLabel={today.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Jakarta" })}
          rows={todayReport.rows.map(({ nik, name, company, status, leaveType, clockInTime }) => ({
            nik,
            name,
            company,
            status,
            leaveType,
            clockInTime,
          }))}
        >
          {statCards.map((card) => (
            <Link
              key={card.title}
              href={card.href}
              className="rounded-2xl transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#503200]/40"
            >
              <StatCard title={card.title} value={card.value} accent={card.accent} />
            </Link>
          ))}
        </KehadiranHariIni>
      ) : (
        statCards.length > 0 && (
          <div className={`grid grid-cols-2 gap-4 ${statCards.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-2"}`}>
            {statCards.map((card) => (
            <Link
              key={card.title}
              href={card.href}
              className="rounded-2xl transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#503200]/40"
            >
              <StatCard title={card.title} value={card.value} accent={card.accent} />
            </Link>
          ))}
          </div>
        )
      )}

      {recapGroups && (
        <RekapKehadiran
          days={toRecapDays(recapGroups.map((g) => ({ date: g.date, status: g.status, count: g._count._all })))}
        />
      )}

      {canViewUsers && (
        <Card className="p-5 text-sm">
          <details>
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-800">🔔 Notifikasi clock in/out</span>
              {noPushUsers.length === 0 ? (
                <span className="text-emerald-700">Semua karyawan sudah mengaktifkan</span>
              ) : (
                <span className="text-amber-700">
                  <strong>{noPushUsers.length}</strong> dari {userCount} karyawan belum mengaktifkan · lihat daftar
                </span>
              )}
            </summary>
            {noPushUsers.length > 0 && (
              <div className="mt-3 space-y-2">
                <p className="text-xs text-slate-500">
                  Belum ada perangkat yang terdaftar. Minta karyawan membuka SuperApps lalu tekan <b>Aktifkan</b> pada
                  popup notifikasi.
                </p>
                <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
                  {noPushUsers.map((u) => (
                    <li key={u.nik} className="flex justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5">
                      <span className="truncate text-slate-800">{u.name}</span>
                      <span className="shrink-0 text-xs text-slate-500">{u.company ?? "-"}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </details>
        </Card>
      )}

      {canManageHr && (
        <Card className="p-5 text-sm text-slate-600">
          <p>
            Kontrak aktif: <strong className="text-slate-900">{activeContracts}</strong>
            {pendingLeave > 0 && (
              <>
                {" · "}
                Cuti menunggu approval: <strong className="text-amber-700">{pendingLeave}</strong>
              </>
            )}
          </p>
        </Card>
      )}

      {canApproveLeave && !canManageHr && pendingLeave > 0 && (
        <Card className="p-5 text-sm text-amber-700 bg-amber-50 border-amber-200">
          <p>
            <strong>{pendingLeave}</strong> pengajuan cuti menunggu persetujuan Anda
          </p>
        </Card>
      )}

      {canHrSettings && (
        <Link
          href="/dashboard/pengaturan"
          className="block rounded-xl border border-orange-200 bg-orange-50 px-5 py-4 hover:bg-orange-100/80 transition-colors"
        >
          <p className="font-semibold text-orange-900">⚙️ Pengaturan Presensi & Cuti</p>
          <p className="text-sm text-orange-800/80 mt-1">
            Kelola jenis cuti/izin dan lokasi kantor (geofence 100m)
          </p>
        </Link>
      )}

      <div>
        <h2 className="text-lg font-bold text-slate-900 mb-4">Modul HR</h2>
        {visibleModules.length === 0 ? (
          <p className="text-sm text-slate-500">Tidak ada modul HR yang tersedia untuk role Anda.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {visibleModules.map((mod) => (
              <Link
                key={mod.slug}
                href={mod.href}
                className="group flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 transition hover:border-[#503200]/25 hover:shadow-[0_6px_20px_-12px_rgba(80,50,0,0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#503200]/40"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900">
                    {mod.label}
                    {mod.status !== "active" && (
                      <span className="ml-2 align-middle text-xs font-medium text-slate-400">
                        {mod.status === "partial" ? "Beta" : "Segera"}
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-sm text-slate-500">{mod.description}</p>
                </div>
                <span
                  aria-hidden
                  className="shrink-0 text-lg text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-[#503200]"
                >
                  →
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

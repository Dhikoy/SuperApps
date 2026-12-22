import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { PageHeader, Card } from "@/components/ui";
import { ROLE_LABELS, hasPermission } from "@/lib/roles";
import { formatCalendarMonthLabel, getCalendarMonthForDate, getCalendarMonthRange } from "@/lib/period";
import { getJakartaTodayEnd } from "@/lib/timezone";
import { dedupeAttendanceRows } from "@/lib/attendance-dedupe";
import { MonthPicker } from "./MonthPicker";
import { ChangePasswordForm } from "./ChangePasswordForm";
import { ChangeUserIdForm } from "./ChangeUserIdForm";
import { PresensiTable } from "@/components/PresensiTable";
import { CorrectionRequest, VerificationNotes } from "@/components/AttendanceVerification";
import { canRequestCorrection } from "@/lib/attendance-verification";
import { withReviewerName } from "@/lib/attendance-correction";
import { SlipGajiProfil } from "@/components/SlipGajiProfil";
import { TelegramLinkCard } from "@/components/TelegramLinkCard";
import { PushNotificationCard } from "@/components/PushNotificationCard";
import { ProfileCard } from "@/components/ProfileCard";
import { buildStaffProfile } from "@/lib/staff-dashboard";
import { RECAP_STATUSES, type RecapCounts } from "@/lib/attendance-recap";
import { ProfilGaugeCard, ProfilStatTiles } from "./ProfilSummary";
import { SettingsTabs } from "./SettingsTabs";
import { AvatarForm } from "./AvatarForm";

type Props = {
  searchParams: Promise<{ year?: string; month?: string; changePassword?: string }>;
};

export default async function ProfilPage({ searchParams }: Props) {
  const session = await getSession();
  if (!session) return null;

  const params = await searchParams;
  const defaultPeriod = getCalendarMonthForDate();
  const thisMonth = getCalendarMonthRange(defaultPeriod.year, defaultPeriod.month);
  const [profile, lateThisMonth] = await Promise.all([
    buildStaffProfile(session.nik),
    prisma.attendance.count({
      where: { userId: session.id, status: "TERLAMBAT", date: { gte: thisMonth.start, lte: thisMonth.end } },
    }),
  ]);
  const year = parseInt(params.year ?? String(defaultPeriod.year), 10);
  const month = parseInt(params.month ?? String(defaultPeriod.month), 10);
  const { start, end: monthEnd } = getCalendarMonthRange(year, month);
  const todayEnd = getJakartaTodayEnd();
  const end = monthEnd.getTime() > todayEnd.getTime() ? todayEnd : monthEnd;
  const periodLabel = formatCalendarMonthLabel(year, month);

  const attendances = dedupeAttendanceRows(
    await prisma.attendance.findMany({
      where: {
        userId: session.id,
        date: { gte: start, lte: end },
      },
      include: {
        jamKerja: { select: { shiftName: true, standardClockIn: true } },
        corrections: { orderBy: { createdAt: "desc" } },
      },
      orderBy: { date: "desc" },
    })
  );

  const corrections = await withReviewerName(attendances.flatMap((att) => att.corrections));

  const totalMasuk = attendances.filter((a) => a.clockInTime != null).length;
  const counts = Object.fromEntries(
    RECAP_STATUSES.map(({ key }) => [key, attendances.filter((a) => a.status === key).length])
  ) as RecapCounts;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profil Saya"
        subtitle="Informasi akun dan rekap presensi per bulan kalender"
      />

      {params.changePassword === "required" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Anda harus mengganti password default sebelum melanjutkan. Isi form di bawah lalu simpan.
        </div>
      )}

      <div className="grid gap-4 sm:gap-6 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-7">
          <ProfileCard
            variant="page"
            canClock={hasPermission(session.role, "attendance:clock")}
            lateThisMonth={lateThisMonth}
            profile={{
              ...profile,
              details: [
                { label: "User ID", value: `@${session.userId}` },
                { label: "Role", value: ROLE_LABELS[session.role] },
                ...profile.details,
              ],
            }}
          />
        </div>
        <ProfilGaugeCard
          className="xl:col-span-5"
          counts={counts}
          periodLabel={periodLabel}
          picker={<MonthPicker year={year} month={month} />}
        />
        <div className="xl:col-span-12">
          <ProfilStatTiles counts={counts} totalMasuk={totalMasuk} periodLabel={periodLabel} />
        </div>
      </div>

      <div className="grid items-start gap-4 sm:gap-6 xl:grid-cols-12">
        <section
          aria-labelledby="pengaturan-h"
          style={{ animationDelay: "420ms" }}
          className="animate-rise min-w-0 xl:col-span-5"
        >
          <h2 id="pengaturan-h" className="text-lg font-semibold tracking-tight text-slate-900">
            Pengaturan akun
          </h2>
          <p className="mb-4 text-sm text-slate-500">User ID, password, dan notifikasi</p>
          <SettingsTabs
            initial={params.changePassword === "required" ? "keamanan" : "akun"}
            tabs={[
              {
                id: "akun",
                label: "Akun",
                content: (
                  <div className="space-y-4">
                  <Card className="p-5 sm:p-6">
                    <h3 className="font-semibold text-slate-900 mb-1">Foto Profil</h3>
                    <p className="text-sm text-slate-500 mb-5">Supaya rekan kerja mudah mengenali Anda</p>
                    <AvatarForm name={session.name} avatarUrl={profile.avatarUrl} />
                  </Card>
                  <Card className="p-5 sm:p-6">
                    <h3 className="font-semibold text-slate-900 mb-1">Ganti User ID</h3>
                    <p className="text-sm text-slate-500 mb-5">
                      Username untuk login — bisa disesuaikan jika nama depan sama (mis. banyak Muhammad)
                    </p>
                    <ChangeUserIdForm currentUserId={session.userId} />
                  </Card>
                  </div>
                ),
              },
              {
                id: "keamanan",
                label: "Keamanan",
                content: (
                  <Card className="p-5 sm:p-6">
                    <h3 className="font-semibold text-slate-900 mb-1">Ganti Password</h3>
                    <p className="text-sm text-slate-500 mb-5">Perbarui password akun Anda</p>
                    <ChangePasswordForm />
                  </Card>
                ),
              },
              {
                id: "notifikasi",
                label: "Notifikasi",
                content: (
                  <div className="space-y-4">
                    <PushNotificationCard />
                    <TelegramLinkCard />
                  </div>
                ),
              },
            ]}
          />
        </section>

        <Card id="slip-gaji" className="animate-rise min-w-0 p-5 sm:p-6 scroll-mt-20 xl:col-span-7">
          <h2 className="font-semibold text-slate-900 mb-1">Slip Gaji Saya</h2>
          <p className="text-sm text-slate-500 mb-5">Lihat dan cetak slip gaji per periode cut-off (26—25)</p>
          <SlipGajiProfil />
        </Card>
      </div>

      <div id="presensi" className="scroll-mt-20">
        <h2 className="font-semibold text-slate-900">Presensi {periodLabel}</h2>
        <p className="text-sm text-slate-500">Ganti bulan lewat pilihan di kartu Ringkasan presensi</p>
      </div>

      <PresensiTable
        rows={attendances.map((att) => ({
          id: att.id,
          date: att.date.toISOString(),
          clockInTime: att.clockInTime,
          clockOutTime: att.clockOutTime,
          status: att.status,
          selfieImage: att.selfieImage,
          clockOutSelfieImage: att.clockOutSelfieImage,
          latitude: att.latitude,
          longitude: att.longitude,
          user: { name: session.name },
          jamKerja: att.jamKerja,
          action: att.corrections.some((c) => c.approvalStatus === "PENDING") ? (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
              Pending
            </span>
          ) : (
            canRequestCorrection(att.status) && (
              <CorrectionRequest
                attendanceId={att.id}
                date={att.date.toISOString()}
                clockInTime={att.clockInTime}
              />
            )
          ),
          below: att.corrections.length > 0 && (
            <VerificationNotes
              corrections={corrections.filter((c) => c.attendanceId === att.id)}
              attendance={{
                clockInTime: att.clockInTime,
                clockOutTime: att.clockOutTime,
                status: att.status,
              }}
            />
          ),
        }))}
        showEmployee={false}
        showLocation={false}
      />
    </div>
  );
}

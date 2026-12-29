import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { requirePermission, PageHeader, AlertBanner } from "@/components/ui";
import { KaryawanManager } from "@/components/KaryawanManager";
import { getAssignableRoles, hasAnyPermission, hasPermission, canEditEmployeeProfile, canManageUser, canSetAttendanceExempt, type Role } from "@/lib/roles";
import { isResetRequestActive } from "@/lib/password-reset";
import { serializeUserProfile, USER_PROFILE_SELECT } from "@/lib/user-profile";
import { avatarUrl } from "@/lib/avatar";
import { toDateKey } from "@/lib/holidays";
import { getJakartaTodayStart } from "@/lib/timezone";

export default async function KaryawanPage() {
  const session = await getSession();
  if (!session) return null;
  requirePermission(session.role, "users:view");

  const canManage = hasPermission(session.role, "users:manage");
  const canEditProfile = canEditEmployeeProfile(session.role);
  const canViewProfile = hasAnyPermission(session.role, ["hr:view", "hr:manage", "payroll:view", "finance:view"]);
  const assignableRoles = getAssignableRoles(session.role);

  type KaryawanRow = {
    nik: string;
    userId: string;
    name: string;
    role: string;
    company: string | null;
    jobTitle: string | null;
    createdAt: Date;
    birthDate: Date | null;
    joinDate: Date | null;
    bankAccount: string | null;
    homeAddress: string | null;
    phone: string | null;
    flexibleAttendance: boolean;
    attendanceExempt: boolean;
    bmcgMeal: boolean;
    annualLeaveQuota: number;
    crossOfficeDays: { date: Date }[];
    avatarPath: string | null;
    passwordResetRequestedAt: Date | null;
  };
  let users: KaryawanRow[] = [];
  let dbError = false;

  try {
    users = await prisma.user.findMany({
      orderBy: { name: "asc" },
      select: {
        nik: true,
        userId: true,
        name: true,
        role: true,
        company: true,
        jobTitle: true,
        flexibleAttendance: true,
        attendanceExempt: true,
        bmcgMeal: true,
        annualLeaveQuota: true,
        crossOfficeDays: {
          where: { date: { gte: getJakartaTodayStart() } },
          select: { date: true },
          orderBy: { date: "asc" },
        },
        avatarPath: true,
        createdAt: true,
        passwordResetRequestedAt: true,
        ...USER_PROFILE_SELECT,
      },
    });
  } catch {
    dbError = true;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Karyawan"
        subtitle={
          canEditProfile
            ? "Kelola profil karyawan (nama, tgl lahir, rekening, alamat) dan role"
            : canManage
              ? "Kelola karyawan dan role"
              : canViewProfile
                ? "Data karyawan termasuk profil untuk keperluan HR & keuangan"
                : "Daftar seluruh karyawan perusahaan"
        }
        badge={dbError ? undefined : `${users.length} karyawan`}
      />

      {dbError && (
        <AlertBanner variant="warning">
          Database belum sinkron dengan schema NIK. Jalankan:{" "}
          <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs">npx prisma db push</code> lalu{" "}
          <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs">npm run db:seed</code>
        </AlertBanner>
      )}

      {!dbError && (
        <KaryawanManager
          users={users
            .map(({ passwordResetRequestedAt, avatarPath, crossOfficeDays, ...u }) => ({
              ...u,
              crossOfficeDates: crossOfficeDays.map((d) => toDateKey(d.date)),
              avatarUrl: avatarUrl(avatarPath),
              role: u.role as Role,
              createdAt: u.createdAt.toISOString(),
              ...serializeUserProfile(u),
              resetRequested:
                canEditProfile &&
                canManageUser(session.role, u.role as Role) &&
                isResetRequestActive(passwordResetRequestedAt),
            }))
            // Yang meminta reset password di atas, sisanya tetap urut nama
            .sort((a, b) => Number(b.resetRequested) - Number(a.resetRequested))}
          assignableRoles={assignableRoles}
          canManage={canManage}
          canEditProfile={canEditProfile}
          canSetExempt={canSetAttendanceExempt(session.role)}
          canViewProfile={canViewProfile}
          actorRole={session.role}
          actorNik={session.nik}
          actorUserId={session.userId}
        />
      )}
    </div>
  );
}

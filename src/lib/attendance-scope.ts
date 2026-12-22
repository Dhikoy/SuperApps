import type { Prisma } from "@/generated/prisma/client";

/** Semua akun termasuk Super Admin — ikut laporan & sync presensi */
export function attendanceScopeUserWhere(): Prisma.UserWhereInput {
  return {};
}

/** Karyawan yang wajib absen: yang ditandai HR "bebas absen" tidak di-alpha-kan, tidak diingatkan, tidak dianalisis */
export function attendanceRequiredUserWhere(): Prisma.UserWhereInput {
  return { attendanceExempt: false };
}

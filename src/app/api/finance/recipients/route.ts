import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canEditEmployeeProfile, hasPermission } from "@/lib/roles";

/** Daftar penerima (karyawan SuperApps) + no. rekening dari profil, untuk isian "Tujuan" dokumen keuangan. */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.role, "finance:submit")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const users = await prisma.user.findMany({
    select: { nik: true, name: true, company: true, jobTitle: true, bankAccount: true },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({
    recipients: users,
    // HRD / Super Admin boleh langsung menyimpan no. rekening yang diisi manual ke profil penerima
    canSaveBankAccount: canEditEmployeeProfile(session.role) && hasPermission(session.role, "users:manage"),
  });
}

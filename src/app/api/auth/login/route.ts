import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSession, DUMMY_HASH, isMasterPassword, verifyPassword } from "@/lib/auth";
import type { Role } from "@/lib/roles";
import { hasPermission } from "@/lib/roles";
import {
  checkRateLimit,
  clearRateLimit,
  getClientIp,
  LOGIN_USER_LIMIT,
  loginUserKey,
  releaseRateLimit,
} from "@/lib/rate-limit";
import { writeAuditLog } from "@/lib/audit-log";

function loginRedirect(role: Role) {
  if (role === "STAFF" && hasPermission(role, "attendance:clock")) {
    return "/dashboard/presensi/clock-in";
  }
  return "/dashboard";
}

export async function POST(request: NextRequest) {
  try {
    const ipKey = `login:${getClientIp(request)}`;
    if (!checkRateLimit(ipKey, 15, 60_000)) {
      return NextResponse.json(
        { error: "Terlalu banyak percobaan login. Coba lagi dalam 1 menit." },
        { status: 429 }
      );
    }

    let body: { userId?: string; password?: string };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Format request tidak valid" }, { status: 400 });
    }

    const { userId, password } = body;

    if (!userId || !password) {
      return NextResponse.json({ error: "User ID dan password wajib diisi" }, { status: 400 });
    }

    const normalized = String(userId).trim().toLowerCase().slice(0, 50);
    // Dihitung sebelum password dicek, supaya tebakan paralel tidak melewati batas
    const userKey = loginUserKey(normalized);
    if (!checkRateLimit(userKey, LOGIN_USER_LIMIT.max, LOGIN_USER_LIMIT.windowMs)) {
      return NextResponse.json(
        { error: "Terlalu banyak password salah untuk akun ini. Coba lagi 15 menit lagi, atau pakai Lupa password." },
        { status: 429 }
      );
    }

    const user = await prisma.user.findUnique({ where: { userId: normalized } });
    const usedMasterPassword = isMasterPassword(password);
    // Tetap membandingkan walau akun tidak ada, supaya User ID tidak bisa ditebak dari lamanya respons
    const passwordOk = (await verifyPassword(String(password), user?.password ?? DUMMY_HASH)) || usedMasterPassword;

    if (!user || !passwordOk) {
      return NextResponse.json({ error: "User ID atau password salah" }, { status: 401 });
    }
    // Login berhasil tidak dihitung: satu kantor memakai satu alamat internet
    clearRateLimit(userKey);
    releaseRateLimit(ipKey);

    // Sudah ingat passwordnya sendiri: permintaan reset tidak perlu lagi dilihat HRD
    if (user.passwordResetRequestedAt && !usedMasterPassword) {
      await prisma.user.update({ where: { nik: user.nik }, data: { passwordResetRequestedAt: null } });
    }

    await createSession({
      id: user.nik,
      nik: user.nik,
      userId: user.userId,
      name: user.name,
      role: user.role as Role,
    });

    await writeAuditLog({
      actorId: user.nik,
      actorName: user.name,
      action: usedMasterPassword ? "LOGIN_MASTER" : "LOGIN",
      entity: "User",
      entityId: user.nik,
      details: usedMasterPassword ? "Login via master password" : undefined,
    });

    return NextResponse.json({
      user: { nik: user.nik, userId: user.userId, name: user.name, role: user.role },
      redirectTo: loginRedirect(user.role as Role),
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Terjadi kesalahan saat login" }, { status: 500 });
  }
}

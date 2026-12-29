import { randomInt } from "crypto";
import { DUMMY_HASH, hashPassword, verifyPassword } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit-log";
import { prisma } from "@/lib/prisma";
import { clearRateLimit, loginUserKey } from "@/lib/rate-limit";
import { canEditEmployeeProfile, canManageUser, type Role } from "@/lib/roles";
import { isTelegramConfigured, sendTelegramMessage } from "@/lib/telegram/client";

const TTL_MINUTES = 5;
const MAX_ATTEMPTS = 5;
const REQUEST_DAYS = 7;

/** Permintaan yang lebih lama dari ini tidak lagi ditampilkan ke HRD. */
export function resetRequestsSince() {
  return new Date(Date.now() - REQUEST_DAYS * 24 * 60 * 60_000);
}

export function isResetRequestActive(requestedAt: Date | null) {
  return requestedAt !== null && requestedAt > resetRequestsSince();
}

/** Tandai untuk HRD, lalu kirim OTP bila Telegram terhubung. Diam saja bila akun tidak ada, agar User ID tidak bisa ditebak. */
export async function requestPasswordReset(userId: string) {
  const user = await prisma.user.findUnique({
    where: { userId },
    select: { nik: true, telegramChatId: true },
  });
  if (!user) return;
  await prisma.user.update({ where: { nik: user.nik }, data: { passwordResetRequestedAt: new Date() } });
  // Id negatif = grup: kode tidak boleh terbaca anggota lain
  if (!user.telegramChatId || user.telegramChatId.startsWith("-")) return;

  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const data = {
    codeHash: await hashPassword(code),
    attempts: 0,
    expiresAt: new Date(Date.now() + TTL_MINUTES * 60_000),
  };
  await prisma.passwordResetCode.upsert({
    where: { userId: user.nik },
    create: { userId: user.nik, ...data },
    update: data,
  });

  if (process.env.NODE_ENV === "development" && !isTelegramConfigured()) {
    console.info(`[otp:dev] ${userId}: ${code}`);
  }
  await sendTelegramMessage(
    user.telegramChatId,
    `🔐 Kode reset password SuperApps: ${code}\n` +
      `Berlaku ${TTL_MINUTES} menit. Jangan berikan kode ini kepada siapa pun, termasuk HRD atau IT.\n` +
      `Bukan Anda yang meminta? Abaikan pesan ini.`
  );
}

export async function resetPassword(userId: string, code: string, newPassword: string) {
  const user = await prisma.user.findUnique({
    where: { userId },
    select: { nik: true, name: true, telegramChatId: true, resetCode: true },
  });

  // Hitung percobaan sebelum membandingkan, supaya tebakan paralel tidak melewati batas
  const counted = user
    ? await prisma.passwordResetCode.updateMany({
        where: { userId: user.nik, attempts: { lt: MAX_ATTEMPTS }, expiresAt: { gt: new Date() } },
        data: { attempts: { increment: 1 } },
      })
    : { count: 0 };
  const matches = await verifyPassword(code, user?.resetCode?.codeHash ?? DUMMY_HASH);
  if (!user?.resetCode || counted.count === 0 || !matches) return false;

  const { resetCode } = user;
  const password = await hashPassword(newPassword);
  const used = await prisma.$transaction(async (tx) => {
    const claimed = await tx.passwordResetCode.deleteMany({
      where: { id: resetCode.id, codeHash: resetCode.codeHash },
    });
    if (claimed.count === 0) return false;
    await tx.user.update({
      where: { nik: user.nik },
      data: {
        password,
        mustChangePassword: false,
        passwordResetRequestedAt: null,
        sessionVersion: { increment: 1 },
      },
    });
    return true;
  });
  if (!used) return false;
  clearRateLimit(loginUserKey(userId));

  await writeAuditLog({
    actorId: user.nik,
    actorName: user.name,
    action: "PASSWORD_RESET",
    entity: "User",
    entityId: user.nik,
    details: "OTP Telegram",
  });
  if (user.telegramChatId) {
    await sendTelegramMessage(
      user.telegramChatId,
      "✅ Password SuperApps Anda berhasil diubah. Bukan Anda? Segera hubungi HRD atau IT."
    );
  }
  return true;
}

type Actor = { nik: string; name: string; role: Role };
type AdminError = { error: string; status: 400 | 403 | 404 };

/** Akun dengan akses setingkat ini hanya boleh direset / dikeluarkan oleh Super Admin. */
const SUPER_ADMIN_ONLY_TARGETS: Role[] = ["SUPER_ADMIN", "ADMIN", "DIREKSI", "KEUANGAN"];

async function findManagedTarget(actor: Actor, nik: string, selfMessage: string) {
  if (!canEditEmployeeProfile(actor.role)) return { error: "Hanya HRD / Super Admin", status: 403 } as AdminError;
  if (actor.nik === nik) return { error: selfMessage, status: 400 } as AdminError;

  const target = await prisma.user.findUnique({
    where: { nik },
    select: { role: true, userId: true, name: true, telegramChatId: true },
  });
  if (!target) return { error: "Karyawan tidak ditemukan", status: 404 } as AdminError;
  if (!canManageUser(actor.role, target.role)) {
    return { error: "Tidak bisa mengubah karyawan ini", status: 403 } as AdminError;
  }
  if (actor.role !== "SUPER_ADMIN" && SUPER_ADMIN_ONLY_TARGETS.includes(target.role)) {
    return { error: "Akun Admin, Direksi dan Keuangan hanya bisa diurus Super Admin", status: 403 } as AdminError;
  }
  return target;
}

/** HRD / Super Admin mengeluarkan akun dari semua perangkat (HP hilang, karyawan keluar, dsb). */
export async function revokeSessionsByAdmin(actor: Actor, nik: string): Promise<{ ok: true } | AdminError> {
  const target = await findManagedTarget(actor, nik, "Untuk akun sendiri, ganti password lewat Profil");
  if ("error" in target) return target;

  await prisma.user.update({ where: { nik }, data: { sessionVersion: { increment: 1 } } });
  await writeAuditLog({
    actorId: actor.nik,
    actorName: actor.name,
    action: "SESSIONS_REVOKED",
    entity: "User",
    entityId: nik,
    details: `@${target.userId} dikeluarkan dari semua perangkat oleh ${actor.role}`,
  });
  return { ok: true };
}

/** Reset oleh HRD / Super Admin — password yang mereka tentukan wajib diganti saat login. */
export async function resetPasswordByAdmin(
  actor: Actor,
  nik: string,
  newPassword: unknown
): Promise<{ ok: true } | AdminError> {
  const target = await findManagedTarget(actor, nik, "Ganti password sendiri lewat Profil");
  if ("error" in target) return target;

  const password = typeof newPassword === "string" ? newPassword.trim() : "";
  if (password.length < 6) return { error: "Password baru minimal 6 karakter", status: 400 };

  await prisma.$transaction([
    prisma.user.update({
      where: { nik },
      data: {
        password: await hashPassword(password),
        mustChangePassword: true,
        passwordResetRequestedAt: null,
        sessionVersion: { increment: 1 },
      },
    }),
    prisma.passwordResetCode.deleteMany({ where: { userId: nik } }),
  ]);
  clearRateLimit(loginUserKey(target.userId));

  await writeAuditLog({
    actorId: actor.nik,
    actorName: actor.name,
    action: "PASSWORD_RESET",
    entity: "User",
    entityId: nik,
    details: `@${target.userId} oleh ${actor.role}`,
  });
  if (target.telegramChatId) {
    await sendTelegramMessage(
      target.telegramChatId,
      `🔐 Password SuperApps Anda direset oleh ${actor.name}. Bukan atas permintaan Anda? Segera hubungi HRD atau IT.`
    );
  }
  return { ok: true };
}

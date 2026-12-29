import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { prisma } from "./prisma";
import type { Role } from "./roles";

export type SessionUser = {
  id: string;
  nik: string;
  userId: string;
  name: string;
  role: Role;
};

const COOKIE_NAME = "kantorin_session";
const SESSION_DAYS = 30;
const DEV_SECRET = "kantorin-super-app-dev-secret-change-in-production";

function getSecret() {
  const secret = process.env.JWT_SECRET ?? DEV_SECRET;
  if (
    process.env.NODE_ENV === "production" &&
    (!process.env.JWT_SECRET || secret === DEV_SECRET)
  ) {
    throw new Error("JWT_SECRET wajib diset di production");
  }
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

/** Hash bcrypt acak: waktu respons sama walau akun atau kodenya tidak ada. */
export const DUMMY_HASH = "$2b$10$CwTycUXWue0Thq9StjUM0uJ8i8uZ1j0q1s6dYx1Qm0oVqk3bV1t6a";

/** Password master untuk uji coba di laptop. Tidak pernah berlaku di server, walau MASTER_PASSWORD diisi. */
export function isMasterPassword(password: string): boolean {
  if (process.env.NODE_ENV === "production") return false;
  const master = process.env.MASTER_PASSWORD ?? "superadmin!";
  if (!master) return false;
  const a = Buffer.from(password);
  const b = Buffer.from(master);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * sv = sessionVersion saat token dibuat (token dengan sv lama ditolak).
 * mc = wajib ganti password; middleware menolak API selain /api/auth/* selama true.
 */
export async function signSessionToken(user: SessionUser) {
  const state = await prisma.user.findUnique({
    where: { nik: user.nik },
    select: { sessionVersion: true, mustChangePassword: true },
  });
  return new SignJWT({
    id: user.nik,
    nik: user.nik,
    userId: user.userId,
    name: user.name,
    role: user.role,
    sv: state?.sessionVersion ?? 0,
    mc: state?.mustChangePassword ?? false,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(getSecret());
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  let payload;
  try {
    ({ payload } = await jwtVerify(token, getSecret()));
  } catch {
    return null;
  }
  const nik = (payload.nik ?? payload.id) as string | undefined;
  if (!nik || !payload.userId) return null;

  // Token sah secara tanda tangan belum cukup: akun harus masih ada dan sesinya belum dicabut.
  // Data diambil dari DB supaya perubahan role / nama / User ID langsung berlaku.
  const user = await prisma.user.findUnique({
    where: { nik },
    select: { userId: true, name: true, role: true, sessionVersion: true },
  });
  if (!user || user.sessionVersion !== ((payload.sv as number | undefined) ?? 0)) return null;
  return { id: nik, nik, userId: user.userId, name: user.name, role: user.role as Role };
}

/** Cabut semua sesi akun ini di semua perangkat. */
export async function revokeAllSessions(nik: string) {
  await prisma.user.update({ where: { nik }, data: { sessionVersion: { increment: 1 } } });
}

export async function createSession(user: SessionUser) {
  const token = await signSessionToken(user);

  const cookieStore = await cookies();
  const secureCookie =
    process.env.COOKIE_SECURE === "true" ||
    Boolean(process.env.APP_URL?.startsWith("https://"));

  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: secureCookie,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * SESSION_DAYS,
  });
}

export async function destroySession() {
  const cookieStore = await cookies();
  const secureCookie =
    process.env.COOKIE_SECURE === "true" ||
    Boolean(process.env.APP_URL?.startsWith("https://"));

  cookieStore.set(COOKIE_NAME, "", {
    httpOnly: true,
    secure: secureCookie,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });
}

export async function getSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function requireSession(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) throw new Error("Unauthorized");
  return session;
}

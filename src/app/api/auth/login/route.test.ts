import fs from "fs";
import os from "os";
import path from "path";
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {} }) }));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "login-"));
const file = path.join(dir, "test.db");
let db: Database.Database;
let POST: typeof import("./route").POST;
let prisma: typeof import("@/lib/prisma").prisma;
let ip = 0;

/** Tiap percobaan dari jaringan berbeda, kecuali alamatnya ditentukan. */
const login = async (userId: string, password: string, from = `10.0.0.${++ip}`) =>
  (
    await POST(
      new NextRequest("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "x-forwarded-for": from },
        body: JSON.stringify({ userId, password }),
      })
    )
  ).status;
const times = <T>(n: number, run: () => Promise<T>) => Promise.all(Array.from({ length: n }, run));

beforeAll(async () => {
  db = new Database(file);
  const migrations = path.join(process.cwd(), "prisma", "migrations");
  for (const name of fs.readdirSync(migrations).sort()) {
    const sql = path.join(migrations, name, "migration.sql");
    if (fs.existsSync(sql)) db.exec(fs.readFileSync(sql, "utf8"));
  }
  process.env.DATABASE_URL = `file:${file}`;
  ({ POST } = await import("./route"));
  ({ prisma } = await import("@/lib/prisma"));
  const add = db.prepare("insert into User(nik,userId,name,password,role,updatedAt) values(?,?,?,?,'STAFF',?)");
  for (const [nik, userId] of [["1", "ani"], ["2", "budi"]]) {
    add.run(nik, userId, userId, bcrypt.hashSync("benar", 4), new Date().toISOString());
  }
});

beforeEach(() => (globalThis as unknown as { __rateBuckets: Map<string, unknown> }).__rateBuckets.clear());
afterEach(() => vi.unstubAllEnvs());
afterAll(async () => {
  await prisma.$disconnect();
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("batas login", () => {
  it("akun dikunci setelah 10 password salah, walau dicoba bersamaan dari jaringan berbeda", async () => {
    const statuses = await times(20, () => login("ani", "salah"));
    expect(statuses.filter((s) => s === 401)).toHaveLength(10);
    expect(statuses.filter((s) => s === 429)).toHaveLength(10);
    expect(await login("ANI", "benar")).toBe(429);
    expect(await login("budi", "benar")).toBe(200);
  });

  it("akun yang tidak ada diperlakukan sama", async () => {
    const statuses = await times(11, () => login("tidak-ada", "salah"));
    expect([statuses.filter((s) => s === 401).length, statuses.filter((s) => s === 429).length]).toEqual([10, 1]);
  });

  it("login berhasil tidak dihitung, supaya satu kantor bisa masuk bersamaan", async () => {
    for (let i = 0; i < 20; i++) expect(await login("ani", "benar", "10.9.9.9")).toBe(200);
  });

  it("reset password oleh HRD membuka kunci", async () => {
    await times(10, () => login("ani", "salah"));
    const { resetPasswordByAdmin } = await import("@/lib/password-reset");
    expect(await resetPasswordByAdmin({ nik: "9", name: "HR", role: "SUPER_ADMIN" }, "1", "benar2")).toEqual({ ok: true });
    expect(await login("ani", "benar2")).toBe(200);
  });

  it("password master ditolak di production walau diisi di server", async () => {
    vi.stubEnv("MASTER_PASSWORD", "master-rahasia");
    vi.stubEnv("NODE_ENV", "production");
    expect(await login("budi", "master-rahasia")).toBe(401);
  });
});

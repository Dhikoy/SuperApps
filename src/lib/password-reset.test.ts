import fs from "fs";
import os from "os";
import path from "path";
import Database from "better-sqlite3";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const sent: { chatId: string; text: string }[] = [];
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {} }) }));
vi.mock("@/lib/telegram/client", () => ({
  isTelegramConfigured: () => true,
  sendTelegramMessage: async (chatId: string, text: string) => {
    sent.push({ chatId, text });
  },
}));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "reset-"));
const file = path.join(dir, "test.db");
let db: Database.Database;
let lib: typeof import("@/lib/password-reset");
let prisma: typeof import("@/lib/prisma").prisma;

const lastCode = () => sent.at(-1)!.text.match(/\b\d{6}\b/)![0];
const wrong = () => String((Number(lastCode()) + 1) % 1_000_000).padStart(6, "0");
const passwordOf = (userId: string) =>
  (db.prepare("select password from User where userId=?").get(userId) as { password: string }).password;

beforeAll(async () => {
  db = new Database(file);
  const migrations = path.join(process.cwd(), "prisma", "migrations");
  for (const name of fs.readdirSync(migrations).sort()) {
    const sql = path.join(migrations, name, "migration.sql");
    if (fs.existsSync(sql)) db.exec(fs.readFileSync(sql, "utf8"));
  }
  process.env.DATABASE_URL = `file:${file}`;
  lib = await import("@/lib/password-reset");
  prisma = (await import("@/lib/prisma")).prisma;
});

afterAll(async () => {
  await prisma.$disconnect();
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

beforeEach(() => {
  sent.length = 0;
  db.exec('delete from "PasswordResetCode"; delete from "AuditLog"; delete from "User"');
  const add = db.prepare(
    "insert into User(nik,userId,name,password,role,mustChangePassword,telegramChatId,updatedAt) values(?,?,?,'lama','STAFF',1,?,?)"
  );
  add.run("1", "linked", "Linked", "chat-1", new Date().toISOString());
  add.run("2", "unlinked", "Unlinked", null, new Date().toISOString());
});

describe("password reset via Telegram", () => {
  it("sends a code only to linked users and never stores it in plain text", async () => {
    await lib.requestPasswordReset("unlinked");
    await lib.requestPasswordReset("tidak-ada");
    expect(sent).toHaveLength(0);
    await lib.requestPasswordReset("linked");
    expect(sent[0].chatId).toBe("chat-1");
    const row = db.prepare('select codeHash from "PasswordResetCode"').get() as { codeHash: string };
    expect(row.codeHash).not.toContain(lastCode());
  });

  it("never sends a code to a group chat", async () => {
    db.prepare("update User set telegramChatId='-100200' where userId='linked'").run();
    await lib.requestPasswordReset("linked");
    expect(sent).toHaveLength(0);
  });

  it("changes the password once, then the code is dead", async () => {
    await lib.requestPasswordReset("linked");
    const code = lastCode();
    expect(await lib.resetPassword("linked", code, "BaruSekali1")).toBe(true);
    expect(passwordOf("linked")).not.toBe("lama");
    expect(sent.at(-1)!.text).toMatch(/password .*diubah/i);
    expect(db.prepare("select mustChangePassword m from User where nik='1'").get()).toEqual({ m: 0 });
    expect(await lib.resetPassword("linked", code, "LainLagi1")).toBe(false);
  });

  it("locks after five wrong tries, even for the right code", async () => {
    await lib.requestPasswordReset("linked");
    const code = lastCode();
    for (let i = 0; i < 5; i++) expect(await lib.resetPassword("linked", wrong(), "x")).toBe(false);
    expect(await lib.resetPassword("linked", code, "BaruSekali1")).toBe(false);
    expect(passwordOf("linked")).toBe("lama");
  });

  it("holds the five-try limit under parallel guesses", async () => {
    await lib.requestPasswordReset("linked");
    const bad = wrong();
    await Promise.all(Array.from({ length: 8 }, () => lib.resetPassword("linked", bad, "x")));
    expect(db.prepare('select attempts a from "PasswordResetCode"').get()).toEqual({ a: 5 });
  });

  it("lets only one of two parallel uses of the same code win", async () => {
    await lib.requestPasswordReset("linked");
    const code = lastCode();
    const results = await Promise.all([
      lib.resetPassword("linked", code, "Pertama1"),
      lib.resetPassword("linked", code, "Kedua123"),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("rejects expired codes, replaced codes and another user's code", async () => {
    await lib.requestPasswordReset("linked");
    const first = lastCode();
    await lib.requestPasswordReset("linked");
    if (first !== lastCode()) expect(await lib.resetPassword("linked", first, "x")).toBe(false);
    expect(await lib.resetPassword("unlinked", lastCode(), "x")).toBe(false);
    await prisma.passwordResetCode.updateMany({ data: { expiresAt: new Date(Date.now() - 1) } });
    expect(await lib.resetPassword("linked", lastCode(), "x")).toBe(false);
    expect(passwordOf("linked")).toBe("lama");
  });
});

describe("reset by HRD or Super Admin", () => {
  const hrd = { nik: "9", name: "HRD", role: "HRD" as const };

  it("sets a temporary password that must be changed and kills any pending code", async () => {
    await lib.requestPasswordReset("linked");
    const code = lastCode();
    expect(await lib.resetPasswordByAdmin(hrd, "1", "bci2026yogi")).toEqual({ ok: true });
    expect(await (await import("@/lib/auth")).verifyPassword("bci2026yogi", passwordOf("linked"))).toBe(true);
    expect(db.prepare("select mustChangePassword m from User where nik='1'").get()).toEqual({ m: 1 });
    expect(await lib.resetPassword("linked", code, "BaruSekali1")).toBe(false);
    expect(sent.at(-1)!.text).not.toContain("bci2026yogi");
    expect(db.prepare("select actorId a, entityId e from AuditLog").all()).toEqual([{ a: "9", e: "1" }]);
  });

  it("works for users without Telegram", async () => {
    expect(await lib.resetPasswordByAdmin(hrd, "2", "bci2026")).toEqual({ ok: true });
  });

  it("refuses a missing, short or non-text password", async () => {
    for (const bad of [undefined, null, "", "12345", "     1", 123456, ["bci2026"]]) {
      expect("error" in (await lib.resetPasswordByAdmin(hrd, "1", bad))).toBe(true);
    }
    expect(passwordOf("linked")).toBe("lama");
  });

  it("refuses other roles, Super Admin targets, yourself and unknown users", async () => {
    db.prepare("update User set role='SUPER_ADMIN' where nik='2'").run();
    for (const [actor, nik] of [
      [hrd, "2"],
      [{ ...hrd, nik: "1" }, "1"],
      [hrd, "tidak-ada"],
      [{ ...hrd, role: "ADMIN" as const }, "1"],
      [{ ...hrd, role: "STAFF" as const }, "1"],
    ] as const) {
      expect("error" in (await lib.resetPasswordByAdmin(actor, nik, "bci2026"))).toBe(true);
    }
    expect(passwordOf("linked")).toBe("lama");
    expect(passwordOf("unlinked")).toBe("lama");
    expect(await lib.resetPasswordByAdmin({ ...hrd, role: "SUPER_ADMIN" }, "2", "bci2026")).toEqual({ ok: true });
  });
});

describe("sessions are revocable", () => {
  const hrd = { nik: "9", name: "HRD", role: "HRD" as const };
  const sa = { ...hrd, role: "SUPER_ADMIN" as const };
  const linked = { id: "1", nik: "1", userId: "linked", name: "Linked", role: "STAFF" as const };
  let auth: typeof import("@/lib/auth");
  beforeAll(async () => {
    auth = await import("@/lib/auth");
  });

  it("accepts a fresh token and returns the current role from the database", async () => {
    const token = await auth.signSessionToken(linked);
    db.prepare("update User set role='LEAD' where nik='1'").run();
    expect((await auth.verifySessionToken(token))?.role).toBe("LEAD");
  });

  it("rejects old tokens after an OTP reset, an HRD reset or 'keluarkan semua perangkat'", async () => {
    let token = await auth.signSessionToken(linked);
    await lib.requestPasswordReset("linked");
    await lib.resetPassword("linked", lastCode(), "BaruSekali1");
    expect(await auth.verifySessionToken(token)).toBeNull();

    token = await auth.signSessionToken(linked);
    await lib.resetPasswordByAdmin(hrd, "1", "bci2026");
    expect(await auth.verifySessionToken(token)).toBeNull();

    token = await auth.signSessionToken(linked);
    expect(await lib.revokeSessionsByAdmin(hrd, "1")).toEqual({ ok: true });
    expect(await auth.verifySessionToken(token)).toBeNull();
    expect(await auth.verifySessionToken(await auth.signSessionToken(linked))).not.toBeNull();
  });

  it("rejects tokens of deleted accounts and forged tokens", async () => {
    const token = await auth.signSessionToken(linked);
    db.prepare("delete from User where nik='1'").run();
    expect(await auth.verifySessionToken(token)).toBeNull();
    expect(await auth.verifySessionToken(token.slice(0, -2) + "xx")).toBeNull();
  });

  it("carries the must-change-password flag for the middleware", async () => {
    const payload = JSON.parse(Buffer.from((await auth.signSessionToken(linked)).split(".")[1], "base64url").toString());
    expect(payload.mc).toBe(true);
  });

  it("lets only Super Admin reset or sign out Admin, Direksi and Keuangan", async () => {
    for (const role of ["ADMIN", "DIREKSI", "KEUANGAN"]) {
      db.prepare("update User set role=? where nik='2'").run(role);
      expect(await lib.resetPasswordByAdmin(hrd, "2", "bci2026")).toMatchObject({ status: 403 });
      expect(await lib.revokeSessionsByAdmin(hrd, "2")).toMatchObject({ status: 403 });
      expect(await lib.revokeSessionsByAdmin(sa, "2")).toEqual({ ok: true });
    }
    expect(passwordOf("unlinked")).toBe("lama");
    expect(await lib.revokeSessionsByAdmin(hrd, "9")).toMatchObject({ status: 400 });
    expect(await lib.revokeSessionsByAdmin(hrd, "tidak-ada")).toMatchObject({ status: 404 });
  });
});

describe("request shown to HRD", () => {
  const hrd = { nik: "9", name: "HRD", role: "HRD" as const };
  const pending = () =>
    (db.prepare("select nik from User where passwordResetRequestedAt is not null order by nik").all() as { nik: string }[]).map((r) => r.nik);

  it("marks every existing user who asks, linked or not", async () => {
    await lib.requestPasswordReset("linked");
    await lib.requestPasswordReset("unlinked");
    await lib.requestPasswordReset("tidak-ada");
    expect(pending()).toEqual(["1", "2"]);
  });

  it("clears the mark after an OTP reset and after an HRD reset", async () => {
    await lib.requestPasswordReset("linked");
    await lib.requestPasswordReset("unlinked");
    await lib.resetPassword("linked", lastCode(), "BaruSekali1");
    expect(pending()).toEqual(["2"]);
    await lib.resetPasswordByAdmin(hrd, "2", "bci2026");
    expect(pending()).toEqual([]);
  });

  it("ignores requests older than seven days", () => {
    const day = 24 * 60 * 60_000;
    expect(lib.isResetRequestActive(new Date(Date.now() - 6 * day))).toBe(true);
    expect(lib.isResetRequestActive(new Date(Date.now() - 8 * day))).toBe(false);
    expect(lib.isResetRequestActive(null)).toBe(false);
  });
});

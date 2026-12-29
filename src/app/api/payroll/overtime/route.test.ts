import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
const create = vi.fn();
const update = vi.fn();
const audit = vi.fn();
vi.mock("@/lib/auth", () => ({ getSession }));
vi.mock("@/lib/audit-log", () => ({ writeAuditLog: audit }));
vi.mock("@/lib/telegram/notify", () => ({ notifyOvertimeSubmitted: vi.fn(), notifyOvertimeDecided: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findMany: async () => [{ nik: "1", name: "Ani", company: "BCI" }] },
    payrollPolicy: { findMany: async () => [] },
    publicHoliday: { findMany: async () => [{ date: new Date("2026-12-25T00:00:00+07:00") }] },
    overtime: { create, update },
    $transaction: (ops: Promise<unknown>[]) => Promise.all(ops),
  },
}));

const { POST } = await import("./route");
const { PATCH } = await import("./[id]/route");

const as = (role: string) => getSession.mockResolvedValue({ id: "1", nik: "1", name: "Ani", role });
const request = (body: object) => new NextRequest("http://localhost/api", { method: "POST", body: JSON.stringify(body) });
const saturday = { date: "2026-12-19", hours: 2 };

describe("tarif lembur", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    create.mockImplementation(async ({ data }) => data);
    update.mockImplementation(async ({ data }) => ({ hours: 2, user: { name: "Ani" }, ...data }));
  });

  it("HR memilih ×2 untuk Sabtu; tanpa pilihan tetap ×1", async () => {
    as("HRD");
    await POST(request({ ...saturday, userIds: ["1"], type: "HOLIDAY" }));
    await POST(request({ ...saturday, userIds: ["1"] }));
    expect(create.mock.calls.map((c) => c[0].data.type)).toEqual(["HOLIDAY", "WEEKDAY"]);
    expect((await POST(request({ ...saturday, userIds: ["1"], type: "TRIPLE" }))).status).toBe(400);
  });

  it("karyawan tidak bisa menaikkan tarifnya sendiri", async () => {
    as("STAFF");
    expect((await POST(request({ ...saturday, type: "HOLIDAY" }))).status).toBe(201);
    expect(create.mock.calls[0][0].data.type).toBe("WEEKDAY");
    const patch = await PATCH(request({ type: "HOLIDAY" }), { params: Promise.resolve({ id: "x" }) });
    expect([patch.status, update.mock.calls.length]).toEqual([403, 0]);
  });

  it("ganti tarif tidak mengubah status persetujuan dan tercatat di audit", async () => {
    as("HRD");
    await PATCH(request({ type: "HOLIDAY" }), { params: Promise.resolve({ id: "x" }) });
    expect(update.mock.calls[0][0].data).toEqual({ type: "HOLIDAY" });
    expect(audit).toHaveBeenCalledOnce();
  });
});

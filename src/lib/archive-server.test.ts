import { describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ archiveDocument: { aggregate: vi.fn() } }));
vi.mock("@/lib/prisma", () => ({ prisma: db }));

const { nextArchiveNumber } = await import("@/lib/archive-server");

describe("nextArchiveNumber", () => {
  it("menghitung urutan per jenis dan per PT", async () => {
    db.archiveDocument.aggregate.mockResolvedValueOnce({ _max: { sequence: 4 } });
    const date = new Date("2026-12-09T12:00:00+07:00");
    const res = await nextArchiveNumber("SK", "mnt", date);

    expect(res).toEqual({ sequence: 5, docNumber: "005/SK/MNT/XII/2026" });
    const where = db.archiveDocument.aggregate.mock.calls[0][0].where;
    expect(where).toMatchObject({ category: "SK", company: "MNT" });
  });

  it("mulai dari 001 bila PT belum punya dokumen jenis itu", async () => {
    db.archiveDocument.aggregate.mockResolvedValueOnce({ _max: { sequence: null } });
    const res = await nextArchiveNumber("SK", "MKTECH", new Date("2026-01-05T12:00:00+07:00"));
    expect(res.docNumber).toBe("001/SK/MKTECH/I/2026");
  });
});

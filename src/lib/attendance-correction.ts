import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { Role } from "@/lib/roles";
import { resolveAttendanceStatus, DEFAULT_CLOCK_IN } from "@/lib/attendance-time";
import { resolvePresensiForUser, standardClockInFromConfig } from "@/lib/resolve-presensi";
import { deleteEvidencePhoto, saveEvidencePhoto } from "@/lib/selfie-storage";
import { sendTelegramMessage } from "@/lib/telegram/client";
import { notifyCorrectionSubmitted } from "@/lib/telegram/notify";
import { writeAuditLog } from "@/lib/audit-log";
import {
  formatAttendanceChange,
  isAttendanceVerifier,
  parseAttendanceChange,
  parseAttendanceEdit,
  parseCorrectionRequest,
} from "@/lib/attendance-verification";

type Actor = { nik: string; role: Role; name: string };

const STILL_PENDING = {
  ok: false as const,
  error: "Masih ada koreksi yang menunggu verifikasi untuk presensi ini",
};

/** Ganti NIK verifikator dengan namanya untuk kotak catatan. */
export async function withReviewerName<T extends { reviewedBy: string | null }>(items: T[]) {
  const niks = items.map((c) => c.reviewedBy).filter((n) => n !== null);
  const users = await prisma.user.findMany({
    where: { nik: { in: [...new Set(niks)] } },
    select: { nik: true, name: true },
  });
  const names = new Map(users.map((u) => [u.nik, u.name]));
  return items.map(({ reviewedBy, ...c }) => ({
    ...c,
    reviewerName: reviewedBy ? names.get(reviewedBy) ?? "Akun terhapus" : null,
  }));
}

/** Satu presensi hanya boleh punya satu koreksi yang menunggu. */
export async function hasPendingCorrection(
  userId: string,
  date: Date,
  db: Pick<typeof prisma, "attendanceCorrection"> = prisma
) {
  return (
    (await db.attendanceCorrection.count({ where: { userId, date, approvalStatus: "PENDING" } })) > 0
  );
}

/** Edit dari Detail Presensi — langsung berlaku. */
export async function editAttendance(
  attendanceId: unknown,
  actor: Actor,
  body: Parameters<typeof parseAttendanceEdit>[0]
) {
  if (!isAttendanceVerifier(actor.role)) {
    return { ok: false as const, error: "Hanya HRD / Super Admin" };
  }
  const att =
    typeof attendanceId === "string"
      ? await prisma.attendance.findUnique({ where: { id: attendanceId } })
      : null;
  if (!att) return { ok: false as const, error: "Data presensi tidak ditemukan" };

  const parsed = parseAttendanceEdit(body, att);
  if ("error" in parsed) return { ok: false as const, error: parsed.error };

  const corr = await prisma.$transaction(async (tx) => {
    if (await hasPendingCorrection(att.userId, att.date, tx)) return null;
    return tx.attendanceCorrection.create({
      data: {
        ...parsed.data,
        userId: att.userId,
        attendanceId: att.id,
        date: att.date,
      },
    });
  });
  if (!corr) return STILL_PENDING;

  await writeAuditLog({
    actorId: actor.nik,
    actorName: actor.name,
    action: "CREATE",
    entity: "AttendanceCorrection",
    entityId: corr.id,
    details: corr.reason,
  });
  return reviewAttendanceCorrection(corr.id, actor, true);
}

/** Pengajuan karyawan atas presensinya sendiri — menunggu HRD / Super Admin. */
export async function requestAttendanceCorrection(
  actor: Pick<Actor, "nik" | "name">,
  body: { attendanceId?: unknown; clockIn?: unknown; reason?: unknown; photo?: unknown }
) {
  const att =
    typeof body.attendanceId === "string"
      ? await prisma.attendance.findFirst({ where: { id: body.attendanceId, userId: actor.nik } })
      : null;
  if (!att) return { ok: false as const, error: "Data presensi tidak ditemukan" };

  const parsed = parseCorrectionRequest(body, att);
  if ("error" in parsed) return { ok: false as const, error: parsed.error };
  if (!(body.photo instanceof File)) return { ok: false as const, error: "Foto bukti wajib diisi" };
  if (await hasPendingCorrection(att.userId, att.date)) return STILL_PENDING;

  let evidencePath: string;
  try {
    evidencePath = await saveEvidencePhoto(body.photo, actor.nik);
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Gagal menyimpan foto" };
  }

  const corr = await prisma
    .$transaction(async (tx) => {
      if (await hasPendingCorrection(att.userId, att.date, tx)) return null;
      return tx.attendanceCorrection.create({
        data: { ...parsed.data, evidencePath, userId: att.userId, attendanceId: att.id, date: att.date },
      });
    })
    .catch(async (err) => {
      await deleteEvidencePhoto(evidencePath);
      throw err;
    });
  if (!corr) {
    await deleteEvidencePhoto(evidencePath);
    return STILL_PENDING;
  }

  await writeAuditLog({
    actorId: actor.nik,
    actorName: actor.name,
    action: "CREATE",
    entity: "AttendanceCorrection",
    entityId: corr.id,
    details: `Usul masuk ${corr.requestedClockIn}: ${corr.reason}`,
  });
  await notifyCorrectionSubmitted(corr, actor.name);
  return { ok: true as const, message: "Pengajuan terkirim, menunggu HRD / Super Admin" };
}

const VALID_STATUS = new Set(["PENDING", "APPROVED", "REJECTED"]);

export async function listAttendanceCorrections(status?: string) {
  const list = (approvalStatus: Prisma.AttendanceCorrectionWhereInput["approvalStatus"]) =>
    prisma.attendanceCorrection.findMany({
      where: { approvalStatus },
      include: {
        user: { select: { nik: true, name: true, company: true, userId: true } },
        attendance: {
          select: { clockInTime: true, clockOutTime: true, status: true },
        },
      },
      orderBy: { createdAt: "desc" },
      // shortcut: hanya 300 terbaru per daftar, tambah paginasi server bila riwayat lebih panjang
      take: 300,
    });
  // Tanpa filter: yang menunggu di atas, lalu riwayat terbaru
  const items =
    status && VALID_STATUS.has(status)
      ? await list(status as "PENDING" | "APPROVED" | "REJECTED")
      : (await Promise.all([list("PENDING"), list({ not: "PENDING" })])).flat();

  const logs = await prisma.auditLog.findMany({
    where: {
      entity: "AttendanceCorrection",
      action: { in: ["CREATE", "APPROVE"] },
      entityId: { in: items.map((c) => c.id) },
    },
    select: { entityId: true, action: true, details: true },
  });
  const created = new Set(logs.filter((l) => l.action === "CREATE").map((l) => l.entityId));
  const changes = new Map(
    logs.filter((l) => l.action === "APPROVE").map((l) => [l.entityId, parseAttendanceChange(l.details)])
  );
  return (await withReviewerName(items)).map((c) => ({
    ...c,
    change: changes.get(c.id) ?? null,
    // Pengajuan web selalu berfoto, pengajuan Telegram tidak menulis audit CREATE
    directEdit: !c.evidencePath && created.has(c.id),
  }));
}

export async function reviewAttendanceCorrection(
  id: string,
  actor: Actor,
  approved: boolean,
  note?: string,
  /** Jam/status yang diubah verifikator saat menyetujui; status kosong = hitung dari shift */
  edit?: { clockIn?: unknown; clockOut?: unknown; status?: unknown }
) {
  if (!isAttendanceVerifier(actor.role)) {
    return { ok: false as const, error: "Hanya HRD / Super Admin" };
  }
  const alreadyProcessed = { ok: false as const, error: "Pengajuan sudah diproses" };
  const reviewNote = note?.trim() || null;
  const formatDate = (date: Date) => date.toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" });
  const audit = (action: string, details?: string) =>
    writeAuditLog({
      actorId: actor.nik,
      actorName: actor.name,
      action,
      entity: "AttendanceCorrection",
      entityId: id,
      details,
    });

  const corr = await prisma.attendanceCorrection.findUnique({ where: { id } });
  if (!corr) return { ok: false as const, error: "Pengajuan tidak ditemukan" };
  if (corr.approvalStatus !== "PENDING") return alreadyProcessed;

  if (!approved) {
    const rejected = await prisma.attendanceCorrection.updateMany({
      where: { id, approvalStatus: "PENDING" },
      data: { approvalStatus: "REJECTED", reviewedBy: actor.nik, reviewedAt: new Date(), reviewNote },
    });
    if (rejected.count === 0) return alreadyProcessed;
    await audit("REJECT", reviewNote ?? undefined);
    const u = await prisma.user.findUnique({
      where: { nik: corr.userId },
      select: { telegramChatId: true },
    });
    if (u?.telegramChatId) {
      await sendTelegramMessage(
        u.telegramChatId,
        `Koreksi absensi ${formatDate(corr.date)} ditolak ❌\nOleh: ${actor.name}${reviewNote ? `\nCatatan: ${reviewNote}` : ""}`
      );
    }
    return { ok: true as const, message: "Koreksi ditolak" };
  }

  const att = await prisma.attendance.findFirst({
    where: corr.attendanceId ? { id: corr.attendanceId } : { userId: corr.userId, date: corr.date },
    include: { jamKerja: { select: { standardClockIn: true } } },
  });

  const user = await prisma.user.findUnique({
    where: { nik: corr.userId },
    include: { officeLocation: true, workSchedule: true },
  });
  const presensi = user ? await resolvePresensiForUser(user) : null;
  // Shift yang dipilih hari itu lebih tepat daripada jadwal default karyawan
  const standardIn =
    att?.jamKerja?.standardClockIn ||
    standardClockInFromConfig(presensi?.schedule) ||
    DEFAULT_CLOCK_IN;
  const autoStatus = (clockIn: string | null) =>
    clockIn ? (user?.attendanceExempt ? "HADIR" : resolveAttendanceStatus(clockIn, standardIn)) : att?.status ?? "HADIR";

  let requested: Pick<typeof corr, "requestedClockIn" | "requestedClockOut" | "requestedStatus"> = corr;
  if (edit) {
    const editedIn = typeof edit.clockIn === "string" ? edit.clockIn : "";
    const parsed = parseAttendanceEdit(
      { ...edit, status: edit.status || autoStatus(editedIn || att?.clockInTime || null), note: corr.reason },
      {
        clockInTime: att?.clockInTime ?? null,
        clockOutTime: att?.clockOutTime ?? null,
        status: att?.status ?? "ALPHA",
      }
    );
    if ("error" in parsed) return { ok: false as const, error: parsed.error };
    requested = parsed.data;
  }
  const newIn = requested.requestedClockIn ?? att?.clockInTime ?? null;
  const newOut = requested.requestedClockOut ?? att?.clockOutTime ?? null;
  const status = requested.requestedStatus ?? autoStatus(newIn);

  const applied = await prisma.$transaction(async (tx) => {
    const claimed = await tx.attendanceCorrection.updateMany({
      where: { id, approvalStatus: "PENDING" },
      data: {
        approvalStatus: "APPROVED",
        reviewedBy: actor.nik,
        reviewedAt: new Date(),
        reviewNote,
        requestedClockIn: requested.requestedClockIn,
        requestedClockOut: requested.requestedClockOut,
        requestedStatus: status,
      },
    });
    if (claimed.count === 0) return false;

    let attendanceId = att?.id;
    if (att) {
      await tx.attendance.update({
        where: { id: att.id },
        data: { clockInTime: newIn, clockOutTime: newOut, status },
      });
    } else if (newIn) {
      const created = await tx.attendance.create({
        data: {
          userId: corr.userId,
          date: corr.date,
          clockInTime: newIn,
          clockOutTime: newOut,
          status,
        },
      });
      attendanceId = created.id;
    }
    await tx.attendanceCorrection.update({ where: { id }, data: { attendanceId } });
    return true;
  });
  if (!applied) return alreadyProcessed;

  await audit(
    "APPROVE",
    formatAttendanceChange(att, { clockInTime: newIn, clockOutTime: newOut, status })
  );

  const u = await prisma.user.findUnique({
    where: { nik: corr.userId },
    select: { telegramChatId: true },
  });
  if (u?.telegramChatId) {
    await sendTelegramMessage(
      u.telegramChatId,
      `Presensi ${formatDate(corr.date)} diperbarui ✅\nMasuk: ${newIn ?? "—"}\nPulang: ${newOut ?? "—"}\n` +
        `Status: ${status}\nOleh: ${actor.name}\nCatatan: ${reviewNote ?? corr.reason}`
    );
  }

  return { ok: true as const, message: "Koreksi disetujui" };
}

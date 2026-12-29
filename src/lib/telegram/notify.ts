import { prisma } from "@/lib/prisma";
import { hasPermission, type Role } from "@/lib/roles";
import { approveKeyboard, appBaseUrl, sendTelegramMessage } from "@/lib/telegram/client";
import { annualLeaveWarning } from "@/lib/annual-leave";
import { formatRupiah } from "@/lib/payroll-policy";
// Setiap notifikasi di sini juga dikirim sebagai push PWA (bagi yang mengaktifkannya di Profil)
import { pushToPermission, sendPush } from "@/lib/push";

export async function findUsersByPermission(permission: Parameters<typeof hasPermission>[1]) {
  const users = await prisma.user.findMany({
    where: { telegramChatId: { not: null } },
    select: { nik: true, name: true, role: true, telegramChatId: true },
  });
  return users.filter((u) => u.telegramChatId && hasPermission(u.role as Role, permission));
}

export async function notifyTelegramChat(chatId: string | null | undefined, text: string, reply_markup?: object) {
  if (!chatId) return;
  await sendTelegramMessage(chatId, text, reply_markup ? { reply_markup } : undefined);
}

export async function notifyCorrectionSubmitted(
  corr: {
    id: string;
    date: Date;
    requestedClockIn: string | null;
    requestedClockOut: string | null;
    reason: string;
    evidencePath: string | null;
  },
  name: string
) {
  const text =
    `✏️ Koreksi absensi\n${name}\n` +
    `Tanggal: ${corr.date.toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" })}\n` +
    `Masuk → ${corr.requestedClockIn ?? "(tetap)"}\n` +
    `Pulang → ${corr.requestedClockOut ?? "(tetap)"}\n` +
    `Alasan: ${corr.reason}` +
    (corr.evidencePath ? `\nBukti: ${appBaseUrl()}${corr.evidencePath}` : "");
  await pushToPermission("attendance:manage", {
    title: "Koreksi absensi baru",
    body: `${name} — ${corr.date.toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" })}: ${corr.reason}`,
    url: "/dashboard/hr/koreksi-absensi",
  });
  for (const verifier of await findUsersByPermission("attendance:manage")) {
    await sendTelegramMessage(verifier.telegramChatId!, text, {
      reply_markup: approveKeyboard("ac", corr.id),
    });
  }
}

export async function notifyOvertimeSubmitted(overtime: {
  id: string;
  hours: number;
  type: string;
  date: Date;
  description?: string | null;
  user: { name: string; company?: string | null };
}) {
  const approvers = await findUsersByPermission("payroll:manage");
  const dateLabel = overtime.date.toLocaleDateString("id-ID");
  const text =
    `🕒 *Pengajuan Lembur*\n` +
    `${overtime.user.name}${overtime.user.company ? ` (${overtime.user.company})` : ""}\n` +
    `${dateLabel} · ${overtime.hours} jam · ${overtime.type}\n` +
    (overtime.description ? `${overtime.description}\n` : "") +
    `\nBuka web: ${appBaseUrl()}/dashboard/payroll/lembur`;

  await pushToPermission("payroll:manage", {
    title: "Pengajuan lembur",
    body: `${overtime.user.name} — ${dateLabel}, ${overtime.hours} jam`,
    url: "/dashboard/payroll/lembur",
  });
  for (const a of approvers) {
    await sendTelegramMessage(a.telegramChatId!, text.replace(/\*/g, ""), {
      reply_markup: approveKeyboard("ot", overtime.id),
    });
  }
}

export async function notifyOvertimeDecided(opts: {
  userId: string;
  approved: boolean;
  hours: number;
  date: Date;
}) {
  const user = await prisma.user.findUnique({
    where: { nik: opts.userId },
    select: { telegramChatId: true, name: true },
  });
  const status = opts.approved ? "disetujui ✅" : "ditolak ❌";
  await sendPush([opts.userId], {
    title: `Lembur ${opts.approved ? "disetujui" : "ditolak"}`,
    body: `Lembur ${opts.hours} jam, ${opts.date.toLocaleDateString("id-ID")} ${status}.`,
    url: "/dashboard/payroll/lembur",
  });
  if (!user?.telegramChatId) return;
  await sendTelegramMessage(
    user.telegramChatId,
    `Lembur Anda (${opts.hours} jam, ${opts.date.toLocaleDateString("id-ID")}) ${status}.`
  );
}

export async function notifyLeaveSubmitted(leave: {
  id: string;
  leaveType: string;
  startDate: Date;
  endDate: Date;
  userId: string;
  needsAtasan: boolean;
}) {
  const requester = await prisma.user.findUnique({
    where: { nik: leave.userId },
    select: { name: true, supervisorId: true, company: true },
  });
  if (!requester) return;

  const warning = await annualLeaveWarning(leave);
  const range = `${leave.startDate.toLocaleDateString("id-ID")} – ${leave.endDate.toLocaleDateString("id-ID")}`;
  const body =
    `📋 Pengajuan Cuti\n` +
    `${requester.name}${requester.company ? ` (${requester.company})` : ""}\n` +
    `${leave.leaveType}\n${range}\n` +
    (warning ? `⚠️ ${warning}\n` : "") +
    `\nWeb: ${appBaseUrl()}/dashboard/persetujuan`;

  const leavePush = {
    title: "Pengajuan cuti",
    body: `${requester.name} — ${leave.leaveType}, ${range}${warning ? " (melebihi jatah cuti)" : ""}`,
    url: "/dashboard/persetujuan",
  };
  if (leave.needsAtasan && requester.supervisorId) await sendPush([requester.supervisorId], leavePush);
  else await pushToPermission("leave:approve_hrd", leavePush);

  if (leave.needsAtasan && requester.supervisorId) {
    const supervisor = await prisma.user.findUnique({
      where: { nik: requester.supervisorId },
      select: { telegramChatId: true },
    });
    if (supervisor?.telegramChatId) {
      await sendTelegramMessage(supervisor.telegramChatId, body, {
        reply_markup: approveKeyboard("lv", leave.id),
      });
    }
  } else {
    const hrds = await findUsersByPermission("leave:approve_hrd");
    for (const h of hrds) {
      await sendTelegramMessage(h.telegramChatId!, body, {
        reply_markup: approveKeyboard("lv", leave.id),
      });
    }
  }
}

export async function notifyLeaveNeedsHrd(leave: {
  id: string;
  leaveType: string;
  startDate: Date;
  endDate: Date;
  userId: string;
  userName: string;
  atasanName?: string;
}) {
  const warning = await annualLeaveWarning(leave);
  const hrds = await findUsersByPermission("leave:approve_hrd");
  const range = `${leave.startDate.toLocaleDateString("id-ID")} – ${leave.endDate.toLocaleDateString("id-ID")}`;
  const body =
    `📋 Cuti — tahap HRD (lanjutan thread)\n` +
    `${leave.userName}\n${leave.leaveType}\n${range}\n` +
    (warning ? `⚠️ ${warning}\n` : "") +
    (leave.atasanName ? `Sudah disetujui atasan: ${leave.atasanName}\n` : "") +
    `\nWeb: ${appBaseUrl()}/dashboard/persetujuan`;
  await pushToPermission("leave:approve_hrd", {
    title: "Cuti menunggu HRD",
    body: `${leave.userName} — ${leave.leaveType}, ${range}${warning ? " (melebihi jatah cuti)" : ""}`,
    url: "/dashboard/persetujuan",
  });
  for (const h of hrds) {
    await sendTelegramMessage(h.telegramChatId!, body, {
      reply_markup: approveKeyboard("lv", leave.id),
    });
  }
}

export async function notifyLeaveDecided(opts: {
  userId: string;
  leaveType: string;
  approved: boolean;
  stage?: string;
}) {
  const user = await prisma.user.findUnique({
    where: { nik: opts.userId },
    select: { telegramChatId: true },
  });
  const msg = opts.approved
    ? opts.stage === "atasan"
      ? `Cuti ${opts.leaveType} disetujui atasan — menunggu HRD.`
      : `Cuti ${opts.leaveType} Anda disetujui ✅`
    : `Cuti ${opts.leaveType} Anda ditolak ❌`;
  await sendPush([opts.userId], { title: "Status cuti", body: msg, url: "/dashboard/cuti" });
  if (!user?.telegramChatId) return;
  await sendTelegramMessage(user.telegramChatId, msg);
}

export async function notifyFundSubmitted(fund: {
  id: string;
  title: string;
  company: string;
  totalAmount: number;
  submitterName: string;
}) {
  const approvers = await findUsersByPermission("finance:approve");
  const body =
    `💰 Pengajuan Dana\n` +
    `${fund.submitterName}\n` +
    `${fund.title} (${fund.company})\n` +
    `${formatRupiah(fund.totalAmount)}\n\n` +
    `Web: ${appBaseUrl()}/dashboard/keuangan/persetujuan`;
  await pushToPermission("finance:approve", {
    title: "Pengajuan dana",
    body: `${fund.submitterName} — ${fund.title} (${fund.company}), ${formatRupiah(fund.totalAmount)}`,
    url: "/dashboard/keuangan/persetujuan",
  });
  for (const a of approvers) {
    await sendTelegramMessage(a.telegramChatId!, body, {
      reply_markup: approveKeyboard("fn", fund.id),
    });
  }
}

export async function notifyFundDecided(opts: {
  submittedBy: string;
  title: string;
  approved: boolean;
}) {
  const user = await prisma.user.findUnique({
    where: { nik: opts.submittedBy },
    select: { telegramChatId: true },
  });
  await sendPush([opts.submittedBy], {
    title: `Pengajuan dana ${opts.approved ? "disetujui" : "ditolak"}`,
    body: `"${opts.title}" ${opts.approved ? "disetujui ✅" : "ditolak ❌"}.`,
    url: "/dashboard/keuangan/pengajuan",
  });
  if (!user?.telegramChatId) return;
  await sendTelegramMessage(
    user.telegramChatId,
    `Pengajuan dana "${opts.title}" ${opts.approved ? "disetujui ✅" : "ditolak ❌"}.`
  );
}

export async function notifyPayrollSlip(opts: {
  userId: string;
  periodLabel: string;
  gajiPokok: number;
  lembur: number;
  total: number;
}) {
  const user = await prisma.user.findUnique({
    where: { nik: opts.userId },
    select: { telegramChatId: true, name: true },
  });
  // Tanpa nominal: notifikasi tampil di layar kunci
  await sendPush([opts.userId], {
    title: "Slip gaji terbit",
    body: `Slip gaji ${opts.periodLabel} sudah bisa dilihat.`,
    url: "/dashboard/profil",
  });
  if (!user?.telegramChatId) return;
  await sendTelegramMessage(
    user.telegramChatId,
    `🧾 Slip Gaji ${opts.periodLabel}\n` +
      `Halo ${user.name},\n` +
      `Gaji pokok: ${formatRupiah(opts.gajiPokok)}\n` +
      `Lembur: ${formatRupiah(opts.lembur)}\n` +
      `Total: ${formatRupiah(opts.total)}\n\n` +
      `Detail & cetak: ${appBaseUrl()}/dashboard/profil`
  );
}

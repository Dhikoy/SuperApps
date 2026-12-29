import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isActiveLeaveType } from "@/lib/leave-types";
import { hasPermission } from "@/lib/roles";
import { randomUUID } from "crypto";
import { annualLeaveWarning } from "@/lib/annual-leave";
import { leaveRangeError, needsDoctorNote } from "@/lib/leave-shared";
import { saveSignedScan } from "@/lib/asset-transfer-file";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const where =
    hasPermission(session.role, "leave:manage") ||
    hasPermission(session.role, "leave:approve_atasan") ||
    hasPermission(session.role, "leave:approve_hrd")
      ? {}
      : { userId: session.id };

  const requests = await prisma.leaveRequest.findMany({
    where,
    include: { user: { select: { name: true, userId: true } } },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(requests);
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.role, "leave:submit")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Form web mengirim multipart (bisa berisi surat dokter); JSON tetap diterima
  const isMultipart = request.headers.get("content-type")?.includes("multipart/form-data");
  const form = isMultipart ? await request.formData() : null;
  const body = form ? Object.fromEntries(form) : await request.json();
  const leaveType = typeof body.leaveType === "string" ? body.leaveType.trim() : "";
  const { startDate, endDate } = body;
  const remarks = typeof body.remarks === "string" ? body.remarks : null;
  const doctorNote = form?.get("doctorNote");
  const viaHrd = body.documentViaHrd === true || body.documentViaHrd === "true";

  if (!leaveType) {
    return NextResponse.json({ error: "Jenis cuti wajib dipilih" }, { status: 400 });
  }

  if (!(await isActiveLeaveType(leaveType))) {
    return NextResponse.json({ error: "Jenis cuti tidak valid atau sudah dinonaktifkan" }, { status: 400 });
  }

  const rangeError = leaveRangeError(String(startDate), String(endDate));
  if (rangeError) return NextResponse.json({ error: rangeError }, { status: 400 });

  const hasFile = doctorNote instanceof File && doctorNote.size > 0;
  if (needsDoctorNote(leaveType, String(startDate), String(endDate)) && !hasFile && !viaHrd) {
    return NextResponse.json(
      { error: "Izin/sakit lebih dari 3 hari wajib melampirkan surat keterangan dokter, atau pilih kirim langsung ke HRD" },
      { status: 400 }
    );
  }

  let documentAttachment: string | null = null;
  if (hasFile) {
    try {
      documentAttachment = await saveSignedScan("leave-documents", randomUUID().replace(/-/g, ""), doctorNote);
    } catch (err) {
      return NextResponse.json({ error: err instanceof Error ? err.message : "Gagal mengunggah surat" }, { status: 400 });
    }
  }

  const leave = await prisma.leaveRequest.create({
    data: {
      userId: session.id,
      leaveType,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      remarks,
      documentAttachment,
      documentViaHrd: !documentAttachment && viaHrd,
    },
  });

  void import("@/lib/leave").then(async ({ requiresAtasanApproval }) => {
    const needsAtasan = await requiresAtasanApproval(leave.leaveType);
    const { notifyLeaveSubmitted } = await import("@/lib/telegram/notify");
    await notifyLeaveSubmitted({
      id: leave.id,
      leaveType: leave.leaveType,
      startDate: leave.startDate,
      endDate: leave.endDate,
      userId: leave.userId,
      needsAtasan,
    });
  });

  return NextResponse.json({ ...leave, warning: await annualLeaveWarning(leave) }, { status: 201 });
}

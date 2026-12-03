import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasAnyPermission } from "@/lib/roles";
import { readSignedScan } from "@/lib/asset-transfer-file";

/** Surat keterangan dokter: hanya pemilik pengajuan dan penyetuju cuti. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const leave = await prisma.leaveRequest.findUnique({
    where: { id },
    select: { userId: true, documentAttachment: true },
  });
  const allowed =
    leave &&
    (leave.userId === session.id ||
      hasAnyPermission(session.role, ["leave:manage", "leave:approve_atasan", "leave:approve_hrd"]));
  if (!allowed) return NextResponse.json({ error: "Tidak ditemukan" }, { status: 404 });
  if (!leave.documentAttachment) return NextResponse.json({ error: "Surat belum diunggah" }, { status: 404 });

  const file = await readSignedScan("leave-documents", leave.documentAttachment);
  if (!file) return NextResponse.json({ error: "File tidak ditemukan" }, { status: 404 });
  const ext = leave.documentAttachment.split(".").pop();
  return new NextResponse(new Uint8Array(file.buffer), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `inline; filename="surat-dokter.${ext}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

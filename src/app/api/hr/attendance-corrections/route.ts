import { NextRequest, NextResponse } from "next/server";
import { requireHrApi } from "@/lib/hr-auth";
import {
  editAttendance,
  listAttendanceCorrections,
  reviewAttendanceCorrection,
} from "@/lib/attendance-correction";
import { isAttendanceVerifier } from "@/lib/attendance-verification";
import type { Role } from "@/lib/roles";

export async function GET(request: NextRequest) {
  const auth = await requireHrApi("hr:manage");
  if (auth.error) return auth.error;

  const status = request.nextUrl.searchParams.get("status") ?? undefined;
  const items = await listAttendanceCorrections(status || undefined);
  return NextResponse.json({ items });
}

export async function POST(request: NextRequest) {
  const auth = await requireHrApi("attendance:manage");
  if (auth.error) return auth.error;

  const session = auth.session!;
  const body = (await request.json().catch(() => null)) ?? {};
  const result = await editAttendance(
    body.attendanceId,
    { nik: session.nik, role: session.role as Role, name: session.name },
    body
  );
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json(result, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireHrApi("hr:manage");
  if (auth.error) return auth.error;

  const session = auth.session!;
  if (!isAttendanceVerifier(session.role as Role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id, action, note, edit } = await request.json();
  if (!id || !["approve", "reject"].includes(action)) {
    return NextResponse.json({ error: "id dan action (approve|reject) wajib" }, { status: 400 });
  }

  const result = await reviewAttendanceCorrection(
    id,
    { nik: session.nik, role: session.role as Role, name: session.name },
    action === "approve",
    typeof note === "string" ? note : undefined,
    edit && typeof edit === "object" ? edit : undefined
  );

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json(result);
}

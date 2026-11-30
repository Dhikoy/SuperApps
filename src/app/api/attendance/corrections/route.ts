import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/roles";
import { requestAttendanceCorrection } from "@/lib/attendance-correction";

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.role, "attendance:clock")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Form tidak valid" }, { status: 400 });

  const result = await requestAttendanceCorrection(
    { nik: session.nik, name: session.name },
    {
      attendanceId: form.get("attendanceId"),
      clockIn: form.get("clockIn"),
      reason: form.get("reason"),
      photo: form.get("photo"),
    }
  );
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json(result, { status: 201 });
}

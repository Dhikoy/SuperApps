import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/roles";
import { performClockIn } from "@/lib/attendance-clock";
import { checkGpsFix } from "@/lib/gps-check";

export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!hasPermission(session.role, "attendance:clock")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { latitude, longitude, accuracy, jamKerjaId, selfieImage } = await request.json();
    const gpsProblem = checkGpsFix({ latitude, longitude, accuracy });
    if (gpsProblem) return NextResponse.json({ error: gpsProblem }, { status: 400 });

    const result = await performClockIn({
      userNik: session.nik,
      userId: session.id,
      latitude,
      longitude,
      selfieImage,
      jamKerjaId,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status ?? 400 });
    }
    return NextResponse.json(result.attendance, { status: 201 });
  } catch (err) {
    console.error("[POST /api/attendance/clock]", err);
    return NextResponse.json({ error: "Gagal menyimpan presensi. Cek log server." }, { status: 500 });
  }
}

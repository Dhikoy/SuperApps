import { NextRequest, NextResponse } from "next/server";
import { annualLeaveDays, loadAnnualLeave, overQuotaWarning } from "@/lib/annual-leave";
import { getSession } from "@/lib/auth";
import { toDateKey } from "@/lib/holidays";
import { leaveRangeError } from "@/lib/leave-shared";

/** Sisa cuti tahunan sendiri; dengan `start` dan `end` juga menghitung hari yang akan dipakai. */
export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { quota, used, isWorkDay } = await loadAnnualLeave(session.nik);
  const start = request.nextUrl.searchParams.get("start") ?? "";
  const end = request.nextUrl.searchParams.get("end") ?? "";
  const range = leaveRangeError(start, end) ? null : { startDate: new Date(start), endDate: new Date(end) };
  const requested = range ? annualLeaveDays([range], isWorkDay) : null;
  const year = Number((range ? start : toDateKey(new Date())).slice(0, 4));

  return NextResponse.json({
    year,
    quota,
    remaining: Math.max(0, quota - (used.get(year) ?? 0)),
    days: requested ? [...requested.values()].reduce((a, b) => a + b, 0) : null,
    warning: requested ? overQuotaWarning(requested, used, quota) : null,
  });
}

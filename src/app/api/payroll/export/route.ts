import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/roles";
import { formatPeriodLabel, getPeriodForDate } from "@/lib/period";
import { formatRupiah, formatWorkDays } from "@/lib/payroll-policy";
import { loadPayrollItems } from "@/lib/payroll-data";
import { writeAuditLog } from "@/lib/audit-log";
import { payrollXlsx } from "@/lib/payroll-xlsx";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.role, "payroll:view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = request.nextUrl;
  const defaultPeriod = getPeriodForDate();
  const year = parseInt(searchParams.get("year") ?? String(defaultPeriod.year), 10);
  const month = parseInt(searchParams.get("month") ?? String(defaultPeriod.month), 10);
  const company = searchParams.get("company")?.toUpperCase() ?? undefined;

  const periodLabel = formatPeriodLabel(year, month);
  const items = await loadPayrollItems(year, month, { company, excludeSuperAdmin: true });

  if (searchParams.get("format") === "xlsx") {
    const people = await prisma.user.findMany({
      where: { nik: { in: items.map((i) => i.nik) } },
      select: { nik: true, jobTitle: true, bankAccount: true },
    });
    const buffer = await payrollXlsx(items, { year, month, label: periodLabel }, new Map(people.map((p) => [p.nik, p])));
    await writeAuditLog({
      actorId: session.nik,
      actorName: session.name,
      action: "EXPORT_XLSX",
      entity: "Payroll",
      details: `${periodLabel}${company ? ` · ${company}` : ""}`,
    });
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="payroll-${year}-${String(month).padStart(2, "0")}.xlsx"`,
      },
    });
  }

  const doc = new jsPDF({ orientation: "landscape" });
  doc.setFontSize(16);
  doc.text("SuperApps BCI — Laporan Payroll", 14, 16);
  doc.setFontSize(10);
  doc.text(periodLabel, 14, 24);

  autoTable(doc, {
    startY: 30,
    head: [["Karyawan", "PT", "Gaji Pokok", "Hari Masuk", "Lembur", "Tunjangan + Uang Makan", "Admin", "Sebelum Potongan", "Potongan", "Total Diterima", "Status"]],
    body: items.map((i) => [
      i.name,
      i.company ?? "-",
      formatRupiah(i.gajiPokok),
      i.standardWorkDays ? formatWorkDays(i.workDays, i.standardWorkDays) : "-",
      formatRupiah(i.overtime.tunjanganLembur),
      formatRupiah(i.adjustment.allowance + i.adjustment.mealAllowance),
      formatRupiah(i.adminFee),
      formatRupiah(i.grossPay),
      i.deductions
        .filter((d) => !d.waived)
        .map((d) => `${d.label}: ${formatRupiah(d.amount)}`)
        .join("\n") || "-",
      formatRupiah(i.totalGaji),
      i.approval.status === "APPROVED" ? "Disetujui" : i.approval.status === "CHANGED" ? "Berubah" : "Belum",
    ]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [80, 50, 0] },
  });

  const totalGaji = items.reduce((s, i) => s + i.totalGaji, 0);
  const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 30;
  doc.text(`Total Payroll: ${formatRupiah(totalGaji)}`, 14, finalY + 10);

  await writeAuditLog({
    actorId: session.nik,
    actorName: session.name,
    action: "EXPORT_PDF",
    entity: "Payroll",
    details: periodLabel,
  });

  const pdfBuffer = Buffer.from(doc.output("arraybuffer"));
  return new NextResponse(pdfBuffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="payroll-${year}-${month}.pdf"`,
    },
  });
}

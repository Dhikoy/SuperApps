import { prisma } from "@/lib/prisma";
import { formatArchiveNumber } from "@/lib/archive";

/** Tanggal input "YYYY-MM-DD" → jam 12 WIB, supaya bulan/tahun tidak bergeser karena zona waktu server */
export function parseArchiveDate(value: unknown): Date | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T12:00:00+07:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Nomor urut berikutnya: per jenis dokumen + per PT, reset tiap tahun. */
export async function nextArchiveNumber(category: string, company: string, date: Date) {
  const year = date.getFullYear();
  const last = await prisma.archiveDocument.aggregate({
    _max: { sequence: true },
    where: {
      category,
      company: company.trim().toUpperCase(),
      docDate: { gte: new Date(`${year}-01-01T00:00:00+07:00`), lt: new Date(`${year + 1}-01-01T00:00:00+07:00`) },
    },
  });
  const sequence = (last._max.sequence ?? 0) + 1;
  return { sequence, docNumber: formatArchiveNumber({ sequence, category, company, date }) };
}

import { needsDoctorNote } from "@/lib/leave-shared";

/** Status surat keterangan dokter untuk izin/sakit > 3 hari. */
export function LeaveDocumentInfo({
  leave,
}: {
  leave: { id: string; leaveType: string; startDate: Date; endDate: Date; documentAttachment: string | null; documentViaHrd: boolean };
}) {
  if (leave.documentAttachment) {
    return (
      <a
        href={`/api/leave/${leave.id}/document`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
      >
        📄 Lihat surat dokter
      </a>
    );
  }
  if (leave.documentViaHrd) {
    return (
      <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-200">
        Surat dokter dikirim langsung ke HRD
      </span>
    );
  }
  if (needsDoctorNote(leave.leaveType, leave.startDate, leave.endDate)) {
    return (
      <span className="inline-flex rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 ring-1 ring-red-200">
        Belum ada surat dokter
      </span>
    );
  }
  return null;
}

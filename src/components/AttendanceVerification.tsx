"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SelfieViewer } from "@/components/SelfieViewer";
import { StatusBadge } from "@/components/ui";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ToastProvider";
import { hrFetchJson } from "@/lib/hr-fetch";
import type { Role } from "@/lib/roles";
import { ATTENDANCE_STATUSES, isAttendanceVerifier } from "@/lib/attendance-verification";

export type AttendanceCorrectionItem = {
  id: string;
  date: string | Date;
  requestedClockIn: string | null;
  requestedClockOut: string | null;
  requestedStatus: string | null;
  reason: string;
  evidencePath: string | null;
  approvalStatus: string;
  reviewerName: string | null;
  reviewedAt: string | Date | null;
  reviewNote: string | null;
};

type Attendance = {
  clockInTime: string | null;
  clockOutTime: string | null;
  status: string;
  user?: { name: string };
};

const CORRECTIONS_API = "/api/hr/attendance-corrections";
const inputClass = "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm";

export function formatTime(value: string | Date | null) {
  return value ? new Date(value).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) : "";
}

export function formatDate(value: string | Date) {
  return new Date(value).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" });
}

export const WAITING_LABEL = "Pending · menunggu HRD / Super Admin";

function VerificationBox({
  correction: c,
  attendance,
  role,
  onSaved,
}: {
  correction: AttendanceCorrectionItem;
  attendance: Attendance;
  role: Role | null;
  onSaved?: () => void;
}) {
  const { showToast } = useToast();
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const pending = c.approvalStatus === "PENDING";

  async function reject() {
    setSaving(true);
    const res = await hrFetchJson<{ message?: string }>(CORRECTIONS_API, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: c.id, action: "reject", note }),
    });
    setSaving(false);
    if (!res.ok) return showToast(res.error, "error");
    showToast(res.data.message ?? "Tersimpan", "success");
    onSaved?.();
  }

  const change = (label: string, before: string | null, after: string | null) =>
    after && (
      <span>
        {label}: {pending && `${before ?? "-"} → `}
        <strong>{after}</strong>
      </span>
    );

  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-4 text-xs text-slate-700">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-slate-900">Catatan Verifikasi</p>
        {pending ? (
          <span className="rounded-full bg-amber-100 px-3 py-1 font-semibold text-amber-800">
            {WAITING_LABEL}
          </span>
        ) : (
          <StatusBadge status={c.approvalStatus} />
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {change("Clock in", attendance.clockInTime, c.requestedClockIn)}
        {change("Clock out", attendance.clockOutTime, c.requestedClockOut)}
        {change("Status", attendance.status, c.requestedStatus)}
      </div>
      <p className="mt-2 italic">&ldquo;{c.reason}&rdquo;</p>
      {c.evidencePath && (
        <div className="mt-2">
          <SelfieViewer src={c.evidencePath} alt="Bukti koreksi presensi" size="sm" label="Lihat bukti" />
        </div>
      )}
      <p className="mt-2">
        {c.reviewerName
          ? `${c.approvalStatus === "REJECTED" ? "Ditolak" : "Diverifikasi"} oleh ${c.reviewerName} · ${formatTime(c.reviewedAt)}`
          : "Belum diverifikasi"}
        {c.reviewNote && <span className="italic"> — &ldquo;{c.reviewNote}&rdquo;</span>}
      </p>
      {pending && role && isAttendanceVerifier(role) && (
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Catatan jika ditolak (opsional)"
            aria-label="Catatan penolakan"
            className="min-w-[200px] flex-1 rounded border border-slate-300 bg-white px-2 py-1.5"
          />
          <button
            type="button"
            disabled={saving}
            onClick={() => setApproving(true)}
            className="rounded bg-emerald-600 px-3 py-1.5 font-medium text-white disabled:opacity-50"
          >
            Setujui
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={reject}
            className="rounded bg-red-600 px-3 py-1.5 font-medium text-white disabled:opacity-50"
          >
            Tolak
          </button>
        </div>
      )}
      {approving && (
        <AttendanceEditModal
          attendance={attendance}
          subtitle={[attendance.user?.name, formatDate(c.date)].filter(Boolean).join(" · ")}
          correction={c}
          onClose={() => setApproving(false)}
          onSaved={() => {
            setApproving(false);
            onSaved?.();
          }}
        />
      )}
    </div>
  );
}

export function VerificationNotes({
  corrections,
  attendance,
  role = null,
  onSaved,
}: {
  corrections: AttendanceCorrectionItem[];
  attendance: Attendance;
  /** null = hanya baca */
  role?: Role | null;
  onSaved?: () => void;
}) {
  return (
    <div className="space-y-2">
      {corrections.map((correction) => (
        <VerificationBox
          key={correction.id}
          correction={correction}
          attendance={attendance}
          role={role}
          onSaved={onSaved}
        />
      ))}
    </div>
  );
}

/** Edit langsung (attendanceId), atau menyetujui koreksi yang menunggu (correction). */
export function AttendanceEditModal({
  attendance,
  attendanceId,
  correction,
  subtitle,
  onClose,
  onSaved,
}: {
  attendance: Attendance;
  attendanceId?: string;
  correction?: Pick<
    AttendanceCorrectionItem,
    "id" | "requestedClockIn" | "requestedClockOut" | "reason" | "evidencePath"
  >;
  subtitle: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { showToast } = useToast();
  // Koreksi Telegram boleh menyimpan "9:15", sedangkan input time butuh "09:15"
  const [clockIn, setClockIn] = useState(
    (correction?.requestedClockIn ?? attendance.clockInTime)?.padStart(5, "0") ?? ""
  );
  const [clockOut, setClockOut] = useState(
    (correction?.requestedClockOut ?? attendance.clockOutTime)?.padStart(5, "0") ?? ""
  );
  const [status, setStatus] = useState(correction ? "" : attendance.status);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await hrFetchJson(CORRECTIONS_API, {
      method: correction ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        correction
          ? { id: correction.id, action: "approve", note, edit: { clockIn, clockOut, status } }
          : { attendanceId, clockIn, clockOut, status, note }
      ),
    });
    setSaving(false);
    if (!res.ok) return showToast(res.error, "error");
    showToast("Presensi diperbarui", "success");
    onSaved();
  }

  return (
    <Modal title={correction ? "Setujui perbaikan" : "Edit presensi"} subtitle={subtitle} onClose={onClose}>
        <form onSubmit={submit} className="space-y-3">
          {correction && (
            <div className="rounded-lg bg-amber-50 p-3 text-sm text-slate-700">
              <p className="italic">&ldquo;{correction.reason}&rdquo;</p>
              {correction.evidencePath && (
                <div className="mt-2">
                  <SelfieViewer src={correction.evidencePath} alt="Bukti koreksi presensi" label="Lihat bukti" />
                </div>
              )}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-semibold text-slate-500">
              Clock in
              <input type="time" value={clockIn} onChange={(e) => setClockIn(e.target.value)} className={inputClass} />
            </label>
            <label className="block text-xs font-semibold text-slate-500">
              Clock out
              <input type="time" value={clockOut} onChange={(e) => setClockOut(e.target.value)} className={inputClass} />
            </label>
          </div>
          <label className="block text-xs font-semibold text-slate-500">
            Status
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass}>
              {correction && <option value="">Otomatis (sesuai jam & shift)</option>}
              {ATTENDANCE_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-500">
            Catatan verifikasi{correction && " (opsional)"}
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={inputClass}
              rows={3}
              minLength={3}
              placeholder="Contoh: sudah datang 08:55, lupa absen, dicek via CCTV"
              required={!correction}
            />
          </label>
          <p className="text-xs text-slate-500">
            Perubahan langsung berlaku. Jam yang dikosongkan tidak diubah.
          </p>
          <button type="submit" disabled={saving} className="btn-primary w-full">
            {saving ? "Menyimpan..." : correction ? "Setujui" : "Simpan"}
          </button>
        </form>
    </Modal>
  );
}

/** Tombol karyawan untuk mengajukan perbaikan presensinya sendiri. */
export function CorrectionRequest({
  attendanceId,
  date,
  clockInTime,
}: {
  attendanceId: string;
  date: string;
  clockInTime: string | null;
}) {
  const { showToast } = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = new FormData(e.currentTarget);
    body.set("attendanceId", attendanceId);
    setSaving(true);
    const res = await hrFetchJson<{ message?: string }>("/api/attendance/corrections", { method: "POST", body });
    setSaving(false);
    if (!res.ok) return showToast(res.error, "error");
    showToast(res.data.message ?? "Pengajuan terkirim", "success");
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-lg border border-[#503200] px-3 py-1.5 text-xs font-semibold text-[#503200] hover:bg-[#fdf6e8]"
      >
        Ajukan perbaikan
      </button>
      {open && (
        <Modal title="Ajukan perbaikan absensi" subtitle={formatDate(date)} onClose={() => setOpen(false)}>
          <form onSubmit={submit} className="space-y-3">
            <label className="block text-xs font-semibold text-slate-500">
              Jam masuk yang benar (tercatat: {clockInTime ?? "-"})
              <input type="time" name="clockIn" className={inputClass} required />
            </label>
            <label className="block text-xs font-semibold text-slate-500">
              Alasan
              <textarea
                name="reason"
                className={inputClass}
                rows={3}
                minLength={3}
                maxLength={500}
                placeholder="Contoh: sudah datang, lupa absen karena langsung rapat"
                required
              />
            </label>
            <label className="block text-xs font-semibold text-slate-500">
              Foto bukti (JPG, PNG, atau WebP, maks 5 MB)
              <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" className={inputClass} required />
            </label>
            <p className="text-xs text-slate-500">Pengajuan menunggu persetujuan HRD atau Super Admin.</p>
            <button type="submit" disabled={saving} className="btn-primary w-full">
              {saving ? "Mengirim..." : "Kirim ke HRD"}
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}

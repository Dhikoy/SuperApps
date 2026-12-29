"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getApprovalFlowLabel, isAnnualLeave, leaveDayCount, leaveRangeError, needsDoctorNote } from "@/lib/leave-shared";
import { INPUT_CLASS } from "@/components/ui";
import { RichTextEditor } from "@/components/RichTextEditor";

type LeaveTypeOption = { name: string; requiresAtasan: boolean };
type Balance = { year: number; quota: number; remaining: number; days: number | null; warning: string | null };

export default function AjukanCutiPage() {
  const router = useRouter();
  const [leaveTypes, setLeaveTypes] = useState<LeaveTypeOption[]>([]);
  const [form, setForm] = useState({
    leaveType: "",
    startDate: "",
    endDate: "",
    remarks: "",
  });
  const [doctorNote, setDoctorNote] = useState<File | null>(null);
  const [viaHrd, setViaHrd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingTypes, setLoadingTypes] = useState(true);
  const [error, setError] = useState("");
  const [balance, setBalance] = useState<Balance | null>(null);

  useEffect(() => {
    fetch("/api/leave-types")
      .then(async (r) => {
        if (!r.ok) throw new Error("Gagal memuat jenis cuti");
        const data = await r.json();
        if (!Array.isArray(data)) throw new Error("Data jenis cuti tidak valid");
        return data.map((t: { name: string; requiresAtasan: boolean }) => ({
          name: t.name,
          requiresAtasan: t.requiresAtasan,
        }));
      })
      .then((types) => {
        setLeaveTypes(types);
        if (types.length > 0) {
          setForm((prev) => ({
            ...prev,
            leaveType: types.some((t) => t.name === prev.leaveType) ? prev.leaveType : types[0].name,
          }));
        }
      })
      .catch(() => setError("Gagal memuat jenis cuti. Muat ulang halaman."))
      .finally(() => setLoadingTypes(false));
  }, []);

  const annual = isAnnualLeave(form.leaveType);
  useEffect(() => {
    if (!annual) return;
    const ctrl = new AbortController();
    const params = new URLSearchParams({ start: form.startDate, end: form.endDate });
    fetch(`/api/leave/balance?${params}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then(setBalance)
      .catch(() => {});
    return () => ctrl.abort();
  }, [annual, form.startDate, form.endDate]);

  const rangeError = form.startDate && form.endDate ? leaveRangeError(form.startDate, form.endDate) : null;
  const selected = leaveTypes.find((t) => t.name === form.leaveType);
  const noteRequired = Boolean(form.startDate && form.endDate) && needsDoctorNote(form.leaveType, form.startDate, form.endDate);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    const body = new FormData();
    Object.entries(form).forEach(([key, value]) => body.append(key, value));
    if (noteRequired) {
      if (viaHrd) body.append("documentViaHrd", "true");
      else if (doctorNote) body.append("doctorNote", doctorNote);
    }
    const res = await fetch("/api/leave", { method: "POST", body });

    if (!res.ok) {
      const data = await res.json();
      setError(data.error ?? "Gagal mengajuan cuti");
      setLoading(false);
      return;
    }

    router.push("/dashboard/cuti");
    router.refresh();
  }

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Ajukan Cuti / Izin</h1>
        <p className="text-slate-500 mt-1 text-sm">
          Alur: {getApprovalFlowLabel(form.leaveType, selected?.requiresAtasan ?? true)}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Jenis</label>
          <select
            value={form.leaveType}
            onChange={(e) => setForm({ ...form, leaveType: e.target.value })}
            className={INPUT_CLASS}
            disabled={loadingTypes || leaveTypes.length === 0}
            required
          >
            {loadingTypes ? (
              <option value="">Memuat jenis cuti...</option>
            ) : leaveTypes.length === 0 ? (
              <option value="">Belum ada jenis cuti</option>
            ) : (
              leaveTypes.map((t) => (
                <option key={t.name} value={t.name}>
                  {t.name}
                </option>
              ))
            )}
          </select>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Tanggal Mulai</label>
            <input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className={INPUT_CLASS} required />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Tanggal Selesai</label>
            <input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className={INPUT_CLASS} required />
          </div>
        </div>
        {rangeError && <p className="text-sm text-red-600">{rangeError}</p>}
        {annual && balance && !rangeError && (
          <div
            role="status"
            className={`rounded-xl border p-3 text-sm ${
              balance.warning ? "border-amber-200 bg-amber-50 text-amber-800" : "border-slate-200 bg-slate-50 text-slate-600"
            }`}
          >
            <p>
              Sisa cuti tahunan {balance.year}: <strong>{balance.remaining} dari {balance.quota} hari</strong>.
              {balance.days !== null && <> Pengajuan ini memakai <strong>{balance.days} hari kerja</strong>.</>}
            </p>
            {balance.warning && (
              <p className="mt-1">{balance.warning}. Tetap bisa diajukan, atasan dan HR akan melihat catatan ini.</p>
            )}
          </div>
        )}
        {noteRequired && (
          <fieldset className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
            <legend className="px-1 text-sm font-semibold text-amber-800">Surat keterangan dokter (wajib)</legend>
            <p className="text-xs text-amber-800">
              Izin/sakit {leaveDayCount(form.startDate, form.endDate)} hari — lebih dari 3 hari wajib melampirkan surat keterangan dokter.
            </p>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="radio" name="noteMode" checked={!viaHrd} onChange={() => setViaHrd(false)} />
              Unggah sekarang (PDF/JPG/PNG, maks 8 MB)
            </label>
            {!viaHrd && (
              <input
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                onChange={(e) => setDoctorNote(e.target.files?.[0] ?? null)}
                className="block w-full text-sm"
                required
                aria-label="File surat keterangan dokter"
              />
            )}
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="radio" name="noteMode" checked={viaHrd} onChange={() => setViaHrd(true)} />
              Saya kirim langsung ke HRD
            </label>
          </fieldset>
        )}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Keterangan</label>
          <RichTextEditor
            value={form.remarks}
            onChange={(html) => setForm({ ...form, remarks: html })}
            placeholder="Alasan / keterangan cuti..."
            minHeight={100}
          />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={loading || Boolean(rangeError) || loadingTypes || leaveTypes.length === 0} className="btn-primary w-full">
          {loading ? "Mengirim..." : "Ajukan"}
        </button>
      </form>
    </div>
  );
}

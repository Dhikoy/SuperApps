"use client";

import { useEffect, useMemo, useState } from "react";
import { PageHeader, StatusBadge } from "@/components/ui";
import { useToast } from "@/components/ToastProvider";
import { hrFetchJson } from "@/lib/hr-fetch";
import { AttendanceEditModal, formatDate, formatTime, WAITING_LABEL } from "@/components/AttendanceVerification";
import { SelfieViewer } from "@/components/SelfieViewer";
import { isAttendanceVerifier } from "@/lib/attendance-verification";
import type { Role } from "@/lib/roles";
import {
  DataTablePagination,
  DataTableShell,
  DataTableToolbar,
  useDataTable,
} from "@/components/ui/DataTableControls";

type AttendanceValues = { clockInTime: string | null; clockOutTime: string | null; status: string | null };

type Correction = {
  id: string;
  date: string;
  requestedClockIn: string | null;
  requestedClockOut: string | null;
  requestedStatus: string | null;
  reviewerName: string | null;
  reviewNote: string | null;
  reason: string;
  evidencePath: string | null;
  approvalStatus: string;
  reviewedAt: string | null;
  createdAt: string;
  user: { nik: string; name: string; company: string | null; userId: string };
  attendance: { clockInTime: string | null; clockOutTime: string | null; status: string } | null;
  /** Nilai presensi saat koreksi disetujui; null bila belum/tidak disetujui */
  change: { before: AttendanceValues; after: AttendanceValues } | null;
  /** Diedit langsung HRD / Super Admin di Laporan Presensi */
  directEdit: boolean;
};

const FIELDS = [
  ["Masuk", "clockInTime"],
  ["Pulang", "clockOutTime"],
  ["Status", "status"],
] as const;

/** Nilai sebelum dan sesudah; yang belum disetujui memakai presensi saat ini + yang diminta. */
function beforeAfter(row: Correction): { before: AttendanceValues; after: AttendanceValues } {
  if (row.change) return row.change;
  const before = row.attendance ?? { clockInTime: null, clockOutTime: null, status: null };
  return {
    before,
    after: {
      clockInTime: row.requestedClockIn ?? before.clockInTime,
      clockOutTime: row.requestedClockOut ?? before.clockOutTime,
      status: row.requestedStatus ?? (row.approvalStatus === "PENDING" ? "Otomatis" : before.status),
    },
  };
}

function ChangeList({ before, after }: { before: AttendanceValues; after: AttendanceValues }) {
  return FIELDS.map(([label, key]) => (
    <div key={key} className="flex gap-2">
      <span className="w-12 text-slate-500">{label}</span>
      {before[key] === after[key] ? (
        <span className="text-slate-500">{after[key] ?? "—"}</span>
      ) : (
        <span>
          <span className="text-slate-500">{before[key] ?? "—"} → </span>
          <strong className="font-semibold text-slate-900">{after[key] ?? "—"}</strong>
        </span>
      )}
    </div>
  ));
}

export default function KoreksiAbsensiPage() {
  const { showToast } = useToast();
  const [items, setItems] = useState<Correction[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState("");
  const [role, setRole] = useState<Role | null>(null);
  const [approving, setApproving] = useState<Correction | null>(null);

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((data) => setRole(data.role ?? null))
      .catch(() => {});
  }, []);

  async function load() {
    setLoading(true);
    const q = filterStatus ? `?status=${filterStatus}` : "";
    const res = await hrFetchJson<{ items: Correction[] }>(`/api/hr/attendance-corrections${q}`);
    if (!res.ok) {
      showToast(res.error, "error");
      setItems([]);
    } else {
      setItems(res.data.items ?? []);
    }
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, [filterStatus]);

  const filterFn = useMemo(
    () => (row: Correction, q: string) => {
      return (
        row.user.name.toLowerCase().includes(q) ||
        row.user.nik.toLowerCase().includes(q) ||
        (row.user.company ?? "").toLowerCase().includes(q) ||
        row.reason.toLowerCase().includes(q) ||
        (row.reviewerName ?? "").toLowerCase().includes(q)
      );
    },
    []
  );

  const pendingCount = items.filter((c) => c.approvalStatus === "PENDING").length;
  const table = useDataTable(items, filterFn, 10);

  async function reject(id: string) {
    const res = await hrFetchJson<{ message?: string }>("/api/hr/attendance-corrections", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action: "reject" }),
    });
    if (!res.ok) {
      showToast(res.error, "error");
      return;
    }
    showToast(res.data.message ?? "Tersimpan", "success");
    load();
  }

  return (
    <div className="space-y-6 p-6 sm:p-8 max-w-6xl">
      <PageHeader
        title="Koreksi Absensi"
        subtitle="Pengajuan karyawan dan hasil edit HRD / Super Admin dari Laporan Presensi, lengkap dengan perubahannya"
        badge={`${pendingCount} pending · ${items.length} data`}
      />

      <DataTableShell>
        <DataTableToolbar
          search={table.search}
          onSearchChange={table.setSearch}
          searchPlaceholder="Cari nama, NIK, alasan, pengedit..."
          pageSize={table.pageSize}
          onPageSizeChange={table.setPageSize}
          filters={
            <select
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value);
                table.setPage(1);
              }}
              className="rounded border border-slate-300 px-2 py-1 text-slate-700"
            >
              <option value="">Semua</option>
              <option value="PENDING">Pending</option>
              <option value="APPROVED">Disetujui</option>
              <option value="REJECTED">Ditolak</option>
            </select>
          }
        />

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase text-slate-500">
                <th className="px-4 py-2.5 font-semibold">Karyawan</th>
                <th className="px-4 py-2.5 font-semibold">Tanggal</th>
                <th className="px-4 py-2.5 font-semibold">Perubahan</th>
                <th className="px-4 py-2.5 font-semibold">Alasan</th>
                <th className="px-4 py-2.5 font-semibold min-w-[200px]">Status</th>
                <th className="px-4 py-2.5 font-semibold w-28"></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Memuat...
                  </td>
                </tr>
              ) : table.pageRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Tidak ada data
                  </td>
                </tr>
              ) : (
                table.pageRows.map((row, i) => (
                  <tr key={row.id} className={i % 2 === 0 ? "bg-white" : "bg-slate-50/80"}>
                    <td className="px-4 py-2.5 border-t border-slate-100">
                      <p className="font-medium">{row.user.name}</p>
                      <p className="text-xs text-slate-500">
                        {row.user.company ?? "—"} · {row.user.nik}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 border-t border-slate-100 whitespace-nowrap">
                      {formatDate(row.date)}
                    </td>
                    <td className="px-4 py-2.5 border-t border-slate-100 text-xs whitespace-nowrap">
                      <ChangeList {...beforeAfter(row)} />
                    </td>
                    <td className="px-4 py-2.5 border-t border-slate-100 min-w-[200px] max-w-[280px]">
                      <p className="text-xs text-slate-500">
                        {row.directEdit ? "Edit langsung" : "Pengajuan karyawan"}
                      </p>
                      <p>{row.reason}</p>
                      {row.evidencePath && (
                        <SelfieViewer src={row.evidencePath} alt="Bukti koreksi presensi" size="sm" label="Lihat bukti" />
                      )}
                    </td>
                    <td className="px-4 py-2.5 border-t border-slate-100">
                      {row.approvalStatus === "PENDING" ? (
                        <span className="text-xs font-semibold text-amber-700">
                          {WAITING_LABEL}
                        </span>
                      ) : (
                        <StatusBadge status={row.approvalStatus} />
                      )}
                      <div className="mt-1 text-xs text-slate-500">
                        {row.reviewerName && <p>oleh {row.reviewerName}</p>}
                        {row.reviewedAt && <p>{formatTime(row.reviewedAt)}</p>}
                        {row.reviewNote && <p className="italic">&ldquo;{row.reviewNote}&rdquo;</p>}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 border-t border-slate-100 space-x-2 whitespace-nowrap">
                      {row.approvalStatus === "PENDING" && role && isAttendanceVerifier(role) && (
                        <>
                          <button
                            type="button"
                            onClick={() => setApproving(row)}
                            className="text-xs text-emerald-600 font-medium"
                          >
                            Setujui
                          </button>
                          <button
                            type="button"
                            onClick={() => reject(row.id)}
                            className="text-xs text-red-600 font-medium"
                          >
                            Tolak
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <DataTablePagination
          rangeStart={table.rangeStart}
          rangeEnd={table.rangeEnd}
          totalItems={table.totalItems}
          currentPage={table.currentPage}
          totalPages={table.totalPages}
          onPageChange={table.setPage}
        />
      </DataTableShell>

      {approving && (
        <AttendanceEditModal
          key={approving.id}
          attendance={approving.attendance ?? { clockInTime: null, clockOutTime: null, status: "ALPHA" }}
          subtitle={`${approving.user.name} · ${new Date(approving.date).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" })}`}
          correction={approving}
          onClose={() => setApproving(null)}
          onSaved={() => {
            setApproving(null);
            load();
          }}
        />
      )}
    </div>
  );
}

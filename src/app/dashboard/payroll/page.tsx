"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { getPeriodForDate, getPeriodShortLabel, MONTHS_ID } from "@/lib/period";
import { formatRupiah, formatWorkDays } from "@/lib/payroll-policy";
import { CompanySelect } from "@/components/CompanySelect";
import { PayrollStatusBadge } from "@/components/PayrollStatusBadge";
import { AccountSelect } from "@/components/accounting/AccountSelect";
import { DEFAULT_ACCOUNTS } from "@/lib/accounting/constants";
import { RupiahInput } from "@/components/RupiahInput";
import { SearchInput } from "@/components/SearchableList";
import { matchesSearch } from "@/lib/search-match";

type Deduction = { key: string; label: string; amount: number; waived: boolean; detail: string | null };

type PayrollItem = {
  nik: string;
  name: string;
  userId: string;
  company: string | null;
  gajiPokok: number;
  salaryHistory: { gajiPokok: number; effectiveFrom: string }[];
  policy: { company: string; standardWorkDays: number; calculationMode: string } | null;
  overtime: { totalHours: number; tunjanganLembur: number };
  totalGaji: number;
  penalty: { warning: string | null };
  adjustment: { allowance: number; mealAllowance: number; deduction: number; note: string | null };
  /** Uang makan BMCG otomatis */
  meal: { bmcg: boolean; days: number; auto: number; manual: boolean };
  bmcgMeal: boolean;
  standardWorkDays: number;
  workDays: { auto: number; used: number; manual: boolean; paidOff: number };
  absence: { days: number; dailyRate: number; exempt: boolean; dates: { date: string; status: string }[] };
  /** Ditandai HR bebas absen di Master Karyawan (otomatis tidak dipotong) */
  attendanceExempt?: boolean;
  extraPay: number;
  adminFee: number;
  grossPay: number;
  deductions: Deduction[];
  totalDeductions: number;
  approval: { status: "PENDING" | "APPROVED" | "CHANGED"; by: string | null; at: string | null };
  leaves: { leaveType: string; start: string; end: string; doctorNote: "uploaded" | "via-hrd" | null }[];
};

const EMPTY_TOTALS = { grossPay: 0, totalDeductions: 0, totalGaji: 0, approved: 0, needsApproval: 0 };

type Employee = { nik: string; name: string; company: string | null };

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short" });

export default function PayrollPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [company, setCompany] = useState("");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<PayrollItem[]>([]);
  const [totals, setTotals] = useState(EMPTY_TOTALS);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [adjForm, setAdjForm] = useState({ allowance: "", mealAllowance: "", deduction: "", note: "", workDays: "" });
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [penaltyWarnings, setPenaltyWarnings] = useState<string[]>([]);
  const [periodLabel, setPeriodLabel] = useState("");
  const [loading, setLoading] = useState(false);
  const [salaryForm, setSalaryForm] = useState({ userId: "", gajiPokok: "" });
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [postMsg, setPostMsg] = useState("");
  const [postCashAccount, setPostCashAccount] = useState<string>(DEFAULT_ACCOUNTS.cash);

  useEffect(() => {
    fetch("/api/users")
      .then((r) => r.json())
      .then(setEmployees)
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ year: String(year), month: String(month) });
    if (company) params.set("company", company);

    fetch(`/api/payroll?${params}`)
      .then((r) => r.json())
      .then((data) => {
        setItems(data.items ?? []);
        setTotals({ ...EMPTY_TOTALS, ...(data.totals ?? {}) });
        setPenaltyWarnings(Array.isArray(data.penaltyWarnings) ? data.penaltyWarnings : []);
        setPeriodLabel(data.periodLabel ?? "");
      })
      .finally(() => setLoading(false));
  }, [year, month, company, reloadKey]);

  function openDetail(item: PayrollItem) {
    setExpanded(item.nik);
    setActionError("");
    setAdjForm({
      allowance: item.adjustment.allowance ? String(item.adjustment.allowance) : "",
      mealAllowance: item.meal.manual ? String(item.adjustment.mealAllowance) : "",
      deduction: item.adjustment.deduction ? String(item.adjustment.deduction) : "",
      note: item.adjustment.note ?? "",
      workDays: item.workDays.manual ? String(item.workDays.used) : "",
    });
  }

  /** Kirim perubahan lalu hitung ulang payroll. */
  async function send(url: string, method: string, body: object) {
    setBusy(true);
    setActionError("");
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year, month, ...body }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionError(data.error ?? "Gagal menyimpan");
        return false;
      }
      setReloadKey((k) => k + 1);
      return true;
    } finally {
      setBusy(false);
    }
  }

  const saveAdjustment = (nik: string) =>
    send("/api/payroll/adjustments", "PUT", {
      userId: nik,
      allowance: adjForm.allowance,
      mealAllowance: adjForm.mealAllowance,
      deduction: adjForm.deduction,
      note: adjForm.note,
      workDaysOverride: adjForm.workDays === "" ? null : adjForm.workDays,
    });

  const toggleWaived = (item: PayrollItem, key: string) => {
    const waived = item.deductions.filter((d) => d.waived).map((d) => d.key);
    return send("/api/payroll/adjustments", "PUT", {
      userId: item.nik,
      waived: waived.includes(key) ? waived.filter((k) => k !== key) : [...waived, key],
    });
  };

  const approve = (userIds: string[], approve = true) => send("/api/payroll/approve", "POST", { userIds, approve });

  async function handleSetSalary(e: React.FormEvent) {
    e.preventDefault();
    setPostMsg("");
    const res = await fetch("/api/payroll/salary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: salaryForm.userId,
        gajiPokok: Number(salaryForm.gajiPokok),
        year,
        month,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setPostMsg(data.message ?? data.error ?? "Gagal menyimpan gaji pokok");
    if (res.ok) {
      setSalaryForm({ userId: "", gajiPokok: "" });
      setReloadKey((k) => k + 1);
    }
  }

  async function handlePostPayroll() {
    const res = await fetch("/api/payroll/post", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ year, month, company: company || "ALL", cashAccount: postCashAccount }),
    });
    const data = await res.json();
    setPostMsg(data.message ?? data.error ?? "");
  }

  // Ambil dari items terbaru supaya popup ikut ter-update setelah simpan
  const detailItem = items.find((i) => i.nik === expanded) ?? null;
  const shownItems = items.filter((i) => matchesSearch(`${i.name} ${i.nik} ${i.company ?? ""}`, query));
  const pendingIds = shownItems.filter((i) => i.gajiPokok > 0 && i.approval.status !== "APPROVED").map((i) => i.nik);

  return (
    <div className="p-8">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Payroll Presensi</h1>
          <p className="text-slate-500 mt-1">
            Preview gaji sebelum & sesudah potongan — HR cek, tandai potongan yang tidak valid, lalu setujui. Periode cut-off 26 s/d 25.
          </p>
          {periodLabel && <p className="text-sm text-orange-600 mt-1 font-medium">{periodLabel}</p>}
          {postMsg && <p className="text-sm text-blue-600 mt-1">{postMsg}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(["xlsx", "pdf"] as const).map((format) => (
            <button
              key={format}
              type="button"
              onClick={() => {
                const params = new URLSearchParams({ year: String(year), month: String(month), format });
                if (company) params.set("company", company);
                window.open(`/api/payroll/export?${params}`, "_blank");
              }}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium hover:bg-slate-50"
            >
              Export {format === "xlsx" ? "Excel" : "PDF"}
            </button>
          ))}
          <AccountSelect
            value={postCashAccount}
            onChange={setPostCashAccount}
            cashOnly
            className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
          />
          <button
            onClick={handlePostPayroll}
            disabled={pendingIds.length > 0}
            title={pendingIds.length ? "Setujui semua karyawan dulu" : "BPJS karyawan & PPh 21 ikut dipotong sesuai preview"}
            className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Posting ke Keuangan
          </button>
        </div>
      </div>

      <div className="mb-6 flex flex-wrap gap-4 rounded-xl bg-white p-4 shadow-sm border border-slate-100">
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Periode</label>
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {MONTHS_ID.map((m, i) => (
              <option key={m} value={i + 1}>{m}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Tahun</label>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {[2025, 2026, 2027].map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Perusahaan</label>
          <CompanySelect
            value={company}
            onChange={setCompany}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            includeAll
            allLabel="Semua"
          />
        </div>
      </div>

      {penaltyWarnings.length > 0 && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-semibold">Potongan penalti belum masuk payroll</p>
          <ul className="mt-1 list-disc pl-5">
            {penaltyWarnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white p-4 border border-slate-100 shadow-sm">
          <p className="text-xs text-slate-500">Sebelum Potongan</p>
          <p className="text-lg font-bold text-slate-900">{formatRupiah(totals.grossPay)}</p>
        </div>
        <div className="rounded-xl bg-white p-4 border border-slate-100 shadow-sm">
          <p className="text-xs text-slate-500">Total Potongan</p>
          <p className="text-lg font-bold text-red-600">−{formatRupiah(totals.totalDeductions)}</p>
        </div>
        <div className="rounded-xl bg-white p-4 border border-slate-100 shadow-sm">
          <p className="text-xs text-slate-500">Setelah Potongan (diterima)</p>
          <p className="text-lg font-bold text-blue-600">{formatRupiah(totals.totalGaji)}</p>
        </div>
        <div className="rounded-xl bg-white p-4 border border-slate-100 shadow-sm">
          <p className="text-xs text-slate-500">Disetujui HR</p>
          <p className="text-lg font-bold text-emerald-600">
            {totals.approved} / {totals.needsApproval} karyawan
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSetSalary}
        className="mb-6 flex flex-wrap gap-3 items-end rounded-xl bg-white p-4 shadow-sm border border-slate-100"
      >
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Set Gaji Pokok</label>
          <select
            value={salaryForm.userId}
            onChange={(e) => setSalaryForm({ ...salaryForm, userId: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm min-w-[200px]"
            required
          >
            <option value="">Pilih karyawan</option>
            {employees.map((e) => (
              <option key={e.nik} value={e.nik}>{e.name} ({e.company ?? "-"})</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Gaji Pokok</label>
          <RupiahInput
            aria-label="Gaji pokok"
            value={salaryForm.gajiPokok}
            onChange={(v) => setSalaryForm({ ...salaryForm, gajiPokok: v })}
            className="w-44"
            required
          />
        </div>
        <button type="submit" className="rounded-lg bg-[#1a2332] px-4 py-2 text-sm font-medium text-white">
          Simpan
        </button>
        <p className="basis-full text-xs text-slate-500">
          Berlaku mulai <strong className="font-semibold text-slate-700">{getPeriodShortLabel(year, month)}</strong> dan seterusnya.
          Periode sebelumnya tetap memakai gaji lama. Untuk bulan lain, ganti periodenya di atas dulu.
        </p>
      </form>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-500">Klik nama karyawan untuk melihat rincian potongan dan menandai yang tidak valid.</p>
        <button
          type="button"
          disabled={busy || pendingIds.length === 0}
          onClick={() => {
            if (confirm(`Setujui payroll ${pendingIds.length} karyawan yang tampil?`)) void approve(pendingIds);
          }}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          Setujui semua yang tampil ({pendingIds.length})
        </button>
      </div>
      {detailItem && (
        <Modal
          size="xl"
          title={detailItem.name}
          subtitle={`NIK ${detailItem.nik} · ${detailItem.company ?? "-"} · ${periodLabel}`}
          onClose={() => setExpanded(null)}
        >
          <PayrollDetail
            item={detailItem}
            periodLabel={periodLabel}
            busy={busy}
            error={actionError}
            adjForm={adjForm}
            setAdjForm={setAdjForm}
            onSave={() => saveAdjustment(detailItem.nik)}
            onToggleWaived={(key) => toggleWaived(detailItem, key)}
            onExempt={(exempt) => send("/api/payroll/exempt", "PATCH", { userId: detailItem.nik, exempt })}
            onApprove={(ok) => approve([detailItem.nik], ok)}
          />
        </Modal>
      )}
      {actionError && !expanded && <p className="mb-3 text-sm text-red-600">{actionError}</p>}

      {loading && items.length === 0 ? (
        <p className="text-slate-500 text-sm">Menghitung payroll...</p>
      ) : (
        <>
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Cari nama karyawan, NIK, atau PT…"
          status={query.trim() ? `${shownItems.length} dari ${items.length} ditemukan` : undefined}
        />
        <div className="rounded-xl bg-white shadow-sm border border-slate-100 overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-5 py-3 font-medium">Karyawan</th>
                <th className="px-5 py-3 font-medium">Hari Masuk</th>
                <th className="px-5 py-3 font-medium text-right">Sebelum Potongan</th>
                <th className="px-5 py-3 font-medium text-right">Potongan</th>
                <th className="px-5 py-3 font-medium text-right">Setelah Potongan</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shownItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-slate-500">
                    {items.length === 0 ? "Tidak ada data payroll" : `Tidak ada hasil untuk "${query.trim()}"`}
                  </td>
                </tr>
              ) : (
                shownItems.map((item) => (
                    <tr key={item.nik} onClick={() => openDetail(item)} className="cursor-pointer hover:bg-orange-50/60">
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-900 underline decoration-slate-300 underline-offset-2">{item.name}</p>
                        <p className="text-xs text-slate-500">
                          {item.company ?? "-"}
                          {item.attendanceExempt ? (
                            <span className="ml-1 text-violet-700">· bebas absen</span>
                          ) : (
                            item.absence.exempt && <span className="ml-1 text-sky-700">· tidak dipotong absen</span>
                          )}
                          {item.meal.bmcg && <span className="ml-1 text-emerald-700">· makan BMCG</span>}
                        </p>
                      </td>
                      <td className="px-5 py-3">
                        {item.standardWorkDays ? (
                          <>
                            {formatWorkDays(item.workDays, item.standardWorkDays)}
                            {item.workDays.manual && (
                              <span className="ml-1 rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 ring-1 ring-sky-200">manual</span>
                            )}
                          </>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">{item.gajiPokok > 0 ? formatRupiah(item.grossPay) : "-"}</td>
                      <td className="px-5 py-3 text-right text-red-700">
                        {item.totalDeductions ? `−${formatRupiah(item.totalDeductions)}` : "-"}
                      </td>
                      <td className="px-5 py-3 text-right font-bold text-blue-600">{formatRupiah(item.totalGaji)}</td>
                      <td className="px-5 py-3"><PayrollStatusBadge item={item} /></td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDetail(item);
                          }}
                          className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-medium text-orange-700 hover:bg-orange-100"
                        >
                          Detail
                        </button>
                      </td>
                    </tr>

                ))
              )}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
}

type AdjForm = { allowance: string; mealAllowance: string; deduction: string; note: string; workDays: string };

function PayrollDetail({
  item,
  periodLabel,
  busy,
  error,
  adjForm,
  setAdjForm,
  onSave,
  onToggleWaived,
  onExempt,
  onApprove,
}: {
  item: PayrollItem;
  periodLabel: string;
  busy: boolean;
  error: string;
  adjForm: AdjForm;
  setAdjForm: (f: AdjForm) => void;
  onSave: () => void;
  onToggleWaived: (key: string) => void;
  onExempt: (exempt: boolean) => void;
  onApprove: (approve: boolean) => void;
}) {
  const income: [string, number][] = [
    ["Gaji pokok", item.gajiPokok],
    ["Upah hari lebih", item.extraPay],
    [`Lembur (${item.overtime.totalHours} jam)`, item.overtime.tunjanganLembur],
    ["Insentif / tunjangan", item.adjustment.allowance],
    [
      item.meal.bmcg && !item.meal.manual ? `Uang makan BMCG (${item.meal.days} dari 26 hari)` : "Uang makan",
      item.adjustment.mealAllowance,
    ],
    ["Biaya admin transfer (ditanggung perusahaan)", item.adminFee],
  ];

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="mb-2 text-sm font-semibold text-slate-800">Pendapatan</h3>
        <div className="space-y-1 text-sm">
          {income
            .filter(([label, amount]) => amount || label === "Gaji pokok")
            .map(([label, amount]) => (
              <div key={label} className="flex justify-between gap-3">
                <span className="text-slate-600">{label}</span>
                <span>{formatRupiah(amount)}</span>
              </div>
            ))}
          <div className="flex justify-between border-t pt-1 font-semibold">
            <span>Sebelum potongan</span>
            <span>{formatRupiah(item.grossPay)}</span>
          </div>
          {item.salaryHistory.length > 1 && (
            <div className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <p className="mb-1 font-semibold text-slate-700">Riwayat gaji pokok</p>
              {item.salaryHistory.map((s, i) => {
                const from = getPeriodForDate(new Date(s.effectiveFrom));
                const isFirst = i === item.salaryHistory.length - 1;
                return (
                  <div key={s.effectiveFrom} className="flex justify-between gap-3">
                    <span>{isFirst ? "Gaji awal" : `Mulai ${getPeriodShortLabel(from.year, from.month)}`}</span>
                    <span>{formatRupiah(s.gajiPokok)}</span>
                  </div>
                );
              })}
            </div>
          )}
          {!item.policy && (
            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
              Karyawan ini belum punya PT, jadi gajinya belum bisa dihitung. Isi PT-nya di Master Karyawan.
            </p>
          )}
          {item.bmcgMeal !== item.meal.bmcg && item.approval.status !== "PENDING" && (
            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
              Tanda uang makan BMCG diganti setelah payroll ini disetujui. Batalkan persetujuan supaya ikut dihitung.
            </p>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="mb-2 text-sm font-semibold text-slate-800">Potongan</h3>
        {item.deductions.length === 0 ? (
          <p className="text-sm text-slate-500">Tidak ada potongan.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {item.deductions.map((d) => (
              <li key={d.key} className={`rounded-lg border p-2 ${d.waived ? "border-slate-200 bg-slate-50" : "border-red-100 bg-red-50/40"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className={d.waived ? "text-slate-400 line-through" : "font-medium text-slate-800"}>{d.label}</p>
                    {d.detail && <p className="text-xs text-slate-500">{d.detail}</p>}
                  </div>
                  <span className={d.waived ? "text-slate-400 line-through" : "font-medium text-red-700"}>−{formatRupiah(d.amount)}</span>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onToggleWaived(d.key)}
                  className={`mt-1 rounded-md px-2 py-0.5 text-xs font-medium ring-1 disabled:opacity-50 ${
                    d.waived ? "bg-white text-emerald-700 ring-emerald-200 hover:bg-emerald-50" : "bg-white text-slate-600 ring-slate-300 hover:bg-slate-50"
                  }`}
                >
                  {d.waived ? "Tidak valid — klik untuk potong lagi" : "Valid — klik jika tidak valid"}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-2 flex justify-between border-t pt-1 text-sm font-semibold">
          <span>Setelah potongan</span>
          <span className="text-blue-600">{formatRupiah(item.totalGaji)}</span>
        </div>

        {(item.absence.dates.length > 0 || item.leaves.length > 0) && (
          <div className="mt-3 text-xs text-slate-600">
            {item.absence.dates.length > 0 && (
              <p>
                <span className="font-medium">Tercatat tidak hadir:</span>{" "}
                {item.absence.dates.map((d) => `${fmtDate(d.date)} (${d.status})`).join(", ")}
              </p>
            )}
            {item.leaves.map((l) => (
              <p key={l.start + l.leaveType}>
                <span className="font-medium">{l.leaveType}</span> {fmtDate(l.start)}–{fmtDate(l.end)}
                {l.doctorNote === "uploaded" && " · surat dokter diunggah"}
                {l.doctorNote === "via-hrd" && " · surat dokter via HRD"}
              </p>
            ))}
          </div>
        )}

        {item.attendanceExempt ? (
          <p className="mt-3 rounded-lg bg-violet-50 px-3 py-2 text-xs text-violet-800 ring-1 ring-violet-200">
            Karyawan ini <strong>bebas absen</strong> (diatur di Master Karyawan), jadi otomatis tidak dipotong karena tidak masuk.
          </p>
        ) : (
          <label className="mt-3 flex items-start gap-2 text-xs text-slate-700">
            <input type="checkbox" checked={item.absence.exempt} disabled={busy} onChange={(e) => onExempt(e.target.checked)} className="mt-0.5" />
            <span>
              Karyawan ini <strong>tidak dipotong</strong> karena tidak masuk (lembur tidak tercatat, jam kerja beda, dll). Berlaku untuk semua periode.
            </span>
          </label>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="mb-2 text-sm font-semibold text-slate-800">Koreksi HR — {periodLabel}</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSave();
          }}
          className="grid grid-cols-2 gap-2 text-sm"
        >
          <label className="col-span-2">
            <span className="block text-xs text-slate-500">
              Hari masuk (otomatis dari presensi: {item.workDays.auto} dari {item.standardWorkDays}) — kosongkan untuk otomatis
            </span>
            <input
              type="number"
              min={0}
              max={item.policy?.standardWorkDays ?? 26}
              value={adjForm.workDays}
              placeholder={String(item.workDays.auto)}
              onChange={(e) => setAdjForm({ ...adjForm, workDays: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </label>
          {([
            ["allowance", "Insentif / tunjangan"],
            ["mealAllowance", "Uang makan"],
            ["deduction", "Potongan lain / kasbon"],
          ] as const).map(([key, label]) => (
            <label key={key} className={key === "deduction" ? "col-span-2" : ""}>
              <span className="block text-xs text-slate-500">{label}</span>
              <RupiahInput
                aria-label={label}
                value={adjForm[key]}
                onChange={(v) => setAdjForm({ ...adjForm, [key]: v })}
                className="mt-1"
              />
              {key === "mealAllowance" && item.meal.bmcg && (
                <span className="mt-1 block text-[11px] text-emerald-700">
                  Kosongkan untuk otomatis BMCG: {formatRupiah(item.meal.auto)}
                </span>
              )}
            </label>
          ))}
          <label className="col-span-2">
            <span className="block text-xs text-slate-500">Keterangan</span>
            <input
              type="text"
              value={adjForm.note}
              onChange={(e) => setAdjForm({ ...adjForm, note: e.target.value })}
              placeholder="Contoh: cicilan kasbon 2/5, insentif proyek"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </label>
          <button type="submit" disabled={busy} className="col-span-2 rounded-lg bg-[#1a2332] px-4 py-2 font-medium text-white disabled:opacity-50">
            Simpan koreksi
          </button>
        </form>

        {item.gajiPokok > 0 && (
          <div className="mt-4 border-t pt-3">
            <div className="mb-2 flex items-center gap-2 text-xs text-slate-600">
              <PayrollStatusBadge item={item} />
              {item.approval.by && item.approval.at && (
                <span>oleh {item.approval.by}, {new Date(item.approval.at).toLocaleString("id-ID")}</span>
              )}
            </div>
            {item.approval.status !== "PENDING" && (
              <button type="button" disabled={busy} onClick={() => onApprove(false)} className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50">
                Batalkan persetujuan
              </button>
            )}
            {item.approval.status !== "APPROVED" && (
              <button type="button" disabled={busy} onClick={() => onApprove(true)} className="mt-2 w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50">
                Setujui {formatRupiah(item.totalGaji)}
              </button>
            )}
          </div>
        )}
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      </section>
    </div>
  );
}

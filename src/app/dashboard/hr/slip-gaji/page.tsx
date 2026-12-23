"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/ui";
import { Modal } from "@/components/ui/Modal";
import { MONTHS_ID } from "@/lib/period";
import { formatRupiah, formatWorkDays } from "@/lib/payroll-policy";
import { SlipAdjustmentRows } from "@/components/SlipAdjustmentRows";
import { useToast } from "@/components/ToastProvider";
import { hrFetchJson } from "@/lib/hr-fetch";
import { SearchableList } from "@/components/SearchableList";
import { Avatar } from "@/components/Avatar";
import { PayrollStatusBadge } from "@/components/PayrollStatusBadge";

type PayrollItem = {
  nik: string;
  name: string;
  userId: string;
  company: string | null;
  avatarUrl: string | null;
  gajiPokok: number;
  attendance: { hariKerjaAktual: number };
  overtime: { tunjanganLembur: number };
  gajiPeriod: number;
  adminFee: number;
  extraPay: number;
  standardWorkDays: number;
  workDays: { used: number; paidOff: number };
  deductions: { key: string; label: string; amount: number; waived: boolean }[];
  totalDeductions: number;
  approval: { status: "PENDING" | "APPROVED" | "CHANGED"; by: string | null };
  totalGaji: number;
  penalty?: { slipLabel: string | null; warning: string | null; amount: number };
  adjustment?: { allowance: number; mealAllowance: number; deduction: number; note: string | null };
};

/** Warna tetap per PT, supaya kartu mudah dikenali; PT baru memakai DEFAULT_TONE. */
const PT_TONES: Record<string, { border: string; header: string; solid: string }> = {
  BCI: { border: "border-l-[#f7c200]", header: "bg-amber-50", solid: "bg-[#f7c200] text-[#503200]" },
  MKTECH: { border: "border-l-sky-500", header: "bg-sky-50", solid: "bg-sky-700 text-white" },
  MNT: { border: "border-l-purple-500", header: "bg-purple-50", solid: "bg-purple-700 text-white" },
  DPI: { border: "border-l-rose-500", header: "bg-rose-50", solid: "bg-rose-700 text-white" },
  LBB: { border: "border-l-orange-500", header: "bg-orange-50", solid: "bg-orange-700 text-white" },
  PIC: { border: "border-l-teal-500", header: "bg-teal-50", solid: "bg-teal-700 text-white" },
};
const DEFAULT_TONE = { border: "border-l-indigo-500", header: "bg-indigo-50", solid: "bg-indigo-700 text-white" };

function SlipCard({ item, onClick }: { item: PayrollItem; onClick: () => void }) {
  const tone = PT_TONES[item.company ?? ""] ?? DEFAULT_TONE;
  return (
    <button
      type="button"
      data-search-row
      onClick={onClick}
      className={`overflow-hidden rounded-2xl border border-l-4 border-slate-200 bg-white text-left shadow-sm transition-shadow hover:shadow-md ${tone.border}`}
    >
      <div className={`flex items-center gap-3 px-4 py-3 ${tone.header}`}>
        <Avatar
          name={item.name}
          src={item.avatarUrl}
          className={`h-10 w-10 shrink-0 rounded-full text-sm font-bold ${tone.solid}`}
        />
        <div className="min-w-0 flex-1">
          <p className="break-words font-semibold leading-snug text-slate-900">{item.name}</p>
          <p className="text-xs text-slate-600">NIK {item.nik}</p>
        </div>
        <span className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-bold ${tone.solid}`}>{item.company ?? "Tanpa PT"}</span>
      </div>
      <div className="space-y-2 px-4 py-3">
        <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
          <div>
            <p className="text-xs text-slate-500">Diterima</p>
            <p className="text-xl font-bold tabular-nums text-slate-900">{formatRupiah(item.totalGaji)}</p>
          </div>
          <PayrollStatusBadge item={item} />
        </div>
        <div className="flex flex-wrap justify-between gap-x-3 border-t border-slate-100 pt-2 text-xs text-slate-600">
          <span>Masuk {formatWorkDays(item.workDays, item.standardWorkDays)}</span>
          {item.totalDeductions > 0 && (
            <span>
              Potongan <span className="font-semibold tabular-nums text-red-700">−{formatRupiah(item.totalDeductions)}</span>
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

export default function SlipGajiPage() {
  const { showToast } = useToast();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [items, setItems] = useState<PayrollItem[]>([]);
  const [periodLabel, setPeriodLabel] = useState("");
  const [selected, setSelected] = useState<PayrollItem | null>(null);

  useEffect(() => {
    const params = new URLSearchParams({ year: String(year), month: String(month) });
    void hrFetchJson<{ items: PayrollItem[]; periodLabel: string }>(`/api/payroll?${params}`).then((res) => {
      if (!res.ok) {
        showToast(res.error, "error");
        return;
      }
      setItems(res.data.items ?? []);
      setPeriodLabel(res.data.periodLabel ?? "");
    });
  }, [year, month, showToast]);

  function printSlip() {
    window.print();
  }

  return (
    <div className="max-w-4xl space-y-6 sm:p-8">
      <PageHeader title="Slip Gaji" subtitle="Slip gaji per karyawan per periode" />

      <div className="flex flex-wrap gap-3 print:hidden">
        <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="input-field w-auto">
          {MONTHS_ID.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
        <input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} className="input-field w-28" />
      </div>

      <p className="text-sm text-slate-500 print:hidden">Periode: {periodLabel} — klik nama karyawan untuk melihat slip</p>

      <SearchableList placeholder="Cari nama karyawan, NIK, atau PT…" className="print:hidden">
      <div className="grid sm:grid-cols-2 gap-3">
        {items.map((item) => (
          <SlipCard key={item.nik} item={item} onClick={() => setSelected(item)} />
        ))}
      </div>
      </SearchableList>

      {selected && (
        <Modal title={selected.name} subtitle={`Slip gaji · ${periodLabel}`} onClose={() => setSelected(null)}>
        <div className="print-area rounded-xl border bg-white p-6" id="slip-gaji">
          <div className="text-center border-b pb-4 mb-4">
            <h2 className="text-lg font-bold">SLIP GAJI</h2>
            <p className="text-sm text-slate-500">BCI Group — {periodLabel}</p>
          </div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span>Nama</span><strong>{selected.name}</strong></div>
            <div className="flex justify-between"><span>NIK</span><span>{selected.nik}</span></div>
            <div className="flex justify-between"><span>Perusahaan</span><span>{selected.company}</span></div>
            <div className="flex justify-between"><span>Hari Masuk</span><span>{formatWorkDays(selected.workDays, selected.standardWorkDays)}</span></div>
            <hr className="my-3" />
            <div className="flex justify-between"><span>Gaji Pokok</span><span>{formatRupiah(selected.gajiPokok)}</span></div>
            <div className="flex justify-between"><span>Tunjangan Lembur</span><span>{formatRupiah(selected.overtime.tunjanganLembur)}</span></div>
            <SlipAdjustmentRows adjustment={selected.adjustment} adminFee={selected.adminFee} extraPay={selected.extraPay} deductions={selected.deductions} />
            {selected.penalty?.slipLabel && (
              <p className="text-right text-xs text-slate-500">{selected.penalty.slipLabel}</p>
            )}
            {selected.penalty?.warning && (
              <p className="text-amber-700">{selected.penalty.warning}</p>
            )}
            <hr className="my-3" />
            <div className="flex justify-between text-base font-bold"><span>Total Diterima</span><span className="text-emerald-700">{formatRupiah(selected.totalGaji)}</span></div>
          </div>
          <button onClick={printSlip} className="btn-primary w-full mt-6 print:hidden">Cetak Slip</button>
        </div>
        </Modal>
      )}
    </div>
  );
}

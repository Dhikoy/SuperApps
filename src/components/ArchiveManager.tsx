"use client";

import { useEffect, useMemo, useState } from "react";
import { INPUT_CLASS, PageHeader } from "@/components/ui";
import { Modal } from "@/components/ui/Modal";
import { ARCHIVE_CATEGORIES } from "@/lib/archive";

type ArchiveDoc = {
  id: string;
  docNumber: string;
  category: string;
  company: string;
  title: string;
  docDate: string;
  notes: string | null;
  fileName: string | null;
  fileOriginalName: string | null;
  signedFileName: string | null;
  signedOriginalName: string | null;
  signedAt: string | null;
  createdByName: string;
  createdAt: string;
};

type Company = { code: string; name: string };

const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx";
const categoryLabel = (code: string) => ARCHIVE_CATEGORIES[code] ?? code;
const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
const todayInput = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
const fileUrl = (id: string, kind: "original" | "signed", inline = false) =>
  `/api/archive/${id}/file?kind=${kind}${inline ? "&inline=1" : ""}`;
const canPreview = (name: string | null) => Boolean(name && /\.(pdf|jpg|png|webp)$/.test(name));

function TtdBadge({ doc }: { doc: ArchiveDoc }) {
  if (doc.signedFileName)
    return <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">Sudah TTD</span>;
  if (doc.fileName)
    return <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-200">Belum TTD</span>;
  return <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500 ring-1 ring-slate-200">Belum ada file</span>;
}

export function ArchiveManager() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [items, setItems] = useState<ArchiveDoc[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [filter, setFilter] = useState({ q: "", company: "", category: "", status: "" });
  const [showAdd, setShowAdd] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/companies")
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setCompanies(Array.isArray(d) ? d.map((c: Company) => ({ code: c.code, name: c.name || c.code })) : []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/archive?year=${year}`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        setItems(Array.isArray(d.items) ? d.items : []);
        setCanManage(Boolean(d.canManage));
      })
      .catch(() => !cancelled && setItems([]))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [year, reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);

  const filtered = useMemo(() => {
    const q = filter.q.trim().toLowerCase();
    return items.filter(
      (d) =>
        (!filter.company || d.company === filter.company) &&
        (!filter.category || d.category === filter.category) &&
        (!filter.status ||
          (filter.status === "signed" ? d.signedFileName : filter.status === "unsigned" ? d.fileName && !d.signedFileName : !d.fileName)) &&
        (!q || d.docNumber.toLowerCase().includes(q) || d.title.toLowerCase().includes(q) || (d.notes ?? "").toLowerCase().includes(q))
    );
  }, [items, filter]);

  const summary = useMemo(() => {
    const thisMonth = new Date().getMonth();
    const count = (key: (d: ArchiveDoc) => string) =>
      Object.entries(items.reduce<Record<string, number>>((acc, d) => ({ ...acc, [key(d)]: (acc[key(d)] ?? 0) + 1 }), {})).sort(
        (a, b) => b[1] - a[1]
      );
    return {
      total: items.length,
      month: items.filter((d) => new Date(d.docDate).getMonth() === thisMonth && new Date(d.docDate).getFullYear() === new Date().getFullYear()).length,
      signed: items.filter((d) => d.signedFileName).length,
      unsigned: items.filter((d) => d.fileName && !d.signedFileName).length,
      noFile: items.filter((d) => !d.fileName).length,
      byCompany: count((d) => d.company),
      byCategory: count((d) => d.category),
    };
  }, [items]);

  const detail = items.find((d) => d.id === detailId) ?? null;
  const years = Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - i);
  const chip = (active: boolean) =>
    `rounded-full px-3 py-1 text-xs font-medium ring-1 transition-colors ${
      active ? "bg-[#503200] text-white ring-[#503200]" : "bg-white text-slate-700 ring-slate-200 hover:bg-[#fdf6e8]"
    }`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Arsip Data/Dokumen"
        subtitle="Dokumen perusahaan bernomor — format nomor/KODE/PT/bulan romawi/tahun, contoh 086/INV/PIC/XII/2026"
        action={
          canManage && (
            <button type="button" onClick={() => setShowAdd(true)} className="btn-primary">
              + Tambah Dokumen
            </button>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Total dokumen " + year, summary.total, "text-slate-900", ""],
          ["Bulan ini", summary.month, "text-[#503200]", ""],
          ["Sudah TTD", summary.signed, "text-emerald-700", "signed"],
          ["Belum TTD / belum ada file", summary.unsigned + summary.noFile, "text-amber-700", "unsigned"],
        ].map(([label, value, cls, status]) => (
          <button
            key={String(label)}
            type="button"
            onClick={() => status && setFilter((f) => ({ ...f, status: f.status === status ? "" : String(status) }))}
            className={`rounded-xl border bg-white p-4 text-left shadow-sm ${filter.status && filter.status === status ? "border-[#503200]" : "border-slate-100"}`}
          >
            <p className="text-xs text-slate-500">{label}</p>
            <p className={`text-2xl font-bold ${cls}`}>{value}</p>
          </button>
        ))}
      </div>

      {items.length > 0 && (
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-100 bg-white p-4 shadow-sm">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Per PT</p>
            <div className="flex flex-wrap gap-2">
              {summary.byCompany.map(([code, n]) => (
                <button key={code} type="button" onClick={() => setFilter((f) => ({ ...f, company: f.company === code ? "" : code }))} className={chip(filter.company === code)}>
                  {code} · {n}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-white p-4 shadow-sm">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Per jenis dokumen</p>
            <div className="flex flex-wrap gap-2">
              {summary.byCategory.map(([code, n]) => (
                <button key={code} type="button" onClick={() => setFilter((f) => ({ ...f, category: f.category === code ? "" : code }))} className={chip(filter.category === code)} title={categoryLabel(code)}>
                  {code} · {n}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-2 rounded-xl border border-slate-100 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
        <input
          value={filter.q}
          onChange={(e) => setFilter({ ...filter, q: e.target.value })}
          placeholder="Cari nomor, perihal, catatan…"
          className={`${INPUT_CLASS} lg:col-span-2`}
        />
        <select value={filter.company} onChange={(e) => setFilter({ ...filter, company: e.target.value })} className={INPUT_CLASS}>
          <option value="">Semua PT</option>
          {companies.map((c) => (
            <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
          ))}
        </select>
        <select value={filter.category} onChange={(e) => setFilter({ ...filter, category: e.target.value })} className={INPUT_CLASS}>
          <option value="">Semua jenis</option>
          {Object.entries(ARCHIVE_CATEGORIES).map(([code, label]) => (
            <option key={code} value={code}>{code} — {label}</option>
          ))}
        </select>
        <select
          value={year}
          onChange={(e) => {
            setLoading(true);
            setYear(Number(e.target.value));
          }}
          className={INPUT_CLASS}
        >
          {years.map((y) => (
            <option key={y} value={y}>Tahun {y}</option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-100 bg-white shadow-sm">
        {loading ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500">Memuat arsip…</p>
        ) : filtered.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-400">
            {items.length ? "Tidak ada dokumen yang cocok dengan filter" : `Belum ada dokumen di tahun ${year}`}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {filtered.map((d) => (
              <li key={d.id}>
                <button type="button" onClick={() => setDetailId(d.id)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-[#fdf6e8]/60">
                  <span className="w-full font-mono text-sm font-semibold text-[#503200] sm:w-56">{d.docNumber}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-slate-900">{d.title}</span>
                    <span className="block text-xs text-slate-500">
                      {categoryLabel(d.category)} · {d.company} · {fmtDate(d.docDate)}
                    </span>
                  </span>
                  <TtdBadge doc={d} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {showAdd && (
        <AddArchiveModal
          companies={companies}
          onClose={() => setShowAdd(false)}
          onSaved={(id) => {
            setShowAdd(false);
            reload();
            setDetailId(id);
          }}
        />
      )}
      {detail && <ArchiveDetailModal doc={detail} canManage={canManage} onClose={() => setDetailId(null)} onChanged={reload} />}
    </div>
  );
}

function AddArchiveModal({
  companies,
  onClose,
  onSaved,
}: {
  companies: Company[];
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const [form, setForm] = useState({ category: "SK", company: companies[0]?.code ?? "", docDate: todayInput(), title: "", notes: "", docNumber: "" });
  const [manual, setManual] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const company = form.company || companies[0]?.code || "";

  useEffect(() => {
    if (manual || !company) return;
    const params = new URLSearchParams({ category: form.category, company, date: form.docDate });
    let cancelled = false;
    fetch(`/api/archive/next-number?${params}`)
      .then((r) => r.json())
      .then((d) => !cancelled && setPreview(d.docNumber ?? ""))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [form.category, company, form.docDate, manual]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const body = new FormData();
    Object.entries({ ...form, company, docNumber: manual ? form.docNumber : "" }).forEach(([k, v]) => body.set(k, v));
    if (file) body.set("file", file);
    const res = await fetch("/api/archive", { method: "POST", body });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) return setError(data.error ?? "Gagal menyimpan");
    onSaved(data.id);
  }

  return (
    <Modal wide title="Tambah Dokumen Arsip" subtitle="Nomor dibuat otomatis — atau isi manual untuk dokumen lama" onClose={onClose}>
      <form onSubmit={submit} className="grid gap-3 text-sm sm:grid-cols-2">
        <label className="block text-xs font-semibold text-slate-500">
          Jenis dokumen
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={`${INPUT_CLASS} mt-1`}>
            {Object.entries(ARCHIVE_CATEGORIES).map(([code, label]) => (
              <option key={code} value={code}>{code} — {label}</option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-semibold text-slate-500">
          PT
          <select value={company} onChange={(e) => setForm({ ...form, company: e.target.value })} className={`${INPUT_CLASS} mt-1`} required>
            {companies.map((c) => (
              <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-semibold text-slate-500">
          Tanggal dokumen
          <input type="date" value={form.docDate} onChange={(e) => setForm({ ...form, docDate: e.target.value })} className={`${INPUT_CLASS} mt-1`} required />
        </label>
        <div className="rounded-lg border border-dashed border-[#503200]/30 bg-[#fdf6e8] px-3 py-2">
          <p className="text-xs text-slate-500">Nomor dokumen</p>
          {manual ? (
            <input
              value={form.docNumber}
              onChange={(e) => setForm({ ...form, docNumber: e.target.value })}
              placeholder="Contoh: 012/SK/BCI/III/2025"
              className={`${INPUT_CLASS} mt-1 font-mono`}
              required
            />
          ) : (
            <p className="font-mono text-base font-semibold text-[#503200]">{preview || "…"}</p>
          )}
          <label className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
            <input type="checkbox" checked={manual} onChange={(e) => setManual(e.target.checked)} />
            Isi nomor manual (dokumen lama)
          </label>
        </div>
        <label className="block text-xs font-semibold text-slate-500 sm:col-span-2">
          Perihal / tentang
          <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Contoh: Invoice jasa konsultasi Desember" className={`${INPUT_CLASS} mt-1`} required minLength={3} maxLength={200} />
        </label>
        <label className="block text-xs font-semibold text-slate-500 sm:col-span-2">
          Catatan (opsional)
          <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} className={`${INPUT_CLASS} mt-1`} maxLength={1000} />
        </label>
        <label className="block text-xs font-semibold text-slate-500 sm:col-span-2">
          File dokumen (opsional — PDF, gambar, Word, Excel; maks 15 MB)
          <input type="file" accept={ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="mt-1 block w-full text-sm" />
        </label>
        {error && <p className="text-sm text-red-600 sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2">Batal</button>
          <button type="submit" disabled={saving} className="btn-primary">{saving ? "Menyimpan…" : "Simpan Dokumen"}</button>
        </div>
      </form>
    </Modal>
  );
}

function FileRow({
  doc,
  kind,
  canManage,
  busy,
  onUpload,
  onRemove,
}: {
  doc: ArchiveDoc;
  kind: "original" | "signed";
  canManage: boolean;
  busy: boolean;
  onUpload: (file: File) => void;
  onRemove?: () => void;
}) {
  const stored = kind === "signed" ? doc.signedFileName : doc.fileName;
  const original = kind === "signed" ? doc.signedOriginalName : doc.fileOriginalName;
  const btn = "rounded-lg border px-3 py-1.5 text-xs font-semibold";
  return (
    <div className={`rounded-xl border p-3 ${kind === "signed" ? "border-emerald-200 bg-emerald-50/40" : "border-slate-200"}`}>
      <p className="text-sm font-semibold text-slate-800">{kind === "signed" ? "Versi bertanda tangan (TTD)" : "Dokumen asli"}</p>
      <p className="truncate text-xs text-slate-500">
        {stored ? original ?? stored : kind === "signed" ? "Belum ada — unggah scan yang sudah ditandatangani" : "Belum ada file"}
        {kind === "signed" && doc.signedAt && ` · diunggah ${fmtDate(doc.signedAt)}`}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {stored && canPreview(stored) && (
          <a href={fileUrl(doc.id, kind, true)} target="_blank" rel="noopener noreferrer" className={`${btn} border-slate-300 text-slate-700 hover:bg-slate-50`}>
            Lihat
          </a>
        )}
        {stored && (
          <a href={fileUrl(doc.id, kind)} className={`${btn} border-[#503200] text-[#503200] hover:bg-[#503200]/5`}>
            Unduh
          </a>
        )}
        {canManage && (
          <label className={`${btn} cursor-pointer border-emerald-600 text-emerald-700 hover:bg-emerald-50 ${busy ? "pointer-events-none opacity-50" : ""}`}>
            {stored ? "Ganti file" : kind === "signed" ? "Unggah TTD" : "Unggah file"}
            <input
              type="file"
              accept={ACCEPT}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) onUpload(f);
              }}
            />
          </label>
        )}
        {canManage && stored && onRemove && (
          <button type="button" disabled={busy} onClick={onRemove} className={`${btn} border-red-200 text-red-600 hover:bg-red-50`}>
            Hapus TTD
          </button>
        )}
      </div>
    </div>
  );
}

function ArchiveDetailModal({
  doc,
  canManage,
  onClose,
  onChanged,
}: {
  doc: ArchiveDoc;
  canManage: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ title: doc.title, notes: doc.notes ?? "" });

  async function call(url: string, init: RequestInit) {
    setBusy(true);
    setError("");
    const res = await fetch(url, init);
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error ?? "Gagal");
      return false;
    }
    onChanged();
    return true;
  }

  const upload = (kind: "original" | "signed", file: File) => {
    const body = new FormData();
    body.set("kind", kind);
    body.set("file", file);
    return call(`/api/archive/${doc.id}/file`, { method: "POST", body });
  };

  return (
    <Modal wide title={doc.docNumber} subtitle={`${categoryLabel(doc.category)} · ${doc.company} · ${fmtDate(doc.docDate)}`} onClose={onClose}>
      <div className="space-y-4 text-sm">
        {editing ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (await call(`/api/archive/${doc.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) })) setEditing(false);
            }}
            className="space-y-2"
          >
            <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className={INPUT_CLASS} required minLength={3} maxLength={200} />
            <textarea value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} rows={2} className={INPUT_CLASS} placeholder="Catatan" maxLength={1000} />
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className="btn-primary">Simpan</button>
              <button type="button" onClick={() => setEditing(false)} className="rounded-lg border border-slate-200 px-4 py-2">Batal</button>
            </div>
          </form>
        ) : (
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="flex items-start justify-between gap-2">
              <p className="text-base font-semibold text-slate-900">{doc.title}</p>
              <TtdBadge doc={doc} />
            </div>
            {doc.notes && <p className="mt-1 whitespace-pre-line text-slate-600">{doc.notes}</p>}
            <p className="mt-2 text-xs text-slate-400">Dicatat oleh {doc.createdByName} · {fmtDate(doc.createdAt)}</p>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <FileRow doc={doc} kind="original" canManage={canManage} busy={busy} onUpload={(f) => upload("original", f)} />
          <FileRow
            doc={doc}
            kind="signed"
            canManage={canManage}
            busy={busy}
            onUpload={(f) => upload("signed", f)}
            onRemove={() => confirm("Hapus versi TTD?") && call(`/api/archive/${doc.id}/file`, { method: "DELETE" })}
          />
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        {canManage && !editing && (
          <div className="flex flex-wrap justify-between gap-2 border-t pt-3">
            <button type="button" onClick={() => setEditing(true)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              Ubah perihal / catatan
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                if (confirm(`Hapus ${doc.docNumber} beserta filenya? Tidak bisa dibatalkan.`) && (await call(`/api/archive/${doc.id}`, { method: "DELETE" }))) onClose();
              }}
              className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              Hapus dokumen
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}

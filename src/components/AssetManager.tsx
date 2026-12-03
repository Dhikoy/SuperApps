"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { AssetTransferPanel } from "@/components/AssetTransferPanel";
import { Modal } from "@/components/ui/Modal";
import { MAX_LABEL_ASSETS, printAssetLabels } from "@/lib/print-asset-labels";
import { ASSET_CATEGORIES, summarizeByCategory } from "@/lib/asset-category";
import { assetCodePrefix, formatAssetCode, nextAssetSeq } from "@/lib/asset-code";
import {
  DataTablePagination,
  DataTableShell,
  DataTableToolbar,
  useDataTable,
} from "@/components/ui/DataTableControls";

type Asset = {
  id: string;
  laptop: string;
  serialNumber: string;
  condition: string;
  warehouse: string;
  specification: string | null;
  quantity: number;
  category: string | null;
  usageNote: string | null;
  photoPath: string | null;
  userId: string | null;
  receivedAt: string | null;
  user: Holder | null;
};

type Holder = {
  name: string;
  nik: string;
  phone?: string | null;
  company?: string | null;
  jobTitle?: string | null;
  department?: { name: string } | null;
};

/** "YYYY-MM-DD" menurut WIB, untuk input tanggal */
const jakartaDate = (value: string | Date = new Date()) =>
  new Date(value).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });

const formatReceived = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" }) : "—";

/** 08xx → 628xx untuk tautan WhatsApp */
const waNumber = (phone: string) => phone.replace(/\D/g, "").replace(/^0/, "62");

type Employee = { nik: string; name: string; company?: string | null };

type AssetForm = {
  laptop: string;
  serialNumber: string;
  condition: string;
  warehouse: string;
  specification: string;
  quantity: string;
  category: string;
  usageNote: string;
  userId: string;
  receivedAt: string;
};

const EMPTY_FORM: AssetForm = {
  laptop: "",
  serialNumber: "",
  condition: "Baik",
  warehouse: "Kantor",
  specification: "",
  quantity: "1",
  category: "Lainnya",
  usageNote: "",
  userId: "",
  receivedAt: "",
};

function locationChoice(warehouse: string, employees: Employee[]) {
  const match = employees.find((employee) => employee.name === warehouse);
  return match ? `emp:${match.nik}` : `loc:${warehouse}`;
}

function LocationSelect({
  warehouse,
  employees,
  offices,
  onChange,
}: {
  warehouse: string;
  employees: Employee[];
  offices: string[];
  onChange: (next: { warehouse: string; userId?: string }) => void;
}) {
  const officeNames = [...new Set(["Kantor", ...offices].filter(Boolean))];
  const employeeNames = new Set(employees.map((employee) => employee.name));
  const extra =
    warehouse && !officeNames.includes(warehouse) && !employeeNames.has(warehouse) ? [warehouse] : [];
  const duplicateNames = new Set(
    employees
      .map((employee) => employee.name)
      .filter((name, index, all) => all.indexOf(name) !== index)
  );

  return (
    <select
      className="input-field"
      required
      value={locationChoice(warehouse, employees)}
      onChange={(e) => {
        const value = e.target.value;
        if (value.startsWith("emp:")) {
          const nik = value.slice(4);
          const employee = employees.find((item) => item.nik === nik);
          onChange({ warehouse: employee?.name ?? warehouse, userId: nik });
          return;
        }
        onChange({ warehouse: value.slice(4) });
      }}
    >
      <optgroup label="Lokasi kantor">
        {[...officeNames, ...extra].map((name) => (
          <option key={name} value={`loc:${name}`}>
            {name}
          </option>
        ))}
      </optgroup>
      <optgroup label="Dibawa karyawan">
        {employees.map((employee) => (
          <option key={employee.nik} value={`emp:${employee.nik}`}>
            {duplicateNames.has(employee.name) ? `${employee.name} (${employee.nik})` : employee.name}
          </option>
        ))}
      </optgroup>
    </select>
  );
}

function PhotoPicker({
  file,
  onChange,
  inputKey,
  currentSrc,
}: {
  file: File | null;
  onChange: (file: File | null) => void;
  inputKey: number;
  currentSrc?: string | null;
}) {
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const shown = preview ?? currentSrc ?? null;

  return (
    <label className="flex items-center gap-3 text-xs text-slate-600">
      {shown ? (
        <img src={shown} alt="" className="h-12 w-16 rounded object-cover bg-slate-100" />
      ) : (
        <span className="flex h-12 w-16 items-center justify-center rounded bg-slate-100 text-slate-400">Foto</span>
      )}
      <span className="min-w-0">
        Unggah foto
        <input
          key={inputKey}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="mt-1 block w-full text-xs"
          onChange={(e) => onChange(e.target.files?.[0] ?? null)}
        />
        <span className="text-slate-400">JPG, PNG, atau WebP, maks. 5 MB</span>
      </span>
    </label>
  );
}

const CONDITIONS = ["Baik", "Rusak Ringan", "Rusak Berat"];

function matchPhysicalAsset(asset: Asset, q: string) {
  return (
    asset.laptop.toLowerCase().includes(q) ||
    asset.serialNumber.toLowerCase().includes(q) ||
    asset.condition.toLowerCase().includes(q) ||
    asset.warehouse.toLowerCase().includes(q) ||
    (asset.specification ?? "").toLowerCase().includes(q) ||
    (asset.category ?? "").toLowerCase().includes(q) ||
    (asset.usageNote ?? "").toLowerCase().includes(q) ||
    (asset.user?.name ?? "").toLowerCase().includes(q) ||
    (asset.user?.nik ?? "").toLowerCase().includes(q)
  );
}

function conditionChoices(current: string) {
  return [...new Set([...CONDITIONS, current].filter(Boolean))];
}

function Icon({ d }: { d: string }) {
  return (
    <svg aria-hidden className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d={d} />
    </svg>
  );
}

const ICONS = {
  edit: "M15.232 5.232l3.536 3.536M4 20h4L18.5 9.5a2.5 2.5 0 00-3.536-3.536L4.5 16.5 4 20z",
  print: "M6 9V4h12v5M6 18H4a1 1 0 01-1-1v-6a2 2 0 012-2h14a2 2 0 012 2v6a1 1 0 01-1 1h-2M7 14h10v6H7z",
  trash: "M19 7l-1 12a2 2 0 01-2 2H8a2 2 0 01-2-2L5 7m5 4v6m4-6v6M9 7V4h6v3M4 7h16",
  download: "M12 4v11m0 0l-4-4m4 4l4-4M5 20h14",
  transfer: "M7 7h11l-3-3m3 13H6l3 3",
  plus: "M12 5v14M5 12h14",
};

const ROW_ACTION = "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ring-1 ring-inset transition-colors";

function Field({
  label,
  required = false,
  wide = false,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  wide?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`block text-xs font-medium text-slate-600 ${wide ? "sm:col-span-2" : ""}`}>
      {label}
      {required && <span className="text-red-600"> *</span>}
      <div className="mt-1">{children}</div>
      {hint && <span className="mt-1 block text-[11px] font-normal text-slate-400">{hint}</span>}
    </label>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#503200]">{title}</legend>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

/** Isi form aset — dipakai popup Tambah dan Edit */
function AssetFields({
  value,
  onChange,
  employees,
  offices,
  codeInput,
  conditions,
  photo,
}: {
  value: AssetForm;
  onChange: (next: AssetForm) => void;
  employees: Employee[];
  offices: string[];
  codeInput: React.ReactNode;
  conditions: string[];
  photo: React.ReactNode;
}) {
  // Ganti PIC → tanggal terima diisi hari ini (bisa diubah); tanpa PIC → kosong
  const set = (next: AssetForm) =>
    onChange({
      ...next,
      receivedAt: !next.userId ? "" : next.userId !== value.userId ? jakartaDate() : next.receivedAt,
    });
  return (
    <div className="space-y-5">
      <Section title="Identitas barang">
        <Field label="Nama barang" required wide>
          <input
            value={value.laptop}
            onChange={(e) => onChange({ ...value, laptop: e.target.value })}
            className="input-field"
            placeholder="Laptop Lenovo ThinkPad, Kursi kerja, dll."
            required
            autoFocus
          />
        </Field>
        <Field label="Kode / serial" required>
          {codeInput}
        </Field>
        <Field label="Kategori">
          <select
            value={value.category}
            onChange={(e) => onChange({ ...value, category: e.target.value })}
            className="input-field"
          >
            {/* Kategori lama yang tidak ada di daftar tetap ditampilkan agar tidak hilang saat disimpan */}
            {[...new Set([...ASSET_CATEGORIES, value.category].filter(Boolean))].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Spesifikasi" wide>
          <input
            value={value.specification}
            onChange={(e) => onChange({ ...value, specification: e.target.value })}
            className="input-field"
            placeholder="Core i5, RAM 8 GB, warna hitam, dll."
          />
        </Field>
      </Section>

      <Section title="Jumlah & kondisi">
        <Field label="Jumlah" required>
          <input
            type="number"
            min={1}
            value={value.quantity}
            onChange={(e) => onChange({ ...value, quantity: e.target.value })}
            className="input-field"
            required
          />
        </Field>
        <Field label="Kondisi" required>
          <input
            value={value.condition}
            onChange={(e) => onChange({ ...value, condition: e.target.value })}
            className="input-field"
            list="asset-conditions"
            required
          />
          <datalist id="asset-conditions">
            {conditions.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
      </Section>

      <Section title="Lokasi & penanggung jawab">
        <Field label="Lokasi" required hint="Pilih kantor, atau nama karyawan bila barang dibawa">
          <LocationSelect
            warehouse={value.warehouse}
            employees={employees}
            offices={offices}
            onChange={(next) => set({ ...value, ...next })}
          />
        </Field>
        <Field label="Penanggung jawab (PIC)">
          <select
            value={value.userId}
            onChange={(e) => set({ ...value, userId: e.target.value })}
            className="input-field"
          >
            <option value="">Belum ditugaskan</option>
            {employees.map((emp) => (
              <option key={emp.nik} value={emp.nik}>
                {emp.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tanggal diterima PIC" hint={value.userId ? undefined : "Pilih PIC dulu"}>
          <input
            type="date"
            value={value.receivedAt}
            onChange={(e) => onChange({ ...value, receivedAt: e.target.value })}
            className="input-field"
            disabled={!value.userId}
            max={jakartaDate()}
          />
        </Field>
        <Field label="Kebutuhan / pemakaian" wide>
          <input
            value={value.usageNote}
            onChange={(e) => onChange({ ...value, usageNote: e.target.value })}
            className="input-field"
            placeholder="Untuk operasional tim marketing, dll."
          />
        </Field>
      </Section>

      <fieldset>
        <legend className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#503200]">Foto barang</legend>
        {photo}
      </fieldset>
    </div>
  );
}

export function AssetManager({ canManage }: { canManage: boolean }) {
  const { showToast } = useToast();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [offices, setOffices] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [form, setForm] = useState<AssetForm>(EMPTY_FORM);
  const [codeTouched, setCodeTouched] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<AssetForm>(EMPTY_FORM);
  const [addPhoto, setAddPhoto] = useState<File | null>(null);
  const [addPhotoKey, setAddPhotoKey] = useState(0);
  const [editPhoto, setEditPhoto] = useState<File | null>(null);
  const [editPhotoKey, setEditPhotoKey] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [filterCondition, setFilterCondition] = useState("");
  const [filterAssignment, setFilterAssignment] = useState("");
  const [filterWarehouse, setFilterWarehouse] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [profileAsset, setProfileAsset] = useState<Asset | null>(null);

  const editingAsset = editingId ? assets.find((asset) => asset.id === editingId) ?? null : null;

  const filterFn = useCallback((row: Asset, q: string) => matchPhysicalAsset(row, q), []);

  const table = useDataTable(assets, filterFn, 10);

  const codePrefix = useMemo(() => {
    const holder = employees.find((employee) => employee.name === form.warehouse);
    return assetCodePrefix({
      location: form.warehouse,
      offices: ["Kantor", ...offices],
      isEmployee: !!holder,
      employeeCompany: holder?.company,
    });
  }, [form.warehouse, employees, offices]);

  const autoCode = useMemo(
    () => formatAssetCode(codePrefix, nextAssetSeq(assets.map((a) => a.serialNumber), codePrefix)),
    [codePrefix, assets]
  );
  const shownCode = codeTouched ? form.serialNumber : autoCode;

  const warehouses = useMemo(
    () => [...new Set(assets.map((a) => a.warehouse).filter(Boolean))].sort(),
    [assets]
  );

  const displayed = useMemo(() => {
    return table.filtered.filter((a) => {
      if (filterCondition && a.condition !== filterCondition) return false;
      if (filterAssignment === "assigned" && !a.userId) return false;
      if (filterAssignment === "unassigned" && a.userId) return false;
      if (filterWarehouse && a.warehouse !== filterWarehouse) return false;
      if (filterCategory && (a.category?.trim() || "Tanpa kategori") !== filterCategory) return false;
      return true;
    });
  }, [table.filtered, filterCondition, filterAssignment, filterWarehouse, filterCategory]);

  const categorySummary = useMemo(() => summarizeByCategory(assets), [assets]);

  const totalPages = Math.max(1, Math.ceil(displayed.length / table.pageSize));
  const currentPage = Math.min(table.page, totalPages);
  const pageRows = displayed.slice((currentPage - 1) * table.pageSize, currentPage * table.pageSize);
  const rangeStart = displayed.length === 0 ? 0 : (currentPage - 1) * table.pageSize + 1;
  const rangeEnd = Math.min(currentPage * table.pageSize, displayed.length);

  function load() {
    setLoading(true);
    fetch("/api/assets")
      .then((r) => r.json())
      .then(setAssets)
      .catch(() => showToast("Gagal memuat aset", "error"))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
    if (canManage) {
      fetch("/api/users")
        .then((r) => r.json())
        .then((data) => setEmployees(Array.isArray(data) ? data : []))
        .catch(() => {});
      fetch("/api/offices")
        .then((r) => r.json())
        .then((data) =>
          setOffices(
            Array.isArray(data) ? data.map((office: { name?: string }) => office.name ?? "").filter(Boolean) : []
          )
        )
        .catch(() => {});
    }
  }, [canManage]);

  async function uploadPhoto(assetId: string, file: File) {
    if (file.size > 5 * 1024 * 1024) {
      throw new Error("Foto maksimal 5 MB");
    }
    const body = new FormData();
    body.append("photo", file);
    const res = await fetch(`/api/assets/${assetId}/photo`, { method: "POST", body });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error ?? "Gagal mengunggah foto");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        serialNumber: shownCode,
        autoCode: !codeTouched,
        codePrefix,
        quantity: Number(form.quantity) || 1,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.error ?? "Gagal menambah aset", "error");
      return;
    }
    if (addPhoto) {
      try {
        await uploadPhoto(data.id, addPhoto);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Aset tersimpan, foto gagal diunggah", "error");
        setAddPhoto(null);
        setAddPhotoKey((key) => key + 1);
        load();
        return;
      }
    }
    showToast(`Aset ${data.serialNumber} berhasil ditambahkan`, "success");
    setForm(EMPTY_FORM);
    setCodeTouched(false);
    setAddPhoto(null);
    setAddPhotoKey((key) => key + 1);
    setShowAdd(false);
    load();
  }

  function startEdit(asset: Asset) {
    setEditingId(asset.id);
    setEditForm({
      laptop: asset.laptop,
      serialNumber: asset.serialNumber,
      condition: asset.condition,
      warehouse: asset.warehouse,
      specification: asset.specification ?? "",
      quantity: String(asset.quantity ?? 1),
      category: asset.category || "Lainnya",
      usageNote: asset.usageNote ?? "",
      userId: asset.userId ?? "",
      receivedAt: asset.receivedAt ? jakartaDate(asset.receivedAt) : "",
    });
    setEditPhoto(null);
    setEditPhotoKey((key) => key + 1);
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editingId) return;
    const res = await fetch(`/api/assets/${editingId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...editForm, quantity: Number(editForm.quantity) || 1 }),
    });
    if (!res.ok) {
      const data = await res.json();
      showToast(data.error ?? "Gagal menyimpan", "error");
      return;
    }
    if (editPhoto) {
      try {
        await uploadPhoto(editingId, editPhoto);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Data tersimpan, foto gagal diunggah", "error");
        load();
        return;
      }
    }
    showToast("Aset diperbarui", "success");
    closeEdit();
    load();
  }

  function closeEdit() {
    setEditingId(null);
    setEditPhoto(null);
  }

  async function handleDelete(id: string) {
    if (!confirm("Hapus aset ini?")) return;
    const res = await fetch(`/api/assets/${id}`, { method: "DELETE" });
    if (!res.ok) {
      showToast("Gagal menghapus aset", "error");
      return;
    }
    showToast("Aset dihapus", "success");
    setSelected((prev) => prev.filter((x) => x !== id));
    if (editingId === id) closeEdit();
    load();
  }

  function toLabel(asset: Asset) {
    return {
      name: asset.laptop,
      serialNumber: asset.serialNumber,
      specification: asset.specification,
      quantity: asset.quantity,
      category: asset.category,
    };
  }

  function printOne(asset: Asset) {
    const ok = printAssetLabels([toLabel(asset)]);
    if (!ok) showToast("Izinkan pop-up untuk mencetak label", "error");
  }

  function toggleSelected(id: string) {
    if (!selected.includes(id) && selected.length >= MAX_LABEL_ASSETS) {
      showToast(`Maksimal ${MAX_LABEL_ASSETS} aset sekali cetak`, "error");
      return;
    }
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function printSelected() {
    const items = assets.filter((asset) => selected.includes(asset.id));
    if (items.length === 0) {
      showToast(`Centang aset yang mau dicetak (maks. ${MAX_LABEL_ASSETS})`, "error");
      return;
    }
    const ok = printAssetLabels(items.map(toLabel));
    if (!ok) showToast("Izinkan pop-up untuk mencetak label", "error");
  }

  async function exportXls() {
    if (displayed.length === 0) {
      showToast("Tidak ada aset untuk diekspor", "error");
      return;
    }
    setExporting(true);
    try {
      const res = await fetch("/api/assets/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: displayed.map((asset) => asset.id) }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.error ?? "Gagal mengekspor aset", "error");
        return;
      }
      const blob = await res.blob();
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `aset-fisik-${stamp}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      showToast("Gagal mengekspor aset", "error");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-4">
      <DataTableShell>
        <div className="px-4 py-3 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Daftar Aset Fisik</h2>
          <p className="text-xs text-slate-500 mt-0.5">Inventaris kantor: perangkat, perabot, dan barang fisik</p>
        </div>

        {/* Ringkasan per kategori; klik untuk menyaring tabel */}
        {categorySummary.length > 0 && (
          <div className="flex gap-2 overflow-x-auto border-b border-slate-200 px-4 py-3">
            {[{ category: "", items: assets.length, units: assets.reduce((n, a) => n + (a.quantity || 1), 0) }, ...categorySummary].map(
              (s) => {
                const active = filterCategory === s.category;
                return (
                  <button
                    key={s.category || "semua"}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setFilterCategory(s.category);
                      table.setPage(1);
                    }}
                    className={`shrink-0 rounded-xl px-3 py-2 text-left ring-1 transition-colors ${
                      active ? "bg-[#503200] text-white ring-[#503200]" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <span className="block text-xs font-semibold">{s.category || "Semua"}</span>
                    <span className={`block text-[11px] ${active ? "text-white/75" : "text-slate-500"}`}>
                      {s.items} jenis · {s.units} unit
                    </span>
                  </button>
                );
              }
            )}
          </div>
        )}

        <DataTableToolbar
          search={table.search}
          onSearchChange={table.setSearch}
          searchPlaceholder="Cari nama, kode, spesifikasi, PIC..."
          pageSize={table.pageSize}
          onPageSizeChange={table.setPageSize}
          filters={
            <>
              <select
                value={filterCondition}
                onChange={(e) => {
                  setFilterCondition(e.target.value);
                  table.setPage(1);
                }}
                className="rounded border border-slate-300 px-2 py-1 text-slate-700"
              >
                <option value="">Semua kondisi</option>
                {[...new Set([...CONDITIONS, ...assets.map((a) => a.condition)].filter(Boolean))].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={filterAssignment}
                onChange={(e) => {
                  setFilterAssignment(e.target.value);
                  table.setPage(1);
                }}
                className="rounded border border-slate-300 px-2 py-1 text-slate-700"
              >
                <option value="">Semua PIC</option>
                <option value="assigned">Sudah ditugaskan</option>
                <option value="unassigned">Belum ditugaskan</option>
              </select>
              <select
                value={filterWarehouse}
                onChange={(e) => {
                  setFilterWarehouse(e.target.value);
                  table.setPage(1);
                }}
                className="rounded border border-slate-300 px-2 py-1 text-slate-700"
              >
                <option value="">Semua lokasi</option>
                {warehouses.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {/* Keluaran: membaca data yang sedang tampil */}
              <div role="group" aria-label="Keluaran data" className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={exportXls}
                  disabled={exporting}
                  className="btn-secondary gap-1.5 !px-3 !py-1.5 text-xs disabled:opacity-60"
                >
                  <Icon d={ICONS.download} />
                  {exporting ? "Mengekspor..." : "Export XLS"}
                </button>
                <button
                  type="button"
                  onClick={printSelected}
                  className="btn-secondary gap-1.5 !px-3 !py-1.5 text-xs"
                >
                  <Icon d={ICONS.print} />
                  Cetak stiker ({selected.length}/{MAX_LABEL_ASSETS})
                </button>
                {selected.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelected([])}
                    className="rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
                  >
                    Batal pilih
                  </button>
                )}
              </div>
              {/* Kelola: mengubah data */}
              {canManage && (
                <div role="group" aria-label="Kelola aset" className="flex flex-wrap gap-2 sm:border-l sm:border-slate-200 sm:pl-2">
                  <button
                    type="button"
                    onClick={() => setShowTransfer((open) => !open)}
                    aria-expanded={showTransfer}
                    className="btn-secondary gap-1.5 !px-3 !py-1.5 text-xs"
                  >
                    <Icon d={ICONS.transfer} />
                    {showTransfer ? "Tutup transfer" : "Transfer aset"}
                  </button>
                  <button type="button" onClick={() => setShowAdd(true)} className="btn-primary gap-1.5 !px-3 !py-1.5 text-xs">
                    <Icon d={ICONS.plus} />
                    Tambah aset
                  </button>
                </div>
              )}
            </div>
          }
        />

        {canManage && showTransfer && (
          <AssetTransferPanel
            assets={assets}
            employees={employees}
            showToast={showToast}
            onClose={() => setShowTransfer(false)}
            onCompleted={load}
          />
        )}

        {canManage && showAdd && (
          <Modal wide title="Tambah Aset" subtitle="Kolom bertanda * wajib diisi" onClose={() => setShowAdd(false)}>
            <form onSubmit={handleSubmit} className="space-y-5">
              <AssetFields
                value={form}
                onChange={setForm}
                employees={employees}
                offices={offices}
                conditions={CONDITIONS}
                codeInput={
                  <div className="relative">
                    <input
                      title="Otomatis mengikuti lokasi kantor; boleh diubah manual"
                      value={shownCode}
                      onChange={(e) => {
                        setCodeTouched(true);
                        setForm({ ...form, serialNumber: e.target.value });
                      }}
                      className="input-field w-full pr-20 font-mono"
                      required
                    />
                    {codeTouched ? (
                      <button
                        type="button"
                        onClick={() => setCodeTouched(false)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-medium text-orange-700"
                      >
                        Otomatis
                      </button>
                    ) : (
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                        otomatis
                      </span>
                    )}
                  </div>
                }
                photo={
                  <PhotoPicker
                    file={addPhoto}
                    inputKey={addPhotoKey}
                    onChange={(file) => {
                      if (file && file.size > 5 * 1024 * 1024) {
                        showToast("Foto maksimal 5 MB", "error");
                        setAddPhotoKey((key) => key + 1);
                        return;
                      }
                      setAddPhoto(file);
                    }}
                  />
                }
              />
              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                <button type="submit" className="btn-primary">
                  Simpan aset
                </button>
                <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary">
                  Batal
                </button>
              </div>
            </form>
          </Modal>
        )}

        {canManage && editingAsset && (
          <Modal
            wide
            title="Edit Aset"
            subtitle={`${editingAsset.laptop} · ${editingAsset.serialNumber}`}
            onClose={closeEdit}
          >
            <form onSubmit={handleUpdate} className="space-y-5">
              <AssetFields
                value={editForm}
                onChange={setEditForm}
                employees={employees}
                offices={offices}
                conditions={conditionChoices(editForm.condition)}
                codeInput={
                  <input
                    value={editForm.serialNumber}
                    onChange={(e) => setEditForm({ ...editForm, serialNumber: e.target.value })}
                    className="input-field font-mono"
                    required
                  />
                }
                photo={
                  <PhotoPicker
                    file={editPhoto}
                    inputKey={editPhotoKey}
                    currentSrc={editingAsset.photoPath ? `/api/asset-photos/${editingAsset.photoPath}` : null}
                    onChange={(file) => {
                      if (file && file.size > 5 * 1024 * 1024) {
                        showToast("Foto maksimal 5 MB", "error");
                        setEditPhotoKey((key) => key + 1);
                        return;
                      }
                      setEditPhoto(file);
                    }}
                  />
                }
              />
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                <button type="submit" className="btn-primary">
                  Simpan perubahan
                </button>
                <button type="button" onClick={closeEdit} className="btn-secondary">
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(editingAsset.id)}
                  className={`${ROW_ACTION} text-red-700 ring-red-200 hover:bg-red-50 sm:ml-auto`}
                >
                  <Icon d={ICONS.trash} />
                  Hapus aset
                </button>
              </div>
            </form>
          </Modal>
        )}

        {profileAsset?.user && (
          <HolderProfile
            asset={profileAsset}
            holder={profileAsset.user}
            otherAssets={assets.filter((a) => a.userId === profileAsset.userId && a.id !== profileAsset.id)}
            onClose={() => setProfileAsset(null)}
          />
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase text-slate-500">
                <th className="pl-4 pr-1 py-2.5 font-semibold">
                  <span className="sr-only">Pilih untuk cetak stiker</span>
                </th>
                <th className="px-4 py-2.5 font-semibold">Foto</th>
                <th className="px-4 py-2.5 font-semibold">Nama barang</th>
                <th className="px-4 py-2.5 font-semibold">Kode</th>
                <th className="px-4 py-2.5 font-semibold">Spesifikasi</th>
                <th className="px-4 py-2.5 font-semibold">Jml</th>
                <th className="px-4 py-2.5 font-semibold">Kondisi</th>
                <th className="px-4 py-2.5 font-semibold">Lokasi</th>
                <th className="px-4 py-2.5 font-semibold">PIC & tgl terima</th>
                <th className="px-4 py-2.5 font-semibold">Pemakaian</th>
                <th className="px-4 py-2.5 font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={11} className="px-4 py-8 text-center text-slate-500">
                    Memuat data...
                  </td>
                </tr>
              ) : pageRows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-8 text-center text-slate-500">
                    Tidak ada data
                  </td>
                </tr>
              ) : (
                pageRows.map((asset, i) =>
                  (
                    <tr key={asset.id} className={i % 2 === 0 ? "bg-white" : "bg-slate-50/80"}>
                      <td className="pl-4 pr-1 py-2.5 border-t border-slate-100">
                        <input
                          type="checkbox"
                          checked={selected.includes(asset.id)}
                          onChange={() => toggleSelected(asset.id)}
                          aria-label={`Pilih ${asset.laptop} untuk cetak stiker`}
                          className="h-4 w-4 accent-[#503200]"
                        />
                      </td>
                      <td className="px-4 py-2.5 border-t border-slate-100">
                        {asset.photoPath ? (
                          <a href={`/api/asset-photos/${asset.photoPath}`} target="_blank" rel="noreferrer">
                            <img
                              src={`/api/asset-photos/${asset.photoPath}`}
                              alt={asset.laptop}
                              className="h-12 w-16 rounded object-cover bg-slate-100"
                            />
                          </a>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 border-t border-slate-100">
                        <div className="font-medium">{asset.laptop}</div>
                        {asset.category && <div className="text-[11px] text-slate-500">{asset.category}</div>}
                      </td>
                      <td className="px-4 py-2.5 border-t border-slate-100 font-mono text-xs">{asset.serialNumber}</td>
                      <td className="px-4 py-2.5 border-t border-slate-100">{asset.specification || "—"}</td>
                      <td className="px-4 py-2.5 border-t border-slate-100">{asset.quantity ?? 1}</td>
                      <td className="px-4 py-2.5 border-t border-slate-100">{asset.condition}</td>
                      <td className="px-4 py-2.5 border-t border-slate-100">{asset.warehouse}</td>
                      <td className="px-4 py-2.5 border-t border-slate-100">
                        {asset.user ? (
                          <button
                            type="button"
                            onClick={() => setProfileAsset(asset)}
                            className="text-left text-sm font-medium text-orange-700 underline decoration-dotted underline-offset-2 hover:text-orange-900"
                            aria-label={`Lihat profil ${asset.user.name}`}
                          >
                            {asset.user.name}
                          </button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                        {asset.user && (
                          <div className={`text-[11px] ${asset.receivedAt ? "text-slate-500" : "text-amber-700"}`}>
                            {asset.receivedAt ? `Diterima ${formatReceived(asset.receivedAt)}` : "Tgl terima belum diisi"}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 border-t border-slate-100">{asset.usageNote || "—"}</td>
                      <td className="px-4 py-2.5 border-t border-slate-100">
                        <div className="flex items-center gap-1.5 whitespace-nowrap">
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => startEdit(asset)}
                              aria-label={`Edit ${asset.laptop}`}
                              className={`${ROW_ACTION} bg-[#fdf6e8] text-[#503200] ring-[#e8dfd0] hover:bg-[#f7c200]/20`}
                            >
                              <Icon d={ICONS.edit} />
                              Edit
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => printOne(asset)}
                            aria-label={`Cetak label ${asset.laptop}`}
                            className={`${ROW_ACTION} bg-white text-slate-700 ring-slate-200 hover:bg-slate-50`}
                          >
                            <Icon d={ICONS.print} />
                            Cetak
                          </button>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => handleDelete(asset.id)}
                              aria-label={`Hapus ${asset.laptop}`}
                              title="Hapus"
                              className={`${ROW_ACTION} !px-2 text-red-600 ring-red-200 hover:bg-red-50`}
                            >
                              <Icon d={ICONS.trash} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                )
              )}
            </tbody>
          </table>
        </div>

        <DataTablePagination
          rangeStart={rangeStart}
          rangeEnd={rangeEnd}
          totalItems={displayed.length}
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={table.setPage}
        />
      </DataTableShell>
    </div>
  );
}

/** Popup profil PIC: untuk HR cek siapa pemegang barang tanpa buka menu Karyawan */
function HolderProfile({
  asset,
  holder,
  otherAssets,
  onClose,
}: {
  asset: Asset;
  holder: Holder;
  otherAssets: Asset[];
  onClose: () => void;
}) {
  const rows: [string, React.ReactNode][] = [
    ["NIK", <span key="nik" className="font-mono">{holder.nik}</span>],
    ["PT", holder.company || "—"],
    ["Jabatan", holder.jobTitle || "—"],
    ["Departemen", holder.department?.name || "—"],
    [
      "No. telepon",
      holder.phone ? (
        <span key="phone" className="flex flex-wrap gap-3">
          <a href={`tel:${holder.phone}`} className="font-mono text-[#503200] underline">
            {holder.phone}
          </a>
          <a
            href={`https://wa.me/${waNumber(holder.phone)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-emerald-700 underline"
          >
            WhatsApp
          </a>
        </span>
      ) : (
        <span key="phone" className="text-slate-400">Belum diisi (isi di menu Karyawan)</span>
      ),
    ],
    [`Terima ${asset.laptop}`, formatReceived(asset.receivedAt)],
  ];
  return (
    <Modal title={holder.name} subtitle="Penanggung jawab (PIC) aset" onClose={onClose}>
      <dl className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[8.5rem_1fr] gap-3 px-3 py-2">
            <dt className="text-slate-500">{label}</dt>
            <dd className="text-slate-900 min-w-0 break-words">{value}</dd>
          </div>
        ))}
      </dl>
      {otherAssets.length > 0 && (
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[#503200]">
            Aset lain yang dipegang ({otherAssets.length})
          </p>
          <ul className="space-y-1 text-sm">
            {otherAssets.map((a) => (
              <li key={a.id} className="flex justify-between gap-3">
                <span className="truncate">
                  {a.laptop} <span className="font-mono text-xs text-slate-500">{a.serialNumber}</span>
                </span>
                <span className="shrink-0 text-xs text-slate-500">{formatReceived(a.receivedAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}

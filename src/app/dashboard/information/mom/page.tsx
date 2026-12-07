"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { INPUT_CLASS, PageHeader } from "@/components/ui";
import { useToast } from "@/components/ToastProvider";
import { RichTextEditor, type TextSuggestion } from "@/components/RichTextEditor";
import { RichTextView } from "@/components/RichTextView";
import { canManageMomNotes } from "@/lib/roles";
import { plainTextFromHtml } from "@/lib/rich-text";

type MomNote = {
  id: string;
  title: string;
  content: string;
  meetingDate: string;
  createdAt: string;
  creator: { nik: string; name: string; userId: string };
};

/** Kerangka MOM supaya catatan seragam & rapi */
const MOM_TEMPLATE =
  "<h3>Peserta</h3><ul><li><p></p></li></ul>" +
  "<h3>Agenda</h3><ol><li><p></p></li></ol>" +
  "<h3>Pembahasan</h3><p></p>" +
  "<h3>Keputusan</h3><ul><li><p></p></li></ul>" +
  "<h3>Action Item</h3><ul><li><p>Tugas — PIC — tenggat</p></li></ul>";

function todayJakartaInput() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function toDateInput(iso: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

export default function MomNotesPage() {
  const { showToast } = useToast();
  const [items, setItems] = useState<MomNote[]>([]);
  const [loading, setLoading] = useState(false);
  const [canManage, setCanManage] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [meetingDate, setMeetingDate] = useState(todayJakartaInput);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<TextSuggestion[]>([]);

  useEffect(() => {
    // Saran nama lengkap karyawan + PT, dan nama PT, untuk isi catatan
    void Promise.all([
      fetch("/api/users").then((r) => (r.ok ? r.json() : [])).catch(() => []),
      fetch("/api/companies").then((r) => (r.ok ? r.json() : [])).catch(() => []),
    ]).then(([users, companies]) => {
      const people: TextSuggestion[] = (Array.isArray(users) ? users : []).map(
        (u: { name: string; company: string | null; jobTitle: string | null }) => ({
          label: u.name,
          hint: [u.company, u.jobTitle].filter(Boolean).join(" · "),
          insert: u.company ? `${u.name} (${u.company})` : u.name,
        })
      );
      const pts: TextSuggestion[] = (Array.isArray(companies) ? companies : []).map(
        (c: { code: string; name: string }) => ({ label: c.name || c.code, hint: `PT · ${c.code}`, insert: c.name || c.code })
      );
      setSuggestions([...people, ...pts]);
    });
  }, []);

  async function load() {
    const res = await fetch("/api/mom-notes");
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.error ?? "Gagal memuat catatan", "error");
      setItems([]);
      return;
    }
    setItems(Array.isArray(data.items) ? data.items : []);
  }

  useEffect(() => {
    void (async () => {
      await load();
      let manage = false;
      try {
        const r = await fetch("/api/auth/session");
        const d = await r.json();
        manage = canManageMomNotes(d.role ?? "");
        setCanManage(manage);
      } catch {
        setCanManage(false);
      }
      const editId = new URLSearchParams(window.location.search).get("edit");
      if (editId && manage) {
        const res = await fetch("/api/mom-notes");
        const data = await res.json().catch(() => ({}));
        const list = Array.isArray(data.items) ? (data.items as MomNote[]) : [];
        const note = list.find((n) => n.id === editId);
        if (note) {
          setEditingId(note.id);
          setTitle(note.title);
          setContent(note.content);
          setMeetingDate(toDateInput(note.meetingDate));
          setExpandedId(note.id);
        }
      }
    })();
  }, []);

  function resetForm() {
    setTitle("");
    setContent("");
    setMeetingDate(todayJakartaInput());
    setEditingId(null);
  }

  function startEdit(n: MomNote) {
    setEditingId(n.id);
    setTitle(n.title);
    setContent(n.content);
    setMeetingDate(toDateInput(n.meetingDate));
    setExpandedId(n.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (plainTextFromHtml(content).length < 5) {
      showToast("Isi catatan wajib diisi", "error");
      return;
    }
    setLoading(true);

    const isEdit = Boolean(editingId);
    const res = await fetch("/api/mom-notes", {
      method: isEdit ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        isEdit
          ? { id: editingId, title, content, meetingDate }
          : { title, content, meetingDate }
      ),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      showToast(data.error ?? "Gagal menyimpan", "error");
      return;
    }
    showToast(isEdit ? "Catatan MOM diperbarui" : "Catatan MOM disimpan", "success");
    resetForm();
    load();
  }

  async function handleDelete(id: string) {
    if (!confirm("Hapus catatan ini?")) return;
    const res = await fetch(`/api/mom-notes?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.error ?? "Gagal menghapus", "error");
      return;
    }
    showToast("Catatan dihapus", "success");
    if (editingId === id) resetForm();
    load();
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader
        title="Catatan MOM"
        subtitle="Minutes of Meeting — judul, tanggal, dan isi lengkap"
      />
      <Link href="/dashboard/information" className="text-sm text-blue-600 hover:underline">
        ← Information
      </Link>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4"
      >
        {editingId && (
          <div className="flex items-center justify-between gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-sm text-amber-900">
            <span>Mode edit catatan</span>
            <button type="button" onClick={resetForm} className="font-semibold underline">
              Batal
            </button>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
          <div>
            <label className="text-xs font-semibold text-slate-500">Judul catatan</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={INPUT_CLASS}
              placeholder="Contoh: MoM Evaluasi Operasional LBB"
              required
              minLength={3}
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-500">Tanggal rapat</label>
            <input
              type="date"
              value={meetingDate}
              onChange={(e) => setMeetingDate(e.target.value)}
              className={INPUT_CLASS}
              required
            />
          </div>
        </div>
        <div>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <label className="text-xs font-semibold text-slate-500">Isi catatan lengkap</label>
            <button
              type="button"
              onClick={() => {
                if (plainTextFromHtml(content).trim() && !confirm("Ganti isi catatan dengan template MOM?")) return;
                setContent(MOM_TEMPLATE);
              }}
              className="rounded-lg border border-[#503200]/30 bg-[#503200]/5 px-2.5 py-1 text-xs font-medium text-[#503200] hover:bg-[#503200]/10"
            >
              Pakai template MOM
            </button>
          </div>
          <RichTextEditor
            value={content}
            onChange={setContent}
            placeholder="Ringkasan diskusi, keputusan, action item..."
            minHeight={220}
            className="mt-1"
            suggestions={suggestions}
          />
          <p className="mt-1 text-xs text-slate-400">
            Ketik 3 huruf nama (atau @nama) untuk melengkapi otomatis nama lengkap &amp; PT — tekan Tab atau klik saran.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={loading} className="btn-primary w-full sm:w-auto">
            {loading ? "Menyimpan..." : editingId ? "Simpan Perubahan" : "Simpan Catatan"}
          </button>
        </div>
      </form>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-800">Daftar catatan</h2>
        {items.length === 0 ? (
          <p className="text-sm text-slate-400 italic rounded-xl border border-dashed border-slate-200 p-6 text-center">
            Belum ada catatan MOM
          </p>
        ) : (
          items.map((n) => {
            const open = expandedId === n.id;
            return (
              <div key={n.id} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <button
                  type="button"
                  className="w-full text-left px-4 py-3 hover:bg-slate-50 flex gap-3 items-start"
                  onClick={() => setExpandedId(open ? null : n.id)}
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-900">{n.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {new Date(n.meetingDate).toLocaleDateString("id-ID", {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                        timeZone: "Asia/Jakarta",
                      })}
                      {" · "}
                      {n.creator.name}
                    </p>
                    {!open && (
                      <p className="mt-1 line-clamp-2 text-sm text-slate-600">{plainTextFromHtml(n.content)}</p>
                    )}
                  </div>
                  <span className="text-xs text-slate-400 shrink-0">{open ? "▲" : "▼"}</span>
                </button>
                {open && (
                  <div className="px-4 pb-4 border-t border-slate-100 pt-3 space-y-3">
                    <RichTextView html={n.content} />
                    {canManage && (
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={() => startEdit(n)}
                          className="text-xs font-medium text-[#503200] hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(n.id)}
                          className="text-xs font-medium text-red-600 hover:underline"
                        >
                          Hapus
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

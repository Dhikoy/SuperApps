"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { INPUT_CLASS, StatusBadge } from "@/components/ui";
import { Select, type SelectOption } from "@/components/ui/Select";
import {
  TASK_BOARD_COLUMNS,
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  TASK_PRIORITY_STYLES,
  TASK_PRIORITY_WEIGHT,
  TASK_STATUS_LABELS,
  TASK_TIER_LABELS,
  emptyTaskForm,
  isWebsiteStabilityRole,
  type TaskAccessTier,
  type TaskFormData,
  type TaskRow,
} from "@/lib/tasks-shared";
import { ROLE_LABELS, type Role } from "@/lib/roles";
import { useCompanies } from "@/hooks/useCompanies";
import type { TaskPriority, TaskStatus } from "@/generated/prisma/enums";
import { RichTextEditor } from "@/components/RichTextEditor";
import { RichTextView } from "@/components/RichTextView";
import { plainTextFromHtml } from "@/lib/rich-text";

type Employee = { nik: string; name: string; company: string; role: string };

type TaskPanelProps = {
  canManage: boolean;
  canViewAll: boolean;
  userNik: string;
  userRole: Role;
  accessTier: TaskAccessTier;
};

type ModalState = { mode: "create" } | { mode: "task"; taskId: string } | null;

type SortMode = "default" | "priority" | "dueDate";

type ViewMode = "board" | "list";

const UNASSIGNED = "__none__";

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDueDate(iso: string, isDone: boolean) {
  const target = new Date(iso);
  const now = new Date();
  const targetDay = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffTime = targetDay.getTime() - today.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

  const formatted = target.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  });

  if (isDone) {
    return {
      label: formatted,
      className: "bg-slate-100 text-slate-500 border border-slate-200",
    };
  }

  if (diffDays < 0) {
    const daysOverdue = Math.abs(diffDays);
    return {
      label: daysOverdue === 1 ? "Terlambat 1 hari" : `Terlambat ${daysOverdue} hari`,
      className: "bg-rose-50 text-rose-700 border border-rose-200 font-semibold",
    };
  }

  if (diffDays === 0) {
    return {
      label: "Hari ini",
      className: "bg-amber-50 text-amber-800 border border-amber-300 font-semibold",
    };
  }

  if (diffDays === 1) {
    return {
      label: "Besok",
      className: "bg-[#fdf6e8] text-[#503200] border border-[#e8dfd0] font-medium",
    };
  }

  return {
    label: formatted,
    className: "bg-slate-50 text-slate-600 border border-slate-200",
  };
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

const AVATAR_COLORS = [
  "#8a3b12",
  "#1d4ed8",
  "#047857",
  "#7e22ce",
  "#b91c1c",
  "#0f766e",
  "#be185d",
  "#4338ca",
];

function avatarColor(nik: string) {
  const sum = [...nik].reduce((total, c) => (total * 31 + c.charCodeAt(0)) >>> 0, 7);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

const STATUS_OPTIONS: SelectOption[] = TASK_BOARD_COLUMNS.map((c) => ({
  value: c.status,
  label: c.label,
  color: c.color,
}));

const PRIORITY_COLORS: Record<TaskPriority, string> = {
  LOW: "#94a3b8",
  MEDIUM: "#b08947",
  HIGH: "#f59e0b",
  URGENT: "#e11d48",
};

const PRIORITY_OPTIONS: SelectOption[] = TASK_PRIORITIES.map((p) => ({
  value: p,
  label: TASK_PRIORITY_LABELS[p],
  color: PRIORITY_COLORS[p],
}));

const SORT_OPTIONS: SelectOption[] = [
  { value: "default", label: "Urutan: Terbaru" },
  { value: "priority", label: "Prioritas Tertinggi" },
  { value: "dueDate", label: "Batas Waktu Terdekat" },
];

const companyOption = (pt: string, index: number): SelectOption => ({
  value: pt,
  label: pt,
  color: AVATAR_COLORS[index % AVATAR_COLORS.length],
});

const personOption = (p: { nik: string; name: string }): SelectOption => ({
  value: p.nik,
  label: p.name,
  color: avatarColor(p.nik),
  badge: initials(p.name),
});

function tabClass(active: boolean) {
  return `flex-1 whitespace-nowrap border-b-2 px-1 py-2 text-xs font-medium sm:px-3 sm:text-sm transition-colors ${
    active ? "border-[#503200] text-[#503200]" : "border-transparent text-slate-500 hover:text-slate-700"
  }`;
}

function chipClass(active: boolean) {
  return `rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
    active
      ? "bg-[#503200] text-white shadow-sm"
      : "bg-white text-slate-700 ring-1 ring-[#e8dfd0] hover:bg-[#fdf6e8]"
  }`;
}

export function TaskPanel({ canManage, canViewAll, userNik, userRole, accessTier }: TaskPanelProps) {
  const { companies } = useCompanies();
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [ptFilter, setPtFilter] = useState("");
  const [picFilter, setPicFilter] = useState("");
  const [quickFilter, setQuickFilter] = useState<"all" | "my" | "urgent" | "overdue">("all");
  const [sortBy, setSortBy] = useState<SortMode>("default");
  const [viewMode, setViewMode] = useState<ViewMode>("board");
  const [search, setSearch] = useState("");
  const [mobileColumn, setMobileColumn] = useState<TaskStatus>("BELUM_MULAI");

  const [quickTitle, setQuickTitle] = useState("");
  const [quickCompany, setQuickCompany] = useState("BCI");
  const [quickAssignee, setQuickAssignee] = useState("");
  const [quickPriority, setQuickPriority] = useState<TaskPriority>("MEDIUM");
  const [quickSaving, setQuickSaving] = useState(false);

  const [modal, setModal] = useState<ModalState>(null);
  const [modalTab, setModalTab] = useState<"detail" | "progress">("detail");
  const [form, setForm] = useState<TaskFormData>(emptyTaskForm("BCI"));
  const [savedForm, setSavedForm] = useState(form);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState("");
  const [progressNote, setProgressNote] = useState("");
  const [progressStatus, setProgressStatus] = useState<TaskStatus>("PROSES");
  const [progressSaving, setProgressSaving] = useState(false);
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [subtaskSaving, setSubtaskSaving] = useState(false);

  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<TaskStatus | null>(null);

  const loadTasks = useCallback(async () => {
    setError("");
    try {
      const res = await fetch("/api/tasks");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal memuat task");
      setTasks(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat task");
      setTasks([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  useEffect(() => {
    if (!canManage) return;
    fetch("/api/users")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) setEmployees(data);
      })
      .catch(() => {});
  }, [canManage]);

  useEffect(() => {
    if (companies.length > 0 && !companies.includes(quickCompany)) setQuickCompany(companies[0]);
  }, [companies, quickCompany]);

  useEffect(() => {
    if (!modal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const ptTasks = useMemo(
    () => (ptFilter ? tasks.filter((t) => t.company === ptFilter) : tasks),
    [tasks, ptFilter]
  );

  const people = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of ptTasks) if (t.assignee) map.set(t.assignee.nik, t.assignee.name);
    return [...map.entries()].map(([nik, name]) => ({ nik, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [ptTasks]);

  const hasUnassigned = ptTasks.some((t) => !t.assigneeId);

  const allCount = ptTasks.length;
  const myCount = ptTasks.filter((t) => t.assigneeId === userNik).length;
  const activeCount = ptTasks.filter((t) => t.status !== "DONE").length;
  const inProgressCount = ptTasks.filter((t) => t.status === "PROSES" || t.status === "ON_PROSES").length;
  const reviewCount = ptTasks.filter((t) => t.status === "ON_REVIEW").length;

  const urgentCount = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return ptTasks.filter((t) => {
      if (t.status === "DONE" || !t.dueDate) return false;
      const d = new Date(t.dueDate);
      const targetDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      const diff = Math.round((targetDay - today) / 86400000);
      return diff <= 2;
    }).length;
  }, [ptTasks]);

  const overdueCount = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return ptTasks.filter((t) => {
      if (t.status === "DONE" || !t.dueDate) return false;
      const d = new Date(t.dueDate);
      const targetDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      return targetDay < today;
    }).length;
  }, [ptTasks]);

  const visibleTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    const filtered = ptTasks.filter((t) => {
      if (picFilter && (picFilter === UNASSIGNED ? !!t.assigneeId : t.assigneeId !== picFilter)) {
        return false;
      }

      if (quickFilter === "my" && t.assigneeId !== userNik) {
        return false;
      }

      if (quickFilter === "urgent") {
        if (t.status === "DONE" || !t.dueDate) return false;
        const d = new Date(t.dueDate);
        const targetDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
        const diff = Math.round((targetDay - today) / 86400000);
        if (diff > 2) return false;
      }

      if (quickFilter === "overdue") {
        if (t.status === "DONE" || !t.dueDate) return false;
        const d = new Date(t.dueDate);
        const targetDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
        if (targetDay >= today) return false;
      }

      if (q) {
        const matches = [t.title, plainTextFromHtml(t.description ?? ""), t.assignee?.name ?? ""].some((text) =>
          text.toLowerCase().includes(q)
        );
        if (!matches) return false;
      }

      return true;
    });

    if (sortBy === "priority") {
      return [...filtered].sort((a, b) => {
        const diff = (TASK_PRIORITY_WEIGHT[b.priority] ?? 2) - (TASK_PRIORITY_WEIGHT[a.priority] ?? 2);
        if (diff !== 0) return diff;
        if (a.dueDate && b.dueDate) return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
    }

    if (sortBy === "dueDate") {
      return [...filtered].sort((a, b) => {
        if (a.dueDate && b.dueDate) {
          const diff = new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
          if (diff !== 0) return diff;
        }
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
        return (TASK_PRIORITY_WEIGHT[b.priority] ?? 2) - (TASK_PRIORITY_WEIGHT[a.priority] ?? 2);
      });
    }

    return filtered;
  }, [ptTasks, picFilter, quickFilter, userNik, search, sortBy]);

  const activeTask = modal?.mode === "task" ? tasks.find((t) => t.id === modal.taskId) ?? null : null;
  const assignableEmployees = useMemo(() => {
    if (accessTier === 1) return employees;
    if (accessTier === 2) return employees.filter((e) => e.role === "STAFF" || e.nik === userNik);
    return [];
  }, [employees, accessTier, userNik]);
  const formEmployees = assignableEmployees.filter((e) => e.company === form.company);
  const quickEmployees = assignableEmployees.filter((e) => e.company === quickCompany);

  function isAssignee(task: TaskRow) {
    return task.assigneeId === userNik;
  }

  function canMove(task: TaskRow) {
    return canManage || isAssignee(task);
  }

  function canEditSubtaskList(task: TaskRow) {
    return canManage || isAssignee(task);
  }

  function selectPt(pt: string) {
    setPtFilter(pt);
    setPicFilter("");
    if (pt) {
      setQuickCompany(pt);
      setQuickAssignee("");
    }
  }

  function openCreate() {
    const draft: TaskFormData = {
      ...emptyTaskForm(quickCompany),
      title: quickTitle.trim(),
      assigneeId: quickAssignee,
      priority: quickPriority,
      dueDate: "",
    };
    setForm(draft);
    setSavedForm(draft);
    setModalTab("detail");
    setProgressNote("");
    setSubtaskTitle("");
    setModalError("");
    setModal({ mode: "create" });
  }

  async function quickAdd() {
    setQuickSaving(true);
    setError("");
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...emptyTaskForm(quickCompany),
          title: quickTitle.trim(),
          assigneeId: quickAssignee,
          priority: quickPriority,
          dueDate: null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal menambah task");
      setQuickTitle("");
      setMobileColumn("BELUM_MULAI");
      await loadTasks();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menambah task");
    } finally {
      setQuickSaving(false);
    }
  }

  function closeModal() {
    const text = (f: TaskFormData) => JSON.stringify({ ...f, description: plainTextFromHtml(f.description) });
    const unsaved =
      text(form) !== text(savedForm) ||
      plainTextFromHtml(progressNote) !== "" ||
      subtaskTitle.trim() !== "";
    if (unsaved && !confirm("Ada perubahan yang belum disimpan. Tutup saja?")) return;
    setModal(null);
  }

  function openTask(task: TaskRow) {
    const current: TaskFormData = {
      title: task.title,
      description: task.description ?? "",
      company: task.company,
      status: task.status,
      priority: task.priority ?? "MEDIUM",
      assigneeId: task.assigneeId ?? "",
      dueDate: task.dueDate ? task.dueDate.slice(0, 10) : "",
    };
    setForm(current);
    setSavedForm(current);
    setModalTab(canManage ? "detail" : "progress");
    setProgressNote("");
    setSubtaskTitle("");
    setProgressStatus(task.status === "ON_PROSES" ? "PROSES" : task.status);
    setModalError("");
    setModal({ mode: "task", taskId: task.id });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !modal) return;
    setSaving(true);
    setModalError("");
    try {
      const editing = modal.mode === "task";
      const payload = {
        ...form,
        dueDate: form.dueDate ? form.dueDate : null,
      };
      const res = await fetch(editing ? `/api/tasks/${modal.taskId}` : "/api/tasks", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal menyimpan task");
      if (!editing) setQuickTitle("");
      setModal(null);
      await loadTasks();
    } catch (e) {
      setModalError(e instanceof Error ? e.message : "Gagal menyimpan task");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(task: TaskRow) {
    if (!canManage || !confirm(`Hapus task "${task.title}"?`)) return;
    const res = await fetch(`/api/tasks/${task.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setModalError(data.error ?? "Gagal menghapus task");
      return;
    }
    setModal(null);
    await loadTasks();
  }

  async function handleProgressSubmit(task: TaskRow) {
    if (!plainTextFromHtml(progressNote).trim()) {
      setModalError("Catatan progress wajib diisi");
      return;
    }
    setProgressSaving(true);
    setModalError("");
    try {
      const res = await fetch(`/api/tasks/${task.id}/progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: progressNote, status: progressStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal menyimpan progress");
      setProgressNote("");
      setForm((f) => ({ ...f, status: progressStatus }));
      setSavedForm((f) => ({ ...f, status: progressStatus }));
      await loadTasks();
    } catch (e) {
      setModalError(e instanceof Error ? e.message : "Gagal menyimpan progress");
    } finally {
      setProgressSaving(false);
    }
  }

  async function handleAddSubtask(task: TaskRow) {
    const title = subtaskTitle.trim();
    if (!title || !canEditSubtaskList(task)) return;
    setSubtaskSaving(true);
    setModalError("");
    try {
      const res = await fetch(`/api/tasks/${task.id}/subtasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal menambah subtask");
      setSubtaskTitle("");
      await loadTasks();
    } catch (e) {
      setModalError(e instanceof Error ? e.message : "Gagal menambah subtask");
    } finally {
      setSubtaskSaving(false);
    }
  }

  async function handleToggleSubtask(task: TaskRow, subtaskId: string, currentDone: boolean) {
    if (!canMove(task)) return;
    const previous = tasks;
    setTasks((list) =>
      list.map((t) =>
        t.id === task.id
          ? {
              ...t,
              subtasks: (t.subtasks ?? []).map((s) =>
                s.id === subtaskId ? { ...s, isDone: !currentDone } : s
              ),
            }
          : t
      )
    );
    const res = await fetch(`/api/tasks/${task.id}/subtasks`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subtaskId, isDone: !currentDone }),
    });
    if (!res.ok) {
      setTasks(previous);
      const data = await res.json().catch(() => ({}));
      setModalError(data.error ?? "Gagal memperbarui subtask");
    }
  }

  async function handleDeleteSubtask(task: TaskRow, subtaskId: string) {
    if (!canEditSubtaskList(task)) return;
    const previous = tasks;
    setTasks((list) =>
      list.map((t) =>
        t.id === task.id
          ? {
              ...t,
              subtasks: (t.subtasks ?? []).filter((s) => s.id !== subtaskId),
            }
          : t
      )
    );
    const res = await fetch(`/api/tasks/${task.id}/subtasks?subtaskId=${encodeURIComponent(subtaskId)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      setTasks(previous);
      const data = await res.json().catch(() => ({}));
      setModalError(data.error ?? "Gagal menghapus subtask");
    }
  }

  async function moveTask(taskId: string, status: TaskStatus) {
    const task = tasks.find((t) => t.id === taskId);
    if (!task || !canMove(task)) return;
    const column = TASK_BOARD_COLUMNS.find((c) => c.status === status);
    if (column?.includes.includes(task.status)) return;

    const previous = tasks;
    setTasks((list) => list.map((t) => (t.id === taskId ? { ...t, status } : t)));
    setError("");
    const res = canManage
      ? await fetch(`/api/tasks/${taskId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        })
      : await fetch(`/api/tasks/${taskId}/progress`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ note: `Status dipindah ke ${TASK_STATUS_LABELS[status]}`, status }),
        });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Gagal memindahkan task");
      setTasks(previous);
      return;
    }
    void loadTasks();
  }

  function renderSubtaskSummary(task: TaskRow) {
    const list = task.subtasks ?? [];
    if (list.length === 0) return null;
    const doneCount = list.filter((s) => s.isDone).length;
    const pct = Math.round((doneCount / list.length) * 100);
    const allDone = doneCount === list.length;

    return (
      <div className="mt-2 flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#e8dfd0]">
          <div
            className={`h-full rounded-full transition-all ${allDone ? "bg-emerald-600" : "bg-[#503200]"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className={`text-[10px] font-semibold ${allDone ? "text-emerald-700" : "text-slate-500"}`}>
          ✓ {doneCount}/{list.length}
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Papan Task Tim</h1>
          <p className="mt-1 text-sm text-slate-500">
            {accessTier === 1
              ? "Akses penuh seluruh task perusahaan · klik kartu untuk membuka"
              : accessTier === 2
                ? "Task Anda & Staff · klik kartu untuk membuka"
                : "Task pribadi Anda · klik kartu untuk update progress"}
            {viewMode === "board" && (
              <span className="hidden sm:inline"> · seret kartu ke kolom lain untuk ganti status</span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg border border-[#e8dfd0] bg-[#fdf6e8] px-3 py-1.5 text-xs font-semibold text-[#503200]">
            Tingkat {accessTier} · {TASK_TIER_LABELS[accessTier]} ({ROLE_LABELS[userRole]})
          </span>
          {isWebsiteStabilityRole(userRole) && (
            <span className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900">
              {userRole === "SUPER_ADMIN"
                ? "Otoritas Penuh & Kestabilan Website"
                : "Otoritas Teknis & Kestabilan Website"}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[#e8dfd0] bg-white px-4 py-3 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Total Task Aktif</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-slate-900">{activeCount}</span>
            <span className="text-xs text-slate-500">dari {allCount} task</span>
          </div>
        </div>
        <div className="rounded-xl border border-[#e8dfd0] bg-white px-4 py-3 shadow-sm">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            <p className="text-xs font-medium text-slate-500">Sedang Dikerjakan</p>
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900">{inProgressCount}</p>
        </div>
        <div className="rounded-xl border border-[#e8dfd0] bg-white px-4 py-3 shadow-sm">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-indigo-500" />
            <p className="text-xs font-medium text-slate-500">Menunggu Review</p>
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900">{reviewCount}</p>
        </div>
        <button
          type="button"
          onClick={() => setQuickFilter((f) => (f === "overdue" ? "all" : "overdue"))}
          className={`rounded-xl border px-4 py-3 text-left shadow-sm transition-colors ${
            quickFilter === "overdue"
              ? "border-rose-300 bg-rose-50/70"
              : "border-[#e8dfd0] bg-white hover:bg-[#fdf6e8]/50"
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Tenggat Terlewat</p>
            {overdueCount > 0 && <span className="h-2 w-2 rounded-full bg-rose-600" />}
          </div>
          <p className={`mt-1 font-mono text-2xl font-bold ${overdueCount > 0 ? "text-rose-700" : "text-slate-900"}`}>
            {overdueCount}
          </p>
        </button>
      </div>

      <div className="space-y-3">
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 py-0.5">
          <button type="button" onClick={() => selectPt("")} className={`shrink-0 ${chipClass(!ptFilter)}`}>
            Semua PT
          </button>
          {companies.map((pt) => (
            <button
              key={pt}
              type="button"
              onClick={() => selectPt(pt)}
              className={`shrink-0 ${chipClass(ptFilter === pt)}`}
            >
              {pt}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setQuickFilter("all")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              quickFilter === "all"
                ? "bg-[#503200] text-white shadow-sm"
                : "bg-white text-slate-600 border border-[#e8dfd0] hover:bg-[#fdf6e8]"
            }`}
          >
            Semua ({allCount})
          </button>
          <button
            type="button"
            onClick={() => setQuickFilter("my")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              quickFilter === "my"
                ? "bg-[#503200] text-white shadow-sm"
                : "bg-white text-slate-600 border border-[#e8dfd0] hover:bg-[#fdf6e8]"
            }`}
          >
            Tugasku ({myCount})
          </button>
          <button
            type="button"
            onClick={() => setQuickFilter("urgent")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              quickFilter === "urgent"
                ? "bg-[#503200] text-white shadow-sm"
                : "bg-white text-slate-600 border border-[#e8dfd0] hover:bg-[#fdf6e8]"
            }`}
          >
            Mendekati Batas Waktu ({urgentCount})
          </button>
          <button
            type="button"
            onClick={() => setQuickFilter("overdue")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              quickFilter === "overdue"
                ? "bg-rose-700 text-white shadow-sm"
                : overdueCount > 0
                  ? "bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
                  : "bg-white text-slate-600 border border-[#e8dfd0] hover:bg-[#fdf6e8]"
            }`}
          >
            Terlambat ({overdueCount})
          </button>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul, detail, atau nama PIC..."
            aria-label="Cari task"
            className={`${INPUT_CLASS} sm:flex-1`}
          />
          {canViewAll && (
            <Select
              value={picFilter}
              onChange={setPicFilter}
              label="Filter PIC"
              className="sm:w-52"
              options={[
                { value: "", label: "Semua orang" },
                ...(hasUnassigned ? [{ value: UNASSIGNED, label: "Belum ditugaskan", color: "#94a3b8" }] : []),
                ...people.map(personOption),
              ]}
            />
          )}
          <Select
            value={sortBy}
            onChange={(mode) => setSortBy(mode as SortMode)}
            label="Urutkan task"
            className="sm:w-52"
            options={SORT_OPTIONS}
          />
          <div className="inline-flex shrink-0 rounded-lg border border-[#e8dfd0] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("board")}
              aria-pressed={viewMode === "board"}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === "board"
                  ? "bg-[#503200] text-white"
                  : "text-slate-600 hover:bg-[#fdf6e8]"
              }`}
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v12a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v8a2 2 0 01-2 2h-2a2 2 0 01-2-2V6z" />
              </svg>
              Board
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-pressed={viewMode === "list"}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === "list"
                  ? "bg-[#503200] text-white"
                  : "text-slate-600 hover:bg-[#fdf6e8]"
              }`}
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
              List
            </button>
          </div>
        </div>
      </div>

      {canManage && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (quickTitle.trim()) void quickAdd();
            else openCreate();
          }}
          className="flex flex-wrap items-center gap-2 rounded-xl border border-[#e8dfd0] bg-white p-3 shadow-sm"
        >
          <input
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder="Ketik task baru lalu tekan Enter..."
            aria-label="Judul task baru"
            className="min-w-[200px] flex-1 rounded-lg px-3 py-2 text-sm outline-[#503200]"
          />
          <Select
            value={quickCompany}
            onChange={(pt) => {
              setQuickCompany(pt);
              setQuickAssignee("");
            }}
            label="PT task baru"
            options={companies.map(companyOption)}
          />
          <Select
            value={quickPriority}
            onChange={(p) => setQuickPriority(p as TaskPriority)}
            label="Prioritas task baru"
            options={PRIORITY_OPTIONS}
          />
          <Select
            value={quickAssignee}
            onChange={setQuickAssignee}
            label="PIC task baru"
            className="w-[200px]"
            options={[{ value: "", label: "Belum ditugaskan" }, ...quickEmployees.map(personOption)]}
          />
          <button type="submit" disabled={quickSaving} className="btn-primary !py-2">
            {quickSaving ? "Menambah..." : "Tambah"}
          </button>
          <button type="button" onClick={openCreate} className="btn-secondary !py-2">
            Isi detail
          </button>
        </form>
      )}

      {error && (
        <p className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Memuat task...</p>
      ) : viewMode === "list" ? (
        <div className="overflow-x-auto rounded-xl border border-[#e8dfd0] bg-white shadow-sm">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#e8dfd0] bg-[#fdf6e8]/60 text-xs font-semibold uppercase tracking-wide text-[#503200]">
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">PT</th>
                <th className="px-4 py-3">PIC</th>
                <th className="px-4 py-3">Prioritas</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Batas Waktu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleTasks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                    {visibleTasks.length < tasks.length
                      ? "Tidak ada task yang cocok dengan filter saat ini"
                      : "Belum ada task"}
                  </td>
                </tr>
              ) : (
                visibleTasks.map((task) => {
                  const priority = task.priority ?? "MEDIUM";
                  const currentStatus = task.status === "ON_PROSES" ? "PROSES" : task.status;
                  const subtasks = task.subtasks ?? [];
                  const doneSubtasks = subtasks.filter((s) => s.isDone).length;

                  return (
                    <tr
                      key={task.id}
                      onClick={() => openTask(task)}
                      className="cursor-pointer transition-colors hover:bg-[#fdf6e8]/40"
                    >
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900">{task.title}</span>
                          {isAssignee(task) && (
                            <span className="rounded bg-[#fdf6e8] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#503200]">
                              Anda
                            </span>
                          )}
                          {subtasks.length > 0 && (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                doneSubtasks === subtasks.length
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              ✓ {doneSubtasks}/{subtasks.length}
                            </span>
                          )}
                        </div>
                        {task.description && (
                          <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-slate-500">
                            {plainTextFromHtml(task.description)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded bg-[#fdf6e8] px-2 py-0.5 text-[11px] font-semibold text-[#503200]">
                          {task.company}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {task.assignee ? (
                          <div className="flex items-center gap-2">
                            <span
                              style={{ backgroundColor: avatarColor(task.assignee.nik) }}
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                            >
                              {initials(task.assignee.name)}
                            </span>
                            <span className="text-slate-700">{task.assignee.name}</span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Belum ditugaskan</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`rounded px-2 py-0.5 text-[11px] ${TASK_PRIORITY_STYLES[priority]}`}>
                          {TASK_PRIORITY_LABELS[priority]}
                        </span>
                      </td>
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        {canMove(task) ? (
                          <Select
                            pill
                            value={currentStatus}
                            onChange={(status) => void moveTask(task.id, status as TaskStatus)}
                            label={`Status ${task.title}`}
                            options={STATUS_OPTIONS}
                          />
                        ) : (
                          <StatusBadge status={task.status} />
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {task.dueDate ? (
                          (() => {
                            const info = formatDueDate(task.dueDate, task.status === "DONE");
                            return (
                              <span className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] ${info.className}`}>
                                {info.label}
                              </span>
                            );
                          })()
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <>
        <div className="flex overflow-x-auto border-b border-[#e8dfd0] sm:hidden">
          {TASK_BOARD_COLUMNS.map((col) => (
            <button
              key={col.status}
              type="button"
              aria-pressed={mobileColumn === col.status}
              onClick={() => setMobileColumn(col.status)}
              className={tabClass(mobileColumn === col.status)}
            >
              {col.label} ({visibleTasks.filter((t) => col.includes.includes(t.status)).length})
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {TASK_BOARD_COLUMNS.map((col) => {
            const colTasks = visibleTasks.filter((t) => col.includes.includes(t.status));
            const highlighted = dragOver === col.status && dragId !== null;
            return (
              <div
                key={col.status}
                onDragOver={(e) => {
                  if (!dragId) return;
                  e.preventDefault();
                  setDragOver(col.status);
                }}
                onDragLeave={() => setDragOver((s) => (s === col.status ? null : s))}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData("text/plain") || dragId;
                  setDragOver(null);
                  setDragId(null);
                  if (id) void moveTask(id, col.status);
                }}
                className={`flex-col rounded-xl border bg-white/70 p-3 transition-colors sm:flex sm:max-h-[75dvh] ${
                  mobileColumn === col.status ? "flex" : "hidden"
                } ${
                  highlighted ? "border-[#503200] bg-[#fdf6e8]" : "border-[#e8dfd0]"
                }`}
              >
                <div className="mb-3 hidden items-center justify-between px-1 sm:flex">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: col.color }} />
                    <h2 className="font-semibold text-slate-800">{col.label}</h2>
                  </div>
                  <span className="font-mono text-xs text-slate-600">{colTasks.length}</span>
                </div>
                <div className="min-h-0 space-y-2 sm:-mr-1 sm:overflow-y-auto sm:pr-1">
                  {colTasks.length === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-500">
                      {visibleTasks.length < tasks.length
                        ? "Tidak ada task yang cocok"
                        : col.status === "BELUM_MULAI" && canManage
                          ? "Tambah task lewat kolom di atas"
                          : "Belum ada task"}
                    </p>
                  ) : (
                    colTasks.map((task) => {
                      const priority = task.priority ?? "MEDIUM";
                      return (
                        <div
                          key={task.id}
                          draggable={canMove(task)}
                          onDragStart={(e) => {
                            e.dataTransfer.setData("text/plain", task.id);
                            e.dataTransfer.effectAllowed = "move";
                            setDragId(task.id);
                          }}
                          onDragEnd={() => {
                            setDragId(null);
                            setDragOver(null);
                          }}
                          onClick={() => openTask(task)}
                          className={`rounded-lg border border-slate-200 border-l-4 bg-white p-3 shadow-sm transition hover:shadow-md ${
                            task.status === "DONE"
                              ? "border-l-emerald-500"
                              : task.status === "ON_REVIEW"
                                ? "border-l-indigo-500"
                                : task.status === "BELUM_MULAI"
                                  ? "border-l-slate-300"
                                  : "border-l-amber-500"
                          } ${dragId === task.id ? "opacity-50" : ""} ${canMove(task) ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"}`}
                        >
                          {/* Bukan <button>: Firefox tidak bisa menyeret lewat tombol */}
                          <div
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key !== "Enter" && e.key !== " ") return;
                              e.preventDefault();
                              openTask(task);
                            }}
                            className="rounded outline-offset-4 outline-[#503200]"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-semibold text-slate-900">
                                {task.title}
                                {isAssignee(task) && (
                                  <span className="ml-2 rounded bg-[#fdf6e8] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#503200]">
                                    Anda
                                  </span>
                                )}
                              </p>
                            </div>
                            {task.description && (
                              <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                                {plainTextFromHtml(task.description)}
                              </p>
                            )}
                            {renderSubtaskSummary(task)}
                          </div>
                            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                              <div className="mr-auto flex flex-wrap items-center gap-1.5">
                                <span className="rounded bg-[#fdf6e8] px-2 py-0.5 text-[11px] font-semibold text-[#503200]">
                                  {task.company}
                                </span>
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] ${TASK_PRIORITY_STYLES[priority]}`}
                                >
                                  {TASK_PRIORITY_LABELS[priority]}
                                </span>
                                {task.dueDate && (() => {
                                  const info = formatDueDate(task.dueDate, task.status === "DONE");
                                  return (
                                    <span
                                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] ${info.className}`}
                                    >
                                      <svg
                                        className="h-3 w-3 shrink-0"
                                        fill="none"
                                        viewBox="0 0 24 24"
                                        stroke="currentColor"
                                        strokeWidth={2}
                                      >
                                        <path
                                          strokeLinecap="round"
                                          strokeLinejoin="round"
                                          d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                                        />
                                      </svg>
                                      {info.label}
                                    </span>
                                  );
                                })()}
                              </div>
                              {canMove(task) && (
                                <span
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex sm:hidden sm:pointer-coarse:inline-flex"
                                >
                                  <Select
                                    pill
                                    value={col.status}
                                    onChange={(status) => void moveTask(task.id, status as TaskStatus)}
                                    label={`Status ${task.title}`}
                                    options={STATUS_OPTIONS}
                                  />
                                </span>
                              )}
                              {task.assignee ? (
                                <span
                                  title={task.assignee.name}
                                  style={{ backgroundColor: avatarColor(task.assignee.nik) }}
                                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                                >
                                  {initials(task.assignee.name)}
                                </span>
                              ) : (
                                <span className="text-[11px] text-slate-500">Belum ditugaskan</span>
                              )}
                            </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
        </>
      )}

      {modal && (
        <div
          className="fixed inset-0 z-[150] flex items-start justify-center overflow-y-auto bg-black/40 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={modal.mode === "create" ? "Tambah task" : "Detail task"}
            className="my-8 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  {modal.mode === "create" ? "Tambah Task Baru" : canManage ? "Edit Task" : activeTask?.title}
                </h2>
                {activeTask && (
                  <p className="mt-0.5 text-xs text-slate-500">
                    {activeTask.company} · {activeTask.assignee?.name ?? "Belum ditugaskan"} · diperbarui{" "}
                    {formatDate(activeTask.updatedAt)}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Tutup"
              >
                ✕
              </button>
            </div>

            {activeTask && (
              <div className="mb-5 flex border-b border-slate-200">
                <button
                  type="button"
                  aria-pressed={modalTab === "detail"}
                  onClick={() => setModalTab("detail")}
                  className={tabClass(modalTab === "detail")}
                >
                  Detail
                </button>
                <button
                  type="button"
                  aria-pressed={modalTab === "progress"}
                  onClick={() => setModalTab("progress")}
                  className={tabClass(modalTab === "progress")}
                >
                  Progress ({activeTask.progressLogs?.length ?? 0})
                </button>
              </div>
            )}

            <div className={`space-y-5 ${modalTab === "detail" ? "" : "hidden"}`}>
              {canManage ? (
                <form onSubmit={handleSave} className="space-y-4">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Judul Pekerjaan</label>
                    <input
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      className={INPUT_CLASS}
                      placeholder="Judul task"
                      autoFocus={modal.mode === "create" && !form.title}
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Detail Pekerjaan</label>
                    <RichTextEditor
                      value={form.description}
                      onChange={(html) => setForm({ ...form, description: html })}
                      placeholder="Deskripsi / detail pekerjaan..."
                      minHeight={100}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">PT</label>
                      <Select
                        value={form.company}
                        onChange={(company) => setForm({ ...form, company, assigneeId: "" })}
                        label="PT"
                        className="w-full"
                        options={companies.map(companyOption)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">PIC</label>
                      <Select
                        value={form.assigneeId}
                        onChange={(assigneeId) => setForm({ ...form, assigneeId })}
                        label="PIC"
                        className="w-full"
                        options={[{ value: "", label: "Belum ditugaskan" }, ...formEmployees.map(personOption)]}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">Status</label>
                      <Select
                        value={form.status === "ON_PROSES" ? "PROSES" : form.status}
                        onChange={(status) => setForm({ ...form, status: status as TaskStatus })}
                        label="Status"
                        className="w-full"
                        options={STATUS_OPTIONS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">Prioritas</label>
                      <Select
                        value={form.priority}
                        onChange={(priority) => setForm({ ...form, priority: priority as TaskPriority })}
                        label="Prioritas"
                        className="w-full"
                        options={PRIORITY_OPTIONS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">Batas Waktu (Due Date)</label>
                      <input
                        type="date"
                        value={form.dueDate}
                        onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                  {modalError && <p role="alert" className="text-sm text-red-600">{modalError}</p>}
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="submit" disabled={saving} className="btn-primary">
                      {saving ? "Menyimpan..." : modal.mode === "create" ? "Tambah Task" : "Simpan Perubahan"}
                    </button>
                    <button type="button" onClick={closeModal} className="btn-secondary">
                      Batal
                    </button>
                    {activeTask && (
                      <button
                        type="button"
                        onClick={() => handleDelete(activeTask)}
                        className="ml-auto text-sm font-medium text-red-600 hover:underline"
                      >
                        Hapus task
                      </button>
                    )}
                  </div>
                </form>
              ) : (
                activeTask && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={activeTask.status} />
                      <span
                        className={`rounded px-2 py-0.5 text-xs ${TASK_PRIORITY_STYLES[activeTask.priority ?? "MEDIUM"]}`}
                      >
                        Prioritas: {TASK_PRIORITY_LABELS[activeTask.priority ?? "MEDIUM"]}
                      </span>
                      {activeTask.dueDate && (() => {
                        const info = formatDueDate(activeTask.dueDate, activeTask.status === "DONE");
                        return (
                          <span
                            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs ${info.className}`}
                          >
                            <svg
                              className="h-3.5 w-3.5 shrink-0"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                              />
                            </svg>
                            Batas Waktu: {info.label}
                          </span>
                        );
                      })()}
                    </div>
                    {activeTask.description ? (
                      <RichTextView html={activeTask.description} />
                    ) : (
                      <p className="text-sm text-slate-500">Tidak ada detail.</p>
                    )}
                  </div>
                )
              )}

              {activeTask && (
                <div className="rounded-xl border border-[#e8dfd0] bg-[#fdf6e8]/30 p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">Checklist Sub-task</h3>
                    {(activeTask.subtasks?.length ?? 0) > 0 && (
                      <span className="text-xs font-medium text-[#503200]">
                        {activeTask.subtasks?.filter((s) => s.isDone).length}/{activeTask.subtasks?.length} selesai
                      </span>
                    )}
                  </div>

                  {(activeTask.subtasks?.length ?? 0) > 0 && (
                    <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-[#e8dfd0]">
                      <div
                        className="h-full rounded-full bg-[#503200] transition-all"
                        style={{
                          width: `${Math.round(
                            ((activeTask.subtasks?.filter((s) => s.isDone).length ?? 0) /
                              (activeTask.subtasks?.length ?? 1)) *
                              100
                          )}%`,
                        }}
                      />
                    </div>
                  )}

                  {(activeTask.subtasks?.length ?? 0) === 0 ? (
                    <p className="text-xs text-slate-500">Belum ada sub-task.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {activeTask.subtasks?.map((sub) => (
                        <li
                          key={sub.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[#e8dfd0] bg-white px-3 py-2 text-sm"
                        >
                          <label className="flex flex-1 cursor-pointer items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={sub.isDone}
                              disabled={!canMove(activeTask)}
                              onChange={() => void handleToggleSubtask(activeTask, sub.id, sub.isDone)}
                              className="h-4 w-4 rounded border-slate-300 accent-[#503200]"
                            />
                            <span className={sub.isDone ? "text-slate-400 line-through" : "text-slate-800"}>
                              {sub.title}
                            </span>
                          </label>
                          {canEditSubtaskList(activeTask) && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteSubtask(activeTask, sub.id)}
                              className="rounded p-1 text-xs text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              aria-label={`Hapus subtask ${sub.title}`}
                            >
                              ✕
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}

                  {canEditSubtaskList(activeTask) && (
                    <div className="mt-3 flex gap-2">
                      <input
                        value={subtaskTitle}
                        onChange={(e) => setSubtaskTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleAddSubtask(activeTask);
                          }
                        }}
                        placeholder="Tambah item sub-task baru..."
                        aria-label="Judul sub-task baru"
                        className={INPUT_CLASS}
                      />
                      <button
                        type="button"
                        disabled={subtaskSaving || !subtaskTitle.trim()}
                        onClick={() => void handleAddSubtask(activeTask)}
                        className="btn-secondary shrink-0 !py-2"
                      >
                        {subtaskSaving ? "Menambah..." : "Tambah"}
                      </button>
                    </div>
                  )}
                  {!canManage && modalError && (
                    <p role="alert" className="mt-2 text-sm text-red-600">{modalError}</p>
                  )}
                </div>
              )}
            </div>

            {activeTask && (
              <div className={`space-y-4 ${modalTab === "progress" ? "" : "hidden"}`}>
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-900">Riwayat Progress</h3>
                  {(activeTask.progressLogs?.length ?? 0) === 0 ? (
                    <p className="text-xs text-slate-500">Belum ada update progress.</p>
                  ) : (
                    <ul className="max-h-60 space-y-2 overflow-y-auto">
                      {activeTask.progressLogs?.map((log) => (
                        <li key={log.id} className="rounded-lg border border-[#e8dfd0] bg-white px-3 py-2 text-sm">
                          <div className="mb-1 flex flex-wrap items-center gap-2">
                            <span className="font-medium text-slate-800">{log.author.name}</span>
                            <span className="text-xs text-slate-500">{formatDate(log.createdAt)}</span>
                            {log.status && <StatusBadge status={log.status} />}
                          </div>
                          <RichTextView html={log.note} className="text-slate-600" />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {canMove(activeTask) && (
                  <div className="rounded-lg border border-[#f7c200]/50 bg-[#fdf6e8]/40 p-4">
                    <h3 className="mb-3 text-sm font-semibold text-slate-900">
                      {isAssignee(activeTask) ? "Update Pekerjaan Anda" : "Tambah Catatan Progress"}
                    </h3>
                    <div className="space-y-3">
                      <RichTextEditor
                        value={progressNote}
                        onChange={setProgressNote}
                        placeholder="Contoh: Sudah selesai modul presensi, lanjut testing clock-in..."
                        minHeight={90}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <Select
                          value={progressStatus}
                          onChange={(status) => setProgressStatus(status as TaskStatus)}
                          label="Status setelah update"
                          options={STATUS_OPTIONS}
                        />
                        <button
                          type="button"
                          disabled={progressSaving}
                          onClick={() => handleProgressSubmit(activeTask)}
                          className="btn-primary"
                        >
                          {progressSaving ? "Menyimpan..." : "Kirim Update Progress"}
                        </button>
                      </div>
                      {modalError && <p role="alert" className="text-sm text-red-600">{modalError}</p>}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
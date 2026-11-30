import type { TaskPriority, TaskStatus } from "@/generated/prisma/enums";

export const TASK_STATUSES: TaskStatus[] = ["BELUM_MULAI", "PROSES", "ON_REVIEW", "DONE"];

export const VALID_TASK_STATUSES: TaskStatus[] = [...TASK_STATUSES, "ON_PROSES"];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  BELUM_MULAI: "Belum mulai",
  PROSES: "Proses",
  ON_REVIEW: "Review",
  ON_PROSES: "Proses",
  DONE: "Selesai",
};

export const TASK_BOARD_COLUMNS: { status: TaskStatus; label: string; color: string; includes: TaskStatus[] }[] = [
  { status: "BELUM_MULAI", label: "Belum mulai", color: "#64748b", includes: ["BELUM_MULAI"] },
  { status: "PROSES", label: "Proses", color: "#f59e0b", includes: ["PROSES", "ON_PROSES"] },
  { status: "ON_REVIEW", label: "Review", color: "#6366f1", includes: ["ON_REVIEW"] },
  { status: "DONE", label: "Selesai", color: "#059669", includes: ["DONE"] },
];

export const TASK_PRIORITIES: TaskPriority[] = ["LOW", "MEDIUM", "HIGH", "URGENT"];

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: "Rendah",
  MEDIUM: "Sedang",
  HIGH: "Tinggi",
  URGENT: "Urgent",
};

export const TASK_PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  URGENT: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

export const TASK_PRIORITY_STYLES: Record<TaskPriority, string> = {
  URGENT: "bg-rose-50 text-rose-700 border border-rose-200 font-semibold",
  HIGH: "bg-amber-50 text-amber-800 border border-amber-300 font-semibold",
  MEDIUM: "bg-[#fdf6e8] text-[#503200] border border-[#e8dfd0] font-medium",
  LOW: "bg-slate-50 text-slate-600 border border-slate-200",
};

export type TaskProgressRow = {
  id: string;
  taskId: string;
  authorId: string;
  note: string;
  status: TaskStatus | null;
  createdAt: string;
  author: { nik: string; name: string };
};

export type TaskSubtaskRow = {
  id: string;
  taskId: string;
  title: string;
  isDone: boolean;
  sortOrder: number;
  createdAt: string;
};

export type TaskRow = {
  id: string;
  title: string;
  description: string | null;
  company: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string | null;
  assignee: { nik: string; name: string; company: string } | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
  progressLogs?: TaskProgressRow[];
  subtasks?: TaskSubtaskRow[];
};

export type TaskFormData = {
  title: string;
  description: string;
  company: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string;
  dueDate: string;
};

export const emptyTaskForm = (company = "BCI"): TaskFormData => ({
  title: "",
  description: "",
  company,
  status: "BELUM_MULAI",
  priority: "MEDIUM",
  assigneeId: "",
  dueDate: "",
});

export type TaskAccessTier = 1 | 2 | 3;

export function getTaskAccessTier(role: string): TaskAccessTier {
  if (role === "SUPER_ADMIN" || role === "DIREKSI" || role === "ADMIN") return 1;
  if (role === "LEAD" || role === "HRD" || role === "KEUANGAN" || role === "IT") return 2;
  return 3;
}

export const TASK_TIER_LABELS: Record<TaskAccessTier, string> = {
  1: "Atasan & Super Admin",
  2: "Leader, HR, Keuangan & IT",
  3: "Staff",
};

export function isWebsiteStabilityRole(role: string): boolean {
  return role === "SUPER_ADMIN" || role === "IT";
}

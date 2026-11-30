import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getTaskAccessTier, type TaskAccessTier } from "@/lib/tasks-shared";

type Params = { params: Promise<{ id: string }> };

function canManageSubtask(
  tier: TaskAccessTier,
  nik: string,
  task: { assigneeId: string | null; assignee: { role: string } | null }
) {
  if (tier === 1) return true;
  if (tier === 2) {
    return task.assigneeId === nik || task.assigneeId === null || task.assignee?.role === "STAFF";
  }
  return false;
}

function canEditSubtaskForTask(
  tier: TaskAccessTier,
  nik: string,
  task: { assigneeId: string | null; assignee: { role: string } | null }
) {
  return canManageSubtask(tier, nik, task) || task.assigneeId === nik;
}

export async function POST(request: NextRequest, { params }: Params) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const task = await prisma.task.findUnique({
    where: { id },
    select: { id: true, assigneeId: true, assignee: { select: { role: true } } },
  });
  if (!task) return NextResponse.json({ error: "Task tidak ditemukan" }, { status: 404 });

  const tier = getTaskAccessTier(session.role);
  if (!canEditSubtaskForTask(tier, session.nik, task)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) {
    return NextResponse.json({ error: "Judul subtask wajib diisi" }, { status: 400 });
  }

  const count = await prisma.taskSubtask.count({ where: { taskId: id } });
  const subtask = await prisma.taskSubtask.create({
    data: {
      taskId: id,
      title,
      sortOrder: count,
    },
  });

  return NextResponse.json(subtask, { status: 201 });
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const task = await prisma.task.findUnique({
    where: { id },
    select: { id: true, assigneeId: true, assignee: { select: { role: true } } },
  });
  if (!task) return NextResponse.json({ error: "Task tidak ditemukan" }, { status: 404 });

  const tier = getTaskAccessTier(session.role);
  const canManage = canManageSubtask(tier, session.nik, task);
  const isAssignee = task.assigneeId === session.nik;
  if (!canManage && !isAssignee) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const subtaskId = typeof body.subtaskId === "string" ? body.subtaskId : "";
  if (!subtaskId) {
    return NextResponse.json({ error: "ID subtask wajib diisi" }, { status: 400 });
  }

  const existing = await prisma.taskSubtask.findFirst({
    where: { id: subtaskId, taskId: id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Subtask tidak ditemukan" }, { status: 404 });
  }

  const data: { isDone?: boolean; title?: string } = {};
  if (typeof body.isDone === "boolean") {
    data.isDone = body.isDone;
  }
  if (typeof body.title === "string") {
    if (!canManage && !isAssignee) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const trimmed = body.title.trim();
    if (!trimmed) {
      return NextResponse.json({ error: "Judul subtask tidak boleh kosong" }, { status: 400 });
    }
    data.title = trimmed;
  }

  const updated = await prisma.taskSubtask.update({
    where: { id: subtaskId },
    data,
  });

  return NextResponse.json(updated);
}

export async function DELETE(request: NextRequest, { params }: Params) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const task = await prisma.task.findUnique({
    where: { id },
    select: { id: true, assigneeId: true, assignee: { select: { role: true } } },
  });
  if (!task) return NextResponse.json({ error: "Task tidak ditemukan" }, { status: 404 });

  const tier = getTaskAccessTier(session.role);
  if (!canEditSubtaskForTask(tier, session.nik, task)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const subtaskId =
    request.nextUrl.searchParams.get("subtaskId") ??
    (await request.json().catch(() => ({}))).subtaskId;

  if (!subtaskId || typeof subtaskId !== "string") {
    return NextResponse.json({ error: "ID subtask wajib diisi" }, { status: 400 });
  }

  const existing = await prisma.taskSubtask.findFirst({
    where: { id: subtaskId, taskId: id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Subtask tidak ditemukan" }, { status: 404 });
  }

  await prisma.taskSubtask.delete({ where: { id: subtaskId } });
  return NextResponse.json({ ok: true });
}
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isValidCompanyCode } from "@/lib/companies-server";
import {
  TASK_PRIORITIES,
  VALID_TASK_STATUSES,
  getTaskAccessTier,
  type TaskAccessTier,
} from "@/lib/tasks-shared";
import type { TaskPriority, TaskStatus } from "@/generated/prisma/enums";

type Params = { params: Promise<{ id: string }> };

function canManageTask(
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

export async function PATCH(request: NextRequest, { params }: Params) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const tier = getTaskAccessTier(session.role);
  if (tier === 3) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const body = await request.json();

  const existing = await prisma.task.findUnique({
    where: { id },
    include: { assignee: { select: { role: true } } },
  });
  if (!existing) return NextResponse.json({ error: "Task tidak ditemukan" }, { status: 404 });

  if (!canManageTask(tier, session.nik, existing)) {
    return NextResponse.json({ error: "Anda tidak memiliki akses untuk mengubah task ini" }, { status: 403 });
  }

  const title = body.title?.trim() ?? existing.title;
  const company = (body.company?.trim() || existing.company).toUpperCase();
  const status = (body.status || existing.status) as TaskStatus;
  const priority = (body.priority || existing.priority) as TaskPriority;
  const description =
    body.description !== undefined ? body.description?.trim() || null : existing.description;
  const assigneeId =
    body.assigneeId !== undefined ? body.assigneeId?.trim() || null : existing.assigneeId;

  let dueDate = existing.dueDate;
  if (body.dueDate !== undefined) {
    if (body.dueDate) {
      const parsed = new Date(body.dueDate);
      if (isNaN(parsed.getTime())) {
        return NextResponse.json({ error: "Format tanggal batas waktu tidak valid" }, { status: 400 });
      }
      dueDate = parsed;
    } else {
      dueDate = null;
    }
  }

  if (!title) return NextResponse.json({ error: "Judul task wajib diisi" }, { status: 400 });
  if (!(await isValidCompanyCode(company))) {
    return NextResponse.json({ error: "PT tidak valid" }, { status: 400 });
  }
  if (!VALID_TASK_STATUSES.includes(status)) {
    return NextResponse.json({ error: "Status tidak valid" }, { status: 400 });
  }
  if (!TASK_PRIORITIES.includes(priority)) {
    return NextResponse.json({ error: "Prioritas tidak valid" }, { status: 400 });
  }

  if (assigneeId) {
    const assignee = await prisma.user.findUnique({
      where: { nik: assigneeId },
      select: { company: true, role: true },
    });
    if (!assignee) {
      return NextResponse.json({ error: "PIC tidak ditemukan" }, { status: 400 });
    }
    if (assignee.company !== company) {
      return NextResponse.json({ error: "PIC harus dari PT yang sama" }, { status: 400 });
    }
    if (tier === 2 && assigneeId !== session.nik && assignee.role !== "STAFF") {
      return NextResponse.json(
        { error: "Anda hanya dapat menugaskan task ke diri sendiri atau Staff" },
        { status: 403 }
      );
    }
  }

  const task = await prisma.task.update({
    where: { id },
    data: { title, description, company, status, priority, assigneeId, dueDate },
    include: {
      assignee: { select: { nik: true, name: true, company: true } },
    },
  });

  return NextResponse.json(task);
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const tier = getTaskAccessTier(session.role);
  if (tier === 3) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const existing = await prisma.task.findUnique({
    where: { id },
    include: { assignee: { select: { role: true } } },
  });
  if (!existing) return NextResponse.json({ error: "Task tidak ditemukan" }, { status: 404 });

  if (!canManageTask(tier, session.nik, existing)) {
    return NextResponse.json({ error: "Anda tidak memiliki akses untuk menghapus task ini" }, { status: 403 });
  }

  await prisma.task.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}

import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/roles";
import { getTaskAccessTier } from "@/lib/tasks-shared";
import { TaskPanel } from "@/components/TaskPanel";

export default async function TaskPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const canAccess =
    hasPermission(session.role, "tasks:manage") ||
    hasPermission(session.role, "tasks:view") ||
    hasPermission(session.role, "tasks:own");

  if (!canAccess) {
    redirect("/dashboard");
  }

  const accessTier = getTaskAccessTier(session.role);
  const canManage = accessTier === 1 || accessTier === 2;
  const canViewAll = accessTier === 1 || accessTier === 2;

  return (
    <TaskPanel
      canManage={canManage}
      canViewAll={canViewAll}
      userNik={session.nik}
      userRole={session.role}
      accessTier={accessTier}
    />
  );
}

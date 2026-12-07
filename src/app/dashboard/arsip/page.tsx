import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/roles";
import { ArchiveManager } from "@/components/ArchiveManager";

export default async function ArsipPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasPermission(session.role, "archive:view")) redirect("/dashboard");

  return (
    <div className="p-4 sm:p-8">
      <ArchiveManager />
    </div>
  );
}

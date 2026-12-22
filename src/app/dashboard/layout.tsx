import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { DashboardShell } from "@/components/DashboardShell";
import { prisma } from "@/lib/prisma";
import { avatarUrl } from "@/lib/avatar";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const revalidate = 0;

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const me = await prisma.user.findUnique({ where: { nik: session.nik }, select: { avatarPath: true } });
  return <DashboardShell user={{ ...session, avatarUrl: avatarUrl(me?.avatarPath) }}>{children}</DashboardShell>;
}

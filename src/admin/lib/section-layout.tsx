import { requirePanelAccess } from "@/admin/auth/current-user";

export default async function AdminSectionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requirePanelAccess();
  return <>{children}</>;
}

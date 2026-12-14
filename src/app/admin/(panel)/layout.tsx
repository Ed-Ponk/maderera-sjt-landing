import { requirePanelAccess } from "@/admin/auth/current-user";
import { AdminShell } from "@/admin/layout/AdminShell";

export default async function AdminLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  const user = await requirePanelAccess("productos");
  return (
    <>
      <AdminShell usuario={{ nombre: user.nombre, rol: user.rol }}>
        {children}
      </AdminShell>
      {modal}
    </>
  );
}

import { requirePanelAccess } from "@/admin/auth/current-user";
import { Modal } from "@/admin/ui/Modal";
import { UserForm } from "@/admin/usuarios/UserForm";

export const dynamic = "force-dynamic";

export default async function NuevoUsuarioModal() {
  await requirePanelAccess();
  return (
    <Modal title="Nuevo usuario">
      <UserForm />
    </Modal>
  );
}

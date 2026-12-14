import { requirePanelAccess } from "@/admin/auth/current-user";
import { Modal } from "@/admin/ui/Modal";
import { ContactoForm } from "@/admin/contactos/ContactoForm";

export const dynamic = "force-dynamic";

export default async function NuevoContactoModal() {
  await requirePanelAccess();
  return (
    <Modal title="Nuevo contacto">
      <ContactoForm />
    </Modal>
  );
}

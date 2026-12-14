import { requirePanelAccess } from "@/admin/auth/current-user";
import { Modal } from "@/admin/ui/Modal";
import { NewSedeContent } from "@/admin/sedes/SedeEditContent";

export const dynamic = "force-dynamic";

export default async function NuevaSedeModal() {
  await requirePanelAccess();
  return (
    <Modal title="Nueva sede">
      <NewSedeContent />
    </Modal>
  );
}

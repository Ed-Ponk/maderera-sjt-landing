import { Modal } from "@/admin/ui/Modal";
import { NewSedeContent } from "@/admin/sedes/SedeEditContent";

export const dynamic = "force-dynamic";

export default function NuevaSedeModal() {
  return (
    <Modal title="Nueva sede">
      <NewSedeContent />
    </Modal>
  );
}

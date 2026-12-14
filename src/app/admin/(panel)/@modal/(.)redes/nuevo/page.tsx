import { requirePanelAccess } from "@/admin/auth/current-user";
import { Modal } from "@/admin/ui/Modal";
import { RedSocialForm } from "@/admin/redes/RedSocialForm";

export const dynamic = "force-dynamic";

export default async function NuevaRedModal() {
  await requirePanelAccess();
  return (
    <Modal title="Nueva red social">
      <RedSocialForm />
    </Modal>
  );
}

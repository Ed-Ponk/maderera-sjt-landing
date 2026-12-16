import { sharedSecurityEvents } from "@/admin/auth/security-events";

type Scope = "auth.lookup" | "auth.verify" | "framework.auth" | "admin.write" | "admin.delete" | "admin.revalidate";

/** Emits only fixed application categories; telemetry failure never changes control flow. */
export function reportApplicationFailure(scope: Scope): void {
  try {
    sharedSecurityEvents()("application_failure", scope);
  } catch {
    // Failures in configuration or the emitter must not alter authorization or persistence.
  }
}

/** Call only after the database operation has committed. The caller keeps its success result. */
export function revalidateAfterCommit(revalidate: () => void): void {
  try {
    revalidate();
  } catch {
    reportApplicationFailure("admin.revalidate");
  }
}

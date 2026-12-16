const minute = 60_000;
type EventName = "abuse_limit_reached" | "abuse_capacity_reached" | "proxy_identity_invalid" |
  "abuse_config_invalid" | "credentials_rejected" | "image_rejected" | "image_failure" | "application_failure";
type EventScope = "login.global" | "login.ip" | "login.identity" | "login.concurrent" | "login" |
  "upload.global" | "upload.ip" | "upload.user" | "upload" | "configuration" | "image.request" |
  "image.disconnected" | "image.reading" | "image.size" | "image.format" | "image.invalid" |
  "image.geometry" | "image.processing" | "image.busy" | "image.storage" | "image.delivery" |
  "auth.lookup" | "auth.verify" | "framework.auth" | "admin.write" | "admin.delete" | "admin.revalidate";

export function securityEvents(clock = () => performance.now(), emit = (line: string) => console.warn(line)) {
  const details: number[] = [];
  let suppressed = 0, lastSummary = -Infinity;
  const safeEmit = (line: string) => { try { emit(line); } catch { /* telemetry cannot change application decisions */ } };
  return (event: EventName, scope: EventScope) => {
    const now = clock();
    while (details.length && details[0] <= now - minute) details.shift();
    if (suppressed && now - lastSummary >= minute) {
      lastSummary = now;
      safeEmit(JSON.stringify({ event: "abuse_events_suppressed", count: suppressed }));
      suppressed = 0;
    }
    if (details.length >= 30) {
      suppressed = Math.min(suppressed + 1, Number.MAX_SAFE_INTEGER);
      return;
    }
    details.push(now);
    safeEmit(JSON.stringify({ event, scope }));
  };
}

const slot = Symbol.for("sjt.admin.security-events.v1");
type Registry = typeof globalThis & { [slot]?: ReturnType<typeof securityEvents> };
export function sharedSecurityEvents() {
  const registry = globalThis as Registry;
  return registry[slot] ??= securityEvents();
}

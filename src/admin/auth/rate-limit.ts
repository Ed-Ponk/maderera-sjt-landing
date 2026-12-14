import { createHmac, randomBytes } from "node:crypto";
import { clientIP, ipMode } from "./client-ip";
import { loginEmail } from "./policy";

const minute = 60_000;
const concurrent = 4;
const policy = {
  "login.global": [1, 60, minute],
  "login.ip": [1024, 20, 15 * minute],
  "login.identity": [1024, 5, 15 * minute],
  "upload.global": [1, 60, minute],
  "upload.ip": [256, 30, minute],
  "upload.user": [256, 20, minute],
} as const;
type Scope = keyof typeof policy;
type Entry = { times: number[]; pending: number };
type Limit = { scope: Scope; capacity: boolean; wait: number };
type HeaderSource = Pick<Headers, "get">;
type EventName = "abuse_limit_reached" | "abuse_capacity_reached" | "proxy_identity_invalid" |
  "abuse_config_invalid" | "credentials_rejected" | "image_rejected" | "image_failure";
type EventScope = Scope | "login.concurrent" | "login" | "upload" | "configuration" |
  "image.request" | "image.disconnected" | "image.reading" | "image.size" | "image.format" |
  "image.invalid" | "image.geometry" | "image.processing" | "image.busy" | "image.storage" | "image.delivery";

export function securityEvents(clock = () => performance.now(), emit = (line: string) => console.warn(line)) {
  const details: number[] = [];
  let suppressed = 0, lastSummary = -Infinity;
  return (event: EventName, scope: EventScope) => {
    const now = clock();
    while (details.length && details[0] <= now - minute) details.shift();
    if (suppressed && now - lastSummary >= minute) {
      lastSummary = now;
      emit(JSON.stringify({ event: "abuse_events_suppressed", count: suppressed }));
      suppressed = 0;
    }
    if (details.length >= 30) {
      suppressed = Math.min(suppressed + 1, Number.MAX_SAFE_INTEGER);
      return;
    }
    details.push(now);
    emit(JSON.stringify({ event, scope }));
  };
}

// El orden de inserción sigue la última marca completada. Las reservas
// pendientes no caducan y nunca se expulsan para admitir otra clave.
export class WindowBudget {
  private readonly entries = new Map<string, Entry>();
  constructor(readonly scope: Scope) {}
  get size() { return this.entries.size; }

  inspect(key: string, now: number, cleanup: { left: number }): Limit | null {
    const [capacity, max, duration] = policy[this.scope];
    const cutoff = now - duration;
    for (const [id, entry] of this.entries) {
      if (!cleanup.left) break;
      if (entry.pending) continue; // a lo sumo cuatro
      if (entry.times[entry.times.length - 1] > cutoff) break;
      this.entries.delete(id);
      cleanup.left--;
    }
    const entry = this.entries.get(key);
    if (!entry) {
      return this.size < capacity ? null : { scope: this.scope, capacity: true, wait: duration };
    }
    while (entry.times.length && entry.times[0] <= cutoff) entry.times.shift();
    if (entry.times.length + entry.pending < max) return null;
    return { scope: this.scope, capacity: false, wait: entry.times[0] + duration - now };
  }

  // Solo tras una admisión conjunta. No hay await entre inspect y record.
  record(key: string, now: number, pending = false) {
    const entry = this.entries.get(key) ?? { times: [], pending: 0 };
    if (pending) entry.pending++;
    else {
      entry.times.push(now);
      this.entries.delete(key);
    }
    this.entries.set(key, entry);
  }

  finish(key: string, now: number, success: boolean) {
    const entry = this.entries.get(key)!;
    entry.pending--;
    if (!success) this.record(key, now);
    else if (!entry.pending && !entry.times.length) this.entries.delete(key);
  }
}

type Charge = [WindowBudget, string];
export function createProtection(mode: ReturnType<typeof ipMode>, clock = () => performance.now(),
  event = securityEvents(clock)) {
  const secret = randomBytes(32);
  const digest = (scope: Scope, value: string) =>
    createHmac("sha256", secret).update(scope).update("\0").update(value).digest("base64url");
  const identity = new WindowBudget("login.identity");
  const loginIP = new WindowBudget("login.ip");
  const loginGlobal = new WindowBudget("login.global");
  const uploadIP = new WindowBudget("upload.ip");
  const uploadGlobal = new WindowBudget("upload.global");
  const user = new WindowBudget("upload.user");
  const active = new Set<symbol>();

  function admit(charges: Charge[], alias?: { charge: Charge; resolve: () => string }) {
    const now = clock();
    const cleanup = { left: 32 };
    let denial: Limit | null = null;
    for (const [budget, key] of charges) {
      const limit = budget.inspect(key, now, cleanup);
      if (limit && (!denial || limit.wait > denial.wait)) denial = limit;
    }
    if (denial) {
      event(denial.capacity ? "abuse_capacity_reached" : "abuse_limit_reached", denial.scope);
      return Math.max(1, Math.ceil(denial.wait / 1000));
    }
    // Para entradas muy largas se consulta primero la clave compartida.
    // Solo después de superar los presupuestos preliminares normalizamos
    // el correo completo para que el relleno no permita otra identidad.
    if (alias) {
      const key = alias.resolve();
      if (key !== "oversize") {
        const limit = identity.inspect(key, now, cleanup);
        if (limit) {
          event(limit.capacity ? "abuse_capacity_reached" : "abuse_limit_reached", identity.scope);
          return Math.max(1, Math.ceil(limit.wait / 1000));
        }
        alias.charge[1] = key;
      }
    }
    for (const [budget, key] of charges) budget.record(key, now, budget === identity);
    return 0;
  }

  return {
    event,
    async login<T>(headers: HeaderSource, email: unknown, verify: () => Promise<T | null>) {
      const ip = clientIP(headers, mode);
      if (ip === undefined) {
        event("proxy_identity_invalid", "login");
        return null;
      }
      if (active.size >= concurrent) {
        event("abuse_limit_reached", "login.concurrent");
        return null;
      }
      // Acotar el material derivado incluso para entradas históricas. El
      // verificador siempre recibe las credenciales originales sin truncar.
      const keyForEmail = () => {
        const normalized = loginEmail(email);
        return normalized.length > 1024 ? "oversize" : digest(identity.scope, normalized);
      };
      const long = typeof email === "string" && email.length > 1024;
      const key = long ? "oversize" : keyForEmail();
      const account: Charge = [identity, key];
      const charges: Charge[] = [[loginGlobal, "*"], account];
      if (ip) charges.push([loginIP, digest(loginIP.scope, ip)]);
      if (admit(charges, long ? { charge: account, resolve: keyForEmail } : undefined)) return null;
      const ticket = Symbol();
      active.add(ticket);
      let success = false;
      try {
        const result = await verify();
        success = result != null;
        if (!success) event("credentials_rejected", "login");
        return result;
      } finally {
        if (active.delete(ticket)) identity.finish(account[1], clock(), success);
      }
    },
    upload(headers: HeaderSource) {
      const ip = clientIP(headers, mode);
      if (ip === undefined) {
        event("proxy_identity_invalid", "upload");
        return null;
      }
      const charges: Charge[] = [[uploadGlobal, "*"]];
      if (ip) charges.push([uploadIP, digest(uploadIP.scope, ip)]);
      return admit(charges);
    },
    uploadUser(id: string) {
      return admit([[user, id.length > 1024 ? "oversize" : digest(user.scope, id)]]);
    },
  };
}

// Un registro por contexto JS del servidor, incluso con bundles separados.
const slot = Symbol.for("sjt.admin.abuse.v1");
type State = { protection?: ReturnType<typeof createProtection>; event: ReturnType<typeof securityEvents> };
const registry = globalThis as typeof globalThis & { [slot]: State };
export function protection() {
  const state = registry[slot] ??= { event: securityEvents() };
  if (!state.protection) {
    try {
      state.protection = createProtection(ipMode(), () => performance.now(), state.event);
    } catch (error) {
      state.event("abuse_config_invalid", "configuration");
      throw error;
    }
  }
  return state.protection;
}

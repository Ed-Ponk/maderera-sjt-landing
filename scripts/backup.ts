import { execFileSync } from "node:child_process";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import {
  closeSync, constants, fstatSync, lstatSync, mkdirSync,
  openSync, readdirSync, readFileSync, readSync, realpathSync, renameSync,
  rmdirSync, unlinkSync, writeFileSync,
} from "node:fs";
import { checkLocal, storagePaths } from "../src/shared/lib/storage";

class BackupError extends Error {}
function ensure(ok: boolean, reason: string): asserts ok {
  if (!ok) throw new BackupError(reason);
}
function reason(error: unknown) {
  return error instanceof BackupError ? error.message : "error de acceso, integridad o configuración";
}

const MANIFEST = "manifest.json";
const MARKER = "COMPLETE";
const DB = "snapshot.db";
const namePattern = /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/;
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const privateFile = { flag: "wx", mode: 0o600 };
const directoryFlags = constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW;

function sqlite(file: string, statement: string) {
  return execFileSync("sqlite3", ["-init", "/dev/null", "-readonly", "-batch",
    "-bail", file, statement], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
    env: { PATH: process.env.PATH, NODE_ENV: process.env.NODE_ENV } }).trim();
}

function identity(path: string, directory: boolean) {
  const info = lstatSync(path, { bigint: true });
  ensure(directory ? info.isDirectory() : info.isFile() && info.nlink === BigInt(1),
    "tipo o enlace no admitido");
  ensure(Number(info.uid) === process.getuid?.() &&
    (Number(info.mode) & 0o7777) === (directory ? 0o700 : 0o600), "propietario o permisos");
  return info.dev + ":" + info.ino;
}

function fileRecord(path: string, relative: string) {
  const inode = identity(path, false);
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = fstatSync(fd, { bigint: true });
    ensure(inode === info.dev + ":" + info.ino && info.isFile(), "archivo sustituido");
    const hash = createHash("sha256");
    const buffer = Buffer.alloc(65536);
    let size = 0;
    for (let len; (len = readSync(fd, buffer)) > 0;) {
      hash.update(buffer.subarray(0, len));
      size += len;
    }
    ensure(BigInt(size) === info.size && info.ctimeNs === fstatSync(fd, { bigint: true }).ctimeNs &&
      identity(path, false) === inode, "cambio durante lectura");
    return { path: relative, inode, size, sha256: hash.digest("hex") };
  } finally {
    closeSync(fd);
  }
}

type Entry = ReturnType<typeof fileRecord> | { path: string; inode: string };
type Context = { root: string; mode: string; key: Buffer; days: number };
type Snapshot = { version: 2; id: string; environment: string; created: number;
  inode: string; entries: Entry[] };

function readRegular(path: string, limit?: number) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = fstatSync(fd);
    ensure(info.isFile() && info.nlink === 1 && (limit === undefined || info.size <= limit),
      "archivo especial, enlazado o demasiado grande");
    return readFileSync(fd);
  } finally {
    closeSync(fd);
  }
}

function controls(path: string) {
  identity(path, false);
  return readRegular(path, 16 * 1024 * 1024);
}

function signature(raw: Buffer, key: Buffer) {
  return createHmac("sha256", key).update(raw).digest("hex");
}

// Al crear, registrar solo destinos creados en exclusiva desde el origen.
// Al verificar, reconstruir el inventario real sin usar rutas del JSON.
function inventory(dir: string, from?: string) {
  const entries: Entry[] = [fileRecord(dir + "/" + DB, DB)];
  function walk(relative: string) {
    const destination = dir + "/" + relative;
    const source = from ? from + relative.slice("images".length) : destination;
    if (from) {
      checkLocal(source, true);
      mkdirSync(destination, { mode: 0o700 });
    }
    entries.push({ path: relative, inode: identity(destination, true) });
    for (const name of readdirSync(source).sort()) {
      ensure(namePattern.test(name), "nombre ambiguo");
      const child = relative + "/" + name;
      const input = source + "/" + name;
      const output = dir + "/" + child;
      const info = lstatSync(input);
      if (info.isDirectory()) walk(child);
      else {
        ensure(info.isFile() && info.nlink === 1, "enlace o archivo especial");
        if (from) {
          checkLocal(input, false);
          writeFileSync(output, readRegular(input), privateFile);
          const after = lstatSync(input);
          ensure(info.ino === after.ino && info.ctimeMs === after.ctimeMs, "imagen modificada");
        }
        entries.push(fileRecord(output, child));
      }
    }
  }
  walk("images");
  return entries;
}

function verify(ctx: Context, dir: string, id: string, beforeMarker = false) {
  ensure(realpathSync(dir) === dir && idPattern.test(id), "ubicación inválida");
  const inode = identity(dir, true);
  const names = [DB, "images", MANIFEST];
  if (!beforeMarker) names.push(MARKER);
  ensure(JSON.stringify(readdirSync(dir).sort()) === JSON.stringify(names.sort()),
    "conjunto antiguo, incompleto o con elementos adicionales");
  const raw = controls(dir + "/" + MANIFEST);
  if (!beforeMarker) {
    const tag = controls(dir + "/" + MARKER);
    ensure(tag.length === 64 && timingSafeEqual(tag, Buffer.from(signature(raw, ctx.key))),
      "autenticación de manifiesto incorrecta");
  }
  const created = JSON.parse(raw.toString())?.created;
  ensure(Number.isSafeInteger(created) && created > 0 && created <= Date.now(), "fecha inválida");
  const snapshot: Snapshot = { version: 2, id, environment: ctx.mode, created, inode,
    entries: inventory(dir) };
  // Igualdad byte por byte también rechaza duplicados, claves extra y rutas no canónicas.
  ensure(raw.equals(Buffer.from(JSON.stringify(snapshot))), "inventario o identidad alterados");
  return snapshot;
}

function requireIdle(images: string) {
  const staging = images + ".pending";
  checkLocal(staging, true, true);
  ensure(!lstatSync(staging, { throwIfNoEntry: false }) || !readdirSync(staging).length,
    "publicación de imágenes pendiente");
}

function publish(ctx: Context, source: string, images: string) {
  const id = randomUUID();
  const dir = ctx.root + "/.pending-" + id;
  const final = ctx.root + "/sjt-" + ctx.mode + "-" + id;
  mkdirSync(dir, { mode: 0o700 });
  const db = dir + "/" + DB;
  sqlite(source, ".backup '" + db + "'");
  ensure(sqlite(db, "PRAGMA integrity_check;") === "ok", "SQLite inconsistente");
  const snapshot: Snapshot = { version: 2, id, environment: ctx.mode, created: Date.now(),
    inode: identity(dir, true), entries: inventory(dir, images) };
  requireIdle(images);
  const raw = Buffer.from(JSON.stringify(snapshot));
  writeFileSync(dir + "/" + MANIFEST, raw, privateFile);
  verify(ctx, dir, id, true);
  writeFileSync(dir + "/" + MARKER, signature(raw, ctx.key), privateFile);
  verify(ctx, dir, id);
  ensure(!lstatSync(final, { throwIfNoEntry: false }), "destino existente");
  renameSync(dir, final);
  verify(ctx, final, id);
  return id;
}

// Fijar cada padre por descriptor Linux. La ruta de borrado se deriva del
// recorrido real, nunca del JSON. No recorrer enlaces ni borrar recursivamente.
function removeVerified(dir: string, snapshot: Snapshot, controlsBefore: Entry[]) {
  const folders = new Map(snapshot.entries.map(entry => [entry.path, entry.inode]));
  folders.set("", snapshot.inode);
  function remove(entry: Entry) {
    const parts = entry.path.split("/");
    const name = parts.pop()!;
    let fd = openSync(dir, directoryFlags);
    try {
      let prefix = "";
      for (const segment of ["", ...parts]) {
        if (segment) {
          const next = openSync("/proc/self/fd/" + fd + "/" + segment, directoryFlags);
          closeSync(fd);
          fd = next;
          prefix = prefix ? prefix + "/" + segment : segment;
        }
        const info = fstatSync(fd, { bigint: true });
        ensure(info.dev + ":" + info.ino === folders.get(prefix), "padre sustituido");
      }
      const path = "/proc/self/fd/" + fd + "/" + name;
      if ("sha256" in entry) {
        ensure(JSON.stringify(fileRecord(path, entry.path)) === JSON.stringify(entry),
          "archivo cambiado antes de eliminar");
        unlinkSync(path);
      } else {
        ensure(identity(path, true) === entry.inode, "directorio sustituido");
        rmdirSync(path);
      }
    } finally {
      closeSync(fd);
    }
  }
  for (const entry of [...snapshot.entries].reverse()) remove(entry);
  for (const entry of controlsBefore) remove(entry);
  ensure(identity(dir, true) === snapshot.inode, "conjunto sustituido");
  rmdirSync(dir);
}

function retain(ctx: Context, latest: string) {
  const prefix = "sjt-" + ctx.mode + "-";
  for (const name of readdirSync(ctx.root)) {
    if (!name.startsWith(prefix) || name === prefix + latest) continue;
    const id = name.slice(prefix.length);
    const dir = ctx.root + "/" + name;
    let isolated = false;
    try {
      const snapshot = verify(ctx, dir, id);
      if (snapshot.created >= Date.now() - ctx.days * 86400000) continue;
      const controlsBefore = [MARKER, MANIFEST].map(n => fileRecord(dir + "/" + n, n));
      const quarantine = ctx.root + "/.retiring-" + randomUUID();
      ensure(!lstatSync(quarantine, { throwIfNoEntry: false }), "cuarentena ocupada");
      renameSync(dir, quarantine);
      isolated = true;
      const current = verify(ctx, quarantine, id);
      ensure(JSON.stringify(snapshot) === JSON.stringify(current), "cambio concurrente");
      for (const record of controlsBefore) {
        ensure(JSON.stringify(fileRecord(quarantine + "/" + record.path, record.path)) ===
          JSON.stringify(record), "control sustituido");
      }
      removeVerified(quarantine, current, controlsBefore);
    } catch (error) {
      console.warn(isolated ? "Retención interrumpida. Revisar cuarentena:" :
        "Retención omitida. Conjunto conservado:", reason(error));
    }
  }
}

function backup() {
  process.umask(0o077);
  const args = process.argv.slice(2);
  ensure(!args.length || (args.length === 1 && args[0] === "--dry-run"), "opción inválida");
  const { database, images, backups, mode } = storagePaths("backup");
  const days = process.env.RETENTION_DAYS ?? "14";
  ensure(/^[1-9][0-9]{0,3}$/.test(days) && Number(days) <= 3650, "retención inválida");
  const retention = process.env.BACKUP_RETENTION ?? "disabled";
  ensure(retention === "disabled" || retention === "enabled", "política de retención inválida");
  const secret = process.env.BACKUP_HMAC_KEY ?? "";
  ensure(/^[a-fA-F0-9]{64}$/.test(secret), "falta clave de autenticación válida");
  ensure(!!backups && !!mode, "configuración incompleta");
  const ctx = { root: backups, mode, days: Number(days), key: Buffer.from(secret, "hex") };
  ensure(lstatSync(database).size > 0 && sqlite(database, "PRAGMA quick_check;") === "ok",
    "origen SQLite inválido");
  requireIdle(images);
  if (args.length) return;
  const lock = ctx.root + "/.sjt-lock";
  try {
    mkdirSync(lock, { mode: 0o700 });
  } catch {
    throw new BackupError("bloqueo ocupado o inaccesible");
  }
  try {
    const latest = publish(ctx, database, images);
    console.log("Respaldo publicado y verificado.");
    if (retention === "enabled") {
      ensure(process.platform === "linux" && realpathSync("/proc/self/fd").startsWith("/proc/"),
        "retención no disponible en este entorno");
      retain(ctx, latest);
    }
  } finally {
    rmdirSync(lock);
  }
}

try {
  backup();
} catch (error) {
  console.error("Error de respaldo:", reason(error));
  process.exitCode = 1;
}

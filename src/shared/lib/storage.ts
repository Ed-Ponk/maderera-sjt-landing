import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { resolve } from "node:path";

function absolute(value: string) {
  if (!/^\/[a-zA-Z0-9_./-]+$/.test(value) || resolve(value) !== value) {
    throw new Error("Se requiere una ruta absoluta normalizada");
  }
  return value;
}

function inside(path: string, root: string) {
  return path === root || path.startsWith(root + "/");
}

// Revisar cada componente, incluidos enlaces rotos. Los recursos pendientes
// pueden faltar durante la configuración, nunca al abrir un respaldo.
export function checkLocal(path: string, directory: boolean, pending = false) {
  absolute(path);
  let current = "";
  for (const segment of path.slice(1).split("/")) {
    current += "/" + segment;
    const info = lstatSync(current, { throwIfNoEntry: false });
    if (!info && pending) return;
    const folder = directory || current !== path;
    if (!info || !(folder ? info.isDirectory() : info.isFile() && info.nlink === 1)) {
      throw new Error("Ruta ausente, tipo incorrecto o enlace no permitido");
    }
  }
  if (realpathSync(path) !== path) throw new Error("Ruta no canónica");
}

function privateDirectory(path: string) {
  checkLocal(path, true);
  const info = lstatSync(path);
  if (info.uid !== process.getuid?.() || (info.mode & 0o077) !== 0) {
    throw new Error("Se necesita un directorio privado del usuario del proceso");
  }
}

function testing() {
  return process.env.NODE_ENV === "test" || process.env.SJT_ENV === "test" ||
    process.env.SJT_TEST_ROOT !== undefined;
}

function testRoot() {
  const root = process.env.SJT_TEST_ROOT ?? "";
  if (process.env.SJT_ENV !== "test" || process.env.NODE_ENV !== "test" ||
      !/^\/tmp\/sjt-test-[a-zA-Z0-9_-]+$/.test(root)) {
    throw new Error("Entorno de pruebas no autorizado");
  }
  privateDirectory(root);
  checkLocal(root + "/.synthetic", false);
  if (readFileSync(root + "/.synthetic", "utf8") !== "SJT-test-v1") {
    throw new Error("Identificador de prueba inválido");
  }
  return root;
}

export function storagePaths(operation: "application" | "backup" = "application") {
  const env = process.env;
  const mode = env.SJT_ENV ?? env.NODE_ENV;
  const url = env.DATABASE_URL ?? "";
  if (!url.startsWith("file:") || env.DB_PATH !== undefined ||
      (env.NODE_ENV === "production" && mode !== "production")) {
    throw new Error("Configuración SQLite incompatible");
  }
  const relative = mode === "development" && url === "file:./dev.db";
  if (relative) checkLocal(resolve("prisma/schema.prisma"), false);
  const database = relative ? absolute(resolve("prisma/dev.db")) : absolute(url.slice(5));
  const images = absolute(env.IMAGES_ROOT ?? "");
  const backups = env.BACKUP_DIR === undefined ? undefined : absolute(env.BACKUP_DIR);
  const paths = backups ? [database, images, backups] : [database, images];
  if (paths.some((a, i) => inside(a, resolve("public")) || inside(resolve("public"), a) ||
      paths.some((b, j) => i !== j && inside(a, b)))) {
    throw new Error("Almacenamiento público o solapado");
  }

  if (testing()) {
    const root = testRoot();
    if (database !== root + "/test.db" || images !== root + "/images" ||
        backups !== root + "/backups") throw new Error("Destino de pruebas no autorizado");
  } else if (mode === "production") {
    const root = absolute(env.SJT_DATA_ROOT ?? "");
    if (!database.endsWith("/prod.db") || inside(root, resolve(".")) ||
        inside(resolve("."), root) || paths.some(path => !inside(path, root) || path === root)) {
      throw new Error("Utiliza almacenamiento persistente privado fuera del proyecto");
    }
    privateDirectory(root);
  } else if (mode !== "development" || !database.endsWith("/dev.db")) {
    throw new Error("Destino o entorno de desarrollo inválido");
  }

  const pending = operation === "application" && mode === "development";
  checkLocal(database, false, pending);
  for (const suffix of ["-wal", "-shm", "-journal"]) checkLocal(database + suffix, false, true);
  checkLocal(images, true, pending);
  if (backups) privateDirectory(backups);
  if (operation === "backup" && !backups) throw new Error("Falta BACKUP_DIR");
  return { database, images, backups, mode };
}

export function databaseUrl() {
  return "file:" + storagePaths().database;
}

export function imagesRoot() {
  return storagePaths().images;
}

export function demoDatabaseUrl() {
  if (process.env.SJT_ENV !== "demo" || process.env.NODE_ENV !== "development" ||
      process.env.SJT_CONFIRM_SEED !== "BORRAR_SOLO_DEMO" || testing()) {
    throw new Error("Semilla bloqueada. Solo se admite una demostración aislada");
  }
  const url = process.env.DATABASE_URL ?? "";
  if (!/^file:\/tmp\/sjt-demo-[a-zA-Z0-9_-]+\/demo\.db$/.test(url)) {
    throw new Error("Ruta de demostración no autorizada");
  }
  const dir = resolve(url.slice(5), "..");
  privateDirectory(dir);
  checkLocal(url.slice(5), false);
  return url;
}

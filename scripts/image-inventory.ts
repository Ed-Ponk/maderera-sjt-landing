// Uso local exclusivamente durante una ventana sin escrituras.
import { DatabaseSync } from "node:sqlite";
import { lstatSync, readdirSync, openSync, readSync, closeSync } from "node:fs";
import { storagePaths, checkLocal } from "../src/shared/lib/storage";
import { generatedName, imageKind, IMAGE_TARGETS, type ImageTarget } from "../src/admin/lib/image-reference";
import { checkStaging, openImage, staging } from "../src/admin/lib/images";

export async function inventory() {
  const { database, images } = storagePaths();
  checkLocal(database, false);
  checkLocal(images, true);
  checkStaging();
  for (const suffix of ["-wal","-shm","-journal"]) {
    if (lstatSync(database + suffix, {throwIfNoEntry:false})) throw Error("Se requiere una base en reposo");
  }
  const header = Buffer.alloc(20);
  const fd = openSync(database, "r");
  try {
    if (readSync(fd, header) !== 20 || header[18] !== 1 || header[19] !== 1) throw Error("Formato no admitido");
  } finally { closeSync(fd); }

  const owners = new Map<string, Set<string>>();
  const counts = { valid:0, shared:0, missing:0, unreferenced:0, historical:0, external:0,
    invalid:0, unknown:0, interrupted:0, irregular:0 };
  const refs = new Set<string>();
  const db = new DatabaseSync(database, {readOnly:true, allowExtension:false});
  try {
    db.exec("PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; BEGIN");
    const rows = db.prepare(`
      SELECT 'productos' target, id owner, imagenUrl url FROM productos
      UNION ALL SELECT 'productos', productoId, url FROM producto_imagenes
      UNION ALL SELECT 'sedes', id, imagenUrl FROM sedes
      UNION ALL SELECT 'sedes', sedeId, url FROM sede_imagenes
      UNION ALL SELECT 'contenido', key, value FROM site_content WHERE key IN
      ('inicio_hero_imagen','inicio_categoria_madera_imagen','inicio_categoria_tablero_imagen',
       'inicio_categoria_acabados_imagen','nosotros_imagen_1','nosotros_imagen_2')`);
    for (const {target,owner,url} of rows.iterate()) {
      if (!url) continue;
      if (typeof url !== "string") { counts.invalid++; continue; }
      const group = owners.get(url) ?? new Set<string>();
      group.add(String(target) + "/" + owner);
      owners.set(url, group);
      const kind = imageKind(url, target as ImageTarget);
      if (kind === "upload") refs.add(url);
      else if (kind === "historical" || kind === "static") counts.historical++;
      else if (kind === "external") counts.external++;
      else counts.invalid++;
    }
  } finally { db.close(); }
  for (const group of owners.values()) if (group.size > 1) counts.shared++;

  for (const dir of readdirSync(images)) {
    const root = images + "/" + dir;
    const stat = lstatSync(root);
    if (!stat.isDirectory()) {
      if (!stat.isFile() || stat.nlink !== 1) counts.irregular++;
      else counts.unknown++;
      continue;
    }
    if (!IMAGE_TARGETS.some(t => t === dir)) { counts.unknown++; continue; }
    checkLocal(root,true);
    for (const name of readdirSync(root)) {
      const url = "/uploads/" + dir + "/" + name;
      const present = refs.delete(url);
      const info = lstatSync(root + "/" + name);
      if (!info.isFile() || info.nlink !== 1) { counts.irregular++; continue; }
      if (!generatedName.test(name)) { counts.unknown++; continue; }
      const opened = await openImage(dir,name);
      if (!opened) { counts.irregular++; continue; }
      await opened.file.close();
      if (present) counts.valid++;
      if (!owners.has(url)) counts.unreferenced++;
    }
  }
  counts.missing = refs.size;
  if (lstatSync(staging, {throwIfNoEntry:false})) for (const name of readdirSync(staging)) {
    const info = lstatSync(staging + "/" + name);
    if (!info.isFile() || info.nlink !== 1) counts.irregular++;
    if (/^[a-f0-9-]{36}\.part$/.test(name)) counts.interrupted++;
    else counts.unknown++;
  }
  return counts;
}

if (require.main === module) {
  if (process.argv.length !== 2) process.exitCode = 2;
  else inventory().then(result => console.log(JSON.stringify(result))).catch(() => {
    console.error("Inventario incompleto. Revisar almacenamiento y ventana sin escrituras.");
    process.exitCode = 1;
  });
}

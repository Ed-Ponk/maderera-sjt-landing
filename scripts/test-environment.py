"""Ensayo local aislado. No copia secretos, datos de aplicación ni builds."""
import os
import json
import re
import secrets
import hashlib
import hmac
import shutil
import sqlite3
import stat
import subprocess
import tempfile
import time
from pathlib import Path

project = Path(__file__).resolve().parents[1]


def check(condition, message):
    if not condition:
        raise RuntimeError(message)


FILES = ("package.json", "tsconfig.json", "prisma/schema.prisma", "prisma/seed.ts",
         "scripts/backup-db.sh", "scripts/backup.ts", "src/shared/lib/prisma.ts",
         "src/shared/lib/storage.ts", "src/shared/lib/utils.ts", "src/shared/lib/url-policy.ts", "src/admin/lib/images.ts", "src/admin/lib/image-input.ts", "src/admin/lib/image-reference.ts",
         "src/admin/auth/password.ts", "src/admin/auth/policy.ts")
PACKAGES = ("prisma", "@prisma/client", "sharp", "tsx", "clsx", "tailwind-merge", "bcryptjs")


def safe_file(path, base):
    return (path.is_relative_to(base) and path.resolve() == path and
            path.is_file() and path.lstat().st_nlink == 1)


def dependency_files(base):
    """Solo paquetes alcanzables y formatos usados en ejecución, sin .bin ni .prisma previos."""
    seen = set()
    pending = [base / "node_modules" / name for name in PACKAGES]
    while pending:
        package = pending.pop()
        if package in seen:
            continue
        seen.add(package)
        manifest = package / "package.json"
        check(safe_file(manifest, base), "Paquete ausente o enlazado")
        meta = json.loads(manifest.read_text())
        for name in [*meta.get("dependencies", {}), *meta.get("optionalDependencies", {})]:
            check(re.fullmatch(r"(?:@[\w.-]+/)?[\w.-]+", name) and ".." not in name,
                  "Nombre de paquete inválido")
            for parent in (package, *package.parents):
                if not parent.is_relative_to(base):
                    break
                dep = parent / "node_modules" / name
                if dep.exists():
                    pending.append(dep)
                    break
        for folder, dirs, names in os.walk(package, followlinks=False):
            parent = Path(folder)
            dirs[:] = [d for d in dirs if not d.startswith(".") and
                       d.lower() not in ("node_modules", "backups", "uploads", "credentials",
                                         "secrets", "images", "private", "backup") and
                       not (parent / d).is_symlink()]
            for name in names:
                path = parent / name
                engine = name in ("query_engine_bg.sqlite.js", "query_engine_bg.sqlite.wasm-base64.js")
                if name.startswith(".") or (not engine and re.search(
                        r"credential|password|private[-_]?key|\.env\b|secret\.json|token\.json|"
                        r"\.(?:db|sqlite3?|pem|key|pfx|jks|wal|shm|journal|bak)(?:\W|$)", name, re.I)):
                    continue
                if not (name == "package.json" or path.suffix in (".js", ".cjs", ".mjs", ".node", ".wasm")
                        or re.fullmatch(r"libvips[\w.-]*\.so(?:\.\d+)*", name)
                        or re.fullmatch(r"schema-engine-[a-z0-9-]+-openssl-[0-9.]+x", name)
                        or name == "esbuild"):
                    continue
                if safe_file(path, base):
                    yield path


def prepare(base, dest):
    selected = [base / name for name in FILES] + list(dependency_files(base))
    for path in selected:
        check(safe_file(path, base), "Recurso no autorizado")
        with path.open("rb") as stream:
            header = stream.read(32)
        check(not header.startswith((b"SQLite format 3", b"-----BEGIN ")), "Recurso privado")
    for path in selected:
        out = dest / path.relative_to(base)
        out.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, out, follow_symlinks=False)


def isolation_test(root):
    base = root / "synthetic-input"
    dest = root / "synthetic-copy"
    for name in FILES:
        file = base / name
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text("{}")
    for name in PACKAGES:
        folder = base / "node_modules" / name
        folder.mkdir(parents=True)
        (folder / "package.json").write_text("{}")
    for name in ("src/.env.local", "src/extra.ts", "node_modules/sharp/private.db",
                 "node_modules/sharp/private.db-wal", "node_modules/sharp/credentials.json",
                 "node_modules/sharp/.env", "node_modules/sharp/customer.png"):
        (base / name).write_text("synthetic")
    (base / "node_modules/sharp/external.js").symlink_to(root / ".synthetic")
    prepare(base, dest)
    copied = {str(p.relative_to(dest)) for p in dest.rglob("*") if p.is_file() or p.is_symlink()}
    check(copied == set(FILES) | {f"node_modules/{name}/package.json" for name in PACKAGES},
          "Copia de un recurso inesperado")
    print("Lista de inclusión, archivos sensibles y enlace externo: OK")


def state(folder):
    """Prueba de conservación sin seguir enlaces ni leer ficheros especiales."""
    result = {}
    for path in [folder, *folder.rglob("*")]:
        info = path.lstat()
        data = (os.readlink(path) if path.is_symlink() else
                hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else None)
        result[str(path.relative_to(folder))] = (info.st_ino, info.st_mode, info.st_nlink, data)
    return result


def verify_manifest(snapshot, key, published):
    raw = (snapshot / "manifest.json").read_bytes()
    doc = json.loads(raw)
    check(hmac.compare_digest(hmac.digest(key, raw, "sha256").hex(),
                              (snapshot / "COMPLETE").read_text()), "Firma de copia")
    check(doc["version"] == 2 and doc["environment"] == "test" and
          snapshot.name == "sjt-test-" + doc["id"], "Identidad de la copia")
    items = {f["path"]: f for f in doc["entries"]}
    check(len(items) == len(doc["entries"]) and set(items) ==
          {"snapshot.db", "images", "images/test.png", "images/productos", "images/productos/" + published.name}, "Inventario incompleto")
    for name, record in items.items():
        file = snapshot / name
        if file.is_file():
            check(file.stat().st_size == record["size"] and
                  hashlib.sha256(file.read_bytes()).hexdigest() == record["sha256"], "Hash")
    print("HMAC, inventario, tamaños y SHA-256 verificados independientemente: OK")


def retention_tests(root, run, env, current):
    backups = root / "backups"
    images = root / "images"
    key = bytes.fromhex(env["BACKUP_HMAC_KEY"])
    command = "scripts/backup-db.sh"
    tsx = ("node", "--import", "tsx", "-e")
    current_state = state(current)
    # Alterar el reloj solo en este proceso de prueba, nunca por configuración operativa.
    old = """
      const now = Date.now() - 16 * 86400000;
      Date.now = () => now;
      require('./scripts/backup.ts');
    """

    def expired():
        before = set(backups.iterdir())
        run(*tsx, old)
        new, = set(backups.iterdir()) - before
        return new

    victim = expired()
    foreign = backups / "unrelated"
    foreign.mkdir()
    (foreign / "test").write_bytes(b"preserve")
    outside = root / "external.synthetic"
    outside.write_bytes(b"preserve")
    legacy = backups / "sjt-test-abcdef"
    legacy.mkdir()
    (legacy / "COMPLETE").write_text("sjt-v1")
    cases = {"ajeno": foreign, "anterior": legacy}
    for case in ("extra", "folder", "changed", "missing", "legacy", "corrupt", "traversal",
                 "duplicate", "absolute", "symlink", "hardlink", "incomplete", "other",
                 "bad-tag", "permission", "special", "altered-time", "wrong-env"):
        path = expired()
        image = path / "images/test.png"
        manifest = path / "manifest.json"
        marker = path / "COMPLETE"
        if case == "extra":
            (path / "extra.txt").write_text("keep")
        elif case == "folder":
            (path / "images/extra").mkdir()
        elif case == "changed":
            image.write_bytes(b"x" * image.stat().st_size)
        elif case == "missing":
            image.unlink()
        elif case == "legacy":
            manifest.unlink()
        elif case == "corrupt":
            manifest.write_bytes(b"{")
        elif case in ("traversal", "duplicate", "absolute", "wrong-env"):
            doc = json.loads(manifest.read_bytes())
            if case == "duplicate":
                doc["entries"].append(doc["entries"][0])
            elif case == "wrong-env":
                doc["environment"] = "production"
            else:
                doc["entries"][0]["path"] = "../external.synthetic" if case == "traversal" else str(outside)
            # Incluso con firma sintética válida, el inventario debe coincidir.
            raw = json.dumps(doc, separators=(",", ":")).encode()
            manifest.write_bytes(raw)
            marker.write_text(hmac.digest(key, raw, "sha256").hex())
        elif case == "symlink":
            image.unlink()
            image.symlink_to(outside)
        elif case == "hardlink":
            os.link(image, root / "link.synthetic")
        elif case == "incomplete":
            marker.unlink()
        elif case == "other":
            path = path.rename(backups / path.name.replace("-test-", "-development-"))
        elif case == "bad-tag":
            marker.write_bytes(b"0" * 64)
        elif case == "permission":
            image.chmod(0o644)
        elif case == "special":
            os.mkfifo(path / "images/pipe")
        elif case == "altered-time":
            manifest.write_bytes(manifest.read_bytes() + b" ")
        cases[case] = path
    expected = {case: state(path) for case, path in cases.items()}
    valid = state(victim)
    (images / "bad-link").symlink_to(outside)
    run(command, reject=True)
    (images / "bad-link").unlink()
    check(state(victim) == valid and any(p.name.startswith(".pending-") and
          not (p / "COMPLETE").exists() for p in backups.iterdir()), "Retención tras fallo")
    for days in ("0", "-1", "3.5", "3651", "invalid"):
        run(command, reject=True, RETENTION_DAYS=days)
    run(command, reject=True, BACKUP_HMAC_KEY="")
    check(state(victim) == valid, "Eliminación con configuración inválida")
    run(command, BACKUP_RETENTION="disabled")
    check(state(victim) == valid, "Retención desactivada no respetada")
    result = run(command)
    check("Retención omitida" in result.stderr, "Faltan advertencias")
    check(not victim.exists() and state(current) == current_state, "Vigencia incorrecta")
    print("Vencido retirado, vigente conservado, fallo de copia e intervalos inválidos: OK")

    # Hacer competir dos procesos reales mientras el primero mantiene el bloqueo.
    with subprocess.Popen([*tsx, """
        const fs = require('node:fs');
        const mkdir = fs.mkdirSync;
        fs.mkdirSync = (p, opts) => {
          const result = mkdir(p, opts);
          if (p.endsWith('/.sjt-lock')) {
            const until = Date.now()+15000;
            while (!fs.existsSync(process.env.HOME+'/release') && Date.now()<until)
              Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,25);
          }
          return result;
        };
        require('node:module').syncBuiltinESMExports();
        require('./scripts/backup.ts');
    """], cwd=root / "app", env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE) as first:
        try:
            for _ in range(200):
                if (backups / ".sjt-lock").is_dir():
                    break
                time.sleep(0.025)
            check((backups / ".sjt-lock").is_dir(), "No se obtuvo el bloqueo")
            second = run(command, reject=True)
            check("bloqueo ocupado" in second.stderr, "Segunda ejecución sin exclusión")
        finally:
            (root / "release").touch()
            first.communicate(timeout=30)
        check(first.returncode == 0, "El primer proceso no finalizó")

    def retiring(js):
        target = expired()
        prior = set(backups.iterdir())
        result = run(*tsx, """
          const fs = require('node:fs');
          const original = process.env.TARGET;
        """ + js + """
          require('node:module').syncBuiltinESMExports();
          require('./scripts/backup.ts');
        """, TARGET=str(target))
        check("Retención interrumpida" in result.stderr, "No se detectó interrupción")
        folder, = [p for p in set(backups.iterdir()) - prior if p.name.startswith(".retiring-")]
        return folder

    modified = retiring("""
      const rename = fs.renameSync;
      fs.renameSync = (a,b) => {
        if (a === original) fs.writeFileSync(a+'/extra.synthetic','conservar');
        rename(a,b);
      };
    """)
    check((modified / "extra.synthetic").read_text() == "conservar" and
          (modified / "snapshot.db").is_file() and (modified / "images/test.png").is_file(),
          "Cambio concurrente no conservado")
    partial = retiring("""
      const unlink = fs.unlinkSync;
      fs.unlinkSync = p => {
        if (p.endsWith('/snapshot.db')) throw Error('Fallo sintético');
        unlink(p);
      };
    """)
    check((partial / "snapshot.db").is_file() and (partial / "manifest.json").is_file() and
          not (partial / "images/test.png").exists(), "Fallo parcial no aislado")
    check(outside.read_bytes() == b"preserve" and state(current) == current_state,
          "Recursos externos afectados")
    for case, path in cases.items():
        check(state(path) == expected[case], f"Caso alterado: {case}")
    print("Dos procesos, cambio concurrente y fallo parcial aislado: OK")
    print("Conservación verificada:", ", ".join(cases))


def exercise(root):
    db = root / "test.db"
    images = root / "images"
    backups = root / "backups"
    app = root / "app"
    app.mkdir()
    images.mkdir()
    backups.mkdir()
    (root / ".synthetic").write_text("SJT-test-v1")
    isolation_test(root)
    prepare(project, app)
    env = dict(PATH=os.environ["PATH"], HOME=str(root), TMPDIR=str(root),
               SJT_ENV="test", NODE_ENV="test", SJT_TEST_ROOT=str(root),
               DATABASE_URL="file:" + str(db), IMAGES_ROOT=str(images),
               BACKUP_DIR=str(backups), BACKUP_HMAC_KEY=secrets.token_hex(32),
               BACKUP_RETENTION="enabled", CHECKPOINT_DISABLE="1",
               PRISMA_GENERATE_SKIP_AUTOINSTALL="true", npm_config_offline="true",
               PRISMA_HIDE_UPDATE_MESSAGE="true", NEXT_TELEMETRY_DISABLED="1")

    def run(*args, reject=False, **overrides):
        result = subprocess.run(args, cwd=app, env={**env, **overrides},
                                text=True, capture_output=True, timeout=100)
        if (result.returncode != 0) != reject:
            raise RuntimeError(f"{args[0]} exit {result.returncode}: {result.stderr[-1100:]}")
        return result

    check(root.parent == Path("/tmp") and root.resolve() == root and
          root.name.startswith("sjt-test-") and not os.path.lexists(db) and
          not (app / ".env").exists() and images.resolve().parent == root,
          "Destino de prueba ambiguo")
    schema = (app / "prisma/schema.prisma").read_text()
    datasource = schema.split("generator client", 1)[0]
    check(datasource.split() == 'datasource db { provider = "sqlite" url = env("DATABASE_URL") }'.split(),
          "Fuente de datos inesperada")
    print("Destino nuevo verificado", db, images, flush=True)
    prisma = ("node", "node_modules/prisma/build/index.js")
    tsx = ("node", "--import", "tsx")
    backup = "scripts/backup-db.sh"
    run(*prisma, "validate")
    run(*prisma, "generate")
    check(not os.path.lexists(db), "La base debe ser nueva")
    run(*prisma, "db", "push", "--skip-generate")
    check(db.is_file() and db.resolve() == db, "No se inicializó test.db")
    schema_after = (app / "prisma/schema.prisma").read_text()
    check(schema_after.split("generator client", 1)[0] == datasource, "Schema alterado")
    print("Prisma validate, generate y db push solo en test.db: OK")
    run(*tsx, "-e", """
      const {prisma}=require('./src/shared/lib/prisma');
      const {IMAGES_ROOT}=require('./src/admin/lib/images');
      if (IMAGES_ROOT!==process.env.IMAGES_ROOT) throw Error('images');
      prisma.siteContent.create({data:{key:'test-only',value:'synthetic'}})
        .finally(()=>prisma.$disconnect());
    """)
    def verify(file):
        conn = sqlite3.connect(file.as_uri() + "?mode=ro", uri=True)
        try:
            check(conn.execute("PRAGMA integrity_check").fetchall() == [("ok",)], "Integridad")
            rows = conn.execute("SELECT key,value FROM site_content ORDER BY key").fetchall()
            check(("test-only", "synthetic") in rows, "Contenido")
        finally:
            conn.close()

    verify(db)
    run(*tsx, "-e", """
        const lib = require('./src/shared/lib/storage');
        const assert = require('node:assert/strict');
        assert.equal(lib.databaseUrl(), 'file:' + lib.storagePaths('backup').database);
        const fs=require('node:fs');
        const images=require('./src/admin/lib/images');
        fs.symlinkSync(process.env.HOME,images.IMAGES_ROOT+'/external');
        assert.equal(images.resolveWithinImages('external','file.png'),null);
        fs.unlinkSync(images.IMAGES_ROOT+'/external');
    """)
    config = "require('./src/shared/lib/storage').databaseUrl()"
    for mode, name in [("development", "dev.db"), ("production", "prod.db")]:
        data = root / mode
        data.mkdir()
        (data / "images").mkdir()
        (data / "backups").mkdir()
        expected = "file:" + str(data / name)
        if mode == "production":
            (data / name).touch()

        opts = {**env, "SJT_ENV": mode, "NODE_ENV": mode, "DATABASE_URL": expected,
                "SJT_DATA_ROOT": str(data), "IMAGES_ROOT": str(data / "images"),
                "BACKUP_DIR": str(data / "backups")}
        del opts["SJT_TEST_ROOT"]
        subprocess.run([*tsx, "-e", f"if ({config} !== process.env.DATABASE_URL) process.exit(1)"],
                       cwd=app, env=opts, check=True)
        if mode == "development":
            check(not (data / name).exists(), "La validación creó una base")
            (data / name).touch()
        def paths(code):
            subprocess.run([*tsx, "-e", """
                const assert=require('node:assert/strict');
                const lib=require('./src/shared/lib/storage');
                const fs=require('node:fs');
                const env=process.env;
                function equivalent(){
                  assert.equal(lib.databaseUrl(), 'file:'+lib.storagePaths('backup').database);
                  assert.equal(lib.imagesRoot(), lib.storagePaths('backup').images);
                }
                function blocked(key,value){
                  const before=env[key]; env[key]=value;
                  for (const op of ['application','backup'])
                    assert.throws(()=>lib.storagePaths(op));
                  env[key]=before;
                }
            """ + code], cwd=app, env=opts, check=True)
        paths("""
            fs.symlinkSync(env.IMAGES_ROOT, env.SJT_DATA_ROOT+'/linked');
            equivalent();
            blocked('DATABASE_URL','file:../dev.db');
            blocked('DATABASE_URL','file:./other.db');
            blocked('IMAGES_ROOT',env.BACKUP_DIR+'/images');
            blocked('BACKUP_DIR',env.IMAGES_ROOT);
            blocked('IMAGES_ROOT',env.SJT_DATA_ROOT+'/linked');
            blocked('DATABASE_URL',env.DATABASE_URL+'?mode=ro');
        """)
        if mode == "development":
            paths("""
                env.DATABASE_URL='file:./dev.db';
                fs.writeFileSync('prisma/dev.db','',{flag:'wx'});
                equivalent();
                assert.equal(lib.databaseUrl(),'file:'+process.cwd()+'/prisma/dev.db');
            """)
        else:
            paths("""
                blocked('IMAGES_ROOT',env.HOME+'/images');
                blocked('DATABASE_URL','file:'+env.HOME+'/prod.db');
                blocked('DATABASE_URL','file:./dev.db');
                blocked('BACKUP_DIR',env.HOME+'/backups');
            """)
        base = data / name
        base.rename(data / "held")
        base.symlink_to(data / "held")
        paths("blocked('DATABASE_URL',env.DATABASE_URL);")
    print("Rutas relativas y absolutas, enlaces, solapamiento y límites de producción: OK")
    for mode in ["production", "test", "demo"]:
        result = run(*tsx, "prisma/seed.ts", reject=True, SJT_ENV=mode,
                     SJT_CONFIRM_SEED="BORRAR_SOLO_DEMO")
        check("Semilla bloqueada" in result.stderr, "Fallo inesperado del guard de semilla")
    # Simular explícitamente las otras barreras sin revelar rutas ni ejecutar main.
    demo = {**env, "SJT_ENV": "demo", "NODE_ENV": "development"}
    del demo["SJT_TEST_ROOT"]
    for confirm, reason in [("", "Semilla bloqueada"), ("BORRAR_SOLO_DEMO", "Ruta de demostración")]:
        result = subprocess.run([*tsx, "-e", "require('./src/shared/lib/storage').demoDatabaseUrl()"],
                                cwd=app, env={**demo, "SJT_CONFIRM_SEED": confirm},
                                capture_output=True, text=True)
        check(result.returncode != 0 and reason in result.stderr, "Barrera de demo incorrecta")
    run(*tsx, "-e", "require('./src/shared/lib/prisma')", reject=True,
        DATABASE_URL="file:./dev.db")
    run(*tsx, "-e", "require('./src/admin/lib/images')", reject=True,
        IMAGES_ROOT=str(root / "other"))
    verify(db)
    print("Semilla denegada antes de borrar. Rutas ajenas rechazadas.")
    run(*tsx, "-e", """const {publishImage}=require('./src/admin/lib/images');
      require('sharp')({create:{width:3,height:3,channels:3,background:'red'}})
        .webp().toBuffer().then(data=>publishImage(data,'productos'))""")
    published, = (images / "productos").glob("*.webp")
    shared_url = "/uploads/productos/" + published.name
    shared_hash = hashlib.sha256(published.read_bytes()).hexdigest()
    conn = sqlite3.connect(db)
    try:
        conn.execute("INSERT INTO categorias(id,nombre,slug,createdAt,updatedAt) VALUES('cat-s','Sintetica','sintetica',datetime('now'),datetime('now'))")
        conn.execute("""INSERT INTO productos(id,nombre,slug,descripcion,tipoProducto,categoriaId,imagenUrl,createdAt,updatedAt)
                         VALUES('p1','Uno','uno','d','ACABADO','cat-s',?,datetime('now'),datetime('now'))""", (shared_url,))
        conn.execute("""INSERT INTO productos(id,nombre,slug,descripcion,tipoProducto,categoriaId,imagenUrl,createdAt,updatedAt)
                         VALUES('p2','Dos','dos','d','ACABADO','cat-s',?,datetime('now'),datetime('now'))""", (shared_url,))
        conn.execute("INSERT INTO producto_imagenes(id,productoId,url,orden) VALUES('i1','p1',?,0)", (shared_url,))
        conn.execute("INSERT INTO producto_imagenes(id,productoId,url,orden) VALUES('i2','p2',?,0)", (shared_url,))
        conn.execute("INSERT INTO site_content(key,value,updatedAt) VALUES('inicio_hero_imagen',?,datetime('now'))", (shared_url,))
        conn.commit()
    finally:
        conn.close()
    pending = root / "images.pending/interrupted.part"
    pending.write_bytes(b"partial")
    run(backup, reject=True)
    pending.unlink()
    os.link(published, pending)
    run(backup, reject=True)
    check(published.stat().st_nlink == 2 and not list(backups.iterdir()), "Enlace alterado")
    pending.unlink()
    image = images / "test.png"
    run("node", "-e", """require('sharp')({create:{width:2,height:2,channels:3,
        background:'white'}}).png().toFile(process.env.IMAGES_ROOT+'/test.png')""")
    check(image.stat().st_size > 0, "Imagen sintética ausente")
    for bad in [dict(DATABASE_URL=""), dict(DATABASE_URL="file:./dev.db"),
                dict(DB_PATH="legacy"), dict(BACKUP_DIR=str(images)), dict(RETENTION_DAYS="0")]:
        run(backup, reject=True, **bad)
    # La ausencia del origen debe fallar sin crear un archivo SQLite vacío.
    held = db.with_suffix(".held")
    db.rename(held)
    run(backup, reject=True)
    check(not db.exists(), "Origen ausente recreado")
    held.rename(db)
    run(backup, "--dry-run")
    check(not list(backups.iterdir()), "Dry run escribió archivos")
    run(backup)
    snapshot, = backups.iterdir()
    check((snapshot / "COMPLETE").is_file(), "Copia incompleta")
    for file in snapshot.rglob("*"):
        check(file.stat().st_mode & 0o077 == 0, "Permisos no privados")
    verify_manifest(snapshot, bytes.fromhex(env["BACKUP_HMAC_KEY"]), published)
    restored = root / "restore"
    restored.mkdir()
    with (snapshot / "snapshot.db").open("rb") as source, (restored / "copy.db").open("xb") as target:
        shutil.copyfileobj(source, target)
    shutil.copytree(snapshot / "images", restored / "images")
    verify(restored / "copy.db")
    check((restored / "images/test.png").read_bytes() == image.read_bytes(), "Imagen distinta")
    verify(db)
    restored_img = restored / "images/productos" / published.name
    check(restored_img.read_bytes() == published.read_bytes(), "WebP restaurado distinto")
    check(hashlib.sha256(restored_img.read_bytes()).hexdigest() == shared_hash, "SHA-256 distinto")
    conn = sqlite3.connect(restored / "copy.db")
    try:
        check(conn.execute("PRAGMA integrity_check").fetchone()[0] == "ok", "Integridad restaurada")
        check(conn.execute("PRAGMA foreign_key_check").fetchall() == [], "FK restaurada")
        refs = conn.execute("SELECT imagenUrl FROM productos ORDER BY id").fetchall()
        refs += conn.execute("SELECT url FROM producto_imagenes ORDER BY id").fetchall()
        refs += conn.execute("SELECT value FROM site_content WHERE key='inicio_hero_imagen'").fetchall()
    finally:
        conn.close()
    check(all(r[0] == shared_url for r in refs) and len(refs) == 5, "Referencias compartidas alteradas")
    info = restored_img.stat()
    check(info.st_nlink == 1 and stat.S_ISREG(info.st_mode) and (info.st_mode & 0o777) == 0o600, "Permisos restaurados")
    check(restored_img.read_bytes()[:12].startswith(b'RIFF') and restored_img.read_bytes()[8:12] == b'WEBP', "WebP restaurado")
    probe_root = Path(tempfile.mkdtemp(prefix="sjt-test-"))
    try:
        probe_env = dict(env)
        probe_env.update({
            "SJT_ENV": "test",
            "NODE_ENV": "test",
            "SJT_TEST_ROOT": str(probe_root),
            "DATABASE_URL": f"file:{probe_root / 'test.db'}",
            "IMAGES_ROOT": str(probe_root / "images"),
            "BACKUP_DIR": str(probe_root / "backups"),
            "BACKUP_RETENTION": "disabled",
            "QUOTATIONS_ENABLED": "false",
            "PROBE_NAME": published.name,
        })
        (probe_root / "images" / "productos").mkdir(parents=True)
        (probe_root / "backups").mkdir(parents=True)
        (probe_root / ".synthetic").write_text("SJT-test-v1")
        (probe_root / "test.db").touch()
        shutil.copy2(restored_img, probe_root / "images" / "productos" / published.name)
        probe = subprocess.run([
            "node", "--import", "tsx", "--input-type=module", "-e",
            "import {createHash} from 'node:crypto';"
            "const m=await import('./src/app/uploads/[...path]/route.ts'); const GET=m.default?.GET;"
            "const name=process.env.PROBE_NAME;"
            "const res=await GET(new Request('http://localhost/uploads/productos/'+name),{params:Promise.resolve({path:['productos',name]})});"
            "const b=Buffer.from(await res.arrayBuffer());"
            "console.log(JSON.stringify({url:name,status:res.status,type:res.headers.get('content-type'),nosniff:res.headers.get('x-content-type-options'),len:b.length,sha:createHash('sha256').update(b).digest('hex')}));"
        ], cwd=Path(__file__).resolve().parent.parent, env=probe_env, capture_output=True, text=True)
        check(probe.returncode == 0, f"Entrega handler restaurado: {probe.stderr[-200:]}")
        out = json.loads(probe.stdout.strip().splitlines()[-1])
        expected = {"url": published.name, "status": 200, "type": "image/webp", "nosniff": "nosniff", "len": restored_img.stat().st_size, "sha": shared_hash}
        check(out == expected, f"Entrega restaurada inesperada: {out} != {expected}")
    finally:
        shutil.rmtree(probe_root, ignore_errors=True)
    print("IMAGE_SHARED_REFERENCE_RESTORE_OK")
    print("IMAGE_BACKUP_RESTORE_OK")
    print("Copia, permisos, restauración, integridad, registro e imagen: OK")
    original = (db.read_bytes(), image.read_bytes())
    retention_tests(root, run, env, snapshot)
    verify(db)
    check(original == (db.read_bytes(), image.read_bytes()), "Origen modificado")


if __name__ == "__main__":
    os.umask(0o077)
    with tempfile.TemporaryDirectory(dir="/tmp", prefix="sjt-test-") as work:
        exercise(Path(work))
    check(not Path(work).exists(), "Limpieza incompleta")
    print("Entorno temporal retirado.")

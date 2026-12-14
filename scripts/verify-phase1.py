"""Pruebas de usuarios y, con --smoke, compilación independiente de SJT."""
import argparse
import sqlite3
from contextlib import closing
from html.parser import HTMLParser
from http.client import HTTPConnection
import os
import shutil
import signal
import socket
import subprocess
import tempfile
import time
from pathlib import Path
import secrets
from urllib.parse import parse_qs, urlsplit

PROJECT = Path(__file__).resolve().parents[1]


def run(args, cwd, env):
    print("+", *args, flush=True)
    if args[:2] not in (["node", "tests/admin-e2e.mjs"], ["node", "tests/cart-browser.mjs"]):
        subprocess.run(args, cwd=cwd, env=env, check=True)
        return
    browser = subprocess.Popen(args, cwd=cwd, env=env, start_new_session=True)
    try:
        code = browser.wait(timeout=240)
        if code:
            raise subprocess.CalledProcessError(code, args)
    finally:
        try:
            os.killpg(browser.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        browser.wait()


def isolated(root):
    if root.resolve() != root or root.parent != Path("/tmp") or not root.name.startswith("sjt-test-"):
        raise RuntimeError("Raíz temporal inesperada")
    (root / ".synthetic").write_text("SJT-test-v1")
    for name in ("images", "backups"):
        (root / name).mkdir()
    return dict(PATH=os.environ["PATH"], HOME=str(root), TMPDIR=str(root),
                SJT_TEST_ROOT=str(root), NODE_ENV="test", SJT_ENV="test",
                DATABASE_URL="file:" + str(root / "test.db"),
                IMAGES_ROOT=str(root / "images"), BACKUP_DIR=str(root / "backups"),
                CHECKPOINT_DISABLE="1", PRISMA_GENERATE_SKIP_AUTOINSTALL="true",
                NEXT_TELEMETRY_DISABLED="1", PRISMA_SKIP_POSTINSTALL_GENERATE="1")


def initialize(app, root, env):
    db = root / "test.db"
    schema = (app / "prisma/schema.prisma").read_text()
    if schema.split("generator client", 1)[0].split() != (
            'datasource db { provider = "sqlite" url = env("DATABASE_URL") }'.split()):
        raise RuntimeError("Fuente Prisma inesperada")
    (root / "schema.prisma").write_text(schema)
    prisma = ["node", str(app / "node_modules/prisma/build/index.js")]
    run([*prisma, "validate"], root, env)
    if (root.parent != Path("/tmp") or root.resolve() != root or not root.name.startswith("sjt-test-")
            or (root / ".synthetic").read_text() != "SJT-test-v1"
            or os.path.lexists(db) or env["DATABASE_URL"] != "file:" + str(db)):
        raise RuntimeError("Solo se inicializan bases nuevas")
    run([*prisma, "db", "push", "--skip-generate"], root, env)
    if db.resolve() != db or not db.is_file() or db.stat().st_nlink != 1:
        raise RuntimeError("Base temporal inválida")


def users(app, root, env):
    initialize(app, root, env)
    run(["node", "--import", "tsx",
         "--test", "--test-isolation=none", "tests/usuarios.test.ts", "tests/commercial.test.ts", "tests/abuse.test.ts", "tests/images.test.ts"], app, env)


def copy_sources(app):
    # Lista de fuentes de Git, sin activos comerciales ni directorios generados.
    names = subprocess.check_output(["git", "ls-files", "-z", "src"], cwd=PROJECT)
    files = [s for s in names.decode().split("\0") if s.endswith((".tsx", ".ts", ".css"))]
    files += ["package.json", "yarn.lock", "tsconfig.json", "prisma/schema.prisma",
              "prisma/seed.ts", "next-env.d.ts", "next.config.ts", "postcss.config.mjs",
              "tailwind.config.ts", "eslint.config.mjs", "scripts/backup.ts",
              "tests/usuarios.test.ts", "tests/fixtures.mjs", "scripts/verify-phase1.py"]
    # Incluye fuentes nuevas durante la validación previa al commit.
    files = sorted(set(files + [
        "src/admin/lib/image-input.ts", "src/admin/lib/image-reference.ts", "src/admin/lib/image-processing.ts",
        "src/admin/auth/client-ip.ts", "src/admin/auth/policy.ts", "src/admin/usuarios/write.ts",
        "tests/proxy-http.mjs", "tests/cart-browser.mjs", "tests/admin-e2e.mjs", "tests/commercial.test.ts", "src/cotizacion/components/CartAction.tsx",
        "src/shared/components/Commercial.tsx", "src/shared/lib/commercial.ts", "src/shared/lib/directory.ts",
    ]))
    for name in files:
        source = PROJECT / name
        if not source.is_file() or source.resolve() != source or source.stat().st_nlink != 1:
            raise RuntimeError("Fuente inesperada")
        target = app / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)


class PageText(HTMLParser):
    """Exclude metadata, styles and Next.js hydration payloads."""
    def __init__(self):
        super().__init__()
        self.skip = 0
        self.parts = []
        self.links = []
        self.labels = []

    excluded = {"head", "script", "style", "template", "noscript"}

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if not self.skip and tag == "a":
            self.links.append(values.get("href") or "")
        if not self.skip and tag == "button":
            self.labels.append(values.get("aria-label"))
        if tag in self.excluded:
            self.skip += 1

    def handle_endtag(self, tag):
        if tag in self.excluded:
            self.skip -= 1

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def run_admin_e2e(app, port, env):
    chromium = os.environ.get("SJT_CHROMIUM")
    if not chromium:
        print("Chromium OMITIDO (SJT_CHROMIUM ausente)")
        return
    seller_password = secrets.token_hex(20)
    admin_email = "admin@example.invalid"
    admin_password = "AdminPass_" + secrets.token_hex(8)
    (app / "tests/create-admin.mjs").write_text(
        "import { prisma } from '../src/shared/lib/prisma.ts';\n"
        "import bcrypt from 'bcryptjs';\n"
        "const hash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);\n"
        "await prisma.usuario.create({data:{email:process.env.ADMIN_EMAIL,nombre:'Admin Sintetico',passwordHash:hash,rol:'ADMIN',activo:true}});\n"
        "const sellerHash = await bcrypt.hash(process.env.SELLER_PASSWORD, 12);\n"
        "await prisma.usuario.create({data:{email:'ventas@example.invalid',nombre:'Ventas Sintetico',passwordHash:sellerHash,rol:'VENDEDOR',activo:true}});\n"
        "await prisma.$disconnect();\n"
    )
    run(["node", "--import", "tsx", "tests/create-admin.mjs"], app,
        {**env, "ADMIN_EMAIL": admin_email, "ADMIN_PASSWORD": admin_password, "SELLER_PASSWORD": seller_password})
    # NextURL normalizes loopback addresses to localhost. Keep cookies on one host.
    origin = f"http://localhost:{port}"
    admin_env = dict(env)
    admin_env.update(SJT_CHROMIUM=chromium, AUTH_URL=origin, ADMIN_EMAIL=admin_email, ADMIN_PASSWORD=admin_password, SELLER_PASSWORD=seller_password)
    run(["node", "tests/admin-e2e.mjs"], app, admin_env)
    con = sqlite3.connect(str(Path(env["SJT_DATA_ROOT"]) / "prod.db"))
    contacts = con.execute("select id,nombre,whatsapp,activo from contactos order by nombre").fetchall()
    sedes = con.execute(
        "select s.nombre,s.telefono,s.horario,c.whatsapp,c.activo "
        "from sedes s left join contactos c on c.id=s.contactoId order by s.nombre"
    ).fetchall()
    con.close()

    names = [c[1] for c in contacts]
    assert "Contacto Alfa" in names and "Contacto Beta" in names
    beta = [c for c in contacts if c[1] == "Contacto Beta"][0]
    assert beta[2] == "51900000303" and beta[3] == 1
    alfa = [c for c in contacts if c[1] == "Contacto Alfa"][0]
    assert alfa[3] == 0
    sede_rows = {s[0]: s for s in sedes}
    assert sede_rows["Sede Uno"][3:] == ("51900000101", 0)
    assert sede_rows["Sede Dos"][3] == "51900000303"
    assert sede_rows["Sede Tres"][3] == "51900000101"
    # Server Action protection: associated contact must not be deleted.
    (app / "tests/delete-contact-check.mjs").write_text(
        "import assert from 'node:assert/strict';\n"
        "import { prisma } from '../src/shared/lib/prisma.ts';\n"
        "import { createRequire } from 'node:module';\n"
        "const load = createRequire(import.meta.url);\n"
        "const key = load.resolve('../src/admin/auth/auth'); load(key);\n"
        "const admin = await prisma.usuario.findUniqueOrThrow({where:{email:'admin@example.invalid'}});\n"
        "load.cache[key].exports = {auth: async () => ({user:{id:admin.id,sessionVersion:admin.sessionVersion}})};\n"
        "const {deleteContacto} = await import('../src/admin/contactos/actions.ts');\n"
        "const beta = await prisma.contacto.findFirst({ where: { nombre: 'Contacto Beta' } });\n"
        "assert.ok(beta);\n"
        "const result = await deleteContacto(beta.id);\n"
        "assert.match(result.message, /^Reasigna o desvincula/);\n"
        "assert.equal(result.ok, false);\n"
        "const still = await prisma.contacto.findUnique({ where: { id: beta.id } });\n"
        "assert.ok(still);\n"
        "await prisma.$disconnect();\n"
        "console.log('DELETE_ACTION_PROTECTED_OK');\n"
    )
    run(["node", "--import", "tsx", "tests/delete-contact-check.mjs"], app, env)
    print("ADMIN_E2E_DB_OK")
    print("ADMIN_E2E_PASS", flush=True)
    return admin_env


def http_tests(app, port, env):
    server = subprocess.Popen(["yarn", "start", "--hostname", "127.0.0.1", "--port", str(port)],
                              cwd=app, env=env, start_new_session=True)
    try:
        for _ in range(100):
            if server.poll() is not None:
                raise RuntimeError("El servidor terminó antes de responder")
            try:
                with socket.create_connection(("127.0.0.1", port), timeout=1):
                    break
            except ConnectionRefusedError:
                time.sleep(.15)
        else:
            raise TimeoutError("El servidor no inició")

        routes = [
            ("/", 200, None, "SJT sintético"),
            ("/catalogo", 307, "/catalogo/maderas-en-tablones", None),
            ("/catalogo/maderas-en-tablones", 200, None, "SJT sintético"),
            ("/producto/sjt-test", 200, None, "SJT sintético"),
            ("/sedes", 307, "/sedes/sjt-test", None),
            ("/sedes/sjt-test", 200, None, "Sede sintética"),
            ("/ruta-inexistente-sjt", 404, None, None),
            ("/admin", 307, "/admin/login", None),
            ("/admin/productos", 307, "/admin/login", None),
            ("/admin/login", 200, None, "Panel"),
        ]
        enabled = env["QUOTATIONS_ENABLED"] == "true"
        failures = []
        for path, code, target, marker in routes:
            conn = HTTPConnection("127.0.0.1", port, timeout=20)
            try:
                conn.request("GET", path, headers={"Cookie": "sjt-sede-v1=sjt-test"})
                response = conn.getresponse()
                location = urlsplit(response.getheader("Location", ""))
                body = response.read().decode()
                print(path, response.status, location.path, flush=True)
                page = PageText()
                page.feed(body)
                page.close()
                content = " ".join(" ".join(page.parts).split())
                # App Router also uses its error shell for redirect().
                # Validate 307 by status and Location, then check the destination HTML.
                error_page = code == 200 and 'id="__next_error__"' in body
                if response.status != code or (marker and marker not in content) or error_page:
                    print(content[:250], flush=True)
                    raise RuntimeError("Estado o contenido incorrecto en " + path)
                if code == 200 and not path.startswith("/admin"):
                    if ("Ver carrito de cotización" in page.labels) != enabled:
                        raise RuntimeError("Carrito inesperado en " + path)
                    if path in ("/", "/catalogo/maderas-en-tablones", "/producto/sjt-test"):
                        if ("Cotizar producto disponible" in page.labels) != enabled:
                            raise RuntimeError("CTA inesperado en " + path)
                        if not enabled and "Cotiza " in body:
                            raise RuntimeError("Metadata de cotización activa")
                if target and (location.path != target or location.netloc not in
                               ("", "localhost:" + str(port), "127.0.0.1:" + str(port))):
                    raise RuntimeError("Redirección incorrecta en " + path)
                if target == "/admin/login" and parse_qs(location.query).get("callbackUrl") != [path]:
                    raise RuntimeError("Retorno administrativo incorrecto")
            except RuntimeError as error:
                failures.append(str(error))
            finally:
                conn.close()
        # Dynamic product page with explicit branch, independent of the default.
        if not enabled:
            for slug in ("sjt-test", "sin-canal"):
                conn = HTTPConnection("127.0.0.1", port, timeout=20)
                try:
                    conn.request("GET", "/producto/sjt-test?sede=" + slug)
                    response = conn.getresponse()
                    page = PageText()
                    page.feed(response.read().decode())
                    page.close()
                    links = [urlsplit(h) for h in page.links if h.startswith("https://wa.me/")]
                    if response.status != 200 or bool(links) != (slug == "sjt-test"):
                        raise RuntimeError("Enlace comercial inesperado")
                    if links and (any(link.path != "/51900000001" for link in links) or
                                  not any("SJT sintético" in msg and "Sede sintética" in msg
                                          for link in links for msg in parse_qs(link.query).get("text", []))):
                        raise RuntimeError("Destinatario o mensaje incorrecto")
                    print("Contacto verificado", slug, flush=True)
                finally:
                    conn.close()
        if failures:
            raise RuntimeError(", ".join(failures))
        observe_changes(port, env)
        if os.environ.get("SJT_CHROMIUM"):
            run(["node", "tests/cart-browser.mjs", os.environ["SJT_CHROMIUM"]], app, env)
            return run_admin_e2e(app, port, env)
        else:
            print("Chromium OMITIDO (SJT_CHROMIUM ausente)")
    finally:
        if server.poll() is None:
            os.killpg(server.pid, signal.SIGTERM)
            try:
                server.wait(timeout=10)
            except subprocess.TimeoutExpired:
                os.killpg(server.pid, signal.SIGKILL)
                server.wait()
        print("Servidor temporal detenido", flush=True)


def observe_changes(port, env):
    # Same server and same URLs before and after independent committed changes.
    root = Path(env["TMPDIR"])
    db = root / "runtime/prod.db"
    if (root.parent != Path("/tmp") or not root.name.startswith("sjt-test-")
            or db.resolve() != db or db.stat().st_nlink != 1
            or (root / ".synthetic").read_text() != "SJT-test-v1"
            or env["DATABASE_URL"] != "file:" + str(db)):
        raise RuntimeError("Only the disposable smoke database may change")

    def fetch(path, expected=200):
        conn = HTTPConnection("127.0.0.1", port, timeout=20)
        try:
            conn.request("GET", path)
            response = conn.getresponse()
            page = PageText()
            page.feed(response.read().decode())
            page.close()
            if response.status != expected or "Sede privada" in page.parts:
                raise RuntimeError("Unexpected page " + path)
            return " ".join(page.parts), [h for h in page.links if h.startswith("https://wa.me/")]
        finally:
            conn.close()

    def verify(number, schedule, state):
        page, links = fetch("/sedes/sjt-test")
        product, actions = fetch("/producto/sjt-test?sede=sjt-test")
        if schedule not in page or state not in product:
            raise RuntimeError("Stale hours or stock")
        if not links or any(not h.startswith("https://wa.me/" + number + "?") for h in links + actions):
            raise RuntimeError("Stale recipient")

    with closing(sqlite3.connect(db.as_uri() + "?mode=rw", uri=True)) as conn:
        conn.execute("PRAGMA foreign_keys=ON")
        if conn.execute("SELECT count(*) FROM sedes WHERE id='sjt-test'").fetchone() != (1,):
            raise RuntimeError("Wrong fixture")
        verify("51900000001", "Horario inicial", "Disponible")
        with conn:
            conn.execute("UPDATE contactos SET whatsapp='51900000003' WHERE id='shared'")
            conn.execute("UPDATE sedes SET horario='Horario actualizado' WHERE id='sjt-test'")
            conn.execute("UPDATE producto_sedes SET estado='A_PEDIDO' WHERE sedeId='sjt-test'")
        verify("51900000003", "Horario actualizado", "Disponible bajo pedido")
        if "51900000003" not in str(fetch("/sedes/gamma")[1]):
            raise RuntimeError("Shared contact stale")
        with conn:
            conn.execute("UPDATE contactos SET activo=0 WHERE id='shared'")
        if fetch("/sedes/gamma")[1] or fetch("/sedes/sjt-test")[1]:
            raise RuntimeError("Inactive contact exposed")
        with conn:
            conn.execute("UPDATE sedes SET contactoId='other' WHERE id='sjt-test'")
        verify("51900000002", "Horario actualizado", "Disponible bajo pedido")
        with conn:
            conn.execute("UPDATE sedes SET activa=0 WHERE id='sjt-test'")
        if fetch("/producto/sjt-test?sede=sjt-test")[1]:
            raise RuntimeError("Inactive branch exposed")
        with conn:
            conn.execute("UPDATE contactos SET activo=1, whatsapp='51900000001' WHERE id='shared'")
            conn.execute("UPDATE sedes SET activa=1, contactoId='shared', horario='Horario inicial' WHERE id='sjt-test'")
            conn.execute("UPDATE producto_sedes SET estado='DISPONIBLE' WHERE sedeId='sjt-test'")
        verify("51900000001", "Horario inicial", "Disponible")
        for slug in ["futura", "oculta", "sin-canal", "missing"]:
            if fetch("/producto/sjt-test?sede=" + slug)[1]:
                raise RuntimeError("Unexpected destination " + slug)
        if "Filtros inválidos" not in fetch("/catalogo/maderas-en-tablones?espesorMin=1mm")[0]:
            raise RuntimeError("Malformed filter")
        print("Cache, shared contact, reassignment, hours, activity, stock, filters OK", flush=True)


def smoke(root, env, flag):
    env["QUOTATIONS_ENABLED"] = flag
    app = root / "app"
    app.mkdir()
    copy_sources(app)
    env["YARN_CACHE_FOLDER"] = os.environ.get("YARN_CACHE_FOLDER", str(Path.home() / ".cache/yarn"))
    run(["yarn", "install", "--frozen-lockfile", "--offline", "--non-interactive"], app, env)
    initialize(app, root, env)
    run(["node_modules/.bin/prisma", "generate"], app, env)
    (app / "public/images").mkdir(parents=True)
    run(["node", "--import", "tsx", "tests/fixtures.mjs"], app, env)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    # Solo esta SQLite recién creada cambia de ubicación. El servidor recibe
    # una raíz privada hermana del checkout y las validaciones originales.
    data = root / "runtime"
    data.mkdir()
    for name in ("images", "backups"):
        (root / name).rename(data / name)
    (root / "test.db").rename(data / "prod.db")
    del env["SJT_TEST_ROOT"]
    origin = f"http://127.0.0.1:{port}"
    env.update(SJT_ENV="production", NODE_ENV="production", SJT_DATA_ROOT=str(data),
               DATABASE_URL="file:" + str(data / "prod.db"), IMAGES_ROOT=str(data / "images"),
               BACKUP_DIR=str(data / "backups"), AUTH_SECRET=secrets.token_hex(32),
               AUTH_URL=origin, NEXT_PUBLIC_SITE_URL=origin, AUTH_TRUST_HOST="true",
               ADMIN_HOST="admin.example.invalid")
    run(["yarn", "build"], app, env)
    admin_env = http_tests(app, port, env)
    if admin_env and flag == "true":
        subprocess.run(["node", "tests/proxy-http.mjs"], cwd=app, check=True, timeout=90,
                       env={**admin_env, "SJT_CLIENT_IP_MODE": "single-proxy"})


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Se requieren aserciones de Python")
    if os.environ.get("SJT_CHROMIUM"):
        os.environ["SJT_CHROMIUM"] = str(Path(os.environ["SJT_CHROMIUM"]).resolve(strict=True))
    parser = argparse.ArgumentParser()
    parser.add_argument("--smoke", action="store_true")
    parser.add_argument("--quotations", choices=["true", "false"], default="false")
    args = parser.parse_args()
    os.umask(0o077)
    with tempfile.TemporaryDirectory(dir="/tmp", prefix="sjt-test-") as work:
        root = Path(work)
        env = isolated(root)
        if args.smoke:
            smoke(root, env, args.quotations)
        else:
            users(PROJECT, root, env)

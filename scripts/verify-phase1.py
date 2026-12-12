"""Pruebas de usuarios y, con --smoke, compilación independiente de SJT."""
import argparse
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
    subprocess.run(args, cwd=cwd, env=env, check=True)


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
    if os.path.lexists(db) or env["DATABASE_URL"] != "file:" + str(db):
        raise RuntimeError("Solo se inicializan bases nuevas")
    run([*prisma, "db", "push", "--skip-generate"], root, env)
    if db.resolve() != db or not db.is_file() or db.stat().st_nlink != 1:
        raise RuntimeError("Base temporal inválida")


def users(app, root, env):
    initialize(app, root, env)
    run(["node", "--import", "tsx",
         "--test", "--test-isolation=none", "tests/usuarios.test.ts", "tests/commercial.test.ts"], app, env)


def copy_sources(app):
    # Lista de fuentes de Git, sin activos comerciales ni directorios generados.
    names = subprocess.check_output(["git", "ls-files", "-z", "src"], cwd=PROJECT)
    files = [s for s in names.decode().split("\0") if s.endswith((".tsx", ".ts", ".css"))]
    files += ["package.json", "yarn.lock", "tsconfig.json", "prisma/schema.prisma",
              "prisma/seed.ts", "next-env.d.ts", "next.config.ts", "postcss.config.mjs",
              "tailwind.config.ts", "eslint.config.mjs", "scripts/backup.ts",
              "tests/usuarios.test.ts", "tests/fixtures.mjs", "scripts/verify-phase1.py"]
    # Fuentes nuevas revisadas, todavía sin commit en Fase 2.
    files = sorted(set(files + [
        "tests/cart-browser.mjs", "tests/commercial.test.ts", "src/cotizacion/components/CartAction.tsx",
        "src/shared/components/Commercial.tsx", "src/shared/lib/commercial.ts",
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
                conn.request("GET", path)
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
        if os.environ.get("SJT_CHROMIUM"):
            run(["node", "tests/cart-browser.mjs", os.environ["SJT_CHROMIUM"]], app, env)
    finally:
        if server.poll() is None:
            os.killpg(server.pid, signal.SIGTERM)
            try:
                server.wait(timeout=10)
            except subprocess.TimeoutExpired:
                os.killpg(server.pid, signal.SIGKILL)
                server.wait()
        print("Servidor temporal detenido", flush=True)


def smoke(root, env, flag):
    env.update(QUOTATIONS_ENABLED=flag, SJT_BRANCH_CONTACTS='[["test-branch","test-contact"]]')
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
    http_tests(app, port, env)


if __name__ == "__main__":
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

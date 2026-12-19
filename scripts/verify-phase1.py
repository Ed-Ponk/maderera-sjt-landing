"""Pruebas de usuarios y, con --smoke, compilación independiente de SJT."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import sqlite3
from contextlib import closing
from html.parser import HTMLParser
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import os
import shutil
import signal
import socket
import subprocess
import tempfile
import threading
import time
from pathlib import Path
import secrets
from urllib.parse import parse_qs, urlencode, urlsplit

PROJECT = Path(__file__).resolve().parents[1]
from process_supervisor import ProcessSupervisor

PROCESS_SUPERVISOR = ProcessSupervisor()


def run(args, cwd, env, timeout=240):
    print("+", *args, flush=True)
    proc = PROCESS_SUPERVISOR.spawn(args, cwd=cwd, env=env)
    try:
        code = proc.wait(timeout=timeout)
    except subprocess.TimeoutExpired:
        PROCESS_SUPERVISOR.stop(proc, grace=2.0)
        raise
    finally:
        PROCESS_SUPERVISOR.stop(proc, grace=1.0)
    if code:
        raise subprocess.CalledProcessError(code, args)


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
        "--test", "--test-isolation=none", "tests/usuarios.test.ts", "tests/commercial.test.ts", "tests/abuse.test.ts", "tests/images.test.ts", "tests/contracts.test.ts", "tests/url-policy.test.ts", "tests/structured-data.test.ts", "tests/catalog-pagination.test.ts"], app, env)
    run(["node", "--import", "tsx", "--test", "--test-isolation=none", "tests/request-origin.test.ts"], app, env)


def copy_sources(app):
    # Lista de fuentes de Git, sin activos comerciales ni directorios generados.
    names = subprocess.check_output(["git", "ls-files", "-z", "src"], cwd=PROJECT)
    files = [s for s in names.decode().split("\0") if s.endswith((".tsx", ".ts", ".css"))]
    files += ["package.json", "yarn.lock", "tsconfig.json", "prisma/schema.prisma",
              "prisma/seed.ts", "next-env.d.ts", "next.config.ts", "postcss.config.mjs",
              "tailwind.config.ts", "eslint.config.mjs", "scripts/backup.ts",
              "tests/usuarios.test.ts", "tests/fixtures.mjs", "scripts/verify-phase1.py", "tests/contracts.test.ts",
              "tests/url-policy.test.ts", "tests/structured-data.test.ts", "tests/catalog-pagination.test.ts", "tests/request-origin.test.ts", "tests/fixtures/next-font-mock.cjs",
              "tests/fixtures/block-external-network.cjs",
              "public/images/logo_maderera_san_judas_tadeo.png",
              "public/images/maderera-san-judas-og.png", "src/shared/lib/seo-metadata.ts",
        "src/shared/lib/structured-data.ts", "src/shared/lib/catalog-pagination.ts", "src/catalogo/components/CatalogPagination.tsx"]
    # Incluye fuentes nuevas durante la validación previa al commit.
    files = sorted(set(files + [
        "src/admin/lib/image-input.ts", "src/admin/lib/image-reference.ts", "src/admin/lib/image-processing.ts",
        "src/admin/lib/legacy-text.ts", "src/admin/auth/origin-policy.ts", "src/shared/lib/catalog-filters.ts", "src/shared/lib/url-policy.ts",
        "src/admin/auth/security-events.ts", "src/admin/lib/action-observability.ts",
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
    if os.environ.get("SJT_FOOTER_CAPTURE_DIR"):
        admin_env["SJT_FOOTER_CAPTURE_DIR"] = os.environ["SJT_FOOTER_CAPTURE_DIR"]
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
    root = Path(env["TMPDIR"])
    origin = f"http://localhost:{port}"
    guard = root / "deny-external-fetch.cjs"
    guard_log = root / "external-fetch-attempts.log"
    guard.write_text("""
const fs = require('node:fs');
const original = globalThis.fetch;
globalThis.fetch = function(input, init) {
  const raw = typeof input === 'string' ? input : input && typeof input.url === 'string' ? input.url : null;
  if (raw === null) return original.call(this, input, init);
  let url;
  try { url = new URL(raw); } catch { return original.call(this, input, init); }
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    fs.appendFileSync(process.env.SJT_NETWORK_GUARD_LOG, url.hostname + '\\n', { mode: 0o600 });
    return Promise.reject(new Error('External fetch blocked by synthetic test guard'));
  }
  return original.call(this, input, init);
};
""")
    guard.chmod(0o600)
    server_env = {**env, "NODE_OPTIONS": "--require=" + str(guard), "SJT_NETWORK_GUARD_LOG": str(guard_log)}
    server = PROCESS_SUPERVISOR.spawn(["yarn", "start", "--hostname", "127.0.0.1", "--port", str(port)],
                                     cwd=app, env=server_env)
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

        csp = ("default-src 'self'; img-src 'self' https://images.unsplash.com https://lh3.googleusercontent.com; "
               "script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; "
               "connect-src 'self'; object-src 'none'; base-uri 'self'; frame-src 'none'; "
               "frame-ancestors 'none'; form-action 'self'")
        def assert_security_headers(response, path):
            assert response.headers.get_all("Content-Security-Policy") == [csp], (path, response.headers)
            assert response.getheader("Permissions-Policy") == "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
            assert response.getheader("Strict-Transport-Security") == "max-age=63072000; includeSubDomains; preload"
            assert response.getheader("X-Frame-Options") == "DENY"
            assert response.getheader("X-Content-Type-Options") == "nosniff"
            assert response.getheader("Referrer-Policy") == "strict-origin-when-cross-origin"
            assert response.getheader("X-Powered-By") is None
        routes = [
            ("/", 200, None, "SJT sintético"),
            ("/catalogo", 307, "/catalogo/maderas-en-tablones", None),
            ("/catalogo/maderas-en-tablones", 200, None, "SJT sintético"),
            ("/catalogo/maderas-en-tablones?madera=Pino&madera=Roble", 200, None, "Filtros inválidos"),
            ("/catalogo/maderas-en-tablones?madera=" + "x" * 151, 200, None, "Filtros inválidos"),
            ("/catalogo/maderas-en-tablones?madera=%00", 200, None, "Filtros inválidos"),
            ("/catalogo/maderas-en-tablones?espesorMin=20&espesorMax=10", 200, None, "Filtros inválidos"),
            ("/catalogo/maderas-en-tablones?anchoMin=Infinity", 200, None, "Filtros inválidos"),
            ("/catalogo/maderas-en-tablones?sede=sjt-test&sede=otra", 200, None, "Filtros inválidos"),
            ("/producto/sjt-test", 200, None, "SJT sintético"),
            ("/producto/sjt-test?sede=missing", 200, None, None),
            ("/catalogo/maderas-en-tablones?sede=missing", 200, None, None),
            ("/sedes?sede=missing", 200, None, "Elige una sede"),
            ("/sedes?sede=missing&sede=sjt-test", 200, None, "Elige una sede"),
            ("/sedes", 307, "/sedes/sjt-test", None),
            ("/sedes/sjt-test", 200, None, "Sede sintética"),
            ("/ruta-inexistente-sjt", 404, None, None),
            ("/admin", 307, "/admin/login", None),
            ("/admin/productos", 307, "/admin/login", None),
            ("/admin/login", 200, None, "Panel"),
            ("/robots.txt", 200, None, None),
            ("/api/auth/csrf", 200, None, None),
            ("/uploads/no-existe-sjt.webp", 404, None, None),
            ("/_next/image?" + urlencode({"url": "/images/logo_maderera_san_judas_tadeo.png", "w": "640", "q": "75"}), 200, None, None),
            ("/images/logo_maderera_san_judas_tadeo.png", 200, None, None),
        ]
        enabled = env["QUOTATIONS_ENABLED"] == "true"
        failures = []
        for path, code, target, marker in routes:
            conn = HTTPConnection("127.0.0.1", port, timeout=20)
            try:
                conn.request("GET", path, headers={"Cookie": "sjt-sede-v1=sjt-test"})
                response = conn.getresponse()
                location = urlsplit(response.getheader("Location", ""))
                response_body = response.read()
                is_image = path.startswith("/_next/image?") or path.startswith("/images/")
                if is_image:
                    if not response.getheader("Content-Type", "").startswith("image/") or not response_body:
                        raise RuntimeError("Imagen local inválida en " + path)
                    if response.getheader("X-Powered-By") is not None:
                        raise RuntimeError("X-Powered-By expuesto en " + path)
                    print("HTTP_IMAGE_HEADERS", path, list(response.headers.items()), flush=True)
                    body = ""
                else:
                    body = response_body.decode()
                    assert_security_headers(response, path)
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
                if (code == 200 and response.getheader("Content-Type", "").startswith("text/html")
                        and not path.startswith("/admin")):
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
        invalid_origins = [None, "null", "https://attacker.invalid", origin + "/path",
                           origin + "?query", "https://127.0.0.1:" + str(port)]
        for value in invalid_origins:
            conn = HTTPConnection("127.0.0.1", port, timeout=20)
            try:
                headers = {"Host": "attacker.invalid", "Content-Type": "application/octet-stream", "Content-Length": "4",
                           "X-Forwarded-Host": "attacker.invalid"}
                if value is not None:
                    headers["Origin"] = value
                conn.request("POST", "/api/uploads?target=productos", body=b"body", headers=headers)
                response = conn.getresponse()
                body = response.read()
                if response.status != 403 or response.getheader("Cache-Control") != "no-store" or b"attacker.invalid" in body:
                    raise RuntimeError("Origin inválido no rechazado de forma segura: " + repr(value))
                assert_security_headers(response, "POST /api/uploads origin=" + repr(value))
            finally:
                conn.close()
        conn = HTTPConnection("127.0.0.1", port, timeout=20)
        try:
            conn.putrequest("POST", "/api/uploads?target=productos")
            conn.putheader("Host", "attacker.invalid")
            conn.putheader("Content-Type", "application/octet-stream")
            conn.putheader("Content-Length", "4")
            conn.putheader("Origin", origin)
            conn.putheader("Origin", "https://attacker.invalid")
            conn.endheaders(b"body")
            response = conn.getresponse()
            body = response.read()
            if response.status != 403 or response.getheader("Cache-Control") != "no-store" or b"attacker.invalid" in body:
                raise RuntimeError("Origin HTTP duplicado no se rechazó de forma segura")
            assert_security_headers(response, "POST /api/uploads duplicate Origin")
        finally:
            conn.close()
        conn = HTTPConnection("127.0.0.1", port, timeout=20)
        try:
            conn.request("POST", "/api/uploads?target=productos", body=b"body", headers={
                "Origin": origin, "Host": "attacker.invalid", "X-Forwarded-Host": "attacker.invalid", "Content-Length": "4"})
            response = conn.getresponse()
            response.read()
            if response.status != 401:
                raise RuntimeError("Origin permitido dependió de X-Forwarded-Host")
            assert_security_headers(response, "POST /api/uploads trusted origin")
        finally:
            conn.close()
        # Public paginated SQL: exercise exact boundaries against the built server.
        def catalog_probe(path):
            conn = HTTPConnection("127.0.0.1", port, timeout=30)
            try:
                conn.request("GET", path)
                response = conn.getresponse()
                status = response.status
                body = response.read().decode("utf-8", "replace")
                page = PageText()
                page.feed(body)
                page.close()
                ids = list(dict.fromkeys(urlsplit(href).path.removeprefix("/producto/") for href in page.links
                                           if urlsplit(href).path.startswith("/producto/pag-reg-")))
                return status, body, " ".join(" ".join(page.parts).split()), ids
            finally:
                conn.close()

        db = Path(env["SJT_DATA_ROOT"]) / "prod.db"
        regression_ids = [f"pag-reg-{index:03d}" for index in range(250)]
        with closing(sqlite3.connect(db)) as catalog_db:
            catalog_db.execute("PRAGMA foreign_keys=ON")
            category_id = catalog_db.execute(
                "SELECT id FROM categorias WHERE slug='maderas-en-tablones'").fetchone()[0]
            assert catalog_db.execute("SELECT count(*) FROM productos WHERE id LIKE 'pag-reg-%'").fetchone() == (0,)
            catalog_db.executemany(
                "INSERT INTO productos (id,nombre,slug,descripcion,imagenUrl,tipoProducto,destacado,tipoMadera,categoriaId,createdAt,updatedAt) "
                "VALUES (?,?,?,?,?,'MADERA_TABLON',0,NULL,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",
                [(pid, f"Paginated regression {index:03d}", pid, "Synthetic pagination regression", "", category_id)
                 for index, pid in enumerate(regression_ids)],
            )
            catalog_db.commit()
            try:
                for count in (0, 1, 23, 24, 25, 48, 49, 250):
                    catalog_db.execute("UPDATE productos SET tipoMadera=NULL WHERE id LIKE 'pag-reg-%'")
                    catalog_db.executemany("UPDATE productos SET tipoMadera='Regression' WHERE id=?",
                                           [(pid,) for pid in regression_ids[:count]])
                    catalog_db.commit()
                    expected = regression_ids[:count]
                    pages = (count + 23) // 24
                    collected = []
                    for page_number in range(1, max(1, pages) + 1):
                        path = "/catalogo/maderas-en-tablones?madera=Regression"
                        if page_number > 1:
                            path += "&page=" + str(page_number)
                        status, body, text, ids = catalog_probe(path)
                        expected_page = expected[(page_number - 1) * 24:page_number * 24]
                        card_count = body.count("<article ")
                        assert status == 200 and ids == expected_page and card_count == len(expected_page) and card_count <= 24, (count, page_number, status, ids, card_count)
                        if count:
                            assert f"de {count} productos" in text, (count, text)
                        else:
                            assert "No se encontraron productos" in text and "Paginación del catálogo" not in body
                            assert "1–0" not in text and "Página 1 de 0" not in text
                        collected.extend(ids)
                    assert collected == expected and len(set(collected)) == count, count
                    beyond = "/catalogo/maderas-en-tablones?madera=Regression&page=" + str(max(1, pages) + 1)
                    status, _, _, ids = catalog_probe(beyond)
                    assert status == 404 and not ids, (count, status, ids)
                print("F524_HTTP_CARDINALITIES_OK", flush=True)

                # The definitive smoke exercises the versioned candidate at
                # the approved concurrency ceiling using the same synthetic DB.
                if env["QUOTATIONS_ENABLED"] == "false":
                    concurrency_results = []

                    def concurrent_round(request_id, path, expected_cards):
                        started = time.monotonic()
                        status, response_body, _, ids = catalog_probe(path)
                        duration_ms = (time.monotonic() - started) * 1000
                        card_count = response_body.count("<article ")
                        return {"id": request_id, "status": status, "duration_ms": round(duration_ms, 3),
                                "cards": card_count, "unique_ids": len(set(ids)),
                                "ok": status == 200 and card_count == expected_cards and len(ids) == expected_cards}

                    def exercise_concurrency(label, concurrency, expected_cards):
                        path = "/catalogo/maderas-en-tablones?madera=Regression"
                        with ThreadPoolExecutor(max_workers=concurrency) as pool:
                            for block in range(3):
                                for round_number in range(10):
                                    futures = [pool.submit(concurrent_round,
                                                           f"{label}-c{concurrency}-b{block}-r{round_number}-n{index}",
                                                           path, expected_cards)
                                               for index in range(concurrency)]
                                    concurrency_results.extend(future.result() for future in futures)

                    for concurrency in (1, 3, 5):
                        exercise_concurrency("large", concurrency, 24)
                    catalog_db.execute("UPDATE productos SET tipoMadera=NULL WHERE id LIKE 'pag-reg-%'")
                    catalog_db.executemany("UPDATE productos SET tipoMadera='Regression' WHERE id=?",
                                           [(pid,) for pid in regression_ids[:10]])
                    catalog_db.commit()
                    exercise_concurrency("small", 5, 10)
                    failures = [result for result in concurrency_results if not result["ok"]]
                    print("F524_CONCURRENCY_RESULTS " + __import__("json").dumps(
                        {"count": len(concurrency_results), "passed": len(concurrency_results) - len(failures),
                         "failed": failures, "samples": concurrency_results}, separators=(",", ":")), flush=True)
                    assert len(concurrency_results) == 420 and not failures
                    print("F524_CANDIDATE_CONCURRENCY_420_OK", flush=True)

                # Corrupt BOOLEAN value must fail closed over HTTP; restore immediately.
                catalog_db.execute("UPDATE productos SET destacado=2 WHERE id=?", (regression_ids[0],))
                catalog_db.commit()
                status, body, _, _ = catalog_probe("/catalogo/maderas-en-tablones?madera=Regression")
                assert status == 500 and "Invalid catalog boolean" not in body and "SELECT " not in body.upper()
                catalog_db.execute("UPDATE productos SET destacado=0 WHERE id=?", (regression_ids[0],))
                catalog_db.commit()
                status, _, _, _ = catalog_probe("/catalogo/maderas-en-tablones?madera=Regression")
                assert status == 200
                print("F524_BOOLEAN_RUNTIME_OK", flush=True)
            finally:
                catalog_db.execute("DELETE FROM productos WHERE id LIKE 'pag-reg-%'")
                catalog_db.commit()
        print("HTTP_SECURITY_HEADERS_OK ORIGIN_HTTP_REJECTIONS_OK", flush=True)
        # Empty wood means no filter; a syntactically valid unknown value must
        # stay an exact filter and return zero products, never broaden results.
        for path, should_list_product in [
            ("/catalogo/maderas-en-tablones", True),
            ("/catalogo/maderas-en-tablones?madera=", True),
            ("/catalogo/maderas-en-tablones?madera=NoExiste", False),
        ]:
            conn = HTTPConnection("127.0.0.1", port, timeout=20)
            try:
                conn.request("GET", path, headers={"Cookie": "sjt-sede-v1=sjt-test"})
                response = conn.getresponse()
                body = response.read().decode()
                page = PageText()
                page.feed(body)
                page.close()
                has_product = any(urlsplit(href).path == "/producto/sjt-test" for href in page.links)
                if response.status != 200 or "Filtros inválidos" in body or has_product != should_list_product:
                    raise RuntimeError("Semántica del filtro de madera incorrecta en " + path)
            finally:
                conn.close()
        for path in [
            "/producto/sjt-test?sede=missing",
            "/catalogo/maderas-en-tablones?sede=missing",
        ]:
            conn = HTTPConnection("127.0.0.1", port, timeout=20)
            try:
                conn.request("GET", path, headers={"Cookie": "sjt-sede-v1=sjt-test"})
                response = conn.getresponse()
                body = response.read().decode()
                if response.status != 200 or "Sede no válida." not in body or "https://wa.me/51900000001?" in body:
                    raise RuntimeError("La sede explícita inválida recurrió a una cookie en " + path)
            finally:
                conn.close()
        conn = HTTPConnection("127.0.0.1", port, timeout=20)
        try:
            conn.request("GET", "/catalogo/maderas-en-tablones?madera=NoExiste",
                         headers={"Cookie": "sjt-sede-v1=sjt-test"})
            response = conn.getresponse()
            body = response.read().decode()
            page = PageText()
            page.feed(body)
            page.close()
            if response.status != 200 or "Filtros inválidos" in body or any(
                    urlsplit(href).path == "/producto/sjt-test" for href in page.links):
                raise RuntimeError("La madera válida inexistente no produjo cero coincidencias")
            print("FILTER_UNKNOWN_WOOD_EMPTY_OK", flush=True)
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
        # The configured local optimizer still serves local assets. A remote
        # URL is rejected before any request reaches a controlled local target.
        class CountRequests(BaseHTTPRequestHandler):
            hits = 0
            def do_GET(self):
                type(self).hits += 1
                self.send_response(200)
                self.send_header("Content-Type", "image/png")
                self.end_headers()
                self.wfile.write(b"not-an-image")
            def log_message(self, *_args):
                pass

        remote = ThreadingHTTPServer(("127.0.0.1", 0), CountRequests)
        remote_thread = threading.Thread(target=remote.serve_forever, daemon=True)
        remote_thread.start()
        try:
            remote_url = f"http://127.0.0.1:{remote.server_port}/synthetic.png"
            path = "/_next/image?" + urlencode({"url": remote_url, "w": "640", "q": "75"})
            conn = HTTPConnection("127.0.0.1", port, timeout=20)
            try:
                conn.request("GET", path)
                response = conn.getresponse()
                response.read()
                if response.status != 400 or CountRequests.hits != 0:
                    raise RuntimeError("El optimizador contactó una imagen remota no autorizada")
            finally:
                conn.close()
            if guard_log.exists() and guard_log.read_text():
                raise RuntimeError("El servidor intentó fetch externo para un host no configurado")
            old_host = "/_next/image?" + urlencode({
                "url": "https://images.unsplash.com/photo-synthetic?w=320", "w": "640", "q": "75"})
            conn = HTTPConnection("127.0.0.1", port, timeout=20)
            try:
                conn.request("GET", old_host)
                response = conn.getresponse()
                response.read()
                if response.status != 400:
                    raise RuntimeError("El optimizador no rechazó un origen remoto histórico")
            finally:
                conn.close()
            if guard_log.exists() and guard_log.read_text():
                raise RuntimeError("El servidor intentó contactar el origen histórico Unsplash")
        finally:
            remote.shutdown()
            remote.server_close()
            remote_thread.join(timeout=5)
            if remote_thread.is_alive():
                raise RuntimeError("Servidor remoto sintético no terminó")

        conn = HTTPConnection("127.0.0.1", port, timeout=20)
        try:
            conn.request("GET", "/_next/image?" + urlencode({
                "url": "/images/logo_maderera_san_judas_tadeo.png", "w": "640", "q": "75"}))
            response = conn.getresponse()
            image_body = response.read()
            if response.status != 200 or not response.getheader("Content-Type", "").startswith("image/") or not image_body:
                raise RuntimeError("La optimización local de imágenes dejó de funcionar")
            print("IMAGE_LOCAL_OPTIMIZER_OK", flush=True)
            print("IMAGE_REMOTE_REJECTED_BEFORE_FETCH_OK", flush=True)
        finally:
            conn.close()
        observe_changes(port, env)
        if os.environ.get("SJT_CHROMIUM"):
            run(["node", "tests/cart-browser.mjs", os.environ["SJT_CHROMIUM"]], app, env)
            return run_admin_e2e(app, port, env)
        else:
            print("Chromium OMITIDO (SJT_CHROMIUM ausente)")
    finally:
        PROCESS_SUPERVISOR.stop(server, grace=10.0)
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
    (app / "public/images").mkdir(parents=True, exist_ok=True)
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
    origin = f"http://localhost:{port}"
    env.update(SJT_ENV="production", NODE_ENV="production", SJT_DATA_ROOT=str(data),
               DATABASE_URL="file:" + str(data / "prod.db"), IMAGES_ROOT=str(data / "images"),
               BACKUP_DIR=str(data / "backups"), AUTH_SECRET=secrets.token_hex(32),
               AUTH_URL=origin, NEXT_PUBLIC_SITE_URL=origin, AUTH_TRUST_HOST="true",
               ADMIN_HOST="admin.example.invalid")
    build_env = dict(env)
    build_env.update(
        NEXT_FONT_GOOGLE_MOCKED_RESPONSES=str(app / "tests/fixtures/next-font-mock.cjs"),
        SJT_FONT_MOCK_REQUEST_LOG=str(root / "font-mock-requests.log"),
        SJT_BUILD_NETWORK_ATTEMPT_LOG=str(root / "build-network-attempts.log"),
        NODE_OPTIONS=f"--require {app / 'tests/fixtures/block-external-network.cjs'}",
    )
    run(["yarn", "build"], app, build_env)
    network_attempts = root / "build-network-attempts.log"
    if network_attempts.exists():
        raise RuntimeError("Build intentó una conexión de red externa:\n" + network_attempts.read_text())
    font_log = root / "font-mock-requests.log"
    families = set(font_log.read_text().splitlines()) if font_log.exists() else set()
    expected_families = {"Big Shoulders", "Big Shoulders Stencil", "Archivo", "JetBrains Mono"}
    if families != expected_families:
        raise RuntimeError(f"Mock de fuentes incompleto: {sorted(families)}")
    print("NEXT_FONT_SYNTHETIC_MOCK_OK", flush=True)
    print("BUILD_NODE_NETWORK_GUARD_OK", flush=True)
    admin_env = http_tests(app, port, env)
    if admin_env and flag == "true":
        run(["node", "tests/proxy-http.mjs"], app,
            {**admin_env, "SJT_CLIENT_IP_MODE": "single-proxy"}, timeout=90)


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Se requieren aserciones de Python")
    if os.environ.get("SJT_CHROMIUM"):
        os.environ["SJT_CHROMIUM"] = str(Path(os.environ["SJT_CHROMIUM"]).resolve(strict=True))
    parser = argparse.ArgumentParser()
    parser.add_argument("--smoke", action="store_true")
    parser.add_argument("--quotations", choices=["true", "false"], default="false")
    args = parser.parse_args()
    PROCESS_SUPERVISOR.install_signal_handlers()
    os.umask(0o077)
    with tempfile.TemporaryDirectory(dir="/tmp", prefix="sjt-test-") as work:
        root = Path(work)
        env = isolated(root)
        if args.smoke:
            smoke(root, env, args.quotations)
        else:
            users(PROJECT, root, env)

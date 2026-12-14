"""Exercise the checked-in migrations on disposable synthetic files."""
import os
import sqlite3
import subprocess
import tempfile
from contextlib import closing
from pathlib import Path

project = Path(__file__).resolve().parents[1]
prisma = project / "prisma"
cli = ["node", str(project / "node_modules/prisma/build/index.js")]
base = "0001_phase2/migration.sql"
delta = "0002_branch/migration.sql"


def check(condition):
    if not condition:
        raise RuntimeError("Migration invariant failed")


def exercise(root, previous):
    db = root / "test.db"
    env = dict(PATH=os.environ["PATH"], HOME=str(root), DATABASE_URL="file:" + str(db),
               CHECKPOINT_DISABLE="1", PRISMA_GENERATE_SKIP_AUTOINSTALL="true")
    for binary, key in [("schema-engine-*", "PRISMA_SCHEMA_ENGINE_BINARY"),
                        ("libquery_engine-*.so.node", "PRISMA_QUERY_ENGINE_LIBRARY")]:
        matches = list((project / "node_modules/@prisma/engines").glob(binary))
        if len(matches) == 1:
            env[key] = str(matches[0])

    def copy(name):
        src = prisma / name
        check(src.resolve() == src and src.is_file() and src.stat().st_nlink == 1)
        dest = root / name
        dest.parent.mkdir(exist_ok=True, parents=True)
        dest.write_bytes(src.read_bytes())

    def run(*args):
        subprocess.run([*cli, "migrate", *args], cwd=root, env=env, check=True)

    check(not db.exists() and root.resolve() == root)
    copy("schema.prisma")
    copy("migrations/migration_lock.toml")
    copy("migrations/" + base)
    if previous:
        run("deploy")
        with closing(sqlite3.connect(db)) as conn:
            conn.executescript("""
            PRAGMA foreign_keys=ON;
            INSERT INTO sedes(id,nombre,slug,direccion,telefono,updatedAt) VALUES ('s','Test','test','Demo','original',1);
            INSERT INTO contactos(id,nombre,whatsapp,updatedAt) VALUES ('c','Test','900 000 001',1);
            INSERT INTO categorias(id,nombre,slug,updatedAt) VALUES ('k','Test','test',1);
            INSERT INTO productos(id,nombre,slug,descripcion,imagenUrl,categoriaId,updatedAt)
            VALUES ('p','Test','test','Demo','','k',1);
            INSERT INTO producto_sedes VALUES ('ps','p','s','A_PEDIDO');
            INSERT INTO producto_imagenes VALUES ('pi','p','/demo.png',0);
            INSERT INTO sede_imagenes VALUES ('si','s','/demo.png',0);
            INSERT INTO usuarios(id,nombre,email,passwordHash,updatedAt) VALUES ('u','Test','test@example.invalid','synthetic',1);
            INSERT INTO site_content(key,value,updatedAt) VALUES ('test','Demo',1);
            INSERT INTO redes_sociales(id,nombre,url,icono,updatedAt) VALUES ('r','Test','https://example.invalid','demo',1);
            """)
            before = {name: conn.execute(f'SELECT * FROM "{name}"').fetchall()
                      for name, in conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND substr(name,1,1) <> '_'")}
            check(len(before) == 10)
            with closing(sqlite3.connect(root / "recovery.db")) as backup:
                conn.backup(backup)
            sql = (prisma / "migrations" / delta).read_text()
            try:
                conn.executescript(sql.replace('COMMIT;', 'SELECT * FROM missing_test_table; COMMIT;'))
                raise AssertionError()
            except sqlite3.OperationalError as error:
                check("missing_test_table" in str(error))
                conn.rollback()
            check(conn.execute("SELECT * FROM sedes").fetchall() == before["sedes"])
            with closing(sqlite3.connect(root / "recovery.db")) as backup:
                check(backup.execute("PRAGMA integrity_check").fetchone() == ("ok",))
                for name, rows in before.items():
                    check(backup.execute(f'SELECT * FROM "{name}"').fetchall() == rows)
    copy("migrations/" + delta)
    version = "0003_session_version/migration.sql"
    if previous:
        run("deploy")
        with closing(sqlite3.connect(db)) as conn:
            baseline = {name: conn.execute(f'SELECT * FROM "{name}"').fetchall() for name in before}
            with closing(sqlite3.connect(root / "phase42.db")) as backup:
                conn.backup(backup)
        # Fallo real de deploy en una copia desechable. Restaurar también el historial.
        copy("migrations/" + version)
        script = root / "migrations" / version
        script.write_text(script.read_text() + "SELECT * FROM missing_test_table;")
        try:
            run("deploy")
            raise AssertionError("Expected migration failure")
        except subprocess.CalledProcessError:
            pass
        with closing(sqlite3.connect(root / "phase42.db")) as backup, closing(sqlite3.connect(db)) as conn:
            backup.backup(conn)
            check(conn.execute("PRAGMA integrity_check").fetchone() == ("ok",))
            for name, rows in baseline.items():
                check(conn.execute(f'SELECT * FROM "{name}"').fetchall() == rows)
    copy("migrations/" + version)
    run("deploy")
    run("deploy")
    run("diff", "--from-schema-datasource", "schema.prisma", "--to-schema-datamodel", "schema.prisma", "--exit-code")
    with closing(sqlite3.connect(db)) as conn:
        conn.execute("PRAGMA foreign_keys=ON")
        if previous:
            for name, rows in before.items():
                expected = [rows[0] + (None, None)] if name == "sedes" else rows
                if name == "usuarios":
                    expected = [rows[0] + (1,)]
                check(conn.execute(f'SELECT * FROM "{name}"').fetchall() == expected)
            conn.execute("UPDATE sedes SET contactoId='c'")
            try:
                conn.execute("DELETE FROM contactos WHERE id='c'")
                raise AssertionError()
            except sqlite3.IntegrityError:
                pass
            conn.execute("UPDATE contactos SET id='changed'")
            check(conn.execute("SELECT contactoId FROM sedes").fetchone() == ("changed",))
        check("sedes_contactoId_idx" in {r[1] for r in conn.execute("PRAGMA index_list(sedes)")})
        check(not conn.execute("PRAGMA foreign_key_check").fetchall())
        check(conn.execute("PRAGMA integrity_check").fetchone() == ("ok",))


if __name__ == "__main__":
    os.umask(0o077)
    for populated in (False, True):
        with tempfile.TemporaryDirectory(prefix="sjt-test-", dir="/tmp") as temp:
            exercise(Path(temp), populated)
            print("OK", "upgrade + recovery" if populated else "fresh")

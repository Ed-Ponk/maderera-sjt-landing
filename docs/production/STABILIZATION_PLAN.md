# Plan de estabilización SJT v1.0

[Alcance obligatorio](SCOPE_V1.md) · [ADR aprobados](DECISIONS.md)

Secuencia 0 → 7. Cada fase requiere autorización propia. Al cierre, registrar revisión, pruebas con comandos y resultado, evidencia, límites, riesgos pendientes y veredicto independiente. La tabla define pruebas futuras, no resultados. Los identificadores de hallazgo corresponden a la auditoría de `c1efa5a`.

| Fase y objetivo | ADR y hallazgos | Superficie y riesgo | Pruebas y criterio de salida |
|---|---|---|---|
| 0. Protección y preparación | 005, DEP-001 a 003, QA-004 | Git, entorno, Prisma, backups. Riesgo de tocar datos reales | T0. Identificar rutas y exclusiones sin abrir datos. Acreditar aislamiento y protección antes de pruebas con escritura. Ver registro inferior |
| 1. Integridad técnica | 004, QA-001 a 004, DEP-007 | Usuarios, tipos, lint y build. Riesgo de perder el rol | T1. Ambos roles se conservan al crear y editar. Tipos, lint y build limpio pasan en entorno aislado |
| 2. Delimitación comercial | 001, 002, COT-001 a 011, UX-001 a 003 | Header, tarjetas, ficha, textos y carrito. Riesgo de iniciar un flujo suspendido | T2. Probar configuración ausente, apagada y encendida en aislamiento. Sin acceso al carrito apagado, sin perder datos. Consulta independiente sin cambiar de sede. Suspensión no equivale a corregir defectos |
| 3. Catálogo, sedes e información | 002, 003, FUNC-001 a 013, COT-005 y 006 | Sedes, contactos, filtros, inventario, datos iniciales. Riesgo de destino erróneo | T3. Confirmar modelo antes de cambiar Prisma. Verificar tres sedes abiertas y una futura sintética, navegación, filtros, mensaje, normalización y ausencia de contacto. Sin sustitución silenciosa ni datos ficticios publicados |
| 4. Seguridad y administración | 004, 006, SEC-001 a 016, DEP-006 | Auth.js, middleware, acciones, rutas y modales. Riesgo de autorización desigual | T4. Probar ADMIN, VENDEDOR, sesión ausente e inactiva. Ambos roles crean y editan productos, solo ADMIN elimina. Mismas garantías por interfaz, ruta interceptada y operación de servidor. Login y logout en /admin sin subdominio |
| 5. UX/UI, contenido y SEO | 001 a 003, 006, 007, UX-001 a 012, SEO-001 a 013, PERF-001 a 010 | Páginas, imágenes y metadata. Riesgo de publicar información inexacta | T5. Revisar móvil, escritorio, teclado, estados vacíos y errores. Validar contenido, enlaces, tres sedes, canonical, OG, JSON-LD, sitemap, robots y noindex administrativo. Medir rendimiento |
| 6. Infraestructura y recuperación | 005 a 007, DEP-001 a 014 | Prisma, scripts, imágenes, proxy y plantillas. Riesgo de pérdida de datos o impacto al correo | T6. Una instancia, rutas separadas, DATABASE_URL efectiva, cambios de esquema controlados, semilla excluida. Ensayar backup y restauración de BD e imágenes aisladas, reinicio y reversión. Acreditar hosting, TLS y dominio sin tocar DNS |
| 7. Validación final y lanzamiento | 001 a 007, P0 y P1 aplicables | Regresión y checklist. Riesgo de lanzamiento prematuro | T7. Consolidar evidencia T0–T6, validar recorridos comerciales, permisos, exclusiones y recuperación. Decisión GO/NO-GO. Lanzamiento solo con autorización expresa |

## Ajustes al plan original

- Fases 2 y 3 sustituyen el contacto general por contacto de sede. La apertura de Chiclayo queda decidida. La verificación de sus datos sigue pendiente.
- Fases 1 y 4 distinguen integridad del rol y autorización efectiva de eliminación. El permiso de vendedor ya está definido.
- Fases 4 a 6 eliminan del objetivo el segundo host administrativo. El dominio único rige autenticación, SEO y despliegue.
- Fases 0 y 6 mantienen SQLite. Docker con PostgreSQL no es una vía de lanzamiento v1. La recuperación debe incluir las imágenes.
- Fase 7 no incluye reactivación productiva del cotizador.

## Registro T0 — 2026-12-11, base c1efa5a

**Registro inicial anterior al cierre.** La revisión posterior bloqueó el cierre por retención insegura. Ver corrección 0.1 al final. Producción NO-GO. Rama estabilizacion/fase-0-entorno. La base de master sigue en c1efa5a. Antes de crear la rama solo figuraban las ediciones de alcance en DESIGN.md, PRODUCT.md y tres documentos de producción. No se modificaron datos existentes, dependencias ni el build local.

| Control | Evidencia de ejecución | Resultado y límite |
|---|---|---|
| Aislamiento | git status, git rev-parse, stat y git check-ignore | Sin cambios ajenos. Igual inodo, tamaño de 126976 bytes, mtime y ctime de prisma/dev.db antes y después. No se consultaron registros. Se ampliaron exclusiones de entornos y auxiliares SQLite |
| DEP-001 | python3 scripts/test-environment.py | MITIGADO. Prisma validate, generate y db push sobre archivo nuevo en /tmp. El cliente escribió un registro sintético. Solo se validaron las configuraciones de desarrollo y producción, sin conectarse |
| DEP-002 | Mismo ensayo, bash -n scripts/backup-db.sh | MITIGADO. Ausencia de origen, destinos incorrectos y DB_PATH rechazados. Copia privada, restauración separada, integrity_check, contenido, PNG, retención y limpieza verificados. Cron y servicios reales pendientes de Fase 6 |
| DEP-003 | Rechazo del punto de entrada y validaciones de confirmación y ruta | MITIGADO. La semilla no llegó a borrar ni insertar datos. No se ensayó la carga destructiva autorizada |
| QA-004 | Comparación de fechas de .next/BUILD_ID y usuarios/schema.ts | PENDIENTE. Artefacto anterior a cambios de fuente, excluido del ensayo. El build limpio corresponde a Fase 1 |
| Regresión de tipos | node_modules/.bin/tsc --noEmit --incremental false --pretty false | Salida 2. Solo los cuatro diagnósticos de QA-001 en UserForm.tsx (83, 90, 139) y usuarios/actions.ts (82) |

El primer intento del ensayo falló con EPERM por el canal IPC de la CLI tsx. Se pasó a node --import tsx. Los dos ensayos completos siguientes terminaron con código 0, incluido el último con comprobaciones adicionales. No se ejecutaron lint, build ni pruebas de navegador. El modo local observado de .env y prisma/dev.db era 0644 y no se alteró. Revisar acceso efectivo antes de cualquier uso compartido.

[Procedimiento reproducible](ENVIRONMENT.md) · [Matriz de hosting sin confirmar](../../deploy/CHECKLIST.md). La Fase 1 requiere autorización independiente.

## Extensión correctiva 0.1

El primer ensayo solo protegía un directorio ajeno junto a la copia. La revisión interceptó una solicitud de eliminación recursiva sobre una copia que contenía un archivo añadido. Este caso motivó la suspensión del cierre original. El procedimiento corregido sustituye completamente la retención anterior.

| ID | Resultado local | Evidencia y pendiente |
|---|---|---|
| F0-SEC-001 | RESUELTO en el alcance local | Manifiesto autenticado v2, reconstrucción exacta, exclusión mutua, cuarentena, borrado individual y directorios vacíos. Retención desactivada por defecto. La habilitación productiva requiere comprobar aislamiento y plataforma en Fase 6 |
| F0-SEC-002 | RESUELTO en el alcance local | storagePaths compartido. Pruebas de equivalencia relativa y absoluta, recursos pendientes, symlinks, destinos ajenos y solapamientos. Raíz de producción verificada solo en simulación |
| F0-ENV-004 | RESUELTO en el alcance local | Lista de fuentes y dependencias de ejecución, validación previa y prueba de exclusión de archivos sensibles y enlace externo sintéticos |
| F0-ENV-003 | PENDIENTE de Fase 6 | tsx sigue siendo devDependency. Evaluar entorno de respaldo separado, compilación previa o dependencia productiva explícita |

**Evidencia de la revisión correctiva.** El ensayo integral con Python terminó en 0. Incluye validate y generate en aislamiento, inserción sintética, comprobación independiente de HMAC y hashes, restauración de SQLite e imagen, conservación del origen y limpieza de recursos propios. Se probó la retención habilitada y deshabilitada, vencimiento, fallos previos a publicación, cambios entre comprobaciones, dos procesos reales y fallo de eliminación parcial. Se contrastó el estado efectivo de 20 conjuntos que debían preservarse, incluidos archivos y directorios extra, controles antiguos o dañados, rutas inválidas, permisos, enlaces y archivos especiales. El reloj y los fallos se simulan exclusivamente dentro del ensayo. No hay interruptores de prueba en el procedimiento operativo.

Los primeros ajustes al filtro de dependencias excluyeron módulos necesarios de effect y Prisma. Se corrigió la lista y se regeneró el cliente. El primer intento de lanzar el competidor desde Node falló con EPERM. El ensayo coordina ambos procesos desde Python y comprueba la causa del rechazo. Se mantuvieron los cuatro errores de tipos conocidos de QA-001. Los límites y el procedimiento de recuperación se describen en [ENVIRONMENT.md](ENVIRONMENT.md). El cierre local no autoriza iniciar otra fase ni desplegar.

## Fase 1 · Integridad técnica

Base f9e4a76956d74c8ca083b3e3b36f0b555993d0d2, rama estabilizacion/fase-1-integridad en worktree independiente. Sin cambios de alcance comercial. [Reproducción](ENVIRONMENT.md).

| Hallazgo | Evidencia local |
|---|---|
| QA-001 | El esquema de alta omitía rol y Zod lo descartaba. Los contratos exigen ADMIN o VENDEDOR en creación y omiten modificaciones implícitas de rol y activo al editar. Se reprodujeron los cuatro errores y tsc --noEmit --incremental false pasó de 2 a 0 |
| QA-002 | La configuración plana reemplaza el script interactivo. Tras corregir la advertencia del archivo de configuración y la variable innecesaria del alta, quedan 9 advertencias previas y 2 errores de react/no-unescaped-entities en QuotationCart.tsx:99. Pendiente de autorización para escapar las dos comillas sin alterar la interfaz. yarn lint devuelve 1 |
| QA-003 | yarn test terminó en 0 con 5 pruebas de contratos y 5 de integración. Incluye persistencia de ambos roles, edición, contraseña, controles del último administrador y rechazo a sesiones anónimas, inactivas y de vendedor. No equivale a validar todo el panel |
| Regresión T0 | python3 scripts/test-environment.py terminó en 0 tras habilitar la verificación de motores de Prisma. Sin cambios en el ensayo de Fase 0 ni las políticas de almacenamiento, retención y recuperación |
| DEP-007 | Instalación nueva desde caché con yarn install --offline --frozen-lockfile --non-interactive en Linux x64. Sin cambios de versiones o lockfile. La descarga inicial de todas las dependencias desde un entorno sin caché y el hosting no se verificaron |
| QA-004 | El ensayo aislado llegó a compilar los módulos y falló al validar las dos comillas JSX. yarn build devolvió 1. No se ejecutaron yarn start ni los smoke tests HTTP |

El sandbox bloqueó inicialmente la comprobación de esbuild con EPERM y Prisma falló por DNS al verificar un motor. Se repitieron con autorización. La primera estrategia de sustitución de módulos de Node interfería con el alias @/ en tsx. Se reemplazó por sustituciones limitadas al proceso de prueba. Durante el build se observaron advertencias de jose sobre CompressionStream y DecompressionStream en Edge, de Prisma sobre package.json#prisma y de Yarn sobre la resolución de Sharp. Revisar compatibilidad antes del lanzamiento.

### Continuación autorizada · 12 de diciembre de 2026

El registro anterior corresponde al primer intento. PASS técnico local sobre f9e4a76 con los cambios de Fase 1 pendientes de commit. Cierre definitivo y Fase 2 pendientes de autorización.

- QA-002. Único cambio en QuotationCart.tsx, línea 99, dos comillas escapadas como entidades HTML. Comparación byte a byte contra la sustitución prevista sobre HEAD satisfactoria. TypeScript y ESLint salieron con 0, quedan nueve advertencias sin errores.
- QA-001 y QA-003. yarn test devolvió 0 con 10/10. El ensayo de Fase 0 devolvió 0, incluida recuperación sintética.
- QA-004. Dos builds aislados completados, 14/14 páginas estáticas en el último. El primer ensayo HTTP salió con 1 al interpretar la envoltura interna de redirect() como error en /catalogo y /sedes. Se corrigió la aserción del ensayo. La repetición completa de verify-phase1.py --smoke salió con 0. Servidor local iniciado y detenido.
- DEP-007. Reproducción local con caché y lockfile congelado verificada. Pendientes instalación desde caché vacía y compatibilidad productiva. Persisten las advertencias de plataforma anteriores.

| Ruta | HTTP esperado y obtenido | Comprobación |
|---|---|---|
| / | 200 | SJT sintético |
| /catalogo | 307 | /catalogo/maderas-en-tablones |
| /catalogo/maderas-en-tablones | 200 | SJT sintético |
| /producto/sjt-test | 200 | SJT sintético |
| /sedes | 307 | /sedes/sjt-test |
| /sedes/sjt-test | 200 | Sede sintética |
| /ruta-inexistente-sjt | 404 | Ruta ausente |
| /admin | 307 | /admin/login con callbackUrl=/admin |
| /admin/productos | 307 | /admin/login con callbackUrl=/admin/productos |
| /admin/login | 200 | Panel |

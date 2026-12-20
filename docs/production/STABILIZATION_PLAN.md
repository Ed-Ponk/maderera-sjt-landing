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

## Fase 2 · Delimitación comercial

Base 9082edd, rama estabilizacion/fase-2-comercial. ADR-001 y ADR-002. Ver [configuración y ensayos](ENVIRONMENT.md) y [directorio comercial pendiente de validación](COMMERCIAL_DATA.md).

| Entrada o dependencia | Desactivado por defecto | Reactivación técnica |
|---|---|---|
| Layout público y Header, también móvil | El servidor entrega un booleano. Sin disparador, contador, panel ni Ticket de Corte | Carga diferida de QuotationCart |
| ProductCard de inicio, grilla y relacionados, ProductDetailCTA de ficha | Consulta independiente por sede, sin addItem | CartAction carga el store y conserva CTAButton para estados disponibles, a pedido, sin disponibilidad o próxima apertura |
| useCartStore y generador histórico de WhatsApp | Los componentes que importan el store quedan fuera del árbol. No se borra ni migra maderera-sjt-cart | Zustand vuelve a hidratar el formato anterior si el navegador lo conserva |
| Nosotros, Footer, Sedes | Contacto directo sin teléfono implícito ni destinatario general | Conservan el mismo canal directo |
| Hero, metadatos de producto y textos de sede | Texto neutral | Se conserva el texto neutral |

Sin página, endpoint ni Server Action de cotización identificados. El Ticket de Corte forma parte del panel del carrito. Ocultar exclusivamente Header dejaría operativos los botones de las tarjetas y fichas, incluida la consulta a pedido, y la hidratación por importación del store. La cinta gráfica de medidas no inicia el carrito.

La URL de una sede o el parámetro explícito sede determinan la consulta. Una sede predeterminada de inventario no expresa una elección. Sin selección, abrir el selector del CTA. Los enlaces de tarjeta conservan la selección explícita y se omite el sello de stock sin relación de inventario. Sigue pendiente armonizar filtros, selector persistido, navegación y disponibilidad en Fase 3. No se comprobaron destinos empresariales.

COT-001, COT-002, COT-003, COT-004, COT-005, COT-006, COT-007, COT-008, COT-009, COT-010 y COT-011 permanecen abiertos. La suspensión limita su exposición. El flujo histórico activado todavía admite destinatarios generales y datos predeterminados. No autorizarlo para producción. DEP-007 sigue mitigado. Producción NO-GO.

### Evidencia local de Fase 2 · 12 de diciembre de 2026

TypeScript 0, ESLint 0 con nueve advertencias anteriores, yarn test 21/21 (10 previas y 11 de política y contacto), regresión de Fase 0 con salida 0. Cada estado tuvo instalación congelada desde caché, Prisma validate y generate, build con 15/15 páginas, inicio local y 10/10 escenarios HTTP de Fase 1. Con false también se verificó la URL de producto para una sede con asociación y otra con teléfono sin asociación.

El primer ensayo Chromium detectó un error React 306 al exponer directamente el proveedor de contexto al layout. Se encapsuló en un componente cliente. Al reactivar con datos persistidos se detectó React 418 porque el contador leía el store en vivo durante la hidratación. Ahora suma la misma instantánea de items que usa la lista. La verificación final rechaza excepciones del navegador.

Con Chromium local, perfil privado y ventana móvil, inicio, categoría y ficha pasaron en ambas compilaciones (salidas 0 y 0). Se abrió el menú móvil. Con false hubo enlace de consulta visible y ninguna operación observada de getItem, setItem, removeItem o clear sobre el carrito precargado, que permaneció idéntico. Con true se recuperaron dos unidades, se agregó una y se abrió el Ticket de Corte. Perfiles independientes, sin envío de mensajes, sin ensayo de destinatarios reales ni certificación de todos los navegadores. Servidores detenidos. Resultado condicionado a validación comercial en Fase 3. Sin autorización de commits.

### Cierre técnico condicionado · Fase 2

Criterio 11 — Asociación del contacto comercial con la sede correcta — **PARCIAL**. Las pruebas cubren asociaciones sintéticas. La decisión arquitectónica, los vínculos empresariales y la validación de los destinatarios corresponden a Fase 3. La configuración provisional de esa fase se retiró en Fase 3. Los otros 24 criterios se evalúan dentro del alcance técnico local. El cierre no habilita producción ni inicia Fase 3.

| Dependencia abierta | Estado |
|---|---|
| F2-DATA-001 · Relación definitiva Sede–Contacto | Pendiente de decisión |
| F2-DATA-002 · Número compartido de Talara y Chiclayo | Pendiente de confirmación |
| F2-DATA-003 · Chiclayo operativa en datos y páginas | Pendiente de consolidación |
| F2-DATA-004 · Gestión de vínculos en el panel | Pendiente |
| F2-DATA-005 · Coherencia de URL, selector y sede persistida | Pendiente |
| F2-DATA-006 · Inventario ausente y estados predeterminados | Mitigado parcialmente al omitir el sello sin registro |
| F2-DATA-007 · Direcciones y horarios | Pendiente de confirmación |

**Propuesta de Fase 3 pendiente de aprobación.** Evaluar una relación opcional muchos a uno de Sede a Contacto mediante clave foránea. Cada sede tendría como máximo un contacto comercial principal, y varias sedes podrían compartirlo. Conservar Sede.telefono separado de WhatsApp y evaluar mantener la unicidad de Contacto.whatsapp tras normalizar. Administrar los vínculos desde el panel con validación en servidor e integridad referencial. Si un contacto queda inactivo, suspender el enlace. Evaluar restringir la eliminación hasta desvincularlo o dejar el vínculo nulo de forma explícita. Nunca elegir otro destinatario automáticamente. Sin cambios de esquema ni migraciones en Fase 2.

## Fase 3 · estado posterior a la evaluación de Fase 2

La tabla histórica anterior conserva el diagnóstico de partida. ADR-008 a ADR-012 sustituyen la propuesta. La validación se limita a entornos sintéticos. No se cargaron datos empresariales ni se validó infraestructura productiva.

| Hallazgo | Decisión y evidencia técnica | Pendiente |
|---|---|---|
| F2-DATA-001 | Relación opcional muchos a uno aprobada, migrada y verificada en SQLite sintética | Validar historial efectivo y asociar registros autorizados |
| F2-DATA-002 | Canal compartido confirmado. Dos sedes sintéticas usan un contacto y mensajes distintos | Verificar el canal real tras la carga |
| F2-DATA-003 | Chiclayo operativa por decisión empresarial. Tres sedes de prueba operativas y una futura diferenciada | Comprobar y corregir el registro real con autorización |
| F2-DATA-004 | Formularios y Server Actions con ADMIN. Alta, reasignación y protección de borrado ensayadas | Carga empresarial autorizada |
| F2-DATA-005 | URL, selector y cookie verificados en Chromium con historial y recarga | Evaluar otros navegadores |
| F2-DATA-006 | Estados y ausencia diferenciados. Transacción de producto probada con error intermedio y reversión | Validar relaciones comerciales reales |
| F2-DATA-007 | Direcciones aportadas, texto horario editable y lectura pública verificada | Aprobar normalización y concretar horarios especiales |

El catálogo obtiene las categorías desde SQLite. Los límites de dimensiones en milímetros son positivos y de hasta un millón. Se rechazan intervalos invertidos. No se asume disponibilidad por ausencia de relación. Disponible permite preguntar precio y disponibilidad, bajo pedido permite consultar condiciones y no disponible permite preguntar alternativas. La ausencia de registro permite consultar disponibilidad. No se ofrecen cantidades ni sincronización física.

Las actualizaciones de producto e imágenes relacionadas operan junto a la disponibilidad en una transacción SQLite. Las cargas de archivos son independientes y pueden dejar archivos huérfanos. No borrar archivos previos durante la operación. Las acciones administrativas comprueban rol y usuario activo. El ensayo de integración sustituye sesión y revalidación de Next. La comprobación HTTP adicional modifica la base sintética con el servidor en marcha y repite las mismas rutas, sin simular un envío autenticado del formulario.

Ver [migraciones y recuperación](MIGRATIONS.md), [incorporación por panel](COMMERCIAL_DATA.md) y [entorno de pruebas](ENVIRONMENT.md). El ensayo local obtuvo 27 de 27 pruebas, TypeScript sin errores, ESLint sin errores con siete advertencias y regresión de Fase 0 satisfactoria. Dos builds independientes, diez comprobaciones HTTP por estado y Chromium local con menú móvil, carrito, preferencias, historial, tres sedes operativas, destinatario compartido, casos sin canal y producto relacionado sin imagen. Los ensayos no abren WhatsApp.

FUNC-001 a FUNC-013 aparecen agrupados en la documentación disponible. Se revisaron categorías, filtros, slugs, imágenes, navegación, contactos, estados y persistencia. Sin la correspondencia individual del informe original no se atribuyen cierres por número. COT-001 a COT-011 siguen abiertos incluso tras retirar los destinatarios generales. DEP-007 sigue mitigado. Caché vacía, compilación desconectada, distribución de tsx, hosting y recuperación productiva quedan para Fase 6. Producción NO-GO.

### Cierre técnico de Fase 3

36 PASS en el alcance local. Producción NO-GO. No se inicia Fase 4.

**Procedencia.** Codex informó inicialmente 35 PASS y un parcial por el recorrido autenticado. El parte de cierre recoge resultados administrativos y de Chromium atribuidos a la verificación independiente de OpenCode. Se conserva como evidencia comunicada, sin atribuirle una ejecución nueva ni un registro bruto versionado. Codex repitió con el runner final las pruebas automatizadas, migraciones, lint y los dos smoke con Chromium 159.0.8154.6. Se conserva la regresión previa de Fase 0.

**Criterio 21.** CredentialsSignin se originó al rellenar inputs controlados sin actualizar el estado de React. El setter nativo y los eventos input y change permiten el login real. No cambió Auth.js. La lectura directa de SQLite confirma los contactos, su actividad y las relaciones (ADMIN_E2E_DB_OK). El panel oculta la eliminación de Beta. Una prueba de integración adicional sustituye la sesión por el identificador del ADMIN sintético y exige rechazo por asociación y persistencia de la fila (DELETE_ACTION_PROTECTED_OK). AVAILABILITY_CACHE_OK verifica la ficha tras guardar en el panel sin reiniciar. ADMIN_E2E_PASS se emite al terminar todas las comprobaciones.

**Logout.** DevTools registró la navegación a localhost/admin/login y net::ERR_NAME_NOT_RESOLVED. NextURL normaliza la IP de loopback a localhost y la regla de Chromium bloqueaba ese nombre. Con localhost desde el login y resolución limitada a 127.0.0.1, la pestaña autenticada muestra el formulario al pulsar Salir. El endpoint de sesión devuelve 200 y JSON null. Una navegación nueva a /admin/productos responde 307 y redirige al login con callbackUrl=/admin/productos y la sesión sigue nula (LOGOUT_PROTECTED_OK). Mismo perfil, pestaña y cookies gestionadas por el navegador.

**Criterio 34.** En ambos estados se recorrieron inicio, categoría, producto, historial, recarga y relacionado. La selección persistió. Con false el carrito precargado quedó intacto y con true se recuperó y agregó una unidad. Sin excepciones JavaScript observadas ni errores de hidratación detectados en las páginas comprobadas. Los avisos nativos de D-Bus y SODA proceden de Chromium. No se siguieron enlaces de WhatsApp.

### Matriz de aceptación original

A = [panel](../../tests/admin-e2e.mjs), B = [navegación pública](../../tests/cart-browser.mjs), C = [resolución comercial](../../tests/commercial.test.ts), H = [smoke y persistencia](../../scripts/verify-phase1.py), M = [Prisma Migrate](../../scripts/test-migrations.py), U = [integración](../../tests/usuarios.test.ts). Todos los ensayos de datos son sintéticos.

| ID | Descripción original | Estado | Evidencia | Prueba o referencia | Limitación adicional |
|---|---|---|---|---|---|
| 1 | Rama creada desde el commit aprobado. | PASS | Base ac251235f871304fab4fed3faae6a3e8e1170e22 comprobada en HEAD y en Fase 2 | git worktree list | — |
| 2 | Historial de migraciones inspeccionado. | PASS | Sin migraciones en el árbol de Fase 2, que usaba db push | MIGRATIONS.md | F3-MIG-001 |
| 3 | Estrategia de migración documentada. | PASS | Base vacía, historial compatible, reconciliación y recuperación | MIGRATIONS.md | — |
| 4 | Migración verificada sobre base nueva. | PASS | OK fresh, deploy de 0001 y 0002 sin deriva | M | Sintética |
| 5 | Migración verificada sobre base representativa anterior. | PASS | OK upgrade desde 0001 con diez tablas pobladas | M | Sintética |
| 6 | Registros, identificadores y relaciones conservados. | PASS | Comparación de filas previas e integridad tras deploy | M | — |
| 7 | Relación Sede–Contacto muchos a uno implementada. | PASS | contactoId opcional e índice no único | prisma/schema.prisma | — |
| 8 | Contactos compartidos sin duplicación. | PASS | Un solo Beta para Dos y Tres, edición reflejada en ambas | A | — |
| 9 | Integridad referencial comprobada. | PASS | Restricción al borrar y cascada al actualizar | M | — |
| 10 | Teléfono y WhatsApp independientes. | PASS | Teléfonos propios de sedes y destinatario compartido, sin usar teléfono como canal | A, U | — |
| 11 | Asignación y reasignación funcionales. | PASS | Tres pasa de Beta a Alfa sin cambiar Dos | A | — |
| 12 | Gestión de horarios y estado operativo. | PASS | Horario visible y sede inactiva excluida tras actualización | A, H | — |
| 13 | Eliminación de contactos asociados protegida. | PASS | Botón ausente, rechazo por vínculo y fila conservada | A, H, U | Sesión sustituida solo al invocar directamente la acción |
| 14 | Nuevas operaciones protegidas en servidor. | PASS | Rechazo de anónimo, vendedor y administrador inactivo en operaciones restringidas | U | Sesión simulada en integración |
| 15 | Invalidación de caché verificada. | PASS | Mismas URLs y servidor tras cambiar canal, horario y disponibilidad | H, A | F3-CACHE001 |
| 16 | SJT_BRANCH_CONTACTS sustituida como fuente de asociaciones. | PASS | Directorio leído de la relación Prisma, variable retirada | src/shared/lib/directory.ts | — |
| 17 | Contactos inactivos sin enlaces públicos. | PASS | Desactivar Alfa retira enlaces de Uno y Tres | A | — |
| 18 | Sedes no operativas sin destinatarios comerciales. | PASS | Futura y oculta sin enlace | H, B | — |
| 19 | Mensajes identifican correctamente la sede. | PASS | Texto de cada enlace incluye la sede aun con canal compartido | A, B | Sin envío |
| 20 | Información empresarial documentada. | PASS | Datos aportados y confirmaciones pendientes distinguidos | COMMERCIAL_DATA.md | F3-DATA001 |
| 21 | Procedimiento de incorporación preparado y probado sintéticamente. | PASS | Login real, alta, contacto independiente y compartido, reasignación, baja lógica, protección, disponibilidad, caché, SQLite y logout | A, H | Sintético |
| 22 | Contexto de sede centralizado. | PASS | resolveBranch aplica URL y preferencia | src/shared/lib/commercial.ts, C | — |
| 23 | Navegación catálogo–producto coherente. | PASS | Categoría, ficha y relacionado mantienen sede | B | — |
| 24 | Preferencias persistidas validadas. | PASS | Recarga e historial conservan selección válida, entradas inválidas rechazadas | B, C | — |
| 25 | Ausencia de fallback comercial hacia otra sede. | PASS | Sin canal, sede ausente o inválida no producen otro destinatario | H, C | — |
| 26 | Disponibilidad desconocida representada correctamente. | PASS | Relacionado sin inventario muestra disponibilidad por confirmar | B | — |
| 27 | Estados existentes conservados. | PASS | Disponible, bajo pedido y no disponible diferenciados | B, M | — |
| 28 | Operaciones de productos y disponibilidad atómicas. | PASS | Transacción conjunta de producto, imágenes relacionadas e inventario | src/admin/productos/actions.ts, U | F3-FS-001 |
| 29 | Rollback comprobado. | PASS | Fallo en segunda sede revierte alta y edición | U | — |
| 30 | TypeScript y ESLint sin errores. | PASS | Validación de tipos en build y ESLint con cero errores | yarn build, yarn lint | Siete advertencias de lint |
| 31 | Pruebas automatizadas anteriores y nuevas satisfactorias. | PASS | 27 aprobadas sin omisiones | U, C | — |
| 32 | Regresiones de Fase 0 satisfactorias. | PASS | Regresión satisfactoria del informe previo | scripts/test-environment.py | Evidencia conservada |
| 33 | Builds y smoke tests en ambos estados satisfactorios. | PASS | Dos builds y diez comprobaciones HTTP por estado | H | true solo sintético |
| 34 | Chromium en ambos estados satisfactorio. | PASS | Chromium 159 en ambos estados, navegación, selección, carrito y control de excepciones e hidratación | B, A | F3-QA002 |
| 35 | Datos empresariales y garantías anteriores preservados. | PASS | Fuentes permitidas, SQLite y archivos temporales, sin semilla ni acceso empresarial | H, M | Sin validar registros reales |
| 36 | Master y ramas aprobadas intactas. | PASS | Cuatro hashes coincidentes con los aprobados | git branch -v --no-abbrev | — |

### Riesgos de despliegue abiertos

- F3-MIG-001 requiere comparación y ensayo de migración sobre copia empresarial autorizada.
- F3-FS-001 conserva el riesgo de imágenes huérfanas fuera de la transacción SQLite.
- F3-DATA001 requiere confirmar los datos pendientes e incorporar los registros reales con autorización.
- F3-CACHE001 afecta al contenido ya renderizado en pestañas abiertas hasta una nueva consulta.
- F3-QA002 limita la cobertura de navegador a Chromium.

Siguen abiertos COT-001 a COT-011, la reconciliación individual de FUNC-001 a FUNC-013 y los controles de infraestructura y recuperación de Fase 6.

## Fase 4.1 · Seguridad de dependencias y regresión

El 13 de diciembre de 2026 se verificaron los 20 criterios del bloque en Linux x64. El [inventario de dependencias](SECURITY_DEPENDENCIES.md) recoge las fuentes, versiones, pruebas y límites. F4-REV-001 resuelto para los avisos comprobados. F4-REV-015 mitigado con seguimiento abierto. Esta matriz conserva los 40 criterios generales propuestos para Fase 4 y no modifica los demás hallazgos ni ADR. Fase 4.1 cerrada técnicamente. Fase 4 en progreso. Producción NO-GO.

| ID | Criterio del bloque | Resultado | Evidencia |
|---|---|---|---|
| 1 | Rama desde Fase 3 | PASS | HEAD 8709fe37fd97af0a968afa2c1715649dd2210a2c |
| 2 | Worktree independiente | PASS | projecto_landing-fase-4 |
| 3 | Referencias anteriores intactas | PASS | Cinco SHA comprobados |
| 4 | Versiones iniciales registradas | PASS | Manifiestos, lockfile y huellas de partida |
| 5 | Avisos oficiales contrastados | PASS | GitHub, proveedores y npm, 24 identificadores |
| 6 | Directas y transitivas revisadas | PASS | 27 directas, 488 combinaciones del lockfile y 408 instaladas |
| 7 | Actualización compatible dentro de Next 15 | PASS | 15.5.29, peers y tres builds |
| 8 | Avisos aplicables tratados o bloqueados | PASS | 13 de producción corregidos, 11 de herramientas con seguimiento separado |
| 9 | Sin cambios mayores no autorizados | PASS | Comparación de todas las versiones |
| 10 | Cambios justificados | PASS | 41 actualizaciones y un selector de WASM |
| 11 | Instalación congelada reproducible | PASS | Desde registros con caché Yarn vacía y desde caché, mismo inventario instalado |
| 12 | TypeScript | PASS | tsc --noEmit --incremental false |
| 13 | ESLint | PASS | Cero errores y siete advertencias previas |
| 14 | 27 pruebas anteriores | PASS | 29/29 con dos pruebas adicionales |
| 15 | Migraciones y Fase 0 | PASS | Base nueva, actualización, recuperación y aislamiento |
| 16 | Build y smoke en ambos estados | PASS | 30 comprobaciones HTTP, dos ejecuciones false y una true |
| 17 | Chromium y E2E administrativo | PASS | Tres recorridos completos con carga de imagen, persistencia y logout |
| 18 | Documentación y riesgos | PASS | Inventario, entorno, plan y checklist |
| 19 | Sin nuevos P0/P1 detectados | PASS | Sin avisos nuevos ni regresiones observadas en el alcance probado |
| 20 | Sin cambios empresariales o productivos | PASS | Entornos temporales sintéticos. Sin despliegue |

## Fase 4.1.1 · Seguridad de la cadena de suministro y herramientas de desarrollo

Fase 4.1.1 cerrada técnicamente en el alcance autorizado de Linux x64 bajo WSL2. La aceptación de los tres avisos abiertos es temporal y exige reevaluación antes del lanzamiento. Los [resultados y condiciones de aceptación](SECURITY_DEPENDENCIES.md) mantienen F4-REV-015 mitigado con seguimiento periódico abierto. Permanecen un aviso alto de effect y dos moderados de minimatch, sin uso de los patrones afectados identificado en el flujo local. Requieren revisión independiente de consumidores antes de cambiar las versiones. No se ha certificado Windows nativo, CI/CD externo ni producción. Se mantiene la evaluación pendiente de la migración mayor de Next.js. Fase 4 en progreso. Producción NO-GO.

| ID | Criterio 4.1.1 | Estado | Evidencia |
|---|---|---|---|
| 1 | Base y limpieza | PASS | 7a6c34b7f8da570876ac8bd52e22444b18017ce1, sin cambios iniciales |
| 2 | Referencias protegidas | PASS | Cinco referencias intactas |
| 3 | Once avisos contrastados | PASS | GitHub Advisory Database y npm |
| 4 | Cadenas de dependencia | PASS | C1 a C6 con rangos de los consumidores |
| 5 | Aplicabilidad | PASS | Etapas y plataformas separadas por cadena |
| 6 | Actualizaciones compatibles | PASS | Cinco sustituciones transitivas en cuatro familias |
| 7 | Sin cambios mayores | PASS | Se mantienen ramas y dependencias directas |
| 8 | Resoluciones compatibles | PASS | Sin nuevas resoluciones ni cambios en package.json |
| 9 | Integridades y registros | PASS | Cinco descargas npm con SHA-512 comprobado |
| 10 | Reproducción congelada | PASS | Mismas 408 combinaciones desde registros y offline |
| 11 | Producción sin nuevas coincidencias | PASS | 0 antes y después, 68 combinaciones idénticas |
| 12 | Tratamiento de desarrollo | PASS | Ocho corregidos y tres con condiciones de aceptación y seguimiento |
| 13 | TypeScript | PASS | Sin errores |
| 14 | ESLint | PASS | Sin errores, siete advertencias previas |
| 15 | Pruebas anteriores | PASS | 29/29 sin modificar pruebas |
| 16 | Prisma y Fase 0 | PASS | Generación, migraciones, aislamiento y recuperación |
| 17 | Builds y smoke | PASS | Tres builds y 30 respuestas HTTP |
| 18 | Chromium y E2E | PASS | Tres ejecuciones completas, dos estados del cotizador |
| 19 | Windows y CI/CD | PASS | Revisión estática y límites registrados. Ejecución Linux en WSL2 |
| 20 | Documentación y restricciones | PASS | Cuatro documentos, sin cambios funcionales ni despliegue |

## Fase 4.2 — Control de acceso administrativo

[Inventario, pruebas y límites](AUTHORIZATION.md). F4-REV-002 cubierto en el panel, acciones y cargas revisadas. F4-REV-008 parcial. Mantener abiertas las decisiones de sesiones, concurrencia, abuso y almacenamiento. La revisión de permisos no autoriza producción ni las intervenciones posteriores.

## Fase 4.3 — Autenticación y usuarios

[Política, pruebas y recuperación](AUTHENTICATION.md). ADR-013, ADR-014 y ADR-015 aprobados. F4-REV-003, F4-REV-004 y F4-REV-007 tratados en sesiones y usuarios. F4-REV-008 parcial, acotado a usuarios. Conservar F4-REV-001 y F4-REV-002 resueltos en sus alcances y F4-REV-015 mitigado con [seguimiento abierto](SECURITY_DEPENDENCIES.md) de tres avisos de desarrollo. Siguen pendientes abuso, imágenes, CSP, proxy, infraestructura y ensayo operativo de recuperación. Producción NO-GO.

Cierre de 4.3. F4-REV-003 resuelto para revocación global y autorización efectiva, F4-REV-004 para las cuatro mutaciones verificadas y F4-REV-007 en el alcance probado. Mantener el seguimiento de la identidad aparente en Auth.js. En Fase 6 diseñar, autorizar y ensayar el procedimiento operativo de recuperación del único ADMIN. Fase 7 debe verificar la evidencia como condición obligatoria previa al lanzamiento.

### Fase 4.4 — Protección contra abuso

[Diseño, evidencia y matriz](ABUSE_PROTECTION.md). ADR-016 a ADR-019 aprobados. F4-REV-006 requiere validar la frontera productiva en Fase 6. F4-REV-013 y F4-REV-014 se limitan a la configuración de IP y los eventos de admisión. Permanecen pendientes recursos de imágenes, contratos generales, CSP, infraestructura, recuperación y seguimiento de dependencias. Producción NO-GO.

### Fase 4.5 — Seguridad de imágenes

[Diseño, evidencia y matriz de 40 criterios](IMAGE_SECURITY.md). ADR-020 a ADR-023 aprobados. Los 40 criterios están acreditados dentro del alcance local: admisión, multipart, formato real, Sharp, dos plazas sin cola, plazos, publicación exclusiva, permisos, entrega, referencias, compatibilidad histórica dinámica en `productos` (e inspección estática equivalente en `sedes`), inventario de solo lectura, compartidas y restauración por handler. Se conservan 46 pruebas anteriores, 7 ensayos de Auth.js, 16 escenarios de integridad y los 19 marcadores de Fase 4.4 junto a los 21 marcadores de Fase 4.5. `yarn test` 53/53; nueve comandos de regresión PASS; TypeScript sin errores y ESLint con 0 errores y 5 advertencias previas. Criterios 12, 22, 23, 27, 28, 32 y 33 con las limitaciones expresadas: buffering externo, calibración física y certificación productiva pendientes de Fase 6; evidencia local y sintética para volumen, sistema de archivos y registros históricos. `F4-REV-005` cubierto en el alcance local/aplicación de imágenes; `F4-REV-009` cubierto únicamente dentro del alcance acreditado de imágenes; `F4-REV-012` con mitigación parcial y `F3-FS-001` como riesgo residual abierto o parcialmente mitigado que exige ventana sin escrituras; `F4-REV-011` pendiente de Fase 4.6; `F4-REV-008`, `F4-REV-010`, `F4-REV-014` y `F4-REV-015` permanecen parciales o con seguimiento abierto. Pendientes para Fase 4.7: `F4-QA-001` (manejo de señales y limpieza de procesos en runners tras incidente PID 19398 en `/tmp/sjt-test-w_sk0_o9/app`) y `F4-QA-002` (prueba dinámica dedicada de multiplicidad histórica para `sedes`). FASE 4.5: PASS — CERRADA. FASE 4: EN PROGRESO. PRODUCCIÓN: NO-GO. SIGUIENTE FASE: 4.6 — PENDIENTE DE AUTORIZACIÓN.

### Fase 4.6 — Grupo 1: contratos de entrada y filtros

ADR-024 está implementado localmente y pendiente de revisión. Se endurecieron esquemas de creación/edición, máximos técnicos UTF-16, límites ordinarios de galerías y disponibilidad, conservación segura de texto y galerías históricos, iconos sociales y filtros ambiguos. La revisión de aceptación obtuvo `yarn test` 60/60, TypeScript sin errores, ESLint sin errores y cinco advertencias preexistentes, además de dos pasadas E2E consecutivas con build de Next.js 15.5.29, SQLite sintética y Chromium real. En el servidor compilado, parámetros inválidos producen estado controlado; una madera sintácticamente válida pero inexistente produce cero coincidencias, y una sede explícita inválida no recurre a la cookie. Triggers SQLite verificaron que conservar galerías históricas no borra ni recrea sus relaciones; reducciones históricas recorren las referencias previas y aplican una eliminación agrupada más las inserciones necesarias, por lo que su coste excepcional depende del tamaño histórico. Una excepción Chromium anterior tuvo registros insuficientes para atribuir la causa; las dos pasadas actuales no demuestran que aquella incidencia esté corregida y su seguimiento queda abierto para Fase 4.7. La compatibilidad empresarial de valores históricos sigue siendo una condición previa al despliegue. La instalación de estas pruebas usó una caché offline completa conservada de Fase 4.1.1; la instalación reproducible desde caché inicialmente vacía queda pendiente de Fase 6. No se declara cerrada Fase 4.6: los grupos 2 a 5 no se han iniciado. Producción NO-GO.

### Fase 4.6 — Grupo 2: URL, redirecciones, dominio e imágenes remotas

ADR-025 implementado localmente y pendiente de aceptación. Las URL sociales nuevas/cambiadas usan HTTPS parseable y restricciones de credenciales, controles, puerto y longitud; el valor histórico incompatible solo se conserva sin cambio si coincide con la fila leída dentro de la transacción, y no se renderiza como enlace activo. Login y callback de Auth.js restringen destinos al espacio inequívoco `/admin`, con fallback fijo. El dominio canónico productivo se fija a `https://madererasanjudastadeo.com`; el runner sintético conserva su origen loopback aislado sin confiar en cabeceras del cliente. El optimizador conserva imágenes locales y rechaza remotas: `remotePatterns` está vacío y no existe `domains`; las referencias históricas de los dos hosts exactos aprobados se sirven directamente en navegador cuando son válidas. La aceptación del aislamiento de build usa el mock de fuentes de Next.js 15.5.29 para las cuatro familias importadas y un preload que bloquea/registra DNS y sockets no loopback del árbol Node; el build final consumió esas cuatro respuestas sintéticas, registró cero intentos Node y no mostró reintentos. El sandbox de red restringida cubrió además los procesos del comando; `unshare -n` no está permitido y no hubo traza syscall separada para binarios nativos. El build no cambia el código productivo de fuentes. El smoke acreditó rechazo HTTP 400 de URL remota antes de solicitudes, cero hits a un servidor controlado, optimización local estática y de una carga, y E2E Chromium con callback externo, login, roles, uploads y logout. Los datos históricos empresariales y la CSP de imágenes quedan por validar; la nueva directiva `img-src` corresponde al Grupo 3. No se consultaron intencionalmente servicios externos ni datos empresariales. Grupos 3–5 pendientes; producción NO-GO.

### Fase 4.6 — Grupo 3: CSP, cabeceras y Origin

ADR-026 implementado localmente y pendiente de revisión de aceptación. Se añadió la CSP estática de ADR-026 con `object-src 'none'`, `base-uri 'self'`, `frame-src 'none'`, `frame-ancestors 'none'` y `form-action 'self'`; se mantienen `unsafe-inline` en scripts y estilos por compatibilidad probada y no se permite `unsafe-eval`. `img-src` queda limitada a self y los dos orígenes históricos acordados. Se añadió Permissions-Policy para cámara, micrófono, geolocalización, payment y USB, preservando HSTS y las demás cabeceras aprobadas. `/_next/image` usa su CSP de respuesta específica de Next.js.

El POST de uploads rechaza Origin ausente, nulo, múltiple, malformado o no autorizado con 403/no-store después del control global/IP y antes de auth, límites por usuario, slot o lectura del cuerpo. Las pruebas directas, HTTP y Chromium verificaron el rechazo, solicitudes legítimas, Host/X-Forwarded-Host manipulados, ausencia de lecturas/publicación en rechazos, Auth.js CSRF y rechazo por Origin de Server Actions sin mutaciones. La cobertura HTTP incluyó HTML, login, redirecciones, errores, API de Auth.js, uploads, imágenes y respuestas inexistentes; se documentan las diferencias específicas de imagen optimizada.

Los builds sintéticos de `QUOTATIONS_ENABLED=false` y `true` terminaron con E2E Chromium y guard de red; se conservaron los recorridos de hidratación, navegación, formularios, login/logout, roles y uploads. En controles CSP negativos Chromium reportó `net::ERR_BLOCKED_BY_CSP` y el sumidero local recibió cero solicitudes; el canal de eventos `securitypolicyviolation` instrumentado quedó vacío, por lo que no se acredita recepción de esos eventos como telemetría. No se modificaron HSTS, CSRF Auth.js, `allowedOrigins`, cuotas, sesiones ni infraestructura. HSTS/proxy/TLS y compatibilidad empresarial siguen pendientes de Fase 6; los grupos 4–5 no se han iniciado. Fase 4.6 continúa abierta y Producción NO-GO.

### Fase 4.6 — Grupo 4: errores y observabilidad

ADR-027 implementado localmente y pendiente de aceptación. Se añadieron respuestas genéricas para fallos inesperados en las mutaciones administrativas, deletes condicionales que no reportan éxito si el registro desapareció concurrentemente, y protección frente a fallos de revalidación posteriores al commit: se conserva el éxito confirmado y no se repite la escritura. Los guards y excepciones de control de flujo quedan fuera de las capturas. Los fallos de autenticación y aplicación propios usan el emisor compartido de ADR-019, con categorías cerradas, sin objetos Error ni datos de usuario; una excepción del emisor no altera la decisión protegida. Una prueba verifica rollback SQLite y preservación de archivos ante fallo precommit; otra induce fallo de revalidación postcommit y confirma una sola escritura. La prueba del emisor que lanza, dos eliminaciones concurrentes de producto y los deletes ausentes de cinco módulos también se incorporaron. `yarn test` pasó 70/70 pruebas principales y 2/2 de Origin; TypeScript, lint, E2E Chromium y smoke compilado terminaron sin fallos de aplicación, con las cinco advertencias previas de ESLint. Prisma emite mensajes diagnósticos propios en stderr, incluido el path fuente del proyecto en los fixtures de error; no se intercepta globalmente ese canal. Rotación, retención, capacidad y alertas de logs quedan para Fase 6. La definición original recuperada de F1-REV-001 es «La autorización administrativa redirige al login ante cualquier excepción capturada» (P2). La implementación actual falla cerrada y registra de forma acotada el fallo de consulta persistente, pero lo transforma en estado `expired` y redirige al login; el síntoma de diagnóstico engañoso ante una caída de SQLite permanece mitigado, no resuelto. No se declara cerrada Fase 4.6; Grupo 5 sigue pendiente y Producción NO-GO.

### Fase 4.6 — Grupo 5: regresiones y aceptación local

Esta sección supersede los estados de “pendiente de aceptación” de los grupos 1–4, únicamente para el alcance probado en esta huella. No cierra Fase 4.6 ni certifica datos empresariales o infraestructura productiva.

#### Regresiones ejecutadas

Huella funcional de inicio: `958aabe1068c66220315a179314c752e0629c2cb6ba5aae906e2bbfbc588e5da`, 50 rutas. Durante Grupo 5, el primer `test-environment.py` detectó que su copia sintética no incluía `src/shared/lib/url-policy.ts`, requerido por `image-reference.ts`. Se añadió únicamente esa ruta a la lista de fixtures del runner; la repetición completó con código 0. Ningún archivo de aplicación productiva cambió. Huella funcional final: `721447154940294adf851d692252d1cefe7b886343f3770355171f6693ec1949`, 51 rutas. La diferencia funcional respecto del estado protegido es solo `scripts/test-environment.py`; los demás cambios observados son Markdown y están excluidos del digest.

Los nueve comandos requeridos se ejecutaron: `git diff --check` (0), `tsc --noEmit --incremental false` (0), `yarn lint` (0; cinco advertencias existentes), `yarn test` (0; 70 pruebas principales y 2 pruebas HTTP de Origin, 72 casos sin duplicación), migraciones (0; fresh y upgrade/recovery), entorno sintético (primer intento 1 por fixture incompleto; repetición 0), E2E administrativo (un primer intento 1 por cache Yarn offline incompleto; repetición con cache conservada 0), smoke compilado `false` (0) y smoke compilado `true` (0). Ambos smokes y E2E emplearon Chromium real. La suite complementaria Auth.js se ejecutó por separado: 7/7, `AUTH_CORE_EPHEMERAL_SESSION_CASES_OK`. La suite principal no incluye esos siete ensayos ni los dos HTTP Origin; no se sumaron dos veces.

#### Matriz original C01–C40, con precisiones aprobadas

La matriz recuperada del Bloque E es la matriz candidata original. Estados de esta tabla son de laboratorio sintético local; PARTIAL significa que la evidencia indicada no cubre todo el criterio o queda un gate posterior.

| ID | Contrato definitivo | Prueba y evidencia | Estado | Riesgo residual |
|---|---|---|---|---|
| C01 | Validación Zod runtime para alta de producto | `tests/contracts.test.ts`, `tests/usuarios.test.ts`; entrada no tipada rechazada sin persistencia | PASS local | Datos reales no consultados |
| C02 | Claves extra se eliminan y campos protegidos no se asignan | Pruebas de contratos/acciones; rol y estado permanecen protegidos | PASS local | Ninguno identificado localmente |
| C03 | Omitido, undefined, null y vacío siguen semántica por campo | Pruebas de contratos y acciones, persistencia sintética | PASS local | Cobertura empresarial pendiente |
| C04 | Edición no aplica defaults de alta ni reactiva registros | `tests/contracts.test.ts`; estados inactivos verificados | PASS local | Ninguno identificado localmente |
| C05 | Edición completa exige galería; omitida/undefined/null rechaza, `[]` retira asociaciones sin borrar archivos; conserva/reduce históricos según ADR-024 | `tests/usuarios.test.ts` (caso de galerías históricas): fixtures de 51 filas en producto y sede; triggers prohíben DELETE/INSERT en conservación exacta; comparación ordenada de filas, reducción a 50, bytes de archivo iguales, aumento rechazado sin invalidación | PASS local | No consulta datos empresariales. F4-QA-002 permanece abierto para cualquier escenario histórico de sedes adicional a esta galería |
| C06 | Disponibilidad omitida o `{}` conserva relaciones; `SIN_REGISTRO` es explícito | Suite comercial, contratos y SQLite sintética | PASS local | Sin datos empresariales |
| C07 | `SIN_REGISTRO` retira solo la relación indicada | Fixtures con varias sedes y verificación de asociaciones | PASS local | Ninguno identificado localmente |
| C08 | Límites de texto nuevos se miden en unidades UTF-16; no se trunca | `tests/contracts.test.ts`, fronteras y Unicode | PASS local | Longitudes de históricos empresariales por verificar |
| C09 | Contraseña conserva puntos de código y bytes UTF-8 de ADR-014 | Suite `usuarios`; Unicode y espacios | PASS local | Ninguno local; política no modificada |
| C10 | No finitos, fracciones y rangos inválidos se rechazan | Contratos Zod/Prisma; `NaN`, Infinity y límites sintéticos | PASS local | SQLite/Prisma productivos no certificados |
| C11 | Relaciones se verifican antes de persistir y transacciones hacen rollback | SQLite sintética, FK y fallo transaccional; `IMAGE_ROLLBACK_PRESERVATION_OK` | PASS local | Sin esquema empresarial |
| C12 | Colecciones ordinarias: hasta 50 por galería y 50 estados por solicitud; transporte 1 MiB no sustituye límite de trabajo | `tests/contracts.test.ts`, históricos conservados/reducidos sin truncamiento | PASS local | Reducción histórica puede tener coste proporcional al tamaño; no se limita total histórico |
| C13 | Sede ausente conserva precedencia/cookie aprobada | Suite comercial y smoke `false/true` | PASS local | Certificación empresarial pendiente |
| C14 | Sede explícita inválida no recurre a cookie | Contratos y smoke HTTP; selección inexistente mantiene estado inválido | PASS local | Ninguno local |
| C15 | Sede repetida es ambigua y no selecciona silenciosamente | Contratos y smoke con parámetros repetidos | PASS local | Ninguno local |
| C16 | Dimensiones conservan máximo de 1.000.000 mm y rechazan inválidos/rangos invertidos | Suite comercial, contratos y smoke (`Infinity`, rango invertido) | PASS local | Ninguno identificado localmente |
| C17 | URL social nueva/modificada requiere HTTPS parseable | `tests/url-policy.test.ts`; HTTP y protocolos alternos rechazados | PASS local | URL empresariales no inspeccionadas |
| C18 | Sin credenciales, controles, puerto no estándar ni URL ambigua | Pruebas de URL, SQLite sintética y respuestas sin mutación | PASS local | Ninguno identificado localmente |
| C19 | URL histórica incompatible idéntica puede conservarse, pero no copiarse ni cambiarse fuera de política | Pruebas de compatibilidad histórica y render seguro | PARTIAL | Históricos empresariales y hosts autorizados requieren validación autorizada |
| C20 | URL histórica insegura no se vuelve enlace activo | Clasificación/render de URLs históricas y recorridos Chromium | PASS local | No se examinó contenido empresarial |
| C21 | WhatsApp se construye con sede/contacto explícitos y `wa.me` | Suite comercial: normalización peruana, destino y mensaje | PASS local | Sin cambios comerciales |
| C22 | Callback administrativo acepta rutas inequívocas `/admin` y rechaza externas/ambiguas | `tests/url-policy.test.ts`, login/logout Chromium | PASS local | Proxy productivo pendiente |
| C23 | No hay optimización remota; `/_next/image` remoto se rechaza antes de fetch | Gate 0 sintético y smoke: cero hits al destino, marcador `IMAGE_REMOTE_REJECTED_BEFORE_FETCH_OK` | PASS local | Revalidar con actualización futura de Next |
| C24 | La ruta activa del optimizador no resuelve ni solicita destinos externos | remotePatterns vacío, rechazo remoto antes de fetch en servidor controlado | PASS local | Sin traza syscall de binarios nativos; frontera local se elimina por política |
| C25 | Camino remoto del optimizador deshabilitado; optimización y caché local caracterizadas donde aplica | `remotePatterns: []`; Gate 0 caracterizó el camino remoto; los smokes `false/true` rechazaron URL local-sintética y host histórico antes de fetch (contador remoto 0) y optimizaron una imagen local. Respuesta HTTP local mostró `Cache-Control` y `X-Nextjs-Cache: MISS` | PASS local | No se mide un HIT reiterado; descarga remota permanece deliberadamente deshabilitada y no se vuelve a probar activamente |
| C26 | CSP estática permite hidratación/RSC y recorridos legítimos en ambos builds | Smokes compilados `false/true` concluyeron con Chromium y sin violaciones inesperadas; en un intento intermedio apareció React #418 en `/sedes/sede-dos`, no en las dos ejecuciones finales | PARTIAL | Intermitencia de hidratación observada, causa no atribuida; conservar como incidencia para Fase 4.7. `securitypolicyviolation` sigue vacío |
| C27 | JSON-LD escapa `<`, `>` y `&` antes de insertar JSON y no ejecuta contenido adversarial | Fixture sintético adversarial en `tests/fixtures.mjs`; Chromium en ambos smokes parseó los dos bloques JSON-LD, verificó el texto exacto, ausencia de script/marker inyectado y emitió `JSONLD_ADVERSARIAL_SAFE_OK` | PASS local | Sin datos empresariales; telemetría CSP no acreditada |
| C28 | `form-action`, `object-src`, `frame-src`, `base-uri` y las demás directivas bloquean sus intentos | Chromium envió intentos contra sink positivo local; capturó desde stderr del navegador bloqueos individualizados de `script-src`, `img-src`, `connect-src`, `frame-src`, `object-src`, `form-action` y `base-uri`; CDP registró script/imagen, sink tuvo 0 hits negativos; `document.baseURI` y enlace relativo no cambiaron | PASS local | Los eventos `securitypolicyviolation` permanecen vacíos; la evidencia es consola Chromium, solicitudes y efecto observable, no recepción de reportes CSP |
| C29 | Imágenes locales optimizadas, remotas solo host histórico y previews compatibles | E2E/smoke: optimización local, preview/upload y CSP con hosts explícitos | PASS local | Hosts históricos deben contrastarse con datos autorizados; privacidad externa |
| C30 | CSP compatible con cotizador falso y verdadero | Dos builds sintéticos, ambos Chromium, `ADMIN_E2E_PASS` | PASS local | El true no habilita configuración empresarial |
| C31 | Cabeceras no duplicadas/contradictorias en superficies HTTP verificadas | Smoke verifica headers en HTML, redirects, 404, APIs y entrega imagen; imagen optimizada tiene CSP específica Next | PASS local | No se observó cada ruta/respuesta posible ni proxy real |
| C32 | Upload con Origin canónico válido alcanza contrato de auth/upload | Smoke HTTP y Chromium: Origin legítimo; auth válido permite recorrido de upload | PASS local | Proxy productivo debe preservar contrato |
| C33 | Origin ausente/null/externo/malformado/no estándar/duplicado se rechaza con 403 y `no-store` antes del cuerpo | Unit tests del parser y HTTP real para ausente, `null`, externo, path/query, puerto y dos cabeceras Origin; respuestas genéricas; `ORIGIN_HTTP_REJECTIONS_OK` | PASS local | Casos no serializables por HTTP (p. ej. algunos controles) solo se cubren en unidad; proxy productivo sigue en Fase 6 |
| C34 | Origin inválido no consume auth/usuario/slot/body/Sharp/FS/DB/cache | `tests/request-origin.test.ts`: contadores de auth, presupuesto de usuario, slot, `formData`, `arrayBuffer`, Sharp y publicación en cero; stream sin pulls; snapshot de usuario y lista de archivos iguales; código del handler no invoca revalidación | PASS local | La cuota global/IP anterior puede consumirse conforme al contrato; prueba de no invocación directa más HTTP 403, no cada subsistema instrumentado simultáneamente en HTTP |
| C35 | Errores de validación no devuelven valores sensibles | Contratos/formularios y respuestas sintéticas genéricas | PASS local | UX de presentación se difiere a Fase 5 |
| C36 | Errores Prisma inequívocos se traducen sin mensaje interno; estado íntegro | FK/unique/rollback sintéticos; cliente recibe contrato seguro, sin SQL de respuesta | PASS local | Prisma aún emite diagnóstico técnico en stderr, fuera del presupuesto app |
| C37 | Carrera delete no produce doble éxito | `tests/usuarios.test.ts`: barreras/concurrencia sintética para producto, sede, contacto, red social y usuario; un solo éxito, segundo resultado no exitoso, integridad y conteo/revalidación esperados; ADMIN activo preservado | PASS local | SQLite sintética de instancia local; no es prueba de carga ni de múltiples VPS |
| C38 | Fallo postcommit conserva éxito confirmado y no repite escritura | Prueba de revalidación fallida: fila confirmada exactamente una vez | PASS local | Caché puede quedar temporalmente stale |
| C39 | Eventos propios redacted y presupuesto compartido de 30 + resumen limitado | Suite abuso: campos cerrados, supresión, ventana/estado; secreto señuelo; emisor fallido | PARTIAL | `prisma:error`, Node/Next/Auth.js y Chromium pueden escribir fuera del presupuesto app; rotación Fase 6 |
| C40 | Emisor que falla no cambia autorización, persistencia ni expone detalles | `SECURITY_EMITTER_FAILURE_ISOLATED_OK`, integración de emisor fallido y resultados fail-closed | PASS local | Puede perderse telemetría si falla el emisor |

Conteo actualizado tras Grupo 5.1: 37 PASS local, 3 PARTIAL, 0 FAIL, 0 BLOCKED. C19 queda parcial por compatibilidad empresarial; C26 por la excepción React #418 intermitente; C39 por logs de dependencias fuera del presupuesto. Este conteo no equivale a cierre productivo.

#### Grupo 5.1 — reconciliación complementaria

La discrepancia de `yarn.lock` fue un error de transcripción del supervisor en el prompt, no del repositorio: se verificó el hash autorizado `9a315b5be00beb7f1fc0019f9eff1c5f936f7d3ffa82ca0b325265415cf56f4e`; los manifiestos no se modificaron. La huella funcional de entrada fue `721447154940294adf851d692252d1cefe7b886343f3770355171f6693ec1949` (51 rutas). Para la evidencia complementaria se modificó además el fixture compartido `tests/fixtures.mjs`; la huella de salida comprende 52 rutas y se registra al cierre de este apartado.

`tests/usuarios.test.ts` ya contenía y ejecutó pruebas dinámicas de galería histórica de producto y sede: conserva 51 relaciones sin DELETE/INSERT por triggers, permite reducir a 50, mantiene bytes físicos y rechaza el aumento sin invalidar. Por eso C05 cambia a PASS local; F4-QA-002 se conserva abierto para su alcance histórico adicional, si lo hubiera.

C27 y C28 se ejercitaron en builds sintéticos de producción con Chromium real, en ambos estados del cotizador. El fixture adversarial JSON-LD emitió `JSONLD_ADVERSARIAL_SAFE_OK`. La captura `securitypolicyviolation` permaneció vacía; para C28 se acreditó cada directiva con mensajes del navegador conservados desde stderr, CDP para las solicitudes que sí generan eventos de red, sink controlado (control positivo recibido; cero solicitudes negativas) y comparación del efecto de `base-uri`. No se presenta la lista vacía de eventos como telemetría funcional.

Para C33, `scripts/verify-phase1.py` envió además dos cabeceras Origin duplicadas por una conexión HTTP real; el handler respondió 403/no-store. `request-origin.test.ts` instrumentó contadores de identidad, cuota, slot, cuerpo, Sharp y publicación; el stream no tuvo pulls, archivos y conteo de usuarios no cambiaron. La cuota global/IP anterior a Origin conserva el consumo autorizado. Next.js 15.5.29, inspeccionado en `node_modules/next/dist/server/app-render/action-handler.js` (líneas 397–427), no rechaza por sí mismo Origin ausente: emite warning y puede continuar cuando existe Host; Origin incompatible sí aborta. `allowedOrigins` sigue sin ampliarse; la confianza productiva en proxy/cabeceras reenviadas permanece en Fase 6.

La suite final `yarn test` informa 71 pruebas principales + 2 pruebas HTTP de Origin (73 en esa invocación, sin sumar las 7 pruebas Auth.js complementarias como si fueran parte de esa suite). TypeScript y `git diff --check` terminaron con código 0; ESLint tuvo 0 errores y las 5 advertencias preexistentes. Ambos smokes compilados `false` y `true` finalizaron con código 0 y `ADMIN_E2E_PASS`. En una ejecución intermedia fallida por una aserción de instrumentación se observó React error #418 al navegar a `/sedes/sede-dos`; no apareció en las dos pasadas finales, pero se conserva como intermitencia no atribuida y Fase 4.7 pendiente. Las fuentes sintéticas del mock muestran avisos de decodificación esperados, no se usan en artefactos de producción.

Las 16 situaciones históricas de integridad se mencionan en `ABUSE_PROTECTION.md` como garantías previas, pero el checkout no contiene una enumeración de sus 16 casos ni evidencia separada que permita confirmar que cada uno es independiente o se ejecutó dentro de las 73 pruebas. No se las suma ni se inventa su contenido; el informe/fuente individual debe recuperarse antes del cierre documental definitivo. Los siete ensayos complementarios Auth.js sí se conservan como conjunto separado. C39 sigue PARTIAL: los eventos de aplicación propios pasan redacción/presupuesto, mientras Prisma/Next/Node/Chromium emiten logs por fuera; en esta ejecución solo se vieron mensajes sintéticos de diagnóstico Prisma, sin evidencia de secretos empresariales.

#### Marcadores y conteos reconciliados

Se verificaron los 19 identificadores exactos de Fase 4.4; la lista íntegra se conserva en `IMAGE_SECURITY.md` y debe incluir `LOGIN_RATE_LIMIT_OK` y `UPLOAD_RATE_LIMIT_OK`. `SHARP_UPLOAD_PUBLIC_OK` y `LOGOUT_PROTECTED_OK` son dos marcadores adicionales, no sustitutos. Los 21 marcadores de imagen de Fase 4.5 están presentes en las pruebas y scripts fuente; el detalle de emisión se encuentra distribuido en `tests/images.test.ts`, `tests/usuarios.test.ts`, `tests/proxy-http.mjs` y `scripts/test-environment.py`. Los marcadores de Fase 4.6 presentes en runners son `NEXT_FONT_SYNTHETIC_MOCK_OK`, `BUILD_NODE_NETWORK_GUARD_OK`, `IMAGE_LOCAL_OPTIMIZER_OK`, `IMAGE_REMOTE_REJECTED_BEFORE_FETCH_OK`, `AUTH_CSRF_REJECTED_OK` y `ADMIN_E2E_PASS`; las ejecuciones de ambos smokes emitieron los marcadores aplicables. No se infiere que cada marcador aparezca en cada comando. Se conservan 53 pruebas base de Fase 4.5 y la suite ampliada actual reporta 71 pruebas principales + 2 HTTP Origin; los siete ensayos Auth.js son separados (7/7). De las 16 situaciones históricas de integridad, las fuentes disponibles no enumeran los casos ni permiten confirmar individualmente su ejecución; no se suman como independientes y la evidencia fuente sigue pendiente de recuperarse.

#### Trazabilidad y pendientes

| Hallazgo | Estado tras grupos 1–4 y esta ejecución |
|---|---|
| F4-REV-001 | Seguimiento de avisos de dependencias resuelto dentro del inventario auditado; F4-REV-015 mantiene reevaluación periódica |
| F4-REV-002 | Cubierto localmente en superficies de panel, acciones y cargas probadas |
| F4-REV-003 | Resuelto localmente para revocación/autorización persistente dentro de pruebas realizadas |
| F4-REV-004 | Resuelto localmente en mutaciones cubiertas; no extrapolar pruebas a superficies no incluidas |
| F4-REV-005 | Mitigado localmente con límites, Sharp, publicación y entrega; capacidad física pendiente de Fase 6 |
| F4-REV-006 | Mitigado para instancia única; frontera proxy/IP productiva pendiente de Fase 6 |
| F4-REV-007 | Tratado en el alcance de usuarios/sesiones probado; recuperación operativa ADMIN pendiente de Fase 6 |
| F4-REV-008 | Resuelto localmente por ADR-024 en contratos/filtros; compatibilidad empresarial pendiente |
| F4-REV-009 | Resuelto localmente por ADR-025; URL históricas empresariales y CSP productiva dependen de validación posterior |
| F4-REV-010 | Mitigado localmente por ADR-027; errores de infraestructura/framework aún tienen límites distintos |
| F4-REV-011 | Mitigado localmente por CSP/cabeceras; telemetría CSP, proxy y TLS productivos pendientes |
| F4-REV-012 | Mitigación parcial de consistencia SQLite/archivos; F3-FS-001 sigue abierto |
| F4-REV-013 | Mitigado localmente por dominio/origen explícitos; proxy confiable certificado solo en Fase 6 |
| F4-REV-014 | Mitigado para eventos propios; logs Prisma/Next/Node no controlados por el presupuesto app |
| F4-REV-015 | Mitigado con seguimiento periódico; sin cierre definitivo de advisories de desarrollo |

Hallazgos del Bloque E reconciliados: D46-003 texto; D46-009 iconos; D46-010 orden; D46-011 colecciones; D46-012 URL social; D46-013 callback; D46-014 patrones remotos; D46-015 controles del optimizador; D46-016 dominio; D46-017 CSP; D46-018 form-action; D46-019 HSTS/subdominios; D46-020 Origin uploads; D46-021 Permissions-Policy; D46-022 logs/presupuesto (alias D46-D04); D46-023 errores de persistencia/Prisma (alias D46-D01); D46-024 carrera delete (alias D46-D02); D46-025 presentación de validación (alias D46-D03, UX Fase 5); D46-026 fallo emisor (alias D46-D05); D46-027 boundaries (alias D46-D06; sin exposición sensible demostrada, visual Fase 5). No se asigna significado a IDs ausentes ni se duplica D46-012.

F1-REV-001 conserva severidad P2: la consulta SQLite fallida se registra con evento acotado y el acceso queda fail-closed, pero `getAuthState()` devuelve `expired`; `requirePanelAccess()` redirige a `/admin/login?expired=1`. Por ello permanece parcialmente mitigado, no resuelto. F4-QA-001, la incidencia Chromium de causa desconocida, F4-QA-002, F3-FS-001, F3-MIG-001, F3-DATA-001, los logs de dependencias, instalación desde caché vacía, proxy/TLS/HSTS, datos empresariales, recuperación de administrador y aceptación Fase 7 se conservan en sus fases responsables. La captura `securitypolicyviolation` sigue vacía; no se acredita esa telemetría. Prisma mostró diagnósticos sintéticos con path fuente en stderr; no se observaron secretos señuelo en las respuestas de aplicación, pero los logs internos no están bajo el presupuesto y retención de Fase 6.

En Grupo 5.1 se modificaron únicamente fixtures y runners de prueba para JSON-LD adversarial, evidencia CSP individual, rechazos HTTP de Origin y contadores de ausencia de efectos; no se modificó código productivo, esquema ni manifiestos. Se repitieron las pruebas afectadas y las verificaciones requeridas. Los ajustes documentales reconciliaron C05, C25, C27, C28, C33, C34 y C37, los marcadores de Fase 4.4 y el estado real de F1-REV-001. No se hizo staging ni commit. Propuesta futura de commits: (1) ADR-024, schemas/actions/forms y filtros; (2) ADR-025 con URL, dominio, render de imágenes y optimizador; (3) ADR-026 con CSP/headers/Origin y fixtures HTTP; (4) ADR-027 con tratamiento de errores/eventos; (5) runners, pruebas de integración compartidas y documentación de aceptación, manteniendo juntos archivos compartidos cuando separar el commit deje un estado incoherente. No crear commits sin autorización.

Huella funcional de salida de Grupo 5.1: `18a61ae834c5ca6eff05bb7ff6f996f2618dd2c435d2df3524ca25f359b2d35d` (52 rutas; Markdown excluido; incluye ambos manifiestos). La única diferencia de inventario respecto a las 51 rutas de entrada es la inclusión de `tests/fixtures.mjs`, ahora modificado para el fixture adversarial JSON-LD; la digest refleja su contenido final.

Estado tras Grupo 5.1: grupos 1–4 preservados; Grupo 5 CONDITIONAL PASS y Grupo 5.1 PASS local para los criterios complementarios ejecutados; matriz actualizada a 37 PASS local, 3 PARTIAL, 0 FAIL y 0 BLOCKED. Permanecen parciales C19 (datos empresariales), C26 (incidencia React #418 intermitente de causa desconocida) y C39 (logs internos fuera del presupuesto de aplicación). Fase 4.6 es candidata a revisión y cierre formal, pero no está cerrada; Fase 4.7 no se inició; Producción NO-GO.

#### Grupo 5.1 — diagnóstico focalizado de hidratación y trazabilidad

La verificación inicial reprodujo la huella funcional aceptada de 52 rutas (`18a61ae834c5ca6eff05bb7ff6f996f2618dd2c435d2df3524ca25f359b2d35d`), con rama, HEAD, índice y manifiestos autorizados. Se mantuvieron cinco worktrees y referencias protegidas; no hubo cambios productivos. El único archivo funcional/de pruebas cambiado en esta intervención fue `tests/admin-e2e.mjs`; este bloque de diagnóstico actualizó únicamente esta documentación. La huella al cierre de la investigación anterior fue `9df8470fd52028ae1ed0876024044789dca744fd98af650610d8bce6ebd92260`; la captura CDP de esta revisión la actualizó a `5b39e24cb6cc9aa061c1cbc08ae7bd6bca3c7375af8dd418faf0aa0747adf54d` (52 rutas, Markdown excluido, manifiestos incluidos).

La evidencia primaria de la ejecución intermedia que reportó React minificado #418 en `/sedes/sede-dos` no se recuperó: no están disponibles el comando/run ID original, estado del cotizador, stack, argumentos, cookies ni trazas HTML/RSC de esa ejecución. La búsqueda local de logs temporales no encontró un registro recuperable. Por ello no se atribuye una causa ni se reconstruyen datos de navegador. La incidencia Chromium anterior tampoco conserva evidencia primaria que permita correlacionarla; relación entre incidentes: evidencia insuficiente.

La inspección estática de `Commercial.tsx`, el layout público y `sedes/[sedeSlug]/page.tsx` no encontró acceso a `window`/`localStorage` durante render, valores aleatorios ni fechas dependientes del entorno. La sede explícita de la ruta precede a la cookie en la resolución del contexto; el layout lee la cookie del lado servidor y el provider escribe únicamente después del montaje. Esto reduce algunas hipótesis de divergencia inicial, pero no determina la causa de #418.

Se añadieron a `tests/admin-e2e.mjs` trazas acotadas por escenario (excepciones CDP, ruta, respuestas HTML resumidas por tamaño/hash, DOM posterior resumido y respuestas RSC por ruta/estado) y recorridos sintéticos A–I: sede directa sin preferencia, cookie de otra sede, navegación cliente, selector, recarga, historial, navegación posterior a edición/revalidación y JSON-LD adversarial/normal. Sin registrar cookies ni credenciales. En las ejecuciones de build sintético con cotizador false y true, estos recorridos alcanzaron sus comprobaciones y no registraron excepciones React/hidratación en el intervalo observado. Sin embargo, las invocaciones completas terminaron con código 1 más tarde, en la aserción existente de evidencia CSP `Chromium no reportó bloqueo de script-src: []`; por tanto, no se presentan como smokes completos satisfactorios ni como reproducción concluyente de la incidencia original. Hubo además un fallo del fixture al borrar todas las cookies del navegador y perder la sesión Auth.js; el runner se corrigió para borrar solo la cookie sintética de sede. Es un defecto confirmado del fixture, no evidencia de defecto productivo, y la cobertura de autenticación no se suprimió.

Resultado C26: `PARTIAL`; React #418 no se reprodujo en los recorridos acotados corregidos, pero la causa original continúa desconocida. No se cambia la clasificación a “resuelto”. Para Fase 4.7 conservar la traza disponible y reabrir si aparece una nueva excepción con ruta `/sedes/sede-dos`, stack y escenario; la investigación futura deberá capturar el error desde el inicio de navegación, sin suprimir `pageerror`/excepciones. Los recorridos parciales de esta investigación no reemplazan las regresiones completas ya acreditadas ni convierten en PASS las invocaciones que terminaron por la aserción CSP.

La enumeración exacta de los “16 escenarios históricos de integridad” no pudo recuperarse. `IMAGE_SECURITY.md` y `ABUSE_PROTECTION.md` conservan la afirmación histórica, pero no listan los 16 casos; el commit `92b2d99` contiene pruebas de usuarios y concurrencia, pero no define un conjunto identificado como esos 16. Tampoco es posible deducir independencia o ejecución individual a partir del número. No se inventa una lista ni se suma ese total a las pruebas actuales. La cobertura actual verificable incluye protección del último ADMIN y mutaciones concurrentes con dos clientes, relectura persistente del actor, revocación, rollback/conflicto SQLite y recuperación sintética del administrador (`tests/usuarios.test.ts`; `AUTHENTICATION.md`, criterios 27 y 29). Son garantías actuales y no equivalencias certificadas con los 16 escenarios históricos. Trazabilidad histórica: parcial; la limitación no impide describir la cobertura local actual, pero debe mantenerse explícita.

C19 (certificación empresarial) y C39 (logs internos fuera del presupuesto de aplicación) no se reabrieron. F1-REV-001 permanece parcialmente mitigado: el fallo del lookup de identidad sigue siendo fail-closed y acotadamente registrado, pero puede presentarse como sesión expirada/redirección; no se declara resuelto. F4-QA-001 y F4-QA-002 permanecen abiertos conforme a sus alcances originales. No se modificó código productivo, esquema ni manifiestos; no hubo staging ni commits. Recomendación inicial: **cierre condicionado propuesto** de Fase 4.6, sujeta a la verificación CSP que sigue.

#### Recuperación de runner CSP — verificación posterior

La copia protegida previa (`/tmp/sjt-g51-protected-iimxdiyy`) pasó `sha256sum -c inventory.sha256`; se creó además una copia privada modo 0700 del estado de entrada para este intento. La comparación focalizada confirmó que el runner anterior y el actual compartían la captura de mensajes CSP desde `stderr` y la comprobación que exige texto de consola por directiva. La instrumentación añadida para hidratación incorpora navegación, resumen de respuestas y escenarios, pero no cambia la CSP, el listener CSP ni esa expresión de captura. Por ello no se demuestra que la instrumentación haya alterado la política ni que haya causado por sí sola la ausencia del texto.

En el build sintético false posterior a la corrección, el control positivo llegó al sumidero. Para script e imagen, CDP informó fallos con `blockedReason: csp`; el sumidero no recibió solicitudes negativas. También se observó `net::ERR_BLOCKED_BY_CSP` en un fallo de navegación, pero el evento no quedó correlacionado con una URL (`cspBlockedUrls` contenía una entrada vacía). La consola de Chromium y el dominio CDP `Log` no entregaron los mensajes textuales esperados. La prueba no pudo atribuir ese fallo de navegación a `frame-src` con la evidencia recogida, ni acreditar individualmente las demás directivas en esa ejecución.

Se intentó una corrección de runner: captar también `Log.entryAdded` y errores de consola CDP, además de `Network.loadingFailed` tanto por `blockedReason: csp` como por `errorText: net::ERR_BLOCKED_BY_CSP`, y esperar de forma acotada los eventos por destino. La ejecución siguió fallando en la comprobación de `frame-src`: no hubo URL correlacionable ni mensaje de consola, aunque el sumidero permaneció en cero. Esto confirma que el runner descarta o no recibe evidencia suficiente para asociar algunos bloqueos; no confirma un defecto de CSP productiva. La causa precisa de la falta de correlación sigue sin determinarse. No se retiró la exigencia de evidencia individual, no se cambió CSP y no se modificó código productivo.

Estado de aceptación de este intento: el runner corregido **no pasa**. `python3 scripts/test-admin-e2e.py` en la ejecución final de esta intervención terminó con código 1 en `frame-src`; las ejecuciones previas de ese comando también fallaron, primero por cache offline incompleta (código 1) y luego por `esbuild` bloqueado con `EPERM` en sandbox (código 1). No se ejecutó smoke true con el runner corregido. Un smoke true de la versión anterior del runner también había terminado en código 1 en la aserción textual `script-src`. Por tanto no se acredita el requisito de ambos smokes con código 0 ni se vuelve a ratificar C28 con esta ejecución. La fila C28 conserva el PASS local previamente documentado, basado en la ejecución aceptada anterior con evidencia individual; este intento no aporta una nueva confirmación completa y deja pendiente la correlación de navegación/frame. La matriz histórica sigue en 37 PASS local, 3 PARTIAL, 0 FAIL y 0 BLOCKED; este conteo no representa aprobación del runner de esta intervención. C26 continúa PARTIAL y no se reabrió. El cierre de Fase 4.6 queda **pendiente** hasta que el runner vuelva a completar ambos smokes sin relajar criterios.

Tras la modificación final del runner: `git diff --check` y `node --check tests/admin-e2e.mjs` código 0; TypeScript código 0; ESLint código 0 con cinco advertencias existentes; `yarn test` 73/73 (71 principales y 2 HTTP Origin). Estas comprobaciones no sustituyen el E2E/smoke fallido.


## Cierre de Fase 4.6 — aceptación condicionada (2026-12-16)

Fase 4.6 queda **CLOSED — CONDITIONAL PASS** en el ámbito local autorizado. Los ADR-024 a ADR-027 y los grupos 1–4 quedan consolidados; Grupo 5 y la recuperación de ejecución final completan la aceptación local. La matriz C01–C40 conserva **37 PASS local, 3 PARTIAL, 0 FAIL y 0 BLOCKED**. C28 es PASS local por evidencia de las siete directivas en ambos smokes; C19, C26 y C39 permanecen PARTIAL. Esta aceptación no autoriza producción.

La huella funcional de 52 rutas antes y después de la integración es `276089c4dacc346c9052f840d2b476bdf112559c06b83c6e63cb34287e9c6a65`; excluye Markdown e incluye `package.json` y `yarn.lock`. Manifiestos y esquema Prisma no cambiaron. Evidencia persistente: `/tmp/sjt-final-evidence.l2hOD9`; el intento original `yarn test` con EPERM se conserva como fallo (70/71), y la única repetición autorizada terminó 0 con 71/71 pruebas principales y 2/2 pruebas HTTP Origin. Los smokes de cotizador false y true terminaron ambos con código 0, cada uno con `ADMIN_E2E_PASS`, `CSP_NEGATIVE_CONTROLS_OK`, `AUTH_CSRF_REJECTED_OK` y los marcadores de aislamiento y optimizador aplicables. Chromium real, datos sintéticos, caché offline, mock de fuentes y guard de red.

Los informes anteriores de Grupo 5/5.1 se preservan como historial; esta sección registra la evidencia posterior y la resolución del intento de runner sin borrar los fallos previos. C26 sigue PARTIAL: React #418 no se reprodujo y su causa original permanece desconocida; Fase 4.7 conserva su seguimiento. C19 requiere certificación con datos empresariales autorizados en Fase 6. C39 conserva el riesgo operativo de logs internos no sujetos al presupuesto de aplicación, para Fase 6. F1-REV-001 permanece parcialmente mitigado y fail-closed. F4-QA-001, F4-QA-002 residual, el incidente Chromium anterior y la enumeración histórica no recuperable de 16 escenarios (0/16 identificados con evidencia exacta) permanecen explícitos.

Se mantienen los gates de infraestructura, proxy, TLS/HSTS, hosts/datos empresariales, instalación desde caché vacía, almacenamiento y recuperación operativa en Fases 4.7, 6 y 7 según sus responsables. Fase 4.7 no se inicia aquí; producción continúa **NO-GO**.


#### Huella final tras corrección de formato autorizada

Las pruebas dinámicas completas y ambos smokes se ejecutaron sobre la huella anterior `276089c4dacc346c9052f840d2b476bdf112559c06b83c6e63cb34287e9c6a65`. Después se eliminó únicamente un byte LF redundante al final de `src/admin/lib/action-observability.ts`: la salida JavaScript de TypeScript es idéntica, el prefijo restante coincide byte a byte y se repitieron `diff --check`, TypeScript, ESLint, `node --check` y `yarn test` con códigos 0 (73/73). La huella final pasa a `446555a994af808d369fbd81c2237a032c54b6951d82c36e2ff685ffa8f5c6ec`; las otras 51 rutas permanecen byte a byte idénticas. Por esta equivalencia no semántica, se reutiliza la evidencia de los dos smokes y CSP de la huella anterior, sin afirmar que se ejecutaron sobre la huella nueva.


## Fase 4.7.1 — implementación localizada

**F4-QA-001:** `scripts/process_supervisor.py` y `scripts/verify-phase1.py` supervisan grupos de hijos propios, con registro protegido frente a la carrera de SIGINT/SIGTERM durante `Popen`, limpieza idempotente TERM→espera→KILL, espera/recolección del líder y timeouts acotados. La suite sintética `tests/test_process_supervisor.py` cubre terminación normal, excepción, señales, timeout, escalamiento, descendiente tras salida del líder y proceso ajeno. SIGKILL del supervisor y terminación abrupta siguen fuera de garantía.

**F1-REV-001 (P2):** `getAuthState()` diferencia indisponibilidad de identidad inválida/expirada. La indisponibilidad permanece fail-closed y no redirige como sesión expirada. `requireRole`/`requirePanelAccess` no autorizan; `POST /api/uploads` responde 503 genérico `no-store` antes del presupuesto de usuario, slot o lectura. No cambian sesiones ni `sessionVersion`.

**F4-QA-002:** el informe anterior que afirmaba ausencia de prueba dinámica para sedes era incorrecto. La prueba existente acredita conservación exacta de una galería de 51, no `DELETE`/`INSERT`, reducción a 50, bytes y rechazo del aumento posterior. Se añadieron casos residuales de multiplicidad, referencia válida e inválida y rollback inducido con preservación de bytes y sin revalidación en rechazo.

La suite de regresión integrada false/true y F47-HYD/F47-TRACE permanecen para Fase 4.7.2. Los resultados de esta etapa y sus límites se registran en la evidencia privada; no certifican infraestructura ni producción.

## Fase 4.7.2 — regresión integrada y cierre de seguridad (2026-12-16)

Esta sección actualiza los estados intermedios anteriores sin borrar sus intentos fallidos. La ejecución final está vinculada a la huella acumulada de Fase 4.7.1 `e8d00c7dbe31986bb3f5e9ae52365d46f1e13c1aa4910813065fc07ac2bb4d49` (54 rutas; Markdown excluido e incluyendo `package.json` y `yarn.lock`). En esa huella terminaron con código 0: `git diff --check`, whitespace/sintaxis Python, `node --check` del E2E, TypeScript, ESLint, supervisor, `yarn test` (73 principales + 2 HTTP Origin = 75 versionadas), migraciones, entorno/backup/restauración y ambos smokes. Las cuatro pruebas Python del supervisor son adicionales y se informan por separado (4/4). Siete casos complementarios Auth.js también se ejecutaron separadamente (7/7). Evidencia privada persistente: `/tmp/sjt-f472.uTgG40`; las ejecuciones previas fallidas, incluidos EPERM, señales, identidad y prerender, permanecen en los directorios de evidencia históricos sin reclasificarse.

Smoke false y smoke true se ejecutaron con build de producción sintético, Chromium real, SQLite y almacenamiento sintéticos, caché offline, fuentes mockeadas, guard de red y supervisión de procesos. Ambos terminaron con código 0. En ambos constan `ADMIN_E2E_PASS`, `NEXT_FONT_SYNTHETIC_MOCK_OK`, `BUILD_NODE_NETWORK_GUARD_OK`, `IMAGE_LOCAL_OPTIMIZER_OK`, `IMAGE_REMOTE_REJECTED_BEFORE_FETCH_OK`, `CSP_NEGATIVE_CONTROLS_OK`, `SEDE_HYDRATION_SCENARIOS_A_F_OK` y `JSONLD_ADVERSARIAL_SAFE_OK`. Las siete directivas CSP permanecen respaldadas por la evidencia individual del runner; el resultado agregado CSP fue satisfactorio. El marcador `AUTH_CSRF_REJECTED_OK` apareció en smoke true, no en false: el escenario de Auth.js envía credenciales sin token CSRF válido y comprueba que no se establece cookie de sesión. Esto es distinto de los rechazos Origin de uploads y de las comprobaciones de Server Actions. No se copian marcadores históricos a los logs actuales.

La comprobación integrada confirmó `/admin` como ruta dinámica, redirección anónima al login y recorrido autenticado de administrador (`ADMIN_E2E_PASS`). La diferenciación persistida `anonymous`/`expired`/`unavailable`/`authenticated` permaneció fail-closed; la corrección de la salida `bigint 1n` de la consulta parametrizada y el `unstable_rethrow` para señales de control de flujo de Next se conservaron. No hubo cambios funcionales durante esta etapa. Los casos de identidad están incluidos en las 75 pruebas versionadas y no se suman de nuevo. F4-QA-001 queda resuelto localmente para señales/terminaciones manejables cubiertas (incluyendo los cuatro casos sintéticos); SIGKILL del supervisor y terminaciones abruptas quedan fuera de garantía. F1-REV-001 queda **RESOLVED LOCAL** para los consumidores comprobados, sin fallback JWT ni acceso ante indisponibilidad. F4-QA-002 queda **RESOLVED LOCAL** para las variantes residuales de sede cubiertas en `tests/usuarios.test.ts`; la suite pasó sin cambiar la persistencia de imágenes.

### Matriz de cierre F47

| Criterio | Estado | Evidencia y límite |
|---|---|---|
| F47-RUN | PASS | `tests/test_process_supervisor.py` 4/4 y smokes false/true sin procesos propios pendientes; SIGKILL/terminación abrupta no son interceptables por el runner. |
| F47-AUTH | PASS | Casos persistidos y suite 75/75; build dinámico, login anónimo y recorrido ADMIN; CSRF Auth.js rechazado en smoke true. Evidencia local, no certificación del proxy productivo. |
| F47-IMG | PASS | Pruebas de referencias residuales incluidas en `yarn test`; suite 75/75; sin acceso a datos empresariales. |
| F47-HYD | PASS | Recorridos A–I instrumentados en ambos smokes sin excepciones inesperadas, incluidos selección/persistencia de sede, historial, revalidación y JSON-LD normal/adversarial. El incidente histórico React #418 no se reproduce y **C26 sigue PARTIAL**; estos resultados no lo declaran corregido. |
| F47-TRACE | PASS | Matrices F47/F4 y límites documentales consolidados abajo. La lista exacta de 16 escenarios históricos no fue recuperada (0/16 identificados); no se inventa equivalencia. |
| F47-REG | PASS | Verificaciones obligatorias identificadas y exitosas sobre la huella indicada; total 75 versionadas, más 4 pruebas Python de supervisor y 7 ensayos Auth.js separados. |

### Trazabilidad consolidada F4-REV

Las descripciones siguientes son el resumen de los registros versionados disponibles, no una reconstrucción de severidades. Salvo F1-REV-001 (P2, recuperado de su fuente histórica), no se encontró severidad original verificable en los documentos consultados. La evidencia local no certifica producción.

| Hallazgo | Descripción recuperable / estado | Evidencia y riesgo residual | Seguimiento |
|---|---|---|---|
| F4-REV-001 | Inventario histórico de advisories de desarrollo; mitigado en el alcance comprobado. | Tres avisos de desarrollo continúan sujetos a reevaluación; no se actualizaron dependencias. | Fase 6 |
| F4-REV-002 | Autorización en superficies administrativas; RESOLVED LOCAL en rutas probadas. | Mantener regresiones de roles y autorización persistida. | Fase 7 |
| F4-REV-003 | Revocación/sesiones; RESOLVED LOCAL en contratos probados. | No certifica infraestructura productiva. | Fase 7 |
| F4-REV-004 | Mutaciones protegidas; RESOLVED LOCAL en operaciones cubiertas. | Escenarios empresariales no probados. | Fase 6/7 |
| F4-REV-005 | Seguridad de imágenes; MITIGATED localmente. | Capacidad real del VPS y buffering externo pendientes. | Fase 6 |
| F4-REV-006 | Rate limiting/frontera de IP; MITIGATED para instancia local. | Proxy/IP confiable productiva no certificado. | Fase 6 |
| F4-REV-007 | Administración/recuperación de usuarios; mitigado localmente. | Recuperación operativa del único ADMIN pendiente. | Fase 6 |
| F4-REV-008 | Contratos de entrada/filtros; RESOLVED LOCAL según ADR-024. | Compatibilidad empresarial pendiente. | Fase 6 |
| F4-REV-009 | URL/orígenes de imágenes; RESOLVED LOCAL según ADR-025. | Hosts históricos empresariales dependen de datos autorizados. | Fase 6 |
| F4-REV-010 | Manejo de errores; MITIGATED localmente según ADR-027. | Errores internos de frameworks tienen límites propios. | Fase 6 |
| F4-REV-011 | CSP/cabeceras; MITIGATED localmente según ADR-026. | Proxy, TLS/HSTS y telemetría operativa pendientes. | Fase 6 |
| F4-REV-012 | Consistencia SQLite/archivos; PARTIAL. | `F3-FS-001`, ventana sin escrituras, recuperación y huérfanos no se cierran aquí. | Fase 6 |
| F4-REV-013 | Dominio/origen explícitos; MITIGATED localmente. | Confianza productiva en cabeceras del proxy pendiente. | Fase 6 |
| F4-REV-014 | Observabilidad; PARTIAL para logs propios controlados. | C39: logs internos de Prisma/Next/Node fuera del presupuesto. | Fase 6 |
| F4-REV-015 | Avisos de desarrollo; MITIGATED con seguimiento. | Tres avisos por reevaluar; sin upgrades ni overrides en Fase 4. | Fase 6 |

La enumeración histórica de 16 escenarios de integridad no se recuperó (0/16 identificados de forma verificable); la cobertura actual de último ADMIN, concurrencia, actor persistido, revocación, rollback/conflictos y recuperación sintética se acredita independientemente, sin afirmar equivalencia histórica. Los siete ensayos Auth.js son independientes de las 75 pruebas versionadas. Los conjuntos históricos de 19 marcadores de abuso y 21 de imágenes están listados en `IMAGE_SECURITY.md`; la auditoría de evidencia por comando está en `/tmp/sjt-f472.uTgG40/marker-audit.txt`. Los 19/21 marcadores se encontraron en sus comandos actuales distribuidos, no en un único smoke. Los siete ensayos complementarios terminaron con código 0 y `AUTH_CORE_EPHEMERAL_SESSION_CASES_OK 7/7`.

### Riesgos residuales, estados y cierre

- **C19 — PARTIAL, Fase 6:** certificación de datos empresariales reales e inventarios históricos autorizados.
- **C26 — PARTIAL, Fase 5 y comprobación final en Fase 7:** React #418 no reproducido; causa histórica desconocida. Los smokes actuales no lo declaran corregido.
- **C39 — PARTIAL, Fase 6:** logs internos de dependencias/framework fuera del presupuesto de eventos de aplicación; rotación, retención y límites operativos pendientes.
- **F1-REV-001 — RESOLVED LOCAL (P2):** indisponibilidad diferenciada y fail-closed en consumidores cubiertos; los fallos operativos no se presentan como expiración. No usar JWT como respaldo.
- **F4-QA-001 — RESOLVED LOCAL dentro del contrato:** terminaciones manejables supervisadas; SIGKILL y terminación abrupta requieren supervisor externo/recuperación conservadora.
- **F4-QA-002 — RESOLVED LOCAL dentro de los casos residuales:** no equivale a compatibilidad empresarial.
- **Trazabilidad histórica:** 16 casos exactos no recuperables; cobertura actual independiente documentada.
- **Fase 6:** proxy/origen, TLS/HSTS, VPS/capacidad, migraciones empresariales, backups/restauración y ventana sin escrituras, único ADMIN operativo, instalación desde caché vacía, Linux productivo, consistencia/huérfanos de archivos, advisories y ciclo de soporte Next.js.
- **Fase 7:** aceptación integral previa a producción y decisión GO/NO-GO.

F47-RUN, F47-AUTH, F47-IMG, F47-HYD, F47-TRACE y F47-REG: **6/6 PASS local**. C19/C26/C39 permanecen PARTIAL; matriz histórica Fase 4.6: 37 PASS local, 3 PARTIAL, 0 FAIL, 0 BLOCKED. Fase 4 queda **CLOSED — CONDITIONAL PASS**; Fase 5 no se inicia y producción permanece **NO-GO**. Verificación final: dependencias nuevas 0, migraciones nuevas 0, sin cambios de manifiesto/esquema, ambos cotizadores solo en pruebas sintéticas y ningún despliegue.

## Fase 5.1 — cierre condicionado (2026-12-17)

Se completó el alcance local autorizado de UX comercial, responsive y accesibilidad esencial. En `/nosotros` el formulario sin entrega se sustituyó por el canal existente de atención comercial: la sede se elige explícitamente, el contacto procede de la asociación persistida y el mensaje identifica la sede; no se registra información adicional ni se envía automáticamente. El estado vacío de `/catalogo` presenta explicación y navegación a sedes sin inventar categorías. Los filtros tienen etiquetas accesibles, se conserva el enlace para saltar al contenido y la navegación por teclado, y `/admin/contenido` reorganiza la insignia dentro del layout flexible sin ocultar contenido.

La revisión responsive se limita a las rutas y estados sintéticos capturados en los viewports 320, 375, 390, 768, 1024 y 1440 CSS px. El overflow de documento de `/admin/contenido` quedó corregido en los anchos evaluados (320, 375, 390 y 768); no se extiende esa conclusión a todas las interfaces ni a dispositivos físicos. Las 110 capturas finales de la intervención anterior se conservan en su directorio privado; se revisaron visualmente solo las capturas representativas anotadas en la evidencia. Esta intervención añadió una captura focalizada de texto seleccionado (390×844, DPR 1), almacenada fuera del repositorio.

El color de texto de `::selection` cambió de `#331b03` a `#301803`, conservando el fondo `#e05e16`. El cálculo WCAG de luminancia relativa dio 4.451729:1 antes y 4.597585:1 después; Chromium confirmó los colores computados, la selección visible y el ratio posterior. El cambio se limita a esa declaración. La revisión no constituye una certificación WCAG 2.2 AA completa: no hubo evaluación con lector de pantalla, los estados hover y error no se cubrieron exhaustivamente y algunos estados visuales no se midieron en todos los fondos. La revisión manual con tecnología de asistencia queda para Fase 7. F5-ACC-04 se conserva **PARTIAL**.

| Criterio | Estado local | Evidencia y límite |
|---|---|---|
| F5-ACC-01 — recorrido comercial | PASS | CTA contextual de `/nosotros`, selección de sede y estado vacío recuperable del catálogo con datos sintéticos. |
| F5-ACC-02 — acciones reales | PASS | Acciones comerciales existentes y destino correcto; sin envío ficticio. |
| F5-ACC-03 — responsive y reflow | PASS en escenarios evaluados | Rutas y viewports indicados arriba; no es certificación general de todas las combinaciones. |
| F5-ACC-04 — accesibilidad esencial | PARTIAL | Contraste focalizado, teclado, foco y nombres accesibles comprobados; lector de pantalla y cobertura exhaustiva pendientes de Fase 7. |
| F5-ACC-05 — SEO técnico | PENDIENTE | Fase 5.2. |
| F5-ACC-06 — SEO local | PENDIENTE | Fase 5.2 y datos empresariales confirmados. |
| F5-ACC-07 — rendimiento | PENDIENTE | Fase 5.2; sin baseline de campo ni puntuación sintética inventada. |
| F5-ACC-08 — hidratación actual | PASS local | Recorridos instrumentados pasaron; C26 continúa PARTIAL porque React #418 histórico no tiene causa confirmada. |
| F5-ACC-09 — preservación de seguridad | PASS local | Pruebas y smokes conservaron controles de seguridad; no equivale a certificación productiva. |

En la huella funcional de 22 rutas `cfe67258a072876d6d39d4b570eae494017088668991b559d40279ffee8bec59`, `git diff --check`, comprobación de ausencia de archivos nuevos, `node --check tests/admin-e2e.mjs`, TypeScript, ESLint y `yarn test` terminaron con código 0. La suite versionada registró 73 pruebas principales y 2 HTTP Origin (75/75). El smoke false con Chromium y la captura focalizada terminó 0; el smoke true con el runner integrado terminó 0. Se observaron los marcadores aplicables de contacto, catálogo, reflow, hidratación, JSON-LD, CSP, E2E administrativo, Auth.js CSRF, mock de fuentes, guard de red y optimizador local/remoto. Un intento previo no ejecutó el smoke por una ruta Chromium temporal inexistente (código 1); se conserva y no se cuenta como éxito. También se conserva un chequeo auxiliar de archivos nuevos que falló por argumento truncado del shell; la comprobación corregida terminó 0. Evidencia y capturas permanecen privadas en `/tmp/sjt-f51-finalize.Tryx29/` y los directorios de evidencia previos; no se incorporan al repositorio.

Se mantienen C19, C26 y C39 como **PARTIAL**. Continúan pendientes para Fase 5.2 metadata/Open Graph, SEO técnico y local, contenido comercial por validar, fotografías oficiales y baseline de rendimiento. Los datos NAP empresariales y las validaciones de infraestructura no se inventan ni se certifican aquí. Fase 5.2 y 5.3 no se inician en este cierre; Fase 4 permanece CLOSED — CONDITIONAL PASS y Producción **NO-GO**.

## Fase 5.2.1 — contenido corporativo y combinación visual A+B

ADR-028 a ADR-031 mantienen su numeración consecutiva. El propietario aprobó la combinación A+B como concreción de ADR-029: Inicio y Nosotros usan composición tipográfica; las categorías usan ilustraciones geométricas decorativas; productos sin foto usan un motivo neutral; las sedes sin foto usan una composición informativa. Los recursos propios, el logo y las imágenes válidas administrables conservan su tratamiento. ADR-030 y ADR-031 están aprobados para implementación posterior, no se ejecutaron aquí.

La redacción neutral de Inicio y Nosotros y los textos comerciales de sedes preservan sus destinos, la selección explícita de sede, BranchLink, DirectContact, los mensajes de WhatsApp y el footer. Se retiraron afirmaciones estáticas de garantías, precios de fábrica, liderazgo, sostenibilidad, estándares o servicios no respaldados. Los textos descriptivos de productos/categorías persistidos y los valores reales de `site_content` no se leyeron, sobrescribieron ni limpiaron; no se ejecutó seed ni se accedió a la base empresarial.

La supresión de referencias está limitada a una lista exacta de 15 URLs previamente inventariadas en `public-image.ts`; no hay regla general por hostname. Las imágenes locales válidas y recursos admitidos por la política existente se preservan. Las seis claves de imágenes editables conservan su contrato y precedencia, con fallback vacío que activa el recurso visual local. La fixture sintética incorpora una categoría de triplay para que el build conozca ese slug antes de prerenderizar; no es una categoría empresarial nueva. Las fotografías estáticas de Open Graph y otras referencias exclusivas de metadata siguen pendientes de Fase 5.2.2. No se cambió JSON-LD, metadata, robots, sitemap, almacenamiento, el optimizador ni la política de origen.

F52-CONTENT-001 queda **PARTIAL**: el copy estático se corrigió localmente; contenido descriptivo persistido y metadata requieren revisión en etapas posteriores. F52-SEO-003 queda parcialmente resuelto para la presentación pública: referencias estáticas y fallbacks conocidos fueron sustituidos, mientras Open Graph y rastreo de imágenes siguen pendientes. Las referencias persistidas que no coinciden exactamente con el inventario no se clasifican automáticamente; requieren revisión editorial y del origen. Se necesita material fotográfico oficial con derechos confirmados antes de incorporarlo.

La regresión final registró 74 pruebas principales y 2 HTTP Origin (76/76). `git diff --check`, sintaxis de `tests/admin-e2e.mjs`, `tests/cart-browser.mjs` y `tests/fixtures.mjs`, TypeScript sin emisión y ESLint terminaron con código 0. Los smokes sintéticos false y true se registran por separado en la evidencia privada. El false emitió `F521_NEUTRAL_CORPORATE_COPY_OK`, `F521_PUBLIC_IMAGE_PRESENTATION_OK`, `F521_VALID_PRODUCT_IMAGE_PRESERVED_OK`, `F51_NOSOTROS_CONTACT_CHANNEL_OK`, `F51_EMPTY_CATALOG_OK`, `SEDE_HYDRATION_SCENARIOS_A_F_OK`, `JSONLD_ADVERSARIAL_SAFE_OK`, `CSP_NEGATIVE_CONTROLS_OK` y `ADMIN_E2E_PASS`, además de los marcadores aplicables de fuentes, red y optimización local/remota. No se requiere `AUTH_CSRF_REJECTED_OK` en el smoke false; su escenario de Auth.js corresponde al smoke true. Los rechazos Origin/CSRF y bloqueos CSP son verificaciones negativas esperadas.

La revisión visual generó 21 capturas PNG desde la implementación real con Chromium DPR 1, cuatro viewports para Inicio y Nosotros y cobertura móvil/escritorio de categorías, producto y sedes. Se validaron firmas, dimensiones y hashes; se inspeccionaron Home 320×568, Nosotros 390×844, Triplay 390×844, producto sin foto 390×844 y sede sin foto 390×844, además de Home en escritorio. El entorno usa SQLite y datos sintéticos; para el logo se copió al runtime temporal el recurso oficial ya versionado, sin cambiar el fixture ni el repositorio. No se incorporaron capturas al repo. La matriz no representa todos los dispositivos ni datos empresariales.

La evidencia de esta intervención —snapshot, diffs, comandos, logs, códigos de salida, capturas y manifiesto— permanece en `/tmp/sjt-f521-visual-final.3MjwOG/`. Las ejecuciones instrumentales fallidas (imports del supervisor, configuración de captura y aserción antigua de “Imagen no disponible”) se conservaron; la aserción se ajustó para comprobar el fallback decorativo y la categoría sintética solicitada. No se ocultaron ni contabilizaron como éxito.

La huella funcional acumulada del candidato es `e8306fee03cf19c8727799b237372bfae7efc93bae1fcca98036909082927931`, calculada con el inventario exacto de 31 rutas: las 23 rutas funcionales previas y ocho archivos nuevos para esta etapa (módulo de contenido editable, tres pruebas/fixtures y cuatro módulos de ilustración o filtrado de referencias). El inventario y hashes individuales están en el manifiesto privado `functional-fingerprint-final.json`; no se compara esta huella con la anterior de 23 rutas como si cubriera el mismo conjunto.

F5-ACC-01, F5-ACC-02, F5-ACC-03, F5-ACC-08 y F5-ACC-09 permanecen **PASS local** dentro de la cobertura declarada; F5-ACC-04 continúa **PARTIAL**, sin certificación WCAG completa ni lector de pantalla. F5-ACC-05 y F5-ACC-06 quedan para 5.2.2/5.2.3 y F5-ACC-07 para 5.2.4. C19, C26 y C39 siguen **PARTIAL**; React #418 no se declara resuelto. NAP, metadata/Open Graph, indexación, sitemap, datos estructurados y rastreo siguen pendientes. Fase 5.2.2–5.2.5 y 5.3 no se inician aquí; Producción permanece **NO-GO**.


## Fase 5.2.2 — SEO técnico, cierre condicionado (2026-12-18)

Se implementaron y verificaron localmente metadata por ruta, canonicals sobre el origen canónico HTTPS configurado, Open Graph/Twitter con el recurso gráfico corporativo local, robots y sitemap. El sitemap conserva revalidación de cinco minutos y una invalidación puntual posterior a la escritura confirmada de sede; una solicitud HTTP nueva refleja el estado persistido sin reiniciar el servidor. Las sedes operativas se incluyen; las próximas conservan ficha `noindex, follow` y se excluyen; las inactivas e inexistentes no se publican. `lastModified` solo se emite cuando hay un timestamp persistido pertinente. Robots permite rastrear imágenes públicas válidas sin alterar sus controles de entrega. ADR-030 y ADR-031 quedan implementados y verificados localmente; esto no acredita indexación ni rastreo externos.

El gate incluyó cuatro transiciones sintéticas de sede, restauración de fixtures, sitemap y metadata/robots, además de 74 pruebas principales, 2 HTTP Origin y smokes con `QUOTATIONS_ENABLED=false` y `true`. La suite reveló que el contrato instrumental de eliminaciones concurrentes contaba invalidaciones como si fueran éxitos: una eliminación de sede válida invalida `/sedes`, `/sitemap.xml` y `/` (tipo `layout`), mientras la eliminación duplicada se rechaza. Se actualizó únicamente `tests/usuarios.test.ts` para comprobar las tres rutas y tipos sin exigir orden; se conservaron las aserciones de un éxito, un rechazo, eliminación persistida, ADMIN activo e invalidaciones. La comparación A/B y la lectura independiente de SQLite no mostraron regresión productiva, doble escritura ni pérdida de autorización. Es una corrección de expectativa de prueba, no una reparación de condición de carrera.

La verificación definitiva registró tres ejecuciones focalizadas consecutivas de escenarios concurrentes de sede, contacto, red social y usuario, 76/76 pruebas, TypeScript, ESLint, sintaxis y `git diff --check` satisfactorios. Ambos smokes terminaron con código 0 y emitieron sus marcadores aplicables de transiciones, metadata/sitemap/robots, contacto, catálogo, copy e imágenes, hidratación, JSON-LD, CSP, CSRF, E2E, fuentes, guard de red y optimizador. Los resultados corresponden al entorno local sintético, no a bases empresariales ni producción.

| Criterio | Estado local | Alcance |
|---|---|---|
| F5-ACC-01 | PASS | Recorridos comerciales preservados en escenarios sintéticos. |
| F5-ACC-02 | PASS | CTA y canales comerciales existentes preservados. |
| F5-ACC-03 | PASS dentro de cobertura | Escenarios responsive acreditados; no es cobertura universal. |
| F5-ACC-04 | PARTIAL | Sin certificación WCAG completa ni evaluación con lector de pantalla. |
| F5-ACC-05 | PASS local | Metadata, canonical, robots y sitemap comprobados mediante HTTP/HTML sintéticos, incluidas transiciones de sede. |
| F5-ACC-06 | Pendiente | SEO local y confirmación de datos empresariales en Fase 5.2.3. |
| F5-ACC-07 | Pendiente | Baseline y optimización en Fase 5.2.4. |
| F5-ACC-08 | PASS local de regresión actual | Smokes y recorridos actuales pasaron; C26 y React #418 histórico siguen sin resolución causal. |
| F5-ACC-09 | PASS local | Controles aplicables preservados en regresión sintética; no es certificación productiva. |

F52-SEO-001 y F52-SEO-002 quedan resueltos localmente dentro del alcance probado. F52-SEO-003 queda parcialmente resuelto: Open Graph y rastreo de imágenes se verificaron, pero referencias estructuradas o persistidas que requieran revisión siguen pendientes. F52-CONTENT-001 permanece PARTIAL por contenido empresarial persistido pendiente. F52-LOCAL-001 permanece abierto; F52-PERF-001 y F52-PERF-002 conservan su clasificación original. C19, C26 y C39 continúan PARTIAL. Fase 5.2.3–5.2.5 y 5.3 no se inician; producción permanece NO-GO.


## Fase 5.2.3.1.2 — cierre local de Organization, Store y reflow (2026-12-18)

Se completó la corrección de Fase 5.2.3.1 autorizada. Organization conserva identidad estable basada en el origen canónico y logo local; Store se limita a sedes activas operativas, relaciona `parentOrganization` por `@id`, usa la URL canónica de la ficha para `@id`, conserva la dirección persistida como texto cuando no está vacía y omite teléfono, horarios estructurados y componentes geográficos no confirmados. Las referencias de imagen para Store se filtran mediante la política pública exacta ya existente. JSON-LD conserva el serializador seguro. Se preservó el modelo, las consultas comerciales, los contactos, el horario visible, el WhatsApp y las políticas SEO de Fase 5.2.2. Se retiró del footer la afirmación no confirmada en el cambio previo y se mantiene el texto neutral aprobado.

**F523-UX-001** identifica el desbordamiento preexistente del enlace de dirección de sede en el footer, activado por una dirección sintética válida con un token largo. La comparación A/B mostró 320/402 px de ancho de documento tanto en HEAD como en el candidato; sustituir temporalmente el texto redujo el ancho a 320 y restaurarlo recuperó 402. No fue una regresión de Organization, Store ni del copy neutral. La corrección localizada permite contraer el hijo flex (`min-w-0`) y dividir secuencias largas en el elemento de dirección (`overflow-wrap:anywhere`). La fixture adversarial no cambió; no se ocultó ni truncó contenido.

La verificación con build de producción, Chromium existente, SQLite sintética, fuentes sintéticas y DPR 1 cubrió Inicio en 320×568, 375×812, 390×844, 768×1024 y 1440×900, navegando de nuevo por ruta y viewport. `document.fonts.status` fue `loaded`; las cinco mediciones mostraron `scrollWidth` del documento igual a `clientWidth`, texto completo y `scrollWidth` de dirección igual a su ancho cliente. El viewport de 768 y 1440 tuvo 15 px de diferencia de scrollbar vertical, conservada en la medición. Se generaron cuatro capturas (320, 390, 768 y 1440) fuera del repositorio y se inspeccionaron visualmente 320, 390, 768 y 1440; los PNG se verificaron además por firma, dimensiones y SHA-256. Esto acredita únicamente los escenarios cubiertos, no toda la aplicación ni conformidad WCAG.

Las transiciones administrativas sintéticas próxima→operativa, operativa→próxima, operativa→inactiva e inactiva→operativa pasaron en ambos modos de cotizador, sin reiniciar el servidor. Lecturas SQLite independientes, ficha HTTP, metadata/canonical, sitemap y objetos JSON-LD coincidieron; las fixtures se restauraron a próxima. Se preservaron `F522_SEO_METADATA_SITEMAP_ROBOTS_OK`, los seis marcadores `F522_SITEMAP_*`, `JSONLD_ADVERSARIAL_SAFE_OK`, `ADMIN_E2E_PASS`, `AUTH_CSRF_REJECTED_OK` en el smoke aplicable, marcadores de imágenes, fuentes, guard de red y CSP. El nuevo `F523_FOOTER_LONG_ADDRESS_REFLOW_OK` se emitió después de las cinco aserciones de contenido y geometría. La suite terminó 81/81 (79 principales y 2 HTTP Origin); TypeScript y `git diff --check` pasaron; ESLint terminó sin errores y conservó cinco advertencias existentes. Ambos smokes sintéticos terminaron con código 0.

Los archivos funcionales afectados respecto del candidato inicial fueron `Footer.tsx`, `tests/admin-e2e.mjs` y `scripts/verify-phase1.py` (propagación opcional del directorio privado de capturas); el resto de las 40 rutas mantuvo sus bytes. Huella inicial: `10b2bba4bc547206c4302fcda9228d71d576ccccd1e3716399b55079cee19416`. Huella final de las mismas 40 rutas: `34b38f7da3e799e83b5cf1376f96ac537b651a4839947dbc96d1f2dc42883984`, método SHA-256 de filas ordenadas `<hash archivo> <ruta relativa>\n`. La matriz de 40 rutas y hashes queda en evidencia privada `/tmp/sjt-f52312/candidate-40-final-fingerprint.json`; no es un artefacto requerido para ejecutar la aplicación.

ADR-032 registra identificadores estables y relación Organization/Store; ADR-033 registra omisión conservadora de propiedades desconocidas; ADR-034 implementa la política de imágenes únicamente para Store y deja Product pendiente. F523-LOCAL-001, F523-LOCAL-002 (inferencia incorrecta), F523-LOCAL-005 y F523-UX-001 quedan resueltos localmente. F523-LOCAL-003 sigue PARTIAL (Product pendiente); F523-LOCAL-004 permanece abierto; F52-CONTENT-001 y F52-SEO-003 siguen PARTIAL. F52-LOCAL-001 permanece abierto hasta completar las etapas posteriores y validar datos empresariales.

| Criterio | Estado | Evidencia local |
|---|---|---|
| LOCAL-01 | PASS | Organization con identidad estable y propiedades respaldadas; prueba unitaria y HTML servido. |
| LOCAL-02 | PASS | Store enlaza `parentOrganization` con el `@id` canónico de Organization. |
| LOCAL-03 | PASS | Sede próxima accesible sin objeto Store; prueba de ficha y transición dinámica. |
| LOCAL-04 | PASS | Sede inactiva e inexistente responden 404 y no emiten Store. |
| LOCAL-05 | PASS | No se infiere localidad/región desde el nombre; address se conserva como texto. |
| LOCAL-06 | PASS | `telephone` ausente aunque la fixture tenga teléfono; WhatsApp no se reclasifica. |
| LOCAL-07 | PASS | Contactos compartidos y selección por sede conservados por las pruebas comerciales/E2E. |
| LOCAL-08 | PASS | Horario visible conservado; no se emiten horarios estructurados aunque exista texto sintético. |
| LOCAL-09 | PASS | Referencia exacta retirada excluida de Store; prueba de política e imagen. |
| LOCAL-10 | PASS | `areaServed` y demás propiedades empresariales desconocidas ausentes. |
| LOCAL-11 | PASS | JSON-LD parseable, texto adversarial preservado y no ejecutado; `JSONLD_ADVERSARIAL_SAFE_OK`. |
| LOCAL-12 | PASS | Canonical, robots, sitemap y estados ADR-030/ADR-031 preservados en transiciones HTTP. |
| LOCAL-13 | PASS | Suite y ambos smokes preservan recorridos comerciales, permisos y administración sintética. |
| LOCAL-14 | PASS | Manifiestos, esquema y cuatro archivos de migración protegidos conservan sus hashes. |
| LOCAL-15 | PASS | Copy neutral visible y capturas del footer sin solapamiento; no implica evaluación WCAG completa. |
| LOCAL-16 | PASS | Cuatro transiciones conciliadas entre SQLite, HTTP, canonical, sitemap y Store; fixture restaurada. |
| REFLOW-01 | PASS en cinco viewports | Texto íntegro, sin clipping ni overflow del documento; mediciones y cuatro capturas privadas. |
| F5-ACC-03 | PASS local previo, regresión focalizada satisfactoria | No amplía la cobertura histórica ni declara conformidad universal. |
| F5-ACC-04 | PARTIAL | Sin lector de pantalla ni evaluación exhaustiva. |
| F5-ACC-05 | PASS local preservado | Política técnica de Fase 5.2.2 no modificada. |
| F5-ACC-06 | PENDIENTE | Productos/datos locales y validación empresarial quedan para Fases 5.2.3.2–5.2.3.3. |
| F5-ACC-07 | PENDIENTE | Fase 5.2.4. |

C19, C26 y C39 permanecen PARTIAL; React #418 histórico no se declara resuelto. Dependencias nuevas: 0; migraciones nuevas: 0. No se consultó producción ni servicios externos; la indexación efectiva y la autenticidad de datos empresariales siguen pendientes. Fase 5.2.3.2 no se inicia y Producción permanece **NO-GO**. La evidencia privada de esta intervención está en `/tmp/sjt-f52312/`.


## Fase 5.2.3.2.1 — Product, imágenes y relaciones semánticas

Se implementó `productStructuredData` en `src/shared/lib/structured-data.ts` y se integró en la ficha pública. Usa la URL canónica más `#product`, texto público no vacío, categoría visible, imagen principal mediante `publicDisplayImage` y `PropertyValue` únicamente para atributos técnicos visibles y respaldados. Se omiten marca, fabricante, identificadores comerciales, organización relacionada, ofertas, precios, stock, reseñas y valoraciones. No hubo cambios de esquema, dependencias, consultas ni carga de galería. BreadcrumbList quedó preservado. ADR-035–ADR-037 documentan la política.

La cobertura añadida incluye pruebas unitarias del constructor y Chromium sobre tablón, triplay, imagen pública, referencias retiradas/inválidas, datos ausentes, parámetros/cookies de sede y contenido adversarial. La suite final pasó 86/86: 84 pruebas principales y 2 HTTP Origin. TypeScript pasó; ESLint terminó con 0 errores y 5 advertencias existentes. `git diff --check` y validación de sintaxis pasaron. Ambos smokes de producción sintética terminaron con código 0 (`QUOTATIONS_ENABLED=false` y `true`). Una ejecución inicial de smoke false se detuvo por una aserción instrumental que comparaba `visualViewport.width` con el viewport solicitado aun cuando las barras verticales reducían `clientWidth`; se conservó el log y se corrigió esa comparación a la geometría efectiva, sin relajar la aserción de overflow. La repetición controlada pasó.

Se observaron y parsearon bloques JSON-LD reales en Chromium. Los marcadores `F523_PRODUCT_CANONICAL_ID_OK`, `F523_PRODUCT_BUSINESS_FIELDS_OMITTED_OK`, `F523_PRODUCT_VISIBLE_PROPERTIES_OK`, `F523_PRODUCT_PUBLIC_IMAGE_POLICY_OK`, `F523_PRODUCT_BRANCH_INDEPENDENCE_OK`, `F523_PRODUCT_BREADCRUMB_CONSISTENCY_OK`, `F523_PRODUCT_NOT_FOUND_OK` y `F523_PRODUCT_JSONLD_ADVERSARIAL_OK` se emitieron tras sus comprobaciones. `F523_PRODUCT_RESPONSIVE_OK` pasó a 320, 390, 768 y 1440 px sin recorte ni overflow. También se preservaron los marcadores Organization/Store, las cuatro transiciones y los marcadores SEO históricos aplicables.

| Criterio | Estado | Evidencia |
|---|---|---|
| PROD-01 a PROD-16 | PASS local | Suite, pruebas del constructor, HTML real parseado por Chromium, identidad canónica, breadcrumbs, imágenes, adversarial, disponibilidad independiente de la elegibilidad, ambos smokes. |
| LOCAL-01 a LOCAL-16 | PASS preservado | Reutilizado desde Fase 5.2.3.1; smokes actuales volvieron a acreditar Organization, Store y sus transiciones. |
| REFLOW-01 | PASS preservado | `F523_FOOTER_LONG_ADDRESS_REFLOW_OK`; producto verificado en cuatro viewports. |
| F5-ACC-05 | PASS local preservado | Fase 5.2.2. |
| F5-ACC-06 | PENDIENTE | Requiere integración 5.2.3.3 y validación empresarial. |
| F5-ACC-07 | PENDIENTE | Fase 5.2.4. |

F523-LOCAL-003 queda resuelto localmente en el alcance de imágenes estructuradas de Product junto con Store; F523-LOCAL-004 queda resuelto localmente al omitir atribuciones de marca no respaldadas. F52-CONTENT-001 y F52-SEO-003 permanecen PARTIAL; F52-LOCAL-001 permanece abierto hasta aceptación integrada y revisión empresarial. C19, C26 y C39 permanecen PARTIAL; React #418 no se declara resuelto. No se accedió a datos reales ni servicios externos. Fase 5.2.3.3 y 5.2.4 no iniciadas; Producción continúa NO-GO. Dependencias nuevas: 0; migraciones nuevas: 0. Huella final verificada del inventario funcional histórico exacto de 40 rutas: `e542f59dbd57a9248b192fa48c5ab01f8da5169c914c65a37846e337af39f72d`. La discrepancia anterior `a8d23f14514cb39d9baa379858cd853ac7e3574dc889c5de35c3bc73811e8a20` se debió a serializar los separadores como los caracteres literales `\n` en vez de LF. Python reprodujo la huella histórica `34b38f7da3e799e83b5cf1376f96ac537b651a4839947dbc96d1f2dc42883984` desde los blobs Git de la revisión protegida; Python y Node crypto produjeron manifiestos actuales byte a byte idénticos, con 40 filas LF, sin CRLF ni escape literal. El inventario no cambió y no hubo modificaciones funcionales nuevas. Inventario y hashes individuales en `/tmp/sjt-f52321p-MW5tEh/final-40-fingerprint.json`. Evidencia privada adicional en `/tmp/sjt-f52321p-MW5tEh/`.

## Fase 5.2.3.3 — aceptación integrada de SEO local (2026-12-18)

La aceptación integrada se ejecutó sobre la huella funcional protegida de 40 rutas (`e542f59dbd57a9248b192fa48c5ab01f8da5169c914c65a37846e337af39f72d`), sin cambios de código, pruebas, fixtures ni esquema. TypeScript, ESLint (0 errores; 5 advertencias preexistentes), sintaxis aplicable, `git diff --check` y `yarn test` pasaron; la suite registró 86/86 (84 pruebas principales y 2 HTTP Origin). Los smokes de producción sintética con `QUOTATIONS_ENABLED=false` y `true` terminaron ambos con código 0. Las verificaciones dinámicas usaron SQLite y datos sintéticos, build de producción, guard de red, fuentes sintéticas y Chromium local. No se consultaron datos empresariales, infraestructura ni servicios externos.

Organization conserva su `@id` estable `https://madererasanjudastadeo.com/#organization`, el nombre comercial, la URL canónica y el logo local; omite propiedades empresariales no confirmadas. Store se emite solo para sedes activas operativas, refiere la identidad de Organization, usa la URL canónica de la ficha y conserva la dirección visible como texto cuando está disponible. Sedes próximas, inactivas e inexistentes no emiten Store. Product mantiene identidad canónica independiente de la sede, categoría y descripción visibles, imagen principal filtrada por la política pública y atributos técnicos visibles con unidades respaldadas; omite marca, fabricante, identificadores comerciales, ofertas, precios, stock, reseñas y valoraciones. Los objetos JSON-LD y breadcrumbs se parsearon en Chromium; sus valores se contrastaron con el contenido visible sintético. La serialización adversarial, CSP, política de imágenes y reflow permanecieron cubiertos.

La matriz HTTP de 16 recursos y las aserciones del E2E registraron Inicio, Nosotros, catálogo, categorías, productos, sedes, 404 y recursos de metadata. En esa ejecución aislada, el runner configuró deliberadamente `http://localhost:<puerto>` como origen canónico sintético; por ello las URLs localhost del HTML y sitemap no representan una configuración de producción. El E2E comprobó rechazo de `Host` y `X-Forwarded-Host` hostiles. El código limita la excepción HTTP a una raíz sintética privada verificada; fuera de ella, el origen de producción es `https://madererasanjudastadeo.com`. No se declara una verificación de DNS, TLS ni publicación en buscadores.

| Recurso representativo | HTTP | Canonical sintético | Robots | En sitemap | JSON-LD | Resultado local |
|---|---:|---|---|---|---|---|
| `/` | 200 | `http://localhost:<puerto>/` | index, follow | Sí | Organization | PASS |
| `/nosotros` | 200 | `http://localhost:<puerto>/nosotros` | index, follow | Sí | — | PASS |
| `/catalogo` | 307 | `/catalogo/maderas-en-tablones` (destino) | noindex, follow | No | — | PASS; redirección prevista |
| `/catalogo/maderas-en-tablones` | 200 | ruta canónica de categoría | index, follow | Sí | BreadcrumbList | PASS |
| `/catalogo/triplays-y-procesados` | 200 | ruta canónica de categoría | index, follow | Sí | BreadcrumbList | PASS |
| `/producto/sjt-test` | 200 | ruta canónica de producto | index, follow | Sí | Product, BreadcrumbList | PASS sintético |
| `/producto/triplay-test` | 200 | ruta canónica de producto | index, follow | Sí | Product, BreadcrumbList | PASS sintético |
| `/sedes` | 200 | `/sedes` | index, follow | Sí | — | PASS |
| `/sedes/sjt-test` (operativa) | 200 | ruta canónica de sede | index, follow | Sí | Store | PASS sintético |
| `/sedes/futura` (próxima) | 200 | ruta canónica de sede | noindex, follow | No | — | PASS sintético |
| `/sedes/oculta` (inactiva) | 404 | — | noindex | No | — | PASS sintético |
| `/sedes/no-existe-integrado` | 404 | — | noindex | No | — | PASS sintético |
| `/producto/no-existe-integrado` | 404 | — | noindex | No | — | PASS sintético |
| `/catalogo/no-existe-integrado` | 404 | — | noindex | No | — | PASS sintético |
| `/robots.txt` | 200 | no aplica | reglas comprobadas por E2E | no aplica | — | PASS |
| `/sitemap.xml` | 200 | origen canónico sintético | no aplica | documento sitemap | — | PASS |

Las cuatro transiciones administrativas de sede (próxima→operativa, operativa→próxima, operativa→inactiva e inactiva→operativa) volvieron a comprobar estado persistido, ficha, sitemap, metadata y presencia/ausencia de Store sin reiniciar ni esperar la expiración de caché; las fixtures se restauraron. Los seis marcadores `F522_SITEMAP_*`, los marcadores de Organization/Store/Product, `F523_FOOTER_LONG_ADDRESS_REFLOW_OK`, `JSONLD_ADVERSARIAL_SAFE_OK`, `CSP_NEGATIVE_CONTROLS_OK`, `ADMIN_E2E_PASS` y los marcadores aplicables de CSRF, imágenes, fuentes y guard de red aparecen en los logs de las ejecuciones satisfactorias. Los mensajes de Chromium sobre DBus/SODA/Vulkan son diagnósticos de entorno; no impidieron el E2E y los procesos finalizaron correctamente.

| Criterio integrado | Estado | Evidencia y límite |
|---|---|---|
| SEO-INT-01 — Organization | PASS | Identidad, propiedades permitidas y omisiones comprobadas en HTML parseado y E2E. |
| SEO-INT-02 — elegibilidad/identidad Store | PASS | Operativa con Store; próxima, inactiva e inexistente sin Store. |
| SEO-INT-03 — relación Store–Organization | PASS | `parentOrganization.@id` coincide con Organization. |
| SEO-INT-04 — identidad/elegibilidad Product | PASS | Canonical, `@id` y 404 sin marcado Product engañoso. |
| SEO-INT-05 — propiedades Product | PASS | Datos visibles estructurados; propiedades comerciales no respaldadas omitidas. |
| SEO-INT-06 — BreadcrumbList | PASS | Jerarquía, posiciones, nombres y URLs comprobados en categorías y productos. |
| SEO-INT-07 — contenido visible/JSON-LD | PASS sintético | Nombre, categoría, descripción, imagen y atributos contrastados en Chromium; no valida veracidad empresarial. |
| SEO-INT-08 — canonical/dominio | PASS local | Origen canónico configurado, independencia de headers hostiles y excepción local sintética documentada; no prueba DNS/TLS productivos. |
| SEO-INT-09 — robots/sitemap | PASS local | Robots, índices, elegibilidad, rutas privadas y cuatro transiciones verificadas localmente. |
| SEO-INT-10 — transiciones dinámicas | PASS sintético | Cuatro cambios mediante panel, lectura persistida independiente y respuesta HTTP posterior. |
| SEO-INT-11 — imágenes | PARTIAL | Política técnica y referencias retiradas/fallbacks comprobados; autenticidad y derechos de imágenes persistidas requieren validación. |
| SEO-INT-12 — NAP/trazabilidad | PARTIAL | Se preserva separación teléfono/WhatsApp y se omiten campos desconocidos; no se inspeccionó la base empresarial. |
| SEO-INT-13 — contenido comercial | PARTIAL | Copy estático neutral; descripciones y datos persistidos requieren revisión empresarial. |
| SEO-INT-14 — seguridad adversarial | PASS local | JSON-LD parseable, valores adversariales sin ejecución, CSP preservada. |
| SEO-INT-15 — regresiones/responsive | PASS local en escenarios | Suite, smokes, reflow de dirección y mediciones de producto aplicables; no es certificación universal. |
| SEO-INT-16 — integridad | PASS | 40 rutas, huella protegida, manifiestos, esquema, migraciones, referencias y árbol verificados. |

La documentación comercial confirma como referencias el nombre y origen canónicos, direcciones normalizadas propuestas y números de WhatsApp (Chiclayo y Talara comparten intencionalmente contacto). Esas referencias no certifican los registros persistidos. Razón social, RUC, teléfonos para llamadas, correo, redes definitivas, horarios especiales, coordenadas y fotografías oficiales siguen pendientes de confirmación. Por tanto **F5-ACC-06 queda PARTIAL: aceptación técnica local satisfactoria; validación empresarial pendiente**. F52-CONTENT-001 y F52-SEO-003 permanecen PARTIAL; F52-LOCAL-001 sigue abierto en su alcance empresarial residual. F523-LOCAL-003 y F523-LOCAL-004 permanecen resueltos localmente en sus alcances aprobados. C19, C26 y C39 permanecen PARTIAL; React #418 no se declara resuelto. F5-ACC-04 sigue PARTIAL y F5-ACC-07 pendiente. Fases 5.2.4 y 5.3 no se inician; Producción permanece **NO-GO**.

La huella de 40 rutas permanece `e542f59dbd57a9248b192fa48c5ab01f8da5169c914c65a37846e337af39f72d`; no se realizaron cambios funcionales ni se añadieron dependencias o migraciones. La matriz HTTP, inventario, hashes y logs de esta aceptación se conservan fuera del repositorio en `/tmp/sjt-f5233.d0JpOu/`.

## Fase 5.2.4.1.1 — Recuperación de gates y cierre de paginación (2026-12-19)

Se completó la implementación pendiente de paginación de categorías mediante Prisma en el servidor. Se preservaron las decisiones autorizadas: offset, 24 productos por página, orden principal existente con `id` como desempate, `page` estricto, primera página sin parámetro, 404 para entradas inválidas/fuera de rango, canonical propio por página y `noindex, follow` para filtros. Filtros y sede se conservan entre páginas y se restablece la página al cambiar cualquiera de ellos. No se añadieron dependencias, índices, migraciones ni cambios de esquema. ADR-038 a ADR-040 registran los contratos.

Los cinco archivos funcionales/de prueba existentes modificados fueron `scripts/verify-phase1.py`, `src/app/(public)/catalogo/[categorySlug]/page.tsx`, `src/catalogo/components/ProductFilters.tsx`, `src/sedes/components/SedeSelector.tsx` y `tests/admin-e2e.mjs`; se añadieron `src/catalogo/components/CatalogPagination.tsx`, `src/shared/lib/catalog-pagination.ts` y `tests/catalog-pagination.test.ts`. La prueba E2E ampliada usa filas sintéticas de preparación y realiza por interfaz ADMIN las mutaciones de producto; no modifica datos empresariales.

### Gates y resultados

La huella histórica se calculó con el manifiesto exacto de 40 rutas y blobs de HEAD `9ce368e579ee7ac02a9892d1800df59422e534d9`. La huella final cubre la unión deduplicada de esas rutas y los cambios funcionales/de prueba: 43 rutas. Python `hashlib` y Node `crypto` calcularon manifiestos byte a byte idénticos con hash individual binario, rutas ordenadas y LF real después de cada fila. Huella acumulada: `97fd0f9f2a2d540236b9db4ac6e11fc8cf0385335fe42dc97cf306e06f7ae860`. Cinco rutas históricas cambiaron legítimamente; 35 permanecieron idénticas y se añadieron tres rutas. Los documentos se excluyen de esta huella.

La validación HTTP de SQLite sintética comprobó exactamente 0, 1, 23, 24, 25, 48, 49 y 250 coincidencias. Para 250 resultados se recorrieron diez páginas de 24 y una página de 10, contrastadas con IDs ordenados mediante una lectura SQLite independiente; no hubo duplicados ni omisiones. Se observaron `count` y `findMany` dentro de una transacción con `skip`, `take=24` y orden `nombre,id`; las relaciones de disponibilidad se cargaron en lote. No se recuperó el catálogo completo para aplicar `slice`.

Las pruebas de concurrencia coordinadas mostraron que `BEGIN IMMEDIATE` mantiene coherentes las dos lecturas de cada petición y demora temporalmente la escritura concurrente hasta el commit. Se ensayaron inserción, eliminación, cambio de nombre/orden, eliminación del último producto y reducción de páginas. El coste observado del escritor fue aproximadamente 137–143 ms en este entorno sintético y bajo esa sincronización deliberada. Entre solicitudes distintas, offset puede desplazar resultados si el catálogo cambia; no se promete una instantánea estable durante toda la navegación.

El smoke de administración completó creación, edición de nombre, disponibilidad y categoría, y eliminación ADMIN, incluyendo transiciones 24→25→24 y 48→49→48 sin reiniciar el servidor. Un VENDEDOR no puede invocar la acción de eliminación (`requireRole("ADMIN")`), preservado por la cobertura existente de autorizaciones; la eliminación por UI de este escenario se ejercitó con ADMIN. Se verificaron recuentos SQLite, HTTP, páginas que aparecen/desaparecen y disponibilidad visible con sede sintética. Fixtures temporales restauradas.

| Coincidencias sintéticas | Páginas con productos | Última página | Fuera de rango |
|---:|---:|---:|---|
| 0 | 0 | Estado vacío HTTP 200 | página 2 HTTP 404 |
| 1 | 1 | 1 | 404 |
| 23 | 1 | 23 | 404 |
| 24 | 1 | 24 | 404 |
| 25 | 2 | 1 | 404 |
| 48 | 2 | 24 | 404 |
| 49 | 3 | 1 | 404 |
| 250 | 11 | 10 | 404 |

HTTP manual acreditó `page=1` como 308 interno preservando sede y sin bucle; `page=0`, negativo, decimal, cero inicial, parámetro repetido, entero extremo y páginas fuera de rango devuelven 404. Se cubrieron filtros, canonical, robots, host reenviado hostil, navegación de teclado, historial y reflow en seis anchos. Página paginada no agrega jerarquía a BreadcrumbList ni entra en sitemap. Los smokes `QUOTATIONS_ENABLED=false` y `true` finalizaron con código 0; ambos emitieron los 19 marcadores de paginación aplicables, incluidos `F524_DETERMINISTIC_ORDER_OK`, `F524_COMMERCIAL_AVAILABILITY_OK`, `F524_PAGINATION_SITEMAP_ROBOTS_OK`, `F524_PAGINATION_BREADCRUMB_OK`, `F524_PAGINATION_ADVERSARIAL_OK` y `F524_PAGINATION_ADMIN_MUTATIONS_OK`, además de `ADMIN_E2E_PASS`.

Una repetición intermedia falló en una nueva aserción instrumental de orden porque comparaba rutas desnudas de SQLite con enlaces HTTP que preservaban `?sede=sede-uno`. El log se conservó en `smoke-false-final2.log`; la diferencia fue únicamente el query de contexto, no el orden de productos. Se corrigió el comparador para cotejar la secuencia de rutas (`pathname`) y conservar la aserción completa de orden; ambas ejecuciones finales pasaron. No se relajó el contrato ni se cambiaron los datos.

### Benchmark A/B de producción sintética

Se comparó el HEAD protegido (A) con el candidato final de runtime (B), en copias separadas y builds de producción, con dependencias, fixtures sintéticas equivalentes, Chromium móvil 390×844 DPR 1, caché de navegador deshabilitada para estas navegaciones y sin throttling. Hubo 10 solicitudes HTTP y 5 navegaciones Chromium por variante y escala. Coincidencias de tablones: 10/50/250 en catálogos de 20/100/500 productos totales. Se conservaron todas las muestras, incluidas las colas lentas. HTTP TTFB y TTFB del navegador son mediciones distintas. Consultas por solicitud: A 11, B 14; las tres consultas adicionales de B corresponden al conteo y flujo de página y no son N+1. Duración SQL aislada no disponible.

| Total / coincidencias | Variante | Tarjetas | Consultas | TTFB HTTP mediana (mín–máx) | TTFB Chromium mediana | LCP mediana | Cuerpo HTTP mediano | Transferido mediano | DOM mediano |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 20 / 10 | A | 10 | 11 | 18.1 ms (16.4–33.2) | 21.9 ms | 96 ms | 115,400 B | 175,538 B | 728 |
| 20 / 10 | B | 10 | 14 | 22.2 ms (15.4–243.8) | 25.8 ms | 100 ms | 116,204 B | 176,045 B | 728 |
| 100 / 50 | A | 50 | 11 | 31.5 ms (24.3–51.1) | 37.6 ms | 136 ms | 368,375 B | 183,592 B | 2,769 |
| 100 / 50 | B | 24 | 14 | 24.1 ms (20.2–213.5) | 36.8 ms | 136 ms | 207,132 B | 179,380 B | 1,456 |
| 500 / 250 | A | 250 | 11 | 89.3 ms (81.3–121.8) | 97.1 ms | 276 ms | 1,632,086 B | 221,879 B | 12,950 |
| 500 / 250 | B | 24 | 14 | 25.8 ms (21.7–145.7) | 41.0 ms | 136 ms | 207,294 B | 179,434 B | 1,458 |

En 250 coincidencias, el cuerpo HTTP se redujo 87.3% y el DOM 88.7%; TTFB y LCP mejoraron en las medianas observadas y en la mayor parte del rango, sin afirmar rendimiento de campo. Con 10 coincidencias, B agregó 804 B al cuerpo mediano y tres consultas, con LCP mediano 4 ms mayor y DOM equivalente; el máximo HTTP atípicamente lento de 243.8 ms se conserva y eleva dispersión, por lo que no se acredita ausencia de toda regresión temporal en catálogo pequeño. Las cifras corresponden a laboratorio local sintético, no son presupuestos absolutos ni percentiles de usuarios reales. Las métricas, muestras completas y configuraciones están en `/tmp/sjt-f52411-1797740000/benchmark-summary.json` y archivos JSONL asociados.

### Matriz PAG-01 a PAG-24

| Criterio | Estado | Evidencia y limitación |
|---|---|---|
| PAG-01 — Integridad de la base protegida | PASS | HEAD, rama, referencias, seis worktrees, manifiestos y archivos protegidos verificados; índice inicial vacío. |
| PAG-02 — Validación estricta de `page` | PASS | Pruebas unitarias y HTTP: gramática decimal, repetidos, negativos, decimales, ceros iniciales y extremos. |
| PAG-03 — Normalización de `page=1` | PASS | HTTP sin seguimiento: 308, elimina `page`, preserva sede; destino interno. |
| PAG-04 — Protección de offsets excesivos | PASS | Enteros seguros y rango validado por count antes de findMany; no se ejecuta offset fuera de rango. |
| PAG-05 — Paginación real mediante Prisma | PASS | Consulta observada con `skip`, `take=24`, count compartido; no hay carga total seguida de slice. |
| PAG-06 — Límite de 24 productos | PASS | HTTP y SQLite para 25, 49 y 250 coincidencias. |
| PAG-07 — Orden determinista | PASS | Orden existente `nombre ASC`, desempate `id ASC`; nombres iguales en recorrido independiente. |
| PAG-08 — Coherencia count/findMany | PASS | Transacción de lectura coordinada; coherencia dentro de la petición, con espera breve de escritor. |
| PAG-09 — Cobertura sin duplicados ni omisiones | PASS | IDs esperados desde SQLite independiente frente a recorrido HTTP de 250 coincidencias. |
| PAG-10 — Vacío y última página | PASS | Ocho cantidades límite; vacío HTTP 200 y últimas páginas incompletas completas. |
| PAG-11 — 404 HTTP real | PASS | Invalidaciones y fuera de rango probados por HTTP sin seguimiento automático. |
| PAG-12 — Preservación de filtros | PASS | Enlaces conservan filtros válidos; cambio de filtro elimina página. |
| PAG-13 — Preservación/cambio de sede | PASS | Sede se conserva en navegación; cambio de sede vuelve a página inicial. |
| PAG-14 — Disponibilidad/contacto comercial | PASS | Disponibilidad NO_DISPONIBLE se actualiza y se refleja con sede; contactos existentes preservados. |
| PAG-15 — Navegación e historial | PASS | Chromium: navegación, ficha, atrás, recarga/URL directa e historial restauran página y filtros. |
| PAG-16 — Accesibilidad | PASS local focalizado | `nav` nombrado, enlaces, `aria-current`, teclado y foco visible; no es auditoría WCAG completa. |
| PAG-17 — Responsive/reflow | PASS local focalizado | 320, 375, 390, 768, 1024 y 1440 px sin overflow documental. |
| PAG-18 — Canonical propio | PASS | Canonical estable de categoría e incluye página válida; no deriva de Host/X-Forwarded-Host. |
| PAG-19 — Noindex de filtros | PASS | Variantes filtradas y paginadas usan `noindex, follow`; canonical normalizado. |
| PAG-20 — Sitemap/robots/descubrimiento | PASS | Smokes y marcadores históricos; páginas no se añaden al sitemap, enlaces siguen disponibles. |
| PAG-21 — BreadcrumbList/metadata | PASS | Breadcrumb conserva Inicio→Categoría; metadata de página comprobada. |
| PAG-22 — Cambios administrativos | PASS local | Creación, nombre, categoría, disponibilidad, eliminación ADMIN y bordes 24/25 y 48/49 sin reinicio; guard vendedor respaldado por pruebas de autorización existentes. |
| PAG-23 — Seguridad/regresiones | PASS local | Parámetros hostiles, host reenviado, suite y smokes históricos; no cambios de seguridad. |
| PAG-24 — Arquitectura/esquema/dependencias | PASS | Cero dependencias, migraciones, índices y cambios de esquema; cotizador sin refactor. |

`yarn test` pasó 90/90 (88 principales, 2 HTTP Origin). TypeScript, `node --check`, sintaxis Python, `git diff --check` y ESLint pasaron; ESLint mantiene 0 errores y las 5 advertencias preexistentes. Ambos smokes de producción sintética finalizaron con código 0. Se preservaron la suite histórica de 86 pruebas y los casos nuevos. Los errores de decodificación de fuentes sintéticas observados por Chromium son una limitación conocida del mock y no se tratan como métricas tipográficas reales.

No hubo cambios de dependencias, esquema, migraciones ni índices. Se conservaron las implementaciones Organization/Store/Product, los contratos SEO, reflow y seguridad anteriores; C19, C26 y C39 siguen PARTIAL, F5-ACC-04 y F5-ACC-06 siguen PARTIAL y F5-ACC-07 permanece pendiente de aceptación de rendimiento. Fase 5.2.4.2 no se inicia; Producción continúa **NO-GO**. Evidencia privada completa: `/tmp/sjt-f52411-1797740000/`.

## Fase 5.2.4.2.2 — Lectura consistente del catálogo paginado (2026-12-19)

Se incorporó en la ruta pública de categorías la lectura SQL parametrizada validada en C2. La sentencia conserva el total, los productos ordenados `nombre ASC, id ASC`, la página fija de 24 elementos, los datos de categoría y las disponibilidades de los productos seleccionados en un mismo snapshot SQLite. Se preservan los filtros existentes y el contrato de sede. Las relaciones del layout que no forman parte de la selección paginada quedan fuera de ese snapshot. No se modificaron las escrituras administrativas, el esquema, las migraciones, las dependencias, los índices ni la configuración de SQLite.

La lectura proyecta `typeof(destacado)` junto con el entero persistido. El adaptador recibe `unknown` y solo acepta clase SQLite `integer` y valor Prisma `bigint` 0/1; valores inválidos producen error de lectura, no valores predeterminados ni un catálogo vacío. Se añadió la validación unitaria y el smoke HTTP comprueba `destacado=2` con error 500 sanitizado y recuperación tras restaurar la fila sintética.

Archivos funcionales y de prueba modificados: `src/app/(public)/catalogo/[categorySlug]/page.tsx`, `src/shared/lib/catalog-pagination.ts`, `tests/catalog-pagination.test.ts` y `scripts/verify-phase1.py`. El runner de smoke ahora acredita las cardinalidades 0/1/23/24/25/48/49/250 por HTTP y, con cotizador desactivado, ejecuta la matriz aprobada de 420 solicitudes concurrentes sobre el build candidato: 30/90/150 peticiones en catálogo grande con concurrencia 1/3/5, y 150 peticiones en catálogo pequeño con concurrencia 5. Se observaron 420/420 respuestas HTTP 200 con 24 o 10 tarjetas según fixture; no se observaron P1008, P2028 ni SQLITE_BUSY en estos logs. El primer intento del nuevo contador del runner lanzó 240, no 420, solicitudes; falló su aserción instrumental y se conservó. El runner se corrigió a tres bloques de diez rondas por nivel y la repetición completa pasó.

### Verificación local y estado

TypeScript sin emisión: PASS. ESLint: cero errores y cinco advertencias preexistentes. `yarn test`: 91/91 (89 principales y 2 HTTP Origin), incluyendo una prueba nueva de decodificación booleana estricta. Smoke de producción sintética con `QUOTATIONS_ENABLED=false`: código 0; con `true`: código 0. Ambos comprobaron cardinalidades HTTP, booleano persistido inválido, controles de SEO y los smokes funcionales vigentes. El smoke `false` incluye la matriz de concurrencia del candidato. La suite y los smokes acreditan este candidato local; no acreditan capacidad de producción.

ADR-041 registra el alcance, consistencia, parametrización, validación runtime y riesgos de mantenimiento de la consulta. El inventario funcional conserva las 43 rutas existentes. Manifiestos independientes Python `hashlib` y Node `crypto`, con 43 filas y LF real, coinciden byte a byte; huella funcional actualizada: `7a0ec81d9502dfe8dbff5c538d4dc4e818657e9428c2e026ecde236b2f38b308`.

F524-DATA-001 queda corregido y acreditado localmente para la lectura de categoría. F524-CONC-001 cuenta con corrección implementada y 420 solicitudes exitosas en este ensayo acotado; permanece pendiente la reaceptación comparativa definitiva. PERF-ACC-11 conserva el FAIL histórico hasta dicha reaceptación; PERF-ACC-15 sigue PARTIAL y F5-ACC-07 permanece bloqueado. F5-ACC-04 y F5-ACC-06, C19, C26 y C39 conservan PARTIAL. La Fase 5.2.4.2.3 no se inicia. Rendimiento de campo y calibración productiva continúan pendientes. **Producción: NO-GO.** Evidencia nueva del candidato local: `/tmp/sjt-f5242113-20261219/evidence/`.


## Fase 5.2.4.2.3 — Reaceptación definitiva de rendimiento del catálogo paginado (2026-12-19)

La reaceptación se ejecutó contra dos exportaciones privadas independientes: A, commit `9ce368e579ee7ac02a9892d1800df59422e534d9`, catálogo anterior a la paginación; D, candidato funcional versionado `30e18ecc8b3c494622a9fefc429dd045c78f4bc5`, bajo HEAD documental `c84389ec0825de29810534bcd76f039d1ce8b047`. `origin/master` permaneció en `c1efa5a09556057f0e257c06a6cb15a3519bb277`. Los builds D se generaron por separado con `QUOTATIONS_ENABLED=false` y `true`; sus BUILD_ID fueron `CpYdZcEsLwChoKKtq_crj` y `G1UXX_8VbYxV-wlTYOdA9`; A `BYXeWwnLkzHGpQvoHCoq2`. Los manifiestos de dependencias de A y D coinciden con los protegidos (`package.json` `754babcc…2bf17`, `yarn.lock` `9a315b5b…6f4e`); Node v24.2.0, Yarn 1.22.22, Chromium 159.0.8154.6. El entorno fue WSL2/Linux, 4 CPU disponibles y 4.3 GiB de memoria total (aprox. 3.8 GiB disponibles al iniciar). No se instalaron dependencias ni se modificó el sistema.

Se recuperaron las bases deterministas aprobadas, con hashes idénticos entre A y D: 20 productos / 10 coincidencias (`333f1183…b72b406f`), 100 / 50 (`10f4bf21…0b0de56b5`) y 500 / 250 (`14428e4f…ea95821a`). La distribución de categorías, especies, espesores, destacados, imágenes y disponibilidades coincide; las fotografías fueron imágenes sintéticas locales y las fuentes se sirvieron mediante el mock local. Se verificó el hash antes de cada bloque. No se reutilizaron resultados de B como si fueran D.

### HTTP: 30 muestras por variante y escala

Se registraron cinco calentamientos separados por grupo y 30 muestras medidas por grupo (180 en total), con peticiones seriales, A/D en orden alternado entre escalas y `Accept-Encoding: identity`. `TTFB` es tiempo hasta recibir encabezados HTTP; el cuerpo es sin comprimir. No hubo errores de estado. Se conservaron las muestras individuales y estadísticas min/Q1/mediana/Q3/IQR/P90/P95/máx. Los percentiles usan interpolación lineal de rango `(n−1)p`; P95 de 30 muestras es descriptivo, no una estimación de producción.

| Total / coincidencias | Variante | HTTP | Tarjetas | TTFB mediana (min–máx) | IQR TTFB | Cuerpo mediano |
|---|---|---:|---:|---:|---:|---:|
| 20 / 10 | A | 30/30 200 | 10 | 13.89 ms (12.27–29.39) | 2.16 ms | 115,502 B |
| 20 / 10 | D | 30/30 200 | 10 | 14.56 ms (12.62–18.47) | 2.48 ms | 116,306 B |
| 100 / 50 | A | 30/30 200 | 50 | 25.23 ms (22.07–46.94) | 3.86 ms | 368,477 B |
| 100 / 50 | D | 30/30 200 | 24 | 17.83 ms (15.15–27.68) | 2.22 ms | 207,234 B |
| 500 / 250 | A | 30/30 200 | 250 | 80.00 ms (71.73–94.68) | 11.57 ms | 1,632,188 B |
| 500 / 250 | D | 30/30 200 | 24 | 17.30 ms (15.42–23.94) | 2.65 ms | 207,396 B |

Con 250 coincidencias, D redujo el cuerpo HTTP un **87.29 %** y el TTFB mediano un **78.38 %** frente a A. Con 10 coincidencias se mantuvieron las diez tarjetas; el cuerpo aumentó 804 B (0.70 %) y la mediana TTFB aumentó 0.67 ms. Sus rangos e IQR se solapan ampliamente; esto no constituye una regresión material reproducible.

### Chromium principal y perfiles complementarios

La matriz principal tuvo diez navegaciones por variante y escala, viewport 390×844, DPR 1, caché deshabilitada, sin throttling y resolución de red externa bloqueada. LCP y CLS se midieron directamente mediante `PerformanceObserver`; no son métricas de campo. La tabla presenta mediana y dispersión Q1–Q3 de diez muestras.

| Productos totales | A: LCP mediana (Q1–Q3) | D: LCP mediana (Q1–Q3) | A: DOM mediano / tarjetas | D: DOM mediano / tarjetas | CLS mediano A / D |
|---:|---:|---:|---:|---:|---:|
| 20 | 102 ms (93–122) | 104 ms (97–114) | 728 / 10 | 729 / 10 | 0 / 0 |
| 100 | 136 ms (132–139) | 124 ms (116–136) | 2,770 / 50 | 1,457 / 24 | 0 / 0 |
| 500 | 240 ms (222–275) | 126 ms (112–136) | 12,952 / 250 | 1,458 / 24 | 0 / 0 |

En 250 coincidencias, el DOM cayó **88.75 %** y la mediana LCP **47.5 %**. El catálogo pequeño mantuvo el contenido y no mostró regresión material de LCP o CLS. En la comparación principal, los bytes transferidos medianos (comprimidos por el navegador) fueron aproximadamente 234,064 B en A frente a 191,615 B en D para 250 coincidencias; los bytes decodificados fueron 2,128,685 B y 704,518 B, respectivamente. Los bytes decodificados no representan memoria del navegador.

El perfil móvil limitado emuló CPU 4×, latencia 150 ms, descarga 200 KiB/s y subida 96,000 B/s, con caché deshabilitada. Con 10 coincidencias, LCP mediano A/D fue 496/496 ms y CLS 0/0. Con 250, fue 952/524 ms y CLS 0/0. En escritorio 1440×900 y 250 coincidencias, LCP mediano A/D fue 312/188 ms; CLS mediano 0.0334/0. No se presentaron estos perfiles como dispositivos ni redes físicas.

Un control focalizado de consola en diez navegaciones D y diez A del escenario de 500 productos registró únicamente la respuesta 404 de `/favicon.ico` en la primera navegación de cada variante; el recurso no existe en ninguna exportación. No hubo diferencia A/D ni errores de JavaScript o hidratación en ese control. Este 404 es preexistente y ajeno a la consulta de paginación.

### Páginas posteriores, flags y recursos

D respondió diez veces cada URL base sin filtros: página 1 (200, 24 productos, canonical de categoría, `index, follow`), página 6 (200, 24, canonical propio con `page=6`, `index, follow`), página 11 (200, 10, canonical propio con `page=11`, `index, follow`) y página 12 (404 real, cero tarjetas, sin canonical y `noindex`). También se observaron páginas filtradas con canonical normalizado que conserva el filtro, excluye sede y usa `noindex, follow`. Los resultados filtrados están separados de las páginas base indexables.

Se midieron siete rutas con ambos flags y cinco navegaciones por ruta/flag (70 muestras válidas). La primera ejecución asignó por error la base de 500 productos a la etiqueta de categoría pequeña; se conservó y excluyó ese grupo de diez observaciones. Se repitió solo categoría de 10 coincidencias con la base de 20 productos y se formó el conjunto final de 70: cinco observaciones por cada ruta y flag, todas HTTP 200. La mediana de JavaScript transferido en la categoría de 10 fue 145,015 B (`false`) y 151,054 B (`true`); CSS 6,712 B en ambos. Para la categoría de 250, JS fue 145,015 / 151,054 B y CSS 6,712 B. Las demás rutas están detalladas en la evidencia privada.

Las referencias de laboratorio se cumplen en las rutas medidas: JavaScript móvil <150 kB con `false`, <160 kB con `true`, y CSS por ruta <8 kB, interpretados como bytes transferidos (no decodificados). Con `false`, la suite y los recorridos equivalentes preservan interfaz ausente, carrito no montado, sentinel y cero operaciones de almacenamiento. Con `true`, las pruebas de interacción C2 acreditaron añadir dos productos, modificar cantidad, paginar, cambiar filtro/sede, visitar ficha y regresar con IDs/cantidades conservados; la diferencia entre C2 y D es únicamente extraer el validador booleano a una función compartida, sin cambios en el cotizador. Los builds D independientes y sus siete rutas recibieron respuesta 200.

### Prisma, concurrencia y consistencia

La lectura paginada de D ejecuta un `$queryRaw` parametrizado (`Prisma.sql` / `Prisma.join`) que contiene total, productos de página, categoría y disponibilidades de los productos de esa página; las relaciones uno-a-muchos se agregan después del límite. El código no abre una transacción interactiva ni genera `BEGIN IMMEDIATE` para esa lectura. La instrumentación C2 se reutiliza por equivalencia de SQL y predicado; la única diferencia con C2 es la extracción de `storedSqliteBoolean`. No hay una consulta por tarjeta (N+1). Otras lecturas independientes de metadata y layout existen y no se describen como parte de ese único snapshot. No se midió una duración SQL exclusiva.

Se preserva la matriz definitiva anterior de 420/420 respuestas HTTP 200 sobre el candidato funcional `30e18ec` (marcador `F524_CANDIDATE_CONCURRENCY_420_OK`, evidencia del smoke `false`). Se añadieron 150 solicitudes con barreras de cinco: A-500 50/50, D-500 50/50 y D-20 50/50 HTTP 200; cero P1008, P2028, SQLITE_BUSY, timeouts o respuestas vacías falsas. Las latencias de esta tanda incluyen la espera de coordinación de cada barrera y no estiman latencia natural. No se interpreta esta concurrencia acotada como capacidad máxima productiva.

En una escritura abierta coordinada sobre D, el GET vio el estado anterior coherente (`destacado=0`, `DISPONIBLE`); después del commit vio `destacado=1`, `A_PEDIDO`. En una segunda fixture, una escritura abierta que reducía 25 coincidencias a 24 dejó la página 2 legible con un producto durante la escritura; tras el commit, la misma URL respondió HTTP 404. No se exige que una petición refleje una escritura posterior a su sentencia ni se promete estabilidad de offset entre peticiones independientes.

### Garantías preservadas y aceptación

La suite completa del candidato definitivo fue **91/91** (89 pruebas principales y 2 HTTP Origin), y ambos smokes de producción sintética (`false` y `true`) terminaron con código 0 en la fase de implementación. Se reutilizan por identidad exacta del código funcional versionado; no se volvieron a ejecutar en esta aceptación. Se verificaron sus registros y marcadores históricos, incluidos `F524_HTTP_CARDINALITIES_OK`, `F524_BOOLEAN_RUNTIME_OK` y `F524_CANDIDATE_CONCURRENCY_420_OK`, además de los 19 marcadores de paginación. No se atribuye la suite ni los smokes a un código diferente.

| Criterio | Estado actual | Evidencia y límite |
|---|---|---|
| PERF-ACC-01 — identidad de variantes y entorno | PASS | Exportaciones A/D, builds y dependencias identificados; WSL2 y recursos registrados. |
| PERF-ACC-02 — fixtures | PASS | Tres bases sintéticas byte-identificadas y cardinalidades verificadas. |
| PERF-ACC-03 — cobertura y límite | PASS | 24 tarjetas máximas; cobertura estática, cardinalidades y recorrido completo preservados. |
| PERF-ACC-04 — cuerpo HTTP | PASS | 30 muestras/grupo; reducción de 87.29 % a 250 coincidencias. |
| PERF-ACC-05 — DOM | PASS | 60 navegaciones; reducción mediana de 88.75 % a 250 coincidencias. |
| PERF-ACC-06 — TTFB | PASS local | Mejora de 78.38 % a 250; pequeño costo de 0.67 ms a 10 coincidencias sin regresión material. |
| PERF-ACC-07 — LCP y CLS | PASS local | Medición directa A/D; mejora de LCP en catálogo grande, CLS sin regresión. Sin valor de campo. |
| PERF-ACC-08 — catálogo pequeño | PASS | Diez productos preservados; diferencias de cuerpo, TTFB y LCP pequeñas frente a dispersión. |
| PERF-ACC-09 — operaciones Prisma | PASS dentro del alcance | Una sentencia paginada; traza C2 equivalente. Otras consultas de metadata/layout no se atribuyen a ella. |
| PERF-ACC-10 — N+1 | PASS | Relaciones agregadas por la sentencia limitada; sin consulta por tarjeta. |
| PERF-ACC-11 — concurrencia y consistencia | PASS local | 420 históricas más 150 comparativas sin error y dos intercalaciones coherentes. El FAIL histórico de B se conserva. |
| PERF-ACC-12 — feature flags | PASS local | 70 navegaciones válidas y controles funcionales del carrito preservados por equivalencia. |
| PERF-ACC-13 — referencias JS/CSS | PASS local | Medidas por ruta debajo de las referencias de laboratorio; no son límites productivos. |
| PERF-ACC-14 — perfiles complementarios | PASS | Perfil móvil limitado y escritorio completados con configuración registrada. |
| PERF-ACC-15 — regresiones funcionales y seguridad | PASS local | Suite 91/91 y smokes `false`/`true` reutilizados por identidad exacta; el 404 de favicon es común a A/D. No certifica seguridad productiva. |
| PERF-ACC-16 — integridad y trazabilidad | PASS | 43 rutas, huella y manifiestos independientes verificados. |

F524-CONC-001 queda **resuelto y reaceptado localmente dentro de los escenarios probados**; el fallo histórico de B (3 P1008 en 50 solicitudes a concurrencia 5) permanece en el registro y no se borra. F524-DATA-001 continúa corregido y acreditado localmente. F5-ACC-07 pasa a **PARTIAL: aceptación técnica local satisfactoria; baseline de campo, calibración en VPS, observabilidad y capacidad productiva pendientes**. No se declara PASS de campo, no se mide INP ni se consulta Core Web Vitals de usuarios. F5-ACC-04 y F5-ACC-06, C19, C26 y C39 siguen PARTIAL; React #418 no se declara resuelto.

La huella funcional de 43 rutas permanece `7a0ec81d9502dfe8dbff5c538d4dc4e818657e9428c2e026ecde236b2f38b308`; los manifiestos Python y Node tienen 43 filas LF y son idénticos byte a byte. Cambios funcionales: 0. Se actualiza únicamente este plan. La evidencia completa y muestras individuales están en `/tmp/sjt-f52423-20261219/` (directorio privado 0700). **Fase 5.2.4.2.3: COMPLETADA; Fases 5.2.4.2 y 5.2.4: CLOSED — CONDITIONAL PASS. Rendimiento local: PASS. Fase 5.2.5 y Fase 6 no iniciadas. Producción: NO-GO.**

## Fase 5.2.5 — aceptación integrada de UX, accesibilidad, SEO y rendimiento (2026-12-19)

### Integridad, contratos y evidencia

La base de aceptación es HEAD `89c53776ce9f27eb2fcdc209cd9fd15a543e96b8`, rama `estabilizacion/fase-5-ux-seo`; los commits relacionados son `30e18ecc8b3c494622a9fefc429dd045c78f4bc5` (C2 funcional), `c84389ec0825de29810534bcd76f039d1ce8b047` (documentación de implementación) y `89c53776ce9f27eb2fcdc209cd9fd15a543e96b8` (aceptación de rendimiento documental). `origin/master` sigue en `c1efa5a09556057f0e257c06a6cb15a3519bb277`. El árbol y el índice estaban limpios y había seis worktrees.

El inventario vigente contiene 43 rutas. Python `hashlib` y Node `crypto` calcularon SHA-256 binario por ruta ordenada; los manifiestos tienen 43 filas LF, no contienen CRLF y son idénticos byte a byte. La huella permanece `7a0ec81d9502dfe8dbff5c538d4dc4e818657e9428c2e026ecde236b2f38b308`. Los hashes de `package.json`, `yarn.lock`, `prisma/schema.prisma`, las tres migraciones y `migration_lock.toml` coinciden con la base protegida. No se accedió a SQLite empresarial.

Se recuperaron las definiciones F5-ACC originales y su evolución registrada, ADR-028–ADR-041, los contratos de alcance comercial, SEO local, datos estructurados, paginación y rendimiento, y evidencia de Fase 5.1 a 5.2.4.3. La suite, smokes y benchmark se preservan por identidad exacta del código funcional; no se volvieron a ejecutar en esta aceptación. Evidencia consultada: `/tmp/sjt-f52423-20261219/`, `/tmp/sjt-f5242113-20261219/evidence/`, `/tmp/sjt-f5233.d0JpOu/` y archivos de evidencia de Fase 5.1. Los manifiestos de esta revisión integrada están en `/tmp/sjt-f525-20261219/evidence/`.

### Superficies y recorridos integrados

Las rutas públicas presentes son `/`, `/nosotros`, `/catalogo`, categorías `/catalogo/[categorySlug]`, fichas `/producto/[productSlug]`, `/sedes` y `/sedes/[sedeSlug]`. La superficie administrativa incluye `/admin/login`, el panel `/admin` y módulos de productos, sedes, contactos, contenido, usuarios y redes; altas y ediciones usan rutas del mismo módulo y modales interceptados. Los permisos ADMIN/VENDEDOR se conservan según los controles existentes.

La evidencia sintética preservada cubre inicio–catálogo–categoría–ficha, categoría–filtros–paginación–ficha–historial, ficha–sede–contacto, sedes operativas/próximas/inactivas, disponibilidad disponible/a pedido/no disponible/sin registro, estado vacío recuperable, retorno y recarga, ambos flags del cotizador y navegación ADMIN/VENDEDOR. El E2E administrativo de ambos smokes emitió `ADMIN_E2E_PASS`; se recuperaron los recorridos del catálogo y el resumen de interacciones C2. No se ejecutó en esta fase una pasada nueva de los doce recorridos agrupados: la cobertura se conserva por sus pruebas y logs anteriores, con el alcance de datos sintéticos que allí se documenta.

| Superficie/contrato | Estado integrado | Evidencia y límite |
|---|---|---|
| Recorridos comerciales y contexto de sede | PASS local en escenarios acreditados | E2E y transiciones sintéticas; no valida registros empresariales. |
| Filtros, paginación, ficha e historial | PASS local | Suite PAG y navegación Chromium; URL es la fuente de verdad de página. |
| Disponibilidad y contacto | PASS local sintético | Estados explícitos y ausencia de registro diferenciados; no se infieren datos empresariales. |
| Catálogo vacío y rutas inexistentes | PASS local | Vacío válido recuperable; página fuera de rango y recursos inexistentes dan 404 conforme al contrato. |
| Cotizador false/true | PASS local sintético | C2 acredita sentinel/cero operaciones cuando false y productos/cantidades al paginar y cambiar contexto cuando true. COT-001–011 siguen abiertos; true no se autoriza para producción. |
| Administración ADMIN/VENDEDOR | PASS local dentro de E2E y suite | `ADMIN_E2E_PASS`, creación/edición permitidas, rechazo de eliminación al vendedor y controles de módulos; no es validación productiva. |

### Responsive, accesibilidad y contenido

Se preserva la revisión anterior de 320×568, 375×812, 390×844, 768×1024, 1024×768 y 1440×900 en las rutas/estados indicados por sus informes. La evidencia de Fase 5.1 incluye capturas y mediciones focalizadas de inicio, administración de contenido y dirección larga; PAG verificó paginación y reflow en sus seis anchos. Esto no constituye una pasada de todas las superficies por todos los viewports. No se introdujo CSS ni se volvió a ocultar contenido.

La evidencia de teclado/foco, skip link, filtros, `aria-current`, navegación nombrada, controles administrativos y diálogos es focalizada. No se instaló axe/Lighthouse y no se documenta una sesión con lector de pantalla. La inspección no cubre exhaustivamente WCAG 2.2 A/AA, fondos/estados ni tecnologías de asistencia; por ello F5-ACC-04 se mantiene PARTIAL y no se certifica conformidad WCAG completa. El copy versionado es neutral y las representaciones geométricas no se presentan como fotografías. Contenido persistido, autenticidad y derechos de fotografías siguen sujetos a revisión empresarial; no se validó una base real.

### SEO, datos estructurados y rendimiento preservados

Los contratos de ADR-030–ADR-041 permanecen intactos. Las verificaciones HTTP sintéticas acreditan metadata/canonical sobre `https://madererasanjudastadeo.com`, independencia de Host y X-Forwarded-Host, robots, sitemap, estados de sede, páginas paginadas, filtros noindex, BreadcrumbList y Product/Store/Organization con omisiones conservadoras. Páginas válidas paginadas tienen canonical propio; `page=1` se normaliza; filtros usan `noindex, follow`; sedes no contaminan canonical y no se agregan combinaciones paginadas/filtradas al sitemap. El JSON-LD adversarial no ejecuta scripts. Esto acredita política técnica local, no indexación, elegibilidad de resultados enriquecidos ni datos empresariales reales.

Se preservan de Fase 5.2.4.2.3 las 180 muestras HTTP, 60 navegaciones Chromium, perfiles complementarios, 150 solicitudes comparativas y la matriz de 420 solicitudes del candidato definitivo. En 250 coincidencias sintéticas se registraron reducciones de cuerpo HTTP del 87.29 %, DOM del 88.75 % y TTFB mediano del 78.38 %; LCP mediano bajó 47.5 % y CLS no mostró regresión. A 10 coincidencias se conservaron diez tarjetas, con el coste pequeño documentado. Las referencias de laboratorio observadas fueron JS 145,015 B false / 151,054 B true y CSS 6,712 B; no son presupuestos productivos. Rendimiento local PASS; campo, VPS, capacidad y observabilidad siguen pendientes.

El 404 de `/favicon.ico` observado en el benchmark se comprobó contra `public/`: no existe favicon allí ni se encontró otro recurso con ese nombre. Es una ausencia preexistente, común a A y D, y queda como mejora no bloqueante; no se modificó en esta fase.

### Matrices de aceptación integradas

| Criterio original | Estado | Evidencia preservada/nueva | Límite o condición pendiente |
|---|---|---|---|
| F5-ACC-01 — recorrido comercial | PASS local | E2E y recorridos comerciales sintéticos. | No acredita datos empresariales reales. |
| F5-ACC-02 — acciones comerciales reales | PASS local | Contacto y navegación existentes; no se envían mensajes. | No se abrió WhatsApp ni se simuló entrega. |
| F5-ACC-03 — responsive/reflow | PASS en cobertura evaluada | Viewports históricos, capturas y reflow de paginación/dirección. | No todas las rutas × estados × viewports ni dispositivos físicos. |
| F5-ACC-04 — accesibilidad esencial | PARTIAL | Teclado, foco, nombres y controles focalizados. | Sin lector de pantalla ni evaluación exhaustiva WCAG 2.2. |
| F5-ACC-05 — SEO técnico | PASS local | HTTP, metadata, canonical, robots, sitemap, datos estructurados y paginación. | Rastreo/indexación externa y DNS/TLS productivos no probados. |
| F5-ACC-06 — SEO local | PARTIAL | Política de sede y datos estructurados neutral técnicamente comprobados. | NAP, horarios, teléfonos, redes, contenido y fotografías requieren confirmación empresarial. |
| F5-ACC-07 — rendimiento | PARTIAL | Aceptación sintética local y comparación A/D acreditadas. | Campo, VPS, red real, capacidad y observabilidad pendientes. |
| F5-ACC-08 — hidratación/regresiones actuales | PASS local en cobertura | Suite y smokes del candidato; sin nuevo error atribuido a esta fase. | C26/React #418 histórico conserva causa desconocida; no se declara resuelto. |
| F5-ACC-09 — preservación de seguridad | PASS local en cobertura | Suite, smokes, controles HTTP y datos sintéticos. | No equivale a certificación productiva ni reemplaza Fase 6/7. |

| Matriz complementaria | Estado | Evidencia resumida / limitación |
|---|---|---|
| UXSEO-INT-01 Integridad y contratos históricos | PASS | 43 rutas, huella, seis worktrees, commits y contratos recuperados. |
| UXSEO-INT-02 Recorridos comerciales | PASS local en cobertura | Recorridos preservados en E2E/smokes; no se repitieron doce journeys nuevos. |
| UXSEO-INT-03 Sede y disponibilidad | PASS local sintético | Estados, selección explícita, contactos y transiciones probados. |
| UXSEO-INT-04 Responsive y reflow | PASS en cobertura, no universal | Viewports y superficies concretas; cobertura cruzada incompleta. |
| UXSEO-INT-05 Teclado y foco | PASS local focalizado | Navegación, foco y controles de paginación/admin. |
| UXSEO-INT-06 Accesibilidad de tareas esenciales | PARTIAL | Sin tecnología de asistencia ni evaluación exhaustiva. |
| UXSEO-INT-07 Contenido e identidad visual | PARTIAL | Copy estático neutral; contenido persistido, autenticidad y derechos pendientes. |
| UXSEO-INT-08 Metadata y canonical | PASS local | Canonical fijo, metadata y host adversarial. |
| UXSEO-INT-09 Indexación y sitemap | PASS local | Robots, elegibilidad, páginas y exclusiones verificadas; indexación externa pendiente. |
| UXSEO-INT-10 SEO local | PARTIAL | Implementación técnica acreditada; validación de empresa/NAP pendiente. |
| UXSEO-INT-11 Datos estructurados de producto | PASS local sintético | Solo hechos visibles y respaldados, sin precio/stock/rating inventados; autenticidad no verificada. |
| UXSEO-INT-12 Paginación y filtros | PASS local | Suite PAG y benchmark del candidato. |
| UXSEO-INT-13 Rendimiento local | PASS | PERF-ACC 16/16 en laboratorio; no es rendimiento de campo. |
| UXSEO-INT-14 Cotizador false/true | PASS local sintético | Interacción y almacenamiento acreditados; cotizador true no autorizado a producción. |
| UXSEO-INT-15 Administración y roles | PASS local en cobertura | E2E ADMIN/VENDEDOR y pruebas versionadas. |
| UXSEO-INT-16 Seguridad y regresiones | PASS local en cobertura | Suite y smokes preservados; C19/C26/C39 retienen sus límites. |
| UXSEO-INT-17 Pendientes comerciales/productivos | PARTIAL | Lista y fase de tratamiento mantienen abiertos los pendientes. |
| UXSEO-INT-18 Integridad y trazabilidad | PASS | Manifiestos Python/Node idénticos y árbol limpio al inicio. |

### Hallazgos y pendientes residuales

| Hallazgo | Estado/impacto actual | Tratamiento y condición de cierre |
|---|---|---|
| F5-ACC-04 | PARTIAL; cobertura de asistencia incompleta. | Fase 7: evaluación con tecnologías de asistencia y estados restantes. |
| F5-ACC-06 / F52-LOCAL-001 / F52-CONTENT-001 | PARTIAL; datos comerciales reales no validados. | Confirmación empresarial autorizada de NAP, canales, horarios, copy, fotos y derechos. |
| F5-ACC-07 | PARTIAL; rendimiento local PASS. | Fase 6/7: línea base de campo, VPS, capacidad y observabilidad. |
| C19 | PARTIAL; certificación empresarial pendiente. | Fase 6 con fuentes y registros autorizados. |
| C26 | PARTIAL; React #418 histórico sin causa atribuida. | Mantener seguimiento; no declarar resuelto sin evidencia causal. |
| C39 | PARTIAL; logs internos de framework/dependencias fuera del presupuesto. | Fase 6: retención, rotación y límites operativos. |
| F52-SEO-003 | PARTIAL; datos referenciales/persistidos requieren revisión. | Revisión editorial y del origen de registros; sin inferir errores por aproximación. |
| F3-MIG-001 | Pendiente de infraestructura/datos. | Ensayo de migración sobre copia empresarial autorizada y reconciliación. |
| F3-DATA001 | Pendiente comercial. | Confirmar datos pendientes e incorporar con autorización. |
| F3-DATA002 | Definición histórica no localizada en documentos recuperados. | No se le atribuye estado ni cierre; recuperar su fuente antes de reclasificar. |
| F3-FS-001 | Riesgo residual de archivo/SQLite. | Procedimiento de ventana sin escrituras, recuperación y tratamiento de huérfanos. |
| F3-CACHE001 | Limitación de pestañas ya abiertas tras cambio. | Nueva consulta refleja datos actualizados; no se trata como invalidación global de pestañas. |
| F3-QA002 | Cobertura de navegador limitada a Chromium. | Otros navegadores/plataformas en aceptación futura si se requieren. |
| COT-001 a COT-011 | Abiertos; exposición reducida por cotizador desactivado. | No activar cotizador en producción hasta resolverlos en alcance autorizado. |
| `/favicon.ico` | 404 preexistente; no se halló recurso en `public/`. | Mejora no bloqueante; fuera de esta fase. |
| Infraestructura, backup y recuperación | Pendientes productivos. | Fase 6: proxy/TLS/HSTS, VPS, instalación desde caché vacía, backup/restore y operación. |

La aceptación integrada no encontró un bloqueo funcional local nuevo dentro de la evidencia revisada. Se recomienda **iniciar Fase 5.3** con alcance aprobado y conservar los PARTIAL anteriores; esta recomendación no cierra Fase 5 ni inicia Fase 5.3/Fase 6. Fase 5.2.5 queda **COMPLETADA — CONDITIONAL PASS**. F5-ACC-04, F5-ACC-06 y F5-ACC-07 permanecen PARTIAL; C19, C26 y C39 permanecen PARTIAL; React #418 no se declara resuelto. Cambios funcionales: 0. Huella funcional: `7a0ec81d9502dfe8dbff5c538d4dc4e818657e9428c2e026ecde236b2f38b308`. Fase 5.3: recomendada, no iniciada. Fase 6: no iniciada. **Producción: NO-GO.**

## Fase 5.3 — cierre formal de UX, SEO y rendimiento (2026-12-19)

### Integridad y contratos reconciliados

La base autorizada es HEAD `7fb4a55671bc74aea3308b089ab2396c9219f21d`, rama `estabilizacion/fase-5-ux-seo`; `origin/master` permanece `c1efa5a09556057f0e257c06a6cb15a3519bb277`. Los identificadores abreviados se resolvieron como C2 funcional `30e18ecc8b3c494622a9fefc429dd045c78f4bc5`, documentación de implementación `c84389ec0825de29810534bcd76f039d1ce8b047` y aceptación de rendimiento `89c53776ce9f27eb2fcdc209cd9fd15a543e96b8`. El commit de esta fase se registra abajo. Inicialmente, árbol e índice limpios, seis worktrees y sin procesos de aplicación/navegador propios.

Se verificaron los hashes protegidos de `package.json`, `yarn.lock`, `prisma/schema.prisma`, tres migraciones SQL y `migration_lock.toml`. Python `hashlib` y Node `crypto` recomputaron el inventario de 43 rutas; sus manifiestos contienen 43 filas y 43 LF reales, sin CRLF, y coinciden byte a byte. Huella: `7a0ec81d9502dfe8dbff5c538d4dc4e818657e9428c2e026ecde236b2f38b308`. Identidades, manifiestos y resultados de la revisión están en `/tmp/sjt-fase53-20261219/` (0700).

Fuentes de contrato recuperadas: `STABILIZATION_PLAN.md` (Fase 5.1, 5.2.1–5.2.5, matrices SEO-INT/LOCAL/PROD/PAG/PERF-ACC/UXSEO-INT), `DECISIONS.md` (ADR-028–ADR-041), `SCOPE_V1.md`, `COMMERCIAL_DATA.md`, `ENVIRONMENT.md`, `ABUSE_PROTECTION.md` e `IMAGE_SECURITY.md`. F5-ACC-01–09 y UXSEO-INT-01–18 se consignan en las tablas siguientes. REC-01–12 se recuperan de la autorización de Fase 5.2.5 de esta conversación; no se localizó una matriz REC anterior versionada separada. No se inventaron criterios de SEO-INT, LOCAL, PROD, PAG ni PERF-ACC: sus definiciones y evidencias originales permanecen en las secciones de cierre referenciadas de este plan. ADR-028–041 corresponden a las políticas y la implementación vigentes; no se encontró contradicción que requiera reabrirlos.

### Matriz de recorridos REC

Los recorridos siguientes se acreditan por E2E, pruebas de contrato y logs sintéticos anteriores. No se ejecutó una nueva corrida agrupada de los doce; las celdas distinguen evidencia completa/combinada y preservan límites.

| ID y contrato original | Estado | Evidencia e identidad | Limitación |
|---|---|---|---|
| REC-01 Inicio → catálogo → categoría → producto | PASS local, evidencia compuesta | E2E público, enlaces del inicio y pruebas HTTP/Chromium de categoría y ficha sobre el candidato funcional. | No hay nueva corrida agrupada del camino completo. |
| REC-02 Producto → características → selección de sede → contacto | PASS local sintético, evidencia compuesta | Ficha/metadata, disponibilidad por sede, selector y CTA comercial cubiertos por E2E y pruebas comerciales. | Se verificó destino; no se abrió WhatsApp ni se envió mensaje. |
| REC-03 Categoría → filtros → paginación → ficha → retorno | PASS local | PAG-12/15, interacción C2 con paginación, contexto e historial; identidad del código funcional preservada. | Fixture sintética. |
| REC-04 Inicio → sedes → sede operativa → contacto | PASS local sintético, evidencia compuesta | Inicio, índice/ficha de sede, elegibilidad Store, asociación y CTA verificadas en smokes/SEO E2E. | Contactos sintéticos; sin entrega externa. |
| REC-05 Nosotros → selección de sede → contacto | PASS local sintético | Fase 5.1 comprobó CTA contextual y selección explícita con canal relacionado. | No se valida el registro empresarial. |
| REC-06 Producto sin disponibilidad registrada | PASS local sintético | Contrato comercial/test distingue `SIN_REGISTRO` de estado no disponible; copy “Disponibilidad por confirmar”. | Sin datos persistidos empresariales. |
| REC-07 Producto a pedido | PASS local sintético | Smoke verifica `A_PEDIDO` y texto “Disponible bajo pedido”. | No constituye inventario físico. |
| REC-08 Producto no disponible en una sede | PASS local sintético | E2E, actualización administrativa y respuesta pública verifican “No disponible en esta sede”. | Fixture de sede sintética. |
| REC-09 Catálogo vacío y recuperación por navegación | PASS local | PAG-10/cardinalidades y UX de estado vacío con enlace de recuperación. | No se modifica el estado real del catálogo. |
| REC-10 Sede próxima e inexistente | PASS local sintético | Próxima: 200, `noindex, follow`, sin Store; inexistente/inactiva: 404. | Estado local de fixtures. |
| REC-11 Historial y recarga | PASS local | PAG-15 comprueba URL directa, recarga, navegación atrás y conservación de filtros/contexto. | Restauración exacta del scroll sigue dependiente del navegador. |
| REC-12 Contacto con cotizador apagado | PASS local sintético | Smoke false/C2 comprueba CTA comercial, carrito no montado, sentinel preservado y cero operaciones de almacenamiento. | No habilita cotizador true en producción. |

### Consolidación de UX, accesibilidad y SEO

La superficie verificada se mantiene en rutas reales: Inicio, Nosotros, catálogo/índice, categorías de tablones y triplay, paginación, fichas, índice y fichas de sedes, login y módulos administrativos de productos, sedes, contactos, contenido, usuarios y redes. `ADMIN_E2E_PASS` aparece en ambos smokes definitivos; sus pruebas ejercitan ADMIN y VENDEDOR, creación/edición autorizadas y restricciones del vendedor. No se amplían permisos. Los recorridos de contactos no navegan fuera del servidor sintético.

Responsive/reflow preserva los viewports históricos 320×568, 375×812, 390×844, 768×1024, 1024×768 y 1440×900 para las rutas y estados que los informes identifican. No equivale a cobertura de todas las combinaciones. La accesibilidad preserva skip link, teclado/foco, nombres, etiquetas y navegación de paginación/modales dentro de la cobertura documentada. No existe evaluación suficiente con lector de pantalla ni auditoría WCAG 2.2 completa. No se encontró evidencia de que una tarea esencial sea imposible por teclado; el límite pendiente es de cobertura y asistencia, no se convierte en PASS de conformidad.

SEO-INT-01–16, LOCAL-01–16 y PROD-01–16 conservan los estados/evidencias documentados en las matrices originales de este plan: Organization, Store, Product, BreadcrumbList, elegibilidad, canonical, robots, sitemap, transiciones, seguridad JSON-LD e integridad son PASS local en sus escenarios; SEO-INT-11–13, F5-ACC-06 y contenido/NAP conservan PARTIAL por autenticidad, derechos y validación empresarial. Canonical permanece `https://madererasanjudastadeo.com`; no se deriva de Host/X-Forwarded-Host. No se consultaron buscadores ni datos empresariales. No se garantiza resultado enriquecido ni indexación externa.

### Rendimiento, contrato comercial y seguridad

La matriz definitiva PERF-ACC es 16/16 PASS local, con los límites ya documentados. A 250 coincidencias sintéticas, D frente a A redujo cuerpo HTTP 87.29 %, DOM 88.75 %, TTFB mediano 78.38 % y LCP mediano 47.5 %; CLS mediano 0 y máximo de 24 tarjetas. Con diez coincidencias se preservaron diez tarjetas y se documentó el coste adicional no material. La concurrencia incluye **420/420** solicitudes del smoke de implementación y, por separado, **150** de reaceptación comparativa: 50 A-500, 50 D-500 y 50 D-20, todas 200. No se atribuyen las 150 a D. Consistencia dentro de la sentencia y ausencia de N+1 se preservan en los escenarios aprobados; no se promete estabilidad de offset entre peticiones bajo escrituras. F524-CONC-001 queda resuelto localmente en ese alcance; F524-DATA-001 permanece corregido localmente.

El contrato comercial v1.0 permanece sin cambios: cotizador apagado por defecto, contacto por sede, selección explícita, estados basados en registros, ningún precio/inventario/contacto ficticio, ningún envío automático y SQLite. Chiclayo y Talara conservan contacto compartido aprobado. El cotizador `true` se conserva en pruebas sintéticas, pero COT-001–011 siguen abiertos y no se autoriza activarlo en producción. Las garantías históricas de autenticación, autorización, sesiones, último ADMIN, rate limiting, Origin/CSRF, CSP, imágenes, límites, errores sanitizados y SQL parametrizado se preservan por suite/smokes/identidad; C19/C26/C39 conservan sus límites.

Suite 91/91 (89 principales y dos HTTP Origin) y smokes false/true código 0 se recuperaron con logs y correspondencia del código funcional `30e18ec`/huella de 43 rutas. Los marcadores `ADMIN_E2E_PASS`, los 19 marcadores de paginación y `F524_HTTP_CARDINALITIES_OK`, `F524_BOOLEAN_RUNTIME_OK`, `F524_CANDIDATE_CONCURRENCY_420_OK` se verificaron en sus logs aplicables. Se preservan por identidad; no se declaran como ejecuciones nuevas de Fase 5.3.

### F3-DATA002 y favicon

La búsqueda focalizada de F3-DATA002 inspeccionó `STABILIZATION_PLAN.md`, `COMMERCIAL_DATA.md`, `DECISIONS.md`, historial Git de documentos y evidencia privada recuperada. El `git log -S` no encontró una definición primaria anterior recuperable; `COMMERCIAL_DATA.md` sí enumera como pendientes teléfonos de llamada, correo comercial, redes, horarios especiales, coordenadas, fotos oficiales/derechos y verificación de direcciones, pero no los atribuye formalmente a F3-DATA002. Por tanto se registra **limitación de trazabilidad**, no una definición ni un estado inventados. Las obligaciones comerciales permanecen bajo F3-DATA001/F5-ACC-06/F52-LOCAL-001 y la referencia comercial.

El recurso `/favicon.ico` devolvió 404 en A y D. `public/` contiene logos e imagen Open Graph, pero no favicon; no hay metadata `icons` explícita en `src`. No se encontró alternativa válida. No afecta al flujo de compra/consulta y no es regresión de D. Se clasifica **mejora no bloqueante**, recomendada antes del lanzamiento público mediante un recurso aprobado; no se cambia en este cierre.

### Registro consolidado de riesgos residuales

| ID | Definición y estado sustentado | Clase/impacto | Responsable propuesto, fase y cierre verificable |
|---|---|---|---|
| F0-ENV-003 | `tsx` es devDependency y el respaldo puede no tener ejecutor en instalación productiva; OPEN. | Preparación/backup; puede impedir respaldo operativo. | Plataforma, Fase 6: elegir entorno separado/compilación/dependencia y probar instalación objetivo. |
| DEP-007 | Instalación offline con caché y lockfile frozen comprobada; descarga desde caché vacía/hosting no verificados. | Riesgo de reproducibilidad, no regresión funcional. | Plataforma, Fase 6: instalación limpia en plataforma objetivo. |
| F3-MIG-001 | Ensayo de reconciliación con copia empresarial pendiente. | Infraestructura/datos; riesgo de transición. | DBA/operaciones, Fase 6: copia autorizada, comparación, corte y rollback verificables. |
| F3-DATA001 | Datos aportados requieren confirmación/carga empresarial. | Pendiente comercial. | Responsable de negocio, Fase 6 antes de publicar datos: aprobación de identidad/valores y verificación de canal. |
| F3-DATA002 | Definición exacta no recuperada; la referencia de datos comerciales no puede asignarse por aproximación. | Trazabilidad/comercial. | Responsable de estabilización + negocio: recuperar fuente primaria o dejarlo explícitamente sin reclasificar; no cerrar por inferencia. |
| F3-FS001 | Consistencia SQLite/archivos con riesgo residual de huérfanos fuera de transacción. | Operación de almacenamiento. | Aplicación/operaciones, Fase 6: ventana sin escrituras, inventario y recuperación comprobados. |
| F3-CACHE001 | Pestañas ya abiertas pueden conservar estado hasta recarga/consulta nueva. | Limitación operativa conocida. | Aplicación/operaciones: documentar recarga; no prometer invalidación global. |
| F3-QA002 | E2E se centra en Chromium. | Limitación de cobertura. | QA: definir navegadores objetivo y añadirlos a aceptación pre-lanzamiento si corresponden. |
| F52-CONTENT-001 / F52-SEO-003 / F52-LOCAL-001 | Copy estático neutral; contenido persistido/referencias, NAP, fotografías y datos locales requieren origen/empresa. | Pendiente comercial y editorial. | Negocio/SEO, antes de lanzamiento público: aprobar datos, copy y derechos y contrastar lo visible/estructurado. |
| F5-ACC-04 | Accesibilidad esencial con cobertura parcial; sin lector de pantalla/exhaustividad WCAG. | Cobertura; mantener atención a bloqueos de tareas. | QA/accesibilidad, Fase 7: tecnología de asistencia y criterios restantes. |
| F5-ACC-06 | SEO local técnico cubierto, validación empresarial pendiente. | Pendiente comercial. | Negocio/SEO, antes de lanzamiento. |
| F5-ACC-07 | Laboratorio PASS; campo/VPS/capacidad/observabilidad pendientes. | Infraestructura/productivo. | Performance/operaciones, Fase 6 y aceptación posterior. |
| C19 | Certificación empresarial pendiente; PARTIAL. | Comercial/productivo. | Negocio/operaciones, con registros autorizados en Fase 6. |
| C26 | React #418 histórico no reproducido, causa desconocida; PARTIAL. | Trazabilidad/calidad. | Frontend/QA: mantener seguimiento; resolver solo con nueva evidencia causal, sin declararlo corregido. |
| C39 | Logs internos fuera del presupuesto de eventos de aplicación; PARTIAL. | Observabilidad. | Operaciones, Fase 6: retención, rotación, límites y acceso definidos. |
| COT-001–011 | Defectos del cotizador; OPEN, exposición mitigada al mantenerlo apagado. | Fuera de alcance comercial v1.0 mientras disabled; riesgo si se reactiva. | Producto/ingeniería: resolver con autorización antes de activar `true`. |
| Favicon | `/favicon.ico` 404 sin recurso alternativo encontrado. | Mejora visual no bloqueante. | Diseño/Frontend antes del lanzamiento: suministrar icono aprobado y verificar respuesta. |
| Dependencias/build limpio | Versiones congeladas y reproducción local; cache vacía, advisories/plataforma y hosting pendientes. | Infraestructura/cadena de suministro. | Plataforma, Fase 6: evaluación de advisories y build/install limpio sin actualizar fuera de autorización. |
| Persistencia/backups/restore | Ensayos sintéticos previos; operación, volumen, ventana sin escrituras y restore empresarial no certificados. | Bloqueo de despliegue. | Operaciones, Fase 6: política, copia autorizada, integrity check, restore y RPO/RTO aprobados. |
| Proxy, origen, rate limiting y recursos | Controles de aplicación preservados; proxy/TLS/HSTS, buffering upstream y capacidad VPS no evaluados. | Bloqueo de despliegue. | Plataforma/seguridad, Fase 6: topología y pruebas del entorno definitivo, sin asumir límites. |
| Observabilidad/capacidad/rollback | No hay calibración de campo ni operación productiva. | Bloqueo de despliegue. | Operaciones, Fase 6: alertas, logs, límites, rollout y rollback probados. |
| Dominio/correo | Origen canónico aprobado; DNS/continuidad del correo no verificados. | Dependencia comercial/infraestructura. | Negocio + plataforma, Fase 6: verificar configuración y continuidad sin cambiar DNS en este cierre. |

La severidad numérica solo se conserva cuando aparece en la fuente original; no se asignan prioridades inventadas. No todos los pendientes pertenecen exclusivamente a Fase 6: accesibilidad puede requerir Fase 7; datos y favicon requieren negocio/diseño; COT queda fuera de v1.0 hasta reautorización.

### Matrices definitivas

| Criterio F5 original | Definición original | Estado definitivo | Evidencia/alcance | Pendiente |
|---|---|---|---|---|
| F5-ACC-01 | Recorrido comercial | PASS local | E2E y recorridos sintéticos preservados. | Ninguno local identificado; datos reales no validados. |
| F5-ACC-02 | Acciones comerciales reales | PASS local | CTA/contacto existentes y destino; no envío. | Validar canales reales antes de publicar. |
| F5-ACC-03 | Responsive y reflow | PASS en cobertura | Viewports/rutas históricas y PAG. | No es cobertura universal. |
| F5-ACC-04 | Accesibilidad esencial | PARTIAL | Teclado, foco, labels/nombres y paginación focalizados. | Lector de pantalla, WCAG 2.2 exhaustiva y otros estados. |
| F5-ACC-05 | SEO técnico | PASS local | Matriz SEO-INT y pruebas HTTP/JSON-LD. | Rastreo externo, DNS/TLS e indexación reales. |
| F5-ACC-06 | SEO local | PARTIAL | Política técnica Organization/Store y elegibilidad local. | Validación NAP/datos/fotos empresariales. |
| F5-ACC-07 | Rendimiento | PARTIAL | PERF-ACC 16/16 local; benchmark A/D. | Campo, VPS, capacidad y observabilidad. |
| F5-ACC-08 | Hidratación actual | PASS local en cobertura | Suite/smokes sin regresión nueva atribuida. | C26/#418 conserva causa histórica desconocida. |
| F5-ACC-09 | Preservación de seguridad | PASS local en cobertura | Controles y smokes de seguridad preservados. | No certifica entorno productivo. |

| Matriz complementaria | Estado consolidado | Referencia/alcance |
|---|---|---|
| UXSEO-INT-01 | PASS | Integridad y contratos, 43 rutas. |
| UXSEO-INT-02 | PASS local combinado | REC/E2E preservados; no una nueva corrida agrupada. |
| UXSEO-INT-03 | PASS local sintético | Sede y disponibilidad. |
| UXSEO-INT-04 | PASS dentro de cobertura | Responsive/reflow, sin cobertura universal. |
| UXSEO-INT-05 | PASS focalizado | Teclado y foco. |
| UXSEO-INT-06 | PARTIAL | Accesibilidad de tareas sin tecnología de asistencia. |
| UXSEO-INT-07 | PARTIAL | Datos persistidos/autenticidad/derechos empresariales. |
| UXSEO-INT-08 | PASS local | Metadata y canonical. |
| UXSEO-INT-09 | PASS local | Robots, sitemap e indexabilidad técnica. |
| UXSEO-INT-10 | PARTIAL | Validación SEO local empresarial. |
| UXSEO-INT-11 | PASS local sintético | Product estructurado desde propiedades visibles y respaldadas. |
| UXSEO-INT-12 | PASS local | Paginación y filtros, PAG. |
| UXSEO-INT-13 | PASS local | PERF-ACC 16/16 laboratorio. |
| UXSEO-INT-14 | PASS local sintético | Cotizador false/true; true no habilitado a producción. |
| UXSEO-INT-15 | PASS local en cobertura | Administración y roles. |
| UXSEO-INT-16 | PASS local en cobertura | Seguridad/regresiones, sin certificación de hosting. |
| UXSEO-INT-17 | PARTIAL | Pendientes comerciales y productivos registrados. |
| UXSEO-INT-18 | PASS | Manifiestos e identidad verificados. |

PAG-01–24 y PERF-ACC-01–16 se conservan en las matrices detalladas de Fases 5.2.4.1/5.2.4.2.3 de este plan. SEO-INT-01–16, LOCAL-01–16 y PROD-01–16 permanecen en sus tablas de Fase 5.2.3; el estado PARTIAL de SEO-INT-11–13 y límites comerciales no cambia. Las matrices se referencian, no se reemplazan por el resumen UXSEO-INT.

### Transferencia preliminar a Fase 6

Fase 6 puede empezar con evaluación (no ejecución autorizada por este cierre) de: runtime Node/Next y soporte de dependencias; instalación/build desde caché vacía; provisión aislada de SQLite y persistencia de imágenes; permisos/propietario y espacio; migraciones/reconciliación; secretos y rotación; backups cifrados, retención, restore e integridad; recuperación del único ADMIN; reverse proxy, TLS/HSTS, cabeceras, origen y rate limiting upstream; límites de recursos/Sharp; supervisor, reinicio y señales; logs/métricas/alertas y retención; carga/capacidad medida; despliegue/rollback; dominio y continuidad de correo. Los criterios de cierre deben fijarse antes de cada operación. No se elige proveedor ni tamaño VPS, no se contrata, no se tocan DNS/hosting ni datos y no se ejecuta ninguna instalación o despliegue aquí.

### Cierre

No se detectó un bloqueo funcional local nuevo. Fase 5 queda **CLOSED — CONDITIONAL PASS**; Fase 5.1, 5.2.1–5.2.5 conservan sus cierres condicionados. UX local queda acreditada según cobertura, SEO técnico local acreditado y rendimiento local PASS. F5-ACC-04, F5-ACC-06 y F5-ACC-07, C19/C26/C39 y COT-001–011 mantienen sus estados y condiciones; React #418 no se declara resuelto. Fase 6 queda **RECOMENDADA, NO INICIADA**; Fase 7 no iniciada. Producción continúa **NO-GO**. No hubo cambios funcionales: huella de 43 rutas intacta. El commit de cierre es documental y no altera evidencia de pruebas.

## Fase 6.2 y 6.2.1 · 20 de diciembre de 2026

**Fase 6.2 CERRADA — CONDITIONAL PASS LOCAL.** La Fase 6 global sigue en implementación parcial. Se preserva la validación local de 6.1. La Fase 6.2.1 obtiene CONDITIONAL PASS local. Se validó la compatibilidad con el dominio temporal mediante AUTH_URL (ADR-042) y se resolvió localmente DYNAMIC_SERVER_USAGE en categoría, producto y sede (ADR-043). La canónica corporativa, SJT_CLIENT_IP_MODE=off, BACKUP_RETENTION=disabled y QUOTATIONS_ENABLED=false permanecen en la instalación preliminar. Ver [evidencias y criterios](../../deploy/fase6/VALIDACION.md) y [manual sin Codex en el VPS](../../deploy/fase6/README.md).

Se verificó compilación con SQLite vacía, alta desde el panel, persistencia, respaldo con imágenes y restauración separada. Suite 92/92 y manifiestos 3/3. Smokes true y false completos con salida 0, previa incidencia React #418 en el primer false. Mantener C26 abierto, reproducir con trazas si reaparece y no atribuir causalidad sin aislamiento. No cambiar el cierre de fases anteriores.

El cierre autoriza cuatro commits locales. La publicación de la rama y la instalación privada en el VPS requieren autorizaciones posteriores. Siguen pendientes las pruebas reales del perímetro y de recursos, la protección frente a intentos repetidos de Basic Auth, la autorización de certificados y la revisión externa protegida. La publicación definitiva requiere su propia decisión y sigue en NO-GO. No se modificaron DNS, correo, firewall ni infraestructura remota.

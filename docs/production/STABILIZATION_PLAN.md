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

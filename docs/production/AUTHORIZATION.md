# Autorización administrativa · Fase 4.2

Aplicación de [ADR-004](DECISIONS.md#adr-004--permisos) sobre la base `72c58b6`. Producción NO-GO.

## Autoridad y respuestas

[Identidad](../../src/admin/auth/current-user.ts) usa el ID de Auth.js y solicita a SQLite solo ID, nombre, correo, estado y rol. Requiere coincidencia de ID, activo verdadero y ADMIN o VENDEDOR. El rol del JWT, las cabeceras, las rutas y los campos del formulario nunca conceden privilegios. El campo rol en usuarios designa al destinatario de una acción exclusiva de ADMIN. No hay permisos por sede ni propietario.

El middleware conserva el control preliminar de sesión y las reescrituras. Antes decidía también con el rol emitido al iniciar sesión y su lista omitía redes. Ahora cada página y acción consulta la identidad vigente, incluso cuando Next reutiliza el layout. `requirePanelAccess()` exige ADMIN por defecto. Solo el ámbito explícito `productos` permite los dos roles activos. `requireRole("ADMIN")` conserva el contrato de eliminación de producto.

| Situación | Páginas y acciones con redirección | POST de imágenes |
|---|---|---|
| Sin sesión | Login, con retorno si interviene middleware | 401 |
| ID incorrecto, cuenta eliminada o inactiva, rol persistido inválido o consulta de identidad fallida | Login con expired=1 | 401 |
| VENDEDOR en recurso exclusivo | Productos | 403 |
| ID inexistente o entrada inválida con permiso | Estado de recurso ausente o resultado ok=false y mensaje o errores por campo | 400 por destino, formulario o procesamiento, 413 por tamaño |
| Límite existente | Sin cambio de política | 429 |

La eliminación de producto lanza No autenticado o Acceso restringido antes de consultar el producto. Los errores inesperados que se propagan quedan sujetos al tratamiento de errores de Next en producción. El handler omite detalles internos de Sharp y almacenamiento. No se devuelve el hash de usuario. Un fallo en la lectura de identidad impide operar aunque el token siga siendo válido. No se revoca el token ni se invalida retroactivamente HTML ya entregado.

## Inventario de lecturas y navegación

Rutas relativas a `src/app/admin/(panel)`. Para cada fila con alta y edición existen `page.tsx`, `nuevo/page.tsx`, `[id]/page.tsx` y las dos variantes de formulario en `@modal/(.)<sección>/{nuevo,[id]}/page.tsx`. Las funciones por defecto se ejecutan en servidor por navegación directa o interceptada. A significa solo ADMIN activo y AV ambos roles activos. Ninguna fila privada admite otras identidades.

| Sección y componentes internos de src/admin | Operación | Permiso | Control anterior → actual | Evidencia |
|---|---|---|---|---|
| productos, ProductoEditContent | Lista, alta, edición, imágenes, disponibilidad, categorías y sedes activas del formulario | AV | Sesión en página normal, consultas compartidas sin guarda propia → AV antes de cada lectura | Páginas directas, edición interceptada ADMIN y formulario VENDEDOR |
| usuarios, UsuarioEditContent | Lista, recuento de administradores, alta, edición | A | Layout y sesión → A en páginas, modales y componente, selección sin hash | Páginas directas y Chromium |
| contactos, ContactoEditContent | Lista, sedes asociadas, alta, edición | A | Layout y control en componente → A también en cada entrada | Páginas directas y contacto compartido |
| sedes, NewSedeContent, SedeEditContent, contacts | Lista, alta, edición y opciones de contactos | A | Layout y guarda auxiliar → A también en cada entrada | Páginas directas y reasignación |
| redes, RedSocialEditContent | Lista, alta y edición | A | Layout y sesión → A también en componente y modales | Páginas directas y Chromium |
| contenido, AdminContenidoPage | Consulta privada de claves institucionales | A | Layout y sesión → A antes de consultar | Página directa y Chromium |

El layout exterior solo define metadata. Login es público. El índice redirige a productos y el slot por defecto no entrega datos. AdminLayout del panel usa AV para AdminShell. Los cinco layouts de sección restringida delegan en `src/admin/lib/section-layout.tsx` con A. AdminShell ya filtraba enlaces y la tabla de productos ya condicionaba DeleteProductButton al ADMIN. Se conservan ambos controles visuales. Los formularios de productos no consultan la agenda de contactos.

## Operaciones invocables y colaboradores internos

Las 17 Server Actions residen en `src/admin/<módulo>/actions.ts`. Todas consultan la identidad antes de validar recursos o producir efectos. Antes había verificaciones de rol repartidas en auxiliares, una lista local de editores y comprobaciones de ID desiguales. Se conservan las transacciones y las comprobaciones de existencia. Las pruebas de integración invocan directamente las 17 y verifican denegaciones sin depender de los controles de la interfaz.

| Módulo | Funciones | Permiso | Escritura y controles |
|---|---|---|---|
| productos | createProducto, updateProducto | AV | saveProduct y buildProductData internos. Zod y campos explícitos, categoría existente y sedes activas. Transacción de producto, imágenes y disponibilidad, incluido SIN_REGISTRO |
| productos | deleteProducto | A | Verifica el ID y el producto antes del borrado y la invalidación |
| usuarios | createUsuario, updateUsuario, setActivo, deleteUsuario | A | Alta, edición, activación booleana y eliminación. ensureNotLastActiveAdmin conserva la protección existente |
| sedes | createSede, updateSede, deleteSede | A | Datos permitidos, contacto existente o nulo, imágenes y eliminación |
| contactos | createContacto, updateContacto, deleteContacto | A | save interno con transacción y normalización. La FK bloquea la eliminación con sedes asociadas |
| redes | createRedSocial, updateRedSocial, deleteRedSocial | A | Contrato del formulario y existencia del recurso al editar o eliminar |
| content | updateSiteContent | A | Alta o sustitución de imagen para clave institucional permitida |

`uniqueSlug` recibe consultas internas de productos y sedes. Las operaciones sobre colecciones se limitan al producto o sede editado. No hay endpoint masivo general ni borrado físico de imágenes. Sustituir relaciones no elimina archivos.

| Route Handler en src/app | Acceso | Control y evidencia |
|---|---|---|
| api/auth/[...nextauth]/route.ts GET y POST | Público según Auth.js | handlers, verifyCredentials y sesión existentes. Login y logout reales |
| api/uploads/route.ts POST | AV productos, A sedes y contenido | getCurrentUser y lista de destinos antes del contador, cuerpo y processAndSaveImage. Chromium verifica 401, 403 y carga válida |
| uploads/[...path]/route.ts GET | Público | resolveWithinImages, archivo regular y MIME. Lectura WebP sin credenciales |

`getContentImages` en content/content.ts publica solo claves previstas. `acceptsImage` valida para nuevas asociaciones de cargas el módulo, el formato de ruta y la existencia de un WebP regular bajo la raíz aislada. Se admiten las rutas estáticas simples de imágenes en raíz o /images/ y se conservan imágenes previas del mismo producto o sede. No se certifica la existencia de activos estáticos ni se auditan retrospectivamente enlaces históricos.

## Pruebas y trazabilidad

Ejecutar desde el worktree con las versiones de [entorno](ENVIRONMENT.md), Prisma Client generado, caché Yarn Classic preparada para instalación congelada offline y SJT_CHROMIUM apuntando al ejecutable validado. Sin configuración empresarial. El runner crea su propio entorno, SQLite, secreto, perfiles e imágenes y retira los temporales.

```sh
git diff --check
node_modules/.bin/tsc --noEmit --incremental false
yarn lint
yarn test
python3 scripts/test-migrations.py
python3 scripts/test-environment.py
python3 scripts/test-admin-e2e.py
python3 scripts/verify-phase1.py --smoke --quotations false
python3 scripts/verify-phase1.py --smoke --quotations true
```

- [Integración](../../tests/usuarios.test.ts) sustituye sesión y revalidación, usa Prisma y SQLite reales. Las 29 pruebas previas y cuatro adicionales pasaron. Se comparan huellas de diez tablas, inventario de archivos y contador de invalidaciones. Incluye rol ADMIN simulado para un vendedor, cambio persistido de rol, bajas, ID manipulado, rol vacío o desconocido y fallo real de consulta en tabla temporalmente renombrada. Las 16 páginas y diez modales se invocan sin layout y se verifica el destino de rechazo. Los errores de Prisma inducidos en las pruebas negativas son esperados.
- [Chromium](../../tests/admin-e2e.mjs) y [runner](../../scripts/verify-phase1.py) usan credenciales efímeras y contextos separados. ADMIN gestiona contactos, sedes y disponibilidad. VENDEDOR crea y edita producto, asocia imagen y modifica disponibilidad. La prueba consulta SQLite y el archivo generado. Se comparan tablas y contenido de imágenes ante rechazos de carga y accesos restringidos. Tras cada logout se verifica sesión nula y una solicitud protegida en el mismo contexto. Una nueva sesión de ventas sigue identificada por Auth.js al desactivar y luego eliminar la cuenta sintética, pero se deniegan página y carga. Las denegaciones de acciones se comprueban por integración, no mediante una petición HTTP fabricada.
- Exigir LOGIN_OK, SHARP_UPLOAD_PUBLIC_OK, SHARED_CONTACT_UPDATE_OK, AVAILABILITY_CACHE_OK, LOGOUT_PROTECTED_OK, DELETE_ACTION_PROTECTED_OK, ADMIN_E2E_DB_OK, ADMIN_E2E_PASS, SELLER_PRODUCT_IMAGE_AVAILABILITY_OK, SELLER_DENIED_NO_EFFECTS_OK e INACTIVE_DELETED_DENIED_OK. Chromium OMITIDO invalida el recorrido.

## Resultado local del 13 de diciembre de 2026

TypeScript sin errores y ESLint con cero errores y siete advertencias previas. Pasaron 33/33 pruebas, las migraciones sintéticas y los controles de aislamiento, restauración y respaldos. Tres compilaciones, 30/30 comprobaciones HTTP y tres recorridos Chromium completos con los dos roles y los marcadores exigidos. El runner administrativo y el smoke deshabilitado usaron false. Solo el último smoke sintético usó true. Sin omisiones de Chromium. La prueba directa de páginas se añadió durante el primer recorrido y se verificó con yarn test, TypeScript y ESLint. No cambia el código compilado de aplicación.

## Alcance residual

F4-REV-002 queda cubierto en las superficies inventariadas. F4-REV-008 es parcial para IDs, tipos y relaciones. Los identificadores proceden del contexto de Fase 4.0, sin una copia completa del informe en el repositorio ni equivalencia acreditada con SEC históricos. Continúan abiertos ciclo de sesiones, concurrencia del último administrador, validación general de URL, archivos huérfanos, límites, proxy y errores globales. La comprobación precede a la operación y no cancela escrituras en curso si cambia el rol concurrentemente. Una pestaña abierta puede requerir recarga para actualizar la navegación. Se conserva el [seguimiento de dependencias](SECURITY_DEPENDENCIES.md).

## Matriz de aceptación de Fase 4.2

| Nº | Criterio | Evidencia local | Estado |
|---|---|---|---|
| 1 | HEAD y árbol inicial | 72c58b6 y cinco worktrees limpios | PASS |
| 2 | Referencias protegidas | Cinco hashes verificados | PASS |
| 3 | Hallazgos originales | Contexto y limitación del informe registrados | PASS |
| 4 | Inventario administrativo | 26 entradas, 17 acciones, tres handlers y seis layouts de panel | PASS |
| 5 | Permisos | Matriz de ADR-004 | PASS |
| 6 | Control en servidor | Guardas en cada entrada | PASS |
| 7 | Denegación por defecto | Rol desconocido y consulta fallida | PASS |
| 8 | Identidad confiable | Auth.js y lectura por ID | PASS |
| 9 | Rol independiente del cliente | Sesión simulada con rol ADMIN y vendedor persistido | PASS |
| 10 | Inactivos e inexistentes | 401 y rechazo de página con sesión real | PASS |
| 11 | Operaciones ADMIN | Integración y Chromium | PASS |
| 12 | Alta y edición VENDEDOR | Producto persistido | PASS |
| 13 | Disponibilidad VENDEDOR | Estado comprobado en SQLite | PASS |
| 14 | Imágenes VENDEDOR | Carga, asociación y archivo comprobados | PASS |
| 15 | Borrado de producto | requireRole y denegación directa | PASS |
| 16 | Usuarios exclusivos ADMIN | Cuatro acciones | PASS |
| 17 | Sedes exclusivas ADMIN | Tres acciones | PASS |
| 18 | Contactos exclusivos ADMIN | Tres acciones | PASS |
| 19 | Redes exclusivas ADMIN | Tres acciones | PASS |
| 20 | Contenido exclusivo ADMIN | Una acción | PASS |
| 21 | Lecturas privadas | 16 páginas y diez modales sin layout | PASS |
| 22 | Accesos directos | Rechazos en integración y navegador | PASS |
| 23 | Sin efectos prohibidos | Diez tablas, imágenes y revalidaciones | PASS |
| 24 | Interfaz | Menús y botón de eliminación en Chromium | PASS |
| 25 | Respuestas seguras | Destinos de rechazo y códigos 401 y 403 | PASS |
| 26 | TypeScript y ESLint | Cero errores y siete advertencias previas | PASS |
| 27 | Pruebas automatizadas | 29 anteriores y cuatro nuevas | PASS |
| 28 | Migraciones y entorno | Instalación nueva, recuperación y aislamiento | PASS |
| 29 | Builds y navegador | Tres builds, 30 HTTP y seis logouts con ambos roles | PASS |
| 30 | Documentación y restricciones | Enlaces locales, manifiestos y referencias comprobados | PASS |

Las comprobaciones dinámicas se limitan a Linux x64 bajo WSL2 y Chromium. F4-REV-001 sigue resuelto en su alcance y F4-REV-002 en estas superficies. F4-REV-003 y F4-REV-004 siguen abiertos, incluida la invalidación tras cambios de credenciales y la concurrencia sobre el último administrador. F4-REV-008 sigue parcial. F4-REV-015 permanece mitigado con seguimiento abierto de tres avisos de desarrollo. Producción NO-GO.

## Vigencia a partir de Fase 4.3

Este documento registra la validación de 4.2. [Autenticación](AUTHENTICATION.md) añade a todas las entradas protegidas la coincidencia de sessionVersion. La comprobación del último ADMIN pasa del auxiliar histórico ensureNotLastActiveAdmin al escritor transaccional de usuarios. Una sesión anterior a una baja no recupera permisos al reactivar. La matriz ADMIN y VENDEDOR no cambia.

## Imágenes en Fase 4.5

La matriz de roles permanece igual: ADMIN puede enviar a `productos`, `sedes` y `contenido`; VENDEDOR solo a `productos`. [La recepción](../../src/app/api/uploads/route.ts) consume los límites global y de IP antes de la identidad, comprueba sesión, rol y destino, y solo después aplica el presupuesto de usuario y lee el cuerpo. El [acceso público](../../src/app/uploads/[...path]/route.ts) a `/uploads` no es una autorización de escritura: entrega archivos regulares con nombre generado, sin deducir permisos del carácter aleatorio de la URL.

Las acciones de productos, sedes y contenido validan las referencias nuevas o incrementadas con `acceptsImage` contra su destino. Los valores históricos, estáticos y externos se conservan solo para renderizar. Las referencias compartidas se protegen dentro de la transacción y no se eliminan físicamente. `displayImage` no concede permisos de escritura. Véase [seguridad de imágenes](IMAGE_SECURITY.md).

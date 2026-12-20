# Decisiones aprobadas para SJT v1.0

[Alcance](SCOPE_V1.md) · [Trazabilidad y pruebas](STABILIZATION_PLAN.md)

Todas las decisiones tienen estado **aprobado**. Su implementación y validación se registran por separado. Solo el responsable puede autorizar un cambio.

## ADR-001 — Cotizador suspendido

Una configuración centralizada debe dejar el cotizador, carrito y Ticket de Corte desactivados por defecto. Ninguna superficie pública puede iniciar el carrito en ese estado. Sustituir las acciones por consultas comerciales directas. Conservar componentes, stores, datos persistidos y posibilidad de reactivación. Reactivar en producción exige autorización posterior y resolución de los defectos funcionales.

## ADR-002 — WhatsApp por sede

Cada sede operativa tendrá un WhatsApp oficial administrable desde el panel. Centralizar la fuente, normalizar y validar en servidor, sin números duplicados en componentes, destinos fijos ni contactos ficticios. El mensaje debe incluir sede y producto cuando corresponda, sin depender del carrito. Nunca redirigir silenciosamente a otra sede. Evaluar un selector cuando falte selección. Evaluar Sede y Contacto antes de plantear cambios en Prisma.

## ADR-003 — Tres sedes operativas

Talara, Paita y Chiclayo están operativas. Revisar datos iniciales, estado, navegación, catálogo, disponibilidad, textos, metadata, datos estructurados y sitemap. Mantener la posibilidad de próximas aperturas para otras sedes. Una sede abierta no acredita disponibilidad de ningún producto concreto. No inventar información comercial.

## ADR-004 — Permisos

ADMIN y VENDEDOR pueden crear y editar productos. Solo ADMIN puede eliminarlos. Exigir autorización en servidor y cubrir Server Actions, rutas normales e interceptadas, operaciones directas, modales, formularios e interfaz. Conservar las demás restricciones salvo correcciones justificadas de seguridad. Sin roles nuevos ni segmentación de usuarios por sede.

## ADR-005 — SQLite

Una instancia de aplicación con SQLite persistente y DATABASE_URL efectiva. Separar desarrollo, pruebas y producción. Proteger contra inicialización destructiva, controlar evolución del esquema, respaldar datos e imágenes y comprobar restauración. Verificar compatibilidad del hosting antes del despliegue. Sin migración a PostgreSQL.

## ADR-006 — Administración en el dominio principal

Panel en https://madererasanjudastadeo.com/admin e ingreso en https://madererasanjudastadeo.com/admin/login. Sin subdominio administrativo. Revisar Auth.js, middleware, cookies, redirecciones y ADMIN_HOST. Exigir autenticación, autorización y exclusión de indexación.

## ADR-007 — Dominio canónico

https://madererasanjudastadeo.com es el origen canónico. Alinear NEXT_PUBLIC_SITE_URL, autenticación, metadata, canonical, Open Graph, sitemap, robots, datos estructurados, documentación, plantillas, redirecciones y referencias anteriores. DNS y registros de correo requieren autorización explícita independiente.

## ADR-008 — Canal compartido

Talara y Chiclayo comparten intencionalmente el mismo [WhatsApp](COMMERCIAL_DATA.md). El mensaje identifica la sede incluso si el destinatario coincide.

## ADR-009 — Relación Sede–Contacto

Una sede admite cero o un contacto principal. Un contacto puede atender varias sedes. El panel administra la relación. La clave foránea restringe el borrado de un contacto asociado. Véase [migración](MIGRATIONS.md).

## ADR-010 — Canales independientes

Sede.telefono sirve para llamadas. Nunca completar este campo a partir de Contacto.whatsapp ni usarlo para inferir una asociación.

## ADR-011 — Horarios especiales

Texto informativo por sede en America/Lima. Horario especial dominical por definir y feriados sujetos a cada fecha. Sin inferencias de apertura en tiempo real.

## ADR-012 — Disponibilidad desconocida

Una relación ausente se presenta como «Disponibilidad por confirmar». No persistir un cuarto estado. Un error de consulta se propaga.

## Trazabilidad de ADR-004

La [matriz de autorización](AUTHORIZATION.md) detalla la aplicación de la decisión en 4.2 sin modificarla. Sustituir una asociación de imagen no concede permiso para borrar archivos.

## ADR-013 — Versionado persistente de sesiones

Aprobado en Fase 4.3. Mantener Credentials, JWT y la renovación de 86 400 segundos. Añadir únicamente Usuario.sessionVersion con valor inicial 1. Exigir coincidencia persistente y nuevo login tras cambios efectivos de contraseña, correo, rol o estado. No actualizar desde el cliente ni rehabilitar tokens antiguos. El logout sigue siendo local al navegador.

## ADR-014 — Contraseñas y transición histórica

Aprobado en Fase 4.3. bcryptjs con coste 12, mínimo de 15 puntos de código para nuevas claves y máximo de 72 bytes UTF-8 también al autenticar. Sin recorte, normalización ni truncamiento. Se conservan claves históricas cortas y se exige restablecimiento para entradas incompatibles. En edición omitir la clave si no se solicita cambio. El envío vacío se rechaza.

## ADR-015 — Integridad concurrente de usuarios

Aprobado en Fase 4.3. Serializar las cuatro mutaciones de usuarios en SQLite. Revalidar dentro de la transacción al actor, su versión y la existencia de otro administrador activo cuando proceda. Incrementar una sola vez por mutación sensible. Abortar ante conflicto y reservar los efectos externos para después del compromiso. Ver [garantías y límites](AUTHENTICATION.md).

## ADR-016 — Protección local contra abuso

Aprobado para Fase 4.4. Ventanas deslizantes exactas en memoria y reloj monotónico. Un registro de servidor por contexto JavaScript. Reservas síncronas, claves derivadas con HMAC efímero, cardinalidad acotada y limpieza incremental sin expulsar entradas vigentes. El despliegue exige instancia única. Véase [protección contra abuso](ABUSE_PROTECTION.md).

## ADR-017 — Presupuestos y concurrencia

Aprobado para Fase 4.4. Login admite cinco fallos o verificaciones pendientes por identidad y veinte intentos por IP confiable en quince minutos, sesenta globales por minuto y cuatro verificaciones simultáneas sin cola. Solo se retira la reserva individual del éxito. Upload admite sesenta globales y treinta por IP por minuto antes de la sesión, veinte por usuario verificado por minuto antes de leer el archivo. Recalibrar en Fase 6.

## ADR-018 — Confianza explícita en el proxy

Aprobado para Fase 4.4. SJT_CLIENT_IP_MODE admite off por defecto o single-proxy exclusivamente bajo aislamiento de origen y sobrescritura de X-SJT-Client-IP. Ante incumplimiento, rechazar la operación protegida. La certificación operativa queda para Fase 6.

## ADR-019 — Respuestas y observabilidad

Aprobado para Fase 4.4. Login conserva el rechazo genérico de Credentials. Upload devuelve 429 con tiempo de espera y sin caché, o 503 si falta una IP confiable obligatoria. Eventos agregables sin identificadores ni credenciales, hasta treinta detalles y un resumen por minuto por contexto.

## ADR-020 — Admisión de imágenes y presupuestos de cuerpo

Aprobado para Fase 4.5. Se admiten exclusivamente JPEG, PNG y WebP estáticos, con MIME y contenido coincidentes. El archivo se limita a 5 MiB y el cuerpo HTTP a 6 MiB, sin depender solo de `Content-Length`: se contabilizan los bytes reales y se cancela la lectura al superar el límite. Se exige exactamente una parte `file`, sin campos adicionales ni preámbulo o epílogo. Se rechazan vacíos, MIME engañoso, corrupción, truncamiento, animaciones, multipágina y geometrías superiores a 6000 píxeles por eje o 24.000.000 de píxeles. El plazo de recepción es de 30 segundos y se mide con reloj monotónico. La protección del cuerpo depende de la aplicación; el buffering de Next.js y del reverse proxy se certifica en Fase 6. Véase [seguridad de imágenes](IMAGE_SECURITY.md).

## ADR-021 — Concurrencia y transformación de imágenes

Aprobado para Fase 4.5. Dos plazas enterales por contexto JavaScript, sin cola, adquiridas antes de materializar el multipart y conservadas hasta la finalización real. Se rechaza de inmediato con 503 y `Retry-After: 3` cuando no hay plaza. Se conservan los presupuestos de Fase 4.4. `limitInputPixels` y `failOn:"warning"` se aplican en la decodificación, con `sequentialRead`, sin depender de `pages:1` para detectar animaciones. Se aplica autorrotación EXIF, se eliminan metadatos sensibles y se conservan las proporciones sin recorte. La salida es WebP con calidad 80, de hasta 1000 × 1600 píxeles para productos y 1600 × 1600 para los demás destinos, con un máximo de 5 MiB validado antes de publicar. El plazo de transformación es de 10 segundos: se espera la finalización nativa y se descarta cualquier resultado tardío sin afirmar cancelación nativa. No se modifican `sharp.concurrency()`, `sharp.cache()`, `UV_THREADPOOL_SIZE` ni el asignador. La calibración física de recursos queda para Fase 6.

## ADR-022 — Publicación privada y entrega de imágenes

Aprobado para Fase 4.5. Los directorios usan `0700` y los archivos `0600`. Se generan nombres escogidos por el servidor. El archivo se escribe por completo en un temporal privado del mismo volumen, con apertura exclusiva, `fsync` y verificación antes de crear el enlace final sin sobrescritura. Solo se limpia el temporal propio por coincidencia de inode. La entrega usa un descriptor validado, exige archivo regular, rechaza enlaces simbólicos, duros e irregulares, y cierra el descriptor al terminar o cancelar. Se conserva la política de Fase 0 sobre rutas y almacenamiento. Ante estados transitorios se rechaza la restauración o el inventario, sin borrar recursos ajenos. Una imagen recién cargada puede ser pública antes de asociarse si se conoce su URL; el nombre aleatorio no constituye autorización. Se distinguen visibilidad y durabilidad, y no se afirma atomicidad conjunta entre SQLite y archivos. La certificación del volumen productivo queda para Fase 6.

## ADR-023 — Política de referencias y ventanas sin escrituras

Aprobado para Fase 4.5. La política de referencias es centralizada y se clasifica por destino. Las referencias nuevas o incrementadas se validan estrictamente; las históricas locales y los logotipos estáticos solo se conservan para renderizar, sin otorgar permisos de escritura. No se introducen orígenes remotos nuevos ni solicitudes externas desde Server Actions. Las mutaciones de productos y sedes permanecen en transacciones SQLite, con multiplicidad previa inmutable y protección de referencias compartidas. No se crean tablas ni migraciones, no se realizan borrados físicos automáticos y el inventario es de solo lectura. `requireIdle()` solo comprueba el staging vacío o ausente al iniciar; no es exclusión mutua global durante la operación. Las acciones delicadas exigen una ventana coordinada sin escrituras. Véase [seguridad de imágenes](IMAGE_SECURITY.md).

## ADR-024 — Contratos de entrada y filtros

Aprobado para el Grupo 1 de Fase 4.6. Las Server Actions conservan validación runtime con Zod y stripping de propiedades desconocidas; persisten objetos construidos explícitamente, nunca la entrada cruda. Creación mantiene defaults comerciales existentes. Ediciones completas de productos, sedes, contactos y redes requieren sus campos de estado y galerías; las galerías omitidas, indefinidas o nulas se rechazan, mientras `[]` expresa la retirada de asociaciones. En usuarios se mantiene el contrato parcial de Fase 4.3. `estadosPorSede` omitido o vacío conserva relaciones; `SIN_REGISTRO` retira solo la relación indicada.

Los máximos nuevos usan unidades UTF-16: sede nombre/dirección 200/500; contacto nombre/cargo 200/150; red nombre 100; tipo de madera/densidad/humedad/medidas descriptivas 150/100/100/200. Se conservan los máximos anteriores más restrictivos, incluidos los límites de contraseña y dimensiones. Las galerías ordinarias de productos y sedes admiten hasta 50 referencias y una solicitud hasta 50 cambios de disponibilidad; no se truncan colecciones. Las galerías históricas superiores a 50 pueden conservarse sin reescritura o reducirse a referencias existentes, sin aumentar, sustituir por nuevas referencias ni borrar archivos físicos. Los campos históricos de texto sobre el máximo se preservan solo cuando se envía exactamente el valor persistido; todo valor cambiado debe cumplir el límite. Estas comparaciones y escrituras se efectúan dentro de la transacción SQLite. Una prueba de intercalado con dos clientes sobre SQLite sintética observó que el segundo commit puede completarse y la transacción que conserva una lectura anterior falla con `P2028`; el valor concurrente quedó preservado y no se añade reintento automático.

Los nuevos iconos sociales se restringen al catálogo existente de seis valores; un icono histórico desconocido se conserva sin cambios y se representa mediante fallback seguro. El orden social debe ser entero finito de 0 a 2147483647. Los filtros de catálogo rechazan parámetros repetidos, sintaxis de madera inválida y rangos dimensionales inválidos sin ejecutar una consulta de productos que amplíe silenciosamente resultados. Una madera sintácticamente válida pero inexistente conserva el filtro exacto y devuelve cero coincidencias; la selección explícita de sede inválida no recurre a la preferencia guardada. No se alteran Prisma, migraciones ni reglas comerciales. La compatibilidad con datos empresariales requiere validación autorizada antes del despliegue; no se truncan ni migran datos históricos.

## ADR-025 — URL, redirecciones y optimización de imágenes

Implementado localmente para el Grupo 2 de Fase 4.6; pendiente de revisión de aceptación y validación con referencias empresariales autorizadas. Las nuevas URL sociales y sus cambios requieren HTTPS válido, host parseable, sin credenciales, controles, espacios internos ni puerto personalizado, y máximo de 2048 unidades UTF-16. No se consultan destinos externos al validar. Una URL histórica se conserva byte por byte a nivel de valor JavaScript al editar otros campos, siempre que coincida con el valor leído dentro de la transacción; las URL históricas que no cumplen la política no se convierten en enlaces activos. El formulario permite reemplazarlas. No se truncan ni migran referencias.

El optimizador de Next.js conserva el procesamiento local y no permite patrones ni dominios remotos (`remotePatterns: []`, sin `domains`). Los recursos externos históricos solo se clasifican para los hostnames exactos `images.unsplash.com` y `lh3.googleusercontent.com`, con HTTPS y sin credenciales ni puerto especial. Se renderizan directamente en el navegador mediante `unoptimized`; las referencias incompatibles usan el fallback existente o se omiten. Hay consumidores estáticos/demo y fallbacks para Unsplash; no se identificó consumidor versionado para Googleusercontent. No se afirma que esos hostnames agoten las referencias empresariales históricas. La carga directa mantiene riesgos de privacidad, disponibilidad y redirección del navegador, y requiere ajuste coordinado de `img-src` en ADR-026.

El callback de Auth.js y la navegación posterior al login aceptan únicamente `/admin` o descendientes no ambiguos del mismo origen, conservan query y fragmento y usan `/admin/productos` como fallback. Esto no sustituye los guards ni la autorización persistente. El origen canónico productivo es `https://madererasanjudastadeo.com`; no se deriva de Host o X-Forwarded-Host. En desarrollo se admite origen explícito. El origen loopback de producción sintética requiere la raíz privada marcada del runner y coincide con `AUTH_URL`.

El smoke de aceptación ejecuta Next.js 15.5.29 con `NEXT_FONT_GOOGLE_MOCKED_RESPONSES`, mecanismo presente en la versión instalada que sustituye tanto el CSS de Google Fonts como los archivos derivados; el fixture cubre exactamente Big Shoulders, Big Shoulders Stencil, Archivo y JetBrains Mono. Los bytes de fuente son sintéticos y solo se usan en la copia temporal de prueba. Para el árbol de procesos Node del build, un preload registra y bloquea conexiones no loopback y consultas DNS no locales; cualquier intento hace fallar el runner. La ejecución final registró cero intentos, consumió las cuatro familias esperadas y no mostró reintentos de descarga. Además, el comando corrió bajo el sandbox de red restringida del entorno. `unshare -n` no está permitido en este entorno, y no se instrumentaron llamadas de red de binarios nativos ajenos a Node a nivel syscall; por tanto, la evidencia combina el bloqueo del sandbox con el guard de las APIs Node, no una traza kernel independiente.

En ese build el endpoint remoto respondió 400 para URL remotas antes de contactar el servidor controlado, que recibió cero solicitudes; el guard del servidor tampoco registró intentos. El optimizador local devolvió una imagen estática válida y Chromium comprobó la optimización de una carga sintética local y el callback externo con fallback administrativo. El build sintético no certifica la compilación productiva: no se cambió `next/font/google` ni se incorporaron fuentes sintéticas al código de producción. No se accedió intencionalmente a Unsplash, Google Fonts ni a datos empresariales. Se preservan las referencias persistidas; la retirada definitiva de hosts depende de inventario empresarial autorizado. Producción sigue NO-GO hasta aprobar CSP, proxy/dominio y validaciones de Fase 6.

## ADR-026 — CSP estática, cabeceras y Origin de cargas

Implementado localmente para el Grupo 3 de Fase 4.6, pendiente de revisión de aceptación y certificación productiva. Producción envía la política estática: `default-src 'self'; img-src 'self' https://images.unsplash.com https://lh3.googleusercontent.com; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-src 'none'; frame-ancestors 'none'; form-action 'self'`. No es una CSP estricta: `unsafe-inline` permanece en scripts y estilos por compatibilidad observada con Next.js/React; `unsafe-eval` no está permitido. Los orígenes de imágenes son los dos hosts históricos autorizados provisionalmente en ADR-025. Se añade `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`. Se preservan sin cambio HSTS, X-Frame-Options, nosniff, Referrer-Policy y `poweredByHeader: false`; `/_next/image` conserva la CSP específica generada por Next.js, y los recursos estáticos usan la política de la aplicación.

`POST /api/uploads` valida un único `Origin` parseable y exactamente autorizado, sin derivar confianza de Host ni cabeceras reenviadas. En producción la lista efectiva contiene el dominio canónico; el runner sintético puede usar su origen loopback únicamente bajo la raíz privada marcada y la coincidencia explícita de configuración. El rechazo devuelve 403 genérico y `Cache-Control: no-store` antes de autenticación, autorización, presupuesto por usuario, slot o lectura multipart. El control global/IP previo conserva su semántica aprobada. Las pruebas sintéticas acreditaron Origin ausente, `null`, externo, malformado y variantes incompatibles; solicitudes con Host/X-Forwarded-Host falsificados no amplían la autorización. Auth.js conserva su token CSRF; Next.js mantiene su verificación de Origin en Server Actions, sin alterar `allowedOrigins` ni añadir un bypass para Origin ausente.

Un build de producción temporal verificado por HTTP confirmó las cabeceras para páginas públicas, login, API de Auth.js, respuestas de upload y 404; las redirecciones llevan las cabeceras configuradas y `/_next/image` presenta la CSP especial descrita. Dos recorridos E2E finales observaron cero solicitudes al servidor local sumidero para script, imagen, frame, objeto, conexión y formulario no autorizados; el documento activo devolvió la CSP esperada. El canal sintético de eventos `securitypolicyviolation` no reportó eventos durante esos controles negativos (`[]`), aunque Chromium mostró `net::ERR_BLOCKED_BY_CSP` y el sumidero recibió cero hits; se conserva como limitación de instrumentación, no como evidencia de telemetría CSP.

## ADR-027 — Errores contextuales y observabilidad acotada

Implementado localmente para el Grupo 4 de Fase 4.6; pendiente de revisión de aceptación y regresiones integrales del Grupo 5. Las acciones mantienen sus contratos de formulario y autorización. Los fallos inesperados de persistencia devuelven mensajes genéricos; solo se traducen conflictos conocidos cuando el contexto determina su significado. Los deletes de producto, sede, contacto y red social son condicionales y atómicos (`deleteMany` por identificador): cero filas devuelve “El registro ya no existe o fue eliminado previamente.”, sin invalidar caché. Usuario conserva su transacción serializable, su control del último ADMIN y su resultado `Denied` para un objetivo ausente. No hay reintentos de escritura.

Las capturas de escritura se limitan a la operación de persistencia, fuera de guards, `redirect()` y `notFound()`. Un fallo previo al commit produce rechazo genérico y conserva rollback; la prueba de producto con fallo SQLite verificó estado y archivos sin cambios. Las revalidaciones posteriores al commit se aíslan: si fallan, la acción conserva el resultado de éxito porque la escritura ya está confirmada, emite un evento acotado y no repite ni revierte la escritura. La caché puede permanecer temporalmente desactualizada.

Los eventos propios de autenticación, aplicación y fallos de revalidación comparten el emisor de ADR-019: máximo 30 detalles por minuto y un resumen limitado por ventana, con evento y ámbito de catálogo cerrado. No incluyen objetos Error, mensajes Prisma, solicitudes ni datos personales. El emisor tolera excepciones sin alterar autorización, resultado HTTP ni persistencia. Se conserva el registro por contexto JavaScript; no es almacenamiento durable. `security-events.ts` es independiente de módulos Node para mantener la configuración base de Auth.js compatible con Edge. Los logs internos del motor Prisma y de Next.js/Node/Chromium no quedan bajo este presupuesto; no se parchean ni se silencia `console` globalmente. Su volumen, retención y rotación son tareas operativas de Fase 6.

Pruebas locales añadidas: emisor que lanza, supresión acotada, revalidación fallida postcommit, deletes de IDs ausentes y respuestas genéricas ante fallos de persistencia; también se conservan las pruebas de rollback, concurrencia de administradores, revocación, `redirect` y guards. No se introducen identificadores de correlación. La captura visual de páginas de error sigue siendo alcance de Fase 5 salvo que aparezca una exposición concreta. En Grupo 5 se recuperó la definición original de F1-REV-001: «La autorización administrativa redirige al login ante cualquier excepción capturada» (P2). El lookup persistente falla cerrado y emite un evento acotado, pero el error de SQLite aún se transforma en estado `expired` y redirección de login; el hallazgo queda parcialmente mitigado, no resuelto.

Evidencia de esta implementación local: `yarn test` pasó 70/70 pruebas principales y 2/2 pruebas HTTP de Origin; TypeScript no reportó errores, ESLint reportó cero errores y cinco advertencias preexistentes. `python3 scripts/test-admin-e2e.py` y `python3 scripts/verify-phase1.py --smoke --quotations false` terminaron con Chromium real y `ADMIN_E2E_PASS`; el smoke también emitió `NEXT_FONT_SYNTHETIC_MOCK_OK` y `BUILD_NODE_NETWORK_GUARD_OK`. Los escenarios sintéticos de fallos Prisma generaron además mensajes `prisma:error` de la propia biblioteca en stderr, fuera del presupuesto de aplicación; no se suprimieron. La regresión integral de Grupo 5 sigue pendiente.

Se mantiene `unsafe-inline` como riesgo residual; no se introducen nonces, hashes dinámicos, `unsafe-eval`, COOP/COEP/CORP ni endpoint de reportes. No se amplió HSTS. La certificación de HTTPS, proxy confiable, subdominios, HSTS y hosts históricos corresponde a Fase 6; las comprobaciones integrales restantes, a Grupo 5. Fase 4.6 no se declara cerrada y Producción permanece NO-GO.


## Registro de aceptación local — Fase 4.6 (2026-12-16)

Este registro supersede los estados provisionales de aceptación consignados en los informes de implementación de ADR-024 a ADR-027: los cuatro ADR quedan implementados localmente y aceptados en **Fase 4.6 CLOSED — CONDITIONAL PASS**, sin que ello certifique datos empresariales ni producción. Matriz C01–C40: 37 PASS local, 3 PARTIAL (C19, C26, C39), 0 FAIL, 0 BLOCKED. C28 queda PASS local por los dos smokes completos y sus siete evidencias CSP.

En la huella aceptada, `yarn test` terminó 0 (71/71 principales y 2/2 HTTP Origin); TypeScript, ESLint y chequeos de sintaxis/diff terminaron 0. Los smokes `--quotations false` y `true` terminaron 0 con Chromium real. Evidencia persistente y fallo EPERM original conservados en `/tmp/sjt-final-evidence.l2hOD9`. Huella funcional: `276089c4dacc346c9052f840d2b476bdf112559c06b83c6e63cb34287e9c6a65` (52 rutas).

Se preservan los riesgos C19 (certificación empresarial, Fase 6), C26 (React #418 no reproducido; causa desconocida, seguimiento Fase 4.7) y C39 (logs internos y controles operativos, Fase 6). F1-REV-001 sigue parcialmente mitigado y fail-closed. Producción: NO-GO.


#### Huella final tras corrección de formato autorizada

Las pruebas dinámicas completas y ambos smokes se ejecutaron sobre la huella anterior `276089c4dacc346c9052f840d2b476bdf112559c06b83c6e63cb34287e9c6a65`. Después se eliminó únicamente un byte LF redundante al final de `src/admin/lib/action-observability.ts`: la salida JavaScript de TypeScript es idéntica, el prefijo restante coincide byte a byte y se repitieron `diff --check`, TypeScript, ESLint, `node --check` y `yarn test` con códigos 0 (73/73). La huella final pasa a `446555a994af808d369fbd81c2237a032c54b6951d82c36e2ff685ffa8f5c6ec`; las otras 51 rutas permanecen byte a byte idénticas. Por esta equivalencia no semántica, se reutiliza la evidencia de los dos smokes y CSP de la huella anterior, sin afirmar que se ejecutaron sobre la huella nueva.

## Decisiones de experiencia aprobadas en Fase 5.1 (sin nuevo ADR)

Estas decisiones registran el alcance autorizado para la implementación de experiencia; no asignan ni sustituyen identificadores ADR históricos:

- En `/nosotros`, reemplazar el formulario sin entrega por el canal comercial ya existente. Requiere selección explícita de sede y usa la asociación persistida sede-contacto. No incorpora backend, correo, API de WhatsApp, leads, CRM, captura adicional de datos personales ni envío automático. El mensaje general aprobado es: «Hola, Maderera San Judas Tadeo. Quisiera recibir información sobre sus productos y atención comercial en la sede [SEDE]. Gracias.» Los mensajes de producto y los datos empresariales existentes no cambian.
- Las fotografías referenciales no se presentan como instalaciones, personal o productos reales de la empresa; su identificación y texto alternativo deben ser veraces. Fotografías oficiales y metadata/Open Graph quedan pendientes de Fase 5.2.
- El trabajo de Fase 5.1 prioriza mobile-first para facilitar consultas comerciales. Accesibilidad es un requisito transversal y no se subordina a conversión.
- El color de texto de selección aprobado para la regla CSS existente es `#301803` sobre `#e05e16`. Chromium computó un contraste de 4.597585:1; la aprobación se limita a ese estado y no cambia la paleta general ni supone conformidad WCAG completa.

Las sedes, contactos, mensajes específicos de producto, relación compartida Chiclayo/Talara y ausencia de fallback silencioso siguen regidos por ADR-002, ADR-008 y COMMERCIAL_DATA.md. No se introducen datos comerciales nuevos.

## ADR-028 — Veracidad del contenido corporativo

Aprobado por el propietario para Fase 5.2.1. Las afirmaciones comerciales visibles deben corresponder a información verificable y aprobada. Cuando no se dispone de respaldo, se usa redacción neutral sobre el catálogo, las características publicadas, la disponibilidad declarativa por sede y los canales de atención existentes. No se infieren falsedad ni se añaden garantías, precios, certificaciones, sostenibilidad, fabricación, servicios logísticos o prestaciones no confirmadas. Las características técnicas persistidas se conservan. La revisión de contenido empresarial persistido y metadata continúa pendiente; no autoriza modificar la base real ni sus fixtures automáticamente.

## ADR-029 — Retirada de imágenes referenciales

Aprobado por el propietario para Fase 5.2.1. Las fotografías referenciales deben retirarse de la presentación corporativa mediante una solución visual que conserve DESIGN.md y no las sustituya por fotografías inventadas. La combinación A+B — composición tipográfica en Inicio y Nosotros, ilustración geométrica discreta en categorías y fallbacks neutrales para productos y sedes — fue aprobada expresamente como concreción de esta decisión. Los logos, fotografías auténticas autorizadas y archivos válidos cargados por el panel no se eliminan. Los valores existentes en `site_content`, galerías o productos no se sobrescriben ni se limpian automáticamente; la incorporación de material oficial requiere verificación de origen y derechos.

## ADR-030 — Indexación condicionada al estado operativo de sedes

Aprobado por el propietario. Una sede activa y operativa puede indexarse e incluirse en sitemap. Una sede activa marcada como próxima apertura conserva una ficha informativa accesible, sin indexación y fuera del sitemap; no se le inventan fecha, horario ni canal de contacto. Una sede inactiva no se publica ni indexa, y una inexistente conserva la respuesta de recurso no encontrado. Implementado y verificado localmente en Fase 5.2.2 usando el estado persistido existente, sin nuevos campos; las transiciones sintéticas se acreditan en la documentación de cierre. No implica indexación efectiva en buscadores externos.

## ADR-031 — Rastreo de imágenes públicas

Aprobado por el propietario. Los rastreadores pueden descubrir imágenes públicas válidas utilizadas por la web. La política de rastreo se implementó en Fase 5.2.2 sin modificar el Route Handler, la validación de rutas o archivos, `O_NOFOLLOW`, descriptores, formatos, límites, permisos, autorización, rate limiting, CSP, CSRF, `remotePatterns` ni controles del optimizador. No se publica el directorio físico, listados, temporales, backups ni contenido privado. Verificación local; no acredita rastreo externo.


## ADR-032 — Identificadores semánticos estables de Organization y Store

Organization usa el nombre comercial aprobado, el origen canónico efectivo y el identificador estable `<origen-canonico>/#organization`; se emite en Inicio. Store se emite únicamente para una sede existente, activa y no próxima. Su `@id` deriva de la URL canónica de la ficha con el fragmento `#store`, y `parentOrganization` referencia el `@id` de Organization. Los constructores reciben datos explícitos y no dependen de cookies, cabeceras Host ni sede seleccionada. Sin cambio de esquema. Verificado localmente con fixtures sintéticas; no implica validación empresarial ni indexación externa.

## ADR-033 — Omisión conservadora de datos empresariales no confirmados

Los datos estructurados solo incluyen propiedades respaldadas por el modelo y el contenido público aplicable. En esta etapa se omiten `areaServed`, `telephone`, horarios estructurados y componentes geográficos no confirmados. La dirección persistida no vacía se representa como texto y conserva el valor visible; no se infieren localidad, región, país, código postal o coordenadas. El canal WhatsApp, teléfonos persistidos y horarios visibles siguen intactos en la interfaz y administración. Las propiedades legales, canales de llamada y horarios especiales esperan confirmación empresarial.

## ADR-034 — Imágenes públicas en datos estructurados

Store solo puede incluir una imagen seleccionada por la política pública existente cuando resulta elegible y apropiada; las referencias conocidas retiradas, referencias inválidas y composiciones decorativas se omiten. La validación técnica de una referencia no certifica su autenticidad empresarial. Se reutiliza la lista exacta existente y no se amplía el bloqueo por hostname. Alcance implementado y verificado para Store en Fase 5.2.3.1; Product se evaluó e implementó en Fase 5.2.3.2.1 conforme a ADR-036; su aceptación local no acredita autenticidad empresarial.

## ADR-035 — Identidad canónica y propiedades de Product

Product es una entidad independiente con `@id` formado por la URL canónica de su ficha más `#product`. Se omiten `brand`, `manufacturer` y relaciones empresariales no confirmadas, identificadores comerciales no respaldados y propiedades de oferta. `description` reproduce solo texto persistido público no vacío. Implementado con el constructor tipado de Fase 5.2.3.2.1; revisión empresarial del contenido persistido pendiente.

## ADR-036 — Imágenes estructuradas de Product

`Product.image` deriva únicamente de la imagen principal de la ficha mediante `publicDisplayImage` y el origen canónico. Se excluyen referencias retiradas por la política común, referencias inválidas, logos y la imagen corporativa Open Graph. No se consulta la galería ni se emiten fallbacks gráficos como fotografías. La aceptación técnica de una referencia no acredita su autenticidad. Store mantiene el alcance definido en ADR-034.

## ADR-037 — Propiedades técnicas y alcance comercial de Product

Los atributos estructurados se limitan a valores visibles en la ficha: textos elegibles y dimensiones positivas en milímetros mediante `PropertyValue`; no se reinterpretan unidades ni orientaciones. Se omiten valores vacíos y propiedades que la ficha no presenta. No se emiten ofertas, precios, stock, reseñas ni valoraciones. BreadcrumbList conserva la jerarquía pública existente. Implementado y verificado con datos sintéticos en Fase 5.2.3.2.1.

## ADR-038 — Paginación de servidor, offset y orden determinista

Las categorías públicas usan offset pagination de servidor con un tamaño fijo de 24 productos. El orden comercial existente se conserva y `id` actúa como desempate único. El total filtrado y la página se leen dentro de una transacción breve para mantener coherencia en una petición; las escrituras concurrentes pueden esperar a su cierre. La navegación entre peticiones no representa una instantánea estable ante inserciones, eliminaciones o cambios de orden. No se añadieron índices ni se modificó el esquema.

## ADR-039 — Parámetros, navegación, filtros y sede

`page` usa gramática decimal positiva estricta; ausente representa la primera página y `page=1` se normaliza a la URL sin ese parámetro mediante redirección permanente interna. Entradas inválidas, repetidas y páginas fuera de rango responden 404. Los enlaces preservan filtros válidos y el contexto de sede; cambiar filtros o sede reinicia la página. La sede conserva su papel de contexto comercial y no se convierte en filtro de productos. La URL es la fuente de verdad para historial y recarga.

## ADR-040 — Canonical, robots, sitemap y descubrimiento de páginas

Las páginas de categoría válidas sin filtros conservan indexabilidad y tienen canonical propio, incluida cada página paginada. Variantes filtradas, también cuando están paginadas, usan `noindex, follow` y canonical normalizado que conserva filtros y página, sin sede ni parámetros no reconocidos. `page` no crea un nivel en BreadcrumbList. El sitemap conserva categorías base y productos elegibles; no incluye páginas paginadas ni combinaciones de filtros. Los enlaces HTML de paginación permiten descubrir los productos sin ampliar el sitemap.

## ADR-041 — Lectura consistente del catálogo paginado mediante una sentencia SQL parametrizada

**Estado: aprobado para el alcance de lectura pública paginada de categorías.**

La consulta anterior ejecutaba `count` y `findMany` en una transacción interactiva de Prisma sobre SQLite. La evidencia de diagnóstico mostró que el motor iniciaba las transacciones examinadas mediante `BEGIN IMMEDIATE`; bajo cinco lecturas concurrentes se observaron P1008. El mecanismo también se reprodujo en lecturas simples, con clientes independientes y con fixtures pequeñas. No se recuperó una correlación individual de los errores HTTP originales con una consulta concreta.

Se reemplaza únicamente la recuperación de una categoría paginada por una sentencia `SELECT` SQLite parametrizada construida con `Prisma.sql` y `Prisma.join`. La sentencia obtiene total, página ordenada por `nombre ASC, id ASC`, un máximo de 24 productos, datos de categoría y disponibilidades de los productos de esa página en un mismo snapshot. El total permanece disponible cuando no hay filas para la página. Prisma continúa siendo el ORM de la aplicación y se preservan las transacciones administrativas y las demás lecturas.

Los filtros y el offset se enlazan como parámetros; nombres físicos y orden son estáticos. Los booleanos incluidos en esta lectura proyectan la clase SQLite con `typeof()` y el entero, y el adaptador acepta exclusivamente almacenamiento `integer` y valores Prisma `bigint` 0 o 1. No se normalizan valores inválidos ni se convierten errores de persistencia en catálogos vacíos. Los enums, aliases, relaciones y tipos requeridos también se validan antes de entregar los resultados a los componentes.

El snapshot cubre el total, los productos y sus disponibilidades agregadas. Datos independientes de la selección de sede/contacto del layout quedan fuera; no se promete consistencia global de toda la respuesta ni estabilidad entre solicitudes diferentes mientras cambian los datos. El SQL depende de las tablas y columnas físicas de SQLite y requiere pruebas de regresión ante cambios de esquema. No se agregan dependencias, índices, migraciones ni cambios de esquema o configuración.

La verificación local del candidato terminó con TypeScript y ESLint sin errores (cinco advertencias preexistentes), `yarn test` 91/91 y ambos smokes sintéticos con código 0. El smoke con cotizador desactivado comprobó 420 solicitudes HTTP concurrentes, todas correctas, además de límites de catálogo y rechazo de `destacado=2`. La reaceptación comparativa de rendimiento, la ejecución de Chromium específica sobre el candidato definitivo y la calibración productiva quedan para Fase 5.2.4.2.3; esta aprobación no autoriza producción. Evidencia de diagnóstico causal y prototipo: `/tmp/sjt-f5242113-20261219/evidence/`.

## ADR-042 — Un origen operativo por instalación

Fase 6.2, decisión local pendiente de revisión. La URL pública de SEO permanece en https://madererasanjudastadeo.com para metadata, JSON-LD, robots y sitemap. El POST de imágenes requiere el origen del navegador que inicia la sesión. Usar la canónica para ese control impedía las cargas durante la revisión privada.

Compose deriva AUTH_URL de DOMAIN. Auth.js y las cargas comparten el mismo sitio y no hay un segundo consumidor con origen independiente. Reutilizar AUTH_URL evita divergencias entre dos variables. En producción pública getUploadOrigin exige literalmente https://theedudev.com o https://madererasanjudastadeo.com según la instalación. Solo el valor configurado puede pasar. Ausencia, puerto explícito en configuración, ruta o valor ambiguo cierran la carga con 403 tras la admisión por frecuencia. El Origin de navegador admite mayúsculas y el puerto estándar explícito según el contrato anterior. No se decide por Host, Referer o cabeceras del proxy. Se conserva el laboratorio local con marcador, permisos y coincidencia de orígenes, y el contrato de desarrollo.

## ADR-043 — Renderizado por solicitud de categoría, producto y sede

Fase 6.2.1. En Next 15.5.29 una compilación con las tres consultas de generateStaticParams vacías dejó las rutas parametrizadas en dynamicRoutes de prerender-manifest.json. Al llegar el primer slug el intento de generación estática falló en cookies() del layout público. Categoría también espera searchParams en metadata y página. En la construcción con slugs, Next detectó el uso dinámico durante el build y evitó ese fallback. El contraste se repitió con el mismo runtime sintético.

Se establece revalidate = 0 solo en esas tres páginas. Producto y sede dependen de la preferencia de sede del layout. Categoría además requiere filtros y página de la solicitud. Se conservan dynamicParams, generateStaticParams, generateMetadata, notFound y la deduplicación React cache por render. El coste es renderizar por solicitud sin ISR de página completa, como en la referencia con slugs. Sitemap conserva su política propia. Poblar la base de build introduciría una dependencia de datos y seguiría fallando cuando alguna tabla quedase vacía. Forzar todo el layout dinámico ampliaría el alcance. Omitir las cookies perdería contexto de sede. No se interceptan excepciones de Next.

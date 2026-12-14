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

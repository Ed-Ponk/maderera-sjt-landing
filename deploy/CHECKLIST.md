# Checklist previo al despliegue de SJT v1.0

Pendiente de aprobación y validación. Rigen [ADR-005 a ADR-007](../docs/production/DECISIONS.md) y el [procedimiento de entorno](../docs/production/ENVIRONMENT.md). Las plantillas Nginx antiguas no están listas para instalar.

## Matriz para consultar al proveedor de hosting o cPanel

El proveedor debe confirmar cada punto por escrito o mediante evidencia del plan contratado. La disponibilidad local de herramientas no demuestra compatibilidad del hosting.

| Necesidad | Evidencia o pregunta | Estado |
|---|---|---|
| Node y Yarn | Versiones, arquitectura, gestor de paquetes y posibilidad de ejecutar next start | Pendiente |
| SSR | ¿Proceso Next persistente detrás de proxy con páginas dinámicas y /_next? | Pendiente |
| Server Actions | ¿Se conservan método POST, origen, host, cookies y cabeceras de proxy? | Pendiente |
| Route Handlers | ¿Se admiten API, multipart y entrega de /uploads? Revisar límite de cuerpo de 6 MiB para archivos de hasta 5 MiB | Pendiente |
| Prisma y SQLite | Linux, arquitectura, OpenSSL, motores nativos, sqlite3, bloqueo local y permisos de escritura | Pendiente |
| Sharp | Compatibilidad de binarios, libvips y límites de memoria para imágenes | Pendiente |
| Persistencia | Directorios privados y volúmenes locales fuera de releases para base, imágenes y copias. Cuota, inodos y copia externa | Pendiente |
| Variables | ¿Se pueden separar build, ejecución y cron, con secretos privados y entorno común para aplicación y backup? | Pendiente |
| Supervisión | Una única instancia, reinicio tras fallo o reinicio del servidor, sin suspensión incompatible | Pendiente |
| Terminal | SSH o equivalente para generar cliente, validar, recuperar y revertir | Pendiente |
| Cron | Usuario, zona horaria, permisos, Bash, PATH de Node y sqlite3, tsx y notificación de fallos | Pendiente |
| HTTPS | Certificados y renovación para el origen canónico y variantes que deban redirigir. Revisar HSTS antes de incluir otros hosts | Pendiente |
| Administración | /admin y /admin/login en el dominio principal. Subdominio administrativo excluido por ADR-006 | Sin requisito de subdominio |
| Logs | Acceso y rotación de registros de aplicación, proxy y tareas. Alertas y protección de secretos | Pendiente |
| Recursos | CPU, RAM, disco, tiempo máximo de compilación y ejecución, acceso a fuentes y alternativa de build compatible | Pendiente |

## Pendientes de Fase 3 · producción NO-GO

- [ ] Ensayar la [migración](../docs/production/MIGRATIONS.md) en copia autorizada y validar la [incorporación comercial](../docs/production/COMMERCIAL_DATA.md).
- [ ] Revisar los [riesgos residuales](../docs/production/STABILIZATION_PLAN.md). Mantener QUOTATIONS_ENABLED=false y BACKUP_RETENTION=disabled.

## Fases 4.1 y 4.1.1 · Pendientes antes de distribuir

- [ ] Repetir la [revisión de dependencias](../docs/production/SECURITY_DEPENDENCIES.md) con el lockfile candidato y comparar avisos de producción y desarrollo.
- [ ] Asignar responsable de los tres avisos abiertos de effect y minimatch. Mantener seguimiento periódico y documentar la reevaluación de cada aviso antes del lanzamiento y ante los cambios indicados en el [inventario](../docs/production/SECURITY_DEPENDENCIES.md).
- [ ] Validar Windows nativo por separado si se incorpora. Verificar plataforma, límites de recursos y aislamiento de CI/CD. Excluir credenciales de publicación de trabajos con entradas externas y verificar el artefacto antes de distribuirlo.
- [ ] Comprobar Sharp, SWC y motores de Prisma en destino.
- [ ] Evaluar y autorizar por separado la migración mayor antes del fin del soporte de seguridad de Next 15 el 31 de enero de 2027. Mantener producción NO-GO.

## Controles de Fases 6 y 7

- [ ] Verificar el entorno, la instancia única, DATABASE_URL, IMAGES_ROOT, BACKUP_DIR y permisos. Excluir semillas, db push y el Compose experimental.
- [ ] Aprovisionar SJT_DATA_ROOT y BACKUP_DIR privados con cuenta exclusiva. Verificar permisos, almacenamiento persistente local, ausencia de enlaces y separación de SQLite, imágenes y copias.
- [ ] Resolver F0-ENV-003 en Fase 6. Confirmar que el ejecutor funciona sin depender accidentalmente de tsx ausente en una instalación productiva.
- [ ] Gestionar BACKUP_HMAC_KEY fuera del código, separada por entorno y accesible solo al trabajo de respaldo. Verificar manifiesto v2, autenticación, copia externa y restauración de SQLite e imágenes en destino nuevo.
- [ ] Mantener BACKUP_RETENTION desactivada hasta confirmar aislamiento, /proc/self/fd, reloj, retención aprobada y pruebas de concurrencia. Preservar conjuntos antiguos. Vigilar advertencias, capacidad, bloqueos, .pending-* y .retiring-*.
- [ ] Ensayar recuperación, retención y rollback en aislamiento antes de programar cron. Seguir [las instrucciones de recuperación y sus límites](../docs/production/ENVIRONMENT.md).
- [ ] Sustituir plantillas antiguas, validar proxy, HTTPS, redirecciones y dominio de ADR-007. Sin cambios de DNS ni correo sin autorización específica.
- [ ] Comprobar Auth.js, /admin, cookies, expiración, noindex, permisos y subida autenticada cercana al límite.
- [ ] Validar inicio, catálogo tras redirección, sedes, imágenes, contacto por sede, robots y sitemap. Revisar logs y recuperación tras reinicio.
- [ ] Obtener aprobación de lanzamiento independiente.

## Autorización administrativa

- [ ] Repetir en entorno sintético la [matriz de acceso](../docs/production/AUTHORIZATION.md) con ambos roles, cotizador en ambos estados y Chromium obligatorio. Exigir persistencia de las operaciones permitidas y ausencia de cambios en datos y archivos tras denegaciones.
- [ ] Verificar con la misma sesión la pérdida de acceso tras baja o eliminación. Revisar por separado las limitaciones de revocación y concurrencia antes del lanzamiento. Producción NO-GO.

## Sesiones y administración segura

- [ ] Validar [0003_session_version](../docs/production/MIGRATIONS.md) sobre copia autorizada con respaldo probado, detener escritores antiguos y exigir nuevo login.
- [ ] En Fase 6 diseñar, autorizar y ensayar la [recuperación del único ADMIN](../docs/production/AUTHENTICATION.md) sin depender de una sesión. En Fase 7 verificar el ensayo y exigir su aprobación antes del lanzamiento. Revisar credenciales históricas incompatibles sin solicitar contraseñas en texto plano.
- [ ] Repetir revocación en dos contextos, protección concurrente del último administrador y comprobación de permisos tras restauración. No habilitar producción con estos controles pendientes.

## Frontera de red y capacidad de Fase 6

- [ ] Mantener SJT_CLIENT_IP_MODE=off hasta acreditar el [contrato de proxy](../docs/production/ABUSE_PROTECTION.md) en todos los dominios. Verificar puertos, redes, IPv4 e IPv6 y acceso directo al origen bloqueado desde Internet.
- [ ] Resolver la dirección en el proxy de confianza. Sobrescribir siempre X-SJT-Client-IP con un literal único, eliminar los valores del cliente y comprobar solicitudes duplicadas y ausentes antes de activar single-proxy.
- [ ] Confirmar un proceso y un contexto compartido, verificar reinicios y calibrar los seis presupuestos y cuatro plazas de bcrypt en el VPS. Comprobar límites de cuerpos, rotación y privacidad de logs del proxy. Revalidar en Fase 7. Producción NO-GO.

## Imágenes de Fase 4.5

- [ ] Repetir la [matriz de imágenes](../docs/production/IMAGE_SECURITY.md) en el destino real: Instalación con caché vacía, cuerpo de 6 MiB y archivo de 5 MiB antes y después del proxy, formatos y animaciones, 6000 px y 24.000.000 px.
- [ ] Calibrar memoria, CPU, dos plazas Sharp y plazos de 30 y 10 segundos en el VPS. Confirmar que no hay cola, publicación tardía ni resultados de una imagen interrumpida.
- [ ] Verificar `IMAGES_ROOT` y staging hermanos en volumen persistente, directorios `0700`, archivos `0600`, enlaces exclusivos, entrega por descriptor y limpieza solo del temporal propio.
- [ ] Ensayar respaldo y restauración con integridad de SQLite, claves foráneas, cinco referencias compartidas, SHA-256 y handler HTTP real. Exigir ventana sin escrituras; `requireIdle()` no sustituye la coordinación.
- [ ] Confirmar que las imágenes publicadas antes de asociarse y los nombres aleatorios no se tratan como autorización. Revisar exposición de URL, logs y caché inmutable en Fase 7.

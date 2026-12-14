# Protección contra abuso · Fase 4.4

Base `bb74ffa426fd267f6c1b001b5833afaaf16f4ca3`. Aplican [ADR-016 a ADR-019](DECISIONS.md), la [política de sesiones](AUTHENTICATION.md) y los [permisos](AUTHORIZATION.md). Producción NO-GO.

## Admisión

El [motor de servidor](../../src/admin/auth/rate-limit.ts) utiliza tiempo monotónico en milisegundos. Cada marca cuenta mientras su antigüedad sea estrictamente menor que la ventana. La configuración de las cuotas reside en código.

| Dimensión | Claves | Plazas por clave | Ventana | Consumo |
|---|---:|---:|---:|---|
| login.identity | 1024 | 5 | 15 min | Fallos completados y reservas activas |
| login.ip | 1024 | 20 | 15 min | Admisiones con IP confiable |
| login.global | 1 | 60 | 1 min | Admisiones |
| upload.user | 256 | 20 | 1 min | Usuario persistente con destino autorizado |
| upload.ip | 256 | 30 | 1 min | Admisiones preliminares con IP confiable |
| upload.global | 1 | 60 | 1 min | Admisiones preliminares |

Cada contexto de servidor mantiene un registro en globalThis bajo Symbol.for("sjt.admin.abuse.v1"). Se comparte entre solicitudes y bundles de ese contexto. Otros procesos, máquinas, workers o contextos aislados tienen presupuestos propios. Un reinicio pierde el historial. No existe una interfaz HTTP de administración de contadores.

Los identificadores se derivan con HMAC-SHA-256, namespace y clave aleatoria local de 32 bytes independiente de AUTH_SECRET. Las entradas del HMAC se acotan a 1024 unidades UTF-16. El [proveedor](../../src/admin/auth/config.ts) comparte la conversión a minúsculas y recorte de correo con el verificador. Antes de normalizar un correo original extraordinariamente largo se comprueban los presupuestos preliminares y la clave común. Si la normalización devuelve una dirección ordinaria, se comprueba y carga esa identidad para no conceder otro presupuesto por añadir espacios. Las restantes entradas largas comparten clave. El análisis del cuerpo y la normalización histórica pueden tener coste proporcional a su longitud. No se recorta la contraseña.

Solo se admiten cuatro verificaciones simultáneas. No hay cola. En un turno síncrono se comprueban las plazas y todos los presupuestos aplicables antes de contabilizar. Cada verificación posee un símbolo único. El bloque finally retira su pendiente y libera la plaza. El éxito conserva los fallos anteriores. Un fallo o excepción cuenta desde su finalización. Los intentos en curso siguen ocupando plaza e identidad aunque expire la ventana de admisiones. Un verificador que nunca termine retendría una de las cuatro plazas. Las denegaciones no prolongan ventanas. SQLite, bcrypt, comparación ficticia, segunda lectura y JWT siguen el flujo de Fase 4.3.

El [POST de imágenes](../../src/app/api/uploads/route.ts) consume primero global e IP, incluso si después devuelve 401, 403 o 400. Solo tras comprobar en SQLite la identidad, el rol, el estado, la versión y el destino se aplica el presupuesto del usuario. Ambas etapas preceden a formData, arrayBuffer, Sharp y escritura. El GET público y las asociaciones sin procesamiento quedan fuera.

## Memoria y registros

Hay 2560 claves dinámicas, dos globales y hasta 38520 posiciones lógicas. El orden de cada Map sirve de índice por última marca completada. Cada admisión limpia incrementalmente hasta 32 claves vencidas entre sus dimensiones y filtra marcas de las claves consultadas. Se omiten las reservas activas y nunca se expulsa una clave vigente. Si no queda espacio se rechazan claves nuevas hasta recuperar capacidad. Sin tráfico no se programan tareas. Los tamaños son cotas estructurales, no mediciones de memoria de V8.

Los eventos solo incluyen categoría y alcance. Hasta 30 detalles por minuto entre ambas superficies y un resumen como máximo por minuto cuando vuelve a haber tráfico, con acumulador saturado y sin cola de eventos. El logger de Auth.js omite el duplicado CredentialsSignin y conserva la categoría de errores inesperados. No se registran cuerpos, credenciales, rutas privadas, correos, IP ni claves derivadas en los eventos. Revisar también los logs externos en Fase 6.

Login conserva CredentialsSignin y el mensaje genérico. La equivalencia de mensajes no elimina diferencias de tiempo. Upload devuelve 429 sin caché con Retry-After entero en segundos, redondeando hacia arriba con mínimo uno y usando la espera mayor en la etapa. La espera por saturación es conservadora. No garantiza la admisión futura. El cliente detiene el lote y conserva las imágenes completadas.

## Frontera de red

[Configuración](ENVIRONMENT.md) y [requisitos de despliegue](../../deploy/CHECKLIST.md). En off se ignoran todas las cabeceras de IP. En single-proxy solo se acepta X-SJT-Client-IP como literal único de hasta 45 caracteres. [Validación](../../src/admin/auth/client-ip.ts) con isIP y canonicalización IPv6, incluida equivalencia IPv4-mapped. Se rechazan listas, puertos, zonas, CIDR, cabeceras combinadas y ausencias. Login rechaza genéricamente y upload responde 503. Las duplicadas deben eliminarse también en el borde antes de que una capa pueda colapsarlas.

Mantener off en producción hasta comprobar origen cerrado, sobrescritura por el proxy de confianza, puertos y redes, cadena de proxies, todos los dominios y topología de instancia única. Recalibrar cuotas y concurrencia en el VPS. Persisten riesgo de restricción deliberada de cuentas, IP compartidas, saturación global, rotación IPv6 y cuerpos recibidos antes del limitador. Fase 4.5 conserva los recursos de Sharp. Siguen pendientes la recuperación operativa, tres avisos de desarrollo y las limitaciones de certificación de plataforma y CI/CD.

## Reproducción

Durante la verificación de Fase 4.4 faltaban paquetes de Sharp en la caché predeterminada de Yarn. La instalación offline con lockfile congelado se completó con la caché íntegra conservada de Fase 4.1.1. En Fase 6 se deberá ensayar la instalación productiva desde registros autorizados con caché inicial vacía y comprobar que se reproduce sin rutas temporales, cachés históricas de una máquina concreta ni artefactos locales no reproducibles.

Desde el worktree con dependencias instaladas, caché offline completa del lockfile, SJT_CHROMIUM apuntando al ejecutable y YARN_CACHE_FOLDER si corresponde, ejecutar lo siguiente. No usar datos comerciales.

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

Ejecutar por separado los siete ensayos de [Auth.js](AUTHENTICATION.md). Los dieciséis escenarios de integridad forman parte de las garantías anteriores. Los [ensayos deterministas](../../tests/abuse.test.ts) usan instancias privadas. La [integración](../../tests/usuarios.test.ts) sustituye la sesión, usa SQLite y observa lecturas del cuerpo, diez tablas, inventario de archivos e invalidaciones. [Chromium](../../tests/admin-e2e.mjs) autentica usuarios reales sintéticos y compara además el contenido de archivos. Chromium OMITIDO invalida la ejecución.

El smoke con cotizador habilitado lanza además [el ensayo HTTP](../../tests/proxy-http.mjs) tras cerrar el servidor principal. El hijo usa el mismo build en dos listeners de loopback, proxy de sobrescritura y origen, cookies de Auth.js y reloj monotónico adelantado solo en el proceso del ensayo. No hay cambios en los valores de los límites ni mecanismos de reloj controlables por petición. Se comprueba que el registro observado tras upload persiste durante el callback de Credentials. Esta evidencia local no certifica el VPS.

## Matriz de aceptación local

| Nº | Criterio | Evidencia | Resultado |
|---:|---|---|---|
| 1 | HEAD | bb74ffa426fd267f6c1b001b5833afaaf16f4ca3 | PASS |
| 2 | Limpieza inicial | Cinco estados Git sin cambios | PASS |
| 3 | Referencias | Cinco hashes protegidos idénticos | PASS |
| 4 | Historial | 13 commits desde 8709fe3 | PASS |
| 5 | Diagnóstico | Revisar Credentials.authorize, POST de uploads y rate-limit en la base | PASS |
| 6 | Superficies | Credentials, uploads, middleware excluye API, GET público separado | PASS |
| 7 | Aprobación | ADR-016 a ADR-019 autorizados | PASS |
| 8 | Dependencias | SHA-256 de ambos manifiestos idénticos | PASS |
| 9 | Prisma | Sin diff en prisma | PASS |
| 10 | Configuración | ipMode rechaza vacío y valores desconocidos | PASS |
| 11 | Login | Chromium y callback de Credentials con CSRF | PASS |
| 12 | Antes de bcrypt | LOGIN_PRE_BCRYPT_LIMIT_OK y verificador prohibido ante rechazo | PASS |
| 13 | Identidad | Cinco fallos, variantes del correo y rechazo de credencial correcta | PASS |
| 14 | IP login | LOGIN_HTTP_IP_OK local, pendiente VPS | PASS |
| 15 | Global login | Sesenta admisiones con IP distintas y rechazo siguiente | PASS |
| 16 | Cuenta sin bloqueo persistente | Snapshot de tablas y login posterior | PASS |
| 17 | Recuperación | LOGIN_HTTP_RECOVERY_OK y UPLOAD_HTTP_RECOVERY_OK | PASS |
| 18 | Autenticación | CredentialsSignin y mensaje uniforme en Chromium | PASS |
| 19 | Carga | SHARP_UPLOAD_PUBLIC_OK y permisos VENDEDOR | PASS |
| 20 | Usuario | Veinte lecturas admitidas y rechazo posterior | PASS |
| 21 | IP upload | Treinta admisiones preliminares y 429 en loopback | PASS |
| 22 | Global upload | Sesenta admisiones y rechazo independiente de usuario | PASS |
| 23 | Aislamiento | RATE_LIMIT_ISOLATION_OK | PASS |
| 24 | Antes del procesamiento | Recuento de formData y 429 antes de sesión al agotar global | PASS |
| 25 | Persistencia | UPLOAD_LIMIT_NO_EFFECTS_OK y snapshot con contador de caché | PASS |
| 26 | Cabeceras | UNTRUSTED_IP_HEADERS_OK, duplicadas, HTTP 503 | PASS |
| 27 | IP canónica | IPv4, IPv6 y mapped, puertos y zonas rechazados | PASS |
| 28 | Sin IP | Chromium con modo off y límites individuales y globales deterministas | PASS |
| 29 | Proxy local | PROXY_CONTRACT_LOCAL_OK, verificación de infraestructura pendiente | PASS |
| 30 | Memoria | Límites de Map, cuatro símbolos activos y resumen saturado | PASS |
| 31 | Limpieza | 256 claves, primera limpieza de 32 y siete posteriores | PASS |
| 32 | Concurrencia | LOGIN_RESERVATION_CONCURRENCY_OK, excepción y finalización tardía | PASS |
| 33 | Saturación | RATE_LIMIT_CAPACITY_OK, mil claves adicionales rechazadas | PASS |
| 34 | Respuestas | Retry-After, no-store, BATCH_STOP_OK y contrato Auth.js | PASS |
| 35 | Registros | SECURITY_LOG_REDACTION_OK y alcance cerrado | PASS |
| 36 | Sesiones y permisos | E2E por roles, renovación, revocación y logout | PASS |
| 37 | Análisis | tsc sin errores, ESLint sin errores y siete avisos previos | PASS |
| 38 | Suite | 39 anteriores y siete nuevas, sin omisiones | PASS |
| 39 | Regresiones | Tres recorridos obligatorios con diez rutas cada uno, ambos estados, migraciones, Fase 0, siete ensayos Auth.js y dieciséis escenarios anteriores | PASS |
| 40 | Restricciones | Documentación, diff y revisión de referencias, sin cambios productivos | PASS |

F4-REV-006 queda mitigado en la aplicación de instancia única con validación productiva pendiente. F4-REV-013 y F4-REV-014 quedan parcialmente tratados en configuración de IP y registros del limitador. F4-REV-015 conserva seguimiento abierto. No se modifican los cierres anteriores.

El ensayo ampliado con cotizador activo comprobó SHARED_COMPILED_STATE_OK y SHARED_LOG_BUDGET_OK en el servidor compilado. Un evento de upload y 29 de login agotaron las 30 emisiones detalladas comunes. AUTHENTICATED_UPLOAD_HTTP_RECOVERY_OK comprobó un 429 por usuario, avanzó el reloj del hijo y repitió la carga con la misma cookie. Verificó la entrega pública WebP de la imagen sintética de ocho píxeles de ancho.

Fase 4.5 conserva este motor y sus presupuestos sin cambios. La recepción de imágenes consume global e IP antes de la sesión, añade el presupuesto de usuario después de autorizar destino y solo después lee el cuerpo, transforma y publica. Las dos plazas de Sharp no sustituyen ni amplían las cuatro plazas de verificación. Los diecinueve marcadores de esta fase y los siete ensayos de Auth.js se conservan; véase [seguridad de imágenes](IMAGE_SECURITY.md).

Huella conjunta de las 14 rutas cambiadas o nuevas sin Markdown, incluida .env.example, y package.json y yarn.lock. Ordenar las 16 rutas relativas por nombre, concatenar por cada una el SHA-256 hexadecimal en minúsculas de sus bytes, un espacio, su ruta y LF. El SHA-256 de ese texto UTF-8 es `9e15f27d6dfd0ec6a898e9d4c38fab0a2afa957be27ee915a0d3132cd2fb5e11`.

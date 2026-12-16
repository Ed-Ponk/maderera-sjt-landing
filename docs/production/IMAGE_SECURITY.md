# Seguridad de imágenes · Fase 4.5

[Decisiones](DECISIONS.md) · [Plan y evidencia](STABILIZATION_PLAN.md) · [Protección contra abuso](ABUSE_PROTECTION.md) · [Entorno](ENVIRONMENT.md) · [Checklist](../../deploy/CHECKLIST.md)

Cierre formal de Fase 4.5 en el alcance autorizado. Los 40 criterios están acreditados con las precisiones de esta fase. `FASE 4.5: PASS — CERRADA`; `FASE 4: EN PROGRESO`; `PRODUCCIÓN: NO-GO`; `SIGUIENTE FASE: 4.6 — PENDIENTE DE AUTORIZACIÓN`. No hay despliegue ni datos comerciales implicados.

## Cómo verificar

1. Comprobar rama, HEAD, referencias protegidas y manifiestos contra el apartado 1.
2. Ejecutar los nueve comandos del apartado 20 con el entorno aislado indicado.
3. Contrastar la matriz del apartado 21. Toda limitación mencionada forma parte del cierre, no una omisión.

## 1. Inventario

Rama `estabilizacion/fase-4-seguridad`, HEAD `cd5561b51adba4d2be0217c732775162aba98cee`, 16 commits desde Fase 3. Antes de los cambios de esta fase el worktree estaba limpio. Las cinco referencias protegidas permanecen intactas: `master=c1efa5a09556057f0e257c06a6cb15a3519bb277`, fase 0 `f9e4a76956d74c8ca083b3e3b36f0b555993d0d2`, fase 1 `9082edd038e77d735abd0cd3454bab6cd2bb4db6`, fase 2 `ac251235f871304fab4fed3faae6a3e8e1170e22` y fase 3 `8709fe37fd97af0a968afa2c1715649dd2210a2c`. Los cinco worktrees autorizados siguen limpios salvo el de Fase 4, que contiene los cambios funcionales y documentales pendientes.

Los manifiestos no cambiaron: `package.json=754babcc2645470ee72aa92d3ee26f885ec0a4056a4d7c34b3a2361f2fa2bf17` y `yarn.lock=9a315b5be00beb7f1fc0019f9eff1c5f936f7d3ffa82ca0b325265415cf56f4e`. No se ejecutaron commits, staging ni operaciones destructivas de Git.

| Superficie | Archivos | Cambio |
|---|---|---|
| Contrato de entrada | `src/admin/lib/image-input.ts` | Nuevo. Cabeceras, lectura acotada, multipart, formatos y geometría. |
| Procesamiento | `src/admin/lib/image-processing.ts` | Nuevo. Dos plazas, plazo nativo y transformación Sharp. |
| Política de referencias | `src/admin/lib/image-reference.ts` | Nuevo. Clasificación por destino y nombres generados. |
| Almacenamiento | `src/admin/lib/images.ts` | Escritura segura, enlace exclusivo y descriptor validado. |
| Recepción | `src/app/api/uploads/route.ts` | Orden de límites, autenticación, autorización y transformación. |
| Entrega | `src/app/uploads/[...path]/route.ts` | Lectura por descriptor, cabeceras y cierre. |
| Acciones | `src/admin/productos/actions.ts`, `src/admin/sedes/actions.ts`, `src/admin/content/actions.ts` | Referencias nuevas y compatibilidad histórica. `productoSede` conserva el `upsert` original. |
| Interfaz y render | `src/admin/productos/ImageUploader.tsx`, páginas públicas y paneles | Uso centralizado de `imageKind` y `displayImage`. `src/admin/content/content.ts` conserva las claves de contenido. |
| Respaldos | `scripts/backup.ts`, `scripts/test-environment.py` | `requireIdle()` y restauración comprobada con el handler real. |
| Inventario | `scripts/image-inventory.ts` | Nuevo. Lectura sola de SQLite y archivos. |
| Pruebas y runners | `tests/images.test.ts`, `tests/usuarios.test.ts`, `tests/proxy-http.mjs`, `scripts/verify-phase1.py` | Siete pruebas nuevas, diez escenarios históricos y evidencia HTTP. |

No se modificaron `prisma/schema.prisma`, migraciones, semilla, dependencias, variables reales ni funciones de autenticación o autorización.

## 2. Flujo

`POST /api/uploads?target=<productos|sedes|contenido>` aplica primero los presupuestos global y de IP de Fase 4.4, después exige sesión vigente, rol y destino autorizado, y solo entonces el presupuesto de usuario. Acto seguido adquiere una plaza, lee el cuerpo, transforma la imagen y publica el resultado. La adquisición de plaza precede a `formData`, `arrayBuffer`, Sharp y cualquier escritura. El getter público no consume presupuestos de carga.

Un VENDEDOR solo puede enviar `productos`. ADMIN puede usar los tres destinos. Una IP no confiable obligatoria produce 503 antes de crear `FormData`. La secuencia se conserva respecto a la Fase 4.4.

## 3. Multipart

Solo se admite `multipart/form-data` con un límite permitido de hasta 70 caracteres, un único campo `file` y ningún campo adicional. Se rechazan preámbulo, epílogo, cabeceras de más de 8192 bytes y archivos vacíos. La evidencia `IMAGE_MULTIPART_CONTRACT_OK` verifica tamaños límite, partes duplicadas, campos extra y ausencia de archivo. Las respuestas son 400, 413 o 422 según el motivo.

## 4. Parámetros

El archivo está limitado a 5 MiB (`5242880` bytes) y el cuerpo HTTP a 6 MiB (`6291456` bytes). `Content-Length` se valida como decimal y se usa solo como pista preliminar: el contador real se incrementa por fragmento y se cancela la lectura al superar el límite. `Content-Encoding` distinto de `identity` se rechaza. El plazo de recepción es de 30 segundos con reloj monotónico. `readBody` no retiene un objeto por fragmento. La evidencia `IMAGE_BODY_LIMIT_OK` comprueba fragmentos exactos, exceso de un byte, cancelación y expiración.

El buffering previo de Next.js y del proxy sigue pendiente de Fase 6; por eso el criterio 12 se acredita solo en el alcance de la aplicación. No se exponen parámetros de ajuste de presupuestos ni de concurrencia.

## 5. Formatos

Se admiten exclusivamente JPEG, PNG y WebP estáticos cuando el MIME declarado coincide con la firma y la estructura. El inspector recorre longitudes de los contenedores, valida CRC de chunks PNG, cuenta bloques de imagen WebP y recorre marcadores JPEG sin seguir texto libre. Se rechazan truncamientos, corrupción, firmas engañosas, flujos concatenados, MPF y cabeceras incompletas antes de confiar en los metadatos de Sharp.

APNG se detecta por `acTL`, `fcTL` y `fdAT`; WebP animado por `ANIM`, `ANMF` o el bit de animación de `VP8X`; TIFF multipágina y cualquier archivo con más de una página se rechazan. `pages: 1` de Sharp se conserva como defensa adicional, no como único mecanismo. La evidencia `IMAGE_FORMAT_VALIDATION_OK` e `IMAGE_ANIMATION_REJECTED_OK` cubren formatos, GIF, corrupción, límites y los tres contenedores animados o multipágina.

## 6. Sharp

Sharp se configura con `limitInputPixels=24.000.000`, `failOn:"warning"`, `sequentialRead`, `animated:false`, `pages:1` y `autoOrient`. Se comprueba que el formato informado por Sharp coincide con el contenedor y que la imagen tiene una sola página. Las dimensiones máximas de entrada son 6000 píxeles por eje y 24.000.000 de píxeles totales, antes y después de aplicar EXIF.

Toda imagen admitida se convierte a WebP con calidad 80. Productos se reducen como máximo a 1000 × 1600 píxeles y el resto a 1600 × 1600, sin ampliación, con `fit:"inside"`. Se validan formato, tamaño, bytes y geometría de salida antes de publicar. La salida no supera 5 MiB. No se modifican `sharp.concurrency()`, `sharp.cache()`, `UV_THREADPOOL_SIZE` ni el asignador.

## 7. Concurrencia

Dos plazas enterales por contexto JavaScript, sin cola, bajo un símbolo global compartido por las solicitudes de ese contexto. Un tercer trabajo obtiene 503 con `Retry-After: 3`. La plaza se adquiere antes de materializar el cuerpo y se retiene hasta la finalización real, incluidas las excepciones. `IMAGE_PROCESSING_CAPACITY_OK` acredita las dos plazas. Las cotas son lógicas y locales; la calibración física en el VPS permanece en Fase 6.

## 8. Timeout

El plazo de recepción es de 30 segundos y el de transformación de 10 segundos. `withinDeadline` espera la finalización nativa del trabajo y descarta el resultado si terminó tarde; no afirma cancelación nativa de Sharp. Una desconexión cancela el lector. `IMAGE_LATE_COMPLETION_OK` e `IMAGE_NO_LATE_PUBLICATION_OK` verifican que ningún resultado tardío se publica y que las plazas vuelven a estar disponibles.

## 9. Publicación

El archivo se escribe completo en un temporal `.part` dentro de un staging hermano, con apertura exclusiva `wx` y modo `0600`, seguido de `fsync` del archivo. Solo después se crea el destino mediante `link` exclusivo, sin sobrescritura posible, y se sincroniza el directorio. El nombre definitivo usa fecha y UUID v4; el temporal usa UUID propio. Se libera únicamente el temporal cuyo inode coincide con el creado por la operación. `IMAGE_EXCLUSIVE_PUBLICATION_OK` e `IMAGE_INTERRUPTED_PUBLICATION_OK` cubren colisiones, fallo de escritura y estados incompletos.

## 10. Permisos

Los directorios se crean con `0700` y se comprueban por propietario y modo. Los archivos deben ser regulares, `0600`, de un solo enlace y propiedad del proceso. Se rechazan enlaces simbólicos, enlaces duros, archivos especiales y rutas fuera de `productos`, `sedes` o `contenido`, incluidas formas codificadas o con `..`, barra invertida y nombres generados inválidos. Staging no puede solaparse con base, respaldos ni `public`. `IMAGE_PUBLIC_DELIVERY_OK` verifica permisos efectivos y rechazos.

## 11. Entrega

`GET /uploads/<destino>/<nombre>` exige dos segmentos exactos, valida la ruta canónica, abre con `O_RDONLY|O_NOFOLLOW|O_NONBLOCK`, comprueba inode, cabecera WebP y tamaño, y transmite desde el descriptor validado. Devuelve `Content-Type: image/webp`, `X-Content-Type-Options: nosniff`, `Content-Length` y caché inmutable de un año. La cancelación cierra el descriptor. La indisponibilidad devuelve 404 sin caché y registra un evento agregado. La URL de una imagen recién cargada puede ser pública antes de asociarse; el nombre aleatorio no constituye autorización.

## 12. Referencias

`imageKind` clasifica cada valor como `upload`, `static`, `historical`, `external`, `incompatible`, `invalid`, `empty` o `unknown`, siempre respecto al destino. Las acciones exigen `acceptsImage` para toda referencia nueva o incrementada; la validación ocurre dentro de la transacción de SQLite. `displayImage` solo renderiza valores existentes y no concede permisos de escritura. Los dos logotipos estáticos y las imágenes históricas locales se conservan solo para lectura; no se introducen orígenes remotos nuevos.

## 13. Históricos

Para productos y sedes se calcula la multiplicidad previa por URL. Se permiten reordenar y reducir referencias existentes; se rechaza aumentar la multiplicidad histórica o reincorporar una referencia eliminada. Solo una referencia nunca vista en el registro y aceptada por `acceptsImage` puede entrar. El bloque `productoSede` se restauró al `upsert` de la línea base; las mejoras ajenas a imágenes quedaron excluidas del alcance.

Los diez escenarios granulares agrupados bajo `IMAGE_HISTORICAL_TEN_CASES_OK` en `tests/usuarios.test.ts` ejercitan productos. La misma suite también contiene una prueba dinámica de sedes: crea una galería histórica de 51 entradas, bloquea `DELETE`/`INSERT` mediante triggers durante la conservación exacta, permite reducir a 50, compara bytes y rechaza el aumento posterior sin revalidar. La afirmación anterior de que no había prueba dinámica para sedes era inexacta. F4-QA-002 cubrió además las variantes residuales de multiplicidad histórica dentro del máximo, referencia nueva válida/inválida y rollback de persistencia en Fase 4.7.1.

## 14. Inventario de solo lectura

`scripts/image-inventory.ts` abre SQLite en modo solo lectura, exige base en reposo sin `-wal`, `-shm` ni `-journal`, limita el esquema con `query_only` y `trusted_schema=OFF`, y clasifica referencias válidas, compartidas, ausentes, no referenciadas, históricas, externas, inválidas, interruptas e irregulares. No elimina archivos, no crea tablas ni modifica la base. Su uso exige una ventana sin escrituras.

## 15. Compartidas

Las cinco referencias compartidas se restauran y verifican durante el ensayo de entorno. Se comprueban `PRAGMA integrity_check`, `PRAGMA foreign_key_check`, SHA-256 idéntico de los archivos, tipo regular, `0600`, enlace único y firma WebP. La entrega del archivo restaurado se ejecuta por el handler real, no solo leyendo bytes del sistema de archivos.

## 16. Respaldo y restauración

`requireIdle()` comprueba que el staging `.pending` esté vacío o ausente al iniciar un respaldo o restauración. Es una comprobación puntual, no exclusión mutua ni atomicidad conjunta SQLite y archivos. Se conserva la coordinación de una ventana sin escrituras para el inventario y las operaciones delicadas. salida: `IMAGE_SHARED_REFERENCE_RESTORE_OK` e `IMAGE_BACKUP_RESTORE_OK`.

## 17. Interrupciones

La publicación temporal se limpia solo por coincidencia de inode, sin borrar archivos de otras operaciones. El inventario distingue temporales `.part` interruptos, entradas irregulares y nombres desconocidos. La entrega cancelada cierra el descriptor. No se elimina automáticamente ningún archivo publicado ni ningún recurso ajeno al temporal propio.

## 18. HTTP

Las respuestas de error conservan `Cache-Control: no-store`; los escenarios de ocupación y tiempo de espera devuelven 503 con `Retry-After: 3`. La recepción distingue 400, 401, 403, 408, 413, 415, 422, 429, 500 y 503. El orden de las comprobaciones impide que una identidad no autorizada llegue a `formData`. No se introduce una interfaz HTTP para contadores ni para el inventario.

## 19. Observabilidad

Los eventos conservan categoría y alcance sin cuerpos, credenciales, correos, IP, rutas privadas ni claves derivadas. La lista histórica de Fase 4.4 se reconcilió en la aceptación de Fase 4.6. Sus 19 marcadores exactos son: `SHARED_COMPILED_STATE_OK`, `SHARED_LOG_BUDGET_OK`, `LOGIN_PRE_BCRYPT_LIMIT_OK`, `LOGIN_RESERVATION_CONCURRENCY_OK`, `LOGIN_RATE_LIMIT_OK`, `LOGIN_RATE_RECOVERY_OK`, `LOGIN_HTTP_RECOVERY_OK`, `LOGIN_HTTP_IP_OK`, `UPLOAD_RATE_LIMIT_OK`, `UPLOAD_LIMIT_NO_EFFECTS_OK`, `BATCH_STOP_OK`, `UPLOAD_RATE_RECOVERY_OK`, `UPLOAD_HTTP_RECOVERY_OK`, `AUTHENTICATED_UPLOAD_HTTP_RECOVERY_OK`, `RATE_LIMIT_ISOLATION_OK`, `RATE_LIMIT_CAPACITY_OK`, `UNTRUSTED_IP_HEADERS_OK`, `PROXY_CONTRACT_LOCAL_OK` y `SECURITY_LOG_REDACTION_OK`. `SHARP_UPLOAD_PUBLIC_OK` y `LOGOUT_PROTECTED_OK` se preservan adicionalmente; no sustituyen los marcadores de login y upload. También se conservan los siete ensayos complementarios de Auth.js, con `AUTH_CORE_EPHEMERAL_SESSION_CASES_OK 7/7`.

La regresión integrada de cierre verificó además los 21 identificadores exactos de imágenes: `IMAGE_BODY_LIMIT_OK`, `IMAGE_MULTIPART_CONTRACT_OK`, `IMAGE_ANIMATION_REJECTED_OK`, `IMAGE_FORMAT_VALIDATION_OK`, `IMAGE_GEOMETRY_LIMIT_OK`, `IMAGE_EXIF_OUTPUT_OK`, `IMAGE_PROCESSING_CAPACITY_OK`, `IMAGE_LATE_COMPLETION_OK`, `IMAGE_NO_LATE_PUBLICATION_OK`, `IMAGE_INTERRUPTED_PUBLICATION_OK`, `IMAGE_PUBLIC_DELIVERY_OK`, `IMAGE_EXCLUSIVE_PUBLICATION_OK`, `IMAGE_ROLLBACK_PRESERVATION_OK`, `IMAGE_HISTORICAL_TEN_CASES_OK`, `IMAGE_REFERENCE_POLICY_OK`, `IMAGE_READONLY_INVENTORY_OK`, `IMAGE_SHARED_REFERENCE_OK`, `IMAGE_SHARED_REFERENCE_RESTORE_OK`, `IMAGE_BACKUP_RESTORE_OK`, `IMAGE_COMPILED_SHARED_STATE_OK` e `IMAGE_HTTP_CONTRACT_OK`. Su emisión está distribuida entre `yarn test`, pruebas de entorno y smoke true; no se espera que aparezcan todos en un solo comando. En esta ejecución los 21 constan en la suite/log de evidencia correspondiente; `IMAGE_SHARED_REFERENCE_RESTORE_OK` y `IMAGE_BACKUP_RESTORE_OK` se emitieron por `scripts/test-environment.py`, y `IMAGE_COMPILED_SHARED_STATE_OK` y `IMAGE_HTTP_CONTRACT_OK` por smoke true.

## 20. Pruebas

Entorno reproducible: `QUOTATIONS_ENABLED=false`, `BACKUP_RETENTION=disabled`, `SJT_CLIENT_IP_MODE=off`, `SJT_CHROMIUM=/home/ponkward/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell` y `YARN_CACHE_FOLDER=/tmp/sjt411.Sv7uglAi/coldcache`. Esa caché es una ayuda local de la sesión, no una certificación de instalación limpia.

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

Resultado final: `git diff --check` sin hallazgos; TypeScript sin errores; ESLint con 0 errores y 5 advertencias previas; `yarn test` 53/53; migraciones `OK fresh` y `OK upgrade + recovery`; entorno sintético con los dos marcadores de restauración; `ADMIN_E2E_PASS` en administración y en smoke `false`; smoke `true` con `IMAGE_COMPILED_SHARED_STATE_OK`, `IMAGE_HTTP_CONTRACT_OK` y las garantías previas compartidas. Se conservan por separado las 46 pruebas anteriores, los 7 ensayos de Auth.js y los 16 escenarios de integridad de Fase 4.3.

Hallazgos: `F4-REV-005` (recursos, límites y procesamiento de imágenes) queda cubierto en el alcance local/aplicación, con buffering externo y calibración física en VPS pendientes de Fase 6; `F4-REV-009` (URL y orígenes de imágenes) queda cubierto únicamente dentro del alcance acreditado (clasificación por destino, `acceptsImage`, sin orígenes remotos nuevos ni peticiones externas desde acciones), permaneciendo pendientes la validación general de URL externas y el optimizador remoto; `F4-REV-012` (consistencia entre SQLite y archivos físicos) logra mitigación parcial mediante publicación segura, preservación de referencias compartidas e inventario de solo lectura; `F3-FS-001` permanece como riesgo residual abierto o parcialmente mitigado fuera de la transacción SQLite y exige ventana libre de escrituras; `F4-REV-011` (CSP y cabeceras de seguridad) permanece pendiente de Fase 4.6; `F4-REV-008` (contratos generales de entrada), `F4-REV-010` (errores globales) y `F4-REV-014` (observabilidad fuera del alcance acreditado) permanecen parciales; `F4-REV-015` conserva seguimiento abierto de tres avisos de desarrollo. No se modifica la numeración original de hallazgos.

Pendientes operativos y de pruebas registrados para Fase 4.7:

- **`F4-QA-001` (incidente de proceso huérfano):** Durante la validación previa se observó un proceso `next-server v15.5.29` (PID `19398`) activo durante aproximadamente 89 minutos sobre el directorio sintético `/tmp/sjt-test-w_sk0_o9/app`, finalizado posteriormente, sin procesos sintéticos coincidentes activos en las comprobaciones posteriores. La estructura del directorio temporal (`app/`, `browser/`, `browser-admin/`, `runtime/`, `create-admin.mjs` sin `delete-contact-check.mjs`) fundamenta su atribución a una ejecución de `scripts/verify-phase1.py --smoke` (o su invocación mediante `scripts/test-admin-e2e.py`) interrumpida antes de concluir `admin-e2e.mjs`, sin determinar el disparador externo concreto de la interrupción. En Fase 4.7 deberá evaluarse el manejo seguro de `SIGTERM` y `SIGINT`, limpieza de grupos de procesos, supervisión de procesos hijos, terminación normal y excepcional, recuperación segura de temporales abandonados y limitaciones de `atexit` y manejadores ante `SIGKILL`. No se modificaron runners ni se eliminaron temporales históricos en este cierre.
- **`F4-QA-002` (cobertura residual de sedes):** cerrado localmente para las variantes evaluadas. Las pruebas versionadas acreditan conservación de 51 referencias sin `DELETE`/`INSERT`, reducción a 50, bytes, rechazo de aumento y los casos residuales de multiplicidad dentro del máximo, referencia nueva válida/inválida y rollback ante fallo inducido. No se presume equivalencia total con los diez escenarios de producto ni compatibilidad de datos empresariales, que queda para Fase 6.

## 21. Matriz de aceptación

| Nº | Criterio | Evidencia | Estado |
|---:|---|---|---|
| 1 | HEAD autorizado | `cd5561b51adba4d2be0217c732775162aba98cee`, rama correcta, 16 commits desde Fase 3 | PASS |
| 2 | Worktree inicialmente limpio | Estado inicial Codex; los cambios posteriores son el alcance recuperado | PASS |
| 3 | Referencias protegidas | Cinco hashes del apartado 1 idénticos | PASS |
| 4 | Dieciséis commits anteriores | `git rev-list` desde `8709fe3` | PASS |
| 5 | Inventario completo | Apartado 1 y diff funcional de 26 archivos | PASS |
| 6 | ADR expresamente aprobados | ADR-020 a ADR-023 en [DECISIONS](DECISIONS.md) | PASS |
| 7 | Dependencias intactas | SHA-256 de `package.json` y `yarn.lock` sin cambio | PASS |
| 8 | Esquema y migraciones intactos | Sin diff en `prisma`; `OK fresh` y `OK upgrade + recovery` | PASS |
| 9 | Autenticación y autorización conservadas | Sin diff en auth; orden de límites y roles en `api/uploads` | PASS |
| 10 | Presupuestos Fase 4.4 conservados | Sin modificación del motor de rate limit; marcadores y smoke HTTP | PASS |
| 11 | Tamaño de archivo limitado | `MAX_UPLOAD_BYTES=5242880`, `IMAGE_BODY_LIMIT_OK` y `IMAGE_MULTIPART_CONTRACT_OK` | PASS |
| 12 | Tamaño total del cuerpo controlado | `MAX_BODY_BYTES=6291456`, bytes reales y cancelación; buffering externo declarado para Fase 6 | PASS |
| 13 | Cantidad de archivos limitada | Una sola parte `file`, sin campos adicionales | PASS |
| 14 | Validación del formato real | Firma, CRC y recorrido de contenedores; `IMAGE_FORMAT_VALIDATION_OK` | PASS |
| 15 | Rechazo de formatos no permitidos | MIME y contenido discordantes, GIF y TIFF rechazados | PASS |
| 16 | Tratamiento seguro de corruptos | Truncamiento, CRC y marcadores inválidos antes de publicar | PASS |
| 17 | Dimensiones máximas | 6000 px por eje y `IMAGE_GEOMETRY_LIMIT_OK` | PASS |
| 18 | Cantidad máxima de píxeles | `PIXELS=24_000_000` en inspector y Sharp | PASS |
| 19 | Animadas y multipágina controladas | `IMAGE_ANIMATION_REJECTED_OK` para APNG, WebP y TIFF | PASS |
| 20 | Orientación y metadatos tratados | EXIF aplicado sin recorte; salida sin EXIF, ICC ni XMP | PASS |
| 21 | Formato de salida válido | WebP validado por cabecera, Sharp y tamaño antes de publicar | PASS |
| 22 | Dimensiones y recursos de salida controlados | Topes lógicos y `limitInputPixels`; calibración física diferida a Fase 6 | PASS |
| 23 | Concurrencia acotada | Dos plazas, sin cola y sin cambios de tunables Sharp | PASS |
| 24 | Ausencia de colas ilimitadas | Rechazo 503 inmediato al agotar las dos plazas | PASS |
| 25 | Liberación segura de recursos | `finally` retira la plaza y cierra descriptores; plaza retenida hasta final real | PASS |
| 26 | Rechazo previo a operaciones costosas | Límites global, IP, sesión, rol, usuario y plaza antes de leer o transformar | PASS |
| 27 | Escritura segura sin sobrescritura | Staging `0700`, archivo `0600`, `wx`, `fsync`, `link` exclusivo | PASS |
| 28 | Ausencia de publicación parcial | Limpieza por inode, resultados tardíos descartados, staging de solo lectura en inventario | PASS |
| 29 | Validación de rutas y destinos | `resolveWithinImages`, `checkLocal` y tres destinos cerrados | PASS |
| 30 | Entrega pública segura | Descriptor `O_NOFOLLOW`, WebP, `nosniff`, cierre en cancelación | PASS |
| 31 | Validación de referencias | `imageKind`, `acceptsImage` y validación transaccional en acciones | PASS |
| 32 | Compatibilidad con referencias existentes | Diez escenarios dinámicos en `productos` (`IMAGE_HISTORICAL_TEN_CASES_OK`) e inspección estática equivalente en `sedes`; pendiente `F4-QA-002` | PASS |
| 33 | Inconsistencias SQLite y archivos | Integridad, claves foráneas, SHAs y entrega por handler | PASS |
| 34 | Protección de referencias compartidas | Cinco referencias compartidas restauradas y verificadas | PASS |
| 35 | Ausencia de eliminaciones automáticas | Inventario de solo lectura; sin tablas, limpieza ni borrado físico | PASS |
| 36 | Respuestas y observabilidad seguras | Códigos acotados, `no-store`, `Retry-After`, eventos sin datos sensibles | PASS |
| 37 | TypeScript y ESLint | Sin errores; cinco advertencias previas documentadas | PASS |
| 38 | Conservación de las 46 pruebas anteriores | 53/53 con siete pruebas nuevas | PASS |
| 39 | Regresiones integrales y nuevas pruebas | Nueve comandos, 46 pruebas, 7 Auth.js y 16 escenarios de integridad conservados | PASS |
| 40 | Documentación, restricciones y riesgos | 24 apartados, ADR, huella, hallazgos y límites de Fase 6 | PASS |

## 22. Riesgos

Riesgos residuales: el cuerpo puede ser recibido por capas superiores antes del limitador; la memoria real de Sharp y el tiempo de CPU no se calibraron en el VPS; el volumen productivo, el sistema de archivos y el comportamiento ante interrupciones eléctricas no están certificados; el nombre aleatorio de una URL no es una autorización; una futura política de retención física no está autorizada; persisten los pendientes `F4-QA-001` y `F4-QA-002` para Fase 4.7, `F4-REV-011` para Fase 4.6 y el riesgo residual `F3-FS-001` / mitigación parcial `F4-REV-012`. Ninguno habilita producción.

## 23. Fase 6

Fase 6 debe repetir la instalación con caché inicial vacía, calibrar cuerpo, CPU, memoria, plazas y tiempos en el VPS, comprobar el volumen persistente y el sistema de archivos, validar la frontera de proxy y la instancia única, ensayar recuperación y retención autorizadas, verificar Windows y CI/CD si entran en alcance, y revisar CSP, infraestructura y dependencias. La aprobación de Fase 4.5 no autoriza ninguna de esas intervenciones.

## 24. Huella

La huella funcional definitiva cubre los 28 archivos del inventario técnico (26 archivos funcionales, scripts, pruebas y runners más `package.json` y `yarn.lock`, excluyendo archivos Markdown). Procedimiento oficial reproducible:

1. Obtener el inventario exacto de 28 rutas relativas.
2. Ordenar lexicográficamente por ruta relativa, no por hash.
3. Calcular SHA-256 de los bytes de cada archivo.
4. Representar cada resultado mediante hash hexadecimal en minúsculas, un espacio, ruta relativa y LF (`\n`).
5. Concatenar las líneas en UTF-8.
6. Calcular SHA-256 del conjunto.

Huella oficial: `ba136218ae15851bebb5d2edc22572456a5e22ff367cae2c6a56e245866f279c`. La huella provisional anterior quedó invalidada por la restauración de `productoSede`, la entrega del handler y los diez escenarios.


### Aceptación de Fase 4.6

La verificación final sobre la huella funcional aceptada confirmó en ambos smokes que la optimización local funciona y que las referencias remotas son rechazadas antes de fetch. La descarga directa de referencias externas históricas conserva sus riesgos de privacidad y disponibilidad; los hosts empresariales históricos requieren certificación autorizada antes de producción. La huella aceptada es `276089c4dacc346c9052f840d2b476bdf112559c06b83c6e63cb34287e9c6a65`.

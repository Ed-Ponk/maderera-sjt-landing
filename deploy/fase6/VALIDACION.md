# Evidencia de Fase 6 · 20 de diciembre de 2026

Base e57f0be89d67fff6e2bf444049b587185a93ab0c, rama estabilizacion/fase-6-infraestructura. Ensayos en WSL x86_64 con Docker Desktop y Compose 5.3.1. No se estableció conexión con el VPS. No se solicitó ningún certificado público.

| Prueba | Evidencia observada |
|---|---|
| DNS desde WSL | A de theedudev.com y www.theedudev.com igual a 85.239.247.55. Sin AAAA devueltos. Falta comprobar IP del VPS, DNS externo y CAA antes de ACME. |
| Imágenes Docker | Web 2c67c8b6ecb7 y operaciones 7b9d148e7898 en este laboratorio. Node 24.2.0 Debian, Yarn 1.22.22 congelado, Next 15.5.29, Prisma 6.19.3, Sharp 0.35.5 con libvips 8.18.7, Caddy 2.11.9. |
| Build | Generación Prisma y compilación con SQLite vacía migrada. Sin base en /data de la imagen final. Advertencias de jose en Edge, lint y futura retirada de configuración Prisma en package.json. |
| Compose | Validación de configuración base, privada y HTTPS. Adaptación del Caddyfile público sin iniciar su emisor ACME. |
| Arranque | Web healthy. Puertos de web vacíos. Red backend interna. Caddy únicamente 127.0.0.1 en 18080 y 18443. Ambos UID 1000. |
| Inicio seguro | Base 0600, directorios 0700. Tres migraciones aplicadas, diff vacío. Repetición de init rechazada. Alta inicial ADMIN correcta, segunda alta rechazada. Ensayo final repetido con otra raíz y la imagen ops optimizada. |
| Persistencia | migrate deploy sin cambios. SHA-256 de prod.db idéntica tras recrear web. |
| Respaldo | dry-run y publicación verificada. Comprobación independiente de COMPLETE por HMAC y SHA-256 del snapshot en dos conjuntos. Restauración en otra raíz, integrity_check ok y foreign_key_check vacío. Sesión ADMIN válida en copia. Carpeta de imágenes vacía. |
| TLS | CA interna local validada solo en el cliente de ensayo, SNI y Host reales mediante conexión directa a 127.0.0.1. Sin instalar CA en el equipo. www 308, raíz sin clave 401, con clave 200. Perfil cerrado 503. |
| Perímetro | CSP, X-Robots-Tag en la web, robots con Disallow /, sitemap y rutas sensibles 404. Canónica corporativa conservada. Sin coincidencias de secretos de laboratorio en cuerpos y logs inspeccionados. |
| Proxy | Servidor de eco efímero en backend. Dos X-SJT-Client-IP y X-Forwarded-For falsos reemplazados por una IP de la pasarela Docker. Host theedudev.com, proto https, Authorization ausente en origen. Modo off conservado. |
| Sesiones | Login por API Auth.js con CSRF, cookies Secure y HttpOnly, ADMIN en usuarios 200. En copia restaurada, VENDEDOR de ensayo en usuarios 307. Logout y acceso anónimo 307. Petición sin CSRF válido sin sesión. Evento framework.auth durante la prueba negativa. |
| Admisión | Cinco rechazos y evento abuse_limit_reached de login.identity al sexto intento. Cuerpo de 6291457 bytes rechazado con 413. Cuerpo de 6291456 bytes alcanzó la validación de origen con 403. |
| Bloqueo de publicación | POST autenticado desde https://theedudev.com a /api/uploads?target=productos devuelve 403. El origen configurado de getSiteUrl es el corporativo. No se modificó Origin ni se hizo una excepción. |
| Recursos | Muestra puntual en reposo de web 210,7 MiB y Caddy 21,57 MiB, CPU 0 % en ambos. No representa carga ni dimensionamiento del VPS. |

Se detuvieron los contenedores del laboratorio de Fase 6. La demostración anterior permanece separada. Los datos y claves de ensayo son temporales y no deben trasladarse. El ensayo local usó una raíz temporal equivalente a los bind mounts futuros, sin ejecutar el aprovisionamiento privilegiado del host Ubuntu. No se ha verificado el navegador contra un certificado público, la restauración de imágenes pobladas, la capacidad real, la recuperación del único ADMIN ni el rollback de una migración incompatible. Producción NO-GO.

## Ampliación de Fase 6.2 y 6.2.1 · WSL2, 20 de diciembre de 2026

El apartado anterior es el registro histórico de 6.1. El ensayo nuevo conservó /tmp/f62 íntegro y trabajó en /tmp/f621 con copias. Los 18 auxiliares originales se verificaron, y la huella de los 22 archivos antes de 6.2.1 fue `3e2fb3b8e72ebf99950146d16cc4c4fee8dd7fa1aa8279c44ebb26cb80fb0bf6`. Las rutas temporales siguientes son referencias locales, contienen material privado y no deben subirse a Git.

### Aislamiento del 500

| Variable | Observación |
|---|---|
| A. Base e57f0be con infraestructura 6.1 | sjt6-web:final, 500 en producto, categoría y sede |
| B. Origen operativo 6.2 | sjt6-web:f62, los mismos 500 |
| C. SQLite vacía migrada durante build | En A/B las tres rutas estaban en prerender-manifest.json, dynamicRoutes. 3/3 pruebas de regresión fallan en cada imagen anterior |
| D. Build experimental con una categoría, un producto y una sede | Mismo código de B y misma base de ejecución. Sin esas entradas de prerender. 200 incluso en test-1, slug ausente al compilar |
| E. Ciclo de vida | El error aparece en arranque y recreación. Con la corrección se obtuvo 200 tras arranque, cambios, reinicio, recreación y restauración |
| F. Transporte | El fallo se reprodujo mediante 127.0.0.1:3000 dentro del contenedor y por Caddy con TLS. Ambas vías respondieron 200 tras la corrección |
| G. Sesiones | En B falló con ADMIN y sin sesión de aplicación. En la corrección funcionaron Chromium autenticado y solicitudes sin sesión, ambas con acceso HTTP privado |
| H. Sede | Con o sin ?sede=test-1 fallaba el producto de B. Después se verificó también la cookie sjt-sede-v1 y el contexto de sede en Chromium |

Next 15.5.29 mostró el símbolo SSG en la tabla de rutas incluso en compilaciones con resultados distintos. Se compararon routes-manifest.json y prerender-manifest.json. La traza de producción ocultaba el detalle. Un primer instrumento de laboratorio alteró la invocación de Error y se descartó. Se preservó su salida inicial en ab. Con un Proxy de diagnóstico que conserva la construcción de Error se obtuvieron las trazas de final.trace y f62.trace. Se repitieron los fallos sin instrumentación en cleanlog. Otros registros son ab2, dlog, popbuild, build, negative-final, negative-f62, manifest y second-manifest.

El error se originó durante la generación estática a demanda tras devolver listas vacías desde generateStaticParams. La excepción indica cookies en las tres rutas y también await searchParams en categoría. El layout lee cookies tras las consultas de directorio y categorías. Las consultas Prisma de slugs no requieren datos al compilar. Los consumidores de React cache deduplican por render. No se encontró una captura que absorbiera la excepción en esas rutas o el layout, ni fue necesario añadir unstable_rethrow. El smoke instala fixtures antes del build, usa mocks de fuentes, bloqueo de red e identidad local sintética. D aisló la diferencia de datos en Docker. Ver ADR-043 para la decisión de revalidate = 0 limitada a esas páginas.

### Rutas y escritura

- Base recién inicializada con ops init, tres migraciones, esquema sin deriva. Inicio, nosotros, catálogo vacío y sedes 200. Tres familias de slugs inexistentes 404. Antes de init el proceso web exige una base existente, por lo que la comprobación de la imagen recién construida es de manifiestos.
- Con datos, /catalogo devuelve el 307 previsto hacia la primera categoría. Se corrigió la expectativa inicial del cliente de prueba que exigía 200 allí. Categoría 200 con 24 artículos y página 2 con 1, luego 2. Fichas de producto, sedes operativas, futura con noindex y WebP 200. Títulos, descripciones, canonical corporativa, page=2, JSON-LD de producto y exclusión de sede en canonical verificados. Rutas inexistentes 404 reales.
- Chromium contra theedudev.com resuelto a loopback con clave pública del certificado local fijada. Login ADMIN, producto Ensayo Panel, PNG por POST 200, asignación Disponible y escritura mediante Server Action. Comprobación de galería, disponibilidad y carga real del elemento img. Edición a Ensayo Panel Editado, ficha nueva inmediata y slug anterior 404. La categoría mostró el segundo artículo de la página 2. Persistencia al recrear y login en la copia restaurada. Repetido desde una instalación vacía con categoría y sede sintéticas introducidas después de arrancar. El panel creó y editó el producto, sin insertar su asociación mediante SQL.
- Evidencia en emptylog, initial2, added, panel, edited, direct, afterlog, freshlog y restorelog. Se mantuvieron los intentos previos y las capturas de fallos disponibles.

### Origen y perímetro

| Solicitud | Resultado |
|---|---|
| Temporal exacto, ADMIN y VENDEDOR en productos | 200 ambos en 6.2 y 200 ADMIN en el panel 6.2.1 |
| Corporativo configurado, sin sesión, Host y X-Forwarded-Host falsificados | 401 al alcanzar autenticación. Temporal y externo 403 |
| Configuración vacía, HTTP o puerto 444 | 403 para los tres orígenes. Variable ausente cubierta también por el controlador |
| Corporativo con temporal configurado, externo, subdominio, sufijo, HTTP, puerto diferente | 403 cada uno |
| Origin omitido, null, múltiple, mal formado, puerto vacío, usuario vacío o X-Forwarded-Host externo | 403 cada uno |
| Sin sesión o versión revocada | 401. Revocación HTTP comprobada en 6.2 |
| VENDEDOR a sedes, destino desconocido, formato inválido, archivo de 5 MiB + 1 | 403, 400, 415, 413 |
| Content-Length declarado con Expect y origen externo | 6291456 alcanzó 403, 6291457 recibió 413 |
| Acceso sin clave HTTP, www, documentos privados y sitemap | 401, 308, 404 y 404 |
| Sesión Auth.js | CSRF inválido sin sesión, cookies Secure y HttpOnly, ADMIN usuarios 200, VENDEDOR 307, logout y posterior 307 |
| Echo aislado en backend | Sin cabeceras y con duplicadas falsas se recibió una sola IP 192.168.80.1 en X-SJT-Client-IP y X-Forwarded-For. Authorization, Forwarded y X-Real-IP ausentes. Origin externo intacto. Proto https |
| Servicio | healthy, puertos de web {}, Caddy en loopback, CSP, X-Robots-Tag y robots Disallow / |

En rechazos de carga se comparó el árbol y SHA-256 de runtime antes y después, incluidos SQLite y staging. La suite instrumenta la ausencia de lectura, slot y procesamiento para Origin rechazado. No se desactivaron presupuestos. Se consultaron initial/upload, rejections, operational.log, limitslog, proxylog, inspect y restored-web. La IP observada corresponde a la pasarela de laboratorio. Mantener SJT_CLIENT_IP_MODE=off y la propuesta de protección HTTP del manual pendiente.

### Respaldo verificado y restauración

Con web detenida, dry-run y publicación verificada, retención desactivada. Conjunto `sjt-production-45b83902-6c80-4bd3-a3a0-1fa2bf9182d0`. HMAC-SHA-256 de manifest.json v2 validado contra COMPLETE con clave local. Árbol exacto con snapshot.db, images, images/productos y tres WebP diferentes por nombre, con idéntico contenido sintético. Tamaños y SHA-256 comprobados.

| Elemento | SHA-256 |
|---|---|
| Snapshot y base restaurada, 131072 bytes | `50f1b6bf06bf53a98689f187209653e16c653c065b946b72b38837a9d69ad74a` |
| Cada WebP, 110 bytes | `bd6ca9a79ad78fd0378494ed602263f0d3586b0eb8b3881c22b4297baa8118fb` |
| Volcado lógico SQLite original y restaurado | `2d0dbb121848b1d0fa8f4627ad953c01ab06b6a8be1b018201f9e820a09c7980` |

El archivo SQLite vivo tiene una huella binaria distinta de la copia generada con .backup. Se contrastaron los volcados completos y los nombres y hashes de imágenes. Se restauró en /tmp/f621/copy/runtime, con la web original detenida, sin sobrescribir /tmp/f621/store ni /tmp/f62. Directorios 0700, archivos 0600, staging vacío, integrity_check ok, foreign_key_check vacío, ops verify correcto. 26 productos, 3 sedes, 3 disponibilidades, 2 usuarios y 3 imágenes de producto. Todas las referencias no vacías coincidieron con el inventario. Sharp decodificó los tres WebP. Login, logout, fichas e imágenes restauradas correctos. El verificador independiente rechazó cuatro copias alteradas por manifiesto, base, imagen y archivo adicional. No se probó restauración sobre datos comerciales ni rollback de migraciones incompatibles.

### Construcción

Dos construcciones con caché de BuildKit. Los manifiestos de plataforma coinciden para web `792dd4ddf2a9678d8596a0d85bf56a9fc2948be8abed98b4554e9b4a9992b163` y ops `8bb974ef3b5c82a30411d77650129d42c580eead7f10ed7c687ef6a14888f554`. Cambiaron los índices de imagen. No se demuestra identidad bit a bit en frío. En ambas se comprobaron los tres casos de tests/public-rendering.test.mjs.

### Regresión y excepciones

TypeScript sin emisión y ESLint sin errores, cinco advertencias conocidas. git diff --check limpio. Suite de proyecto 89 + 3 = 92, sin fallos. Tres nuevas pruebas independientes del manifiesto de Next en la imagen con base vacía, 3/3. No se cuentan dos veces por repetir la construcción. Compose validado para closed, private, challenge y review sin activar ACME.

| Evidencia local | Resultado |
|---|---|
| suite.log | yarn test con salida 0 |
| false.log | Primer smoke false con salida 1. React #418 en H-adversarial-jsonld, recogido al comprobar las excepciones A–I. JSONLD_ADVERSARIAL_SAFE_OK presente. Se conserva el fallo |
| true.log | Smoke true sintético con salida 0, IMAGE_HTTP_CONTRACT_OK |
| retry-false.log | Misma prueba false sin cambios, salida 0. F524_CANDIDATE_CONCURRENCY_420_OK, 420 correctas, 0 fallidas |

Ambas ejecuciones completas emitieron los 19 marcadores únicos F524 de tests/admin-e2e.mjs, F524_HTTP_CARDINALITIES_OK, F524_BOOLEAN_RUNTIME_OK, HTTP_SECURITY_HEADERS_OK, ORIGIN_HTTP_REJECTIONS_OK, SHARP_UPLOAD_PUBLIC_OK, DEACTIVATE_OK y ADMIN_E2E_PASS. C26 sigue abierto. La ejecución fallida impide afirmar estabilidad total o atribuir el síntoma al cambio de renderizado. Los logs originales de 6.2 permanecen aparte. No se cierran hallazgos históricos.

### Rendimiento local

Referencia A con código anterior a ADR-043 y build poblado, necesaria para obtener respuestas válidas. Candidata B con build vacío. Orden ABBA tras los smokes. Misma copia de ejecución con dos productos y dos sedes, mismo acceso TLS local con Basic Auth, nueva conexión por petición y una petición de calentamiento por combinación en cada ronda. Dos rondas de 16 muestras por ruta y concurrencia en cada variante. TTFB medido hasta el primer byte de respuesta, con y sin conexión TLS. p95 por rango más cercano. CPU y RAM son muestras puntuales de docker stats. Esta prueba no determina equivalencia ni capacidad de producción.

Valores A / B en milisegundos excepto tamaño. C indica concurrencia.

| Ruta | C | TTFB mediana sin TLS | p95 sin TLS | Bytes mediana | TTFB mediana con TLS |
|---|---:|---:|---:|---:|---:|
| /producto/test-0 | 1 | 58.7 / 58.4 | 65.3 / 64.4 | 47277 / 47277 | 60.6 / 60.4 |
| /producto/test-0 | 4 | 66.9 / 68.2 | 110.0 / 98.7 | 47277 / 47277 | 69.5 / 70.4 |
| /catalogo/test | 1 | 55.7 / 56.2 | 67.7 / 62.9 | 45909 / 45909 | 58.2 / 58.2 |
| /catalogo/test | 4 | 76.8 / 68.5 | 97.3 / 79.3 | 45909 / 45909 | 78.8 / 72.7 |
| /sedes/test-0 | 1 | 53.6 / 54.8 | 57.3 / 59.1 | 41904 / 41904 | 55.6 / 57.0 |
| /sedes/test-0 | 4 | 73.7 / 78.4 | 84.0 / 91.2 | 41904 / 41904 | 76.1 / 80.5 |

Las 384 respuestas medidas fueron HTTP 200. A concurrencia 4 la mediana de sede aumentó 4,7 ms y la de producto 1,3 ms. Categoría disminuyó 8,3 ms. Máximos observados en seis muestras por servicio y variante, con 4,311 GiB disponibles en Docker, web 272,6 / 277,4 MiB y 64,20 / 57,96 % CPU. Caddy 27,95 / 14,69 MiB y 6,25 / 11,59 % CPU. No se midió saturación sostenida. Datos en populated1, f6211, f6212 y populated2 con extensiones .raw y .stats. Contenedores detenidos al finalizar.

### Criterios de aceptación

| Criterio | Resultado local | Evidencia |
|---|---|---|
| F62-R01 | PASS | Control A/B, trazas y manifiestos |
| F62-R02 | PASS | Tres exportaciones de revalidate, ADR-043 |
| F62-R03 | PASS | Fichas 200, redirección prevista del índice |
| F62-R04 | PASS | Ausentes 404 en las tres familias |
| F62-R05 | PASS | Build vacío, manifest y second-manifest |
| F62-R06 | PASS | Inserción posterior y panel en freshlog |
| F62-R07 | PASS | Reinicio y recreación con productos e imágenes |
| F62-R08 | PASS | Panel Chromium, carga, disponibilidad, edición y ficha |
| F62-R09 | PASS | Copia autenticada, restauración y cuatro alteraciones rechazadas |
| F62-R10 | PASS | Canonical, noindex, JSON-LD y marcadores de sitemap y robots |
| F62-R11 | PASS local | Origen, sesiones, límites y proxy. Protección de Basic Auth pendiente en perímetro |
| F62-R12 | CONDITIONAL PASS | 92 + 3 pruebas y smokes completos, recurrencia C26 en primer false |
| F62-R13 | PASS de medición | ABBA y concurrencia de 420 en smoke. Sin certificación de rendimiento |
| F62-R14 | PASS | ADR-042, ADR-043, plantillas, plan y manual |
| F62-R15 | PASS | Mismos HEAD de los worktrees anteriores. Sin cambios allí |
| F62-R16 | PASS documental | Manual de instalación privada por Bash sin Codex. No ejecutado en VPS |

**Fase 6.2 CERRADA — CONDITIONAL PASS LOCAL.** De los 16 criterios, 15 obtienen PASS y F62-R12 queda condicionado por C26, que continúa abierto. Se preserva la validación local de 6.1. Fase 6.2.1 obtiene CONDITIONAL PASS local. DYNAMIC_SERVER_USAGE quedó resuelto localmente. Se validaron localmente el dominio temporal y la restauración integral con imágenes.

La Fase 6 global sigue en implementación parcial. Solo se autorizaron los cuatro commits locales. La publicación de la rama y la instalación privada en el VPS esperan autorización. Siguen pendientes los controles reales del perímetro y la revisión externa protegida. Producción definitiva NO-GO.

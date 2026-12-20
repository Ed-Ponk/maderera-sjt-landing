# Entorno y recuperación de SJT v1

[Decisiones](DECISIONS.md) · [Plan y evidencia](STABILIZATION_PLAN.md) · [Checklist pendiente](../../deploy/CHECKLIST.md)

## Configuración de almacenamiento

La aplicación y el respaldo usan `src/shared/lib/storage.ts`. Prisma 6 lee `DATABASE_URL` en el esquema. El cliente de la aplicación recibe la URL validada de forma explícita. Ejecutar desde la raíz del checkout. Pasar a la aplicación y al cron el mismo entorno de confianza. El script de backup no lee .env automáticamente. No imprimir ni versionar el entorno real.

| Entorno | SJT_ENV | DATABASE_URL | IMAGES_ROOT |
|---|---|---|---|
| Local | development | file:./dev.db o file:/ruta/privada/dev.db | Directorio absoluto exclusivo local |
| Prueba | test | Generada dentro de /tmp/sjt-test-…/test.db | Subdirectorio images de la misma raíz |
| Producción | production | file:/ruta/persistente/prod.db | Directorio persistente exclusivo de imágenes públicas |

Las rutas son ejemplos. Los nombres dev.db, test.db y prod.db son una salvaguarda técnica de esta fase. Usar rutas Linux normalizadas, sin parámetros URI ni espacios. Prisma resuelve la ruta relativa de desarrollo respecto al directorio del esquema. El cliente y el backup convierten la única variante relativa admitida en `<raíz>/prisma/dev.db`. Las rutas absolutas no dependen del checkout. Si se omite SJT_ENV se considera NODE_ENV en la aplicación, pero el ensayo exige ambos en test. Una ejecución de producción rechaza la URL local. El cambio de configuración no mueve la base existente.

Mantener separadas base, imágenes y copias, fuera del directorio público, sin enlaces. Dedicar usuarios o permisos privados a cada entorno. Referencia de permisos para Linux: directorios 0700, archivos sensibles 0600. El proceso SQLite necesita escribir en el directorio de la base. No cambiar permisos de datos existentes sin autorización. Usar un directorio de imágenes que solo contenga activos publicables.

### Política compartida de rutas

`storagePaths` resuelve las rutas para Prisma, imágenes y respaldo. Ejecutar desde la raíz. En producción, definir `SJT_DATA_ROOT` como directorio absoluto privado, fuera del checkout, y mantener los tres destinos debajo de esa raíz. En desarrollo las rutas absolutas configuradas identifican los destinos permitidos. Pruebas exige rutas exactas bajo la raíz temporal marcada. Rechazar solapamientos, public, alias, parámetros URI, enlaces simbólicos en cualquier componente, enlaces duros de archivos, tipos especiales y auxiliares SQLite enlazados. Utilizar segmentos ASCII con letras, cifras, guion, guion bajo y punto. Los nombres de archivos de imagen no empiezan por punto.

La aplicación permite que falten archivos o directorios de imágenes en desarrollo antes de inicializarlos. Pruebas y producción requieren recursos previamente preparados en ejecución. La generación del cliente no importa las funciones de almacenamiento. El respaldo siempre exige origen existente, no vacío, y directorios existentes. BACKUP_DIR es obligatorio para el respaldo. Compartir su valor con la aplicación para verificar solapamientos también al arrancar. Los comandos Prisma CLI siguen necesitando su propia revisión de destino.

## Ensayo sin datos reales

Con las dependencias locales instaladas, Python 3.10+ con sqlite3, sqlite3 CLI, Node y espacio suficiente en /tmp, ejecutar desde la raíz:

```sh
python3 scripts/test-environment.py
```

El ensayo crea un directorio privado nuevo. Copia una lista explícita de fuentes y los formatos necesarios de los paquetes instalados alcanzables desde Prisma, Sharp, tsx y las utilidades del ensayo. Excluye .env, .next, bases y auxiliares, respaldos, imágenes, credenciales reconocibles y enlaces. Comprueba origen, tipo, número de enlaces y cabeceras antes de copiar. El cliente se regenera sin copiar .prisma ni .bin. El entorno se reconstruye con una clave sintética efímera. Se presupone un checkout estable y dependencias instaladas de confianza. Los filtros no detectan secretos arbitrarios incrustados en código ejecutable. No instala paquetes. Verifica la ruta, el esquema y la inexistencia del destino antes del único db push sobre SQLite nueva. Genera el cliente en la copia, escribe un SiteContent sintético y un PNG de 2 × 2, verifica denegaciones, respaldo, restauración en otra ruta y retención. Limpia solo la raíz creada por el ensayo. No inicia el servidor ni usa destinatarios reales.

No sustituir el ensayo por comandos Prisma directos. La CLI lee el esquema y puede tocar la URL configurada sin pasar por las validaciones TypeScript de la aplicación. No usar db:push, migrate reset ni db:seed como pasos de despliegue. Versionar y revisar cualquier evolución futura del esquema sobre una copia aislada antes de solicitar intervención en datos reales.

## Semilla de demostración

Los accesos por yarn db:seed, prisma db seed y tsx prisma/seed.ts convergen en el mismo control antes de crear el cliente. La semilla borra registros y conserva ejemplos ficticios. Solo es admisible para una demostración deliberada, con autorización, en una base desechable ya inicializada, archivo regular sin enlaces dentro de un directorio privado nuevo /tmp/sjt-demo-<id>/demo.db. Requiere SJT_ENV=demo, NODE_ENV=development, DATABASE_URL absoluta de ese archivo, sin SJT_TEST_ROOT y SJT_CONFIRM_SEED=BORRAR_SOLO_DEMO para la invocación. No persistir esa confirmación ni reutilizar un entorno empresarial. El ensayo solo prueba el rechazo.

## Copia y restauración separadas

### Preparación y publicación

1. Configurar un BACKUP_DIR exclusivo, fuera del área pública, privado 0700 y propiedad del usuario del proceso. Mantener sus ancestros bajo control. No usar DB_PATH. Coordinar una ventana sin escrituras de imágenes e inventario. SQLite garantiza su instantánea, pero las imágenes no participan en esa transacción.
2. Inyectar solo en el proceso de respaldo una clave aleatoria BACKUP_HMAC_KEY de 32 bytes codificados como 64 caracteres hexadecimales. Usar una distinta por entorno y conservar las anteriores en un almacén secreto separado para recuperación. No registrar valores. Sin una clave válida la operación falla. La rotación deja las copias con la clave anterior fuera de la purga. La autenticación no cifra las copias.
3. Ejecutar `scripts/backup-db.sh --dry-run` para comprobar configuración, permisos de los destinos y quick_check. No crea conjuntos ni comprueba por adelantado cada imagen. Sin argumentos, se adquiere .sjt-lock mediante creación exclusiva de directorio. Otra ejecución falla. Ante una interrupción abrupta, revisar procesos y bloqueo manualmente antes de reanudar. Nunca retirar el bloqueo automáticamente por antigüedad.
4. Se crea .pending-UUID con permisos privados. Se realizan .backup SQLite, integrity_check y copia exclusiva de imágenes. Solo se inventarían destinos propios. Tras verificar el árbol y manifiesto se escribe COMPLETE, se verifica otra vez y se publica mediante renombrado dentro del mismo volumen a sjt-ENTORNO-UUID. El conjunto publicado vuelve a validarse antes de considerar retención. El renombrado da visibilidad atómica, sin garantía adicional de durabilidad tras cortes eléctricos.

### Manifiesto v2 y retención

- `manifest.json` contiene versión 2, UUID v4, entorno, instante de creación en milisegundos Unix, identidad del directorio y lista ordenada de rutas relativas. Incluye snapshot.db y el árbol images, también directorios vacíos. Cada entrada identifica dispositivo e inodo. Cada archivo incluye tamaño y SHA-256.
- Los únicos controles permitidos son manifest.json y COMPLETE. Se excluyen del inventario para evitar autorreferencia. COMPLETE contiene el HMAC-SHA-256 hexadecimal de los bytes exactos del manifiesto. Se rechazan controles mayores de 16 MiB. Se verifica autenticidad, propietario, modos 0700 y 0600, tipo e identidad. Se reconstruye el inventario desde disco y se exige igualdad exacta de la representación completa. Nunca se toman destinos de borrado del JSON.
- BACKUP_RETENTION vale disabled por defecto. Solo habilitar con enabled en Linux con /proc/self/fd, reloj fiable, espacio supervisado y usuario exclusivo. RETENTION_DAYS admite enteros de 1 a 3650, 14 por defecto. Solo tras publicar correctamente se consideran copias del mismo entorno con antigüedad firmada superior al plazo. Se conserva la nueva. Copias anteriores, incompletas, sin firma, modificadas, trasladadas o con elementos desconocidos se preservan. No se firman retroactivamente.
- Antes de borrar se aísla una copia validada mediante renombrado a .retiring-UUID. Se repite la validación bajo esa ubicación y se comprueban otra vez los controles. Se abren los padres mediante descriptores sin seguir enlaces y se revalidan las identidades y hashes de cada archivo. Solo se desvinculan archivos reconocidos y se retiran directorios vacíos. No hay eliminación recursiva.
- Una anomalía previa conserva el conjunto. Una interrupción después del traslado conserva el remanente en cuarentena, sin reintentos automáticos. Una eliminación parcial no es reversible. Revisar manualmente .pending-*, .retiring-* y advertencias de stderr aunque la copia nueva termine con código cero. Un error de creación o publicación impide toda retención.
- El bloqueo solo coordina procesos cooperantes. Existe una ventana entre comprobación y operación de archivo (TOCTOU). No compartir el usuario o los directorios con escritores no confiables. Si no se garantiza ese aislamiento, mantener disabled. Evitar montajes anidados y confirmar semántica de renombrado local antes de producción.

### Recuperación

Elegir una publicación completa, autenticar los bytes del manifiesto con la clave correspondiente, validar versión, entorno, estructura exacta, nombres relativos, tamaños y SHA-256. No restaurar desde .pending-* ni .retiring-*. Restaurar en ubicación privada nueva mediante creación exclusiva, nunca encima de la base activa. Para una copia externa los inodos cambian, por lo que se contrastan hashes y estructura para recuperación y se excluye esa réplica de la retención local. Abrir SQLite restaurada en lectura, exigir integrity_check igual a ok, comprobar registros e imágenes y conservar el origen. El ensayo realiza estas comprobaciones con archivos sintéticos. La recuperación empresarial requiere aprobación y plan de corte.

## Reproducción y artefactos

Entorno observado Linux x64, Node 24.2.0, Yarn Classic 1.22.22, Prisma y cliente 6.19.3, Sharp 0.35.3, sqlite3 CLI 3.50.1. Sharp declara Node >=20.9.0. El lockfile es Yarn v1. Hay dependencias específicas de Linux x64, motores Prisma para OpenSSL y libvips para Sharp. No transferir node_modules de otra plataforma. El respaldo usa Bash, sqlite3, Node y tsx (dependencia de desarrollo que debe estar disponible también para la tarea de respaldo).

**F0-ENV-003 sigue abierto.** Una instalación solo productiva podría omitir tsx y dejar el respaldo sin ejecutor. En Fase 6 decidir entre un entorno operativo separado para respaldos, compilar el script antes de distribuirlo o declarar la dependencia productiva explícita. No se alteraron package.json ni yarn.lock.

Procedimiento propuesto para Fase 1 en un checkout nuevo sin .next ni cachés de TypeScript, una vez autorizado: usar `yarn install --frozen-lockfile`, configurar almacenamiento exclusivo sin datos reales, ejecutar `yarn prisma generate`, comprobar tipos y lint y ejecutar `yarn build`. Para el build de Next con NODE_ENV=production, usar SJT_ENV=production con directorios desechables propios y una prod.db sintética preparada y revisada, jamás la productiva. Verificar antes los requisitos de red de next/font/google. Identificar revisión, plataforma y resultado junto al artefacto .next. No usar el BUILD_ID previo como prueba ni iniciar una compilación antigua.

## Fase 1 · Reproducción técnica

Comprobado en Linux x64 (Debian, motores Prisma OpenSSL 3), Node 24.2.0, Yarn Classic 1.22.22, Next 15.5.23, React 19.2.8, TypeScript 5.9.3, ESLint 9.39.5, Prisma 6.19.3, Zod 4.4.3, Sharp 0.35.3 y tsx 4.23.12. El [calendario oficial de Node.js](https://github.com/nodejs/Release/blob/main/schedule.json) sitúa la línea 24 en mantenimiento hasta el 30 de abril de 2028. Evaluar un parche mantenido de esa línea en el hosting. No se certifica la seguridad del parche local ni se ha cambiado el runtime. Se aplaza fijar engines o .nvmrc hasta comprobar el proveedor.

Sharp exige Node >=20.9.0 y ESLint admite ^18.18, ^20.9 o >=21.1. Esos límites declarados no certifican el mínimo del conjunto. Para reproducir las pruebas usar el runtime comprobado, incluido el soporte de node:test y --test-isolation=none. En Fase 1 Yarn mantenía una resolución previa de Sharp 0.35.3 fuera del rango ^0.34.3 solicitado por Next. Comprobar también los binarios nativos de Sharp, libvips, esbuild y Prisma si cambia la plataforma. La distribución de tsx para respaldos sigue pendiente de Fase 6.

### Procedimiento de verificación

Usar un worktree limpio sin .env, artefactos anteriores ni datos empresariales. Desde la raíz, con caché completa de Yarn Classic y motores de Prisma disponibles:

```sh
PRISMA_SKIP_POSTINSTALL_GENERATE=1 yarn install --frozen-lockfile --offline --non-interactive
```

Generar el cliente en ese worktree con `yarn prisma generate` y DATABASE_URL dirigida a una ruta SQLite temporal nueva. Para operar sin el servicio de binarios de Prisma se pueden indicar PRISMA_QUERY_ENGINE_LIBRARY y PRISMA_SCHEMA_ENGINE_BINARY con las rutas absolutas de los motores correspondientes a la plataforma instalados en node_modules/@prisma/engines. No iniciar una semilla ni inicializar la base local. Continuar con:

```sh
yarn tsc --noEmit --incremental false
yarn lint
yarn test
python3 scripts/test-migrations.py
python3 scripts/test-environment.py
python3 scripts/verify-phase1.py --smoke
```

- `yarn lint` ejecuta ESLint 9 con FlatCompat de @eslint/eslintrc disponible en el árbol de ESLint bloqueado por Yarn Classic. Aplica next/core-web-vitals y next/typescript, incluidos scripts y pruebas. Las advertencias se conservan.
- `yarn test` usa Python para crear un entorno privado marcado y Node con tsx para las pruebas. Solo inicializa una ruta test.db inexistente, en un directorio temporal. La suite sustituye la lectura de sesión y la invalidación de caché durante ese proceso. Se prueban las acciones, la autorización sobre el usuario de SQLite, el hash y la persistencia reales. No cubre el login completo de Auth.js.
- El ensayo de Fase 0 sigue independiente e intacto. Prisma puede verificar o descargar sus motores durante la generación. El modo offline de Yarn no impide peticiones de las herramientas ejecutadas por los paquetes.
- El ensayo --smoke copia exclusivamente fuentes de src registradas en Git y una lista de configuraciones y pruebas. Si se añaden nuevas fuentes a src, revisar la lista antes del ensayo. Se requiere caché de Yarn en YARN_CACHE_FOLDER o en ~/.cache/yarn. Usa una instalación nueva con lockfile congelado y genera logotipos, sede, categoría y producto sintéticos. El build de Next puede requerir acceso a Google Fonts. No se simulan las fuentes.
- Antes de compilar, la base sintética ya desconectada se renombra a prod.db dentro de una SJT_DATA_ROOT privada temporal, hermana del checkout de ensayo. Se ajustan IMAGES_ROOT, BACKUP_DIR, SJT_ENV y NODE_ENV para producción simulada sin cambiar storagePaths. Se usa una clave de sesión efímera, URLs loopback y un host administrativo reservado .invalid. Nunca se copia .env, public, .next ni una base existente.
- Solo si yarn build termina con éxito se ejecuta yarn start en 127.0.0.1 con puerto temporal. Se comprueban diez respuestas HTTP, incluidas redirecciones y destinos de retorno. Se detiene el grupo del servidor en finally y al salir se limpia solo el entorno temporal creado. No es una prueba de navegador ni de hosting.
- El ensayo busca texto en el HTML de respuestas 200 excluyendo cabecera, scripts, estilos, plantillas y noscript. Comprueba la ausencia de la envoltura de error en esos 200. En redirecciones 307 de App Router la envoltura también puede aparecer, por lo que se verifica Location, el retorno administrativo y el contenido de las páginas de destino. Quedan fuera la visibilidad por CSS, la hidratación y la interacción en navegador.

## Fase 2 · Cotizador y contacto

El layout público lee QUOTATIONS_ENABLED en servidor. Solo el literal true activa el módulo. Si falta, vale false o contiene otra cadena, permanece apagado. El contexto de React recibe el booleano y un directorio público reducido. Las páginas prerenderizadas leen la configuración durante el build o regeneración y las dinámicas durante el render en servidor. Mantener los mismos valores en compilación y ejecución. Para cambiar el estado generar un build limpio, sustituir el artefacto completo, reiniciar el proceso e invalidar cachés de páginas de la versión anterior. Las pestañas abiertas requieren recarga. Reactivación productiva sujeta a aprobación y resolución de COT-001 a COT-011.

Desde Fase 3 se retira SJT_BRANCH_CONTACTS. Retirar también las antiguas variables NEXT_PUBLIC_WHATSAPP del futuro entorno. Ninguna actúa como respaldo. Aplicar la [migración](MIGRATIONS.md) y verificar las [asociaciones en el panel](COMMERCIAL_DATA.md) antes de publicar. Los vínculos nuevos empiezan nulos. Mantener QUOTATIONS_ENABLED=false.

El layout lee la cookie sjt-sede-v1 en servidor. El proveedor valida el slug contra el directorio actual. Prevalece la ruta de sede, seguida del parámetro sede único y de la preferencia válida. Una URL explícita inválida bloquea el destino. Elegir una sede modifica la URL y una selección operativa guarda una cookie de 30 días. El antiguo valor predeterminado de Zustand no acredita selección y se ignora. La clave del carrito permanece independiente. El directorio se comparte dentro del render y las escrituras invalidan el layout. Recargar pestañas abiertas para obtener cambios de terceros.

Ejecutar en entorno aislado con caché y requisitos de Fase 1. Cada ensayo crea su propio árbol temporal, solo copia las fuentes revisadas, inicializa SQLite sintética y detiene su servidor. No utilizar los datos comerciales del documento en las pruebas.

```sh
yarn test
python3 scripts/test-migrations.py
python3 scripts/test-environment.py
python3 scripts/verify-phase1.py --smoke --quotations false
python3 scripts/verify-phase1.py --smoke --quotations true
```

Opcionalmente, definir SJT_CHROMIUM como ruta absoluta al ejecutable Chromium local con bibliotecas compatibles al invocar cada comando --smoke. tests/cart-browser.mjs usa el protocolo DevTools por tubería desde Node, un perfil temporal y ancho móvil de 390 px. Requiere que Chromium pueda iniciar en la plataforma. Sin esa variable se ejecuta únicamente la verificación HTTP. No abrir enlaces externos ni usar perfiles personales. Cada navegación del ensayo de navegador precarga un carrito sintético de dos unidades antes del código de aplicación. Se comprueba la preservación con la bandera apagada y el contador, agregado y Ticket de Corte con ella encendida.

### Recorrido autenticado reproducible

Desde el checkout con Node, Yarn Classic, caché completa del lockfile y Python 3, exportar SJT_CHROMIUM con la ruta del ejecutable local. En Linux se necesitan las bibliotecas nativas del binario, entre ellas NSS, ATK, X11, GBM, ALSA y fontconfig, y un sandbox funcional. Comprobar la versión y las bibliotecas antes de ejecutar.

```sh
"$SJT_CHROMIUM" --version
ldd "$SJT_CHROMIUM"
python3 scripts/test-admin-e2e.py
python3 scripts/verify-phase1.py --smoke --quotations true
```

El [primer comando de prueba](../../scripts/test-admin-e2e.py) exige Chromium y ejecuta el smoke con false. Ambos recorridos ejecutan las pruebas públicas y administrativas cuando se proporciona el binario. La omisión del navegador en el smoke genérico no acredita los criterios 21 y 34. Exigir salida cero y ADMIN_E2E_PASS en ambos estados. El valor true se limita al proceso sintético.

Se crean credenciales efímeras, un árbol privado temporal y perfiles separados para navegación pública y panel. El panel usa localhost resuelto a loopback durante todo el recorrido. No se reutilizan perfiles ni archivos previos de /tmp. El build puede requerir red según lo descrito arriba.

## Fase 4.1 · Entorno verificado

Mantener Node 24.2.0 y Yarn Classic 1.22.22 para reproducir el ensayo local en Linux x64. Next y eslint-config-next 15.5.29, Sharp 0.35.5 con libvips 8.18.7, Zod 4.6.6 y source-map-js transitivo 1.2.2 sustituyen las versiones históricas anteriores. Ver [inventario y comprobación del lockfile](SECURITY_DEPENDENCIES.md).

Para comprobar el acceso a registros usar un directorio privado nuevo con solo package.json y yarn.lock, HOME temporal y YARN_CACHE_FOLDER vacío. Desactivar telemetría y generación automática de Prisma. Ejecutar la instalación congelada con red según el inventario. Mantener esa caché para los recorridos offline y configurar SJT_CHROMIUM con el ejecutable de Chromium compatible. En el worktree aislado sin archivos de entorno reales, generar el cliente con DATABASE_URL temporal según el procedimiento anterior. Ejecutar desde la raíz los siguientes comandos.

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

Exigir 29 pruebas aprobadas, SHARP_UPLOAD_PUBLIC_OK, LOGOUT_PROTECTED_OK y ADMIN_E2E_PASS en cada recorrido. Chromium OMITIDO invalida la verificación. El estado true se limita al ensayo sintético. Conservar QUOTATIONS_ENABLED=false y BACKUP_RETENTION=disabled fuera de las pruebas aisladas.

## Fase 4.1.1 · Verificación de herramientas

Usar un checkout aislado sin configuración ni datos reales. Entorno comprobado en Linux x64 bajo WSL2 con Node 24.2.0, Yarn Classic 1.22.22 y Chromium 159.0.8154.6. Queda pendiente un ensayo independiente en Linux nativo. No se certificaron Windows nativo ni CI/CD externo. Revisar la dependencia directa @esbuild/linux-x64 antes de certificar Windows. Las versiones de producción y los comandos de regresión de Fase 4.1 se conservan.

1. Crear un directorio temporal privado con HOME propio y una ruta YARN_CACHE_FOLDER inexistente. Copiar únicamente package.json y yarn.lock a un subdirectorio nuevo. Registrar sus SHA-256 y configurar CHECKPOINT_DISABLE=1, PRISMA_SKIP_POSTINSTALL_GENERATE=1 y NEXT_TELEMETRY_DISABLED=1.
2. Allí ejecutar `yarn install --frozen-lockfile --non-interactive --registry https://registry.npmjs.org`. Respetar las URL congeladas de registry.npmjs.org y registry.yarnpkg.com. Confirmar que las huellas de los manifiestos permanecen iguales.
3. Desde el checkout aislado ejecutar `yarn install --frozen-lockfile --offline --non-interactive` reutilizando esa caché. Comparar los manifiestos instalados, incluidos módulos anidados. El modo offline de Yarn no certifica independencia de la caché de motores Prisma ni desconexión de scripts de terceros. Generar el cliente con DATABASE_URL temporal.
4. Aplicar la [revisión del inventario](SECURITY_DEPENDENCIES.md) al grafo completo, a la instalación y a los grupos de producción y desarrollo exclusivo por separado. Comparar por GHSA único. Ejecutar los nueve comandos del bloque anterior configurando SJT_CHROMIUM. Mantener el cotizador desactivado fuera del smoke sintético y BACKUP_RETENTION=disabled.

## Sesiones y recuperación administrativa

Fase 4.3 no introduce variables nuevas. Las credenciales iniciales deben cumplir [ADR-014](DECISIONS.md). Antes del lanzamiento verificar el procedimiento de [recuperación del único ADMIN](AUTHENTICATION.md), además de la restauración de datos. Un respaldo antiguo puede recuperar versiones de sesión anteriores. Mantener el servicio aislado hasta resolver esa condición y comprobar la invalidación.

## Identidad de red en Fase 4.4

`SJT_CLIENT_IP_MODE=off` es el valor predeterminado para desarrollo, ensayos y producción. Ignora todas las cabeceras de IP sin desactivar los límites globales e individuales. Solo el ensayo aislado del [contrato de proxy](ABUSE_PROTECTION.md) activa `single-proxy`. No activarlo en el VPS antes de validar la frontera de Fase 6. Valores vacíos o desconocidos producen error explícito al inicializar la protección. El modo queda fijo por contexto. No hay variables de ajuste de los seis presupuestos. AUTH_TRUST_HOST y ADMIN_HOST no acreditan la IP.

## Almacenamiento de imágenes en Fase 4.5

No hay variables nuevas. Los destinos admitidos son `productos`, `sedes` y `contenido`, dentro de `IMAGES_ROOT`. El directorio de staging es el hermano `<IMAGES_ROOT>.pending`; debe quedar fuera de la base, los respaldos y `public`. Directorios `0700`, archivos `0600` y un único enlace. El archivo se escribe completo en `.part`, se sincroniza y se publica por `link` exclusivo sin sobrescritura. El inventario exige base en reposo, sin `-wal`, `-shm` ni `-journal`, y una ventana sin escrituras. Véase [seguridad de imágenes](IMAGE_SECURITY.md).

La entrega pública ocurre en `/uploads/<destino>/<archivo>` por un descriptor validado, con WebP, `Content-Length`, `nosniff` y caché inmutable. La URL puede existir antes de asociarse; el nombre aleatorio no autoriza. No se modifica `DATABASE_URL`, `IMAGES_ROOT`, `BACKUP_DIR`, `BACKUP_HMAC_KEY` ni la retención. En Fase 6 se deben comprobar el volumen persistente, el sistema de archivos, la casuística de interrupciones y la calibración física de los dos plazas de Sharp.

## Fase 6 — Origen, compilación y recuperación

El [manual de infraestructura](../../deploy/fase6/README.md) define los comandos de instalación privada, exposición condicionada y rollback. En Compose usar DOMAIN=theedudev.com para revisión. El valor se comparte con Caddy y forma AUTH_URL=https://theedudev.com. No configurar una segunda lista de orígenes. En un cambio autorizado de dominio usar únicamente DOMAIN=madererasanjudastadeo.com y recrear web y proxy. NEXT_PUBLIC_SITE_URL permanece en https://madererasanjudastadeo.com durante ambas etapas. Las cargas en producción requieren coincidencia con AUTH_URL según ADR-042. No usar la plantilla de desarrollo en el VPS.

La compilación migra una base vacía descartable. Usar el control de manifiestos del manual antes de inicializar datos. Verificar las tres familias de rutas con datos incorporados después del build, con y sin sede, conforme a ADR-043. Mantener QUOTATIONS_ENABLED=false, SJT_CLIENT_IP_MODE=off y BACKUP_RETENTION=disabled.

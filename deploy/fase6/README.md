# Fase 6 · Instalación preliminar en vmi3641315

La rama debe estar aprobada y publicada antes de ejecutar estos pasos. Mantener la aplicación privada. La revisión usa AUTH_URL para la sesión y el origen de cargas según ADR-042. Solo el modo privado se ensayó en WSL. Ni la configuración pública ni las credenciales del servidor se activan al construir.

## 1. Descargar desde el clon de una sola rama

Ejecutar como edponk en Bash. Conservar el checkout de Fase 5. Si una comprobación falla, detener la operación y revisar el motivo. El SHA a introducir es el que se apruebe para infraestructura tras el commit y push posteriores.

```bash
set -euo pipefail
cd /home/edponk/projects/maderera-sjt/web-comercial
base=e57f0be89d67fff6e2bf444049b587185a93ab0c
branch=estabilizacion/fase-6-infraestructura
test "$(git rev-parse HEAD)" = "$base"
test -z "$(git status --porcelain)"
git fetch --no-tags origin "refs/heads/$branch:refs/remotes/origin/$branch"
read -rp 'SHA completo de infraestructura aprobado: ' approved
test "$(git rev-parse "origin/$branch")" = "$approved"
git merge-base --is-ancestor "$base" "$approved"
git diff --exit-code "$base" "$approved" -- prisma package.json yarn.lock docker-compose.yml next.config.ts
git diff --exit-code "$base" "$approved" -- src \
  ':(exclude,literal)src/admin/auth/origin-policy.ts' ':(exclude,literal)src/app/api/uploads/route.ts' \
  ':(exclude,literal)src/shared/lib/site-url.ts' ':(exclude,literal)src/app/(public)/catalogo/[categorySlug]/page.tsx' \
  ':(exclude,literal)src/app/(public)/producto/[productSlug]/page.tsx' ':(exclude,literal)src/app/(public)/sedes/[sedeSlug]/page.tsx'
git diff "$base" "$approved" -- src
git diff --stat "$base" "$approved"
git worktree add --detach ../web-comercial-f6 "$approved"
cd ../web-comercial-f6
```

Para sesiones posteriores, volver a esta ruta y definir las funciones de operación.

```bash
cd /home/edponk/projects/maderera-sjt/web-comercial-f6
sjt() { bash deploy/fase6/compose.sh "$@"; }
private() { sjt private "$@"; }
sudo -v
uname -m
getent passwd 1000
df -h /var/lib
df -i /var/lib
sudo docker version
sudo docker compose version
sudo docker info --format '{{json .SecurityOptions}}'
sudo docker ps -a
sudo docker network ls
sudo ss -lntup
sudo ufw status
```

Confirmar x86_64, Docker rootful sin remapeo de UID, UID 1000 de confianza, Compose compatible con !override, espacio para capas, disco local con bloqueo SQLite y enlaces duros, proyecto sjt-fase6 libre y puertos 18080/18443 libres en loopback. Verificar que no hay reglas de reenvío hacia esos puertos. No alterar UFW, SSH ni otros servicios. Revisar los archivos recibidos antes de ejecutar scripts con sudo.

## 2. Preparar una sola vez

Guardar dos claves distintas en el gestor de contraseñas del operador. La de revisión será para el usuario HTTP review y la otra para el ADMIN. No introducirlas como argumentos.

```bash
sudo bash deploy/fase6/provision.sh
private config --quiet
sudo stat -c '%a %u %n' /var/lib/maderera-sjt/web-comercial/{runtime,backups,caddy-data,caddy-config} /etc/maderera-sjt/web-comercial/{auth,hmac,gate}
```

El script rechaza destinos ocupados. Crea directorios privados 0700, secretos aleatorios independientes y un hash bcrypt para Caddy. Los archivos auth, hmac y gate son 0400. El directorio padre queda restringido a root. Guardar una copia cifrada de recuperación de los secretos, especialmente hmac, fuera del VPS. No usar la plantilla del repositorio como archivo de secretos. No imprimir la configuración expandida.

La raíz del host /var/lib/maderera-sjt/web-comercial/runtime se monta en /data. SQLite queda en database/prod.db, las imágenes en images y el staging en images.pending, en el mismo montaje. Solo backup monta el almacén real de respaldos en /data/backups. Caddy conserva datos y configuración privados y públicos en directorios persistentes distintos. Los bind mounts sobreviven a la recreación de contenedores.

## 3. Construir e inicializar

```bash
private --profile ops build web ops
private run --rm -T --no-deps web node --input-type=module <tests/public-rendering.test.mjs
private run --rm -T ops init
private run --rm -T ops verify
sudo -v
bash deploy/fase6/admin.sh
private run --rm -T backup dry-run
private run --rm -T backup
```

El build requiere red para paquetes, motores y fuentes. Usa SQLite vacía migrada en la etapa builder, sin datos del host. El arranque no inicializa ni migra. Exigir las tres migraciones 0001_phase2, 0002_branch y 0003_session_version, diff vacío, integridad correcta y cero violaciones de claves foráneas. Si init falla, conservar la base y diagnosticar antes de continuar. Nunca borrar o reinicializar automáticamente.

El alta valida correo, contraseña y confirmación, exige tabla vacía y usa bcrypt con coste 12. Si existe un usuario, detenerse. Para recuperar al único ADMIN seguir docs/production/AUTHENTICATION.md con autorización separada. Para cargar datos comerciales se requiere aprobación del titular, revisión de origen, contactos e imágenes y respaldo previo. No emplear el seed.

## 4. Arrancar y validar en privado

```bash
private up -d --no-build --wait web caddy
private ps
sudo docker port "$(private ps -q web)"
sudo docker inspect "$(private ps -q web)" --format '{{json .NetworkSettings.Ports}}'
sudo ss -lntp
ca=/var/lib/maderera-sjt/web-comercial/caddy-data/caddy/pki/authorities/local/root.crt
sudo curl --noproxy '*' --cacert "$ca" --connect-to theedudev.com:443:127.0.0.1:18443 -sS -I https://theedudev.com/
sudo curl --noproxy '*' --cacert "$ca" --connect-to theedudev.com:443:127.0.0.1:18443 -sS -I -u review https://theedudev.com/admin/login
private logs --tail 60 web caddy
```

Esperar contenedor web healthy, puertos web vacíos, Caddy solo en 127.0.0.1, 401 sin contraseña y 200 con contraseña, X-Robots-Tag y CSP. No instalar la CA en el sistema. No aceptar TLS inválido. No usar datos empresariales para estas pruebas.

Para repetir desde el equipo local, abrir un túnel SSH autorizado y usar solo la parte pública de la CA, transferida por un canal verificado.

```bash
ssh -N -T -o ExitOnForwardFailure=yes -L 127.0.0.1:18443:127.0.0.1:18443 edponk@85.239.247.55
```

Usar curl en otra terminal con --connect-to como arriba y --cacert apuntando al certificado local. La URL mantiene origen HTTPS sin puerto adicional. No enviar credenciales sin comprobar el destino. Si el laboratorio local usa 18443, elegir otro puerto local y reflejarlo en --connect-to.

## 5. Publicación condicionada

**Detenerse aquí en el estado actual.** El VPS, la IP y los certificados públicos aún no están verificados. Comprobar en privado el POST autenticado con imagen sintética y Origin temporal (200), origen corporativo durante revisión (403) y sin sesión (401). No cambiar Origin en Caddy. No usar .synthetic, excepciones de prueba o credenciales locales. Exigir también fichas 200 y ausentes 404 tras recreación. Separar el ensayo sintético de los datos definitivos.

Antes de solicitar certificados, confirmar titularidad y dirección en la consola del proveedor, revisar A y AAAA por DNS externo para ambos nombres, ausencia de CAA incompatible y de otro servicio en 80/443. En WSL se puede usar Node sin instalarlo en el VPS.

```bash
node -e 'for (const h of ["theedudev.com","www.theedudev.com"]) for (const t of ["A","AAAA","CAA"]) require("dns").resolve(h,t,(e,a)=>console.log(h,t,e?.code||a))'
```

En el VPS, solo tras autorizar la validación pública del perímetro, ejecutar el siguiente bloque. La comprobación local de interfaces y resolución es complementaria. Si hay IPv6, NAT, IP distinta o discrepancias, detenerse. Este modo solicita certificados mediante ACME y devuelve 503 sin pasar peticiones HTTPS a Next.

```bash
python3 deploy/fase6/address-check.py
sudo ss -lntup
sjt challenge config --quiet
sjt challenge up -d --no-build --force-recreate caddy
sjt challenge logs --tail 60 caddy
for host in theedudev.com www.theedudev.com; do
  curl --noproxy '*' --resolve "$host:443:127.0.0.1" -sS -I "https://$host/"
done
```

Verificar desde una red externa ambos certificados válidos, respuesta 503, puerto 3000 inaccesible y ausencia de puertos adicionales en IPv4 e IPv6. No considerar UFW evidencia suficiente. En caso de fallo, volver a private inmediatamente.

Antes de review exigir validación de acceso, roles, logout, CSRF, cookies, CSP, origen y cargas positivas y negativas, limitación de intentos, límites de cuerpo y recursos, recuperación del respaldo e inventario. Verificar sobrescritura de X-SJT-Client-IP con peticiones sin cabecera y duplicadas en el destino real, sin registrar identificadores sensibles. Mantener off. Caddy estándar no aporta aquí limitación de frecuencia por IP en el perímetro. Resolver o aprobar la protección adicional para el acceso básico antes de exponerlo.

Solo con aceptación registrada de esos controles y aprobación de revisión externa, en la misma sesión Bash se podrá ejecutar el siguiente bloque.

```bash
SJT_REVIEW_APPROVED=YES sjt review config --quiet
SJT_REVIEW_APPROVED=YES sjt review up -d --no-build --force-recreate caddy
curl -sSI https://theedudev.com/
curl -sSI https://www.theedudev.com/
curl -sSI -u review https://theedudev.com/admin/login
```

Esperar 401, 308 al dominio raíz y 200 respectivamente. El acceso básico cubre toda la web, además del login propio. Caddy no reenvía Authorization. Robots deniega rastreo, sitemap se oculta y se añade noindex. Las canónicas y JSON-LD conservan el dominio corporativo. No se publica una web abierta ni se autoriza indexación. El mecanismo de aprobación del script es una precaución operativa, no una barrera para quien controla Docker.

## 6. Operación, respaldo y actualizaciones

Usar las funciones definidas arriba. Ante cualquier problema con el perímetro, detener primero Caddy. Los comandos siguientes recuperan el modo privado. Volver a validar los controles antes de otra exposición.

```bash
private stop caddy
private up -d --no-build --force-recreate caddy
private ps
private logs --tail 100 web caddy
sudo docker stats --no-stream "$(private ps -q web)" "$(private ps -q caddy)"
```

Para detener el proyecto, ejecutar `private stop caddy web`. Para iniciar en privado, usar `private up -d --no-build --wait web caddy`. No usar el Compose histórico, limpiezas globales ni opciones de borrado de volúmenes.

Antes de cada intervención coordinar una ventana sin escritores y confirmar que no hay otras tareas de respaldo, carga o edición activas.

```bash
private stop caddy web
private run --rm -T ops verify
private run --rm -T backup dry-run
private run --rm -T backup
sudo ls -ld /var/lib/maderera-sjt/web-comercial/backups/sjt-production-*
```

Exigir «Respaldo publicado y verificado». El trabajo ejecuta scripts/backup-db.sh con Bash, sqlite3 y tsx bloqueado. Autentica el manifiesto v2 y comprueba el inventario. Un directorio .pending o una marca de bloqueo requieren inspección. No automatizar la eliminación. Retención deshabilitada. Conservar copia externa cifrada y la clave HMAC por separado. Las copias de SQLite e imágenes no incluyen certificados, configuración o secretos.

### Actualizar

Registrar el SHA vigente, la etiqueta RELEASE, los identificadores de imagen y el respaldo verificado. No reutilizar etiquetas. El ejemplo supone primera actualización de f6-001 a f6-002 y cambio revisado compatible con los contratos actuales. Guardar el checkout anterior intacto.

```bash
old=$(git rev-parse HEAD)
branch=estabilizacion/fase-6-infraestructura
git fetch --no-tags origin "refs/heads/$branch:refs/remotes/origin/$branch"
read -rp 'Nuevo SHA aprobado: ' new
test "$(git rev-parse "origin/$branch")" = "$new"
git merge-base --is-ancestor "$old" "$new"
git diff --stat "$old" "$new"
git worktree add --detach ../web-comercial-f6-002 "$new"
cd ../web-comercial-f6-002
envfile=/etc/maderera-sjt/web-comercial/runtime.env
sudo grep -qx RELEASE=f6-001 "$envfile"
sudo sed -i 's/^RELEASE=f6-001$/RELEASE=f6-002/' "$envfile"
private config --quiet
private --profile ops build web ops
```

Con la aplicación detenida y respaldo restaurable, ejecutar solo migraciones previamente autorizadas. Si hay cambios de esquema, ensayar antes en una copia aislada y aprobar el plan de reversión.

```bash
private run --rm -T ops migrate
private run --rm -T ops verify
private up -d --no-build --wait web caddy
private ps
```

### Rollback compatible

Si el esquema sigue siendo compatible y la configuración previa es válida, volver al checkout e imágenes anteriores. Si el cambio de esquema o datos es incompatible, conservar el servicio detenido y pasar a restauración.

```bash
private stop caddy web
cd /home/edponk/projects/maderera-sjt/web-comercial-f6
envfile=/etc/maderera-sjt/web-comercial/runtime.env
sudo sed -i 's/^RELEASE=f6-002$/RELEASE=f6-001/' "$envfile"
sudo grep -qx RELEASE=f6-001 "$envfile"
sudo docker image inspect sjt6-web:f6-001 sjt6-ops:f6-001 --format '{{.Id}}'
private run --rm -T ops verify
private up -d --no-build --wait web caddy
```

### Restauración incompatible

Con autorización específica, seguir docs/production/ENVIRONMENT.md. Autenticar COMPLETE y el manifiesto original con HMAC antes de confiar en sus datos. Verificar inventario, archivos, SHA-256, rutas y ausencia de enlaces. Crear otra raíz privada fuera del checkout y restaurar snapshot.db como runtime/database/prod.db con imágenes y staging vacío. Conservar el conjunto anterior sin sobrescribirlo. Validar integridad, claves foráneas, permisos, esquema y referencias. Ensayar en otro proyecto aislado sin publicar puertos, invalidar sesiones revocadas, revisar ADMIN y verificar entrega de imágenes. Solo cambiar SJT_DIR tras aprobar la restauración y preparar también los directorios de Caddy y respaldos correspondientes. Nunca aplicar migraciones descendentes improvisadas.

## 7. Cambio futuro al dominio corporativo

Requiere aprobación de producción separada. Mantener el mismo proyecto, SJT_DIR, bases, imágenes y directorios de Caddy. Comprobar DNS, correo y certificados por separado. Cambiar DOMAIN en runtime.env a madererasanjudastadeo.com y adaptar la comprobación de direcciones a los registros aprobados. AUTH_URL se deriva de DOMAIN. NEXT_PUBLIC_SITE_URL ya tiene el valor canónico. Si cambia ese valor, reconstruir la imagen. Revisar cookies, sesiones, HSTS, redirect www, Server Actions y uploads. Rotar AUTH_SECRET de forma controlada al separar ambos entornos. Revisar expresamente la retirada de Basic Auth, bloqueo del sitemap y noindex solo en un cambio de lanzamiento autorizado. La configuración entregada mantiene esas restricciones aunque se cambie DOMAIN. La publicación definitiva permanece en NO-GO.


### Control de acceso pendiente

Antes de exponer la revisión, proponer una lista cerrada de IP de revisores en Caddy con remote_ip antes de basic_auth, solo tras demostrar que la IP recibida distingue clientes reales. Si no es fiable, mantener el túnel privado. Como control de frecuencia, proponer tras autorización un limitador por IP de fallos HTTP 401 del perímetro con 5 fallos en 5 minutos y bloqueo de 15 minutos, separado de los límites de Auth.js. Para evaluar un servicio de análisis de logs y bloqueo en el host se requiere aprobación de servicio, registro minimizado y reglas de red. Ensayar dos IP, NAT compartido, falsificación de cabeceras, expiración y recuperación. No registrar Authorization ni cookies. No se instaló ni activó ese control.

### Cambio del origen en privado

Solo en una ventana autorizada tras respaldo verificado y con el tráfico externo cerrado. Desde el checkout aprobado con las funciones del apartado 1, ejecutar en Bash. Rotar el secreto de sesión según el procedimiento autorizado y revisar por separado el comprobador de direcciones antes de habilitar ACME para otro dominio.

```bash
private stop caddy web
envfile=/etc/maderera-sjt/web-comercial/runtime.env
sudo grep -qx 'DOMAIN=theedudev[.]com' "$envfile"
sudo sed -i 's/^DOMAIN=theedudev[.]com$/DOMAIN=madererasanjudastadeo.com/' "$envfile"
private config --quiet
private up -d --no-build --force-recreate --wait web caddy
```

Repetir las pruebas del apartado 4 con el nombre corporativo y la CA privada. Exigir 403 para el origen temporal, login nuevo, cargas válidas y canónicas correctas. Para revertir, detener ambos servicios, invertir la sustitución exacta de DOMAIN y recrearlos en privado. El cambio no retira Basic Auth ni noindex.

## 8. Comprobaciones para una recuperación aislada

1. Detener escritores, registrar RELEASE, SHA, identidad de imágenes Docker, fecha e identificador de respaldo. Mantener el original y la copia externa cifrada intactos. Trabajar con el conjunto inmóvil, en un directorio privado que solo controle el operador. No restaurar sobre la raíz activa.
2. Comprobar que solo existen snapshot.db, images, manifest.json y COMPLETE. Rechazar enlaces, archivos especiales, rutas no canónicas, componentes repetidos y archivos con más de un enlace. Exigir propietario esperado, directorios 0700 y archivos 0600. Verificar COMPLETE como HMAC-SHA-256 hexadecimal de los bytes originales de manifest.json con la clave de 32 bytes decodificada de hex, sin imprimir la clave. Exigir versión 2, entorno production, UUID coincidente y fecha válida.
3. Comparar el árbol completo de images y snapshot.db contra entries, incluidas carpetas vacías, tamaños y SHA-256. Comprobar identidad de inodos en el almacén original. Una copia transportada tendrá otros inodos. No regenerar la firma ni reutilizarla para retención. Ante una diferencia, aislar y detenerse.
4. En un directorio nuevo, con umask 077, crear runtime/database, runtime/backups, runtime/images.pending y backups. Copiar snapshot.db a runtime/database/prod.db e images a runtime/images. Verificar de nuevo hashes, UID/GID 1000, permisos y staging vacío. Usar un archivo de entorno independiente, con SJT_DIR apuntando a la nueva raíz y RELEASE compatible. No cambiar el runtime.env activo.
5. Ejecutar el control de esquema e integridad sin iniciar el servidor ni publicar puertos. El operador introduce la ruta del archivo aislado, previamente revisado. Este comando solo usa el servicio ops.

```bash
read -rp 'Archivo de entorno de la copia aislada: ' isolated_env
sudo docker compose -p sjt-f6-restore --env-file "$isolated_env" -f compose.prod.yml run --rm -T ops verify
```

6. Exigir integrity_check correcto y foreign_key_check vacío. Cotejar galerías, portadas de productos y sedes, y referencias locales de contenido con el inventario. Decodificar cada imagen. Investigar huérfanos sin borrarlos. Ensayar con acceso privado separado, verificando login, roles, fichas y bytes servidos, nunca con ACME ni puertos públicos. Aprobar explícitamente el cambio de raíz y la invalidación de sesiones antes de reabrir. Si falla, conservar ambas raíces y volver al checkout y raíz compatibles anteriores en privado.

En la instalación inicial, si todavía no existe una versión anterior aprobada, el rollback consiste en detener Caddy y web, preservar los datos y mantener la instalación cerrada. No volver a una imagen que ya se sabe incompatible con el dominio o el renderizado.

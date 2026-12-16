# Autenticación y administración de usuarios · Fase 4.3

Base `94756344ae1eabe023df2880ef484f288d83acd9`. Aplican [ADR-013 a ADR-015](DECISIONS.md) y la [matriz de permisos](AUTHORIZATION.md). Producción NO-GO.

## Estado anterior y cambio de autoridad

En 4.2 Credentials comprobaba correo, activo y bcrypt. JWT y session transportaban ID y rol. La aplicación releía la cuenta, por lo que la baja y eliminación ya impedían operar. El cambio de contraseña no invalidaba JWT, una sesión podía recuperar acceso tras reactivar y un cambio de rol se aplicaba sin nueva autenticación. El recuento del último administrador y su mutación eran operaciones separadas. La carrera era un riesgo inferido de ese orden. No se consultaron cuentas reales.

Login, formulario y Zod recortaban las claves. El esquema aceptaba de 8 a 128 unidades de cadena. Con bcryptjs instalado, una prueba sintética aceptó un sufijo después de 72 bytes. La longitud original no se deduce del hash.

## Identidad y vigencia

- Credentials usa correo recortado en minúsculas y contraseña exacta. Rechaza entradas incompatibles antes de bcrypt, compara también con un hash ficticio para una cuenta ausente y vuelve a consultar la cuenta tras verificar la contraseña. Deben coincidir ID, correo, hash, rol, estado activo y versión. El login devuelve la versión de la primera lectura. Si una revocación se compromete tras la segunda lectura, el token emitido queda obsoleto.
- El callback JWT copia ID, rol y sessionVersion desde el usuario autenticado. Ignora datos de actualización del cliente. Ni la renovación ni el callback de sesión leen una versión más reciente para sustituir la del token. Se admiten enteros entre 1 y 2147483647. El middleware rechaza identificadores o versiones mal formados, también en login para evitar bucles con JWT anteriores a la migración.
- La identidad efectiva se calcula en [current-user.ts](../../src/admin/auth/current-user.ts). Exige un ID válido, cuenta existente y activa, versión coincidente y rol persistido ADMIN o VENDEDOR. El rol del JWT no concede acceso. Una consulta fallida deniega permisos. El login devuelve el mismo rechazo para credenciales erróneas, cuenta ausente, rol inválido y cuenta inactiva. Los fallos de consulta se registran por categoría. Los errores de transporte tienen un mensaje genérico. No se garantiza tiempo constante de extremo a extremo.
- El endpoint GET de sesión puede seguir devolviendo identidad y versión antiguas, incluso al renovar la cookie. No utilizar esa respuesta para otorgar permisos. El panel redirige a login con expired=1 para identidades obsoletas. Una carga protegida recibe 401. Una sesión expirada o ausente requiere login. Se conservan las redirecciones de Next fuera del manejo de conflictos SQL.
- La estrategia JWT mantiene maxAge de 86 400 segundos por emisión. El endpoint de sesión renueva el vencimiento. Una lectura de servidor mediante auth() sin argumentos no propaga por sí sola la cookie renovada al navegador. La versión instalada admite tolerancia de reloj de 15 segundos al decodificar. No existe un máximo absoluto de 24 horas desde el primer login.
- signOut elimina la cookie del contexto actual. Otra copia del mismo JWT puede seguir siendo válida hasta expirar o cambiar la versión. No hay revocación persistente individual por dispositivo ni sincronización periódica de pestañas.

| Cambio comprometido | Efecto |
|---|---|
| Alta | Versión inicial 1 |
| Contraseña efectiva, correo efectivo, rol, baja o reactivación | Incremento atómico único por mutación, aun si combina cambios |
| Nombre, misma contraseña o valores sensibles sin cambios | Versión conservada |
| Eliminación | La identidad deja de existir |
| Revocación propia | Redirección a login después del compromiso |
| Versión agotada | Rechazar el cambio sensible, sin reinicio automático |

## Contraseñas

Para alta y sustitución se exigen 15 puntos de código Unicode como mínimo y 72 bytes UTF-8 como máximo. Se rechazan sustitutos aislados. Los espacios cuentan, sin recorte, normalización ni reglas de composición. El servidor valida mediante Zod y el helper de hash. bcryptjs mantiene coste 12. La interfaz omite la contraseña vacía al editar. Una cadena vacía enviada expresamente al servidor se rechaza. Omitir la contraseña conserva el hash. Enviar explícitamente la misma clave genera una sal y un hash nuevos sin cambiar la versión. El servidor comprueba en la transacción que el hash comparado sigue vigente. El correo se compara después de canonizarlo.

El login acepta contraseñas históricas cortas, nunca entradas vacías o superiores a 72 bytes. Si el flujo anterior eliminó espacios extremos, se debe introducir el valor que realmente se guardó, sin esos espacios. No hay segundo intento con otra variante. Un hash histórico truncado puede coincidir con el prefijo original de 72 bytes. No se puede detectar ni corregir retrospectivamente esa equivalencia examinando el hash. No indicar al usuario que trunque su clave. Restablecer la credencial afectada por un canal autorizado.

## Recuperación del único administrador

Requisito previo al lanzamiento. Si el único ADMIN no puede entrar, el panel no basta. El ensayo de integración prueba la operación sobre una identidad sintética sin sesión. No se distribuye una herramienta de recuperación ni se habilita un endpoint alternativo.

1. Obtener autorización operativa registrada, verificar identidad por un canal independiente, identificar el ID inequívoco del ADMIN y exigir acceso restringido del operador al entorno. Detener escrituras, hacer respaldo consistente y comprobar su restauración aislada.
2. En mantenimiento local controlado y previamente aprobado, recibir la nueva clave por entrada privada sin eco, sin argumentos, historial, archivos ni logs. Validar y calcular bcrypt de coste 12 fuera de la transacción. Nunca enviar el hash al navegador.
3. En una transacción de escritura verificar ID, rol ADMIN, activo y versión esperada con margen para incrementar. Sustituir solo el hash e incrementar la versión una vez. Exigir exactamente una fila y al menos un ADMIN activo. Ante discrepancias, abortar y escalar. No crear cuentas, cambiar roles ni editar el historial de migraciones.
4. Verificar acceso nuevo, rechazo de sesiones anteriores e integridad. Registrar autorización, operador, fecha y resultado sin credenciales. Si se restaura una copia antigua, no reabrir el servicio con versiones o credenciales revocadas sin revisar la invalidación de tokens.

Pendientes la aprobación del mecanismo operativo y el ensayo integral del procedimiento en el entorno de lanzamiento. El caso de cuenta inexistente, inactiva o versión agotada requiere intervención específica.

## Concurrencia e integridad

Las cuatro acciones verifican ADMIN antes de preparar una mutación. El hash se compara y calcula fuera de la sección de escritura. Si se comparó un hash, el escritor exige que siga siendo el mismo. No se envían objetos de formulario directamente a Prisma.

[write.ts](../../src/admin/usuarios/write.ts) usa una transacción Serializable de Prisma 6.19.3. La primera sentencia UPDATE con WHERE 0 solicita el escritor SQLite sin modificar filas. Antes de leer el objetivo se vuelve a comprobar que el actor existe, permanece activo y ADMIN y conserva su versión. Si el destino pierde la condición de ADMIN activo, debe existir otro dentro de la misma transacción. Se parte de una base con al menos un ADMIN activo. La garantía cubre las cuatro acciones, no intervenciones SQL externas.

La revocación es efectiva al confirmar la escritura. Si otro escritor obtiene el turno después, vuelve a validar al actor. Si obtuvo antes el turno, puede confirmar antes de la revocación. El límite de espera de adquisición configurado en Prisma es 5 s y el de la transacción 8 s. El bloqueo de SQLite también depende del driver. P1008, P2024, P2028 y P2034 reciben un mensaje de conflicto. No hay reintentos automáticos. Una colisión de correo P2002 devuelve un error de campo. Solo se revalida la caché después de confirmar. No se cancelan retroactivamente operaciones ya comprometidas, otras acciones administrativas en curso ni archivos en procesamiento.

## Evidencia reproducible

Ejecutar los [comandos de regresión](AUTHORIZATION.md) con el cliente Prisma regenerado para este esquema, Chromium configurado mediante SJT_CHROMIUM y la caché Yarn Classic disponible. Revisar por separado [migración y recuperación](MIGRATIONS.md). Ningún secreto real es necesario.

- [Pruebas de usuarios](../../tests/usuarios.test.ts) conservan las garantías de 33 casos y añaden seis. La edición sin cambio ahora omite la clave y se exige que el envío vacío falle. La frontera sustituida incluye la versión. El cambio directo de rol sin incrementar en una fixture sigue verificando la autoridad del rol persistido. Las acciones reales incrementan la versión. Se valida el callback de actualización y se usa el códec real de JWT con secreto efímero y expiración controlada.
- LOGIN_RACE_OK coordina una pausa después de bcrypt mientras otra operación cambia el correo o el hash y exige que la verificación pendiente falle. CONCURRENT_ADMIN_INVARIANT_OK verifica cinco pares de bajas, eliminaciones y degradaciones, doble eliminación del mismo objetivo, dos incrementos acumulados, revocación del actor, rollback y bloqueo. Dos clientes independientes se liberan mediante una barrera común. Para observar contención se mantiene el escritor hasta que el segundo cliente, con timeout de prueba de un segundo, devuelve P1008. SYNTHETIC_RECOVERY_OK verifica el restablecimiento aislado del único ADMIN.
- [Chromium](../../tests/admin-e2e.mjs) usa una cuenta administrativa de gestión y dos contextos independientes para la misma cuenta de prueba. Tras cambiar la contraseña se envía desde un formulario abierto una acción de producto y se prueba la carga protegida. Se comparan tablas y archivos, la versión antigua y el desplazamiento real de la expiración de cookie. Se exige GLOBAL_REVOCATION_RENEWAL_OK, REAUTHENTICATION_OK, EMAIL_REVOCATION_OK, SELF_REVOCATION_OK y ROLE_REACTIVATION_DELETE_OK además de todos los marcadores de 4.2. El logout se comprueba por desaparición de cookie, sesión nula y navegación posterior protegida. No se alteran cookies manualmente.

### Verificación complementaria del 14 de diciembre

Se revisó la edición con la misma contraseña explícita. La prueba comprueba nuevo hash válido, versión intacta y login válido. Después modifica solo el nombre y exige que el hash permanezca idéntico. La prueba de cambio efectivo mantiene la exigencia de incrementar la versión.

En un ensayo adicional en memoria se utilizó Auth de @auth/core con la configuración local y un secreto efímero. Se enviaron siete solicitudes sintéticas al manejador de sesión. La respuesta fue nula con versión ausente, cero, cadena numérica, fracción, valor fuera del rango y token expirado. Una versión 1 vigente produjo la sesión esperada. Es un ensayo independiente de las 39 pruebas versionadas y de los recorridos con credenciales reales sintéticas.

Huella conjunta de las 19 fuentes, pruebas y scripts modificados o nuevos y los dos manifiestos, sin Markdown. Para reproducirla, ordenar las rutas relativas, calcular SHA-256 por archivo y concatenar el hexadecimal en minúsculas, un espacio, la ruta y LF para cada fila. El SHA-256 de ese texto UTF-8 es `b14a176195e9404387bbf0d3873b48c26d40d4cda797c2d48e13cabfaf9ddbd5`.

Reproducción desde la raíz del worktree con las dependencias instaladas. Ejecutar el bloque completo en una shell POSIX. Las solicitudes se resuelven en memoria, sin servidor, cookies del navegador ni base real. Se espera HTTP 200 con cuerpo nulo en los seis rechazos y versión 1 en el caso vigente. El JWT expirado puede producir JWTSessionError. El proceso debe terminar en cero con el marcador de siete casos. No forma parte de yarn test.

```sh
env -i PATH="$PATH" HOME="$HOME" NODE_ENV=test SJT_ENV=test QUOTATIONS_ENABLED=false BACKUP_RETENTION=disabled node --import tsx --input-type=module <<'JS'
import { Auth } from "@auth/core";
import { encode } from "@auth/core/jwt";
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
const {authConfig} = createRequire(import.meta.url)("./src/admin/auth/config.ts");
const secret=randomBytes(32).toString("hex"), salt="authjs.session-token";
for (const [version,age,valid] of [[undefined,86400,false],[0,86400,false],["1",86400,false],[1.5,86400,false],[2147483648,86400,false],[1,-60,false],[1,86400,true]]) {
 const token=await encode({secret,salt,maxAge:age,token:{id:"fixture-only",sessionVersion:version}});
 const r=await Auth(new Request("http://localhost/api/auth/session",{headers:{cookie:salt+"="+token}}),{...authConfig,secret,basePath:"/api/auth",trustHost:true});
 assert.equal(r.status,200);
 const s=await r.json();
 assert.ok(valid?s?.user?.sessionVersion===1:s===null);
}
console.log("AUTH_CORE_EPHEMERAL_SESSION_CASES_OK 7/7")
JS
```

### Seguimiento de la identidad aparente

En el cierre se verificó que solo current-user.ts consume auth() para el panel. Las 17 acciones, las 16 páginas privadas, los diez modales y el POST de imágenes comprueban la identidad persistente. Una cookie renovada con una versión revocada no permite operar. El endpoint de sesión puede seguir mostrando datos de la identidad que se emitió antes de la revocación.

En una intervención posterior con autorización, evaluar una comprobación persistente en el callback JWT de Node antes de renovar. Devolver null ante revocación confirmada permitiría retirar la identidad y solicitar la eliminación de la cookie con Auth.js sin cambiar la estrategia JWT. Medir las consultas adicionales, evitar duplicar lecturas, distinguir fallos transitorios de bajas e inspeccionar el retorno al login para evitar bucles en middleware. Repetir pruebas de renovación, sesión nula, reautenticación y dos contextos. La autoridad de las operaciones debe seguir siendo persistente. Esta alternativa no está implementada.

## Matriz de aceptación de Fase 4.3

Validación local del 13 y 14 de diciembre de 2026 en Linux x64 bajo WSL2, Chromium y SQLite sintética. Los tres recorridos finales completaron los marcadores de 4.2 y 4.3, con dos logouts cada uno. El cotizador se habilitó solo en el último smoke. No se certifican Windows nativo, Linux nativo independiente, CI/CD externo ni infraestructura productiva.

| Nº | Criterio | Evidencia | Estado |
|---|---|---|---|
| 1 | HEAD inicial | 94756344ae1eabe023df2880ef484f288d83acd9 | PASS |
| 2 | Árbol inicial limpio | git status sin cambios en los cinco worktrees | PASS |
| 3 | Referencias protegidas | Comparación exacta de cinco referencias | PASS |
| 4 | Historia conservada | Nueve commits desde 8709fe3 | PASS |
| 5 | Diagnóstico | Estado inicial y riesgos distinguidos en este documento | PASS |
| 6 | Arquitectura | Auth.js Credentials, JWT y SQLite | PASS |
| 7 | Autorización | ADR-013 aprobado expresamente | PASS |
| 8 | Migración aditiva | 0003 añade solo sessionVersion | PASS |
| 9 | Instalación limpia | Prisma migrate deploy desde cero | PASS |
| 10 | Actualización poblada | Comparación de las diez tablas y los hashes | PASS |
| 11 | Integridad y recuperación | P3018 inducido, respaldo restaurado, segundo deploy y diff vacío | PASS |
| 12 | Versión persistente | Inicial 1 y rechazo ante agotamiento | PASS |
| 13 | Emisión desde servidor | Login real y versión comprobada en dos contextos | PASS |
| 14 | Versiones inválidas | Callback e integración con tipos, ausencias y rangos inválidos | PASS |
| 15 | Sesiones antiguas | Formulario, navegación y carga rechazados | PASS |
| 16 | Actualización del cliente | Callback con trigger update ignora la versión enviada | PASS |
| 17 | Cambio de clave | Dos dispositivos y revocación propia | PASS |
| 18 | Cambio de rol | Sesión de ventas revocada antes de acceder como ADMIN | PASS |
| 19 | Desactivación | 401 y redirección a login | PASS |
| 20 | Reactivación | Versión antigua denegada tras reactivar | PASS |
| 21 | Eliminación | Sesión real sin usuario persistido | PASS |
| 22 | Cambios no sensibles | Solo nombre conserva el hash. La misma clave explícita renueva el hash y mantiene la versión | PASS |
| 23 | Logout | Cookie ausente, sesión nula y nueva navegación denegada | PASS |
| 24 | Expiración | Códec JWT, 86 400 s, rechazo expirado y renovación real | PASS |
| 25 | Carrera de login | Barrera bcrypt con correo y contraseña | PASS |
| 26 | Último ADMIN secuencial | Borrado, baja, degradación y cambio combinado rechazados | PASS |
| 27 | Último ADMIN concurrente | Dos clientes y cinco parejas de mutaciones | PASS |
| 28 | Actor transaccional | Revocación antes de la escritura de otro cliente | PASS |
| 29 | Conflictos y rollback | P1008 inducido y huella idéntica tras rollback | PASS |
| 30 | Contraseñas en servidor | Zod, acciones y hash con coste 12 | PASS |
| 31 | Límite UTF-8 | 72 bytes admitidos, 73 rechazados antes de bcrypt | PASS |
| 32 | Históricos | Clave corta, espacios exactos y recuperación sin sesión | PASS |
| 33 | Errores seguros | Login genérico, comparación ficticia y mensajes de conflicto | PASS |
| 34 | TypeScript | tsc sin errores | PASS |
| 35 | ESLint | Cero errores y siete advertencias previas | PASS |
| 36 | Regresiones previas | 33 casos conservados con adaptaciones documentadas | PASS |
| 37 | Nuevas pruebas | Seis casos adicionales, 39 en total sin omisiones | PASS |
| 38 | E2E real | Tres builds, 30 HTTP, dos estados, tres recorridos y seis logouts | PASS |
| 39 | Trazabilidad | ADR, inventario, migración y requisitos de lanzamiento | PASS |
| 40 | Restricciones | Manifiestos sin cambios, bases sintéticas, sin despliegue | PASS |

F4-REV-003, F4-REV-004 y F4-REV-007 resueltos en el alcance verificado. F4-REV-008 tratado solo en usuarios. La recuperación operativa del único ADMIN sigue siendo requisito previo al lanzamiento. Pendiente de revisión y autorización de commits. Producción NO-GO.

## Admisión en Fase 4.4

El proveedor Credentials reserva los presupuestos de [protección contra abuso](ABUSE_PROTECTION.md) y una plaza de verificación antes de consultar SQLite o comparar con bcrypt. Un rechazo no cambia usuarios ni sesiones. La página muestra el mismo mensaje para fallos de credenciales y limitaciones. Las diferencias temporales siguen siendo posibles. Se conservan la comparación ficticia, la segunda lectura persistente y los ADR-013 a ADR-015. Las operaciones de sesión, CSRF y logout no consumen el presupuesto de Credentials.


## Fase 4.7.1 — Estado de identidad no disponible

La lectura de Auth.js o de la identidad persistida distingue `unavailable` de `anonymous` y `expired`. `unavailable` nunca autoriza: las páginas/acciones propagan un error temporal genérico; uploads responde 503 `no-store` antes de validar destino, consumir presupuesto de usuario o leer el cuerpo. Las excepciones internas no se devuelven ni se convierten en expiración. `sessionVersion`, cookies, roles, duración de sesión y CSRF no cambian. La cobertura sintética diferencia fallos de Auth.js y SQLite y confirma recuperación posterior; la respuesta HTTP de upload se comprueba mediante invocación directa del handler, no por navegador. F1-REV-001 queda mitigado en esos consumidores locales, sujeto a regresión integrada de Fase 4.7.2. Producción NO-GO.

La integración de Fase 4.7.2 terminó satisfactoriamente: el build mantiene `/admin` dinámico, el acceso anónimo va a `/admin/login` y el E2E autentica y accede al panel. `unstable_rethrow` preserva las señales de control de flujo de Next.js durante prerender; los fallos operativos de identidad siguen como `unavailable` y fail-closed. Se ejecutaron de nuevo las pruebas de identidad dentro de `yarn test` (75/75 total, incluidas 2 HTTP Origin) y el smoke false/true. El control Auth.js CSRF `AUTH_CSRF_REJECTED_OK` fue acreditado en smoke true mediante envío sin token CSRF válido y comprobación de que no se emite cookie de sesión; es evidencia separada de Origin de uploads y de Server Actions. F1-REV-001 queda **RESOLVED LOCAL** para los consumidores cubiertos, sin certificar infraestructura productiva.

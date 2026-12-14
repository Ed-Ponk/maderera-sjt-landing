# Fase 4.1 · Inventario de seguridad de dependencias

Consulta del 13 de diciembre de 2026. Base `8709fe37fd97af0a968afa2c1715649dd2210a2c`. Producción NO-GO. Este inventario se limita a F4-REV-001 y F4-REV-015. No adjudica correspondencias a SEC históricos.

## Línea base local

Linux x64, Node 24.2.0, Yarn Classic 1.22.22, Chromium 159.0.8154.6. Prisma y cliente 6.19.3 con motores Debian OpenSSL 3, React y React DOM 19.2.8, next-auth 5.0.0-beta.32, @auth/core 0.41.3, Next y eslint-config-next 15.5.23, Sharp 0.35.3, libvips empaquetado por @img/sharp-libvips-linux-x64 1.3.2, Zod 4.4.3 y source-map-js 1.2.1. También dependen de la plataforma SWC y esbuild.

La instalación inicial usó caché local de Yarn y lockfile congelado. Se contrastaron las 13 dependencias directas de aplicación y 14 de desarrollo con los manifiestos instalados. Las 488 entradas del lockfile incluyen integridad. Se recorrieron las dependencias normales y opcionales desde ambas listas directas. Se clasificaron 68 combinaciones nombre/versión alcanzables desde producción y 420 exclusivas de desarrollo. Es una clasificación conservadora del grafo que incluye binarios opcionales de otras plataformas.

### Huellas SHA-256 de partida

```text
b8c87d4fd3c4b7e198f310b01652db8de1b3e49f285f0acc8b7bc5df2eefd515  package.json
5614b5d6663ee512eea6b35026321afeb549a8fecee81451a27d44746360e1b4  yarn.lock
5ae6423adbc64140e4ca2b69bd14ae24adbb6d2da60ee0b4dd62ab3c67ba54ef  next.config.ts
5258551c6625f72f5e0f3115a14e230155d2dc1173f5c85f3ed83e1947942a2d  tsconfig.json
c04850007590b16f05ea0be73d809c23a8e55d0bc67179d9e1462394a7ca0c2c  prisma/schema.prisma
```

## Avisos de partida

El servicio de [avisos de npm](https://docs.npmjs.com/cli/v11/commands/npm-audit/) devolvió 24 identificadores distintos y 27 coincidencias de rango. Se contrastaron los intervalos y parches con GitHub Advisory Database. Se indica el primer parche de la línea correspondiente al inventario. Cada coincidencia indica una versión afectada, sin demostrar explotación en esta instalación.

| Fuente | Paquete inicial | Rango afectado | Parche | Severidad | Aplicabilidad |
|---|---|---|---|---|---|
| [GHSA-qhr7-859c-m2p7](https://github.com/advisories/GHSA-qhr7-859c-m2p7) | brace-expansion 5.0.9 | `>=4.0.0 <5.0.11` | 5.0.11 | Alta | Patrones de herramientas locales |
| [GHSA-6j4f-fj2g-mc7p](https://github.com/advisories/GHSA-6j4f-fj2g-mc7p) | brace-expansion 1.1.18 | `<1.1.19` | 1.1.19 | Alta | Patrones de herramientas locales |
| [GHSA-6j4f-fj2g-mc7p](https://github.com/advisories/GHSA-6j4f-fj2g-mc7p) | brace-expansion 5.0.9 | `>=4.0.0 <5.0.10` | 5.0.10 | Alta | Patrones de herramientas locales |
| [GHSA-q2hr-2g5m-vwhr](https://github.com/advisories/GHSA-q2hr-2g5m-vwhr) | brace-expansion 1.1.18 | `<1.1.21` | 1.1.21 | Moderada | Patrones de herramientas locales |
| [GHSA-q2hr-2g5m-vwhr](https://github.com/advisories/GHSA-q2hr-2g5m-vwhr) | brace-expansion 5.0.9 | `>=4.0.0 <5.0.12` | 5.0.12 | Moderada | Patrones de herramientas locales |
| [GHSA-qhr7-859c-m2p7](https://github.com/advisories/GHSA-qhr7-859c-m2p7) | brace-expansion 1.1.18 | `<1.1.20` | 1.1.20 | Alta | Patrones de herramientas locales |
| [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) | cross-spawn 7.0.6 | `>=7.0.0 <7.1.0` | 7.1.0 | Crítica | Windows, fuera del entorno Linux comprobado |
| [GHSA-m6qr-m48x-3xhh](https://github.com/advisories/GHSA-m6qr-m48x-3xhh) | cross-spawn 7.0.6 | `>=7.0.4 <7.1.0` | 7.1.0 | Alta | Windows, fuera del entorno Linux comprobado |
| [GHSA-w3gc-668g-rf8f](https://github.com/advisories/GHSA-w3gc-668g-rf8f) | cross-spawn 7.0.6 | `>=7.0.0 <7.1.1` | 7.1.1 | Alta | Windows, fuera del entorno Linux comprobado |
| [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw) | effect 3.21.0 | `<=3.22.0` | 3.22.1 | Alta | Dependencia de la configuración de Prisma CLI |
| [GHSA-2883-xcg3-v3hh](https://github.com/advisories/GHSA-2883-xcg3-v3hh) | js-yaml 4.3.1 | `>=4.0.0 <4.3.2` | 4.3.2 | Alta | Configuración YAML de herramientas |
| [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) | minimatch 10.2.6 | `>=7.0.0 <11.0.1` | 11.0.1 | Moderada | Patrones de desarrollo, solo línea 10 afectada |
| [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) | minimatch 10.2.6 | `>=7.4.0 <=11.0.7` | 11.0.8 | Moderada | Patrones de desarrollo, solo línea 10 afectada |
| [GHSA-p293-qw3h-jr36](https://github.com/advisories/GHSA-p293-qw3h-jr36) | next 15.5.23 | `>=13.4.0 <15.5.24` | 15.5.24 | Crítica | Específico de Windows, entorno local Linux |
| [GHSA-2xp9-vwfh-vxw4](https://github.com/advisories/GHSA-2xp9-vwfh-vxw4) | next 15.5.23 | `>=10.0.0 <15.5.24` | 15.5.24 | Crítica | Optimización de imágenes, AVIF condicionado al origen |
| [GHSA-mcj8-r9mp-w47p](https://github.com/advisories/GHSA-mcj8-r9mp-w47p) | next 15.5.23 | `>=15.0.0 <15.5.27` | 15.5.27 | Moderada | Caché SSG/ISR, depende de rutas generadas |
| [GHSA-4jqv-mc3x-m676](https://github.com/advisories/GHSA-4jqv-mc3x-m676) | next 15.5.23 | `>=15.0.0 <15.5.27` | 15.5.27 | Moderada | SSG/ISR en hosting propio, condicionado al despliegue |
| [GHSA-p3m5-59mp-jv5r](https://github.com/advisories/GHSA-p3m5-59mp-jv5r) | next 15.5.23 | `>=13.0.0 <=15.5.27` | 15.5.28 | Alta | Server Actions presentes |
| [GHSA-2464-fhr4-w9xw](https://github.com/advisories/GHSA-2464-fhr4-w9xw) | next 15.5.23 | `>=10.0.0 <=15.5.27` | 15.5.28 | Crítica | Optimizador de imágenes, SVG condicionado al origen |
| [GHSA-7qx7-33qx-rqx2](https://github.com/advisories/GHSA-7qx7-33qx-rqx2) | next 15.5.23 | `>=15.0.0 <=15.5.28` | 15.5.29 | Moderada | Optimizador de imágenes habilitado |
| [GHSA-f3mh-rxg3-f5g2](https://github.com/advisories/GHSA-f3mh-rxg3-f5g2) | next 15.5.23 | `>=15.0.0 <=15.5.28` | 15.5.29 | Moderada | Rutas Edge, no se confirmó el supuesto del aviso |
| [GHSA-pc58-hwjq-p385](https://github.com/advisories/GHSA-pc58-hwjq-p385) | next 15.5.23 | `<=15.5.28` | 15.5.29 | Moderada | Sin reenvío directo de respuestas externas identificado |
| [GHSA-rj75-hqrm-r3gf](https://github.com/advisories/GHSA-rj75-hqrm-r3gf) | postcss-selector-parser 6.1.4 | `<6.1.5` | 6.1.5 | Moderada | Selectores de CSS durante compilación |
| [GHSA-rgj7-g3m4-5g8c](https://github.com/advisories/GHSA-rgj7-g3m4-5g8c) | sharp 0.35.3 | `<0.35.4` | 0.35.4 | Alta | Decodificación nativa de imágenes |
| [GHSA-wq5f-xc86-pv6w](https://github.com/advisories/GHSA-wq5f-xc86-pv6w) | sharp 0.35.3 | `<0.35.5` | 0.35.5 | Alta | Decodificación nativa de imágenes |
| [GHSA-68fv-2mgg-jv7q](https://github.com/advisories/GHSA-68fv-2mgg-jv7q) | source-map-js 1.2.1 | `>=1.0.0 <1.2.2` | 1.2.2 | Alta | Mapas de fuentes vía PostCSS, sin entrada pública acreditada |
| [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) | zod 4.4.3 | `<4.6.6` | 4.6.6 | Alta | Esquemas administrativos. No se acreditó el uso de colecciones con límites afectados |

El [registro npm de Next](https://registry.npmjs.org/-/package/next/dist-tags) indicaba backport 15.5.29. Los [avisos de esa versión](https://github.com/vercel/next.js/releases/tag/v15.5.29) se contrastaron con el conjunto de avisos de npm. La [política oficial](https://nextjs.org/support-policy) extiende el soporte de seguridad de Next 15 hasta el **31 de enero de 2027**. Programar la evaluación de una migración mayor antes de esa fecha con autorización independiente.

Se consultaron los [avisos de React](https://react.dev/blog/2025/12/11/denial-of-service-and-source-code-exposure-in-react-server-components) y [Auth.js](https://github.com/nextauthjs/next-auth/security/advisories). La consulta npm no devolvió coincidencias directas para React, React DOM, next-auth ni @auth/core. El código incorporado dentro de distribuciones y los binarios nativos requieren seguimiento del proveedor además del inventario npm.

## Revisión reproducible

1. En checkout aislado, comprobar el commit, las versiones de Node y Yarn, y ejecutar `sha256sum package.json yarn.lock next.config.ts tsconfig.json prisma/schema.prisma`.
2. Instalar con `yarn install --frozen-lockfile --non-interactive`, registrando si se usó una caché vacía. Comprobar que el lockfile no cambia. Comparar los manifiestos locales con las versiones resueltas. Inspeccionar peers y scripts de instalación.
3. Para Yarn v1 recorrer las claves de cada bloque del lockfile y agrupar sus versiones por nombre, incluyendo opcionales. Recorrer las aristas desde dependencies y devDependencies por separado y dar prioridad a producción cuando se comparten. Comparar el resultado con `yarn list --json` teniendo en cuenta los opcionales de plataforma.
4. Consultar únicamente identificadores y versiones públicos. Con un JSON de nombres asociados a listas de versiones, ejecutar `curl -fsS -H 'Content-Type: application/json' --data-binary @inventario.json https://registry.npmjs.org/-/npm/v1/security/advisories/bulk`. Si falla el servicio, dejar la revisión pendiente. No enviar archivos de configuración, rutas privadas ni credenciales.
5. Revisar avisos del proveedor y GitHub, fechas, rangos, aplicabilidad y soporte. Repetir con el lockfile final antes de cada publicación y al recibir avisos nuevos. Conservar las regresiones de [entorno](ENVIRONMENT.md). No aplicar correcciones automáticas.

## Fase 4.1 · Resultado de la actualización autorizada

El 13 de diciembre de 2026 se repitió la consulta previa sobre la base y sobre las cinco versiones elegidas. Se mantuvieron los mismos 24 avisos de partida, nueve de Next, sin coincidencias en la selección. Tras instalar se repitió la consulta tanto con el lockfile completo como con los manifiestos efectivamente instalados. Los dos inventarios finales devolvieron los mismos once identificadores de desarrollo, rangos y severidades. Los rangos separados de brace-expansion se cuentan una vez por GHSA.

| Alcance | Críticos | Altos | Moderados | Total inicial → final |
|---|---|---|---|---|
| Producción, incluidos transitivos | 3 → 0 | 5 → 0 | 5 → 0 | 13 → 0 |
| Solo desarrollo | 1 → 1 | 6 → 6 | 4 → 4 | 11 → 11 |
| Total | 4 → 1 | 11 → 6 | 9 → 4 | 24 → 11 |

Se corrigieron las coincidencias de los nueve avisos de Next, dos de Sharp, uno de Zod y uno de source-map-js indicados en la tabla inicial. Ningún aviso nuevo en la comparación. El resultado se limita a las fuentes y fecha indicadas. No certifica ausencia de defectos ni la infraestructura de distribución.

### Cambios de resolución

| Paquetes | Antes | Después | Entradas del lockfile |
|---|---|---|---:|
| next, eslint-config-next, @next/env, @next/eslint-plugin-next y ocho @next/swc | 15.5.23 | 15.5.29 | 12 |
| sharp y 16 paquetes de plataforma @img/sharp | 0.35.3 | 0.35.5 | 17 |
| Diez paquetes @img/sharp-libvips | 1.3.2 | 1.3.4 | 10 |
| zod | 4.4.3 | 4.6.6 | 1 |
| source-map-js | 1.2.1 | 1.2.2 | 1 |

- Las cuatro dependencias directas actualizadas quedaron fijadas a las versiones autorizadas. Se sustituyeron 41 versiones y sus 41 integridades, sin agregar o eliminar nombres. De las otras entradas, @emnapi/runtime cambia el selector de ^1.11.1 a ^1.11.3 por Sharp WASM y la URL de resolución, conservando versión 1.11.3 e integridad. Se verificaron en npm las 42 URL de tarball, sus integridades y la ausencia de scripts preinstall/install/postinstall en esas versiones. Prisma y esbuild mantienen sus scripts previos.
- Next admite Sharp ^0.34.3 o ^0.35.5. Se conserva next/sharp a 0.35.5 porque sin esa resolución Yarn seleccionó además 0.35.6 en el ensayo de resolución descartado. Se retiró la resolución manual de libvips para Linux x64, ahora fijada por Sharp. Se cargó Sharp 0.35.5 con libvips 8.18.7, paquete nativo 1.3.4. SWC Linux x64 GNU 15.5.29. Los motores de Prisma siguen en 6.19.3.
- PostCSS 8.5.26 requiere source-map-js ^1.2.1. Se fijó únicamente la entrada compatible 1.2.2 con metadatos oficiales, sin dependencia directa ni resolución adicional. La resolución sin bloqueo elegía 1.3.0. PostCSS se alcanza desde Next, Tailwind y la dependencia de desarrollo directa. Se mantuvieron las resoluciones previas de PostCSS y deepmerge-ts.
- Se verificaron los peers de Next y Auth.js con React y React DOM 19.2.8, next-auth 5.0.0-beta.32 y Next 15.5.29. eslint-config-next admite ESLint 9.39.5 y TypeScript 5.9.3. Cliente y CLI de Prisma permanecen alineados.
- Inventario directo restante de producción sin cambios, @prisma/client 6.19.3, bcryptjs 3.0.3, clsx 2.1.1, lucide-react 0.475.0, next-auth 5.0.0-beta.32, react y react-dom 19.2.8, react-icons 5.7.0, tailwind-merge 3.6.0 y zustand 5.0.14.
- Desarrollo sin cambios salvo eslint-config-next, @esbuild/linux-x64 0.28.1, @types/bcryptjs 3.0.0, @types/node 22.20.1, @types/react 19.2.18, @types/react-dom 19.2.4, autoprefixer 10.5.4, eslint 9.39.5, postcss 8.5.26, prettier 3.9.6, prisma 6.19.3, tailwindcss 3.4.19, tsx 4.23.12 y typescript 5.9.3.

### Instalación y trazabilidad

Primero se resolvió en un directorio de preparación sin ejecutar scripts. Después se copiaron solo package.json y yarn.lock a otro directorio privado sin node_modules y con YARN_CACHE_FOLDER nuevo. Se ejecutó `yarn install --frozen-lockfile --non-interactive --registry https://registry.npmjs.org` con scripts habilitados y PRISMA_SKIP_POSTINSTALL_GENERATE=1. El lockfile mantiene también direcciones de registry.yarnpkg.com. La prueba de caché vacía se refiere a Yarn. Los motores de Prisma pueden usar caché propia. La generación del cliente se comprobó por separado con una URL SQLite temporal.

La instalación congelada desde registros y la instalación congelada offline del worktree terminaron sin advertencias y produjeron el mismo conjunto de 408 combinaciones instaladas (414 ubicaciones, 39 versiones alcanzables desde producción y 369 exclusivas de desarrollo). El grafo congelado conserva 488 combinaciones, de las que 80 no se materializaron en esta plataforma. Una sola copia instalada de Sharp, source-map-js, Zod y Next, sin otras versiones de esos paquetes en el lockfile. Los artefactos de otras plataformas no se ejecutaron.

```text
754babcc2645470ee72aa92d3ee26f885ec0a4056a4d7c34b3a2361f2fa2bf17  package.json
8c623b0f25da76fd5a0f7f0086b34e1ae3eaf061c7b8eac379a88fe419dc9749  yarn.lock
```

### Riesgos residuales de herramientas al cierre de Fase 4.1

Las cadenas son representativas del lockfile final. Se mantienen los once avisos. El riesgo residual distingue las condiciones locales del impacto potencial en CI. No se localizó definición de CI versionada que acredite un entorno externo. El flujo probado usa Linux x64, proyectos y patrones controlados, pruebas sintéticas y ninguna publicación automática.

| Avisos por paquete | Cadena y ámbito | Riesgo residual y tratamiento independiente |
|---|---|---|
| brace-expansion (3) | ESLint 9.39.5 → minimatch 3.1.5 → 1.1.18. También eslint-config-next → @typescript-eslint/parser → typescript-estree 8.67.0 → minimatch 10.2.6 → 5.0.9 | Disponibilidad de lint y CI con patrones de terceros. Prioridad media. Evaluar 1.1.21 y 5.0.12. |
| cross-spawn (3) | ESLint 9.39.5 → 7.0.6 | Los tres avisos requieren Windows. No se comprobó esa condición en Linux. Impacto potencial alto o crítico en Windows. Antes de habilitar ese entorno revisar 7.1.1 y excluir argumentos no confiables. |
| effect (1) | Prisma CLI 6.19.3 → @prisma/config 6.19.3 → 3.21.0 | Riesgo de disponibilidad al procesar esquemas de patrones. No se identificó ese uso en generación ni migración local. Evaluar un parche compatible de Prisma que incorpore 3.22.1 o posterior. |
| js-yaml (1) | ESLint 9.39.5 → @eslint/eslintrc 3.3.6 → 4.3.1 | Configuración local JS. Verificar herramientas que lean YAML externo antes de aceptar entradas de terceros en CI. Evaluar 4.3.2. |
| minimatch (2) | eslint-config-next → @typescript-eslint/parser 8.67.0 → @typescript-eslint/typescript-estree 8.67.0 → 10.2.6 | Disponibilidad y selección de archivos en análisis de código. 3.1.5 fuera de estos rangos. Revisar 11.0.8 mediante una actualización compatible del consumidor, con autorización de versión mayor. |
| postcss-selector-parser (1) | Tailwind CSS 3.4.19 → 6.1.4 | Trabajo de CPU en compilación de selectores de terceros. No se observaron entradas de usuarios web en el CSS del build. Evaluar 6.1.5. |

El código y la configuración procedentes de contribuciones externas deben compilarse en trabajos aislados sin credenciales de publicación. Revisar estas seis cadenas antes de autorizar CI con entradas no confiables o distribución en otra plataforma. No se demostró un riesgo alto aplicable a la integridad de la construcción Linux evaluada. No se actualizó ninguna de esas seis familias.

## Regresiones y estado de Fase 4.1

El 13 de diciembre de 2026 se ejecutaron git diff --check, TypeScript sin emisión ni caché incremental, yarn lint, yarn test, test-migrations.py, test-environment.py, test-admin-e2e.py y verify-phase1.py --smoke con cada valor de --quotations. Todos terminaron con salida cero. No se cambió código de aplicación ni configuración de sesiones, permisos, límites o esquema.

- **Zod.** Se conservaron las 27 pruebas y se añadieron dos a [commercial.test.ts](../../tests/commercial.test.ts). Se comprobaron estados, campos opcionales y ausentes, normalización de contacto, mensajes por campo y valores predeterminados. Las acciones y formularios siguieron funcionando en los recorridos cubiertos.
- **Sharp.** [admin-e2e.mjs](../../tests/admin-e2e.mjs) genera un PNG de 1200 × 600 en Chromium, lo sube con sesión real al destino de productos y lo lee sin credenciales. El tipo image/webp y la imagen decodificada de 1000 × 500 acreditan conversión, redimensionamiento y entrega pública. SHARP_UPLOAD_PUBLIC_OK en las tres ejecuciones.
- **Next y Auth.js.** El runner administrativo repite el smoke con false. En los tres builds pasaron las rutas HTTP, navegación pública, historial, carrito, login, altas, edición interceptada, contacto compartido, reasignación, desactivación, caché y logout con 307 al login. Se observaron ADMIN_E2E_PASS, ADMIN_E2E_DB_OK, DELETE_ACTION_PROTECTED_OK, AVAILABILITY_CACHE_OK y LOGOUT_PROTECTED_OK. Sin omisiones de Chromium, excepciones JS ni errores de hidratación detectados en lo cubierto. La comprobación de eliminación directa sustituye la sesión como en Fase 3. El rechazo de integridad referencial es esperado.
- **Advertencias.** Se mantienen siete de ESLint, las advertencias de jose sobre streams en Edge, el aviso de configuración de Prisma 6 y el de Type Stripping de Node. Chromium mostró diagnósticos nativos de D-Bus sin impedir los recorridos. La incompatibilidad previa de Sharp ya no aparece al instalar.

**F4-REV-001** queda resuelto en el alcance de los avisos comprobados sobre la versión instalada. **F4-REV-015** cuenta con inventario y procedimiento reproducible de revisión manual. Permanecen abiertos el seguimiento periódico, los once avisos de herramientas y la futura decisión sobre Next 16. Véase la [matriz del bloque](STABILIZATION_PLAN.md). Producción NO-GO.

## Fase 4.1.1 · Herramientas de desarrollo

Consulta del 13 de diciembre de 2026 (Lima). Base `7a6c34b7f8da570876ac8bd52e22444b18017ce1`. Los apartados de Fase 4.1 conservan la evidencia histórica. En este bloque se modificaron cinco versiones de cuatro familias transitivas. F4-REV-015 sigue mitigado con seguimiento abierto. Producción NO-GO.

### Avisos contrastados y tratamiento

Cada enlace remite a GitHub Advisory Database. Se contrastó con el servicio de npm descrito arriba. La severidad es la publicada. Las referencias C1 a C6 remiten a las cadenas y condiciones evaluadas a continuación. Los dos rangos de brace-expansion se cuentan una sola vez por identificador.

| Aviso | Severidad | Consumidor | Rango afectado en las líneas presentes | Primer parche por línea | Resultado y condición de exposición |
|---|---|---|---|---|---|
| [GHSA-6j4f-fj2g-mc7p](https://github.com/advisories/GHSA-6j4f-fj2g-mc7p) | Alta | C1 | <1.1.19 y ≥4.0.0 <5.0.10 | 1.1.19 y 5.0.10 | Corregido. Patrones externos con grupos separados por comas podían agotar la pila. |
| [GHSA-qhr7-859c-m2p7](https://github.com/advisories/GHSA-qhr7-859c-m2p7) | Alta | C1 | <1.1.20 y ≥4.0.0 <5.0.11 | 1.1.20 y 5.0.11 | Corregido. Anidación externa podía agotar la pila. |
| [GHSA-q2hr-2g5m-vwhr](https://github.com/advisories/GHSA-q2hr-2g5m-vwhr) | Moderada | C1 | <1.1.21 y ≥4.0.0 <5.0.12 | 1.1.21 y 5.0.12 | Corregido. Expansión de patrones externos con coste cuadrático. |
| [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) | Crítica | C2 | ≥7.0.0 <7.1.0 | 7.1.0 | Corregido. Invocación de lotes Windows con argumentos externos. |
| [GHSA-m6qr-m48x-3xhh](https://github.com/advisories/GHSA-m6qr-m48x-3xhh) | Alta | C2 | ≥7.0.4 <7.1.0 | 7.1.0 | Corregido. Interpretación de argumentos externos en Windows. |
| [GHSA-w3gc-668g-rf8f](https://github.com/advisories/GHSA-w3gc-668g-rf8f) | Alta | C2 | ≥7.0.0 <7.1.1 | 7.1.1 | Corregido. Comando compuesto controlado por terceros en Windows. |
| [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw) | Alta | C3 | ≤3.22.0 | 3.22.1 | Abierto. Se necesita validación de texto externo mediante Schema.TemplateLiteral afectado. |
| [GHSA-2883-xcg3-v3hh](https://github.com/advisories/GHSA-2883-xcg3-v3hh) | Alta | C4 | ≥4.0.0 <4.3.2 | 4.3.2 | Corregido. YAML de terceros con operaciones de combinación de alto coste. |
| [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) | Moderada | C5 | ≥7.0.0 <11.0.1 | 11.0.1 | Abierto. Patrones externos que amplifican el trabajo de análisis. |
| [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) | Moderada | C5 | ≥7.4.0 ≤11.0.7 | 11.0.8 | Abierto. Texto externo convertido en patrón con escape() y usado para seleccionar archivos. |
| [GHSA-rj75-hqrm-r3gf](https://github.com/advisories/GHSA-rj75-hqrm-r3gf) | Moderada | C6 | <6.1.5 | 6.1.5 | Corregido. Selectores CSS externos con coste cuadrático. |

### Cadenas completas y compatibilidad

Las flechas indican dependencia del paquete a la izquierda. Los rangos entre paréntesis son los declarados por el consumidor.

- **C1 · brace-expansion.** minimatch 3.1.5 → brace-expansion (^1.1.7) 1.1.18 → 1.1.21. Llegan a minimatch (^3.1.5) ESLint 9.39.5 directamente y sus dependencias @eslint/config-array 0.21.2 y @eslint/eslintrc 3.3.6. También eslint-config-next 15.5.29 → eslint-plugin-import 2.32.0, eslint-plugin-jsx-a11y 6.10.2 o eslint-plugin-react 7.37.5 → minimatch (^3.1.2). La cadena C5 conduce a minimatch 10.2.6 → brace-expansion (^5.0.8) 5.0.9 → 5.0.12. Ambas líneas quedan corregidas.
- **C2 · cross-spawn.** ESLint 9.39.5 → cross-spawn (^7.0.6) 7.0.6 → 7.1.1.
- **C3 · effect.** Prisma CLI 6.19.3 → @prisma/config (6.19.3 exacta) → effect (3.21.0 exacta). Sin cambio. El [registro de @prisma/config](https://registry.npmjs.org/@prisma%2fconfig) no ofrecía otra versión estable 6.x posterior. No forzar 3.22.1. Solicitar autorización independiente para evaluar el cliente, la CLI y su configuración cuando exista una línea compatible que incluya el parche.
- **C4 · js-yaml.** ESLint 9.39.5 → @eslint/eslintrc (^3.3.6) 3.3.6 → js-yaml (^4.3.0) 4.3.1 → 4.3.2.
- **C5 · minimatch.** eslint-config-next 15.5.29 permite las ramas 5 a 8 de @typescript-eslint/parser y @typescript-eslint/eslint-plugin. Ambos están en 8.67.0. El parser llega directamente a typescript-estree. El plugin llega por utils, por type-utils y por type-utils → utils. Todos esos paquetes de @typescript-eslint usan versiones internas exactas 8.67.0. @typescript-eslint/typescript-estree → minimatch (^10.2.2) 10.2.6. Es la última 10.x estable consultada. La copia 3.1.5 está fuera de los dos rangos. El [registro del consumidor](https://registry.npmjs.org/@typescript-eslint%2ftypescript-estree) muestra ^11.0.1 en 8.73.0 a 8.75.0. Solicitar autorización para evaluar una actualización coordinada de la familia 8.x y minimatch 11.0.8 o posterior corregido, verificando peers, runtime y avisos antes de instalar. No se aplicó.
- **C6 · postcss-selector-parser.** Tailwind CSS 3.4.19 lo requiere directamente (^6.1.2) y mediante postcss-nested (^6.2.0) 6.2.0 → postcss-selector-parser (^6.1.1). Ambas rutas pasan de 6.1.4 a 6.1.5.

### Aplicabilidad por etapa y plataforma

Para C1 a C6 se revisaron los manifiestos instalados. Ninguno de los seis paquetes con avisos incorpora hooks preinstall, install o postinstall en las versiones finales revisadas. La instalación de otras herramientas puede invocar generación de Prisma. En el ensayo se separó esa generación. Las operaciones descritas para Linux aplican también al proceso Linux en WSL2. Salvo C2, los avisos no precisan Windows y deben considerarse en ambas plataformas.

| Cadena | Instalación, pruebas y lint | Build y CI/CD | Efecto y condición de aceptación |
|---|---|---|---|
| C1 | ESLint y sus plugins procesan patrones. Las pruebas unitarias no aceptan patrones externos. | El lint del build o de CI puede recibir configuración de una contribución. | Riesgo de interrupción del análisis. Ambas versiones verificadas con expansión normal. |
| C2 | ESLint usa cross-spawn en diagnóstico e inspección de configuración. El script de lint ejecuta eslint sin esos modos. No se identificó uso directo en los runners. | En Windows una herramienta que delegase comandos o argumentos externos podría alterar el trabajo y el artefacto. Los tres avisos corresponden a la ejecución Windows. | Parche instalado. WSL2 con Node Linux verificado. Mantener ejecutables fijos, argumentos separados y trabajos sin credenciales para entradas externas. |
| C3 | La CLI consume configuración al generar y migrar en las pruebas. No se encontró TemplateLiteral en el código distribuido de @prisma/config ni entrada de terceros en esa configuración. | La generación previa al build puede bloquear el trabajo si llega a usarse la API afectada con entradas externas. | Severidad alta, exposición local baja bajo configuración revisada. Riesgo de disponibilidad, sin alteración directa de artefactos identificada. Conservar configuración controlada y revisar antes de aceptar esquemas externos. |
| C4 | ESLint usa FlatCompat y configuración JS. El riesgo requiere cargar YAML externo. Sin carga directa observada en las pruebas. | Puede interrumpir lint o build de una contribución que incorpore YAML. | Disponibilidad. Versión corregida, comprobada con YAML sintético. |
| C5 | En typescript-estree se identificó minimatch en allowDefaultProject. La configuración ESLint efectiva revisada para middleware no habilita projectService. Sin uso de minimatch.escape identificado en ese consumidor ni en las pruebas. | Una contribución que controle los patrones podría afectar la duración o cobertura del lint. | Exposición local baja. No confiar en estos patrones para seleccionar artefactos, secretos o archivos autorizados. Revisar configuración de terceros y exigir controles independientes de los archivos a distribuir. |
| C6 | Sin procesamiento directo de CSS en la instalación o las pruebas unitarias. | Tailwind y postcss-nested procesan CSS del proyecto en builds y smoke. CSS de terceros puede consumir CPU. | Disponibilidad. Se comprobó la generación de una regla de utilidad y la compilación completa con la versión corregida. |

Se ejecutó Node Linux x64 bajo WSL2. El escenario específico de C2 no se extrapola a procesos Windows iniciados mediante interoperabilidad. No se ejecutó Windows nativo. Para una prueba posterior autorizada, usar un agente Windows aislado sin secretos, confirmar platform win32 y compatibilidad de los binarios fijados para Linux, incluida la dependencia directa @esbuild/linux-x64. No ignorar restricciones de plataforma. Intentar instalación congelada, comprobar el árbol y ejecutar un proceso Node local sin shell con argumentos de prueba de espacios y Unicode. Comparar los argumentos recibidos y ejecutar lint y build con datos sintéticos solo si las dependencias son compatibles.

No se encontró una canalización de CI/CD versionada. El Compose de desarrollo no acredita publicación. Antes de distribuir, separar compilación de publicación, usar trabajos desechables sin credenciales para código externo, revisar configuración de Prisma y lint, limitar duración y recursos, exigir éxito de pruebas y verificar la procedencia y el resumen del artefacto. No se certificó CI/CD externo. Reabrir la evaluación si cambia la plataforma, el origen de configuraciones o el uso de las API afectadas.

### Evidencia local del 13 de diciembre de 2026

| Inventario | Críticos | Altos | Moderados | Bajos | Total inicial → final |
|---|---:|---:|---:|---:|---:|
| Lockfile completo | 1 → 0 | 6 → 1 | 4 → 2 | 0 → 0 | 11 → 3 |
| Instalación física | 1 → 0 | 6 → 1 | 4 → 2 | 0 → 0 | 11 → 3 |
| Alcanzable desde producción | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| Solo desarrollo | 1 → 0 | 6 → 1 | 4 → 2 | 0 → 0 | 11 → 3 |

Se compararon identificadores únicos en cuatro consultas a npm antes y cuatro después. No sumar las filas porque los inventarios se solapan. Ocho corregidos, tres persistentes, cero nuevos. Ninguna otra versión instalada conserva los ocho avisos tratados. El resultado refleja coincidencias conocidas a la fecha, sin garantía sobre avisos futuros o bibliotecas incorporadas en otros paquetes.

- Se conservaron las 488 combinaciones del lockfile (68 de producción idénticas y 420 solo de desarrollo), los 27 paquetes directos y todas las resoluciones. Solo se sustituyeron cinco versiones, cinco URL del registro npm y cinco integridades. No se añadieron ni eliminaron nombres, dependencias auxiliares, peers, opcionales o scripts de instalación. Se contrastaron los cinco SHA-512 con los tarballs de la caché nueva, el registro y yarn.lock. Se conservaron las dos ramas necesarias de brace-expansion y minimatch.
- Instalación congelada desde registros autorizados y posterior offline sin advertencias. Coinciden las 408 combinaciones físicas y 414 ubicaciones de esta plataforma. La caché de motores Prisma se gestiona por separado. Ver [procedimiento de entorno](ENVIRONMENT.md). Sharp 0.35.5 con libvips 8.18.7, SWC y Prisma 6.19.3 funcionaron durante las regresiones. La línea base de producción de Fase 4.1 permanece intacta.
- TypeScript sin errores, ESLint con cero errores y siete advertencias anteriores, 29/29 pruebas. Prisma Client generado. Migraciones de base nueva y representativa, recuperación, aislamiento, imágenes y respaldos de Fase 0 satisfactorios.
- Tres builds Next 15.5.29 y 30 respuestas HTTP verificadas. Chromium 159.0.8154.6 ejecutado en los tres recorridos (false, false y true solo sintético). En cada uno se comprobaron navegación, sesión, carga pública de WebP tras subir con ADMIN, contactos, caché, protección de borrado, persistencia y logout. Sin omisión, excepciones JavaScript ni errores de hidratación observados.
- Comprobaciones puntuales sin cambios de pruebas versionadas: argumentos separados de un proceso Node sin shell en Linux, expansión en ambas ramas, lectura YAML sintética, configuración ESLint efectiva y generación de CSS Tailwind. El sandbox denegó inicialmente la creación del proceso hijo con EPERM. Se repitió con permiso y se verificó la salida.

Huellas SHA-256 finales del candidato

```text
754babcc2645470ee72aa92d3ee26f885ec0a4056a4d7c34b3a2361f2fa2bf17  package.json
9a315b5be00beb7f1fc0019f9eff1c5f936f7d3ffa82ca0b325265415cf56f4e  yarn.lock
```

La evaluación local conserva como condición el uso de configuración revisada y las restricciones descritas en C3 y C5. Mantener la revisión periódica y la comprobación previa a cada publicación. Rige el fin de soporte de seguridad de Next 15 del 31 de enero de 2027. La migración mayor requiere autorización independiente.

### Aceptación temporal de los tres avisos residuales

El cierre técnico de Fase 4.1.1 acepta temporalmente estos avisos abiertos bajo las condiciones de C3 y C5. La aceptación se limita al flujo evaluado en Linux x64 bajo WSL2. No autoriza producción ni se extiende a otros entornos. **Responsable de seguimiento de los tres avisos pendiente de asignación.** Antes del lanzamiento, asignar responsable, repetir las cuatro consultas, revisar los consumidores y dejar constancia de la decisión para cada aviso.

| Aviso abierto | Condición de mitigación | Reevaluar de inmediato si cambia |
|---|---|---|
| GHSA-7589-6fvf-x4pw · alta | Mantener effect 3.21.0 por el contrato exacto de @prisma/config. Exposición local baja mientras se revisen las configuraciones de Prisma y no se procesen entradas externas mediante Schema.TemplateLiteral. | Uso de esa API, origen de esquemas o disponibilidad de una versión compatible del consumidor que permita el parche. |
| GHSA-g3hv-75wg-m249 · moderada | Mantener minimatch 10.2.6 con patrones revisados y límites de recursos en trabajos externos. | Habilitación de projectService o allowDefaultProject, patrones de terceros o cambios del consumidor. |
| GHSA-c859-jr93-m5j4 · moderada | No usar minimatch.escape para decidir qué archivos se autorizan o publican. Verificar el inventario del artefacto de forma independiente. | Uso de escape(), selección de archivos, entradas externas o cambios del consumidor. |

Reevaluar también ante nuevos avisos, cambios de plataforma o incorporación de CI/CD. Mantener la propuesta de actualización coordinada de @typescript-eslint 8.x indicada en C5. Ningún cambio de consumidor queda autorizado por esta aceptación.

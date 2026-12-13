# SQLite · transición a Fase 3

La revisión ac25123 usaba db push sin historial versionado de migraciones. 0001_phase2 reproduce el esquema de esa revisión a partir de un esquema vacío. No certifica ninguna instalación existente. 0002_branch usa BEGIN IMMEDIATE, añade dos columnas nulas y crea un índice sin reconstruir tablas. Sede.contactoId referencia Contacto.id con eliminación restringida y actualización en cascada. El índice no es único para admitir varias sedes. Se mantiene la unicidad de WhatsApp y no se renumeran registros históricos. Sede.horario admite texto y Sede.telefono conserva su columna obligatoria con cadena vacía para altas sin número.

## Decisión operativa

Para toda intervención real se requiere autorización específica. Confirmar DATABASE_URL absoluta, almacenamiento privado, permisos, espacio y versión de SQLite. Detener escrituras, obtener una copia consistente con imágenes y comprobar la restauración independiente según [entorno](ENVIRONMENT.md). Ensayar primero en copia aislada.

- Base nueva vacía. Ejecutar el Prisma local con prisma migrate deploy, comprobar ambas migraciones y generar el cliente de la misma versión. No ejecutar la semilla.
- Historial compatible. Comparar prisma migrate status, nombres, checksums, esquema esperado y objetos adicionales. Aplicar únicamente migraciones pendientes mediante migrate deploy si todo coincide.
- Sin historial. Comparar una copia contra una base creada solo con 0001 mediante prisma migrate diff y revisar sqlite_master, índices, claves, disparadores y datos. Solo ante equivalencia comprobada y autorización explícita registrar prisma migrate resolve --applied 0001_phase2 y aplicar 0002 mediante deploy. Si existe deriva, historial incompatible o fallos previos, detenerse y diseñar reconciliación específica. Nunca simular una aplicación exitosa.
- Comprobar PRAGMA integrity_check igual a ok, foreign_key_check vacío, índices, restricciones, recuentos, identificadores, valores, relaciones y diff sin cambios. Las asociaciones y horarios requieren [carga independiente](COMMERCIAL_DATA.md).
- Ante fallo mantener el servicio detenido, preservar la base fallida y sus archivos auxiliares y revisar el estado de la transacción e historial. Restaurar la copia verificada en una ubicación nueva con imágenes y aplicación anteriores. Validar antes de conmutar. No reintentar a ciegas ni marcar un fallo como aplicado.

## Ensayo

python3 scripts/test-migrations.py usa un directorio privado por caso y copia únicamente el esquema, el bloqueo de proveedor y los dos SQL explícitos. El aislamiento de Fase 0 no necesita copiar migraciones. Se verificaron despliegue nuevo, actualización desde 0001 con registros en diez tablas, comparación de todos sus valores, nuevo índice, restricción de borrado, cascada de actualización, integridad y ausencia de diferencias Prisma. Se indujo un fallo SQL previo al commit y se comprobó rollback y lectura de la copia independiente. Este ensayo no reproduce una interrupción física ni reconcilia el historial de una base real.

El runner de integración y navegador usa prisma db push únicamente para crear test.db inexistente en una raíz privada marcada como sintética. La evidencia de transición del esquema proviene por separado de [test-migrations.py](../../scripts/test-migrations.py) con Prisma Migrate.

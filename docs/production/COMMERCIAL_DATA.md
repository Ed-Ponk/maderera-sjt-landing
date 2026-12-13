# Datos comerciales de referencia · SJT v1.0

Información entregada por el responsable y confirmada en Fase 3. Las direcciones normalizadas son propuestas. Este documento no carga registros, configura destinatarios ni certifica la información existente en SQLite.

| Sede operativa | WhatsApp local | Internacional | Identificador wa.me |
|---|---|---|---|
| Paita | 920 393 442 | +51920393442 | 51920393442 |
| Chiclayo | 933 332 094 | +51933332094 | 51933332094 |
| Talara | 933 332 094 | +51933332094 | 51933332094 |

Chiclayo y Talara comparten intencionalmente un único contacto (ADR-008). No sustituir números ni exigir uno distinto para cada sede.

| Sede | Dirección original | Propuesta normalizada |
|---|---|---|
| Paita | URB. SOL Y MAR MZ. C LOTE 6 y 7 - DISTRITO PAITA. | Urb. Sol y Mar, Mz. C, lotes 6 y 7, Paita, Piura, Perú. |
| Chiclayo | Av. Venezuela 2581, José Leonardo Ortiz, Chiclayo. | Av. Venezuela 2581, José Leonardo Ortiz, Chiclayo, Lambayeque, Perú. |
| Talara | MZ. C LOTE 10. URB. LOS ROBLES - TALARA. | Urb. Los Robles, Mz. C, lote 10, Talara, Piura, Perú. |

Horario común en America/Lima, lunes a viernes de 06:00 a 18:00 y sábados de 06:00 a 16:00. Domingo con horario especial por confirmar. Feriados sujetos a confirmación según fecha.

Pendientes de validación empresarial los teléfonos para llamadas, horas especiales concretas, correo comercial, redes definitivas, fotografías oficiales y coordenadas. Verificar las direcciones normalizadas antes de publicar.

## Incorporación posterior mediante el panel

Requiere autorización independiente, respaldo verificado y [esquema actualizado](MIGRATIONS.md). No se ejecutó en datos empresariales. Usar una ventana de mantenimiento sin ediciones paralelas.

1. Como ADMIN, revisar Contactos y Sedes, registrar identificadores y valores originales. Contrastar cada slug, dirección y número normalizado con la identidad aprobada. Ante datos desconocidos, múltiples candidatos o discrepancias, detenerse y pedir confirmación.
2. Reutilizar los dos contactos por número verificado. Crear solo los ausentes con una etiqueta de canal aprobada, sin inventar trabajadores. Revisar todas las sedes afectadas antes de editar o reactivar. El servidor acepta móviles peruanos de nueve cifras que empiezan en 9 con prefijo opcional 51 o +51, espacios y guiones. Al guardar conserva 51 y las nueve cifras. No fusionar duplicados históricos automáticamente.
3. En Sedes, verificar o crear las tres fichas por identidad. Conservar teléfonos existentes, dejar vacío el desconocido en altas y respetar fotografías y campos ajenos. Indicar dirección autorizada, horario común y excepciones en texto. Elegir el mismo contacto para Talara y Chiclayo y el independiente para Paita. Marcar cada sede activa y sin próxima apertura.
4. Comprobar tras cada guardado la ficha, el listado de sedes del contacto y el enlace generado en una nueva petición. Revisar destinatario y sede del mensaje sin enviarlo. Una sede sin canal válido debe quedar sin enlace. Si se repite el procedimiento omitir valores coincidentes. Cada guardado es independiente. Ante fallo detener la carga, revisar cambios realizados y recuperar valores registrados con autorización antes de abrir el sitio.

Las pruebas sintéticas ejercitan las operaciones de servidor del panel y la lectura pública. El [recorrido autenticado](STABILIZATION_PLAN.md) pasó con tres sedes y dos contactos sintéticos. La incorporación empresarial sigue pendiente. La semilla de demostración no es una fuente empresarial.

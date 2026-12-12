# Datos comerciales de referencia · SJT v1.0

Información entregada por el responsable para la Fase 2. Las direcciones normalizadas son propuestas. Este documento no carga registros, configura destinatarios ni certifica la información existente en SQLite.

| Sede operativa | WhatsApp local | Internacional | Identificador wa.me |
|---|---|---|---|
| Paita | 920 393 442 | +51920393442 | 51920393442 |
| Chiclayo | 933 332 094 | +51933332094 | 51933332094 |
| Talara | 933 332 094 | +51933332094 | 51933332094 |

Confirmar expresamente la coincidencia entre Chiclayo y Talara antes de publicar. No sustituir números ni exigir uno distinto para cada sede.

| Sede | Dirección original | Propuesta normalizada |
|---|---|---|
| Paita | URB. SOL Y MAR MZ. C LOTE 6 y 7 - DISTRITO PAITA. | Urb. Sol y Mar, Mz. C, lotes 6 y 7, Paita, Piura, Perú. |
| Chiclayo | Av. Venezuela 2581, José Leonardo Ortiz, Chiclayo. | Av. Venezuela 2581, José Leonardo Ortiz, Chiclayo, Lambayeque, Perú. |
| Talara | MZ. C LOTE 10. URB. LOS ROBLES - TALARA. | Urb. Los Robles, Mz. C, lote 10, Talara, Piura, Perú. |

Horario común en America/Lima, lunes a viernes de 06:00 a 18:00 y sábados de 06:00 a 16:00. Domingos y feriados pendientes de confirmación.

## Fuente y reglas de contacto

Sede.telefono es un teléfono de atención. Contacto.whatsapp tiene unicidad en el esquema actual, sin relación con Sede. El panel administra los registros por separado. No inferir el destinatario por teléfono, nombre, posición, slug predeterminado ni orden del directorio.

La [configuración de Fase 2](ENVIRONMENT.md) permite vincular explícitamente identificadores existentes sin migración y reutilizar el mismo Contacto en varias sedes. No se han asignado identificadores empresariales. El servidor selecciona registros activos, descarta canales de sedes próximas y normaliza móviles peruanos de nueve dígitos iniciados en 9 con prefijo opcional 51 o +51, espacios o guiones. Sin canal válido se ofrecen datos de la sede o se indica la ausencia de WhatsApp. Sin selección explícita se muestra un selector. El enlace requiere acción del visitante y contiene únicamente un mensaje general o de producto con la sede indicada. No confirma stock ni registra solicitudes.

## Pendiente de Fase 3

Validar destinos y direcciones con el responsable. Decidir cómo administrar la relación desde el panel y validar el número al guardar. Verificar la activación de Chiclayo en datos, navegación y contenido. Revisar diferencias entre sede predeterminada de servidor, URL y estado persistido del selector. Revisar inventario ausente, cobertura de imágenes y horarios antes de publicar. Conservar soporte de próximas aperturas.

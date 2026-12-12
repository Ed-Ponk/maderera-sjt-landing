# Plantillas Nginx históricas

Los bloques .conf de esta carpeta corresponden al dominio anterior y a un subdominio administrativo descartado. No instalarlos en v1.0. Su adaptación corresponde a la Fase 6 bajo [ADR-006 y ADR-007](../../docs/production/DECISIONS.md).

La [lista de verificación](../CHECKLIST.md) concentra los requisitos del proxy, TLS y cargas. Mantener Host y X-Forwarded-Proto coherentes con el origen HTTPS aprobado. Verificar el tratamiento de IP y cabeceras de confianza antes de activar Auth.js.

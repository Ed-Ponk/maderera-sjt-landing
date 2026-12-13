BEGIN IMMEDIATE;
ALTER TABLE "sedes" ADD COLUMN "contactoId" TEXT REFERENCES "contactos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sedes" ADD COLUMN "horario" TEXT;
CREATE INDEX "sedes_contactoId_idx" ON "sedes"("contactoId");
COMMIT;

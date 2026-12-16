-- Legalidad de proveedores (Apéndice 12-2): revisiones del Excel anual, sus
-- proveedores y una consulta por registro oficial (AESAN, BOT, AEMPS lab,
-- AEMPS mayorista). Módulo por usuario LEGALIDAD.
-- Aditiva y re-ejecutable. Se ejecuta a mano en Neon (nunca migrate dev/reset).
-- Ejecutarla ANTES de desplegar: el código ya escribe LEGALIDAD en users.modules.

ALTER TYPE "AppModule" ADD VALUE IF NOT EXISTS 'LEGALIDAD';

DO $$ BEGIN
  CREATE TYPE "LegalidadRegistro" AS ENUM ('AESAN', 'BOT', 'AEMPS_LAB', 'AEMPS_MAYORISTA');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "LegalidadEstado" AS ENUM ('PENDING', 'RUNNING', 'FOUND', 'REVIEW', 'NOT_FOUND', 'ERROR', 'MANUAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "legalidad_revisiones" (
  "id" TEXT NOT NULL,
  "anio" INTEGER NOT NULL,
  "archivo" TEXT NOT NULL,
  "plantillaKey" TEXT NOT NULL,
  "avisos" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "latidoAt" TIMESTAMP(3),
  CONSTRAINT "legalidad_revisiones_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "legalidad_proveedores" (
  "id" TEXT NOT NULL,
  "revisionId" TEXT NOT NULL,
  "fila" INTEGER NOT NULL,
  "codigo" TEXT,
  "clave" TEXT NOT NULL,
  "nombre" TEXT NOT NULL,
  "razonSocial" TEXT,
  "busqueda" TEXT NOT NULL,
  CONSTRAINT "legalidad_proveedores_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "legalidad_consultas" (
  "id" TEXT NOT NULL,
  "proveedorId" TEXT NOT NULL,
  "registro" "LegalidadRegistro" NOT NULL,
  "estado" "LegalidadEstado" NOT NULL DEFAULT 'PENDING',
  "valor" TEXT,
  "nombreEncontrado" TEXT,
  "puntuacion" DOUBLE PRECISION,
  "candidatos" JSONB,
  "nota" TEXT,
  "error" TEXT,
  "intentos" INTEGER NOT NULL DEFAULT 0,
  "editadaAMano" BOOLEAN NOT NULL DEFAULT false,
  "consultadaAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "legalidad_consultas_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "legalidad_revisiones_createdAt_idx" ON "legalidad_revisiones"("createdAt");
CREATE INDEX IF NOT EXISTS "legalidad_proveedores_clave_idx" ON "legalidad_proveedores"("clave");
CREATE UNIQUE INDEX IF NOT EXISTS "legalidad_proveedores_revisionId_fila_key" ON "legalidad_proveedores"("revisionId", "fila");
CREATE INDEX IF NOT EXISTS "legalidad_consultas_estado_idx" ON "legalidad_consultas"("estado");
CREATE UNIQUE INDEX IF NOT EXISTS "legalidad_consultas_proveedorId_registro_key" ON "legalidad_consultas"("proveedorId", "registro");

DO $$ BEGIN
  ALTER TABLE "legalidad_revisiones" ADD CONSTRAINT "legalidad_revisiones_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "legalidad_proveedores" ADD CONSTRAINT "legalidad_proveedores_revisionId_fkey"
    FOREIGN KEY ("revisionId") REFERENCES "legalidad_revisiones"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "legalidad_consultas" ADD CONSTRAINT "legalidad_consultas_proveedorId_fkey"
    FOREIGN KEY ("proveedorId") REFERENCES "legalidad_proveedores"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

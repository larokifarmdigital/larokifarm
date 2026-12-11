-- Eventos en Google Maps (ficha de Google Business Profile) creados desde el
-- backoffice: borradores, programados y eventos fijos que se repiten cada año.
-- Aditiva y re-ejecutable. Se ejecuta a mano en Neon (nunca migrate dev/reset).

-- Módulo por usuario (Ajustes → Usuarios).
ALTER TYPE "AppModule" ADD VALUE IF NOT EXISTS 'EVENTOS';

DO $$ BEGIN
  CREATE TYPE "EventoEstado" AS ENUM (
    'BORRADOR', 'PROGRAMADO', 'ENVIANDO', 'EN_REVISION', 'PUBLICADO',
    'RECHAZADO', 'ERROR', 'TERMINADO', 'ELIMINADO', 'NO_PUBLICADO'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "EventoFijoTipoFecha" AS ENUM ('DIA_FIJO', 'DIA_SEMANA');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Mostrar el bloque «Próximos eventos» en la web de la farmacia.
ALTER TABLE "businesses" ADD COLUMN IF NOT EXISTS "mostrarEventos" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS "google_eventos_fijos" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "titulo" TEXT NOT NULL DEFAULT '',
  "descripcion" TEXT NOT NULL DEFAULT '',
  "imagenId" TEXT,
  "botonTipo" TEXT,
  "botonUrl" TEXT,
  "tipoFecha" "EventoFijoTipoFecha" NOT NULL DEFAULT 'DIA_FIJO',
  "mes" INTEGER NOT NULL,
  "dia" INTEGER,
  "ordinal" INTEGER,
  "diaSemana" INTEGER,
  "todoElDia" BOOLEAN NOT NULL DEFAULT false,
  "horaInicio" TEXT,
  "horaFin" TEXT,
  "duracionDias" INTEGER NOT NULL DEFAULT 1,
  "antelacionDias" INTEGER NOT NULL DEFAULT 14,
  "horaPublicacion" TEXT,
  "activo" BOOLEAN NOT NULL DEFAULT false,
  "ultimoAnioCreado" INTEGER,
  "creadoPorId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "google_eventos_fijos_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "google_eventos_fijos_businessId_fkey" FOREIGN KEY ("businessId")
    REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "google_eventos_fijos_imagenId_fkey" FOREIGN KEY ("imagenId")
    REFERENCES "content_images"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "google_eventos_fijos_creadoPorId_fkey" FOREIGN KEY ("creadoPorId")
    REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "google_eventos_fijos_businessId_idx" ON "google_eventos_fijos"("businessId");
CREATE INDEX IF NOT EXISTS "google_eventos_fijos_activo_idx" ON "google_eventos_fijos"("activo");

CREATE TABLE IF NOT EXISTS "google_eventos" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "titulo" TEXT NOT NULL DEFAULT '',
  "descripcion" TEXT NOT NULL DEFAULT '',
  "imagenId" TEXT,
  "botonTipo" TEXT,
  "botonUrl" TEXT,
  -- Fechas y horas «de pared» en hora de Madrid (AAAA-MM-DD / HH:MM), sin UTC.
  "fechaInicio" TEXT,
  "horaInicio" TEXT,
  "fechaFin" TEXT,
  "horaFin" TEXT,
  "todoElDia" BOOLEAN NOT NULL DEFAULT false,
  -- Programado: día y hora (opcional, por defecto 08:00) en que sale en Google.
  "publicarFecha" TEXT,
  "publicarHora" TEXT,
  "estado" "EventoEstado" NOT NULL DEFAULT 'BORRADOR',
  "googlePostName" TEXT,
  "googleUrl" TEXT,
  "error" TEXT,
  "intentos" INTEGER NOT NULL DEFAULT 0,
  "publicadoAt" TIMESTAMP(3),
  "eventoFijoId" TEXT,
  "anio" INTEGER,
  "creadoPorId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "google_eventos_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "google_eventos_businessId_fkey" FOREIGN KEY ("businessId")
    REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "google_eventos_imagenId_fkey" FOREIGN KEY ("imagenId")
    REFERENCES "content_images"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "google_eventos_eventoFijoId_fkey" FOREIGN KEY ("eventoFijoId")
    REFERENCES "google_eventos_fijos"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "google_eventos_creadoPorId_fkey" FOREIGN KEY ("creadoPorId")
    REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "google_eventos_businessId_estado_idx" ON "google_eventos"("businessId", "estado");
CREATE INDEX IF NOT EXISTS "google_eventos_estado_idx" ON "google_eventos"("estado");
-- Un fijo nunca crea dos eventos del mismo año (aunque el proceso corra dos veces).
CREATE UNIQUE INDEX IF NOT EXISTS "google_eventos_eventoFijoId_anio_key" ON "google_eventos"("eventoFijoId", "anio");

-- Historial corto de cada evento (quién y cuándo; el proceso automático = null).
CREATE TABLE IF NOT EXISTS "google_eventos_historial" (
  "id" TEXT NOT NULL,
  "eventoId" TEXT NOT NULL,
  "accion" TEXT NOT NULL,
  "detalle" TEXT,
  "userId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "google_eventos_historial_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "google_eventos_historial_eventoId_fkey" FOREIGN KEY ("eventoId")
    REFERENCES "google_eventos"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "google_eventos_historial_userId_fkey" FOREIGN KEY ("userId")
    REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "google_eventos_historial_eventoId_idx" ON "google_eventos_historial"("eventoId", "createdAt");

-- Resultado de cada pasada del proceso automático (lo ve el administrador).
CREATE TABLE IF NOT EXISTS "google_eventos_procesos" (
  "id" TEXT NOT NULL,
  "inicio" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "fin" TIMESTAMP(3),
  "publicados" INTEGER NOT NULL DEFAULT 0,
  "creadosDeFijos" INTEGER NOT NULL DEFAULT 0,
  "terminados" INTEGER NOT NULL DEFAULT 0,
  "errores" INTEGER NOT NULL DEFAULT 0,
  "detalle" TEXT,
  CONSTRAINT "google_eventos_procesos_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "google_eventos_procesos_inicio_idx" ON "google_eventos_procesos"("inicio");

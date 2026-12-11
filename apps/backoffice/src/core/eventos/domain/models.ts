/** Estados de un evento. Ver el ciclo de vida en docs/plan-eventos-google.md. */
export type EstadoEvento =
  | 'BORRADOR'
  | 'PROGRAMADO'
  | 'ENVIANDO'
  | 'EN_REVISION'
  | 'PUBLICADO'
  | 'RECHAZADO'
  | 'ERROR'
  | 'TERMINADO'
  | 'ELIMINADO'
  | 'NO_PUBLICADO';

export type BotonTipo = 'LEARN_MORE' | 'BOOK' | 'SIGN_UP' | 'CALL';

export const BOTON_LABEL: Record<BotonTipo, string> = {
  LEARN_MORE: 'Más información',
  BOOK: 'Reservar',
  SIGN_UP: 'Registrarse',
  CALL: 'Llamar',
};

export const BOTON_TIPOS = Object.keys(BOTON_LABEL) as BotonTipo[];

export function esBotonTipo(v: unknown): v is BotonTipo {
  return typeof v === 'string' && (BOTON_TIPOS as string[]).includes(v);
}

export type ContenidoEvento = {
  titulo: string;
  descripcion: string;
  imagenId: string | null;
  imagenUrl: string | null;
  botonTipo: BotonTipo | null;
  botonUrl: string | null;
};

/** Fechas «de pared» en hora de Madrid: AAAA-MM-DD y HH:MM. */
export type FechasEvento = {
  fechaInicio: string | null;
  horaInicio: string | null;
  fechaFin: string | null;
  horaFin: string | null;
  todoElDia: boolean;
};

export type Evento = ContenidoEvento &
  FechasEvento & {
    id: string;
    businessId: string;
    publicarFecha: string | null;
    publicarHora: string | null;
    estado: EstadoEvento;
    googlePostName: string | null;
    googleUrl: string | null;
    error: string | null;
    intentos: number;
    publicadoAt: Date | null;
    eventoFijoId: string | null;
    anio: number | null;
    creadoPor: string | null;
    createdAt: Date;
    updatedAt: Date;
  };

export type TipoFechaFijo = 'DIA_FIJO' | 'DIA_SEMANA';

export type ReglaFecha =
  | { tipo: 'DIA_FIJO'; mes: number; dia: number }
  /** ordinal 1-4, o -1 = último. diaSemana 1 = lunes … 7 = domingo. */
  | { tipo: 'DIA_SEMANA'; mes: number; ordinal: number; diaSemana: number };

export type EventoFijo = ContenidoEvento & {
  id: string;
  businessId: string;
  regla: ReglaFecha;
  todoElDia: boolean;
  horaInicio: string | null;
  horaFin: string | null;
  duracionDias: number;
  antelacionDias: number;
  horaPublicacion: string | null;
  activo: boolean;
  ultimoAnioCreado: number | null;
  creadoPor: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type EntradaHistorial = {
  accion: string;
  detalle: string | null;
  quien: string | null;
  createdAt: Date;
};

export const TITULO_MAX = 58;
export const DESCRIPCION_MAX = 1500;
export const ANTELACION_POR_DEFECTO = 14;
/** Si al programar no se elige hora, el evento sale en Google a esta hora. */
export const HORA_PUBLICACION_POR_DEFECTO = '08:00';
export const ESTADO_LABEL: Record<EstadoEvento, string> = {
  BORRADOR: 'Borrador',
  PROGRAMADO: 'Programado',
  ENVIANDO: 'Enviando a Google',
  EN_REVISION: 'Google lo está revisando',
  PUBLICADO: 'Publicado en Google',
  RECHAZADO: 'Rechazado por Google',
  ERROR: 'No se ha podido publicar',
  TERMINADO: 'Terminado',
  ELIMINADO: 'Eliminado',
  NO_PUBLICADO: 'No se publicó',
};

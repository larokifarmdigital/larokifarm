import type { BotonTipo, EstadoEvento } from './models';

/** Lo que se manda a Google (ya validado). Fechas y horas de Madrid. */
export type PublicacionGoogle = {
  titulo: string;
  descripcion: string;
  fechaInicio: string;
  horaInicio: string | null;
  fechaFin: string;
  horaFin: string | null;
  botonTipo: BotonTipo | null;
  botonUrl: string | null;
  imagenUrl: string | null;
};

export type EstadoGoogle = {
  name: string;
  estado: Extract<EstadoEvento, 'EN_REVISION' | 'PUBLICADO' | 'RECHAZADO'>;
  url: string | null;
};

export type TipoErrorGoogle = 'LLAVE' | 'SIN_PERMISO' | 'NO_EXISTE' | 'TEMPORAL' | 'CONTENIDO' | 'OTRO';

export class GoogleError extends Error {
  constructor(
    readonly tipo: TipoErrorGoogle,
    readonly detalle: string,
  ) {
    super(detalle);
  }
}

export interface PublicacionesGoogle {
  crear(locationName: string, p: PublicacionGoogle): Promise<EstadoGoogle>;
  /** `conFoto` false = no tocar la foto que ya tenga en Google. */
  actualizar(postName: string, p: PublicacionGoogle, conFoto: boolean): Promise<EstadoGoogle>;
  obtener(postName: string): Promise<EstadoGoogle | null>;
  eliminar(postName: string): Promise<void>;
  /**
   * Para no duplicar tras un fallo de red: busca un evento igual ya creado
   * (mismo título, inicio y fin), sin contar los `excluir` (ya enlazados a otros).
   */
  buscarIgual(locationName: string, p: PublicacionGoogle, excluir: string[]): Promise<EstadoGoogle | null>;
}

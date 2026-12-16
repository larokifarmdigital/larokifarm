// PORTS de la sincronización de reseñas Google → BD.

/** Reseña tal como la da Google, ya interpretada. */
export type ResenaGoogle = {
  googleReviewId: string;
  autor: string;
  fotoUrl: string | null;
  puntuacion: number;
  texto: string | null;
  respuesta: string | null;
  respuestaFecha: Date | null;
  fecha: Date;
};

export type ResenasGoogleSource = {
  /** Todas las reseñas de la ficha (paginando). Lanza si Google falla: entonces no se toca nada. */
  listar(locationName: string): Promise<ResenaGoogle[]>;
  /** Foto del autor; null si no se puede bajar. */
  descargarFoto(url: string): Promise<{ data: Buffer; contentType: string } | null>;
};

export type FarmaciaConFicha = {
  id: string;
  slug: string;
  googleLocationName: string;
  publicada: boolean;
  mostrarResenas: boolean;
};

export type ResenaGuardada = {
  id: string;
  googleReviewId: string;
  autor: string;
  puntuacion: number;
  texto: string | null;
  respuesta: string | null;
  respuestaFecha: Date | null;
  fecha: Date;
  eliminadaEnGoogle: boolean;
  avatarStorageKey: string | null;
};

export type CambiosResena = Partial<Omit<ResenaGuardada, 'id' | 'googleReviewId' | 'avatarStorageKey'>>;

export type ResenasSyncRepository = {
  farmaciasConFicha(farmaciaId?: string): Promise<FarmaciaConFicha[]>;
  deGoogle(farmaciaId: string): Promise<ResenaGuardada[]>;
  crear(farmaciaId: string, r: ResenaGoogle): Promise<string>;
  actualizar(resenaId: string, cambios: CambiosResena): Promise<void>;
  /** Marca como borradas en Google; devuelve cuántas cambiaron. */
  marcarEliminadas(resenaIds: string[]): Promise<number>;
  ponerAvatar(resenaId: string, storageKey: string): Promise<void>;
};

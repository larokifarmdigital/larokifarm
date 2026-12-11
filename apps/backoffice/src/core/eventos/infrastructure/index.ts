import { EventoRepositoryPrisma } from './EventoRepositoryPrisma';
import { PublicacionesGoogleApi } from './publicacionesGoogle';

export { ConflictoError, type DatosEvento, type DatosFijo, type CambioEstado, type FarmaciaEventos } from './EventoRepositoryPrisma';

let repo: EventoRepositoryPrisma | null = null;
export function getEventoRepository(): EventoRepositoryPrisma {
  repo ??= new EventoRepositoryPrisma();
  return repo;
}

let google: PublicacionesGoogleApi | null = null;
export function getPublicacionesGoogle(): PublicacionesGoogleApi {
  google ??= new PublicacionesGoogleApi();
  return google;
}

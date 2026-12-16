import 'server-only';
import { LegalidadRepositoryPrisma } from './LegalidadRepositoryPrisma';

export { MAX_INTENTOS, type NuevoProveedor } from './LegalidadRepositoryPrisma';
export { botPlusConfigurado, registrosOficiales } from './registros';
export { fillAppendix122, readAppendix122, type CellToWrite, type ImportedSupplier } from './excel/appendix122';
export { sleep } from './http/latin1Client';

let repo: LegalidadRepositoryPrisma | null = null;
export function getLegalidadRepository(): LegalidadRepositoryPrisma {
  repo ??= new LegalidadRepositoryPrisma();
  return repo;
}

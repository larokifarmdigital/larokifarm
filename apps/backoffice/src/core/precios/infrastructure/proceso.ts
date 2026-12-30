import { procesarEjecucion } from '../application/procesarEjecucion';
import { cima } from './cima';
import { farmaciasPara, sinBusquedaPorNombre } from './farmacias';
import { nomenclator } from './nomenclator';
import { getPriceCheckRepository, getPriceListRepository } from './index';
import { registrarUsoComparador } from './usoComparador';

/**
 * Procesa una comparación de lista con las dependencias reales. Lo usan el
 * script de GitHub Actions (listas grandes) y el propio backoffice (listas
 * pequeñas, con `after()`). Los adaptadores van sin su búsqueda por nombre
 * (duplica las peticiones): por nombre solo se buscan, al final, los productos
 * que se quedan sin precio.
 */
export function procesarComparacion(runId: string, log: (m: string) => void = () => {}, opts: { maxMsNombres?: number } = {}): Promise<void> {
  return sinBusquedaPorNombre(() =>
    procesarEjecucion(runId, {
      listas: getPriceListRepository(),
      consultas: getPriceCheckRepository(),
      medicamentos: cima,
      precioOficial: nomenclator,
      farmaciasPara,
      registrarUso: registrarUsoComparador,
      log,
      limiteNombres: opts.maxMsNombres ? Date.now() + opts.maxMsNombres : undefined,
    }),
  );
}

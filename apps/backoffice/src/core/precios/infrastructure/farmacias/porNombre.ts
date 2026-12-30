import { parecido, parecidoMinimo, sinAclaraciones } from '../../domain/nombres';
import type { Producto } from '../../domain/models';
import type { ResultadoFarmacia } from '../../domain/ports';
import { NO_ENCONTRADO, comprobarFicha, conErrores, resultadoDeFicha, type DatosFicha } from './comun';

/** Resultado del buscador de una farmacia: la ficha se abre solo si el título encaja. */
export interface CandidatoFicha {
  titulo: string | null | undefined;
  leer: () => Promise<DatosFicha | null | undefined>;
}

/**
 * Muchas farmacias dan de alta el producto con un código interno en vez del
 * CN. Se propone la ficha cuyo nombre más se parece, SIEMPRE como 'sin_codigo'
 * (sin confirmar) salvo que la ficha muestre nuestro CN o EAN.
 */
export function porNombre(candidatos: (q: string) => Promise<CandidatoFicha[]>) {
  return (p: Producto, marca: string | null): Promise<ResultadoFarmacia> =>
    conErrores(async () => {
      const nombre = sinAclaraciones(p.nombre);
      const q = marca && !nombre.toLowerCase().includes(marca) ? `${marca} ${nombre}` : nombre;
      const [mejor] = (await candidatos(q))
        .map((c) => ({ c, puntos: parecido(p.nombre, c.titulo ?? '', marca) }))
        .filter((x) => x.puntos >= parecidoMinimo(marca))
        // A igual parecido, el título más corto (el que menos cosas añade).
        .sort((a, b) => b.puntos - a.puntos || a.c.titulo!.length - b.c.titulo!.length);
      const f = await mejor?.c.leer();
      if (!f || f.precio == null) return NO_ENCONTRADO;
      if (comprobarFicha(p, f) === 'verificado') return resultadoDeFicha(p, f, 'encontrado por nombre');
      const codigo = f.codigos.filter(Boolean).join('/') || f.ean;
      return {
        // Sin códigos, para que no se descarte: el que muestra va en la nota.
        ...resultadoDeFicha(p, { ...f, codigos: [], ean: null }, `encontrado por nombre; la ficha muestra otro código (${codigo ?? 'ninguno'})`),
        estado: 'sin_codigo',
      };
    });
}

// Comparar nombres de producto (Excel del cliente ↔ ficha de la farmacia).
// Nunca verifica un precio: sirve para descartar códigos que son de otro
// producto y para proponer coincidencias "sin confirmar".

const VACIAS = new Set(['para', 'con', 'sin', 'los', 'las', 'del', 'por', 'una', 'uno', 'uds', 'unidad', 'unidades', 'und', 'talla']);
const SINONIMOS: Record<string, string> = {
  extractor: 'sacaleches',
  sacaleche: 'sacaleches',
  alimentacion: 'nutricion',
  duo: 'doble',
  fs: 'freestyle',
  hf: 'handsfree',
};

const plano = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/hands[\s-]*free|manos libres/g, 'handsfree')
    .replace(/in[\s-]bra\b/g, 'inbra');

/** "FREESTYLE MINI HF (sustituye a 214190.2…)" → sin el paréntesis ni símbolos raros. */
export const sinAclaraciones = (nombre: string) =>
  nombre.replace(/\([^)]*(\)|$)/g, ' ').replace(/[@!]+/g, ' ').replace(/\s+/g, ' ').trim();

function palabras(nombre: string): string[] {
  const ps = plano(nombre)
    .split(/[^a-z0-9]+/)
    .map((w) => SINONIMOS[w] ?? w)
    .filter((w) => w.length >= 3 && !/^\d/.test(w) && !VACIAS.has(w));
  return [...new Set(ps)];
}

const mismaPalabra = (a: string, b: string) => a === b || (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5));

/** ¿Tienen alguna palabra en común? */
export function compartenPalabra(a: string, b: string): boolean {
  const pb = palabras(b);
  return palabras(a).some((x) => pb.some((y) => mismaPalabra(x, y)));
}

/** Datos que distinguen presentaciones: medidas, talla y número de unidades. */
function medidas(nombre: string) {
  const t = plano(nombre).replace(/,(\d)/g, '.$1');
  const num = (re: RegExp) => [...t.matchAll(re)].map((m) => Number(m[1]));
  return {
    mm: num(/(\d+(?:\.\d+)?)\s*mm\b/g),
    ml: num(/(\d+(?:\.\d+)?)\s*ml\b/g),
    g: num(/(\d+(?:\.\d+)?)\s*(?:gr?|gramos)\b/g),
    unidades: [...num(/(\d+)\s*(?:uds?|un|u|unid|unidades|unidad)\b/g), ...num(/\bx\s?(\d+)\b/g)],
    talla: [...t.matchAll(/\b(xxl|xl|[sml])\b/g)].map((m) => m[1]),
  };
}

const chocan = <T>(a: T[], b: T[]) => a.length > 0 && b.length > 0 && !a.some((x) => b.includes(x));

/**
 * Parecido de una ficha con el producto buscado (0 = no puede ser el mismo;
 * 1 = la ficha contiene todas sus palabras). Es 0 si falta la marca o si
 * cambian la medida, la talla, las unidades o simple/doble, o si es un lote.
 */
export function parecido(buscado: string, ficha: string, marca: string | null): number {
  const nombre = sinAclaraciones(buscado);
  const pf = palabras(ficha);
  const tiene = (w: string) => pf.some((y) => mismaPalabra(w, y));
  if (marca && !tiene(marca)) return 0;
  const lote = /\+|\b(?:pack|kit|set|lote)\b/;
  if (lote.test(plano(ficha)) && !lote.test(plano(nombre))) return 0;
  const a = medidas(nombre);
  const b = medidas(ficha);
  if (chocan(a.mm, b.mm) || chocan(a.ml, b.ml) || chocan(a.g, b.g) || chocan(a.talla, b.talla) || chocan(a.unidades, b.unidades)) return 0;
  // Que la ficha no diga "simple" no resta: muchas solo avisan cuando es doble.
  const pn = palabras(nombre).filter((w) => w !== marca && w !== 'simple');
  const doble = pn.includes('doble');
  if (doble !== pf.includes('doble')) return 0;
  if (doble && pf.includes('simple')) return 0;
  if (pn.length === 0) return 0;
  return pn.filter(tiene).length / pn.length;
}

/** Sin marca conocida se exige que coincida casi todo. */
export const parecidoMinimo = (marca: string | null) => (marca ? 0.7 : 0.85);

/**
 * Marca de una lista: la palabra que aparece en al menos el 60 % de las fichas
 * verificadas (los Excel de los laboratorios no suelen llevarla). Null si es
 * una lista de varias marcas o hay pocas fichas.
 */
export function marcaDominante(nombresFicha: string[]): string | null {
  if (nombresFicha.length < 4) return null;
  const veces = new Map<string, number>();
  for (const n of nombresFicha) for (const w of palabras(n)) veces.set(w, (veces.get(w) ?? 0) + 1);
  const [marca, n] = [...veces].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  return marca && n / nombresFicha.length >= 0.6 ? marca : null;
}

'use client';

import { NavIcon } from '@/shared/components/atoms/NavIcon';
import { cn } from '@/shared/lib/cn';
import { REGISTROS, type ConsultaFila, type ProveedorFila, type Registro } from '@/core/legalidad/domain';
import { numero } from '../../lib/revision';

/** Qué se filtra en una columna. «CON» = verde (se escribe en el Excel); «SIN» = todo lo demás. */
export type FiltroColumna = 'CON' | 'SIN' | 'REVIEW' | 'NOT_FOUND' | 'ERROR';
/** Filtro de «Cualquier columna»: el proveedor tiene algo a revisar o algún error. */
export type FiltroGeneral = 'REVIEW' | 'ERROR';
export type Filtros = { columnas: Partial<Record<Registro, FiltroColumna>>; general: FiltroGeneral | null };
export const SIN_FILTROS: Filtros = { columnas: {}, general: null };

export const COLUMNA_CORTA: Record<Registro, string> = { AESAN: 'AESAN', BOT: 'BOT PLUS', AEMPS_LAB: 'AEMPS', AEMPS_MAYORISTA: 'Mayorista' };

const ESTADOS: { f: FiltroColumna; titulo: string; tono: Tono; ayuda: string }[] = [
  { f: 'CON', titulo: 'Rellenas', tono: 'green', ayuda: 'Se escriben en el Excel.' },
  { f: 'SIN', titulo: 'Vacías', tono: 'vacia', ayuda: 'Quedarán en blanco en el Excel: todas las demás.' },
  { f: 'REVIEW', titulo: 'Revisar', tono: 'yellow', ayuda: 'Resultado dudoso: pulsa la celda y elige.' },
  { f: 'NOT_FOUND', titulo: 'No figura', tono: 'neutral', ayuda: 'No está en el registro. Prueba ⋯ → «Buscar con otra palabra».' },
  { f: 'ERROR', titulo: 'Error', tono: 'red', ayuda: 'La web no respondió: «Reintentar los errores».' },
];
type Tono = 'green' | 'yellow' | 'neutral' | 'red' | 'vacia';

/** Cómo se lee cada filtro en su chip y en el lector de pantalla. */
export function textoFiltro(r: Registro, f: FiltroColumna): string {
  const valor = r === 'BOT' ? 'OK' : 'número';
  const t = { CON: `rellena (${valor})`, SIN: `vacía`, REVIEW: 'a revisar', NOT_FOUND: 'no figura', ERROR: 'con error' }[f];
  return `${COLUMNA_CORTA[r]}: ${t}`;
}
export const TEXTO_GENERAL: Record<FiltroGeneral, string> = { REVIEW: 'Algo a revisar', ERROR: 'Algún error' };

export function cumpleColumna(c: ConsultaFila | undefined, f: FiltroColumna | undefined): boolean {
  if (!f) return true;
  const verde = c?.estado === 'FOUND' && !!c.valor;
  if (f === 'CON') return verde;
  if (f === 'SIN') return !verde;
  return c?.estado === f;
}
export function cumpleGeneral(p: ProveedorFila, g: FiltroGeneral | null): boolean {
  return !g || Object.values(p.consultas).some((c) => c?.estado === g);
}

const TONO: Record<Tono, string> = {
  green: 'text-[var(--color-green-ink)] bg-[var(--color-green-soft)]',
  yellow: 'text-[var(--color-yellow-ink)] bg-[var(--color-yellow-soft)]',
  red: 'text-[var(--color-red-ink)] bg-[var(--color-red-soft)]',
  neutral: 'text-[var(--color-ink-2)] bg-[var(--color-surface-sunken)]',
  vacia: 'text-[var(--color-ink-2)] bg-[var(--color-surface)] border border-dashed border-[var(--color-control-border)]',
};
/** Muestra del color de cada estado (cabecera y leyenda). */
const MUESTRA: Record<Tono, string> = {
  green: 'bg-[var(--color-green-ink)]',
  yellow: 'bg-[#d97706]',
  red: 'bg-[var(--color-red-ink)]',
  neutral: 'bg-[var(--color-muted)]',
  vacia: 'border border-dashed border-[var(--color-ink-2)] bg-[var(--color-surface)]',
};
const Muestra = ({ tono }: { tono: Tono }) => <span aria-hidden className={cn('inline-block size-2.5 shrink-0 rounded-full', MUESTRA[tono])} />;

function Recuento({ n, tono, activo, etiqueta, onPulsar }: { n: number; tono: Tono; activo: boolean; etiqueta: string; onPulsar: () => void }) {
  if (n === 0 && !activo) {
    return <span className="inline-flex min-h-11 sm:min-h-8 w-full items-center justify-center text-[13px] tabular-nums text-[var(--color-muted)]" aria-label={`${etiqueta}: 0`}>0</span>;
  }
  return (
    <button
      type="button"
      aria-pressed={activo}
      aria-label={`${etiqueta}: ${numero(n)} proveedores`}
      onClick={onPulsar}
      className={cn(
        'inline-flex min-h-11 sm:min-h-8 w-full items-center justify-center rounded-sm px-1.5 text-[13.5px] font-semibold tabular-nums transition-shadow',
        TONO[tono],
        activo ? 'ring-2 ring-[var(--color-accent)] ring-offset-1' : 'hover:ring-1 hover:ring-[var(--color-control-border)]',
      )}
    >
      {numero(n)}
    </button>
  );
}

/**
 * Resumen por columna que también filtra: cada número es un botón. Dentro de una
 * columna se elige una opción (pulsar otra la cambia, pulsar la misma la quita);
 * entre columnas se combinan.
 */
export function ResumenFiltros({ filas, filtros, onCambiar }: { filas: ProveedorFila[]; filtros: Filtros; onCambiar: (f: Filtros) => void }) {
  const cuenta = (pred: (p: ProveedorFila) => boolean) => filas.reduce((n, p) => n + (pred(p) ? 1 : 0), 0);
  const columna = (r: Registro, f: FiltroColumna) =>
    onCambiar({ ...filtros, columnas: { ...filtros.columnas, [r]: filtros.columnas[r] === f ? undefined : f } });
  const general = (g: FiltroGeneral) => onCambiar({ ...filtros, general: filtros.general === g ? null : g });

  return (
    <div className="grid gap-4 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface-2)] p-3 sm:p-4 lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] lg:gap-6">
      <div className="min-w-0">
        <p id="resumen-titulo" className="m-0 mb-1 text-[13.5px] font-semibold text-[var(--color-ink)]">
          Resumen · <span className="font-normal text-[var(--color-ink-2)]">pulsa un número para filtrar</span>
        </p>
        <div className="-mx-1 overflow-x-auto px-1">
          <table aria-describedby="resumen-titulo" className="w-full min-w-[19rem] border-separate border-spacing-x-1 border-spacing-y-1.5 text-left">
            <caption className="sr-only">Proveedores por columna y estado. Se pueden combinar filtros de varias columnas.</caption>
            <thead>
              <tr className="text-[12.5px] text-[var(--color-ink-2)]">
                <th scope="col" className="w-24">
                  <span className="sr-only">Columna</span>
                </th>
                {ESTADOS.map((e) => (
                  <th key={e.f} scope="col" className="font-semibold">
                    <span className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap">
                      <Muestra tono={e.tono} />
                      {e.titulo}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {REGISTROS.map((r) => (
                <tr key={r}>
                  <th scope="row" className="pr-2 text-[13.5px] font-medium whitespace-nowrap text-[var(--color-ink)]">
                    {COLUMNA_CORTA[r]}
                  </th>
                  {ESTADOS.map((e) => (
                    <td key={e.f}>
                      <Recuento
                        n={cuenta((p) => cumpleColumna(p.consultas[r], e.f))}
                        tono={e.tono}
                        activo={filtros.columnas[r] === e.f}
                        etiqueta={textoFiltro(r, e.f)}
                        onPulsar={() => columna(r, e.f)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <th scope="row" className="border-t border-[var(--color-hairline)] pt-1.5 pr-2 text-[13px] font-medium whitespace-nowrap text-[var(--color-ink-2)]">
                  Cualquiera
                </th>
                <td className="border-t border-[var(--color-hairline)]" />
                <td className="border-t border-[var(--color-hairline)]" />
                <td className="border-t border-[var(--color-hairline)] pt-1.5">
                  <Recuento n={cuenta((p) => cumpleGeneral(p, 'REVIEW'))} tono="yellow" activo={filtros.general === 'REVIEW'} etiqueta="Algo a revisar en cualquier columna" onPulsar={() => general('REVIEW')} />
                </td>
                <td className="border-t border-[var(--color-hairline)]" />
                <td className="border-t border-[var(--color-hairline)] pt-1.5">
                  <Recuento n={cuenta((p) => cumpleGeneral(p, 'ERROR'))} tono="red" activo={filtros.general === 'ERROR'} etiqueta="Algún error en cualquier columna" onPulsar={() => general('ERROR')} />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="border-t border-[var(--color-hairline)] pt-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
        <p className="m-0 mb-2 text-[13.5px] font-semibold text-[var(--color-ink)]">Qué significa</p>
        <dl className="m-0 flex flex-col gap-2 text-[13px] leading-[1.45]">
          {ESTADOS.map((e) => (
            <div key={e.f} className="flex items-start gap-2">
              <span className="mt-[5px]">
                <Muestra tono={e.tono} />
              </span>
              <div>
                <dt className="inline font-semibold text-[var(--color-ink)]">{e.titulo}: </dt>
                <dd className="m-0 inline text-[var(--color-ink-2)]">{e.ayuda}</dd>
              </div>
            </div>
          ))}
          <div className="flex items-start gap-2">
            <span aria-hidden className="mt-[5px] inline-block size-2.5 shrink-0" />
            <div>
              <dt className="inline font-semibold text-[var(--color-ink)]">Cualquiera: </dt>
              <dd className="m-0 inline text-[var(--color-ink-2)]">el proveedor tiene algo a revisar o un error en alguna columna.</dd>
            </div>
          </div>
        </dl>
      </div>
    </div>
  );
}

/** Los filtros puestos, como chips que se quitan con ✕. */
export function FiltrosPuestos({ filtros, onCambiar }: { filtros: Filtros; onCambiar: (f: Filtros) => void }) {
  const chips = [
    ...(filtros.general ? [{ clave: 'general', texto: TEXTO_GENERAL[filtros.general], quitar: () => onCambiar({ ...filtros, general: null }) }] : []),
    ...REGISTROS.flatMap((r) => {
      const f = filtros.columnas[r];
      return f ? [{ clave: r, texto: textoFiltro(r, f), quitar: () => onCambiar({ ...filtros, columnas: { ...filtros.columnas, [r]: undefined } }) }] : [];
    }),
  ];
  if (chips.length === 0) return null;
  return (
    <ul className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label="Filtros puestos">
      {chips.map((c) => (
        <li key={c.clave}>
          <button
            type="button"
            onClick={c.quitar}
            className="inline-flex min-h-11 sm:min-h-8 items-center gap-1.5 rounded-full border border-[var(--color-accent)] bg-[var(--color-accent-soft)] pl-3 pr-2 text-[13px] font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-sunken)]"
          >
            {c.texto}
            <NavIcon name="X" size={13} />
            <span className="sr-only">(quitar filtro)</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function hayFiltrosPuestos(f: Filtros): boolean {
  return !!f.general || REGISTROS.some((r) => !!f.columnas[r]);
}

export function cumpleFiltros(p: ProveedorFila, f: Filtros): boolean {
  return cumpleGeneral(p, f.general) && REGISTROS.every((r) => cumpleColumna(p.consultas[r], f.columnas[r]));
}

'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Chip } from '@/shared/components/atoms/Chip';
import { NavIcon } from '@/shared/components/atoms/NavIcon';
import { RowActionsItem, RowActionsMenu } from '@/shared/components/molecules/RowActionsMenu';
import { cn } from '@/shared/lib/cn';
import {
  ESTADO_LABEL,
  ESTADO_TONO,
  REGISTRO_LABEL,
  REGISTROS,
  type ConsultaFila,
  type ProveedorFila,
  type Registro,
} from '@/core/legalidad/domain';
import { marcarBotAction } from '../../../actions/legalidadActions';
import { numero } from '../../lib/revision';
import { BuscarDeNuevoDialog } from './BuscarDeNuevoDialog';
import { RevisarConsultaDialog } from './RevisarConsultaDialog';
import { FiltrosPuestos, ResumenFiltros, SIN_FILTROS, cumpleFiltros, hayFiltrosPuestos, type Filtros } from './ResumenFiltros';

const sinAcentos = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const botOk = (p: ProveedorFila) => p.consultas.BOT?.valor === 'OK';

/** Celda de un registro: estado + valor. Pulsarla abre la revisión. */
function Celda({
  consulta,
  registro,
  proveedor,
  onAbrir,
}: {
  consulta: ConsultaFila | undefined;
  registro: Registro;
  proveedor: string;
  onAbrir: (c: ConsultaFila) => void;
}) {
  if (!consulta) return <span className="text-[var(--color-muted)]">—</span>;
  return (
    <button
      type="button"
      onClick={() => onAbrir(consulta)}
      aria-label={`${REGISTRO_LABEL[registro]} de ${proveedor}: ${ESTADO_LABEL[consulta.estado]}${consulta.valor ? `, ${consulta.valor}` : ''}. Revisar`}
      className={cn(
        'flex w-full min-h-11 flex-col items-start gap-1 rounded-sm px-2 py-1.5 text-left transition-colors hover:bg-[var(--color-surface-sunken)]',
        consulta.estado === 'RUNNING' && 'animate-pulse',
      )}
    >
      <span className="inline-flex items-center gap-1.5">
        <Chip tone={ESTADO_TONO[consulta.estado]}>{ESTADO_LABEL[consulta.estado]}</Chip>
        {consulta.editadaAMano && <NavIcon name="PencilSimple" size={13} className="text-[var(--color-muted)]" />}
      </span>
      <span className="font-mono-tabular text-[13px] break-all text-[var(--color-ink)]">
        {consulta.valor || <span className="text-[var(--color-muted)]">—</span>}
      </span>
    </button>
  );
}

function CeldaBot({ proveedor, onMarcar, ocupado }: { proveedor: ProveedorFila; onMarcar: (ok: boolean) => void; ocupado: boolean }) {
  const ok = botOk(proveedor);
  return (
    <button
      type="button"
      aria-pressed={ok}
      aria-disabled={ocupado || undefined}
      aria-label={`BOT PLUS de ${proveedor.nombre}: ${ok ? 'OK' : 'sin marcar'}`}
      onClick={() => !ocupado && onMarcar(!ok)}
      className={cn(
        'inline-flex min-h-11 sm:min-h-8 items-center gap-1.5 rounded-sm border px-2.5 text-[13px] font-medium transition-colors',
        ok
          ? 'border-[var(--color-green-ink)] bg-[var(--color-green-soft)] text-[var(--color-green-ink)]'
          : 'border-[var(--color-control-border)] bg-[var(--color-surface)] text-[var(--color-ink-2)] hover:bg-[var(--color-surface-sunken)]',
      )}
    >
      <NavIcon name="Check" size={14} />
      OK
    </button>
  );
}

export function TablaProveedores({ filas, botAutomatico }: { filas: ProveedorFila[]; /** BOT PLUS se comprueba solo: su celda es como las demás. */ botAutomatico: boolean }) {
  const router = useRouter();
  const [texto, setTexto] = useState('');
  const [filtros, setFiltros] = useState<Filtros>(SIN_FILTROS);
  const [revisando, setRevisando] = useState<{ consulta: ConsultaFila; proveedor: string } | null>(null);
  const [buscando, setBuscando] = useState<ProveedorFila | null>(null);
  const [marcando, setMarcando] = useState<string | null>(null);
  const [, start] = useTransition();

  const visibles = useMemo(() => {
    const t = sinAcentos(texto.trim());
    return filas.filter(
      (p) =>
        cumpleFiltros(p, filtros) &&
        (!t || sinAcentos(`${p.nombre} ${p.razonSocial ?? ''} ${p.codigo ?? ''}`).includes(t)),
    );
  }, [filas, filtros, texto]);
  const hayFiltros = !!texto || hayFiltrosPuestos(filtros);

  function quitarFiltros() {
    setTexto('');
    setFiltros(SIN_FILTROS);
  }

  function marcarBot(p: ProveedorFila, ok: boolean) {
    setMarcando(p.id);
    start(async () => {
      const r = await marcarBotAction(p.id, ok);
      setMarcando(null);
      if (!r.ok) toast.error(r.error);
      router.refresh();
    });
  }

  const abrir = (p: ProveedorFila) => (c: ConsultaFila) => setRevisando({ consulta: c, proveedor: p.nombre });

  const acciones = (p: ProveedorFila) => (
    <RowActionsMenu label={`Acciones para ${p.nombre}`}>
      <RowActionsItem icon="MagnifyingGlass" onSelect={() => setBuscando(p)}>
        Buscar con otra palabra
      </RowActionsItem>
      <RowActionsItem icon={botOk(p) ? 'X' : 'Check'} onSelect={() => marcarBot(p, !botOk(p))}>
        {botOk(p) ? 'Quitar el OK de BOT PLUS' : 'BOT PLUS: marcar OK'}
      </RowActionsItem>
    </RowActionsMenu>
  );

  const datosProveedor = (p: ProveedorFila) => (
    <>
      <span className="block text-[13px] text-[var(--color-muted)]">{p.razonSocial ?? 'Sin razón social'}</span>
      <span className="block text-[12.5px] text-[var(--color-muted)]">
        {[p.codigo, `fila ${p.fila}`, `busca «${p.busqueda}»`].filter(Boolean).join(' · ')}
      </span>
    </>
  );

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="proveedores-titulo">
      <h2 id="proveedores-titulo" className="m-0 mb-4 text-[17px] font-semibold text-[var(--color-ink)]">
        Proveedores
      </h2>

      <div role="search" aria-label="Filtrar proveedores" className="flex flex-col gap-3">
        <div className="relative w-full md:max-w-sm">
          <label htmlFor="buscador-proveedores" className="sr-only">
            Buscar proveedor
          </label>
          <NavIcon name="MagnifyingGlass" size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-muted)]" />
          <input
            id="buscador-proveedores"
            type="search"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Buscar proveedor…"
            autoComplete="off"
            className="field pl-9"
          />
        </div>
        <ResumenFiltros filas={filas} filtros={filtros} onCambiar={setFiltros} />
        <FiltrosPuestos filtros={filtros} onCambiar={setFiltros} />
      </div>

      <div className="my-3 flex min-h-11 items-center justify-between gap-3 px-1">
        <p role="status" className="m-0 text-[14px] text-[var(--color-muted)]">
          {visibles.length === filas.length ? `${numero(filas.length)} proveedores` : `${numero(visibles.length)} de ${numero(filas.length)} proveedores`}
        </p>
        {hayFiltros && (
          <button
            type="button"
            onClick={() => {
              quitarFiltros();
              document.getElementById('buscador-proveedores')?.focus();
            }}
            className="inline-flex min-h-11 sm:min-h-9 items-center gap-1.5 rounded-md px-3 text-[14px] font-medium text-[var(--color-ink-2)] hover:bg-[var(--color-surface-sunken)]"
          >
            <NavIcon name="X" size={14} />
            Quitar filtros
          </button>
        )}
      </div>

      {visibles.length === 0 ? (
        <p className="m-0 rounded-lg bg-[var(--color-surface-2)] px-4 py-6 text-center text-[14.5px] text-[var(--color-ink-2)]">
          Ningún proveedor coincide con estos filtros.
        </p>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-lg border border-[var(--color-hairline)] xl:block">
            <table className="w-full text-left text-[14px]">
              <caption className="sr-only">Proveedores y resultado en cada registro</caption>
              <thead>
                <tr className="border-b border-[var(--color-hairline)] bg-[var(--color-surface-2)] text-[12.5px] text-[var(--color-muted)]">
                  <th scope="col" className="px-4 py-2.5 font-semibold">Proveedor</th>
                  {REGISTROS.map((r) => (
                    <th key={r} scope="col" className="px-2 py-2.5 font-semibold">
                      {REGISTRO_LABEL[r]}
                    </th>
                  ))}
                  <th scope="col" className="w-14 px-4 py-2.5"><span className="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-hairline)]">
                {visibles.map((p) => (
                  <tr key={p.id} className="align-top">
                    <th scope="row" className="min-w-52 px-4 py-2.5 font-normal">
                      <span className="block font-semibold text-[var(--color-ink)]">{p.nombre}</span>
                      {datosProveedor(p)}
                    </th>
                    {REGISTROS.map((r) => (
                      <td key={r} className="w-[18%] px-1 py-1.5">
                        {r === 'BOT' && !botAutomatico ? (
                          <div className="px-2 py-1.5">
                            <CeldaBot proveedor={p} ocupado={marcando === p.id} onMarcar={(ok) => marcarBot(p, ok)} />
                          </div>
                        ) : (
                          <Celda consulta={p.consultas[r]} registro={r} proveedor={p.nombre} onAbrir={abrir(p)} />
                        )}
                      </td>
                    ))}
                    <td className="px-4 py-2.5 text-right">{acciones(p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="flex flex-col gap-3 xl:hidden">
            {visibles.map((p) => (
              <li key={p.id} className="rounded-lg border border-[var(--color-hairline)] p-3">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="m-0 break-words text-[15px] font-semibold text-[var(--color-ink)]">{p.nombre}</h3>
                    {datosProveedor(p)}
                  </div>
                  <div className="shrink-0">{acciones(p)}</div>
                </div>
                <dl className="m-0 mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
                  {REGISTROS.map((r) => (
                    <div key={r}>
                      <dt className="text-[12.5px] font-semibold text-[var(--color-muted)]">{REGISTRO_LABEL[r]}</dt>
                      <dd className="m-0">
                        {r === 'BOT' && !botAutomatico ? (
                          <div className="py-1.5">
                            <CeldaBot proveedor={p} ocupado={marcando === p.id} onMarcar={(ok) => marcarBot(p, ok)} />
                          </div>
                        ) : (
                          <Celda consulta={p.consultas[r]} registro={r} proveedor={p.nombre} onAbrir={abrir(p)} />
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}

      {revisando && <RevisarConsultaDialog consulta={revisando.consulta} proveedor={revisando.proveedor} onClose={() => setRevisando(null)} />}
      {buscando && <BuscarDeNuevoDialog proveedor={buscando} onClose={() => setBuscando(null)} />}
    </section>
  );
}

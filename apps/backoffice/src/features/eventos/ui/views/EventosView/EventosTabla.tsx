'use client';

import { ESTADO_LABEL, puede } from '@/core/eventos/domain';
import { Chip } from '@/shared/components/atoms/Chip';
import { RowActionsItem, RowActionsMenu, RowActionsSeparator } from '@/shared/components/molecules/RowActionsMenu';
import { TONO_ESTADO } from '../../lib/estado';
import { textoFechas, textoPublicacion } from '../../lib/textos';
import type { EventoVista } from '../../lib/vista';

export type AccionFila = 'editar' | 'publicar' | 'aBorrador' | 'reintentar' | 'eliminar' | 'duplicar' | 'historial';

function Detalle({ e, fechasPasadas }: { e: EventoVista; fechasPasadas: boolean }) {
  if (e.estado === 'PROGRAMADO' && e.publicarFecha) return <>Sale en Google el {textoPublicacion(e.publicarFecha, e.publicarHora)}</>;
  if ((e.estado === 'ERROR' || e.estado === 'RECHAZADO' || e.estado === 'NO_PUBLICADO') && e.error) return <>{e.error}</>;
  if (e.estado === 'BORRADOR' && fechasPasadas) return <>Fechas pasadas: cámbialas para publicarlo</>;
  return null;
}

export function EventosTabla({
  eventos,
  vacio,
  onAccion,
  fechasPasadas,
}: {
  eventos: EventoVista[];
  vacio: string;
  onAccion: (e: EventoVista, a: AccionFila) => void;
  fechasPasadas: (e: EventoVista) => boolean;
}) {
  if (eventos.length === 0) {
    return <p className="m-0 rounded-[var(--radius-lg)] bg-[var(--color-surface)] px-5 py-8 text-center text-[14.5px] text-[var(--color-muted)]">{vacio}</p>;
  }
  const menu = (e: EventoVista) => (
    <RowActionsMenu label={`Acciones para ${e.titulo || 'evento sin título'}`} triggerProps={{ 'data-acciones': e.id }}>
      {puede(e.estado, 'editar') && (
        <RowActionsItem icon="PencilSimple" onSelect={() => onAccion(e, 'editar')}>
          Editar
        </RowActionsItem>
      )}
      {puede(e.estado, 'publicar') && (
        <RowActionsItem icon="UploadSimple" onSelect={() => onAccion(e, 'publicar')}>
          {e.estado === 'RECHAZADO' ? 'Reenviar a Google' : 'Publicar ahora'}
        </RowActionsItem>
      )}
      {puede(e.estado, 'reintentar') && (
        <RowActionsItem icon="ArrowsClockwise" onSelect={() => onAccion(e, 'reintentar')}>
          Reintentar
        </RowActionsItem>
      )}
      {e.googleUrl && (
        <RowActionsItem icon="ArrowSquareOut" href={e.googleUrl} externo>
          Ver en Google
        </RowActionsItem>
      )}
      {puede(e.estado, 'aBorrador') && (
        <RowActionsItem icon="EyeSlash" onSelect={() => onAccion(e, 'aBorrador')}>
          {e.googlePostName ? 'Quitar de Google y pasar a borrador' : 'Volver a borrador'}
        </RowActionsItem>
      )}
      <RowActionsItem icon="Copy" onSelect={() => onAccion(e, 'duplicar')}>
        Duplicar
      </RowActionsItem>
      <RowActionsItem icon="ClockCounterClockwise" onSelect={() => onAccion(e, 'historial')}>
        Historial
      </RowActionsItem>
      {puede(e.estado, 'eliminar') && (
        <>
          <RowActionsSeparator />
          <RowActionsItem icon="Trash" peligro onSelect={() => onAccion(e, 'eliminar')}>
            {e.googlePostName && e.estado !== 'TERMINADO' ? 'Eliminar de Google' : 'Eliminar'}
          </RowActionsItem>
        </>
      )}
    </RowActionsMenu>
  );

  const titulo = (e: EventoVista) =>
    puede(e.estado, 'editar') ? (
      <button
        type="button"
        onClick={() => onAccion(e, 'editar')}
        className="min-h-11 py-2 text-left font-semibold text-[var(--color-ink)] underline-offset-2 hover:underline md:min-h-0 md:py-0"
      >
        {e.titulo || 'Sin título'}
      </button>
    ) : (
      <span className="font-semibold text-[var(--color-ink)]">{e.titulo || 'Sin título'}</span>
    );

  return (
    <>
      <div className="hidden overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--color-hairline)] bg-[var(--color-surface)] md:block">
        <table className="w-full border-collapse text-[14px]">
          <caption className="sr-only">Eventos</caption>
          <thead className="bg-[var(--color-surface-2)] text-left text-[12.5px] font-semibold text-[var(--color-muted)]">
            <tr>
              <th scope="col" className="px-4 py-2.5">Evento</th>
              <th scope="col" className="px-4 py-2.5">Fechas</th>
              <th scope="col" className="px-4 py-2.5">Estado</th>
              <th scope="col" className="w-12 px-2 py-2.5"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {eventos.map((e) => (
              <tr key={e.id} className="border-t border-[var(--color-hairline)] align-top">
                <td className="px-4 py-3">
                  {titulo(e)}
                  {e.eventoFijoId && <span className="block text-[12.5px] text-[var(--color-muted)]">Evento fijo · {e.anio}</span>}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-[var(--color-ink-2)]">{textoFechas(e)}</td>
                <td className="px-4 py-3">
                  <Chip tone={TONO_ESTADO[e.estado]}>{ESTADO_LABEL[e.estado]}</Chip>
                  <span className="mt-1 block max-w-[320px] text-[12.5px] leading-[1.4] text-[var(--color-muted)]">
                    <Detalle e={e} fechasPasadas={fechasPasadas(e)} />
                  </span>
                </td>
                <td className="px-2 py-2 text-right">{menu(e)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="m-0 flex list-none flex-col gap-2 p-0 md:hidden">
        {eventos.map((e) => (
          <li key={e.id} className="rounded-[var(--radius-lg)] border border-[var(--color-hairline)] bg-[var(--color-surface)] p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                {titulo(e)}
                <p className="m-0 mt-0.5 text-[13.5px] text-[var(--color-ink-2)]">{textoFechas(e)}</p>
              </div>
              {menu(e)}
            </div>
            <div className="mt-2">
              <Chip tone={TONO_ESTADO[e.estado]}>{ESTADO_LABEL[e.estado]}</Chip>
              <p className="m-0 mt-1 text-[12.5px] text-[var(--color-muted)]">
                <Detalle e={e} fechasPasadas={fechasPasadas(e)} />
              </p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

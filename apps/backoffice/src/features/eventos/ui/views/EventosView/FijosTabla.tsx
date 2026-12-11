'use client';

import { describirRegla, fechaLarga } from '@/core/eventos/domain';
import { Chip } from '@/shared/components/atoms/Chip';
import { RowActionsItem, RowActionsMenu, RowActionsSeparator } from '@/shared/components/molecules/RowActionsMenu';
import { textoPublicacion } from '../../lib/textos';
import type { FijoVista } from '../../lib/vista';

export type AccionFijo = 'editar' | 'activar' | 'pausar' | 'eliminar';

export function FijosTabla({ fijos, onAccion }: { fijos: FijoVista[]; onAccion: (f: FijoVista, a: AccionFijo) => void }) {
  if (fijos.length === 0) {
    return (
      <p className="m-0 rounded-[var(--radius-lg)] bg-[var(--color-surface)] px-5 py-8 text-center text-[14.5px] text-[var(--color-muted)]">
        Aún no hay eventos fijos. Crea uno con «Nuevo evento» y marca «Se repite cada año».
      </p>
    );
  }
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {fijos.map((f) => (
        <li
          key={f.id}
          className="flex items-start justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--color-hairline)] bg-[var(--color-surface)] p-4"
        >
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => onAccion(f, 'editar')}
              className="text-left text-[15px] font-semibold text-[var(--color-ink)] underline-offset-2 hover:underline"
            >
              {f.titulo || 'Sin título'}
            </button>
            <p className="m-0 mt-0.5 text-[13.5px] text-[var(--color-ink-2)]">
              Cada año, {describirRegla(f.regla)}
              {f.duracionDias > 1 ? ` (${f.duracionDias} días)` : ''}
              {f.todoElDia ? ' · todo el día' : ` · ${f.horaInicio}–${f.horaFin}`}
            </p>
            <p className="m-0 mt-1 text-[12.5px] text-[var(--color-muted)]">
              {f.activo
                ? f.edicionActual
                  ? `El de ${f.proxima.anio > new Date().getFullYear() ? f.proxima.anio : 'este año'} ya está creado (pestaña Próximos).`
                  : `Próximo: ${fechaLarga(f.proxima.fechaInicio)}. Sale en Google el ${textoPublicacion(f.proxima.fechaCreacion, f.horaPublicacion)}.`
                : 'Sin activar: no se creará ninguno hasta que lo actives.'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Chip tone={f.activo ? 'green' : 'neutral'}>{f.activo ? 'Activo' : 'Sin activar'}</Chip>
            <RowActionsMenu label={`Acciones para ${f.titulo || 'evento fijo'}`} triggerProps={{ 'data-acciones': f.id }}>
              <RowActionsItem icon="PencilSimple" onSelect={() => onAccion(f, 'editar')}>
                Editar
              </RowActionsItem>
              {f.activo ? (
                <RowActionsItem icon="EyeSlash" onSelect={() => onAccion(f, 'pausar')}>
                  Pausar
                </RowActionsItem>
              ) : (
                <RowActionsItem icon="Check" onSelect={() => onAccion(f, 'activar')}>
                  Activar
                </RowActionsItem>
              )}
              <RowActionsSeparator />
              <RowActionsItem icon="Trash" peligro onSelect={() => onAccion(f, 'eliminar')}>
                Eliminar
              </RowActionsItem>
            </RowActionsMenu>
          </div>
        </li>
      ))}
    </ul>
  );
}

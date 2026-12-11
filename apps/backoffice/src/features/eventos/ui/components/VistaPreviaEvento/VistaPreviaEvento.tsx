'use client';

import * as Tabs from '@radix-ui/react-tabs';
import { BOTON_LABEL, type BotonTipo } from '@/core/eventos/domain';
import { NavIcon } from '@/shared/components/atoms/NavIcon';
import { cn } from '@/shared/lib/cn';
import { diaYMes, textoFechas } from '../../lib/textos';

export type DatosVistaPrevia = {
  titulo: string;
  descripcion: string;
  imagenUrl: string | null;
  botonTipo: BotonTipo | null;
  fechaInicio: string | null;
  fechaFin: string | null;
  horaInicio: string | null;
  horaFin: string | null;
  todoElDia: boolean;
};

/** Google corta la descripción en la tarjeta y deja «Más». */
const CORTE_GOOGLE = 180;

/** «En Google» es una aproximación propia (sin logos de Google), no el formato oficial. */
export function VistaPreviaEvento({ datos, nombreFarmacia }: { datos: DatosVistaPrevia; nombreFarmacia: string }) {
  return (
    <Tabs.Root defaultValue="google" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 text-[13.5px] font-semibold text-[var(--color-ink)]">Vista previa</h3>
        <Tabs.List aria-label="Dónde se ve" className="inline-flex rounded-[var(--radius-sm)] bg-[var(--color-surface-sunken)] p-0.5">
          {[
            ['google', 'En Google'],
            ['web', 'En la web'],
          ].map(([v, t]) => (
            <Tabs.Trigger
              key={v}
              value={v}
              className="min-h-11 sm:min-h-8 rounded-[var(--radius-xs)] px-3 text-[13px] font-medium text-[var(--color-muted)] data-[state=active]:bg-[var(--color-surface)] data-[state=active]:text-[var(--color-ink)] data-[state=active]:shadow-sm"
            >
              {t}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
      </div>
      <Tabs.Content value="google">
        <TarjetaGoogle datos={datos} nombreFarmacia={nombreFarmacia} />
        <p className="m-0 mt-2 text-[12.5px] leading-[1.5] text-[var(--color-muted)]">
          Aproximación: Google decide el diseño final y puede variar entre Maps, el buscador y el móvil.
        </p>
      </Tabs.Content>
      <Tabs.Content value="web">
        <TarjetaWeb datos={datos} />
        <p className="m-0 mt-2 text-[12.5px] leading-[1.5] text-[var(--color-muted)]">
          Así aparece en «Próximos eventos» de la web mientras el evento no haya terminado.
        </p>
      </Tabs.Content>
    </Tabs.Root>
  );
}

function TarjetaGoogle({ datos, nombreFarmacia }: { datos: DatosVistaPrevia; nombreFarmacia: string }) {
  const desc = datos.descripcion.trim();
  const cortada = desc.length > CORTE_GOOGLE ? `${desc.slice(0, CORTE_GOOGLE).trimEnd()}…` : desc;
  return (
    <article
      aria-label="Vista previa en Google"
      className="overflow-hidden rounded-[12px] border border-[#dadce0] bg-white font-[Arial,Helvetica,sans-serif] text-[#202124]"
    >
      <div className="flex items-center gap-2 px-4 pt-3 pb-2">
        <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-full bg-[#e8f0fe] text-[13px] font-bold text-[#1a73e8]">
          {nombreFarmacia.trim().charAt(0).toUpperCase() || 'F'}
        </span>
        <div className="min-w-0">
          <p className="m-0 truncate text-[13px] font-medium">{nombreFarmacia}</p>
          <p className="m-0 text-[12px] text-[#5f6368]">Evento</p>
        </div>
      </div>
      {datos.imagenUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={datos.imagenUrl} alt="" className="aspect-[4/3] w-full object-cover" />
      ) : (
        <div aria-hidden className="flex aspect-[4/3] w-full items-center justify-center bg-[#f1f3f4] text-[#80868b]">
          <NavIcon name="Image" size={32} />
        </div>
      )}
      <div className="px-4 py-3">
        <p className={cn('m-0 text-[16px] font-medium leading-[1.35]', !datos.titulo.trim() && 'text-[#70757a]')}>
          {datos.titulo.trim() || 'Título del evento'}
        </p>
        <p className="m-0 mt-1 text-[13px] text-[#5f6368]">{textoFechas(datos)}</p>
        {cortada && (
          <p className="m-0 mt-2 whitespace-pre-line text-[13.5px] leading-[1.45]">
            {cortada}
            {desc.length > CORTE_GOOGLE && <span className="text-[#1a73e8]"> Más</span>}
          </p>
        )}
        {datos.botonTipo && (
          <p className="m-0 mt-3 text-[14px] font-medium text-[#1a73e8]">{BOTON_LABEL[datos.botonTipo]}</p>
        )}
      </div>
    </article>
  );
}

/** Mismos tamaños, colores y radios que `apps/torrents/src/components/Eventos.astro`. */
function TarjetaWeb({ datos }: { datos: DatosVistaPrevia }) {
  const dm = diaYMes(datos.fechaInicio);
  return (
    <div className="rounded-[16px] bg-[#f5f9fd] p-4">
      <article
        aria-label="Vista previa en la web"
        className="overflow-hidden rounded-[16px] border border-[#dfe6ee] bg-white shadow-[0_8px_24px_-8px_rgb(18_101_181/0.15)]"
      >
        <div className="relative">
          {datos.imagenUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={datos.imagenUrl} alt="" className="aspect-[16/9] w-full object-cover" />
          ) : (
            <div aria-hidden className="aspect-[16/9] w-full bg-gradient-to-br from-[#1265b5] to-[#36a0da]" />
          )}
          {dm && (
            <span className="absolute left-3 top-3 flex min-w-14 flex-col items-center rounded-[12px] bg-white px-2 py-1.5 text-[#1265b5] shadow-sm">
              <span className="text-[22px] font-bold leading-none">{dm.dia}</span>
              <span className="text-[11px] font-semibold uppercase tracking-wide">{dm.mes}</span>
            </span>
          )}
        </div>
        <div className="p-4">
          <p className={cn('m-0 text-[18px] font-bold leading-[1.3] text-[#1b2a3a]', !datos.titulo.trim() && 'text-[#667585]')}>
            {datos.titulo.trim() || 'Título del evento'}
          </p>
          <p className="m-0 mt-1 text-[13.5px] font-medium text-[#1265b5]">{textoFechas(datos)}</p>
          {datos.descripcion.trim() && (
            <p className="m-0 mt-2 line-clamp-3 whitespace-pre-line text-[14px] leading-[1.55] text-[#5a6878]">{datos.descripcion.trim()}</p>
          )}
          {datos.botonTipo && (
            <span className="mt-3 inline-flex rounded-full bg-[#1265b5] px-4 py-2 text-[13.5px] font-semibold text-white">
              {BOTON_LABEL[datos.botonTipo]}
            </span>
          )}
        </div>
      </article>
    </div>
  );
}

'use client';

import * as Tabs from '@radix-ui/react-tabs';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { fechaLarga } from '@/core/eventos/domain';
import { Button } from '@/shared/components/atoms/Button';
import { NavIcon } from '@/shared/components/atoms/NavIcon';
import { Select } from '@/shared/components/atoms/Select';
import { ConfirmDialog } from '@/shared/components/molecules/ConfirmDialog';
import { Modal } from '@/shared/components/molecules/Modal';
import { ANCHO_PAGINA, PageHeader } from '@/shared/components/molecules/PageHeader';
import { cn } from '@/shared/lib/cn';
import {
  accionEventoAction,
  activarFijoAction,
  aplicarFijoAction,
  eliminarFijoAction,
  historialEventoAction,
  refrescarEstadosAction,
} from '../../../actions/eventosActions';
import type { PantallaEventos } from '../../../data/eventosData';
import { EventoDialog, type Inicial } from '../../components/EventoDialog';
import { pestanaDe, type EventoVista, type FijoVista, type Pestana, type ResultadoAccion } from '../../lib/vista';
import { AjustesFarmacia } from './AjustesFarmacia';
import { EventosTabla, type AccionFila } from './EventosTabla';
import { FijosTabla, type AccionFijo } from './FijosTabla';

const ACCION_TEXTO: Record<string, string> = {
  creado: 'Creado',
  editado: 'Editado',
  programado: 'Programado',
  enviado: 'Enviado a Google',
  reenviado: 'Cambios enviados a Google',
  aceptado: 'Google lo ha publicado',
  rechazado: 'Google lo ha rechazado',
  en_revision: 'Google lo está revisando',
  error: 'Error al enviar',
  a_borrador: 'Vuelto a borrador',
  eliminado: 'Eliminado',
  eliminado_en_google: 'Alguien lo eliminó en Google',
  terminado: 'Terminado',
  no_publicado: 'No se publicó',
  creado_de_fijo: 'Creado por el evento fijo',
};

const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function EventosView({ datos, esAdmin }: { datos: PantallaEventos; esAdmin: boolean }) {
  const router = useRouter();
  const [pendiente, startTransition] = useTransition();
  const [pestana, setPestana] = useState<Pestana>('proximos');
  const [dialogo, setDialogo] = useState<{ inicial: Inicial; clave: number } | null>(null);
  const [borrar, setBorrar] = useState<EventoVista | null>(null);
  const [despublicar, setDespublicar] = useState<EventoVista | null>(null);
  const [borrarFijo, setBorrarFijo] = useState<FijoVista | null>(null);
  const [aplicar, setAplicar] = useState<string | null>(null);
  const [historial, setHistorial] = useState<{ titulo: string; filas: Awaited<ReturnType<typeof historialEventoAction>> } | null>(null);

  const farmacia = datos.farmacias.find((f) => f.id === datos.farmaciaId) ?? null;

  const grupos = useMemo(() => {
    const g: Record<Exclude<Pestana, 'fijos'>, EventoVista[]> = { proximos: [], borradores: [], pasados: [] };
    for (const e of datos.eventos) g[pestanaDe(e)].push(e);
    g.pasados.sort((a, b) => (b.fechaInicio ?? '').localeCompare(a.fechaInicio ?? ''));
    return g;
  }, [datos.eventos]);

  const enRevision = datos.eventos.filter((e) => e.estado === 'EN_REVISION' || e.estado === 'ENVIANDO').map((e) => e.id);
  const claveRevision = enRevision.join(',');
  useEffect(() => {
    if (!claveRevision) return;
    const t = setInterval(async () => {
      const r = await refrescarEstadosAction(claveRevision.split(','));
      if (r.some((e) => e.estado !== 'EN_REVISION' && e.estado !== 'ENVIANDO')) router.refresh();
    }, 30_000);
    return () => clearInterval(t);
  }, [claveRevision, router]);

  function avisar(r: ResultadoAccion<unknown>, ok: string) {
    if (r.ok) toast.success(ok);
    else toast.error(r.problemas?.[0]?.mensaje ?? r.error ?? 'No se ha podido hacer.');
    router.refresh();
  }

  function abrir(inicial: Inicial) {
    setDialogo({ inicial, clave: Date.now() });
  }

  function onAccion(e: EventoVista, a: AccionFila) {
    if (a === 'editar') return abrir({ tipo: 'evento', evento: e });
    if (a === 'eliminar') return setBorrar(e);
    if (a === 'aBorrador' && e.googlePostName) return setDespublicar(e);
    if (a === 'historial') {
      void historialEventoAction(e.id).then((filas) => setHistorial({ titulo: e.titulo || 'Evento', filas }));
      return;
    }
    startTransition(async () => {
      const r = await accionEventoAction(e.id, a);
      const textos: Record<string, string> = {
        publicar: 'Enviado a Google.',
        reintentar: 'Enviado a Google.',
        aBorrador: 'Ha vuelto a borrador.',
        duplicar: 'Duplicado como borrador. Ponle fechas para publicarlo.',
      };
      if (r.ok && r.data && r.data.estado === 'ERROR') toast.error(r.data.error ?? 'No se ha podido publicar.');
      else avisar(r, textos[a]);
      if (r.ok && a === 'duplicar') setPestana('borradores');
      router.refresh();
    });
  }

  function onAccionFijo(f: FijoVista, a: AccionFijo) {
    if (a === 'editar') return abrir({ tipo: 'fijo', fijo: f });
    if (a === 'eliminar') return setBorrarFijo(f);
    startTransition(async () => {
      const r = await activarFijoAction(f.id, a === 'activar');
      avisar(
        r,
        a === 'activar'
          ? r.ok && r.data?.creados
            ? 'Activado. Ya se ha creado el de este año.'
            : `Activado. El próximo será el ${fechaLarga(f.proxima.fechaInicio)}.`
          : 'Pausado: no se crearán más hasta que lo actives.',
      );
    });
  }

  const pestanas: { valor: Pestana; texto: string; corto?: string; n: number }[] = [
    { valor: 'proximos', texto: 'Próximos', n: grupos.proximos.length },
    { valor: 'borradores', texto: 'Borradores', n: grupos.borradores.length },
    { valor: 'fijos', texto: 'Fijos cada año', corto: 'Fijos', n: datos.fijos.length },
    { valor: 'pasados', texto: 'Pasados', n: grupos.pasados.length },
  ];

  return (
    <div className={cn(ANCHO_PAGINA, 'py-6')}>
      <PageHeader
        titulo="Eventos"
        descripcion="Anuncia talleres, jornadas o campañas en Google Maps y en la web de la farmacia."
        accion={
          farmacia && (
            <Button variant="accent" onClick={() => abrir({ tipo: 'evento' })}>
              <NavIcon name="Plus" size={16} />
              Nuevo evento
            </Button>
          )
        }
      />

      {datos.farmacias.length > 1 && (
        <div className="mb-4 flex max-w-sm flex-col gap-1.5">
          <label htmlFor="eventos-farmacia" className="label">
            Farmacia
          </label>
          <Select
            id="eventos-farmacia"
            options={datos.farmacias.map((f) => ({ value: f.id, label: f.nombre, description: f.conFicha ? undefined : 'Sin ficha de Google' }))}
            value={datos.farmaciaId ?? ''}
            onValueChange={(v) => router.push(`/eventos?farmacia=${v}`)}
          />
        </div>
      )}

      <div className="mb-4 flex flex-col gap-2">
        {esAdmin && !datos.googleListo && (
          <p className="m-0 rounded-[var(--radius-sm)] bg-[var(--color-red-soft)] px-3 py-2 text-[13.5px] text-[var(--color-red-ink)]">
            Falta la llave de Google en el servidor (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN): no se puede publicar.
          </p>
        )}
        {esAdmin && datos.ultimoProceso && (
          <p className="m-0 text-[12.5px] text-[var(--color-muted)]">
            Proceso automático: última pasada {fechaHora(datos.ultimoProceso.inicio)} · {datos.ultimoProceso.publicados} publicados ·{' '}
            {datos.ultimoProceso.creadosDeFijos} creados de fijos
            {datos.ultimoProceso.errores ? ` · ${datos.ultimoProceso.errores} con error` : ''}
          </p>
        )}
      </div>

      {!farmacia ? (
        <p className="m-0 text-[14.5px] text-[var(--color-muted)]">No tienes ninguna farmacia asignada.</p>
      ) : (
        <>
        <AjustesFarmacia key={farmacia.id} farmacia={farmacia} esAdmin={esAdmin} />
        <ComoFunciona />
        <Tabs.Root value={pestana} onValueChange={(v) => setPestana(v as Pestana)}>
          <Tabs.List aria-label="Eventos" className="mb-4 flex gap-1 overflow-x-auto border-b border-[var(--color-hairline)]">
            {pestanas.map((p) => (
              <Tabs.Trigger
                key={p.valor}
                value={p.valor}
                className="-mb-px min-h-11 shrink-0 border-b-2 border-transparent px-2 sm:px-3 text-[14px] font-medium text-[var(--color-muted)] hover:text-[var(--color-ink)] data-[state=active]:border-[var(--color-accent)] data-[state=active]:text-[var(--color-ink)]"
              >
                {p.corto ? (
                  <>
                    <span className="sm:hidden">{p.corto}</span>
                    <span className="hidden sm:inline">{p.texto}</span>
                  </>
                ) : (
                  p.texto
                )}
                <span className="ml-1.5 tabular-nums text-[12.5px] text-[var(--color-muted)]">{p.n}</span>
              </Tabs.Trigger>
            ))}
          </Tabs.List>
          <div aria-busy={pendiente || undefined}>
            <Tabs.Content value="proximos">
              <EventosTabla
                eventos={grupos.proximos}
                vacio="No hay eventos próximos. Pulsa «Nuevo evento» para crear el primero."
                onAccion={onAccion}
                fechasPasadas={() => false}
              />
            </Tabs.Content>
            <Tabs.Content value="borradores">
              <EventosTabla
                eventos={grupos.borradores}
                vacio="No hay borradores. Si guardas un evento «como borrador», queda aquí sin publicarse hasta que lo publiques."
                onAccion={onAccion}
                fechasPasadas={(e) => !!e.fechaInicio && pestanaDe({ ...e, estado: 'PUBLICADO' }) === 'pasados'}
              />
            </Tabs.Content>
            <Tabs.Content value="fijos">
              <FijosTabla fijos={datos.fijos} onAccion={onAccionFijo} />
            </Tabs.Content>
            <Tabs.Content value="pasados">
              <EventosTabla eventos={grupos.pasados} vacio="Aún no hay eventos pasados." onAccion={onAccion} fechasPasadas={() => false} />
            </Tabs.Content>
          </div>
        </Tabs.Root>
        </>
      )}

      {dialogo && farmacia && (
        <EventoDialog
          key={dialogo.clave}
          open
          onOpenChange={(v) => !v && setDialogo(null)}
          farmacia={farmacia}
          inicial={dialogo.inicial}
          onGuardado={(mensaje, avisos) => {
            const editandoFijo = dialogo.inicial.tipo === 'fijo' ? dialogo.inicial.fijo : undefined;
            setDialogo(null);
            toast.success(mensaje);
            for (const a of avisos ?? []) toast.warning(a);
            if (editandoFijo?.edicionActual && ['PROGRAMADO', 'BORRADOR', 'ERROR', 'PUBLICADO', 'RECHAZADO'].includes(editandoFijo.edicionActual.estado)) {
              setAplicar(editandoFijo.id);
            }
            router.refresh();
          }}
        />
      )}

      <ConfirmDialog
        open={!!borrar}
        onOpenChange={(v) => !v && setBorrar(null)}
        title={borrar?.googlePostName && borrar.estado !== 'TERMINADO' ? '¿Eliminar de Google?' : '¿Eliminar el evento?'}
        description={
          borrar?.googlePostName && borrar.estado !== 'TERMINADO'
            ? 'Se quitará de la ficha de Google Maps y de la web. Quedará en «Pasados» como eliminado.'
            : 'No estaba en Google. Se borrará y no se puede deshacer.'
        }
        confirmLabel="Eliminar"
        variant="danger"
        onConfirm={() => {
          const e = borrar!;
          startTransition(async () => avisar(await accionEventoAction(e.id, 'eliminar'), 'Evento eliminado.'));
        }}
      />

      <ConfirmDialog
        open={!!despublicar}
        onOpenChange={(v) => !v && setDespublicar(null)}
        title="¿Quitar de Google y pasar a borrador?"
        description="Dejará de verse en Google Maps y en la web. Queda en «Borradores» para corregirlo y volver a publicarlo; al publicarlo otra vez, Google lo revisa de nuevo."
        confirmLabel="Quitar de Google"
        variant="danger"
        onConfirm={() => {
          const e = despublicar!;
          startTransition(async () => {
            const r = await accionEventoAction(e.id, 'aBorrador');
            avisar(r, 'Quitado de Google. Está en «Borradores».');
            if (r.ok) setPestana('borradores');
          });
        }}
      />

      <Modal
        open={!!borrarFijo}
        onOpenChange={(v) => !v && setBorrarFijo(null)}
        title="¿Eliminar el evento fijo?"
        description="No se crearán más cada año. Los de años anteriores quedan en «Pasados»."
        maxWidth="sm"
        footer={
          <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setBorrarFijo(null)}>
              Cancelar
            </Button>
            {borrarFijo?.edicionActual && (
              <Button
                variant="danger"
                onClick={() => {
                  const f = borrarFijo;
                  setBorrarFijo(null);
                  startTransition(async () => avisar(await eliminarFijoAction(f.id, true), 'Eliminados el evento fijo y el de este año.'));
                }}
              >
                Eliminar también el de este año
              </Button>
            )}
            <Button
              variant="danger"
              onClick={() => {
                const f = borrarFijo!;
                setBorrarFijo(null);
                startTransition(async () => avisar(await eliminarFijoAction(f.id, false), 'Evento fijo eliminado.'));
              }}
            >
              {borrarFijo?.edicionActual ? 'Eliminar y mantener el de este año' : 'Eliminar'}
            </Button>
          </div>
        }
      >
        {borrarFijo?.edicionActual && (
          <p className="m-0 text-[14px] text-[var(--color-ink-2)]">El de este año ya está creado. ¿Qué hacemos con él?</p>
        )}
      </Modal>

      <ConfirmDialog
        open={!!aplicar}
        onOpenChange={(v) => !v && setAplicar(null)}
        title="¿Cambiar también el de este año?"
        description="Los cambios valen para los próximos años. El evento de este año ya está creado: ¿le aplicamos también los cambios?"
        confirmLabel="Sí, aplicarlos"
        cancelLabel="No, solo los próximos"
        variant="accent"
        onConfirm={() => {
          const id = aplicar!;
          startTransition(async () => avisar(await aplicarFijoAction(id), 'Cambios aplicados también al de este año.'));
        }}
      />

      <Modal open={!!historial} onOpenChange={(v) => !v && setHistorial(null)} title={`Historial · ${historial?.titulo ?? ''}`} maxWidth="sm">
        {historial && historial.filas.length === 0 && <p className="m-0 text-[14px] text-[var(--color-muted)]">Sin movimientos.</p>}
        <ol className="m-0 flex list-none flex-col gap-2 p-0">
          {historial?.filas.map((h, i) => (
            <li key={i} className="text-[14px]">
              <span className="font-medium text-[var(--color-ink)]">{ACCION_TEXTO[h.accion] ?? h.accion}</span>
              <span className="text-[var(--color-muted)]"> · {fechaHora(h.createdAt)} · {h.quien ?? 'Automático'}</span>
              {h.detalle && <span className="block text-[13px] text-[var(--color-muted)]">{h.detalle}</span>}
            </li>
          ))}
        </ol>
      </Modal>
    </div>
  );
}

function ComoFunciona() {
  return (
    <details className="group/det mb-4 text-[13.5px] text-[var(--color-ink-2)]">
      <summary className="-mx-2 inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-md px-2 font-medium text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] sm:min-h-8 [&::-webkit-details-marker]:hidden">
        <NavIcon name="CaretRight" size={14} className="shrink-0 transition-transform group-open/det:rotate-90 motion-reduce:transition-none" />
        ¿Cómo funciona?
      </summary>
      <ol className="m-0 mt-2 flex max-w-2xl list-decimal flex-col gap-1.5 rounded-lg bg-[var(--color-surface-2)] py-3 pl-8 pr-4">
        <li>
          Pulsa <strong className="font-semibold">Nuevo evento</strong>, escribe el título y elige el día.
        </li>
        <li>
          Decide cuándo sale: <strong className="font-semibold">ahora</strong> o <strong className="font-semibold">un día concreto</strong>{' '}
          (por ejemplo, dos semanas antes). Hasta entonces queda en «Próximos» como programado.
        </li>
        <li>Google lo revisa en unos minutos y aparece en la ficha de Google Maps y en la web.</li>
        <li>Cuando el evento termina, desaparece solo y pasa a «Pasados». No tienes que hacer nada.</li>
        <li>
          ¿Se repite todos los años (por ejemplo, el Día de la Madre)? Marca <strong className="font-semibold">Repetir cada año</strong>{' '}
          y se creará solo cada año, en «Fijos cada año».
        </li>
      </ol>
    </details>
  );
}

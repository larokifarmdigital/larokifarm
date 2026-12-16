'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/shared/components/atoms/Button';
import { Chip } from '@/shared/components/atoms/Chip';
import { NavIcon } from '@/shared/components/atoms/NavIcon';
import type { Progreso } from '@/core/legalidad/domain';
import { reintentarErroresAction } from '../../../actions/legalidadActions';
import { useDescargaExcel } from '../DescargarExcel';
import {
  ESTADO_REVISION_LABEL,
  ESTADO_REVISION_TONO,
  estadoRevision,
  hechas,
  numero,
  fraseSinResolver,
  type EstadoRevision,
} from '../../lib/revision';

/** Otros componentes (p. ej. «Buscar con otra palabra») piden seguir comprobando con este evento. */
export const EVENTO_COMPROBAR = 'legalidad:comprobar';
/** Al subir el Excel se llega con `?comprobar=1`: empieza sola. */
export const PARAM_COMPROBAR = 'comprobar';
/** Mientras se comprueba, la pantalla se repinta cada poco para ver avanzar las celdas una a una. */
const REFRESCO_MS = 2500;
const MAX_TANDAS = 200;

// Marca de «esta pestaña estaba comprobando»: si se recarga (F5), sigue sola.
const claveSeguir = (id: string) => `legalidad:seguir:${id}`;
function marcarSeguir(id: string, si: boolean) {
  try {
    if (si) sessionStorage.setItem(claveSeguir(id), '1');
    else sessionStorage.removeItem(claveSeguir(id));
  } catch {
    // sin almacenamiento: tras recargar se continúa a mano
  }
}
function debeSeguir(id: string): boolean {
  try {
    return sessionStorage.getItem(claveSeguir(id)) === '1';
  } catch {
    return false;
  }
}

/** Sin consultas hechas todavía, una barra que se mueve (no un 0 % quieto). */
function Barra({ hechos, total, trabajando }: { hechos: number; total: number; trabajando: boolean }) {
  const indeterminada = trabajando && hechos === 0;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={indeterminada ? undefined : hechos}
      aria-valuetext={indeterminada ? 'Empezando' : `${numero(hechos)} de ${numero(total)} consultas`}
      aria-label="Progreso de la comprobación"
      className="relative h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-surface-sunken)]"
    >
      {indeterminada ? (
        <div className="barra-indeterminada absolute inset-y-0 w-1/3 rounded-full bg-[var(--color-accent)]" />
      ) : (
        <div
          className="h-full rounded-full bg-[var(--color-accent)] transition-[width] duration-500"
          style={{ width: `${total ? Math.max(hechos ? 3 : 0, Math.round((hechos / total) * 100)) : 0}%` }}
        />
      )}
    </div>
  );
}

/**
 * Tarjeta «Comprobación»: estado y TODAS sus acciones (comprobar, pausar,
 * continuar, descargar). Mientras se comprueba en esta pestaña, pide tandas de
 * ~20 s al servidor una detrás de otra y enseña un aviso fijo arriba.
 */
export function TarjetaComprobacion({
  revisionId,
  progreso,
  enMarcha,
  consultando,
}: {
  revisionId: string;
  progreso: Progreso;
  enMarcha: boolean;
  /** Proveedor que se está consultando ahora mismo (si hay alguno). */
  consultando: string | null;
}) {
  const router = useRouter();
  const [aqui, setAqui] = useState(false);
  const [pausando, setPausando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, start] = useTransition();
  const parar = useRef(false);
  const corriendo = useRef(false);

  const estado: EstadoRevision = aqui ? 'comprobando' : estadoRevision({ progreso, enMarcha });
  const enOtraPestana = estado === 'comprobando' && !aqui;
  const hechos = hechas(progreso);

  const comprobar = useCallback(async () => {
    if (corriendo.current) return;
    corriendo.current = true;
    parar.current = false;
    marcarSeguir(revisionId, true);
    setAqui(true);
    setPausando(false);
    setError(null);
    try {
      for (let i = 0; i < MAX_TANDAS && !parar.current; i++) {
        const res = await fetch(`/api/legalidad/revisiones/${revisionId}/tanda`, { method: 'POST' });
        const body = (await res.json().catch(() => ({}))) as Partial<Progreso & { procesadas: number; error: string }>;
        if (!res.ok) throw new Error(body.error ?? `Error ${res.status}`);
        router.refresh();
        if (body.pendientes === 0 || body.procesadas === 0) break;
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      // Pausa, error o fin: al recargar ya no sigue sola. Si se recarga A MITAD, este
      // bloque no llega a ejecutarse y la marca sigue puesta → continúa al volver.
      marcarSeguir(revisionId, false);
      corriendo.current = false;
      setAqui(false);
      setPausando(false);
      router.refresh();
    }
  }, [revisionId, router]);

  // Empieza sola al llegar desde «Subir y comprobar» o tras recargar a mitad.
  useEffect(() => {
    const url = new URL(window.location.href);
    const recienSubida = url.searchParams.get(PARAM_COMPROBAR) === '1';
    if (recienSubida) {
      url.searchParams.delete(PARAM_COMPROBAR);
      window.history.replaceState(null, '', url.pathname + url.search);
    }
    if (progreso.pendientes === 0 || !(recienSubida || debeSeguir(revisionId))) return;
    const t = window.setTimeout(() => void comprobar(), 0);
    return () => window.clearTimeout(t);
    // Solo al montar: después lo gobiernan los botones.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const seguir = () => void comprobar();
    window.addEventListener(EVENTO_COMPROBAR, seguir);
    return () => window.removeEventListener(EVENTO_COMPROBAR, seguir);
  }, [comprobar]);

  // Repintar mientras se comprueba (aquí o en otra pestaña): las celdas avanzan una a una.
  useEffect(() => {
    if (estado !== 'comprobando') return;
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh();
    }, REFRESCO_MS);
    return () => window.clearInterval(t);
  }, [estado, router]);

  // Cerrar o salir a mitad: el navegador pregunta antes.
  useEffect(() => {
    if (!aqui) return;
    const avisar = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [aqui]);

  // Aviso al terminar, solo si se ha visto comprobar en esta pantalla.
  const anterior = useRef(estado);
  useEffect(() => {
    const antes = anterior.current;
    anterior.current = estado;
    if (estado === 'terminada' && antes === 'comprobando') {
      toast.success('Comprobación terminada', { id: `fin-${revisionId}`, description: 'Revisa las celdas en amarillo y descarga el Excel.' });
    }
  }, [estado, revisionId]);

  function reintentarErrores() {
    start(async () => {
      const r = await reintentarErroresAction(revisionId);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      void comprobar();
    });
  }

  const { descargar: pedirDescarga, dialogo: avisoDescarga, pendiente: sinRevisar } = useDescargaExcel(revisionId, progreso);
  const descargar = (principal: boolean) => (
    <Button type="button" variant={principal ? 'accent' : 'secondary'} className="w-full sm:w-auto" onClick={pedirDescarga}>
      <NavIcon name="DownloadSimple" size={16} />
      Descargar Excel relleno
    </Button>
  );

  const errores = progreso.porEstado.ERROR ?? 0;

  return (
    <>
      {aqui && (
        <div className="sticky top-[4.5rem] z-20 flex items-start gap-3 rounded-lg border border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-4 py-3 shadow-[0_4px_12px_rgba(11,24,41,0.08)]">
          <NavIcon name="ArrowsClockwise" size={18} className="mt-0.5 shrink-0 animate-spin text-[var(--color-accent)] motion-reduce:animate-none" />
          <div className="min-w-0 flex-1 text-[14px] leading-[1.5] text-[var(--color-ink)]">
            <p role="status" className="m-0 font-semibold">
              {pausando ? 'Pausando… (termina la consulta en curso)' : 'Comprobando en los registros oficiales…'}
            </p>
            <p className="m-0 tabular-nums text-[var(--color-ink-2)]">
              {consultando ? `Ahora: ${consultando} · ` : ''}
              {numero(hechos)} de {numero(progreso.total)} consultas
            </p>
            <p className="m-0 text-[13px] text-[var(--color-ink-2)]">
              No cierres esta pestaña mientras comprueba. Si la recargas, sigue sola; si la cierras, se pausa y podrás continuar. Lo ya comprobado queda guardado.
            </p>
          </div>
        </div>
      )}

      <section className="card p-5 sm:p-6" aria-labelledby="comprobacion-titulo">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="comprobacion-titulo" className="m-0 text-[17px] font-semibold text-[var(--color-ink)]">
            Comprobación
          </h2>
          <Chip tone={ESTADO_REVISION_TONO[estado]}>{ESTADO_REVISION_LABEL[estado]}</Chip>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <Barra hechos={hechos} total={progreso.total} trabajando={estado === 'comprobando'} />
          <p className="m-0 text-[14px] leading-[1.5] text-[var(--color-ink-2)] tabular-nums">
            {numero(hechos)}/{numero(progreso.total)} consultas · {numero(progreso.porEstado.FOUND ?? 0)} encontradas ·{' '}
            {numero(progreso.porEstado.REVIEW ?? 0)} a revisar · {numero(progreso.porEstado.NOT_FOUND ?? 0)} no figuran ·{' '}
            {numero(errores)} errores
          </p>
          {estado === 'sin_empezar' && (
            <p className="m-0 text-[13.5px] text-[var(--color-muted)]">
              Unos 10–15 minutos para ~124 proveedores (una consulta por segundo para no saturar las webs públicas). Se puede pausar y continuar.
            </p>
          )}
          {aqui && (
            <p className="m-0 text-[13.5px] text-[var(--color-muted)]">
              Puedes ir revisando las celdas en amarillo mientras tanto.
            </p>
          )}
          {enOtraPestana && (
            <p className="m-0 text-[13.5px] text-[var(--color-muted)]">Se está comprobando en otra pestaña. Esta se actualiza sola.</p>
          )}
        </div>

        {error && (
          <p role="alert" className="m-0 mt-3 rounded-md bg-[var(--color-red-soft)] px-3 py-2 text-[13.5px] text-[var(--color-red-ink)]">
            {error}
          </p>
        )}

        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          {estado === 'sin_empezar' && (
            <Button type="button" variant="accent" className="w-full sm:w-auto" onClick={() => void comprobar()}>
              <NavIcon name="Scales" size={16} />
              Comprobar legalidad
            </Button>
          )}
          {aqui && (
            <Button
              type="button"
              variant="secondary"
              className="w-full sm:w-auto"
              aria-disabled={pausando || undefined}
              onClick={() => {
                parar.current = true;
                setPausando(true);
              }}
            >
              {pausando ? 'Pausando…' : 'Pausar'}
            </Button>
          )}
          {(estado === 'pausada' || enOtraPestana) && (
            <Button type="button" variant={enOtraPestana ? 'secondary' : 'accent'} className="w-full sm:w-auto" onClick={() => void comprobar()}>
              <NavIcon name="ArrowsClockwise" size={16} />
              {enOtraPestana ? 'Continuar aquí' : 'Continuar'}
            </Button>
          )}
          {estado === 'terminada' && descargar(true)}
          {estado === 'terminada' && errores > 0 && (
            <Button type="button" variant="secondary" className="w-full sm:w-auto" aria-disabled={pendiente || undefined} onClick={reintentarErrores}>
              <NavIcon name="ArrowCounterClockwise" size={16} />
              Reintentar los errores
            </Button>
          )}
          {estado !== 'terminada' && hechos > 0 && descargar(false)}
        </div>

        {hechos > 0 && sinRevisar.total > 0 ? (
          <p className="m-0 mt-4 flex items-start gap-2 rounded-md bg-[var(--color-yellow-soft)] px-3 py-2 text-[13.5px] leading-[1.5] text-[var(--color-yellow-ink)]">
            <NavIcon name="Warning" size={16} className="mt-0.5 shrink-0" />
            <span>
              Quedan {fraseSinResolver(sinRevisar)}. Si descargas ahora, esas celdas irán <strong>vacías</strong> en el Excel: solo se escriben las verdes.
            </span>
          </p>
        ) : (
          <p className="m-0 mt-4 text-[13px] leading-[1.5] text-[var(--color-muted)]">
            En el Excel solo se escriben las celdas en verde (encontradas o confirmadas a mano). «No figura» queda vacía.
          </p>
        )}
        {avisoDescarga}
      </section>
    </>
  );
}

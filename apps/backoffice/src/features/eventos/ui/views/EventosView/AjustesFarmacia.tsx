'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/atoms/Button';
import { NavIcon } from '@/shared/components/atoms/NavIcon';
import { Select } from '@/shared/components/atoms/Select';
import { Switch } from '@/shared/components/atoms/Switch';
import { Modal, ModalAcciones } from '@/shared/components/molecules/Modal';
import { enlazarFichaAction, fichasGoogleAction, mostrarEventosWebAction } from '../../../actions/eventosActions';
import type { FarmaciaVista } from '../../lib/vista';

type Ficha = { name: string; titulo: string; direccion: string };

export function AjustesFarmacia({ farmacia, esAdmin }: { farmacia: FarmaciaVista; esAdmin: boolean }) {
  const router = useRouter();
  const [pendiente, start] = useTransition();
  const [mostrar, setMostrar] = useState(farmacia.mostrarEventos);
  const [abierto, setAbierto] = useState(false);
  const [fichas, setFichas] = useState<Ficha[] | null>(null);
  const [errorFichas, setErrorFichas] = useState<string | null>(null);
  const [elegida, setElegida] = useState(farmacia.ficha ?? '');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!esAdmin || !farmacia.ficha) return;
    let vivo = true;
    void fichasGoogleAction().then((r) => {
      if (!vivo) return;
      if (r.ok) setFichas(r.data ?? []);
      else setErrorFichas(r.error ?? 'No se han podido cargar las fichas.');
    });
    return () => {
      vivo = false;
    };
  }, [esAdmin, farmacia.ficha]);

  const enlazada = fichas?.find((f) => f.name === farmacia.ficha);

  function cambiarMostrar(v: boolean) {
    setMostrar(v);
    start(async () => {
      const r = await mostrarEventosWebAction(farmacia.id, v);
      if (!r.ok) {
        setMostrar(!v);
        toast.error(r.error ?? 'No se ha podido cambiar.');
        return;
      }
      toast.success(
        farmacia.webPublicada
          ? v
            ? 'Los eventos saldrán en la web en 1-2 minutos.'
            : 'Los eventos dejarán de salir en la web en 1-2 minutos.'
          : v
            ? 'Los eventos saldrán cuando la web esté publicada.'
            : 'Los eventos no saldrán en la web.',
      );
      router.refresh();
    });
  }

  async function abrirEnlace() {
    setAbierto(true);
    setError(null);
    if (fichas) return;
    setErrorFichas(null);
    const r = await fichasGoogleAction();
    if (r.ok) setFichas(r.data ?? []);
    else setErrorFichas(r.error ?? 'No se han podido cargar las fichas.');
  }

  return (
    <>
      {!farmacia.conFicha && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] bg-[var(--color-yellow-soft)] px-4 py-3 text-[14px] text-[var(--color-yellow-ink)]">
          <p className="m-0 max-w-prose">
            <strong className="font-semibold">{farmacia.nombre} aún no está conectada a su ficha de Google.</strong> Puedes preparar
            eventos como borrador, pero no publicarlos.
            {!esAdmin && ' Avisa al administrador para que la conecte.'}
          </p>
          {esAdmin && (
            <Button type="button" variant="accent" onClick={() => void abrirEnlace()}>
              Enlazar ficha de Google
            </Button>
          )}
        </div>
      )}

      <div className="mb-5 flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--color-hairline)] bg-[var(--color-surface)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Switch
            id="eventos-en-web"
            aria-label="Mostrar los eventos también en la web"
            checked={mostrar}
            disabled={pendiente}
            onCheckedChange={cambiarMostrar}
            aria-describedby="eventos-en-web-ayuda"
          />
          <div className="flex flex-col">
            <label htmlFor="eventos-en-web" className="text-[14.5px] font-medium text-[var(--color-ink)]">
              Mostrar los eventos también en la web
            </label>
            <span id="eventos-en-web-ayuda" className="text-[12.5px] text-[var(--color-muted)]">
              Salen en «Próximos eventos» de la web mientras están publicados en Google.
            </span>
          </div>
        </div>

        {esAdmin && farmacia.conFicha && (
          <p className="m-0 flex flex-wrap items-center gap-x-1.5 text-[13px] text-[var(--color-muted)]">
            <NavIcon name="MapPin" size={14} className="shrink-0" />
            <span>Ficha de Google:</span>
            <span className="font-medium text-[var(--color-ink-2)]">
              {enlazada ? enlazada.titulo || 'enlazada' : errorFichas ? 'enlazada' : 'cargando…'}
            </span>
            <span aria-hidden>·</span>
            <button
              type="button"
              onClick={() => void abrirEnlace()}
              className="min-h-11 font-medium text-[var(--color-accent)] underline-offset-2 hover:underline sm:min-h-6"
              aria-label="Cambiar la ficha de Google enlazada"
            >
              Cambiar
            </button>
          </p>
        )}
      </div>

      {esAdmin && (
        <Modal
          open={abierto}
          onOpenChange={setAbierto}
          title={farmacia.conFicha ? 'Cambiar ficha de Google' : 'Enlazar ficha de Google'}
          description={`Elige la ficha de Google Maps de ${farmacia.nombre}. Sus eventos se publicarán en ella.`}
          maxWidth="sm"
          footer={
            <ModalAcciones
              onCancelar={() => setAbierto(false)}
              textoPrincipal={farmacia.conFicha ? 'Guardar' : 'Enlazar'}
              textoEnviando="Guardando…"
              enviando={pendiente}
              onPrincipal={() => {
                if (!elegida) {
                  setError('Elige una ficha.');
                  return;
                }
                if (elegida === farmacia.ficha) {
                  setAbierto(false);
                  return;
                }
                start(async () => {
                  const r = await enlazarFichaAction(farmacia.id, elegida);
                  if (!r.ok) return setError(r.error ?? 'No se ha podido enlazar.');
                  setAbierto(false);
                  toast.success('Ficha enlazada. Ya se pueden publicar eventos.');
                  router.refresh();
                });
              }}
            />
          }
        >
          {farmacia.conFicha && (
            <p className="m-0 mb-3 text-[13.5px] text-[var(--color-ink-2)]">
              Solo hace falta si te equivocaste de ficha. Los eventos ya publicados se quedan en la ficha anterior.
            </p>
          )}
          {!fichas && !errorFichas && (
            <p className="m-0 text-[14px] text-[var(--color-muted)]" role="status">
              Cargando fichas…
            </p>
          )}
          {fichas && fichas.length === 0 && <p className="m-0 text-[14px] text-[var(--color-muted)]">La cuenta de Google no gestiona ninguna ficha.</p>}
          {fichas && fichas.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="ficha-google" className="label">
                Ficha
              </label>
              <Select
                id="ficha-google"
                options={fichas.map((f) => ({ value: f.name, label: f.titulo || f.name, description: f.direccion || undefined }))}
                value={elegida}
                onValueChange={(v) => {
                  setElegida(v);
                  setError(null);
                }}
                placeholder="Elige una ficha"
                aria-invalid={!!error}
                aria-describedby={error ? 'ficha-google-error' : undefined}
              />
            </div>
          )}
          {(error || errorFichas) && (
            <p id="ficha-google-error" role="alert" className="m-0 mt-2 text-[13px] font-medium text-[var(--color-red-ink)]">
              {error ?? errorFichas}
            </p>
          )}
        </Modal>
      )}
    </>
  );
}

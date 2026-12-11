'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/atoms/Button';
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
  const [elegida, setElegida] = useState('');
  const [error, setError] = useState<string | null>(null);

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
    const r = await fichasGoogleAction();
    if (r.ok) setFichas(r.data ?? []);
    else setError(r.error ?? 'No se han podido cargar las fichas.');
  }

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--color-hairline)] bg-[var(--color-surface)] px-4 py-2">
      <div className="flex items-center gap-2">
        <Switch
          id="eventos-en-web"
          aria-label="Mostrar los eventos en la web"
          checked={mostrar}
          disabled={pendiente}
          onCheckedChange={cambiarMostrar}
          aria-describedby="eventos-en-web-ayuda"
        />
        <label htmlFor="eventos-en-web" className="text-[14.5px] text-[var(--color-ink)]">
          Mostrar los eventos en la web
        </label>
        <span id="eventos-en-web-ayuda" className="sr-only">
          Los eventos publicados en Google salen también en «Próximos eventos» de la web hasta que terminan.
        </span>
      </div>
      {esAdmin && (
        <Button type="button" variant="secondary" onClick={() => void abrirEnlace()}>
          {farmacia.conFicha ? 'Cambiar ficha de Google' : 'Enlazar ficha de Google'}
        </Button>
      )}

      {esAdmin && (
        <Modal
          open={abierto}
          onOpenChange={setAbierto}
          title="Ficha de Google"
          description={`Elige la ficha de Google Maps de ${farmacia.nombre}. Los eventos se publicarán en ella.`}
          maxWidth="sm"
          footer={
            <ModalAcciones
              onCancelar={() => setAbierto(false)}
              textoPrincipal="Enlazar"
              textoEnviando="Enlazando…"
              enviando={pendiente}
              onPrincipal={() => {
                if (!elegida) {
                  setError('Elige una ficha.');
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
          {!fichas && !error && <p className="m-0 text-[14px] text-[var(--color-muted)]" role="status">Cargando fichas…</p>}
          {fichas && fichas.length === 0 && (
            <p className="m-0 text-[14px] text-[var(--color-muted)]">La llave de Google no ve ninguna ficha.</p>
          )}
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
          {error && (
            <p id="ficha-google-error" role="alert" className="m-0 mt-2 text-[13px] font-medium text-[var(--color-red-ink)]">
              {error}
            </p>
          )}
        </Modal>
      )}
    </div>
  );
}

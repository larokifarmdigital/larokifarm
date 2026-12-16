'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';
import { sincronizarResenasAction } from '@/features/farmacias/actions/resenaActions';
import { useFarmaciaEditor } from '@/features/farmacias/ui/context/EditorContext';
import { Button } from '@/shared/components/atoms/Button';
import { NavIcon } from '@/shared/components/atoms/NavIcon';

/** Solo administración: las reseñas se copian solas cada día; esto lo hace al momento. */
export function TraerResenas() {
  const { farmacia, saveNow, ponerResenas } = useFarmaciaEditor();
  const [pendiente, start] = useTransition();

  const traer = () =>
    start(async () => {
      await saveNow();
      const r = await sincronizarResenasAction(farmacia.id);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      if (r.farmacia) ponerResenas(r.farmacia.resenas);
      toast.success(r.mensaje);
    });

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Button type="button" variant="secondary" onClick={traer} disabled={pendiente}>
        <NavIcon name="ArrowsClockwise" size={15} className={pendiente ? 'animate-spin' : undefined} />
        {pendiente ? 'Trayendo reseñas…' : 'Traer reseñas de Google ahora'}
      </Button>
      <p className="m-0 text-[13px] text-[var(--color-muted)]">Se copian solas cada mañana.</p>
    </div>
  );
}

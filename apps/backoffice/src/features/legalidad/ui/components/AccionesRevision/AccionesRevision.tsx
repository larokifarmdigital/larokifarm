'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/shared/components/molecules/ConfirmDialog';
import { RowActionsItem, RowActionsMenu, RowActionsNote, RowActionsSeparator } from '@/shared/components/molecules/RowActionsMenu';
import { eliminarRevisionAction } from '../../../actions/legalidadActions';
import type { Progreso } from '@/core/legalidad/domain';
import { tituloRevision } from '../../lib/revision';
import { useDescargaExcel } from '../DescargarExcel';

/** Menú ⋯ de una revisión (fila de la lista o cabecera del detalle): Descargar Excel · Eliminar. */
export function AccionesRevision({
  revision,
  conExcel,
  comprobando,
  trasEliminar,
}: {
  revision: { id: string; anio: number; progreso: Progreso };
  /** Hay alguna consulta hecha: el Excel ya lleva algo. */
  conExcel: boolean;
  comprobando: boolean;
  trasEliminar: 'lista' | 'refrescar';
}) {
  const router = useRouter();
  const [eliminar, setEliminar] = useState(false);
  const [, start] = useTransition();
  const titulo = tituloRevision(revision.anio);
  const { descargar, dialogo } = useDescargaExcel(revision.id, revision.progreso);

  function borrar() {
    start(async () => {
      const r = await eliminarRevisionAction(revision.id);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success('Revisión eliminada');
      setEliminar(false);
      if (trasEliminar === 'lista') router.push('/legalidad');
      else router.refresh();
    });
  }

  return (
    <>
      <RowActionsMenu label={`Acciones para ${titulo}`}>
        {conExcel && (
          <RowActionsItem icon="DownloadSimple" onSelect={descargar}>
            Descargar Excel relleno
          </RowActionsItem>
        )}
        {conExcel && <RowActionsSeparator />}
        <RowActionsItem icon="Trash" peligro disabled={comprobando} onSelect={() => setEliminar(true)}>
          Eliminar revisión
        </RowActionsItem>
        {comprobando && <RowActionsNote>Pausa la comprobación para poder eliminarla</RowActionsNote>}
      </RowActionsMenu>

      {dialogo}
      <ConfirmDialog
        open={eliminar}
        onOpenChange={setEliminar}
        title={`¿Eliminar «${titulo}»?`}
        description="Se borran la revisión, sus resultados y el Excel subido. Los Excel que ya descargaste no se ven afectados. No se puede deshacer."
        confirmLabel="Eliminar revisión"
        cancelLabel="No eliminar"
        variant="danger"
        onConfirm={borrar}
      />
    </>
  );
}

'use client';

import { useState } from 'react';
import type { Progreso } from '@/core/legalidad/domain';
import { ConfirmDialog } from '@/shared/components/molecules/ConfirmDialog';
import { fraseSinResolver, numero, sinResolver, urlExcel } from '../../lib/revision';

/**
 * Descargar el Excel relleno. Si quedan celdas a revisar, con error o sin
 * comprobar, avisa antes: en el Excel solo se escriben las verdes.
 */
export function useDescargaExcel(revisionId: string, progreso: Progreso) {
  const [aviso, setAviso] = useState(false);
  const pendiente = sinResolver(progreso);
  const bajar = () => window.location.assign(urlExcel(revisionId));

  const descargar = () => (pendiente.total > 0 ? setAviso(true) : bajar());

  const dialogo = (
    <ConfirmDialog
      open={aviso}
      onOpenChange={setAviso}
      title={pendiente.total === 1 ? 'Una celda quedará vacía' : `${numero(pendiente.total)} celdas quedarán vacías`}
      description={
        <>
          <span className="block">
            En el Excel solo se escriben las celdas en verde. Quedan {fraseSinResolver(pendiente)}: si descargas ahora, esas celdas irán en blanco.
          </span>
          <span className="mt-2 block">
            Para verlas, pulsa los números amarillos o rojos del resumen («Cualquiera» las junta todas). Puedes descargar otra vez cuando las revises.
          </span>
        </>
      }
      cancelLabel="Revisar antes"
      confirmLabel="Descargar igual"
      variant="accent"
      onConfirm={bajar}
    />
  );

  return { descargar, dialogo, pendiente };
}

'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/shared/components/atoms/Button';
import { Chip } from '@/shared/components/atoms/Chip';
import { NavIcon } from '@/shared/components/atoms/NavIcon';
import { cn } from '@/shared/lib/cn';
import { fechaFila } from '@/shared/lib/fechasMadrid';
import type { RevisionResumen } from '@/core/legalidad/domain';
import { AccionesRevision } from '../AccionesRevision';
import { NuevaRevisionDialog } from '../NuevaRevisionDialog';
import {
  ESTADO_REVISION_LABEL,
  ESTADO_REVISION_TONO,
  estadoRevision,
  hechas,
  lineaProgreso,
  numero,
  tituloRevision,
} from '../../lib/revision';

/** Botón de la cabecera: abre el modal (también con /legalidad?nueva=1). */
export function NuevaRevisionBoton() {
  const sp = useSearchParams();
  const router = useRouter();
  const [abierto, setAbierto] = useState(sp.get('nueva') === '1');
  useEffect(() => {
    if (sp.get('nueva') === '1') router.replace('/legalidad', { scroll: false });
  }, [sp, router]);
  return (
    <>
      <Button type="button" variant="accent" onClick={() => setAbierto(true)}>
        <NavIcon name="UploadSimple" size={16} />
        Nueva revisión
      </Button>
      <NuevaRevisionDialog open={abierto} onOpenChange={setAbierto} />
    </>
  );
}

function Estado({ r }: { r: RevisionResumen }) {
  const e = estadoRevision(r);
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <Chip tone={ESTADO_REVISION_TONO[e]}>{ESTADO_REVISION_LABEL[e]}</Chip>
      <span className="tabular-nums text-[var(--color-ink-2)]">{lineaProgreso(r.progreso)}</span>
    </span>
  );
}

const ENLACE_FILA = cn(
  'inline-flex min-h-6 items-center font-semibold text-[var(--color-ink)] break-words',
  "after:absolute after:inset-0 after:content-['']",
  'focus-visible:outline-none focus-visible:underline focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-[var(--color-accent)]',
);

export function RevisionesTabla({ revisiones }: { revisiones: RevisionResumen[] }) {
  const router = useRouter();
  const hayActivas = revisiones.some((r) => estadoRevision(r) === 'comprobando');
  useEffect(() => {
    if (!hayActivas) return;
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh();
    }, 3000);
    return () => window.clearInterval(t);
  }, [hayActivas, router]);

  if (revisiones.length === 0) {
    return (
      <div className="card flex flex-col items-center gap-3 px-5 py-12 text-center">
        <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
          <NavIcon name="Scales" size={22} />
        </span>
        <h2 className="m-0 text-[17px] font-bold text-[var(--color-ink)]">Aún no hay ninguna revisión</h2>
        <p className="m-0 max-w-md text-[14.5px] leading-[1.5] text-[var(--color-muted)]">
          Sube el Excel del Apéndice 12-2 y comprobaremos cada proveedor en la AESAN y la AEMPS.
        </p>
        <NuevaRevisionBoton />
      </div>
    );
  }

  const acciones = (r: RevisionResumen) => (
    <AccionesRevision
      revision={r}
      conExcel={hechas(r.progreso) > 0}
      comprobando={estadoRevision(r) === 'comprobando'}
      trasEliminar="refrescar"
    />
  );

  return (
    <>
      <div className="card hidden overflow-hidden p-0 xl:block">
        <table className="w-full text-left text-[14px]">
          <caption className="sr-only">Revisiones del Apéndice 12-2</caption>
          <thead>
            <tr className="border-b border-[var(--color-hairline)] bg-[var(--color-surface-2)] text-[12.5px] text-[var(--color-muted)]">
              <th scope="col" className="px-5 py-2.5 font-semibold">Revisión</th>
              <th scope="col" className="px-3 py-2.5 font-semibold">Estado</th>
              <th scope="col" className="px-3 py-2.5 font-semibold">Subida</th>
              <th scope="col" className="w-14 px-5 py-2.5"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-hairline)]">
            {revisiones.map((r) => (
              <tr key={r.id} className="relative transition-colors hover:bg-[var(--color-surface-2)]">
                <td className="px-5 py-3">
                  <Link href={`/legalidad/${r.id}`} className={ENLACE_FILA}>
                    {tituloRevision(r.anio)}
                  </Link>
                  <span className="block text-[13px] text-[var(--color-muted)]">
                    {numero(r.proveedores)} proveedores · {r.archivo}
                  </span>
                </td>
                <td className="px-3 py-3"><Estado r={r} /></td>
                <td className="relative px-3 py-3 whitespace-nowrap text-[var(--color-ink-2)]">
                  {fechaFila(new Date(r.creadaEn)).corta}
                  {r.autor && <span className="block text-[13px] text-[var(--color-muted)]">{r.autor}</span>}
                </td>
                <td className="relative px-5 py-3 text-right">{acciones(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="card divide-y divide-[var(--color-hairline)] overflow-hidden p-0 xl:hidden">
        {revisiones.map((r) => (
          <li key={r.id} className="relative flex items-start gap-2 px-4 py-3">
            <div className="min-w-0 flex-1">
              <Link
                href={`/legalidad/${r.id}`}
                className="block break-words rounded-xs text-[15px] font-semibold text-[var(--color-ink)] after:absolute after:inset-0 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] focus-visible:underline"
              >
                {tituloRevision(r.anio)}
              </Link>
              <span className="block text-[13px] text-[var(--color-muted)]">
                {numero(r.proveedores)} proveedores · {fechaFila(new Date(r.creadaEn)).corta}
              </span>
              <span className="mt-1.5 block text-[13px]"><Estado r={r} /></span>
            </div>
            <div className="relative shrink-0">{acciones(r)}</div>
          </li>
        ))}
      </ul>
    </>
  );
}

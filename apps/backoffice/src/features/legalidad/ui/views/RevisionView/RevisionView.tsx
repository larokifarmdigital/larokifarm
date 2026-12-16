import Link from 'next/link';
import { notFound } from 'next/navigation';
import { NavIcon } from '@/shared/components/atoms/NavIcon';
import { ANCHO_PAGINA } from '@/shared/components/molecules/PageHeader';
import { cn } from '@/shared/lib/cn';
import { fechaFila } from '@/shared/lib/fechasMadrid';
import { botPlusAutomatico, getLegalidadRepository } from '@/core/legalidad';
import { AccionesRevision } from '../../components/AccionesRevision';
import { ComprobarAMano } from '../../components/ComprobarAMano';
import { TablaProveedores } from '../../components/TablaProveedores';
import { TarjetaComprobacion } from '../../components/TarjetaComprobacion';
import { estadoRevision, hechas, numero, tituloRevision } from '../../lib/revision';

export async function RevisionView({ id }: { id: string }) {
  const r = await getLegalidadRepository().obtener(id);
  if (!r) notFound();
  const consultando =
    r.filas.find((f) => Object.values(f.consultas).some((c) => c?.estado === 'RUNNING'))?.nombre ?? null;

  return (
    <div className={cn(ANCHO_PAGINA, 'max-w-7xl pt-6 pb-10')}>
      <Link href="/legalidad" className="mb-2 inline-flex min-h-11 sm:min-h-8 items-center gap-1.5 text-[14px] font-medium text-[var(--color-ink-2)] hover:text-[var(--color-ink)]">
        <NavIcon name="ArrowLeft" size={15} />
        Legalidad de proveedores
      </Link>
      <header className="mb-5 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="m-0 break-words text-[24px] sm:text-[28px] font-bold tracking-[-0.02em] text-[var(--color-ink)]">{tituloRevision(r.anio)}</h1>
          <p className="m-0 mt-1 text-[15px] leading-[1.5] text-[var(--color-muted)]">
            {`${numero(r.proveedores)} proveedores · subida ${fechaFila(new Date(r.creadaEn)).larga}${r.autor ? ` por ${r.autor}` : ''} · ${r.archivo}`}
          </p>
        </div>
        <div className="shrink-0 pt-1">
          <AccionesRevision
            revision={r}
            conExcel={hechas(r.progreso) > 0}
            comprobando={estadoRevision(r) === 'comprobando'}
            trasEliminar="lista"
          />
        </div>
      </header>

      <div className="flex flex-col gap-4 sm:gap-5">
        <TarjetaComprobacion revisionId={r.id} progreso={r.progreso} enMarcha={r.enMarcha} consultando={consultando} />

        {r.avisos.length > 0 && (
          <details className="group/det card px-5 py-3 sm:px-6 text-[13.5px] text-[var(--color-ink-2)]">
            <summary className="group/des -mx-2 inline-flex min-h-11 sm:min-h-8 cursor-pointer list-none items-center gap-1.5 rounded-md px-2 font-medium text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] [&::-webkit-details-marker]:hidden">
              <NavIcon name="CaretRight" size={14} className="shrink-0 transition-transform group-open/det:rotate-90 motion-reduce:transition-none" />
              {r.avisos.length} avisos al importar
            </summary>
            <ul className="m-0 mt-2 list-disc pl-5 leading-[1.6]">
              {r.avisos.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </details>
        )}

        <ComprobarAMano />

        <TablaProveedores filas={r.filas} botAutomatico={botPlusAutomatico()} />
      </div>
    </div>
  );
}

import { NavIcon } from '@/shared/components/atoms/NavIcon';
import { COLUMNA_REGISTRO, ENLACE_REGISTRO, REGISTROS } from '@/core/legalidad/domain';

/** Enlaces a las webs oficiales para comprobar a mano lo que ha encontrado el módulo. */
export function ComprobarAMano() {
  const enlaces = REGISTROS.flatMap((r) => {
    const e = ENLACE_REGISTRO[r];
    return e ? [{ registro: r, ...e }] : [];
  });
  return (
    <details className="group/det card px-5 py-3 sm:px-6 text-[13.5px] text-[var(--color-ink-2)]">
      <summary className="-mx-2 inline-flex min-h-11 sm:min-h-8 cursor-pointer list-none items-center gap-1.5 rounded-md px-2 font-medium text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] [&::-webkit-details-marker]:hidden">
        <NavIcon name="CaretRight" size={14} className="shrink-0 transition-transform group-open/det:rotate-90 motion-reduce:transition-none" />
        Comprobar a mano en las webs oficiales
      </summary>
      <p className="m-0 mt-2 leading-[1.6]">
        Busca el proveedor por su nombre y compara el número con el de la celda. Al pulsar una celda verás el nombre y el CIF que se encontró en el registro.
      </p>
      <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0">
        {enlaces.map((e) => (
          <li key={e.registro}>
            <a
              href={e.url}
              target="_blank"
              rel="noopener noreferrer"
              className="-mx-2 inline-flex min-h-11 sm:min-h-8 items-center gap-1.5 rounded-md px-2 font-medium text-[var(--color-accent)] underline-offset-2 hover:underline"
            >
              <span className="text-[var(--color-muted)]">Columna {COLUMNA_REGISTRO[e.registro]} ·</span> {e.web}
              <NavIcon name="ArrowSquareOut" size={14} className="shrink-0" />
              <span className="sr-only">(se abre en otra pestaña)</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="m-0 mt-2 leading-[1.6] text-[var(--color-muted)]">
        Mayoristas: sale una fila por almacén; el de Barcelona tiene un número que empieza por P08.
      </p>
    </details>
  );
}

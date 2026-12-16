import { Suspense } from 'react';
import { ANCHO_PAGINA, PageHeader } from '@/shared/components/molecules/PageHeader';
import { cn } from '@/shared/lib/cn';
import { getLegalidadRepository } from '@/core/legalidad';
import { NuevaRevisionBoton, RevisionesTabla } from '../../components/RevisionesTabla';

export async function RevisionesView() {
  const revisiones = await getLegalidadRepository().listar();
  return (
    <div className={cn(ANCHO_PAGINA, 'pt-6 pb-10')}>
      <PageHeader
        titulo="Legalidad de proveedores"
        descripcion="Rellena el Apéndice 12-2: AESAN (Nº RGSEAA en Barcelona), AEMPS (Nº autorización del laboratorio) , Registro AEMPS del mayorista (almacén de Barcelona) y BOT PLUS (el laboratorio aparece en Medicamentos, Parafarmacia o Veterinaria)."
        accion={
          // Sin revisiones, el único botón es el del estado vacío.
          revisiones.length > 0 ? (
            <Suspense>
              <NuevaRevisionBoton />
            </Suspense>
          ) : undefined
        }
      />
      <Suspense>
        <RevisionesTabla revisiones={revisiones} />
      </Suspense>
    </div>
  );
}

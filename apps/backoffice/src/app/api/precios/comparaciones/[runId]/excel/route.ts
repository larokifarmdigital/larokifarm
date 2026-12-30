import { NextResponse } from 'next/server';
import { auth, puedeUsarModulo } from '@/core/auth';
import { excelComparacion, farmaciasConsultadas, getPriceListRepository } from '@/core/precios';
import { ymdMadrid } from '@/shared/lib/fechasMadrid';

export const runtime = 'nodejs';
export const maxDuration = 60;

/** Excel de una comparación: se genera al momento con lo guardado (no caduca). */
export async function GET(_req: Request, { params }: { params: Promise<{ runId: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  if (!(await puedeUsarModulo(session.user.id, 'comparador'))) {
    return NextResponse.json({ error: 'No tienes activado el comparador de precios.' }, { status: 403 });
  }
  const { runId } = await params;
  const repo = getPriceListRepository();
  const run = await repo.ejecucion(runId);
  const lista = run ? await repo.obtener(run.listaId) : null;
  if (!run || !lista) return NextResponse.json({ error: 'Esa comparación ya no existe.' }, { status: 404 });

  const filas = await repo.todosResultados(runId);
  const buf = await excelComparacion(filas, farmaciasConsultadas(filas.flatMap((f) => Object.keys(f.porFarmacia ?? {}))));
  const archivo = `${lista.lista.nombre.replace(/[\\/:*?"<>|]+/g, ' ').trim()} – precios ${ymdMadrid(new Date(run.creadaEn)).split('-').reverse().join('-')}.xlsx`;
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': `attachment; filename="precios.xlsx"; filename*=UTF-8''${encodeURIComponent(archivo)}`,
      'cache-control': 'private, no-store',
    },
  });
}

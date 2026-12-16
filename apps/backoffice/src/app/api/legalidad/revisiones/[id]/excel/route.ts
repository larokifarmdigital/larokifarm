import { NextResponse } from 'next/server';
import { auth, puedeUsarModulo } from '@/core/auth';
import { exportarExcel } from '@/core/legalidad';

export const runtime = 'nodejs';

/** La plantilla original con C, D, E y F escritas (solo las celdas en verde). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  if (!(await puedeUsarModulo(session.user.id, 'legalidad'))) {
    return NextResponse.json({ error: 'No tienes activada la legalidad de proveedores.' }, { status: 403 });
  }
  const { id } = await params;
  const r = await exportarExcel(id);
  if (!r) return NextResponse.json({ error: 'Esta revisión ya no existe.' }, { status: 404 });
  return new Response(new Uint8Array(r.datos), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${r.nombre}"`,
      'Cache-Control': 'no-store',
    },
  });
}

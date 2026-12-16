import { NextResponse } from 'next/server';
import { auth, puedeUsarModulo } from '@/core/auth';
import { procesarTanda } from '@/core/legalidad';

export const runtime = 'nodejs';
// Cada tanda trabaja ~20 s y responde; la pantalla la vuelve a pedir mientras
// queden pendientes. Ruta de API (no server action): las server actions van en
// cola y bloquearían 20 s las correcciones que se hacen mientras tanto.
export const maxDuration = 60;

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  if (!(await puedeUsarModulo(session.user.id, 'legalidad'))) {
    return NextResponse.json({ error: 'No tienes activada la legalidad de proveedores.' }, { status: 403 });
  }
  const { id } = await params;
  try {
    return NextResponse.json(await procesarTanda(id));
  } catch (e) {
    console.error('[legalidad] tanda', e);
    return NextResponse.json({ error: 'No se ha podido seguir comprobando. Pulsa «Continuar» en un momento.' }, { status: 500 });
  }
}

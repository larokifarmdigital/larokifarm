// Protegido con CRON_SECRET (Authorization: Bearer). Lo llama workers/eventos-cron cada 15 min.
// Entre las 06:00 y las 06:59 (hora de Madrid) también sincroniza las reseñas de Google: cuatro
// pasadas al día, sin coste si no hay cambios, para que un fallo puntual no deje el día sin copiar.
import { timingSafeEqual } from 'node:crypto';
import { after, NextResponse } from 'next/server';
import { procesoAutomatico } from '@/core/eventos';
import { getSincronizarResenas } from '@/core/farmacias';
import { horaMadrid } from '@/shared/lib/fechasMadrid';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

function autorizado(req: Request): boolean {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) return false;
  const recibido = Buffer.from(req.headers.get('authorization') ?? '');
  const esperado = Buffer.from(`Bearer ${secreto}`);
  return recibido.length === esperado.length && timingSafeEqual(recibido, esperado);
}

export async function POST(req: Request) {
  if (!autorizado(req)) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  if (horaMadrid(new Date()).startsWith('06:')) {
    after(async () => {
      const resenas = await getSincronizarResenas().todas();
      console.info('[resenas]', JSON.stringify(resenas));
    });
  }
  const r = await procesoAutomatico();
  return NextResponse.json(r);
}

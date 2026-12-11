// Protegido con CRON_SECRET (Authorization: Bearer). Lo llama workers/eventos-cron cada 15 min.
import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { procesoAutomatico } from '@/core/eventos';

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
  const r = await procesoAutomatico();
  return NextResponse.json(r);
}

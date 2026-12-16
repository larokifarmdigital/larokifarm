import 'server-only';
import { createHash } from 'node:crypto';
import { bestReference, decide, tokens } from '../../domain/matching';
import type { LookupResult, RegistryCandidate, RegistrySource, SupplierToCheck } from '../../domain';

/**
 * Columna D · BOT PLUS (CGCOF), con la cuenta de la farmacia (permiso confirmado
 * por el cliente el 16-12-2026). OK = el laboratorio aparece en los buscadores
 * «por laboratorio» de Medicamentos (H), Parafarmacia (P) o Veterinaria (V):
 * muchos proveedores (Dentaid, Weleda, Medela…) solo están en Parafarmacia.
 *
 * API interna de botplusweb.farmaceuticos.com (la que usa su propia web):
 * - POST login/BotplusAuthenticate → { Token, TSTok, Status, Mensaje } (Status 0 = dentro).
 * - Cada petición: Bearer + BP_lapso (segundos desde el login) + BP_verify =
 *   md5(TSTok + BP_lapso). Sin esas cabeceras responde 401.
 * - GET BotPlus2022/GetListaLaboratorios?tipo=H|P|V → [{ Codigo, Valor }].
 * Las tres listas (~2.300 laboratorios) se descargan una vez y se guardan en
 * memoria: comprobar cada proveedor no hace más peticiones.
 */
const API = 'https://botplusweb.farmaceuticos.com/api/botplusapi/';
const SECCIONES = { H: 'Medicamentos', P: 'Parafarmacia', V: 'Veterinaria' } as const;
type Seccion = keyof typeof SECCIONES;
const LISTAS_VALIDAS_MS = 30 * 60_000;
const SESION_VALIDA_MS = 20 * 60_000;
const TIMEOUT_MS = 20_000;

export function botPlusConfigurado(): boolean {
  return !!(process.env.BOTPLUS_USUARIO && process.env.BOTPLUS_CLAVE);
}

interface Sesion {
  token: string;
  tsTok: number;
  tsSys: number;
}
let sesion: Sesion | null = null;
let laboratorios: { lista: RegistryCandidate[]; en: number } | null = null;

const ahoraS = () => Math.floor(Date.now() / 1000);

async function entrar(): Promise<Sesion> {
  const usuario = process.env.BOTPLUS_USUARIO;
  const clave = process.env.BOTPLUS_CLAVE;
  if (!usuario || !clave) throw new Error('Falta configurar BOT PLUS (BOTPLUS_USUARIO y BOTPLUS_CLAVE)');
  const res = await fetch(API + 'login/BotplusAuthenticate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ Username: usuario, Password: clave, FuerzaBruta: false, MantenerAbierta: false }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`BOT PLUS no responde (HTTP ${res.status})`);
  const j = (await res.json()) as { Token?: string; TSTok?: number; Status?: number | string; Mensaje?: string };
  if (String(j.Status) !== '0' || !j.Token || typeof j.TSTok !== 'number') {
    throw new Error(`BOT PLUS no deja entrar: ${j.Mensaje || 'usuario o contraseña incorrectos'}`);
  }
  return { token: j.Token, tsTok: j.TSTok, tsSys: ahoraS() };
}

function cabeceras(s: Sesion): Record<string, string> {
  const lapso = ahoraS() - s.tsSys;
  return {
    Authorization: `Bearer ${s.token}`,
    BP_lapso: String(lapso),
    BP_verify: createHash('md5').update(String(s.tsTok + lapso)).digest('hex'),
  };
}

async function pedir<T>(ruta: string): Promise<T> {
  for (let intento = 0; intento < 2; intento++) {
    if (!sesion || ahoraS() - sesion.tsSys > SESION_VALIDA_MS / 1000) sesion = await entrar();
    const res = await fetch(API + ruta, { headers: cabeceras(sesion), signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.status === 401) {
      sesion = null; // sesión caducada: se entra otra vez
      continue;
    }
    if (!res.ok) throw new Error(`BOT PLUS respondió HTTP ${res.status}`);
    return (await res.json()) as T;
  }
  throw new Error('BOT PLUS no acepta la sesión');
}

/** Todos los laboratorios, una fila por nombre con sus secciones («Medicamentos · Parafarmacia»). */
async function todosLosLaboratorios(): Promise<RegistryCandidate[]> {
  if (laboratorios && Date.now() - laboratorios.en < LISTAS_VALIDAS_MS) return laboratorios.lista;
  const porNombre = new Map<string, Set<string>>();
  for (const tipo of Object.keys(SECCIONES) as Seccion[]) {
    const lista = await pedir<{ Codigo: number; Valor: string }[]>(`BotPlus2022/GetListaLaboratorios?tipo=${tipo}`);
    if (!Array.isArray(lista)) throw new Error('BOT PLUS devolvió una lista de laboratorios inesperada');
    for (const l of lista) {
      const nombre = l.Valor?.trim();
      if (!nombre) continue;
      if (!porNombre.has(nombre)) porNombre.set(nombre, new Set());
      porNombre.get(nombre)!.add(SECCIONES[tipo]);
    }
  }
  const lista = [...porNombre].map(([name, secc]) => ({ name, value: 'OK', extra: [...secc].join(' · ') }));
  laboratorios = { lista, en: Date.now() };
  return lista;
}

/** «VIATRIS» → «VIATRIS PHARMACEUTICALS S.L.»: el nombre del laboratorio empieza por el del proveedor. */
function empiezaPor(nombre: string, prefijo: string): boolean {
  const n = tokens(nombre);
  const p = tokens(prefijo);
  return p.length > 0 && p.every((t, i) => n[i] === t);
}

export function decidirBotPlus(supplier: SupplierToCheck, labs: RegistryCandidate[]): LookupResult {
  // Como el buscador del registro: solo laboratorios que contienen la palabra de búsqueda.
  const palabra = tokens(supplier.searchTerm);
  const candidatos = labs.filter((l) => {
    const t = tokens(l.name);
    return palabra.length > 0 && palabra.every((p) => t.includes(p));
  });
  const porRazon = decide(bestReference(supplier), candidatos);
  const porNombre = decide(supplier.shortName, candidatos);
  const r = (porNombre.score ?? 0) > (porRazon.score ?? 0) ? porNombre : porRazon;

  if (r.status === 'REVIEW' && !r.note && r.matchedName && empiezaPor(r.matchedName, supplier.shortName)) {
    r.status = 'FOUND';
  }
  if (r.status === 'NOT_FOUND') return { ...r, value: null };
  const seccion = labs.find((l) => l.name === r.matchedName)?.extra;
  return { ...r, value: 'OK', note: [r.note, seccion && `En BOT PLUS: ${seccion}`].filter(Boolean).join(' · ') || undefined };
}

export class BotPlusSource implements RegistrySource {
  readonly source = 'BOT' as const;

  async lookup(supplier: SupplierToCheck): Promise<LookupResult> {
    return decidirBotPlus(supplier, await todosLosLaboratorios());
  }
}

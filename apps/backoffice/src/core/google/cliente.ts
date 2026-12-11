// OAuth con el refresh token de la cuenta propietaria de las fichas
// (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN).

export class GoogleApiError extends Error {
  constructor(
    readonly status: number,
    readonly motivo: string,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

let token: { valor: string; caduca: number } | null = null;

export function googleConfigurado(): boolean {
  return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_REFRESH_TOKEN);
}

async function accessToken(): Promise<string> {
  if (token && token.caduca > Date.now() + 60_000) return token.valor;
  if (!googleConfigurado()) throw new GoogleApiError(401, 'sin_configurar', 'Faltan las variables GOOGLE_* en el servidor.');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: process.env.GOOGLE_REFRESH_TOKEN!,
      grant_type: 'refresh_token',
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const j = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string; error_description?: string };
  if (!res.ok || !j.access_token) {
    throw new GoogleApiError(401, j.error ?? 'token', j.error_description ?? 'Google ha rechazado la llave.');
  }
  token = { valor: j.access_token, caduca: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return token.valor;
}

/** Llamada JSON autenticada. Lanza GoogleApiError con el estado HTTP y el motivo de Google. */
export async function googleFetch<T>(url: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(url, {
    method: init.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 401) token = null;
  const texto = await res.text();
  const j = texto ? (JSON.parse(texto) as T & { error?: { status?: string; message?: string } }) : ({} as T & { error?: undefined });
  if (!res.ok) {
    throw new GoogleApiError(res.status, j.error?.status ?? String(res.status), j.error?.message ?? `HTTP ${res.status}`);
  }
  return j;
}

export type FichaGoogle = { name: string; titulo: string; direccion: string };

export async function listarFichas(): Promise<FichaGoogle[]> {
  const out: FichaGoogle[] = [];
  const cuentas = await googleFetch<{ accounts?: { name: string }[] }>('https://mybusinessaccountmanagement.googleapis.com/v1/accounts');
  for (const c of cuentas.accounts ?? []) {
    const r = await googleFetch<{ locations?: { name: string; title?: string; storefrontAddress?: { addressLines?: string[] } }[] }>(
      `https://mybusinessbusinessinformation.googleapis.com/v1/${c.name}/locations?readMask=name,title,storefrontAddress&pageSize=100`,
    );
    for (const l of r.locations ?? []) {
      out.push({ name: `${c.name}/${l.name}`, titulo: l.title ?? '', direccion: (l.storefrontAddress?.addressLines ?? []).join(' ') });
    }
  }
  return out;
}

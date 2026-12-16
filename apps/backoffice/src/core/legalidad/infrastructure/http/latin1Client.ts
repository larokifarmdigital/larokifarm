import "server-only";

/**
 * Cliente HTTP mínimo para webs antiguas de la Administración:
 * - responden en ISO-8859-1 (hay que decodificar para no romper tildes y ñ)
 * - los formularios esperan los parámetros también en ISO-8859-1
 * - LABOFAR necesita mantener la cookie de sesión (JSESSIONID) entre peticiones
 *
 * Se usa solo en el servidor (route handlers / worker). No es el axios de la app.
 */

const USER_AGENT =
  "Mozilla/5.0 (compatible; BackofficeLegalidadProveedores/1.0; uso interno, 1 consulta por segundo)";

const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 5;

/** Codifica un formulario como application/x-www-form-urlencoded en ISO-8859-1. */
export function encodeLatin1Form(fields: Record<string, string>): string {
  const enc = (s: string) =>
    Array.from(s)
      .map((ch) => {
        const code = ch.charCodeAt(0);
        if (/[A-Za-z0-9\-_.*]/.test(ch)) return ch;
        if (ch === " ") return "+";
        if (code <= 0xff) return "%" + code.toString(16).toUpperCase().padStart(2, "0");
        return "%3F"; // carácter fuera de latin1 → "?"
      })
      .join("");
  return Object.entries(fields)
    .map(([k, v]) => `${enc(k)}=${enc(v)}`)
    .join("&");
}

export class Latin1Session {
  private cookies = new Map<string, string>();

  constructor(private readonly baseUrl: string) {}

  async get(path: string): Promise<string> {
    return this.request(path, { method: "GET" });
  }

  async post(path: string, fields: Record<string, string>): Promise<string> {
    return this.request(path, {
      method: "POST",
      body: encodeLatin1Form(fields),
      headers: { "Content-Type": "application/x-www-form-urlencoded; charset=ISO-8859-1" },
    });
  }

  /**
   * Las redirecciones se siguen a mano: la AESAN guarda la búsqueda en la
   * sesión y responde 302 → resultado_principal.jsp; con `redirect: "follow"`
   * fetch no reenvía la cookie que llega en el 302 y la web devuelve 500.
   */
  private async request(path: string, init: RequestInit): Promise<string> {
    let url = new URL(path, this.baseUrl);
    let current = init;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await fetch(url, {
        ...current,
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "es-ES,es;q=0.9",
          ...(this.cookies.size ? { Cookie: this.cookieHeader() } : {}),
          ...(current.headers as Record<string, string> | undefined),
        },
      });
      this.storeCookies(res);
      const location = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && location) {
        url = new URL(location, url);
        // 301/302/303 → GET sin cuerpo (como un navegador); 307/308 conservan método y cuerpo.
        if (res.status !== 307 && res.status !== 308) current = { method: "GET" };
        continue;
      }
      if (!res.ok) throw new Error(`${url.hostname} respondió ${res.status}`);
      const buf = await res.arrayBuffer();
      return new TextDecoder(charsetOf(res) ?? "iso-8859-1").decode(buf);
    }
    throw new Error(`${url.hostname}: demasiadas redirecciones`);
  }

  private storeCookies(res: Response) {
    const list =
      typeof res.headers.getSetCookie === "function"
        ? res.headers.getSetCookie()
        : (res.headers.get("set-cookie") ?? "").split(/,(?=[^;]+=)/);
    for (const c of list) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      if (i > 0) this.cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
    }
  }

  private cookieHeader() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }
}

function charsetOf(res: Response): string | null {
  const m = /charset=([^;]+)/i.exec(res.headers.get("content-type") ?? "");
  return m ? m[1].trim().toLowerCase() : null;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

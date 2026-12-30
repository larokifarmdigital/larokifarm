# larokifarm — mapa del monorepo para Claude Code

Este archivo se carga en cualquier sesión con CWD dentro del repo. Da la vista
global. Si trabajas en un subproyecto, además existe un `CLAUDE.md` más
específico en su carpeta (ej. `apps/backoffice/CLAUDE.md`).

Última actualización: 2026-12-30

## Documentación del repo (público en GitHub)

- **`README.md`** (raíz) va dirigido al **cliente**: español, no técnico,
  diagramas Mermaid, iconos en `docs/assets/icons/` (SVG en gris `#57606A` para
  que se vean en modo oscuro de GitHub; Simple Icons CC0 y Phosphor MIT).
- **Docs para desarrolladores**: `docs/DESARROLLO.md` (el antiguo README técnico).
- **Regla**: al cambiar servicios, variables de entorno o tareas automáticas,
  actualizar el README, sobre todo «Servicios externos», «Si un servicio pide
  pago…» y «Claves y ajustes».
- **Regla**: nunca poner emails, IDs de cuenta ni secretos en el README (repo
  público).

## Estructura (convención acordada: NO monorepo estricto)

Carpetas planas independientes según su naturaleza:
- **`apps/`** — apps standalone (Next.js, Astro). Cada una con su package.json.
- **`widgets/`** — widgets embebibles en sitios externos (Preact + Vite library
  + Shadow DOM).
- **`workers/`** — Cloudflare Workers (cron, APIs).
- **`packages/`** — solo si necesitas código compartido de verdad. Preferimos
  duplicar poco a acoplar mucho.

Cada proyecto tiene su package.json, su README y su CLAUDE.md si aplica.

## Proyectos activos

### `apps/backoffice/`
Backoffice Next.js para gestión de farmacias.
- Stack: Next 16 + Tailwind v4 + Radix + Prisma
- Puerto dev: `:3001` — `pnpm --filter backoffice dev`
- DB Neon (`Business` extendido a `Farmacia`). Esquema y migraciones SQL en
  `apps/backoffice/prisma/` (antes en `apps/conciliador-albaranes`, borrada
  el 25-11-2026: el conciliador vive en el backoffice). Las migraciones las
  ejecuta el usuario a mano en Neon; nunca `migrate dev`/`reset`/`db push`.
- Auth: next-auth v5
- Contexto completo: `apps/backoffice/CLAUDE.md`

### `apps/torrents/`
Landing pública de Farmacia Torrents (Barcelona) en Astro. Contenido en build
desde la API pública del backoffice. Sin GA, sin publicidad, sin cookies. Mapa con patrón "click para
cargar" para no requerir consentimiento.

### `apps/chamarro/`
Landing pública de Farmacia Chamarro en Astro (contenido del backoffice).
Fuente única Manrope, paleta verde del logo del cliente (#44A460 → #6DC261 →
#C8E845) + blanco. PWA completa (favicon.svg + apple-touch-icon + icon-192/512
+ maskable). Chat widget `cima-chat` embebido. i18n: es, ca, en.
Contexto: `apps/chamarro/CLAUDE.md`.

### `widgets/cima-chat/`
Widget embebible (Preact + Vite library + Shadow DOM). Cliente real:
farmacia en Barcelona. Sin LLM en MVP. Catálogo de síntomas/perfiles en el
propio código (`src/lib/symptoms.ts`, `profiles.ts`); su configuración por
farmacia sale del backoffice.

### `apps/inventory-sync/`
Script (GitHub Actions cada 6 h) que lee el inventario de SharePoint y lo deja
en Cloudflare KV para el «Disponible» del chat.

### Eventos en Google Maps (dentro del backoffice)
Módulo `EVENTOS`: publica eventos de cada farmacia en su ficha de Google
(Business Profile API) y en la web (Torrents). Cron en `workers/eventos-cron`
(Cloudflare, cada 15 min → `/api/cron/eventos`). Detalle en
`apps/backoffice/CLAUDE.md` y `docs/plan-eventos-google.md`.

### Legalidad de proveedores (dentro del backoffice)
Módulo `LEGALIDAD` (`/legalidad`): sube el Excel del Apéndice 12-2, consulta
cada proveedor en la AESAN (RGSEAA), BOT PLUS (automático) y la AEMPS (LABOFAR
laboratorios y mayoristas) y devuelve la plantilla con C/D/E/F rellenas. General
(no por farmacia), provincia Barcelona. Detalle en `apps/backoffice/CLAUDE.md`.
Migración `20261216100000_legalidad_proveedores` ya ejecutada en Neon.

### Conciliador de albaranes (dentro del backoffice)
Soporta **N PDFs del proveedor + M Excels del pedido** por envío (multi-PDF
con `mergeDeliveryNotes`, multi-Excel concatenando líneas). Motor en
`apps/backoffice/src/core/engine/`; decisiones en
`apps/backoffice/docs/conciliador/multi-pdf.md`.

## Convenciones globales

- **Package manager**: pnpm. Nunca npm. Si un proyecto usa npm por herencia,
  avisar antes de cualquier comando.
- **Idioma código**: español peninsular en textos UI y comentarios.
- **Commits**: nunca `Co-Authored-By: Claude`. Solo el user aparece como
  autor.
- **Push/merge**: nunca sin permiso explícito.
- **Skills a aplicar**: `git-commit-push`, `naming-conventions`,
  `nextjs-conventions` (para las apps Next), `astro-conventions` (para
  Astro), `tailwind-styling`.

## Contenido de las farmacias (fuente de verdad)

Todo el contenido vive en el **backoffice** (Neon + R2). El modelo de Farmacia
es `apps/backoffice/src/core/farmacias/domain/models/Farmacia.ts` y las landings
lo leen en build de `GET /api/public/farmacias/:slug` (`BACKOFFICE_URL`).
Utilidades compartidas de las landings en `packages/contenido` (i18n de campos,
texto enriquecido, horarios, URL de imagen).

**Sanity retirado (24-11-2026)**: se borraron `studio/`,
`workers/sanity-fanout` y el camino Sanity de las landings y del chat. La base
de datos ya no referencia nada de Sanity. Queda borrar el proyecto `yovi040n`
en sanity.io (cuenta del usuario).

## Infra: alojamiento y deploy

Qué recurso vive en qué cuenta y cómo se redeployan los sitios públicos.

| Recurso | Hosting | Cuenta | Notas |
|---|---|---|---|
| `apps/torrents/` | Vercel | `larokifarm-torrents` | www.farmaciapediatrica.com (la copia antigua en Cloudflare Pages con `torrentsfarmacia.com` ya no responde) |
| `apps/backoffice/` | Vercel | `larokifarm` (larokifarm.vercel.app) | Next 16 |
| `apps/chamarro/` | Vercel | `larokifarm-chamarro` | farmaciachamarro.es |
| `widgets/cima-chat/` | Cloudflare Pages | **Cuenta empresa** (`larokifarmdigital@gmail.com`, account ID `b541c31a1626d80fb24641caa2ce9d15`) | `larokifarm-cima-chat` |
| `workers/eventos-cron/` | Cloudflare Workers | **Cuenta empresa** | Desplegado (cada 15 min); secret `CRON_SECRET` = el del backoffice |
| `workers/precios-puente/` | Cloudflare Workers | **Cuenta empresa** | `larokifarm-precios-puente`: el comparador pide por él a Farmavázquez, Senante, Farmacia Market, Tedín y Farmaciasdirect (bloquean a Vercel y a GitHub Actions). Sirve también al workflow `precios-lista.yml` (secrets del repo `PRECIOS_PUENTE_URL` y `PRECIOS_PUENTE_CLAVE`). Secreto `CLAVE` = `PRECIOS_PUENTE_CLAVE` del backoffice. Ubicado en España (`placement` en `wrangler.toml`) por los 403 de Senante, sin éxito: el 30-12-2026 seguía bloqueada desde Vercel (35/35) aunque desde una conexión normal el puente responde; causa desconocida |

### Flujo de deploy al publicar

El backoffice publica (`PublishFarmaciaUseCase`) y lanza directamente los
deploy hooks de la farmacia (`DEPLOY_HOOKS_<SLUG>`, varias URLs separadas por
coma). Cada hosting re-builda su landing en ~1-2 min leyendo del backoffice.

### `CLOUDFLARE_ACCOUNT_ID` en tu shell

Si tienes esa env var exportada (desde cuando trabajabas con la cuenta
personal), wrangler la respeta por encima del `whoami` y puede dar
`Authentication error [code: 10000]` al deployar. Si pasa:
- `unset CLOUDFLARE_ACCOUNT_ID` para la sesión actual, o
- `CLOUDFLARE_ACCOUNT_ID=b541c31a1626d80fb24641caa2ce9d15 pnpm exec wrangler deploy`
  solo para ese comando.

Mira `~/.zshrc` para ver si está exportada permanentemente.

## Reseñas Google (sincronización hecha)

- Solicitud a Google Business Profile API: rechazada 2026-06-15 (rol admin +
  Gmail personal) y **aprobada 2026-06-25** para el proyecto
  `larokifarm-resenas`.
- Las reseñas viven en Neon (`content_resenas`) y las fotos de autores en R2
  ("cero cookies"). Se sincronizan a diario desde la GBP API dentro del
  backoffice (`SincronizarResenasUseCase`), disparado desde `/api/cron/eventos`
  a las 06:xx de Madrid. Sin worker propio (el antiguo `workers/google-resenas`
  se borró) ni cron de Vercel.
- Torrents y Chamarro (272 reseñas importadas) ya están enlazadas. Chamarro
  falta activar «Mostrar reseñas» y publicar desde el editor.
- Alta de una farmacia nueva: `docs/resenas-google-nuevas-farmacias.md`.
  Detalle técnico en `apps/backoffice/CLAUDE.md`.

## Al empezar una sesión nueva

1. Lee este archivo + el `CLAUDE.md` del subproyecto (si aplica).
2. Revisa `MEMORY.md` de tu memoria auto — ahí están las decisiones y
   referencias que se han acumulado.
3. NO leas archivos completos "para orientarte" — usa grep, ls y snapshots.
   Los CLAUDE.md ya te dicen qué hay.
4. Si el user pide algo específico, busca el archivo concreto que necesitas
   y léelo puntualmente (Read con `offset`/`limit`).

## Al terminar cambios significativos

- Si tocaste UX/UI del backoffice: actualizar `apps/backoffice/CLAUDE.md`
  (sección "Decisiones UI/UX acordadas" o "Fases del roadmap").
- Si añadiste componente reutilizable: documentarlo en el CLAUDE.md
  correspondiente.
- Si cambiaste convención o descubriste bug conocido: memoria auto
  (`feedback_*` o `project_*`).

<!-- auto:recent-commits:start -->
## Cambios recientes

Actualizado automáticamente al hacer commit (2026-12-30T08:44:10Z).

- `e31ff90` 2026-12-30 — Feat(precios): find more products in lists and export price and link per pharmacy
- `23106bc` 2026-12-23 — Fix(precios): retry checks with blocked or failed pharmacies in lists
- `9aac989` 2026-12-23 — Fix(precios): route blocked pharmacies through the bridge in bulk lists
- `f470427` 2026-12-17 — Feat(chamarro): redesigned reviews section, reviews page and navigation
- `4ada2a9` 2026-12-16 — Feat(resenas): daily Google reviews sync for every pharmacy
<!-- auto:recent-commits:end -->

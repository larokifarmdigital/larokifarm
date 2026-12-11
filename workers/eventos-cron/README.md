# eventos-cron

Worker mínimo (cuenta de Cloudflare de empresa) que cada 15 minutos llama a
`POST /api/cron/eventos` del backoffice. Ahí vive toda la lógica: publicar los
eventos programados, crear cada año los eventos fijos, consultar los que Google
revisa y marcar los terminados. Plan: `docs/plan-eventos-google.md`.

## Desplegar

```bash
cd workers/eventos-cron
pnpm install
unset CLOUDFLARE_ACCOUNT_ID   # si lo tienes exportado de la cuenta personal
pnpm exec wrangler secret put CRON_SECRET   # el mismo valor que CRON_SECRET en Vercel
pnpm deploy
```

El backoffice responde 401 si falta `CRON_SECRET` o no coincide.

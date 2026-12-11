interface Env {
  BACKOFFICE_URL: string;
  CRON_SECRET: string;
}

export default {
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      (async () => {
        const res = await fetch(`${env.BACKOFFICE_URL.replace(/\/$/, '')}/api/cron/eventos`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
        });
        const texto = await res.text();
        if (!res.ok) throw new Error(`Backoffice respondió ${res.status}: ${texto.slice(0, 200)}`);
        console.log('eventos', texto);
      })(),
    );
  },
};

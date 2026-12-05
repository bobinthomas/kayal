/** Hourly: ask the order site to send the daily expiry alert if it's time. */
interface Env {
  SITE_URL: string;
  CRON_TOKEN: string;
}

export default {
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(
      fetch(`${env.SITE_URL}/api/admin-alerts`, { method: "POST", headers: { "X-Cron-Token": env.CRON_TOKEN } }).then(async (r) => {
        console.log("alerts", r.status, (await r.text()).slice(0, 300));
      }),
    );
  },
} satisfies ExportedHandler<Env>;

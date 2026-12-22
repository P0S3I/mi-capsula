// Corre cada minuto y envía la notificación al iPad a la hora elegida, si la dosis de hoy no está marcada.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";

const env = (k: string) => Deno.env.get(k)!;
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
webpush.setVapidDetails(env("VAPID_SUBJECT"), env("VAPID_PUBLIC"), env("VAPID_PRIVATE"));

function local(tz: string) {
  const f = (z: string) => Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: z, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((p) => [p.type, p.value]));
  let p; try { p = f(tz); } catch { p = f("UTC"); }
  return { day: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
}

Deno.serve(async (req) => {
  if (!Deno.env.get("CRON_SECRET") || req.headers.get("x-cron-secret") !== env("CRON_SECRET")) return new Response("no", { status: 401 });
  const { data: subs, error } = await db.from("push_subs").select("*");
  if (error) return new Response("db", { status: 500 });
  if (!subs.length) return new Response("0");
  const { data: rows, error: e2 } = await db.from("tracker").select("user_id,data").in("user_id", [...new Set(subs.map((s) => s.user_id))]);
  if (e2) return new Response("db", { status: 500 });
  let sent = 0;
  for (const { user_id, data } of rows) {
    const c = data?.cfg;
    if (!c || c.mode !== "push") continue;
    const now = local(c.tz), [h, m] = String(c.time).split(":").map(Number), late = now.min - (h * 60 + m);
    if (!(late >= 0 && late < 10)) continue;
    const e = data.log?.[now.day];
    if (e && e.mg !== null) continue;
    const tag = `${now.day} ${c.time}`;
    for (const s of subs.filter((x) => x.user_id === user_id && x.last_sent !== tag)) {
      // Se aparta antes de enviar, para que dos ejecuciones no avisen dos veces.
      const { data: mine } = await db.from("push_subs").update({ last_sent: tag }).eq("endpoint", s.endpoint).or(`last_sent.is.null,last_sent.neq."${tag}"`).select("endpoint");
      if (!mine?.length) continue;
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ title: c.discreet === false ? "Toma tu isotretinoína" : "Es hora de tu cápsula", body: "Toca para marcarla." }), { TTL: 3600, urgency: "high" });
        sent++;
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.from("push_subs").delete().eq("endpoint", s.endpoint);
        else await db.from("push_subs").update({ last_sent: null }).eq("endpoint", s.endpoint);
      }
    }
  }
  return new Response(String(sent));
});

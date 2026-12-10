import webpush from "npm:web-push@3.6.7";

const VAPID_PUBLIC = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@example.com";
const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);

function json(o: unknown) {
  return new Response(JSON.stringify(o), {
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
  });
}
function egp(n: number) {
  return new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 }).format(n) + " ج.م";
}
const H = { apikey: SRK, Authorization: "Bearer " + SRK };
const COLS = "id,endpoint,p256dh,auth";

async function getJson(url: string) {
  try {
    const r = await fetch(url, { headers: H });
    const j = await r.json();
    return Array.isArray(j) ? j : [];
  } catch (_) {
    return [];
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return json({ ok: true });
  let payload: any = {};
  try { payload = await req.json(); } catch (_) { /* body فاضي */ }
  const rec = payload.record ?? payload;
  const event = payload.event ?? "new_order";
  if (!rec || !rec.code) return json({ ok: true, skipped: "no order" });

  let biz = rec.business_name || "";
  if (!biz && rec.business_id) {
    const bz = await getJson(`${SB_URL}/rest/v1/businesses?select=name&id=eq.${rec.business_id}`);
    if (bz[0]) biz = bz[0].name || "";
  }

  const allSubs = await getJson(`${SB_URL}/rest/v1/push_subscriptions?select=${COLS},staff_id,role`);
  let subs: any[] = [];
  if (event === "assigned" && rec.driver_id) {
    subs = allSubs.filter((s: any) => s.staff_id === rec.driver_id);
  } else {
    subs = allSubs.filter((s: any) => s.role === "office" || s.role === "admin");
  }

  const body = event === "assigned"
    ? {
        title: "أوردر جديد ليك " + rec.code,
        body: `${biz || "محل"} · ${rec.address || ""}`,
        url: "/ops/driver.html",
        tag: "drv-" + rec.code,
      }
    : {
        title: "أوردر جديد " + rec.code,
        body: `${biz || "محل"} · ${egp(Number(rec.total || 0))} · ${rec.customer_name || ""}`,
        url: "/ops/office.html",
        tag: "order-" + rec.code,
      };

  let sent = 0, gone = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(body),
        { TTL: 600, urgency: "high" },
      );
      sent++;
    } catch (e: any) {
      const code = e?.statusCode ?? 0;
      if (code === 404 || code === 410) {
        gone++;
        await fetch(`${SB_URL}/rest/v1/push_subscriptions?id=eq.${s.id}`, { method: "DELETE", headers: H });
      }
    }
  }
  return json({ ok: true, event, sent, gone, total: subs.length });
});

// Supabase Edge Function: push-fcm
// Sends a push notification to every active Android device token in public.fcm_tokens
// using Firebase Cloud Messaging HTTP v1.
//
// Required secrets (Supabase → Edge Functions → Secrets):
//   FCM_SERVICE_ACCOUNT = the whole service-account JSON (one line)
// Optional:
//   FCM_PROJECT_ID = Firebase project id (defaults to project_id inside the JSON)
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS,
      "Content-Type": "application/json"
    }
  });
}
function b64url(bytes) {
  let s = "";
  for (const b of bytes)s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlStr(str) {
  return b64url(new TextEncoder().encode(str));
}
let cached = null;
async function accessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.exp - 60 > now) return cached.token;
  const header = b64urlStr(JSON.stringify({
    alg: "RS256",
    typ: "JWT"
  }));
  const claims = b64urlStr(JSON.stringify({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  }));
  const signingInput = `${header}.${claims}`;
  const pem = String(sa.private_key).replace(/-----BEGIN PRIVATE KEY-----/, "").replace(/-----END PRIVATE KEY-----/, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c)=>c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, {
    name: "RSASSA-PKCS1-v1_5",
    hash: "SHA-256"
  }, false, [
    "sign"
  ]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(signingInput)));
  const jwt = `${signingInput}.${b64url(sig)}`;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`
  });
  const data = await res.json();
  if (!res.ok) throw new Error("oauth: " + JSON.stringify(data));
  cached = {
    token: data.access_token,
    exp: now + (data.expires_in ?? 3600)
  };
  return cached.token;
}
Deno.serve(async (req)=>{
  if (req.method === "OPTIONS") return json({
    ok: true
  });
  if (req.method !== "POST") return json({
    ok: false,
    error: "POST only"
  }, 405);
  let payload = {};
  try {
    payload = await req.json();
  } catch (_) {}
  const title = String(payload.title ?? "دليل سمسطا");
  const body = String(payload.body ?? "");
  const url = payload.url ? String(payload.url) : "";
  const onlyDevice = payload.device_id ? String(payload.device_id) : "";
  const dryRun = payload.dry_run === true;
  // بيانات إضافية اختيارية (مثلاً order_id و code) بتوصل للتطبيق في data
  const extra = payload.data && typeof payload.data === "object" ? payload.data : {};
  // القناة اختيارية: لو مفيش، أندرويد بيستخدم القناة الافتراضية للتطبيق
  const channelId = payload.channel_id ? String(payload.channel_id) : "dalil_high_v2";
  const raw = Deno.env.get("FCM_SERVICE_ACCOUNT");
  if (!raw) return json({
    ok: false,
    error: "FCM_SERVICE_ACCOUNT secret is missing"
  }, 500);
  let sa;
  try {
    sa = JSON.parse(raw);
  } catch (_) {
    return json({
      ok: false,
      error: "FCM_SERVICE_ACCOUNT is not valid JSON"
    }, 500);
  }
  const projectId = Deno.env.get("FCM_PROJECT_ID") || sa.project_id;
  const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
  const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const H = {
    apikey: SRK,
    Authorization: "Bearer " + SRK
  };
  let q = `${SB_URL}/rest/v1/fcm_tokens?select=token,device_id&is_active=eq.true`;
  if (onlyDevice) q += `&device_id=eq.${encodeURIComponent(onlyDevice)}`;
  const rowsRes = await fetch(q, {
    headers: H
  });
  const rows = await rowsRes.json();
  if (!Array.isArray(rows)) return json({
    ok: false,
    error: "token read failed",
    detail: rows
  }, 500);
  if (rows.length === 0) return json({
    ok: true,
    total: 0,
    sent: 0,
    failed: 0,
    note: "no tokens yet"
  });
  if (dryRun) return json({
    ok: true,
    dry_run: true,
    total: rows.length
  });
  let token = "";
  try {
    token = await accessToken(sa);
  } catch (e) {
    return json({
      ok: false,
      error: "google_oauth_failed",
      detail: String(e)
    }, 502);
  }
  const endpoint = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`;
  let sent = 0;
  const dead = [];
  const errors = [];
  const chunk = 50;
  for(let i = 0; i < rows.length; i += chunk){
    const part = rows.slice(i, i + chunk);
    await Promise.all(part.map(async (r)=>{
      const androidNotification = {
        sound: "default",
        default_vibrate_timings: true
      };
      if (channelId) androidNotification.channel_id = channelId;
      const message = {
        token: r.token,
        notification: {
          title,
          body
        },
        android: {
          priority: "high",
          notification: androidNotification
        },
        data: Object.fromEntries(Object.entries({
          ...(url ? {
            url
          } : {}),
          ...extra
        }).map(([k, v])=>[
            k,
            String(v)
          ]))
      };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message
        })
      });
      if (res.ok) {
        sent++;
        return;
      }
      const detail = await res.json().catch(()=>({}));
      const status = detail?.error?.details?.[0]?.errorCode || detail?.error?.status || "";
      if ([
        "UNREGISTERED",
        "INVALID_ARGUMENT",
        "NOT_FOUND"
      ].includes(status)) dead.push(r.token);
      errors.push({
        device_id: r.device_id,
        status,
        message: detail?.error?.message
      });
    }));
  }
  if (dead.length) {
    await fetch(`${SB_URL}/rest/v1/fcm_tokens?token=in.(${dead.map((t)=>`"${t}"`).join(",")})`, {
      method: "PATCH",
      headers: {
        ...H,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify({
        is_active: false
      })
    });
  }
  return json({
    ok: true,
    total: rows.length,
    sent,
    failed: rows.length - sent,
    deactivated: dead.length,
    errors: errors.slice(0, 5)
  });
});
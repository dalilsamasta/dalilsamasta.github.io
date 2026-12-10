// إرسال إشعار موبايل لكل الأجهزة من لوحة التحكم
// بينادي دالة سوبابيز push-fcm، والدالة هي اللي بتبعت لكل الأجهزة المسجلة في fcm_tokens.
// المفتاح: نفس SUPABASE_ANON_KEY اللي في صفحات اللوحة (بيتحدد من admin.html في window.SUPABASE_ANON_KEY).
//
// ملاحظة: الملف ده مساعد بس. الإرسال الفعلي متوقف من admin.html عن طريق flag اسمه PUSH_FCM_LIVE
// (قيمته false دلوقتي) لحد ما يتأكد إن الإرسال شغال.

var PUSH_FN_URL = "https://gqpaeycopasvkyqziivt.supabase.co/functions/v1/push-fcm";

/**
 * @param {string} title  عنوان الإشعار
 * @param {string} body   نص الإشعار
 * @param {object} [opts] اختياري: { url, device_id, dry_run }
 * @returns {Promise<{ok:boolean,total?:number,sent?:number,failed?:number,deactivated?:number,error?:string}>}
 */
function sendPushToAll(title, body, opts) {
  opts = opts || {};
  var key = window.SUPABASE_ANON_KEY;
  if (!key) return Promise.resolve({ ok: false, error: "anon_key_missing" });

  var payload = { title: title, body: body };
  if (opts.url) payload.url = opts.url;
  if (opts.device_id) payload.device_id = opts.device_id;
  if (opts.dry_run) payload.dry_run = true;

  return fetch(PUSH_FN_URL, {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + key,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  }).then(function (res) {
    return res.json().catch(function () { return { ok: false, error: "bad_response" }; });
  }).catch(function (e) {
    return { ok: false, error: String(e && e.message || e) };
  });
}

// مثال:
// sendPushToAll("عرض جديد في سمسطا", "خصم 20% في مطعم النيل النهاردة").then(console.log);
// => { ok:true, total:12, sent:12, failed:0, deactivated:0 }

/* سند — أدوات مشتركة لكل صفحات الويب */
const SB = 'https://gqpaeycopasvkyqziivt.supabase.co';
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxcGFleWNvcGFzdmt5cXppaXZ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0MDk5NTcsImV4cCI6MjExMTk4NTk1N30.-hIqUZ6blcFRGceDBzNoGzrxfbQD9qxESLZX8DGgO-k';
const IMG = SB + '/storage/v1/object/public/business-images/';
const AR = s => String(s == null ? '' : s).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[+d]);
const arNum = (v, dec) => AR(dec > 0 ? Number(v || 0).toFixed(dec) : String(Math.round(v || 0)));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const qs = k => new URLSearchParams(location.search).get(k);
const CITY = localStorage.getItem('sanad_city') || 'سمسطا';
const CITY_ID = +(localStorage.getItem('sanad_city_id') || 1);

function authToken() {
  try { const s = JSON.parse(localStorage.getItem('sanad_session') || 'null'); return (s && s.access_token) || ''; } catch (e) { return ''; }
}
async function rpc(fn, body) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: 'Bearer ' + (authToken() || KEY), 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {})
  });
  if (!r.ok) throw new Error(fn + ' ' + r.status + ' ' + (await r.text()).slice(0, 120));
  return r.json();
}
async function rest(path) {
  const r = await fetch(SB + '/rest/v1' + path, { headers: { apikey: KEY, Authorization: 'Bearer ' + (authToken() || KEY) } });
  if (!r.ok) throw new Error('rest ' + r.status);
  return r.json();
}
/* الرقم الدولي للواتساب */
function waNum(o) {
  const raw = String(o.whatsapp || o.phone || '').replace(/[^0-9]/g, '');
  if (!raw) return '';
  return '20' + raw.replace(/^0+/, '');
}
/* حالة الفتح من المواعيد */
function openState(o) {
  if (!o.open_time || !o.close_time) return '';
  const now = new Date();
  const mins = now.getHours() * 60 + now.getMinutes();
  const p = t => { const m = String(t).match(/(\d{1,2}):(\d{2})/); return m ? (+m[1]) * 60 + (+m[2]) : null; };
  const a = p(o.open_time), b = p(o.close_time);
  if (a == null || b == null) return '';
  if (o.closed_days && String(o.closed_days).trim()) {
    const names = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    if (String(o.closed_days).includes(names[now.getDay()])) return 'closed';
  }
  return (a <= b ? (mins >= a && mins <= b) : (mins >= a || mins <= b)) ? 'open' : 'closed';
}
const IC = {
  star: '<svg viewBox="0 0 24 24" fill="#FFB300"><path d="M12 2.4l2.9 6.1 6.7.9-4.9 4.7 1.2 6.6L12 17.5 6.1 20.7l1.2-6.6L2.4 9.4l6.7-.9z"/></svg>',
  call: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M6.6 10.8c1.2 2.4 3.2 4.4 5.6 5.6l2-2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.5.6.6 0 1 .4 1 1V19c0 .6-.4 1-1 1C10.4 20 4 13.6 4 5.7c0-.6.4-1 1-1h3.2c.6 0 1 .4 1 1 0 1.2.2 2.4.6 3.5.1.4 0 .8-.2 1z"/></svg>',
  wa: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14.1c-.2.6-1.2 1.2-1.7 1.2-.5.1-1 .1-1.7-.1-.4-.1-.9-.3-1.5-.6-2.7-1.2-4.4-3.9-4.5-4.1-.1-.2-1-1.4-1-2.6 0-1.2.6-1.8.9-2.1.2-.2.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 1.9c.1.2.1.4 0 .5l-.4.6c-.1.2-.3.3-.1.6.1.3.6 1.1 1.4 1.8 1 .9 1.8 1.2 2 1.3.2.1.4.1.6-.1l.8-1c.2-.2.3-.2.6-.1l1.8.9c.3.1.5.2.5.3.1.2.1.6-.1 1.2z"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>'
};
/* البار السفلي — نفس DalilNavBar */
const NAV = [
  { k: 'guide', label: 'دليلك', img: 'guide.png', href: 'explore.html' },
  { k: 'ride', label: 'توصيلة', img: 'delivery.png', href: 'ride.html' },
  { k: 'home', label: 'الرئيسية', home: true, href: './' },
  { k: 'orders', label: 'طلبات', img: 'orders.png', href: 'orders.html' },
  { k: 'account', label: 'حسابي', img: 'account.png', href: 'account.html' }
];
function navBar(active) {
  const el = document.getElementById('bar');
  if (!el) return;
  el.innerHTML = NAV.map(t => {
    const on = t.k === active;
    const lab = `style="${on ? 'color:#E07A00' : (t.home ? 'color:#14284F' : '')}"`;
    return t.home
      ? `<a class="tab home" href="${t.href}"><span class="ic"></span><b ${lab}>${t.label}</b></a>`
      : `<a class="tab" href="${t.href}"><span class="ic"><img src="${IMG}${t.img}" alt=""></span><b ${lab}>${t.label}</b></a>`;
  }).join('') + `<a class="falcon" href="./"><img src="assets/falcon.png" alt="سند"></a>`;
}

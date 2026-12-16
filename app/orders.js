/* طلباتي — api_my_orders (هوية من التوكن + الجهاز) */
const getSession = () => { try { return JSON.parse(localStorage.getItem('sanad_session') || 'null'); } catch (e) { return null; } };
const deviceId = () => {
  let d = localStorage.getItem('sanad_device');
  if (!d) { d = (crypto.randomUUID ? crypto.randomUUID() : 'dev-' + Date.now()); localStorage.setItem('sanad_device', d); }
  return d;
};
const STATUS = {
  done:      ['اتسلم', '#14224A', '#EEF1F7'],
  delivered: ['اتسلم', '#14224A', '#EEF1F7'],
  rejected:  ['اتلغى', '#C0564C', '#FDECEA'],
  cancelled: ['اتلغى', '#C0564C', '#FDECEA'],
  canceled:  ['اتلغى', '#C0564C', '#FDECEA'],
  on_way:    ['في الطريق', '#F2740A', '#FFF3E7'],
  onway:     ['في الطريق', '#F2740A', '#FFF3E7'],
  accepted:  ['اتقبل', '#F2740A', '#FFF3E7'],
  preparing: ['بيتحضر', '#F2740A', '#FFF3E7']
};
const chipOf = st => STATUS[String(st || '').toLowerCase()] || ['جديد', '#FFFFFF', '#F2740A'];
function money(v) {
  const n = Number(v || 0), r = Math.round(n);
  return (Math.abs(n - r) < 0.001 ? String(r) : (Math.round(n * 10) / 10).toString()) + ' ج.م';
}
function clock(d) {
  let h = d.getHours() % 12; if (h === 0) h = 12;
  return h + ':' + String(d.getMinutes()).padStart(2, '0') + (d.getHours() < 12 ? ' ص' : ' م');
}
function when(d) {
  if (!d) return '';
  const now = new Date(), y = new Date(now); y.setDate(y.getDate() - 1);
  const same = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (same(d, now)) return clock(d);
  if (same(d, y)) return 'أمس ' + clock(d);
  return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
}
function orderCard(o) {
  const st = chipOf(o.status);
  const d = o.created_at ? new Date(o.created_at) : null;
  return `<a class="oc" href="track.html?code=${encodeURIComponent(o.code || '')}">
    <div class="top"><b>${esc(o.business_name || ('طلب ' + (o.code || '')))}</b>
      <span class="st" style="color:${st[1]};background:${st[2]}">${esc(st[0])}</span></div>
    <div class="row"><span class="meta">${esc(o.code || '')}<i>·</i>${esc(when(d))}</span><span class="tot">${esc(money(o.total))}</span></div>
  </a>`;
}
(async function boot() {
  navBar('orders');
  const s = getSession();
  const body = document.getElementById('body');
  if (!s || !s.access_token) {
    document.getElementById('os').textContent = 'محتاج تسجيل دخول';
    body.innerHTML = `<div class="gate"><b>سجّل دخولك الأول</b>
      <p>طلباتك مرتبطة بحسابك — ادخل وشوف كل طلباتك وحالتها.</p>
      <a href="account.html">تسجيل الدخول</a></div>`;
    return;
  }
  document.getElementById('os').textContent = 'بنحمّل طلباتك…';
  try {
    const r = await fetch(SB + '/rest/v1/rpc/api_my_orders', {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_device: deviceId() })
    });
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    const list = (j && j.orders) || [];
    document.getElementById('os').textContent = list.length ? `${AR(list.length)} طلب` : 'مفيش طلبات لسه';
    body.innerHTML = list.length
      ? `<div class="list">${list.map(orderCard).join('')}</div>`
      : `<div class="gate"><b>لسه معملتش طلب</b><p>اطلب من أي محل في دليل سمسطا، وطلبك هيتابع من هنا</p><a href="explore.html">اتفرج على المحلات</a></div>`;
  } catch (e) {
    document.getElementById('os').textContent = '';
    body.innerHTML = '<div class="gate"><p>مش قادرين نجيب الطلبات دلوقتي.</p></div>';
  }
})();

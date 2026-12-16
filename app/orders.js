/* طلباتي — api_my_orders (هوية من التوكن + الجهاز) */
const getSession = () => { try { return JSON.parse(localStorage.getItem('sanad_session') || 'null'); } catch (e) { return null; } };
const deviceId = () => {
  let d = localStorage.getItem('sanad_device');
  if (!d) { d = (crypto.randomUUID ? crypto.randomUUID() : 'dev-' + Date.now()); localStorage.setItem('sanad_device', d); }
  return d;
};
const STATUS = {
  pending: ['قيد المراجعة', '#8A93A3', '#F1F3F7'],
  accepted: ['اتقبل', '#1B6AC9', '#E8F1FD'],
  preparing: ['بيتحضّر', '#B26A00', '#FFF3E0'],
  delivering: ['في الطريق', '#F2740A', '#FFF3E7'],
  delivered: ['اتسلّم', '#1B9C63', '#E7F7EF'],
  cancelled: ['ملغي', '#B3261E', '#FDECEA'],
  rejected: ['مرفوض', '#B3261E', '#FDECEA']
};
function orderCard(o) {
  const st = STATUS[String(o.status || '').toLowerCase()] || [o.status || '', '#8A93A3', '#F1F3F7'];
  const d = o.created_at ? new Date(o.created_at) : null;
  const when = d ? d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' }) + ' • ' + d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : '';
  return `<div class="oc">
    <div class="top"><b>${esc(o.business_name || 'طلب')}</b>
      <span class="st" style="color:${st[1]};background:${st[2]}">${esc(st[0])}</span></div>
    <div class="row"><span>${esc(when)}</span><span class="tot">${AR(o.total || 0)} ج.م</span></div>
    <div class="row"><span>كود: ${esc(o.code || '—')}</span></div>
  </div>`;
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
      : `<div class="gate"><b>مفيش طلبات لسه</b><p>اطلب من أي محل في الدليل وهتلاقي طلبك هنا.</p><a href="explore.html">اتفرج على الدليل</a></div>`;
  } catch (e) {
    document.getElementById('os').textContent = '';
    body.innerHTML = '<div class="gate"><p>مش قادرين نجيب الطلبات دلوقتي.</p></div>';
  }
})();

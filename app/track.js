/* تتبع الأوردر — api_order_track_full بنفس منطق TrackScreen في التطبيق */
const CODE = (qs('code') || '').trim().toUpperCase();

const PAY = { cash: 'كاش عند الاستلام', instapay: 'إنستاباي', wallet: 'محفظة إلكترونية', card: 'بطاقة' };

function hm(iso) {
  if (!iso || String(iso).length < 16) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  let h = d.getHours() % 12; if (h === 0) h = 12;
  return h + ':' + String(d.getMinutes()).padStart(2, '0') + (d.getHours() < 12 ? ' ص' : ' م');
}
function money(v) {
  const n = Number(v || 0), r = Math.round(n);
  return (Math.abs(n - r) < 0.001 ? String(r) : (Math.round(n * 10) / 10).toString()) + ' ج.م';
}

/* نفس stateKey في TrackScreen */
function stateKey(d) {
  const o = (d && d.order) || {};
  const st = String(o.status || '');
  if (st === 'done' || st === 'delivered') return 'done';
  if (st === 'rejected' || st === 'canceled' || st === 'cancelled') return 'rejected';
  const picked = !!o.picked_up_at, onway = !!o.on_way_at;
  if (picked) return onway ? 'onway' : 'picked';
  if (d && d.driver) return 'prepared';
  if (st === 'accepted' || st === 'in_progress' || st === 'on_way') return 'accepted';
  return 'waiting';
}

const STEPS = [
  ['waiting', 1, 'مستني المطعم', 'طلبك وصل للمطعم', 'مستنيين المطعم يقبل الطلب', 'المطعم لسه ماقبلش'],
  ['accepted', 2, 'المطعم قبله', 'المطعم قبل طلبك', 'بيحضر الأكل دلوقتي', 'بيتحضر'],
  ['prepared', 3, 'السواق في الطريق للمطعم', 'السواق في الطريق للمطعم', 'بيستلم الأكل ويطلعلك', 'السواق رايح المطعم'],
  ['picked', 4, 'استلم الأكل', 'السواق استلم طلبك', 'هيطلعلك في الطريق حالًا', 'اتسلم من المطعم'],
  ['onway', 5, 'في الطريق', 'طلبك في الطريق ليك', 'السواق معاك على الخريطة', 'في الطريق'],
  ['done', 6, 'اتسلّم', 'أوردرك وصل', 'اتأكد استلامك بكود التسليم', 'تم التسليم'],
  ['rejected', 0, 'ملغي', 'الأوردر اتلغى', 'لو محتاج مساعدة كلم الدعم', 'ملغي']
];

function render(d) {
  const o = (d && d.order) || {};
  const shop = (d && d.shop) || {};
  const drv = (d && d.driver) || null;
  const items = (d && d.items) || [];
  const key = stateKey(d);
  const st = STEPS.find(s => s[0] === key) || STEPS[0];
  const step = st[1];

  document.getElementById('ts').textContent = [o.code, shop.name].filter(Boolean).join(' • ');

  const tl = [
    ['اتأكد الطلب', 'المطعم استلم الطلب', o.created_at],
    ['المطعم قبله', 'الطلب دخل المطبخ', o.accepted_at],
    ['الأكل اتحضر', 'الطلب جاهز للتسليم', o.in_progress_at],
    ['السواق استلم من المطعم', 'الكابتن استلم الأكل', o.picked_up_at],
    ['السواق في الطريق ليك', drv && drv.name ? ('مع ' + drv.name + ' وفي الطريق ليك') : 'في الطريق ليك', o.on_way_at],
    ['اتسلّم', 'وقت التسليم', o.delivered_at]
  ];

  const code = d && d.code ? String(d.code) : '';
  const showCode = code.length > 0 && step >= 2 && step <= 5;

  const phoneOf = p => String(p || '').replace(/[^0-9]/g, '');
  const callBtn = p => { const n = phoneOf(p); return n ? `<a class="call" href="tel:${esc(n)}"><svg viewBox="0 0 24 24"><path d="M6.6 10.8c1.2 2.4 3.2 4.4 5.6 5.6l2-2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.5.6.6 0 1 .4 1 1V19c0 .6-.4 1-1 1C10.4 20 4 13.6 4 5.7c0-.6.4-1 1-1h3.2c.6 0 1 .4 1 1 0 1.2.2 2.4.6 3.5.1.4 0 .8-.2 1z"/></svg></a>` : ''; };
  const waBtn = p => { const n = phoneOf(p); return n ? `<a class="wa" href="https://wa.me/20${n.replace(/^0+/, '')}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14.1c-.2.6-1.2 1.2-1.7 1.2-.5.1-1 .1-1.7-.1-.4-.1-.9-.3-1.5-.6-2.7-1.2-4.4-3.9-4.5-4.1-.1-.2-1-1.4-1-2.6 0-1.2.6-1.8.9-2.1.2-.2.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 1.9c.1.2.1.4 0 .5l-.4.6c-.1.2-.3.3-.1.6.1.3.6 1.1 1.4 1.8 1 .9 1.8 1.2 2 1.3.2.1.4.1.6-.1l.8-1c.2-.2.3-.2.6-.1l1.8.9c.3.1.5.2.5.3.1.2.1.6-.1 1.2z"/></svg></a>` : ''; };

  const eta = key === 'done'
    ? ('اتسلّم ' + hm(o.delivered_at)).trim()
    : (key === 'onway' ? 'في الطريق ليك' : 'التحديث تلقائي كل شوية');

  const html = `
    <div class="hero">
      <span class="pill">${esc(st[4])}</span>
      <h2>${esc(st[2])}</h2>
      <p>${esc(st[3])}</p>
      <div class="eta"><i></i>${esc(eta)}</div>
      <div class="steps">${[1, 2, 3, 4, 5, 6].map(i => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>
    </div>

    <div class="card tl">
      <h3>مراحل الطلب</h3>
      ${tl.map((r, i) => {
        const done = (i + 1) < step, now = (i + 1) === step;
        return `<div class="row ${done ? 'done' : ''}">
          <div class="dot ${done ? 'done' : (now ? 'now' : '')}">${done ? '✓' : (i + 1)}</div>
          <div class="line"></div>
          <div class="tx"><b>${esc(r[0])}</b><span>${esc(r[1])}</span></div>
          <div class="tm">${esc(hm(r[2]))}</div>
        </div>`;
      }).join('')}
    </div>

    ${showCode ? `<div class="card">
      <h3>كود التسليم <span>${step >= 4 ? 'جاهز للتسليم' : 'قبل الاستلام'}</span></h3>
      <div class="code">${code.split('').slice(0, 6).map(c => `<b>${esc(c)}</b>`).join('')}</div>
    </div>` : ''}

    <div class="card items">
      <h3>الأوردر</h3>
      ${items.map(i => `<div class="li"><span>${esc(i.name)}<span class="q">× ${esc(i.qty)}</span></span><span>${esc(money(i.price * i.qty))}</span></div>`).join('')}
      <div class="tot"><b>الإجمالي</b><b>${esc(money(o.subtotal))}</b></div>
      <div class="tot"><b>التوصيل</b><b>${esc(money(o.delivery_fee))}</b></div>
      <div class="tot big"><b>المطلوب</b><span>${esc(money(o.total))}</span></div>
      <div class="tot"><b>الدفع</b><b>${esc(PAY[String(o.payment_method || 'cash')] || o.payment_method || '')}</b></div>
      <div class="tot"><b>العنوان</b><b style="max-width:60%;text-align:left">${esc(o.address || '')}</b></div>
    </div>

    <div class="card">
      <h3>المحل</h3>
      <div class="who">
        <div class="av"><svg viewBox="0 0 24 24"><path d="M4 9.5V19a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9.5"/><path d="M3 9.5 5 4h14l2 5.5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z"/></svg></div>
        <div class="in"><b>${esc(shop.name || '')}</b><span>${esc(shop.address || '')}</span></div>
        <div class="acts">${callBtn(shop.phone)}${waBtn(shop.phone)}</div>
      </div>
    </div>

    ${drv ? `<div class="card">
      <h3>السواق</h3>
      <div class="who">
        <div class="av"><svg viewBox="0 0 24 24"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/><path d="M4.5 20c.8-3.4 3.9-5.5 7.5-5.5s6.7 2.1 7.5 5.5"/></svg></div>
        <div class="in"><b>${esc(drv.name || '')}</b><span>${esc([drv.vehicle_no, drv.office_name].filter(Boolean).join(' • '))}</span></div>
        <div class="acts">${callBtn(drv.phone)}${waBtn(drv.phone)}</div>
      </div>
    </div>` : ''}

    <div class="card">
      <h3>رقم الأوردر</h3>
      <div class="who"><div class="in"><b>${esc(o.code || '')}</b><span>${esc(hm(o.created_at))}</span></div></div>
    </div>`;

  document.getElementById('body').innerHTML = html;
}

function errorBox(msg) {
  document.getElementById('body').innerHTML = `<div class="err"><b>${esc(msg)}</b>
    <p>اتأكد من رقم الأوردر، أو افتحه من صفحة طلباتي.</p>
    <a href="orders.html">طلباتي</a></div>`;
}

let TIMER = null;
async function load() {
  if (!CODE) { errorBox('مفيش رقم أوردر'); return; }
  try {
    const d = await rpc('api_order_track_full', { p_code: CODE, p_device: deviceId() });
    render(d);
    const key = stateKey(d);
    if (key === 'done' || key === 'rejected') { clearInterval(TIMER); TIMER = null; }
  } catch (e) {
    const m = String(e && e.message || '');
    if (/مش موجود/.test(m)) errorBox('الأوردر مش موجود');
    else if (/مش بتاع/.test(m)) errorBox('الأوردر ده مش بتاع الحساب ده');
    else errorBox('مش قادرين نجيب الأوردر دلوقتي');
  }
}

function deviceId() {
  let d = localStorage.getItem('sanad_device');
  if (!d) { d = (crypto.randomUUID ? crypto.randomUUID() : 'dev-' + Date.now()); localStorage.setItem('sanad_device', d); }
  return d;
}

navBar('orders');
load();
TIMER = setInterval(() => { if (!document.hidden) load(); }, 20000);

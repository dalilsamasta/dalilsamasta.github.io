/* السلة والطلب — api_order_create_zone (نفس DalilCart) */
const SHOP = qs('shop') || localStorage.getItem('sanad_cart_shop') || '';
const CK = 'sanad_cart_' + SHOP;
let BIZ = null, ITEMS = [], ZONES = [], ZONE = localStorage.getItem('sanad_zone') || '';
const CPK = 'sanad_coupon_' + SHOP;
let COUPON = null;      // {code, discount, title, message}
let DISCOUNT = 0, CPMSG = '';
try { const c = JSON.parse(localStorage.getItem(CPK) || 'null'); if (c && c.code) COUPON = c; } catch (e) { COUPON = null; }
try { const r = JSON.parse(localStorage.getItem(CK) || '[]'); ITEMS = Array.isArray(r) ? r : []; } catch (e) { ITEMS = []; }
const deviceId = () => {
  let d = localStorage.getItem('sanad_device');
  if (!d) { d = (crypto.randomUUID ? crypto.randomUUID() : 'dev-' + Date.now() + '-' + Math.random().toString(16).slice(2)); localStorage.setItem('sanad_device', d); }
  return d;
};
const save = () => { localStorage.setItem(CK, JSON.stringify(ITEMS)); };
const total = () => ITEMS.reduce((s, i) => s + i.qty * Number(i.price || 0), 0);
const zfee = () => { const z = ZONES.find(x => String(x.id) === String(ZONE)); return z && z.fee ? Number(z.fee) : 0; };
const grand = () => Math.max(0, total() + zfee() - (COUPON ? Number(DISCOUNT || 0) : 0));
const saveCoupon = () => { if (COUPON) localStorage.setItem(CPK, JSON.stringify(COUPON)); else localStorage.removeItem(CPK); };
const clearCoupon = () => { COUPON = null; DISCOUNT = 0; saveCoupon(); };
const count = () => ITEMS.reduce((s, i) => s + i.qty, 0);

function render() {
  const body = document.getElementById('body');
  if (!ITEMS.length) {
    body.innerHTML = '<div class="box"><p style="text-align:center;font-size:calc(22rem*var(--t));font-weight:600;color:#7C8798">السلة فاضية — اختار من منيو المحل.</p></div>';
    document.getElementById('cs').textContent = 'فاضية';
    return;
  }
  const pays = [];
  if (BIZ && BIZ.pay_cash) pays.push(['cash', 'كاش عند الاستلام']);
  if (BIZ && BIZ.pay_instapay) pays.push(['instapay', 'إنستاباي']);
  if (BIZ && BIZ.pay_wallet) pays.push(['wallet', 'محفظة إلكترونية']);
  const payKey = localStorage.getItem('sanad_pay') || (pays[0] ? pays[0][0] : 'cash');
  body.innerHTML = `
    <div class="box">
      ${ITEMS.map(i => `<div class="line">
        ${i.image ? `<img src="${esc(i.image)}" alt="">` : '<img alt="">'}
        <div class="in"><b>${esc(i.name)}</b><span>${AR(i.price)} ج.م</span></div>
        <div class="qty"><button data-dec="${i.product_id}">−</button><b>${AR(i.qty)}</b><button data-inc="${i.product_id}">+</button></div>
      </div>`).join('')}
      <div class="tot"><b>الإجمالي</b><span>${AR(total())} ج.م</span></div>
      ${zfee() ? `<div class="tot sub"><b>التوصيل</b><span>${AR(zfee())} ج.م</span></div>` : ''}
      ${COUPON && DISCOUNT > 0 ? `<div class="tot sub disc"><b>خصم (${esc(COUPON.code)})</b><span>− ${AR(DISCOUNT)} ج.م</span></div>` : ''}
      <div class="tot grand"><b>المطلوب</b><span>${AR(grand())} ج.م</span></div>
    </div>
    <div class="box">
      <label>كود الخصم</label>
      ${COUPON
        ? `<div class="cp on"><div class="in"><b>${esc(COUPON.title || COUPON.code)}</b><span>${esc(COUPON.code)}${DISCOUNT > 0 ? ' • خصم ' + AR(DISCOUNT) + ' ج.م' : ''}</span></div>
             <button class="cpx" id="cpClear">شيل</button></div>`
        : `<div class="cp"><input id="cpIn" placeholder="اكتب كود الخصم" autocomplete="off" style="flex:1"><button class="cpb" id="cpGo">تطبيق</button></div>
           <div class="cperr" id="cpErr"></div>`}
    </div>
    <div class="box">
      <label>الاسم</label><input id="nm" value="${esc(localStorage.getItem('sanad_name') || '')}" placeholder="اسمك">
      <label>التليفون</label><input id="ph" inputmode="tel" value="${esc(localStorage.getItem('sanad_phone') || '')}" placeholder="01xxxxxxxxx">
      <label>العنوان بالتفصيل</label><textarea id="ad" placeholder="الشارع، رقم العمارة، الدور، علامة مميزة">${esc(localStorage.getItem('sanad_addr') || '')}</textarea>
      <label>ملاحظات (اختياري)</label><input id="nt" placeholder="مثلاً من غير بصل">
      ${ZONES.length ? `<label>منطقة التوصيل</label><div class="pays">${ZONES.map(z => `<button class="pay ${String(z.id) === String(ZONE) ? 'on' : ''}" data-zone="${z.id}">${esc(z.name)}${z.fee ? ' • ' + AR(z.fee) + ' ج.م' : ''}</button>`).join('')}</div>` : ''}
      ${pays.length ? `<label>طريقة الدفع</label><div class="pays">${pays.map(p => `<button class="pay ${p[0] === payKey ? 'on' : ''}" data-pay="${p[0]}">${p[1]}</button>`).join('')}</div>` : ''}
    </div>
    <button class="send" id="send">أكّد الطلب • ${AR(grand())} ج.م</button>
    <div class="err" id="err"></div>`;
}

document.addEventListener('click', e => {
  const inc = e.target.closest('[data-inc]'), dec = e.target.closest('[data-dec]'), pay = e.target.closest('[data-pay]');
  if (inc) { const it = ITEMS.find(x => x.product_id === inc.dataset.inc); if (it) { it.qty++; clearCoupon(); save(); render(); } }
  if (dec) {
    const i = ITEMS.findIndex(x => x.product_id === dec.dataset.dec);
    if (i >= 0) { ITEMS[i].qty--; if (ITEMS[i].qty <= 0) ITEMS.splice(i, 1); clearCoupon(); save(); render(); }
  }
  if (pay) { localStorage.setItem('sanad_pay', pay.dataset.pay); render(); }
  const z = e.target.closest('[data-zone]');
  if (z) { ZONE = z.dataset.zone; localStorage.setItem('sanad_zone', ZONE); render(); }
  if (e.target.id === 'cpClear') { clearCoupon(); render(); }
  if (e.target.id === 'cpGo') applyCoupon();
  if (e.target.id === 'send') submit();
});

async function applyCoupon() {
  const inp = document.getElementById('cpIn'), errEl = document.getElementById('cpErr'), btn = document.getElementById('cpGo');
  const code = (inp ? inp.value : '').trim();
  errEl.textContent = '';
  if (!code) { errEl.textContent = 'اكتب كود الخصم الأول'; return; }
  btn.disabled = true; btn.textContent = 'بنطبّق…';
  try {
    const r = await rpc('api_coupon_validate', {
      p_code: code, p_business_id: SHOP || null, p_subtotal: total(), p_city_id: CITY_ID || null
    });
    if (!r || r.ok !== true) { errEl.textContent = (r && r.message) || 'الكود ده مش شغال'; btn.disabled = false; btn.textContent = 'تطبيق'; return; }
    COUPON = { code: r.code || code.toUpperCase(), title: r.title || '', discount: Number(r.discount || 0) };
    DISCOUNT = Number(r.discount || 0);
    saveCoupon(); render();
  } catch (ex) {
    errEl.textContent = 'مش قادرين نتأكد من الكود دلوقتي — جرّب تاني.';
    btn.disabled = false; btn.textContent = 'تطبيق';
  }
}

async function submit() {
  const nm = document.getElementById('nm').value.trim();
  const ph = document.getElementById('ph').value.trim();
  const ad = document.getElementById('ad').value.trim();
  const nt = document.getElementById('nt').value.trim();
  const err = document.getElementById('err');
  err.textContent = '';
  if (nm.length < 2 || ph.length < 8 || ad.length < 5) {
    err.textContent = 'اكتب اسمك وتليفونك وعنوانك بالتفصيل عشان السواق يوصلك.';
    return;
  }
  if (ZONES.length && !ZONE) { err.textContent = 'اختار منطقة التوصيل الأول.'; return; }
  const btn = document.getElementById('send');
  btn.disabled = true; btn.textContent = 'بنسجّل أوردرك…';
  localStorage.setItem('sanad_name', nm);
  localStorage.setItem('sanad_phone', ph);
  localStorage.setItem('sanad_addr', ad);
  try {
    const r = await rpc('api_order_create_zone', {
      p_business_id: SHOP,
      p_customer_name: nm,
      p_customer_phone: ph,
      p_address: ad,
      p_notes: nt,
      p_items: ITEMS.map(i => ({ product_id: i.product_id, name: i.name, price: Number(i.price || 0), qty: i.qty })),
      p_device_id: deviceId(),
      p_zone_id: ZONE || null,
      p_payment_method: localStorage.getItem('sanad_pay') || 'cash',
      p_coupon_code: COUPON && DISCOUNT > 0 ? COUPON.code : null
    });
    if (!r || r.ok === false) throw new Error((r && r.error) || 'رفض');
    localStorage.removeItem(CK);
    clearCoupon();
    document.getElementById('body').innerHTML = `<div class="done">
      <div class="ok"><svg viewBox="0 0 24 24" fill="none" stroke="#1B9C63" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l5 5 10-10"/></svg></div>
      <b>تم تسجيل أوردرك</b>
      <p>رقم الأوردر: <b>${esc(r.code || '')}</b><br>${Number(r.discount_amount || 0) > 0 ? 'الخصم: <b>− ' + AR(r.discount_amount) + ' ج.م</b><br>' : ''}الإجمالي: <b>${AR(r.total || 0)} ج.م</b><br>المكتب هيتواصل معاك لتأكيد التوصيل.</p>
      <p><a href="orders.html" style="color:#F2740A;font-weight:900">شوف طلباتي</a></p></div>`;
    document.getElementById('cs').textContent = 'تم';
  } catch (e) {
    btn.disabled = false; btn.textContent = 'أكّد الطلب • ' + AR(grand()) + ' ج.م';
    err.textContent = 'السيرفر رفض الأوردر — جرّب تاني بعد شوية.';
  }
}

(async function boot() {
  navBar('home');
  if (SHOP) {
    document.getElementById('back').href = 'shop.html?id=' + encodeURIComponent(SHOP);
    try { const b = await rest(`/businesses?select=id,name,pay_cash,pay_instapay,pay_wallet,min_order&id=eq.${encodeURIComponent(SHOP)}`); BIZ = b[0] || null; } catch (e) {}
  }
  try {
    const z = await rest('/delivery_zones?select=id,name,fee,minutes,is_active&order=name.asc&limit=100');
    ZONES = (z || []).filter(x => x.is_active !== false);
    if (ZONES.length === 1) ZONE = String(ZONES[0].id);
  } catch (e) { ZONES = []; }
  document.getElementById('cs').textContent = BIZ ? BIZ.name : `${AR(count())} صنف`;
  if (COUPON && COUPON.code && !(DISCOUNT > 0)) {
    try {
      const r = await rpc('api_coupon_validate', { p_code: COUPON.code, p_business_id: SHOP || null, p_subtotal: total(), p_city_id: CITY_ID || null });
      if (r && r.ok === true) {
        COUPON = { code: r.code || COUPON.code, title: r.title || COUPON.title || '', discount: Number(r.discount || 0) };
        DISCOUNT = Number(r.discount || 0);
        saveCoupon();
      } else {
        CPMSG = (r && r.message) || 'الكود ده مش شغال';
        clearCoupon();
      }
    } catch (e) {}
  }
  render();
  if (CPMSG) { const el = document.getElementById('cpErr'); if (el) el.textContent = CPMSG; }
})();

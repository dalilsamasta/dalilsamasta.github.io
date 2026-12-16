/* صفحة المحل — businesses + business_products + business_rating_summary */
const ID = qs('id');
const CART_KEY = 'sanad_cart_' + ID;
let BIZ = null, PRODS = [], CART = [], COUPONS = [], CP_GENERAL = false;
try { const raw = JSON.parse(localStorage.getItem(CART_KEY) || '[]'); CART = Array.isArray(raw) ? raw : []; } catch (e) { CART = []; }

const pin = '<svg viewBox="0 0 24 24" fill="none" stroke="#F2740A" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></svg>';
const clock = '<svg viewBox="0 0 24 24" fill="none" stroke="#F2740A" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3.2 2"/></svg>';
const truck = '<svg viewBox="0 0 24 24" fill="none" stroke="#F2740A" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 7.5h10v9h-10zM12.5 11h4l3 3v2.5h-7z"/><circle cx="6.5" cy="18.5" r="1.6"/><circle cx="16.5" cy="18.5" r="1.6"/></svg>';

function saveCart() { localStorage.setItem(CART_KEY, JSON.stringify(CART)); paintCart(); }
const qtyOf = id => (CART.find(x => x.product_id === id) || {}).qty || 0;
function cartTotals() {
  let n = 0, total = 0;
  CART.forEach(it => { n += it.qty; total += it.qty * Number(it.price || 0); });
  return { n, total };
}
function addItem(p) {
  const f = CART.find(x => x.product_id === p.id);
  if (f) f.qty += 1;
  else CART.push({ product_id: p.id, name: p.name, price: Number(p.price || 0), qty: 1, image: p.image_url || '' });
  saveCart();
}
function decItem(id) {
  const i = CART.findIndex(x => x.product_id === id);
  if (i < 0) return;
  CART[i].qty -= 1;
  if (CART[i].qty <= 0) CART.splice(i, 1);
  saveCart();
}
function paintCart() {
  const { n, total } = cartTotals();
  const bar = document.getElementById('cartbar');
  const main = document.querySelector('main.scroll');
  if (!n) { bar.classList.remove('show'); bar.innerHTML = ''; if (main) main.style.paddingBottom = 'calc(360rem + env(safe-area-inset-bottom))'; return; }
  bar.classList.add('show');
  if (main) main.style.paddingBottom = 'calc(480rem + env(safe-area-inset-bottom))';
  bar.innerHTML = `<b>${AR(n)} أصناف • ${AR(total)} ج.م</b><a href="cart.html?shop=${encodeURIComponent(ID)}">اعرض السلة</a>`;
}

function menuItem(p) {
  const q = qtyOf(p.id);
  const sold = p.sold_out || p.is_active === false;
  return `<div class="mi ${sold ? 'sold' : ''}">
    ${p.image_url ? `<img src="${esc(p.image_url)}" alt="" loading="lazy">` : '<img alt="">'}
    <div class="in"><b>${esc(p.name)}</b>
      ${p.description ? `<p>${esc(p.description)}</p>` : ''}
      <div class="pr">${AR(p.price)} ج.م${sold ? ' • خلص' : ''}</div></div>
    ${sold ? '' : (q ? `<div class="qty">
        <button data-dec="${p.id}">−</button><b>${AR(q)}</b><button data-inc="${p.id}">+</button>
      </div>` : `<button class="add" data-inc="${p.id}">+</button>`)}
  </div>`;
}

function render() {
  const b = BIZ || {};
  const cover = b.cover_url || b.image_url || '';
  const st = b.open_state || '';
  const cat = b._cat || '';
  const w = waNum(b);
  document.getElementById('top').innerHTML = `
    <div class="cover">
      ${cover ? `<img src="${esc(cover)}" alt="">` : ''}
      <div class="shade"></div>
      <div class="top">
        <a href="explore.html">${IC.back.replace('stroke="#fff"', 'stroke="#fff"')}</a>
      </div>
      <div class="info">
        <h1>${esc(b.name || '')}</h1>
        <div class="row">
          ${cat ? `<span class="cat">${esc(cat)}</span>` : ''}
          ${b.ratings_count ? `<span>${IC.star.replace('<svg', '<svg style="width:22rem;height:22rem;display:inline-block;vertical-align:-3rem"')} ${arNum(b.rating, 1)} (${AR(b.ratings_count)})</span>` : ''}
          ${st ? `<span class="st ${st}">${st === 'open' ? '● مفتوح الآن' : 'مقفول'}</span>` : ''}
          ${b.prep_minutes ? `<span>${AR(b.prep_minutes)} دقيقة</span>` : ''}
        </div>
      </div>
    </div>`;

  const lines = [];
  if (b.address) lines.push(`<div class="line">${pin}<span>${esc(b.address)}</span></div>`);
  if (b.opening_hours) lines.push(`<div class="line">${clock}<span>${esc(b.opening_hours)}</span></div>`);
  if (b.has_delivery) lines.push(`<div class="line">${truck}<span>توصيل متاح${b.min_order ? ' • أقل أوردر ' + AR(b.min_order) + ' ج.م' : ''}</span></div>`);

  document.getElementById('body').innerHTML = `
    ${b.description || lines.length ? `<div class="box">${b.description ? `<p>${esc(b.description)}</p>` : ''}${lines.join('')}</div>` : ''}
    <div class="acts">
      ${b.phone ? `<a class="call" href="tel:${esc(b.phone)}">${IC.call} اتصل</a>` : ''}
      ${w ? `<a class="wa" href="https://wa.me/${w}" target="_blank" rel="noopener">${IC.wa} واتساب</a>` : ''}
    </div>
    ${COUPONS.length ? `<div class="cpwrap">
      <div class="mtitle"><b>${CP_GENERAL ? 'كوبونات متاحة' : 'كوبونات المحل'}</b><span>${AR(COUPONS.length)} كوبون</span></div>
      <div class="cps">${COUPONS.map(c => {
        const val = String(c.value_type) === 'percent' ? (AR(c.value) + '%') : (AR(c.value) + ' ج.م');
        return `<button class="cp" data-cp="${esc(c.code)}" data-cpt="${esc(c.title || '')}">
          <b>${esc(c.title || c.code)}</b>
          <span>خصم ${val}${Number(c.min_order) > 0 ? ' • من ' + AR(c.min_order) + ' ج.م' : ''}</span>
          <i>${esc(c.code)}</i>
          ${c.is_admin ? '<em class="cpb">كوبون عام</em>' : ''}
        </button>`;
      }).join('')}</div>
    </div>` : ''}
    <div class="mtitle"><b>المنيو</b><span>${AR(PRODS.length)} صنف</span></div>
    <div class="menu">${PRODS.length ? PRODS.map(menuItem).join('') : '<div class="box"><p>المنيو لسه مش مرفوع.</p></div>'}</div>`;
  paintCart();
}

document.addEventListener('click', e => {
  const cp = e.target.closest('[data-cp]');
  if (cp) {
    localStorage.setItem('sanad_coupon_' + ID, JSON.stringify({ code: cp.dataset.cp, title: cp.dataset.cpt, discount: 0 }));
    cp.classList.add('picked');
    const t = cp.querySelector('i'); if (t) t.textContent = 'اتحفظ — هيتطبق في السلة';
    return;
  }
  const inc = e.target.closest('[data-inc]'), dec = e.target.closest('[data-dec]');
  if (inc) { const p = PRODS.find(x => x.id === inc.dataset.inc); if (p) { addItem(p); render(); } }
  if (dec) { decItem(dec.dataset.dec); render(); }
});

(async function boot() {
  navBar('home');
  if (!ID) { document.getElementById('body').innerHTML = '<div class="box"><p>المحل مش موجود.</p></div>'; return; }
  try {
    const [bizArr, prods, rate] = await Promise.all([
      rest(`/businesses?select=*&id=eq.${encodeURIComponent(ID)}&limit=1`),
      rest(`/business_products?select=*&business_id=eq.${encodeURIComponent(ID)}&order=sort_order.asc`).catch(() => []),
      rpc('business_rating_summary', { p_business_id: ID }).catch(() => [])
    ]);
    BIZ = (bizArr && bizArr[0]) || {};
    if (rate && rate[0]) { BIZ.rating = rate[0].avg_rating || BIZ.rating; BIZ.ratings_count = rate[0].ratings_count || BIZ.ratings_count; }
    PRODS = (prods || []).filter(p => !p.archived_at);
    if (BIZ.category_id) {
      try { const c = await rest(`/categories?select=id,name&id=eq.${BIZ.category_id}`); BIZ._cat = (c[0] || {}).name || ''; } catch (e) {}
    }
    document.title = (BIZ.name || 'المحل') + ' | سند';
    try { const cs = await rpc('api_business_coupons', { p_business_id: ID }); COUPONS = (Array.isArray(cs) ? cs : []).map(c => Object.assign({}, c, { is_admin: false })); } catch (e) { COUPONS = []; }
    if (!COUPONS.length) {
      try {
        const hc = await rpc('api_home_coupons', { p_city_id: CITY_ID });
        const gen = (Array.isArray(hc) ? hc : []).filter(c => !c.business_id || c.is_admin === true);
        COUPONS = gen.slice(0, 2).map(c => Object.assign({}, c, { is_admin: true }));
      } catch (e) { COUPONS = []; }
    }
    CP_GENERAL = COUPONS.length > 0 && COUPONS.every(c => c.is_admin);
    render();
  } catch (err) {
    document.getElementById('body').innerHTML = '<div class="box"><p>مش قادرين نحمّل المحل دلوقتي.</p></div>';
  }
})();

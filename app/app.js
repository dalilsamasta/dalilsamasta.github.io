/* ============================================================
   سند — نسخة الويب من الهوم (نسخة طبق الأصل من التطبيق)
   نفس الـRPCs ونفس الترتيب ونفس المقاسات (1rem = 1px تصميم / 1080)
   ============================================================ */
const SB = 'https://gqpaeycopasvkyqziivt.supabase.co';
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxcGFleWNvcGFzdmt5cXppaXZ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0MDk5NTcsImV4cCI6MjExMTk4NTk1N30.-hIqUZ6blcFRGceDBzNoGzrxfbQD9qxESLZX8DGgO-k';

const STRIPS = new URLSearchParams(location.search).has('strips');
const DESIGN_ORDER = ['categories','quick_services','custom_banner','nearby','order_again',
  'ads_slider','offers_slider','top_ordered','new_in_city','shop_signup','emergency_strip','text'];

const AR = s => String(s == null ? '' : s)
  .replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[+d]).replace(/\./g, '٫');
const arNum = (v, dec) => AR(dec > 0 ? Number(v).toFixed(dec) : String(Math.round(v)));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function rpc(fn, body) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {})
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

/* ---------------- أيقونات ---------------- */
const IC = {
  pin: `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></svg>`,
  bell: `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 1 0-12 0c0 6-2.4 7-2.4 7h16.8S18 14 18 8"/><path d="M10.3 20.5a2 2 0 0 0 3.4 0"/></svg>`,
  chev: (c, w) => `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="${w||2.4}" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>`,
  mag: `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round"><circle cx="10.6" cy="10.6" r="6.2"/><path d="M15.1 15.1L19.7 19.7"/></svg>`,
  sliders: `<svg viewBox="0 0 24 24" fill="none" stroke="#8A93A3" stroke-width="1.9" stroke-linecap="round"><path d="M3.4 5.8h17.2M3.4 12h17.2M3.4 18.2h17.2"/><circle cx="7.7" cy="5.8" r="1.8" fill="#8A93A3" stroke="none"/><circle cx="15.8" cy="12" r="1.8" fill="#8A93A3" stroke="none"/><circle cx="10.1" cy="18.2" r="1.8" fill="#8A93A3" stroke="none"/></svg>`,
  star: `<svg viewBox="0 0 24 24" fill="#FFB300"><path d="M12 2.4l2.9 6.1 6.7.9-4.9 4.7 1.2 6.6L12 17.5 6.1 20.7l1.2-6.6L2.4 9.4l6.7-.9z"/></svg>`,
  shop: `<svg viewBox="0 0 64 64" fill="none"><defs><linearGradient id="sg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F98A2B"/><stop offset="1" stop-color="#F2740A"/></linearGradient><linearGradient id="sg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22356B"/><stop offset="1" stop-color="#14224A"/></linearGradient></defs><path d="M12 26h40v24a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4z" fill="url(#sg2)"/><path d="M10 14h44l4 10a8 8 0 0 1-7 6 8 8 0 0 1-7-6 8 8 0 0 1-7 6 8 8 0 0 1-7-6 8 8 0 0 1-7 6 8 8 0 0 1-7-6 8 8 0 0 1-7 6 8 8 0 0 1-6-5z" fill="url(#sg1)"/><rect x="25" y="34" width="14" height="20" rx="2" fill="#F4F6FB"/></svg>`,
  emerg: `<svg viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="27" fill="rgba(255,255,255,.16)"/><path d="M32 17l13 24H19z" fill="#fff"/><path d="M32 27v7" stroke="#7E1620" stroke-width="3.4" stroke-linecap="round"/><circle cx="32" cy="38.6" r="1.9" fill="#7E1620"/></svg>`,
  tabHome: (on) => `<svg viewBox="0 0 24 24" fill="${on?'#F2740A':'none'}" stroke="${on?'#F2740A':'#9AA5B5'}" stroke-width="1.7" stroke-linejoin="round"><path d="M3.2 10.4L12 3.4l8.8 7v9.2a1.6 1.6 0 0 1-1.6 1.6H4.8a1.6 1.6 0 0 1-1.6-1.6z"/></svg>`,
  tabGuide: `<svg viewBox="0 0 24 24" fill="none" stroke="#9AA5B5" stroke-width="1.7" stroke-linejoin="round"><rect x="3.2" y="3.2" width="7.4" height="7.4" rx="1.8"/><rect x="13.4" y="3.2" width="7.4" height="7.4" rx="1.8"/><rect x="3.2" y="13.4" width="7.4" height="7.4" rx="1.8"/><rect x="13.4" y="13.4" width="7.4" height="7.4" rx="1.8"/></svg>`,
  tabRide: `<svg viewBox="0 0 24 24" fill="none" stroke="#9AA5B5" stroke-width="1.7" stroke-linejoin="round"><path d="M4 16.5V11l2.2-4.3A1.7 1.7 0 0 1 7.7 5.8h8.6a1.7 1.7 0 0 1 1.5 .9L20 11v5.5"/><path d="M3.4 16.5h17.2"/><circle cx="7.4" cy="17.4" r="1.9"/><circle cx="16.6" cy="17.4" r="1.9"/></svg>`,
  tabOrders: `<svg viewBox="0 0 24 24" fill="none" stroke="#9AA5B5" stroke-width="1.7" stroke-linejoin="round"><path d="M6 3.4h12v17.2l-3-1.9-3 1.9-3-1.9-3 1.9z"/><path d="M9.2 8.4h5.6M9.2 12.2h5.6" stroke-linecap="round"/></svg>`,
  tabAccount: `<svg viewBox="0 0 24 24" fill="none" stroke="#9AA5B5" stroke-width="1.7" stroke-linejoin="round"><circle cx="12" cy="8.4" r="3.9"/><path d="M4.6 20.2c.7-3.7 3.7-5.9 7.4-5.9s6.7 2.2 7.4 5.9" stroke-linecap="round"/></svg>`
};

/* ---------------- أدوات ---------------- */
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const spillCls = c => (c === 'navy' ? 'navy' : c === 'red' ? 'red' : c === 'green' ? 'green' : 'orange');

/* عنوان قسم: [شوف الكل ‹] ..... [شارة] [العنوان] */
function sectionTitle(s, small, noMore) {
  const badge = s.badge_active && s.badge ? `<span class="spill ${spillCls(s.badge_color)}">${esc(s.badge)}</span>` : '';
  return `<div class="stitle">
    <div class="right"><h2 class="${small ? 'sm' : ''}">${esc(s.title || '')}</h2>${badge}</div>
    ${noMore ? '' : `<a class="more" href="explore.html">شوف الكل ${IC.chev('#7C8798', 2.6)}</a>`}
  </div>`;
}

/* ---------------- الهيدر ---------------- */
function buildHeader(city) {
  const name = (localStorage.getItem('sanad_name') || 'محمد').trim();
  const hdr = document.getElementById('hdr');
  hdr.innerHTML = `
    <div class="navy">
      <div class="rings"><i style="width:36vw;height:36vw"></i><i style="width:47vw;height:47vw"></i><i style="width:58vw;height:58vw"></i></div>
      <div class="toprow">
        <button class="chip">
          <span class="pin">${IC.pin}</span>
          <span class="city">${esc(city.name)}</span>
          ${city.governorate ? `<span class="gov">&nbsp;· ${esc(city.governorate)}</span>` : ''}
          <span class="chev">${IC.chev('#fff', 2.6)}</span>
        </button>
        <span class="spacer"></span>
        <button class="bell">${IC.bell}<span class="dot"></span></button>
      </div>
      <div class="greet" id="greet">
        <h1>مساء الخير يا ${esc(name)}</h1>
        <p>إيه اللي محتاجه النهاردة؟ كل حاجة في ${esc(city.name || 'مدينتك')} هنا.</p>
      </div>
    </div>
    <div class="searchwrap">
      <a class="search" href="explore.html">
        <span class="go">${IC.mag}</span>
        <span class="ph">دور على مطعم، كافيه، سوبر ماركت...</span>
        <span class="filters">${IC.sliders}</span>
      </a>
    </div>`;
  const syncPad = () => {
    const sc = document.getElementById('scroll');
    if (sc) sc.style.paddingTop = hdr.offsetHeight + 'px';
  };
  requestAnimationFrame(syncPad);
  if (window.ResizeObserver) new ResizeObserver(syncPad).observe(hdr);
  window.addEventListener('load', syncPad);
  setTimeout(syncPad, 400); setTimeout(syncPad, 1200);
}

/* ---------------- كارتا المشوار واسأل سند ---------------- */
function pairRow(trip, ask) {
  ask = ask || { title: 'اسأل سند', subtitle: 'قولّه محتاج إيه وهو يدلّك على الأحسن.' };
  trip = trip || { title: 'اطلب مشوار أو رحلة', subtitle: 'توصيل ومشاوير داخل المدينة' };
  const askBadge = ask.badge_active && ask.badge ? ask.badge : 'جديد';
  const tripBadge = trip.badge_active && trip.badge ? trip.badge : 'سريع';
  const rings = [190, 260, 330].map((d, i) =>
    `<i style="width:${d}rem;height:${d}rem;left:${-d / 2 + 60}rem;bottom:${-d / 2 + 40}rem"></i>`).join('');
  return el(`<div class="sec first"><div class="pair">
    <div class="ask"><div class="cardshell">
      <span class="badge navy">${esc(askBadge)}</span>
      <div class="card">
        <div class="in">
          <div class="ttl">${esc(ask.title || 'اسأل سند')}</div>
          <div class="sub">${esc(ask.subtitle || 'قولّه محتاج إيه وهو يدلّك على الأحسن.')}</div>
          <span class="btn">ابدأ الكلام ‹</span>
        </div>
      </div>
      <img class="mascot" src="assets/mascot.png" alt="">
    </div></div>
    <div class="trip"><div class="cardshell">
      <span class="badge orange">${esc(tripBadge)}</span>
      <div class="card">
        <div class="rings2">${rings}</div>
        <img class="taxi" src="assets/taxi.png" alt="">
        <div class="in">
          <div class="ttl">${esc(trip.title || 'اطلب توصيله')}</div>
          <div class="sub">${esc(trip.subtitle || 'توصيل ومشاوير داخل المدينة')}</div>
          <span class="btn">اطلب ‹</span>
        </div>
      </div>
    </div></div>
  </div></div>`);
}

/* ---------------- التصنيفات ---------------- */
function categories(s) {
  const items = (s.items || []).slice(0, 8);
  if (!items.length) return null;
  const cells = items.map(o => {
    const img = o.image_url ? `<img src="${esc(o.image_url)}" alt="">`
      : `<span class="emo">${esc(o.icon || '🍽️')}</span>`;
    let badge = o.badge || '';
    if (!badge) {
      const nm = o.name || '';
      if (nm.includes('مطاعم')) badge = 'سريع';
      else if (nm.includes('كافيه')) badge = 'جديد';
      else if (nm.includes('صيدل')) badge = 'جديد';
      else if (nm.includes('مخبوزات')) badge = 'طازة';
    }
    const b = badge && badge !== 'null'
      ? `<span class="b ${spillCls(o.badge_color || 'navy')}">${esc(badge)}</span>` : '';
    return `<a class="cat" href="category.html?id=${encodeURIComponent(o.id)}">${b}<div class="tile">${img}<b>${esc(o.name)}</b></div></a>`;
  }).join('');
  return el(`<div class="sec">
    ${sectionTitle({ title: s.title, badge: s.badge, badge_color: s.badge_color, badge_active: s.badge_active }, true, true)}
    <div class="cats">${cells}</div>
  </div>`);
}

/* ---------------- قريب منك ---------------- */
function nearby(s) {
  const items = s.items || [];
  if (!items.length) return null;
  const showDist = !(s.settings && s.settings.show_distance === false);
  const W = 526, H = Math.round(526 * 0.70);
  const cards = items.map(o => {
    const meta = [];
    if (o.category_name) meta.push(o.category_name);
    if (showDist && o.distance_km != null && o.distance_km >= 0) meta.push('⌖ ' + arNum(o.distance_km, 1) + ' كم');
    const st = o.open_state;
    const pill = (st && st !== 'null')
      ? `<span class="open ${String(st).toLowerCase() === 'open' ? 'on' : 'off'}">${String(st).toLowerCase() === 'open' ? '● مفتوح' : 'مقفول'}</span>` : '';
    return `<a class="near" href="shop.html?id=${encodeURIComponent(o.id || '')}" style="--w:${W}rem;--h:${H}rem">
      <img src="${esc(o.image_url || o.cover_url || '')}" alt="">
      <div class="shade"></div>
      ${pill}
      <div class="info"><b>${esc(o.name)}</b>${meta.length ? `<span>${esc(meta.join('  •  '))}</span>` : ''}</div>
    </a>`;
  }).join('');
  return el(`<div class="sec bleed nearby">
    <div style="padding:0 44rem">${sectionTitle({ title: s.title, badge: s.badge, badge_color: s.badge_color, badge_active: s.badge_active })}</div>
    <div class="hrow">${cards}</div>
  </div>`);
}

/* ---------------- خدمات سريعة ---------------- */
const QS_FALLBACK = [['سباك'], ['كهربائي'], ['نجار'], ['تكييف'], ['نقل أثاث']];
function quickServices(s) {
  const items = s.items || [];
  const useApi = items.length > 0;
  if (!useApi && !(s.settings && s.settings.show_all)) return null;
  const list = useApi ? items : QS_FALLBACK.map(x => ({ label: x[0], icon: '' }));
  const row = list.map(o => {
    const label = o.label || o.name || '';
    const icon = o.icon || '';
    let inner;
    if (icon && icon.includes('/')) inner = `<img src="${esc(icon)}" alt="">`;
    else if (icon && icon.endsWith('.png')) inner = '';
    else inner = `<span class="emo">${esc(icon || '•')}</span>`;
    return `<a class="it" href="explore.html?spec=${encodeURIComponent(o.dir_specialty_id || o.specialty_id || '')}"><div class="cir">${inner}</div><b>${esc(label)}</b></a>`;
  }).join('');
  return el(`<div class="sec">
    ${s.title ? sectionTitle({ title: s.title, badge: s.badge, badge_color: s.badge_color, badge_active: s.badge_active }) : ''}
    <div class="qs">${row}</div>
  </div>`);
}

/* رابط البنر حسب style — نفس SanadAdsSlider */
function adHref(o) {
  const t = String(o.target || '').trim();
  if (/^https?:/i.test(t)) return t;
  const biz = o.business_id || o.shop_id || '';
  if (biz) return 'shop.html?id=' + encodeURIComponent(biz);
  const st = String(o.style || '').toLowerCase();
  if (st === 'jobs') return 'explore.html';
  if (st === 'shop_signup') return 'explore.html';
  if (st === 'service' || st === 'new_shop' || st === 'brand') return 'explore.html';
  return 'explore.html';
}

/* ---------------- سلايدر البنرات ---------------- */
function adsSlider(s) {
  const items = s.items || [];
  if (!items.length) return null;
  const W = 1080 - 44 * 2, H = Math.round(W * 400 / 1080);
  const cards = items.map(o => {
    if (o.image_url && o.image_url !== 'null') {
      return `<a class="card2" href="${adHref(o)}" style="--w:${W}rem;--h:${H}rem"><img src="${esc(o.image_url)}" alt=""></a>`;
    }
    return `<a class="card2" href="${adHref(o)}" style="--w:${W}rem;--h:${H}rem">
      <div style="position:absolute;inset:0;background:linear-gradient(180deg,#22356B,#0E1830)"></div>
      <div style="position:absolute;left:0;right:0;bottom:0;padding:0 26rem 24rem;color:#fff">
        <div style="font-size:calc(38rem * var(--t));font-weight:900">${esc(o.title || '')}</div>
        <div style="font-size:calc(23rem * var(--t));font-weight:500;color:#DCE6F5;margin-top:6rem">${esc(o.description || o.subtitle || '')}</div>
      </div></a>`;
  }).join('');
  const dots = items.map((_, i) => `<i class="${i === 0 ? 'on' : ''}"></i>`).join('');
  const node = el(`<div class="sec ads">
    ${s.title ? sectionTitle({ title: s.title, badge: s.badge, badge_color: s.badge_color, badge_active: s.badge_active }) : ''}
    <div class="hrow" id="adsrow">${cards}</div>
    <div class="dots" id="adsdots">${dots}</div>
  </div>`);
  return node;
}

/* ---------------- العروض ---------------- */
function offersSlider(s) {
  const items = s.items || [];
  if (!items.length) return null;
  const cards = items.map(o => {
    const sub = o.description || o.subtitle || '';
    return `<a class="offer" href="shop.html?id=${encodeURIComponent(o.business_id || o.shop_id || '')}" style="--w:396rem;--h:200rem">
      <img src="${esc(o.image_url || '')}" alt="">
      <div class="shade"></div>
      <span class="tag">عرض</span>
      <div class="info"><b>${esc(o.title || o.name || '')}</b>${sub && sub !== 'null' ? `<span>${esc(sub)}</span>` : ''}</div>
    </a>`;
  }).join('');
  return el(`<div class="sec offers">
    ${sectionTitle({ title: s.title, badge: s.badge, badge_color: s.badge_color, badge_active: s.badge_active })}
    <div class="hrow">${cards}</div>
  </div>`);
}

/* ---------------- الأكثر طلبًا ---------------- */
function topOrdered(s) {
  const items = s.items || [];
  if (!items.length) return null;
  const rows = items.map((o, i) => {
    const rank = i + 1;
    const orders = o.orders_count || 0;
    return `<a class="srow" href="shop.html?id=${encodeURIComponent(o.id || '')}">
      <div class="info">
        <b>${esc(o.name)}</b>
        ${o.category_name && o.category_name !== 'null' ? `<span>${esc(o.category_name)}</span>` : ''}
        <div class="rate">${IC.star}<b>${arNum(o.rating || 0, 1)}</b>${orders > 0 ? `<span>${AR(orders)} طلب</span>` : ''}</div>
      </div>
      <img class="thumb" src="${esc(o.image_url || o.cover_url || '')}" alt="">
      <div class="rank ${rank === 1 ? 'first' : ''}">${AR(rank)}</div>
    </a>`;
  }).join('');
  return el(`<div class="sec">
    ${sectionTitle({ title: s.title, badge: s.badge, badge_color: s.badge_color, badge_active: s.badge_active })}
    <div class="${STRIPS ? 'rowscroll' : 'rowsbox'}">${rows}</div>
  </div>`);
}

/* ---------------- جديد في المدينة ---------------- */
function newInCity(s) {
  const items = s.items || [];
  if (!items.length) return null;
  const rows = items.map(o => {
    let cat = o.category_name || '';
    const area = o.area_name || '';
    if (area && area !== 'null') cat = cat ? cat + ' • ' + area : area;
    let sub = cat;
    if (o.distance_km != null && o.distance_km >= 0) {
      sub = (cat ? cat + ' • ' : '') + arNum(o.distance_km, 1) + ' كم';
    }
    return `<a class="srow" href="shop.html?id=${encodeURIComponent(o.id || '')}">
      <div class="info"><b>${esc(o.name)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>
      <img class="thumb" src="${esc(o.image_url || o.cover_url || '')}" alt="">
      <span class="new">جديد</span>
    </a>`;
  }).join('');
  return el(`<div class="sec">
    ${sectionTitle({ title: s.title, badge: s.badge, badge_color: s.badge_color, badge_active: s.badge_active })}
    <div class="${STRIPS ? 'rowscroll' : 'rowsbox'}">${rows}</div>
  </div>`);
}

/* ---------------- عندك محل؟ ---------------- */
function shopSignup(s) {
  return el(`<div class="sec"><div class="shop">
    <span class="ic">${IC.shop}</span>
    <div class="info">
      <b>${esc(s.title || 'عندك محل؟')}</b>
      <span>${esc(s.subtitle || 'ضيفه على سند وخلي الناس تلاقيه')}</span>
    </div>
    <span class="btn">ضيف محلك</span>
  </div></div>`);
}

/* ---------------- أرقام الطوارئ ---------------- */
function emergencyStrip(s) {
  const items = s.items || [];
  let sub = s.subtitle || '';
  if (!sub && items.length) sub = items.map(o => o.name).filter(Boolean).join(' • ');
  if (!sub) sub = 'إسعاف • مطافي • شرطة';
  return el(`<div class="sec"><div class="emerg">
    <span class="ic">${IC.emerg}</span>
    <div class="info"><b>${esc(s.title || 'أرقام الطوارئ')}</b><span>${esc(sub)}</span></div>
    <span class="btn">كل الأرقام</span>
  </div></div>`);
}


/* ---------------- اطلب تاني ---------------- */
function orderAgain(s) {
  const items = s.items || [];
  if (!items.length) return null;
  const rows = items.map(o => {
    const name = o.business_name || o.shop_name || o.name || '';
    const last = o.last_items || o.items_summary || '';
    const times = o.orders_count || o.times || 1;
    return `<a class="srow" href="shop.html?id=${encodeURIComponent(o.business_id || o.id || '')}">
      <div class="info"><b>${esc(name)}</b>
        ${last ? `<span>${esc(last)}</span>` : ''}
        <div class="again">طلبت <b>${AR(times)}</b> مرات</div>
      </div>
      <img class="thumb sm" src="${esc(o.image_url || o.business_image || '')}" alt="">
      <span class="mini orange">اطلب تاني</span>
    </a>`;
  }).join('');
  return el(`<div class="sec">
    ${sectionTitle({ title: s.title, badge: s.badge, badge_color: s.badge_color, badge_active: s.badge_active })}
    <div>${rows}</div>
  </div>`);
}

/* ---------------- بنر مخصص ---------------- */
const GROW_BANNER = 'https://gqpaeycopasvkyqziivt.supabase.co/storage/v1/object/public/code/banner-grow-1.png';
function customBanner(s) {
  const st = s.settings || {};
  let img = st.image_url || '', title = s.title || '', sub = s.subtitle || '';
  let cta = st.cta || '', link = st.link || '';
  const items = s.items || [];
  if (items.length) {
    const o = items[0] || {};
    img = o.image_url || ''; title = o.title || ''; sub = o.subtitle || '';
    cta = o.button_text || o.cta || ''; link = o.target || o.link_url || o.link || '';
  }
  const hasImg = !!(img && String(img).trim());
  const hasText = !!(title || sub || cta);
  if (!hasImg && !hasText) return null;
  return el(`<div class="sec"><div class="cbanner">
    ${hasImg ? `<img src="${esc(img)}" alt="">` : ''}
    ${hasText ? `<div class="shade"></div><div class="cbinfo">
      ${title ? `<b>${esc(title)}</b>` : ''}
      ${sub ? `<span>${esc(sub)}</span>` : ''}
      ${cta ? `<i>${esc(cta)}</i>` : ''}
    </div>` : ''}
  </div></div>`);
}

/* ---------------- نص حر ---------------- */
function textSection(s) {
  const st = s.settings || {};
  const body = st.body || s.subtitle || '';
  if (!body) return null;
  return el(`<div class="sec"><div class="tsec">
    ${s.title ? `<b>${esc(s.title)}</b>` : ''}
    <span>${esc(body)}</span>
  </div></div>`);
}

/* بنر «نكبر مع بعض» — نفس بديل التطبيق لما مفيش بنر من اللوحة */
function growBanner() {
  return el(`<div class="sec"><div class="cbanner grow"><img src="${GROW_BANNER}" alt=""></div></div>`);
}

/* ---------------- الرسم ---------------- */
const RENDER = {
  categories, nearby, quick_services: quickServices, ads_slider: adsSlider,
  offers_slider: offersSlider, top_ordered: topOrdered, new_in_city: newInCity,
  shop_signup: shopSignup, emergency_strip: emergencyStrip,
  order_again: orderAgain, custom_banner: customBanner, text: textSection
};

function designIndex(t) { const i = DESIGN_ORDER.indexOf(t); return i < 0 ? 900 : i; }

function buildSections(list) {
  const content = document.getElementById('content');
  content.innerHTML = '';
  const box = document.createElement('div');
  box.style.display = 'flex'; box.style.flexDirection = 'column';
  content.appendChild(box);

  const find = t => list.find(s => s.type === t);
  box.appendChild(pairRow(find('trip_card'), find('ask_sanad')));

  const views = [];
  let sawBanner = false, sawShop = false, quickView = null, emergView = null;
  list.forEach(s => {
    if (s.type === 'trip_card' || s.type === 'ask_sanad') return;
    const fn = RENDER[s.type];
    if (!fn) return;
    let v = null;
    try { v = fn(s); } catch (e) { console.warn('section failed', s.type, e); }
    if (!v) return;
    if (s.type === 'custom_banner' || s.type === 'ads_slider') sawBanner = true;
    if (s.type === 'shop_signup') sawShop = true;
    if (s.type === 'quick_services') quickView = v;
    if (s.type === 'emergency_strip') emergView = v;
    views.push(v);
  });
  // نفس بدائل التطبيق: بنر «نكبر مع بعض» وكارت «عندك محل؟» لو اللوحة مبعتتهمش
  if (!sawBanner) {
    const at = quickView ? views.indexOf(quickView) + 1 : views.length;
    views.splice(at, 0, growBanner());
  }
  if (!sawShop) {
    const at = emergView ? views.indexOf(emergView) : views.length;
    views.splice(at < 0 ? views.length : at, 0,
      shopSignup({ title: 'عندك محل؟', subtitle: 'ضيفه على سند وخلي الناس تلاقيه' }));
  }
  views.forEach(v => box.appendChild(v));

  // حركة انطواء الترحيب مع السكرول (زي التطبيق)
  const greet = document.getElementById('greet');
  if (greet && !window._hooked) {
    window._hooked = true;
    const nat = greet.offsetHeight;
    greet.dataset.nat = nat;
    let collapsed = false;
    window.addEventListener('scroll', () => {
      const y = window.scrollY;
      const want = collapsed ? y > 0 : y > 60 * parseFloat(getComputedStyle(document.documentElement).fontSize);
      if (want !== collapsed) {
        collapsed = want;
        greet.style.height = (collapsed ? 0 : nat) + 'px';
        greet.style.opacity = collapsed ? 0 : 1;
        const hd = document.getElementById('hdr');
        const sc = document.getElementById('scroll');
        if (hd && sc) sc.style.paddingTop = hd.offsetHeight + 'px';
      }
    }, { passive: true });
  }
  startAds();
}

/* سلايدر البنرات: يبدأ من اليمين وبيتقلب لوحده كل ٥ ثواني */
function startAds() {
  const row = document.getElementById('adsrow');
  const dots = document.getElementById('adsdots');
  if (!row || !dots) return;
  const cards = [...row.children];
  if (cards.length < 2) return;
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
  const step = () => cards[0].offsetWidth + (12 * rem());
  let i = 0, timer = null, paused = false;

  const paint = () => {
    [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i));
  };
  const go = (n) => {
    i = ((n % cards.length) + cards.length) % cards.length;
    row.scrollTo({ left: -i * step(), behavior: 'smooth' });
    paint();
  };
  const tick = () => { if (!paused) go(i + 1); };
  row.scrollTo({ left: 0 });
  paint();
  timer = setInterval(tick, 5000);
  row.addEventListener('pointerdown', () => { paused = true; });
  row.addEventListener('pointerup', () => { paused = false; });
  row.addEventListener('pointercancel', () => { paused = false; });
  row.addEventListener('scroll', () => {
    const idx = Math.round(Math.abs(row.scrollLeft) / step());
    if (idx !== i && idx >= 0 && idx < cards.length) { i = idx; paint(); }
  }, { passive: true });
}

/* ---------------- التشغيل ---------------- */
(async function boot() {
  const bar = document.getElementById('bar');
  const NAVBASE = SB + '/storage/v1/object/public/business-images/';
  const NAV = [
    { label: 'دليلك', svg: IC.tabGuide, img: 'guide.png' },
    { label: 'توصيلة', svg: IC.tabRide, img: 'delivery.png' },
    { label: 'الرئيسية', home: true },
    { label: 'طلبات', svg: IC.tabOrders, img: 'orders.png' },
    { label: 'حسابي', svg: IC.tabAccount, img: 'account.png' }
  ];
  bar.innerHTML = NAV.map(t => t.home
    ? `<div class="tab home"><span class="ic"></span><b>${t.label}</b></div>`
    : `<div class="tab"><span class="ic">${t.svg}<img src="${NAVBASE}${t.img}" alt=""
         onload="this.previousElementSibling.style.display='none'" onerror="this.remove()"></span><b>${t.label}</b></div>`
  ).join('') + '<div class="falcon"><img src="assets/falcon.png" alt="سند"></div>';

  let city = { id: 1, name: 'سمسطا', governorate: 'بني سويف' };
  try {
    const cities = await rpc('api_cities', {});
    const q = new URLSearchParams(location.search).get('city');
    const pick = (q && cities.find(c => String(c.id) === q)) ||
      cities.find(c => c.is_default) || cities[0];
    if (pick) city = pick;
  } catch (e) { console.warn('cities failed', e); }
  buildHeader(city);

  try {
    const arr = await rpc('api_home_sections', { p_city_id: city.id });
    const seen = new Set();
    const list = [];
    arr.forEach(o => {
      if (!o || o.status === 'hidden') return;
      if (seen.has(o.type)) return;
      seen.add(o.type);
      list.push(o);
    });
    list.sort((a, b) => (a.sort - b.sort) || (designIndex(a.type) - designIndex(b.type)));
    buildSections(list);
    document.getElementById('skel').style.display = 'none';
  } catch (e) {
    document.getElementById('skel').style.display = 'none';
    document.getElementById('content').innerHTML =
      '<div style="padding:60rem 0;text-align:center;font-size:calc(24rem * var(--t));font-weight:500;color:#7C8798">مش قادرين نجيب الصفحة دلوقتي، جرّب تاني</div>';
  }
})();

/* سند — صفحة الدليل (نفس DalilExplore): كل حاجة من السيرفر */
const SB = 'https://gqpaeycopasvkyqziivt.supabase.co';
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxcGFleWNvcGFzdmt5cXppaXZ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0MDk5NTcsImV4cCI6MjExMTk4NTk1N30.-hIqUZ6blcFRGceDBzNoGzrxfbQD9qxESLZX8DGgO-k';
const IMG = SB + '/storage/v1/object/public/business-images/';
const CITY = localStorage.getItem('sanad_city') || 'سمسطا';
const AR = s => String(s == null ? '' : s).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[+d]);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function rpc(fn, body) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!r.ok) throw new Error(fn + ' ' + r.status);
  return r.json();
}

/* الاسم → أيقونة الطوارئ (زي مطابقة التطبيق) */
function emgIcon(name) {
  const n = String(name || '');
  if (/نجدة|شرطة سياحة/.test(n) && /سياحة/.test(n)) return 'emg-tourism';
  if (/مرور/.test(n)) return 'emg-traffic';
  if (/نجدة|شرطة/.test(n)) return 'emg-police';
  if (/إسعاف|اسعاف/.test(n)) return 'emg-ambulance';
  if (/مطاف|حريق|حماية مدنية/.test(n)) return 'emg-fire';
  if (/غاز/.test(n)) return 'emg-gas';
  if (/كهرب/.test(n)) return 'emg-electric';
  if (/مياه|مياة/.test(n)) return 'emg-water';
  if (/صحة|صحه/.test(n)) return 'emg-health';
  return 'emg-unified';
}
const wa = (o) => {
  const raw = String(o.whatsapp || o.phone || '').replace(/[^0-9]/g, '');
  if (!raw) return '';
  return '20' + raw.replace(/^0+/, '');
};

const S = { q: '', group: 0, spec: 0, open: false };
let HOME = null, SPECS = {}, EMG = [];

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
  const inRange = a <= b ? (mins >= a && mins <= b) : (mins >= a || mins <= b);
  return inRange ? 'open' : 'closed';
}

function bar() {
  const NAV = [
    { label: 'دليلك', img: 'guide.png', on: true },
    { label: 'توصيلة', img: 'delivery.png' },
    { label: 'الرئيسية', home: true },
    { label: 'طلبات', img: 'orders.png' },
    { label: 'حسابي', img: 'account.png' }
  ];
  document.getElementById('bar').innerHTML = NAV.map(t => t.home
    ? `<div class="tab home"><span class="ic"></span><b style="color:#69738C">${t.label}</b></div>`
    : `<div class="tab"><span class="ic"><img src="${IMG}${t.img}" alt=""></span><b style="${t.on ? 'color:#E07A00' : ''}">${t.label}</b></div>`
  ).join('') + `<a class="falcon" href="./"><img src="assets/falcon.png" alt="سند"></a>`;
}

function renderEmg() {
  const box = document.getElementById('emg');
  if (!EMG.length) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="emg">
    <div class="emgt">أرقام الطوارئ</div>
    <div class="emgrow">${EMG.map(o => `<a class="emgc" href="tel:${esc(o.phone || '')}">
      <img src="${IMG}${emgIcon(o.name)}.png" alt="">
      <b>${esc(o.name)}</b><span>${esc(o.phone || '')}</span></a>`).join('')}</div>
  </div>`;
}

function renderChips() {
  const gs = (HOME.groups || []);
  document.getElementById('chips').innerHTML =
    `<button class="chipf ${!S.group && !S.spec && !S.open ? 'on' : ''}" data-all>الكل</button>` +
    gs.map(g => `<button class="chipf ${S.group === g.id ? 'on' : ''}" data-g="${g.id}">${esc(g.name)}</button>`).join('') +
    `<button class="chipf org ${S.open ? 'on' : ''}" data-open>مفتوح دلوقتي</button>`;
}

function renderGroups() {
  const gs = (HOME.groups || []);
  document.getElementById('body').innerHTML = gs.map(g => `
    <div class="gsec">
      <div class="ghead"><img src="${esc(g.icon || '')}" alt=""><b>${esc(g.name)}</b><i>${AR(g.count || 0)}</i></div>
      <div class="specs">${(g.specs || []).map(sp => `
        <button class="spec ${sp.count > 0 ? '' : 'off'}" data-spec="${sp.id}" data-g="${g.id}">
          <img src="${esc(sp.icon || '')}" alt=""><b>${esc(sp.name)}</b>
          <span>${sp.count > 0 ? AR(sp.count) + ' مدخل' : 'لسه فاضي'}</span>
        </button>`).join('')}</div>
    </div>`).join('');
}

function renderResults(list) {
  const body = document.getElementById('body');
  if (!list.length) { body.innerHTML = '<div class="empty">مفيش نتايج بالفلتر ده</div>'; return; }
  body.innerHTML = `<div class="res">${list.map(o => {
    const st = openState(o);
    const icon = SPECS[o.spec_id] || '';
    const sub = [o.spec, o.area].filter(Boolean).join(' • ');
    const w = wa(o);
    return `<div class="rc">
      <div class="ic">${icon ? `<img src="${esc(icon)}" alt="">` : ''}</div>
      <div class="in"><b>${esc(o.name)}</b><span>${esc(sub)}</span>
        ${st ? `<span class="st ${st}">${st === 'open' ? '● مفتوح' : 'مقفول'}</span>` : ''}</div>
      <div class="acts">
        ${o.phone ? `<a class="call" href="tel:${esc(o.phone)}"><svg viewBox="0 0 24 24" fill="#fff"><path d="M6.6 10.8c1.2 2.4 3.2 4.4 5.6 5.6l2-2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.5.6.6 0 1 .4 1 1V19c0 .6-.4 1-1 1C10.4 20 4 13.6 4 5.7c0-.6.4-1 1-1h3.2c.6 0 1 .4 1 1 0 1.2.2 2.4.6 3.5.1.4 0 .8-.2 1z"/></svg></a>` : ''}
        ${w ? `<a class="wa" href="https://wa.me/${w}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" fill="#fff"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14.1c-.2.6-1.2 1.2-1.7 1.2-.5.1-1 .1-1.7-.1-.4-.1-.9-.3-1.5-.6-2.7-1.2-4.4-3.9-4.5-4.1-.1-.2-1-1.4-1-2.6 0-1.2.6-1.8.9-2.1.2-.2.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 1.9c.1.2.1.4 0 .5l-.4.6c-.1.2-.3.3-.1.6.1.3.6 1.1 1.4 1.8 1 .9 1.8 1.2 2 1.3.2.1.4.1.6-.1l.8-1c.2-.2.3-.2.6-.1l1.8.9c.3.1.5.2.5.3.1.2.1.6-.1 1.2z"/></svg></a>` : ''}
      </div></div>`;
  }).join('')}</div>`;
}

let tmr = null;
async function loadList() {
  const body = document.getElementById('body');
  body.innerHTML = '<div class="empty">بنجهّز…</div>';
  try {
    const res = await rpc('api_dir_list', {
      p_q: S.q || null, p_spec: S.spec || null, p_group: S.group || null,
      p_limit: 80, p_offset: 0, p_city: CITY
    });
    let rows = res.rows || [];
    if (S.open) rows = rows.filter(o => openState(o) === 'open');
    renderResults(rows);
  } catch (e) {
    body.innerHTML = '<div class="empty">مش قادرين نجيب النتايج، جرّب تاني</div>';
  }
}

function go() {
  renderChips();
  if (!S.q && !S.spec && !S.group && !S.open) renderGroups(); else loadList();
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.all !== undefined) { S.group = 0; S.spec = 0; S.open = false; S.q = ''; document.getElementById('q').value = ''; go(); }
  else if (b.dataset.open !== undefined) { S.open = !S.open; go(); }
  else if (b.dataset.g && !b.dataset.spec) { S.group = +b.dataset.g; S.spec = 0; go(); }
  else if (b.dataset.spec) { S.spec = +b.dataset.spec; S.group = +b.dataset.g; go(); window.scrollTo({ top: 220, behavior: 'smooth' }); }
});

document.getElementById('q').addEventListener('input', (e) => {
  S.q = e.target.value.trim();
  clearTimeout(tmr);
  tmr = setTimeout(go, 320);
});

const P = new URLSearchParams(location.search);
if (P.get('q')) { S.q = P.get('q').trim(); const qi = document.getElementById('q'); if (qi) qi.value = S.q; }
if (P.get('spec')) { S.spec = +P.get('spec') || 0; S.group = +P.get('g') || 0; }
else if (P.get('g')) { S.group = +P.get('g') || 0; }
if (P.get('open') === '1') S.open = true;

(async function boot() {
  bar();
  try {
    const [home, pop, emg] = await Promise.all([
      rpc('api_dir_home', { p_city: CITY }),
      rpc('api_popular_list', { p_city: CITY }).catch(() => []),
      rpc('api_dir_list', { p_q: null, p_spec: null, p_group: 1, p_limit: 20, p_offset: 0, p_city: CITY }).catch(() => ({ rows: [] }))
    ]);
    HOME = home;
    EMG = (emg.rows || []).slice(0, 12);
    (home.groups || []).forEach(g => (g.specs || []).forEach(sp => { SPECS[sp.id] = sp.icon; }));
    document.getElementById('cnt').textContent =
      `${AR(home.total || 0)} رقم في ${AR((home.groups || []).length)} تخصصات`;
    const words = Array.isArray(pop) ? pop.map(p => p.word).filter(Boolean) : [];
    document.getElementById('pop').innerHTML = words.slice(0, 8).map(w => `<b data-w="${esc(w)}">${esc(w)}</b>`).join('');
    document.getElementById('pop').addEventListener('click', (e) => {
      const el = e.target.closest('b[data-w]'); if (!el) return;
      document.getElementById('q').value = el.dataset.w;
      S.q = el.dataset.w; go();
    });
    renderEmg();
    go();
  } catch (err) {
    document.getElementById('body').innerHTML = '<div class="empty">مش قادرين نحمّل الدليل دلوقتي</div>';
  }
})();

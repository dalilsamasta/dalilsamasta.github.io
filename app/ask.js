/* اسأل سند — شات بحث على بيانات الدليل (زي DalilChat) */
const chat = document.getElementById('chat');
let SPEC_ICON = {};
async function loadIcons() {
  try {
    const h = await rpc('api_dir_home', { p_city: CITY });
    (h.groups || []).forEach(g => (g.specs || []).forEach(sp => { if (sp.icon) SPEC_ICON[sp.id] = sp.icon; }));
  } catch (e) {}
}
const SUGS = ['سباك', 'دكتور أسنان', 'مغسلة', 'صيدلية', 'مطعم', 'كهربائي'];
function add(html, me) {
  const d = document.createElement('div');
  d.className = 'bub ' + (me ? 'me' : 'sn');
  d.innerHTML = html;
  chat.appendChild(d);
  window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
}
function cardsHtml(rows) {
  return `<div class="cards">${rows.slice(0, 6).map(o => `
    <a class="cc" href="shop.html?id=${encodeURIComponent(o.id)}">
      ${o.icon ? `<img class="ic" src="${esc(o.icon)}" alt="" loading="lazy">` : (o.image_url ? `<img src="${esc(o.image_url)}" alt="" loading="lazy">` : '<img class="ic" alt="">')}
      <div><b>${esc(o.name)}</b><span>${esc([o.spec || o.category_name, o.area || o.area_name].filter(Boolean).join(' • '))}</span></div>
    </a>`).join('')}</div>`;
}
async function search(q) {
  const term = q.trim();
  if (!term) return;
  add(esc(term), true);
  add('بدوّر…');
  const last = chat.lastElementChild;
  try {
    let rows = [];
    // ١) بحث في أسماء المحلات
    try { rows = await rest(`/businesses?select=id,name,image_url,address&status=eq.published&name=ilike.*${encodeURIComponent(term)}*&limit=8`); } catch (e) {}
    // ٢) بحث في الدليل (تخصص/قسم)
    if (!rows.length) {
      try {
        const d = await rpc('api_dir_list', { p_q: term, p_spec: null, p_group: null, p_limit: 8, p_offset: 0, p_city: CITY });
        rows = (d.rows || []).map(r => ({ id: r.id, name: r.name, spec: r.spec, area: r.area, image_url: '', icon: SPEC_ICON[r.spec_id] || '' }));
      } catch (e) {}
    }
    // ٣) لو الكلمة قسم/تصنيف → نجيب محلاته
    if (!rows.length) {
      try {
        const cats = await rest(`/categories?select=id,name,image_url&name=ilike.*${encodeURIComponent(term)}*&limit=1`);
        if (cats.length) {
          const c = await rpc('api_category_businesses', { p_category_id: cats[0].id, p_city_id: CITY_ID, p_limit: 8, p_offset: 0 });
          rows = (c.items || []).map(b => ({ id: b.id, name: b.name, category_name: b.category_name, area_name: b.area_name, image_url: b.image_url }));
        }
      } catch (e) {}
    }
    if (rows.length) {
      last.innerHTML = `لقيت <b>${AR(rows.length)}</b> نتيجة لـ«${esc(term)}»:${cardsHtml(rows)}
        <div style="margin-top:10rem;font-size:calc(18rem*var(--t));color:#7C8798">مش ده اللي بتدور عليه؟ جرّب كلمة تانية أو افتح <a href="explore.html" style="color:#F2740A;font-weight:800">الدليل</a>.</div>`;
    } else {
      last.innerHTML = `مفيش نتايج لـ«${esc(term)}» في سمسطا لحد دلوقتي.<br>جرّب كلمة أقرب زي «سباك» أو «دكتور»، أو بص على <a href="explore.html" style="color:#F2740A;font-weight:800">الدليل كله</a>.`;
    }
  } catch (e) {
    last.innerHTML = 'مش قادر أدوّر دلوقتي — جرّب تاني.';
  }
}
document.getElementById('send').addEventListener('click', () => {
  const i = document.getElementById('q'); const v = i.value; i.value = ''; search(v);
});
document.getElementById('q').addEventListener('keydown', e => { if (e.key === 'Enter') { const i = e.target; const v = i.value; i.value = ''; search(v); } });
document.getElementById('sug').innerHTML = SUGS.map(s => `<button data-s="${esc(s)}">${esc(s)}</button>`).join('');
document.getElementById('sug').addEventListener('click', e => { const b = e.target.closest('button[data-s]'); if (b) search(b.dataset.s); });
navBar('home');
loadIcons();

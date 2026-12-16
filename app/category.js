/* صفحة التصنيف — api_category_businesses (نفس ShoplistActivity) */
const CAT_ID = qs('id');
const SORTS = [
  { k: 'rating', t: 'الأعلى تقييمًا' },
  { k: 'orders', t: 'الأكثر طلبًا' },
  { k: 'new', t: 'الأحدث' },
  { k: 'near', t: 'الأقرب' }
];
let SORT = 'rating', DATA = null;

function card(o) {
  const img = o.image_url || o.cover_url || '';
  const r = Number(o.rating || 0);
  const rc = Number(o.ratings_count || 0);
  const meta = [];
  if (o.area_name) meta.push(esc(o.area_name));
  if (o.prep_minutes) meta.push(AR(o.prep_minutes) + ' دقيقة');
  return `<a class="bc" href="shop.html?id=${encodeURIComponent(o.id)}">
    <div class="ph">
      ${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ''}
      ${o.has_offer ? '<span class="off">عرض</span>' : ''}
      <span class="fav">${o.is_favorite
        ? '<svg viewBox="0 0 24 24" fill="#F2740A"><path d="M12 20.3l-1.4-1.3C5.4 14.4 2 11.3 2 7.6 2 4.7 4.3 2.4 7.2 2.4c1.6 0 3.1.7 4.1 1.9 1-1.2 2.5-1.9 4.1-1.9C18.3 2.4 20.6 4.7 20.6 7.6c0 3.7-3.4 6.8-8.6 11.4z"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="#8A93A3" stroke-width="1.9"><path d="M12 20.3l-1.4-1.3C5.4 14.4 2 11.3 2 7.6 2 4.7 4.3 2.4 7.2 2.4c1.6 0 3.1.7 4.1 1.9 1-1.2 2.5-1.9 4.1-1.9C18.3 2.4 20.6 4.7 20.6 7.6c0 3.7-3.4 6.8-8.6 11.4z"/></svg>'}</span>
    </div>
    <div class="bd"><b>${esc(o.name)}</b>
      <div class="meta">
        <svg viewBox="0 0 24 24" fill="#FFB300"><path d="M12 2.4l2.9 6.1 6.7.9-4.9 4.7 1.2 6.6L12 17.5 6.1 20.7l1.2-6.6L2.4 9.4l6.7-.9z"/></svg>
        <span>${rc ? arNum(r, 1) : '—'}</span>
        ${rc ? `<i>(${AR(rc)})</i>` : ''}
        ${meta.length ? `<i>•</i><span>${meta.join(' • ')}</span>` : ''}
      </div>
    </div></a>`;
}

function render() {
  const grid = document.getElementById('grid');
  let items = (DATA.items || []).slice();
  if (SORT === 'new') items.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
  else if (SORT === 'rating') items.sort((a, b) => (b.rating || 0) - (a.rating || 0));
  else if (SORT === 'near') items.sort((a, b) => (a.distance_km == null ? 1e9 : a.distance_km) - (b.distance_km == null ? 1e9 : b.distance_km));
  grid.innerHTML = items.map(card).join('');
  document.getElementById('empty').style.display = items.length ? 'none' : 'block';
}

async function load() {
  try {
    DATA = await rpc('api_category_businesses', { p_category_id: +CAT_ID || 0, p_city_id: CITY_ID, p_limit: 60, p_offset: 0 });
    const c = DATA.category || {};
    document.getElementById('cn').textContent = c.name || 'التصنيف';
    document.title = (c.name || 'التصنيف') + ' | سند';
    if (c.image_url) document.getElementById('cico').src = c.image_url;
    else document.getElementById('cico').style.display = 'none';
    document.getElementById('cs').textContent = `${AR(DATA.total || 0)} محل في ${CITY}`;
    render();
  } catch (e) {
    document.getElementById('grid').innerHTML = '<div class="empty">مش قادرين نجيب المحلات دلوقتي</div>';
  }
}

document.getElementById('sorts').innerHTML = SORTS.map(s =>
  `<button class="sortb ${s.k === SORT ? 'on' : ''}" data-s="${s.k}">${s.t}</button>`).join('');
document.getElementById('sorts').addEventListener('click', e => {
  const b = e.target.closest('button[data-s]'); if (!b) return;
  SORT = b.dataset.s;
  [...document.querySelectorAll('.sortb')].forEach(x => x.classList.toggle('on', x === b));
  if (DATA) render();
});

navBar('guide');
load();

/* المفضلة — api_fav_list / api_fav_toggle بنفس uid الجلسة */
const S = () => { try { return JSON.parse(localStorage.getItem('sanad_session') || 'null'); } catch (e) { return null; } };
const UID = () => { const s = S(); return s && s.user ? s.user.id : ''; };
let SPEC = {};
async function loadSpecs() {
  if (Object.keys(SPEC).length) return;
  try {
    const h = await rpc('api_dir_home', { p_city: CITY });
    (h.groups || []).forEach(g => (g.specs || []).forEach(sp => { SPEC[sp.id] = sp.name; }));
  } catch (e) {}
}
const call = o => `<a class="call" href="tel:${esc(o.phone || '')}"><svg viewBox="0 0 24 24" fill="#fff"><path d="M6.6 10.8c1.2 2.4 3.2 4.4 5.6 5.6l2-2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.5.6.6 0 1 .4 1 1V19c0 .6-.4 1-1 1C10.4 20 4 13.6 4 5.7c0-.6.4-1 1-1h3.2c.6 0 1 .4 1 1 0 1.2.2 2.4.6 3.5.1.4 0 .8-.2 1z"/></svg></a>`;
const wat = o => { const n = String(o.whatsapp || o.phone || '').replace(/[^0-9]/g, ''); return n ? `<a class="wa" href="https://wa.me/20${n.replace(/^0+/, '')}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" fill="#fff"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14.1c-.2.6-1.2 1.2-1.7 1.2-.5.1-1 .1-1.7-.1-.4-.1-.9-.3-1.5-.6-2.7-1.2-4.4-3.9-4.5-4.1-.1-.2-1-1.4-1-2.6 0-1.2.6-1.8.9-2.1.2-.2.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 1.9c.1.2.1.4 0 .5l-.4.6c-.1.2-.3.3-.1.6.1.3.6 1.1 1.4 1.8 1 .9 1.8 1.2 2 1.3.2.1.4.1.6-.1l.8-1c.2-.2.3-.2.6-.1l1.8.9c.3.1.5.2.5.3.1.2.1.6-.1 1.2z"/></svg></a>` : ''; };

async function load() {
  const body = document.getElementById('body'), sub = document.getElementById('fs');
  if (!UID()) {
    sub.textContent = 'محتاج تسجيل دخول';
    body.innerHTML = `<div class="gate"><b>سجّل دخولك الأول</b><p>المفضلة بتتحفظ على حسابك.</p><a href="account.html">تسجيل الدخول</a></div>`;
    return;
  }
  sub.textContent = 'بنحمّل…';
  try {
    await loadSpecs();
    const j = await rpc('api_fav_list', { p_uid: UID() });
    const rows = (j && (j.rows || (Array.isArray(j) ? j : null))) || [];
    sub.textContent = rows.length ? `${AR(rows.length)} في المفضلة` : 'فاضية';
    if (!rows.length) {
      body.innerHTML = `<div class="gate"><b>مفيش حاجة في المفضلة</b><p>دوس القلب على أي محل في الدليل وهيظهر هنا.</p><a href="explore.html">اتفرج على الدليل</a></div>`;
      return;
    }
    body.innerHTML = `<div class="list">${rows.map(o => {
      const nm = o.name || o.business_name || '';
      const sub2 = [SPEC[o.specialty_id] || o.spec || o.spec_name || o.group_name, o.area || o.area_name].filter(Boolean).join(' • ');
      return `<div class="fc"><div class="in"><b>${esc(nm)}</b><span>${esc(sub2)}</span></div>
        <div class="acts">${o.phone ? call(o) : ''}${wat(o)}
          <button class="un" data-un="${esc(o.id || o.entry_id || '')}"><svg viewBox="0 0 24 24" fill="#B3261E"><path d="M12 20.3l-1.4-1.3C5.4 14.4 2 11.3 2 7.6 2 4.7 4.3 2.4 7.2 2.4c1.6 0 3.1.7 4.1 1.9 1-1.2 2.5-1.9 4.1-1.9C18.3 2.4 20.6 4.7 20.6 7.6c0 3.7-3.4 6.8-8.6 11.4z"/></svg></button>
        </div></div>`;
    }).join('')}</div>`;
  } catch (e) {
    sub.textContent = '';
    body.innerHTML = '<div class="gate"><p>مش قادرين نجيب المفضلة دلوقتي.</p></div>';
  }
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-un]'); if (!b) return;
  b.disabled = true;
  try { await rpc('api_fav_toggle', { p_uid: UID(), p_entry: b.dataset.un }); } catch (err) {}
  load();
});
navBar('account');
load();

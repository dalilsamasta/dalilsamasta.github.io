/* حسابي — نفس Supabase auth بتاع DalilAccount */
const SKEY = 'sanad_session';
const getS = () => { try { return JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { return null; } };
const setS = s => localStorage.setItem(SKEY, JSON.stringify(s));
const clearS = () => localStorage.removeItem(SKEY);
const token = () => { const s = getS(); return s && s.access_token ? s.access_token : ''; };
const uid = () => { const s = getS(); return s && s.user ? s.user.id : ''; };
let MODE = 'in';

async function authPost(path, body) {
  const r = await fetch(SB + path, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {})
  });
  const txt = await r.text();
  let j = null; try { j = JSON.parse(txt); } catch (e) {}
  return { ok: r.ok, status: r.status, j, txt };
}
function msgFor(j, status) {
  const m = (j && (j.error_description || j.msg || j.message || j.error)) || '';
  if (/Invalid login credentials/i.test(m)) return 'الإيميل أو الباسورد غلط';
  if (/already registered|User already/i.test(m)) return 'الإيميل ده متسجّل قبل كده';
  if (/Password should be/i.test(m)) return 'الباسورد لازم ٦ حروف على الأقل';
  if (/valid email/i.test(m)) return 'اكتب إيميل صحيح';
  if (/Email not confirmed/i.test(m)) return 'لازم تأكيد الإيميل الأول';
  return m || ('حصلت مشكلة (' + status + ')');
}

function loggedOut() {
  document.getElementById('an').textContent = 'حسابي';
  document.getElementById('ap').textContent = 'سجّل دخولك عشان طلباتك ومفضّلاتك تتحفظ';
  document.getElementById('body').innerHTML = `
    <div class="tabs">
      <button data-mode="in" class="${MODE === 'in' ? 'on' : ''}">تسجيل الدخول</button>
      <button data-mode="up" class="${MODE === 'up' ? 'on' : ''}">حساب جديد</button>
    </div>
    <div class="box">
      ${MODE === 'up' ? `<label>الاسم</label><input id="nm" placeholder="اسمك بالكامل">
      <label>الموبايل</label><input id="ph" inputmode="tel" placeholder="01xxxxxxxxx">` : ''}
      <label>الإيميل</label><input id="em" inputmode="email" placeholder="you@example.com">
      <label>الباسورد</label><input id="pw" type="password" placeholder="••••••">
      <button class="go" id="go">${MODE === 'in' ? 'دخول' : 'إنشاء الحساب'}</button>
      <div class="err" id="err"></div>
      <div class="ok" id="ok"></div>
    </div>`;
}

function loggedIn(s) {
  const u = s.user || {};
  const md = u.user_metadata || {};
  const name = md.name || md.full_name || (u.email || '').split('@')[0];
  document.getElementById('an').textContent = name;
  document.getElementById('ap').textContent = [md.phone, u.email].filter(Boolean).join(' • ');
  document.getElementById('body').innerHTML = `
    <div class="menu">
      <a class="mi" href="orders.html"><span class="ic">${'<svg viewBox="0 0 24 24" fill="none" stroke="#F2740A" stroke-width="1.8" stroke-linejoin="round"><path d="M6 3.4h12v17.2l-3-1.9-3 1.9-3-1.9-3 1.9z"/><path d="M9.2 8.4h5.6M9.2 12.2h5.6" stroke-linecap="round"/></svg>'}</span><b>طلباتي</b>${chev()}</a>
      <a class="mi" href="favs.html"><span class="ic">${'<svg viewBox="0 0 24 24" fill="none" stroke="#F2740A" stroke-width="1.8"><path d="M12 20.3l-1.4-1.3C5.4 14.4 2 11.3 2 7.6 2 4.7 4.3 2.4 7.2 2.4c1.6 0 3.1.7 4.1 1.9 1-1.2 2.5-1.9 4.1-1.9C18.3 2.4 20.6 4.7 20.6 7.6c0 3.7-3.4 6.8-8.6 11.4z"/></svg>'}</span><b>المفضلة</b>${chev()}</a>
      <a class="mi" href="notifications.html"><span class="ic">${'<svg viewBox="0 0 24 24" fill="none" stroke="#F2740A" stroke-width="1.8" stroke-linecap="round"><path d="M18 8a6 6 0 1 0-12 0c0 6-2.4 7-2.4 7h16.8S18 14 18 8"/><path d="M10.3 20.5a2 2 0 0 0 3.4 0"/></svg>'}</span><b>الإشعارات</b>${chev()}</a>
    </div>
    <div class="box"><label>عناويني</label><div id="addrs"><div class="err" style="color:#7C8798;font-weight:600">بنحمّل…</div></div></div>
    <div class="menu"><button class="mi out" id="out"><span class="ic">${'<svg viewBox="0 0 24 24" fill="none" stroke="#B3261E" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5H6.5A1.5 1.5 0 0 0 5 6.5v11A1.5 1.5 0 0 0 6.5 19H15"/><path d="M14 12h7M18 8.5l3.5 3.5L18 15.5"/></svg>'}</span><b>تسجيل الخروج</b></button></div>`;
  loadAddrs();
}
const chev = () => '<svg class="ch" viewBox="0 0 24 24" fill="none" stroke="#C3C9D4" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>';

async function loadAddrs() {
  const box = document.getElementById('addrs');
  try {
    const r = await fetch(SB + '/rest/v1/addresses?select=id,label,address,zone_id,details,is_default&order=is_default.desc', {
      headers: { apikey: KEY, Authorization: 'Bearer ' + token() }
    });
    const a = await r.json();
    box.innerHTML = (a && a.length)
      ? a.map(x => `<div class="addr"><div><b>${esc(x.label || 'عنوان')}${x.is_default ? ' • افتراضي' : ''}</b><span>${esc([x.address, x.details].filter(Boolean).join(' — '))}</span></div></div>`).join('')
      : '<div style="font-size:calc(20rem*var(--t));font-weight:600;color:#7C8798">مفيش عناوين محفوظة لسه — أول أوردر هيتحفظ منه.</div>';
  } catch (e) {
    box.innerHTML = '<div style="font-size:calc(20rem*var(--t));font-weight:600;color:#7C8798">مش قادرين نجيب العناوين</div>';
  }
}

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-mode]');
  if (t) { MODE = t.dataset.mode; loggedOut(); return; }
  if (e.target.closest('#out')) { clearS(); loggedOut(); return; }
  if (e.target.closest('#go')) {
    const err = document.getElementById('err'), ok = document.getElementById('ok'), btn = document.getElementById('go');
    err.textContent = ''; ok.textContent = '';
    const em = document.getElementById('em').value.trim();
    const pw = document.getElementById('pw').value;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { err.textContent = 'اكتب إيميل صحيح'; return; }
    if (pw.length < 6) { err.textContent = 'الباسورد لازم ٦ حروف على الأقل'; return; }
    btn.disabled = true; btn.textContent = MODE === 'in' ? 'بندخل…' : 'بنعمل الحساب…';
    try {
      if (MODE === 'in') {
        const r = await authPost('/auth/v1/token?grant_type=password', { email: em, password: pw });
        if (!r.ok) { err.textContent = msgFor(r.j, r.status); btn.disabled = false; btn.textContent = 'دخول'; return; }
        setS(r.j); boot();
      } else {
        const nm = document.getElementById('nm').value.trim();
        const ph = document.getElementById('ph').value.trim();
        if (nm.length < 2) { err.textContent = 'اكتب اسمك'; btn.disabled = false; btn.textContent = 'إنشاء الحساب'; return; }
        const r = await authPost('/auth/v1/signup', { email: em, password: pw, data: { name: nm, phone: ph } });
        if (!r.ok) { err.textContent = msgFor(r.j, r.status); btn.disabled = false; btn.textContent = 'إنشاء الحساب'; return; }
        if (r.j && r.j.access_token) { setS(r.j); boot(); }
        else { MODE = 'in'; loggedOut(); document.getElementById('ok').textContent = 'اتعمل الحساب — أكّد الإيميل بعدين ادخل.'; }
      }
    } catch (ex) {
      err.textContent = 'مفيش نت — جرّب تاني'; btn.disabled = false; btn.textContent = MODE === 'in' ? 'دخول' : 'إنشاء الحساب';
    }
  }
});

function boot() { navBar('account'); const s = getS(); if (s && s.access_token) loggedIn(s); else loggedOut(); }
boot();

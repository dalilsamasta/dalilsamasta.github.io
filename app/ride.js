/* توصيلة — طلب مشوار: بنقرأ رقم المكتب من app_settings ونبعت واتساب جاهز */
let OFFICE = '';
async function loadOffice() {
  try {
    const s = await fetch(SB + '/rest/v1/app_settings?select=key,value', { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
    if (s.ok) {
      const rows = await s.json();
      const hit = (rows || []).find(r => /whats|phone|office|ride|transport/i.test(String(r.key || '')) && /\d{6,}/.test(String(r.value || '')));
      if (hit) OFFICE = String(hit.value).replace(/[^0-9]/g, '');
    }
  } catch (e) { OFFICE = ''; }
}
document.getElementById('go').addEventListener('click', () => {
  const f = document.getElementById('from').value.trim();
  const t = document.getElementById('to').value.trim();
  const p = document.getElementById('ph').value.trim();
  const n = document.getElementById('nt').value.trim();
  const err = document.getElementById('err');
  err.textContent = '';
  if (f.length < 2 || t.length < 2) { err.textContent = 'اكتب منين ورايح فين.'; return; }
  if (p.length < 8) { err.textContent = 'اكتب رقم موبايل صحيح.'; return; }
  const txt = `طلب مشوار — سند%0Aمن: ${encodeURIComponent(f)}%0Aإلى: ${encodeURIComponent(t)}%0Aالموبايل: ${encodeURIComponent(p)}${n ? '%0Aملاحظات: ' + encodeURIComponent(n) : ''}`;
  if (!OFFICE) {
    err.textContent = 'رقم المكتب مش متاح للويب دلوقتي — كلم المكتب أو جرّب من التطبيق.';
    return;
  }
  window.open(`https://wa.me/${OFFICE.startsWith('20') ? OFFICE : '20' + OFFICE.replace(/^0+/, '')}?text=${txt}`, '_blank');
});
(async function boot() {
  navBar('ride');
  document.getElementById('ph').value = localStorage.getItem('sanad_phone') || '';
  await loadOffice();
})();

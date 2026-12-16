/* توصيلة — طلب مشوار: رقم المكتب من الدالة العامة api_ride_office (بيتظبط من اللوحة) */
let OFFICE = '';
async function loadOffice() {
  try { OFFICE = String(await rpc('api_ride_office', {}) || '').replace(/[^0-9]/g, ''); }
  catch (e) { OFFICE = ''; }
  const hint = document.getElementById('hint');
  if (hint) hint.style.display = OFFICE ? '' : 'none';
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
  if (!OFFICE) { err.textContent = 'رقم المكتب لسه مش متظبط في اللوحة — جرّب تاني بعد شوية.'; return; }
  const lines = ['طلب مشوار — سند', 'من: ' + f, 'إلى: ' + t, 'الموبايل: ' + p];
  if (n) lines.push('ملاحظات: ' + n);
  const txt = encodeURIComponent(lines.join('\n'));
  const wa = OFFICE.startsWith('20') ? OFFICE : '20' + OFFICE.replace(/^0+/, '');
  window.open(`https://wa.me/${wa}?text=${txt}`, '_blank');
});
(async function boot() {
  navBar('ride');
  document.getElementById('ph').value = localStorage.getItem('sanad_phone') || '';
  await loadOffice();
})();

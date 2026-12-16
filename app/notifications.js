/* الإشعارات — جدول notifications (is_active) */
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="#F2740A" stroke-width="1.8" stroke-linecap="round"><path d="M18 8a6 6 0 1 0-12 0c0 6-2.4 7-2.4 7h16.8S18 14 18 8"/><path d="M10.3 20.5a2 2 0 0 0 3.4 0"/></svg>';
(async function boot() {
  navBar('account');
  const body = document.getElementById('body'), sub = document.getElementById('ns');
  try {
    const rows = await rest('/notifications?select=id,title,body,created_at,kind,order_id&is_active=eq.true&order=created_at.desc&limit=60');
    sub.textContent = rows.length ? `${AR(rows.length)} إشعار` : 'مفيش إشعارات';
    body.innerHTML = rows.length ? `<div class="list">${rows.map(n => {
      const d = n.created_at ? new Date(n.created_at) : null;
      const when = d ? d.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' }) + ' • ' + d.toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' }) : '';
      return `<div class="nc"><span class="ic">${BELL}</span>
        <div class="in"><b>${esc(n.title || '')}</b><p>${esc(n.body || '')}</p><span>${esc(when)}</span></div></div>`;
    }).join('')}</div>` : '<div class="empty">مفيش إشعارات دلوقتي</div>';
  } catch (e) {
    sub.textContent = '';
    body.innerHTML = '<div class="empty">مش قادرين نجيب الإشعارات</div>';
  }
})();

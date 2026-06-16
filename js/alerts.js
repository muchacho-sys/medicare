// Health alerts: fetches abnormal vital alerts for the logged-in role,
// renders them in #alertsPanel, and shows a banner / browser notification
// for any new alert. Polls every 30 seconds.

(function () {
  const ROLE = (function () {
    const path = location.pathname.toLowerCase();
    if (path.includes('patient')) return 'patient';
    if (path.includes('doctor'))  return 'doctor';
    if (path.includes('admin'))   return 'admin';
    return null;
  })();
  if (!ROLE || ROLE === 'admin') return;

  const seen = new Set();
  let firstLoad = true;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }
  function fmtDate(s) {
    if (!s) return '';
    const d = new Date(s.replace(' ', 'T'));
    return isNaN(d) ? s : d.toLocaleString();
  }

  async function ack(id, btn) {
    btn.disabled = true;
    try {
      await fetch('../php/ack_alert.php', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      });
      btn.closest('.alert-row')?.classList.add('alert-ack');
      btn.textContent = 'Acknowledged';
      updateBadge();
    } catch (e) { btn.disabled = false; }
  }
  window.__ackAlert = ack;

  function render(rows) {
    const panel = document.getElementById('alertsPanel');
    if (!panel) return;
    if (!rows.length) {
      panel.innerHTML = '<p class="muted small" style="margin:6px 0">No abnormal readings detected. ✓</p>';
      return;
    }
    const isPatient = ROLE === 'patient';
    panel.innerHTML = rows.map(r => {
      const ackd = isPatient ? r.acknowledged_by_patient : r.acknowledged_by_doctor;
      const cls  = 'alert-row alert-' + r.severity + (Number(ackd) ? ' alert-ack' : '');
      const who  = isPatient ? '' : `<span class="alert-pt">${esc(r.patient_name)}</span> · `;
      const btn  = Number(ackd)
        ? '<span class="alert-badge">Acknowledged</span>'
        : `<button type="button" class="btn btn-secondary btn-sm" onclick="__ackAlert(${r.id}, this)">Acknowledge</button>`;
      return `<div class="${cls}">
        <div class="alert-main">
          <div><strong>${esc(r.severity.toUpperCase())}</strong> · ${who}${esc(r.message)}</div>
          <div class="muted small">${fmtDate(r.created_at)}</div>
        </div>
        <div>${btn}</div>
      </div>`;
    }).join('');
  }

  function updateBadge() {
    const link = document.querySelector('a[href="#alerts"]');
    if (!link) return;
    const unack = document.querySelectorAll('#alertsPanel .alert-row:not(.alert-ack)').length;
    let badge = link.querySelector('.nav-badge');
    if (unack > 0) {
      if (!badge) { badge = document.createElement('span'); badge.className = 'nav-badge'; link.appendChild(badge); }
      badge.textContent = String(unack);
    } else if (badge) badge.remove();
  }

  function notifyNew(rows) {
    const fresh = rows.filter(r => !seen.has(r.id));
    rows.forEach(r => seen.add(r.id));
    if (firstLoad) { firstLoad = false; return; }
    if (!fresh.length) return;
    const top = fresh[0];
    showBanner(top);
    if ('Notification' in window && Notification.permission === 'granted') {
      try { new Notification('Abnormal vital reading', { body: top.message }); } catch(e) {}
    }
  }

  function showBanner(a) {
    let bar = document.getElementById('alertBanner');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'alertBanner';
      bar.className = 'alert-banner';
      document.body.appendChild(bar);
    }
    bar.className = 'alert-banner alert-' + a.severity;
    bar.innerHTML = `<span>⚠ ${esc(a.message)}</span>
      <a href="#alerts" onclick="document.getElementById('alertBanner').remove()">View</a>
      <button type="button" aria-label="Dismiss" onclick="this.parentElement.remove()">×</button>`;
    setTimeout(() => bar?.remove(), 12000);
  }

  async function load() {
    try {
      const res = await fetch('../php/get_alerts.php?role=' + ROLE, { credentials: 'same-origin' });
      const data = await res.json();
      if (!data.success) return;
      render(data.alerts || []);
      updateBadge();
      notifyNew(data.alerts || []);
    } catch (e) { /* silent */ }
  }

  document.addEventListener('DOMContentLoaded', () => {
    if ('Notification' in window && Notification.permission === 'default') {
      try { Notification.requestPermission(); } catch(e) {}
    }
    load();
    setInterval(load, 30000);

  });
})();

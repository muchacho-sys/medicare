// MediCare — Patient payments UI.
(function () {
  function $(id){return document.getElementById(id);}
  function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

  async function loadHistory() {
    const tbl = $('paymentsTable');
    if (!tbl) return;
    tbl.innerHTML = 'Loading…';
    try {
      const r = await fetch('../php/get_payments.php', {credentials:'same-origin'});
      const json = await r.json();
      if (!json.success) throw new Error(json.message);
      $('paymentsTotal').textContent = json.total_paid.toFixed(2);
      if (!json.payments.length) { tbl.innerHTML = '<p class="muted small">No payments yet.</p>'; return; }
      tbl.innerHTML = `<table>
        <thead><tr><th>Date</th><th>Reference</th><th>Method</th><th>Description</th><th>Amount</th><th>Status</th></tr></thead>
        <tbody>${json.payments.map(p=>`<tr>
          <td>${esc(p.created_at)}</td>
          <td>${esc(p.reference)}</td>
          <td>${esc(p.method.replace('_',' '))}</td>
          <td>${esc(p.description||'—')}</td>
          <td>${esc(p.currency)} ${(+p.amount).toFixed(2)}</td>
          <td><span class="badge badge-${p.status}">${esc(p.status)}</span></td>
        </tr>`).join('')}</tbody></table>`;
    } catch(e){ tbl.innerHTML = `<div class="alert alert-error">${esc(e.message)}</div>`; }
  }

  function toggleCardFields() {
    const m = $('payMethod').value;
    $('cardFields').style.display = (m === 'card') ? 'grid' : 'none';
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!$('paymentForm')) return;
    loadHistory();
    $('payMethod').addEventListener('change', toggleCardFields);
    toggleCardFields();

    $('paymentForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = $('paymentMsg');
      msg.textContent = ''; msg.className = '';
      const fd = new FormData(e.target);
      try {
        const r = await fetch('../php/add_payment.php', {method:'POST',body:fd,credentials:'same-origin'});
        const json = await r.json();
        if (!json.success) throw new Error(json.message);
        msg.className = 'alert alert-success';
        msg.textContent = `Payment successful. Reference: ${json.reference}`;
        e.target.reset(); toggleCardFields(); loadHistory();
      } catch (err) {
        msg.className = 'alert alert-error';
        msg.textContent = err.message;
      }
    });
  });
})();

// MediCare — admin-only UI helpers (Add Doctor form).

(function () {
  document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('addDoctorForm');
    if (!form) return;
    const alertBox = document.getElementById('addDoctorAlert');

    function setAlert(msg, type) {
      alertBox.textContent = msg;
      alertBox.className = 'alert alert-' + (type || 'info');
      alertBox.style.display = 'block';
    }
    function clearAlert() { alertBox.style.display = 'none'; alertBox.textContent = ''; }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert();

      // Lightweight client-side checks
      const fd = new FormData(form);
      const name  = (fd.get('full_name') || '').toString().trim();
      const email = (fd.get('email') || '').toString().trim();
      const pwd   = (fd.get('password') || '').toString();
      const phone = (fd.get('phone') || '').toString().trim();
      const spec  = (fd.get('specialization') || '').toString().trim();
      const lic   = (fd.get('license_no') || '').toString().trim();
      const yrs   = (fd.get('years_experience') || '').toString().trim();

      if (name.length < 2 || !/\s/.test(name)) return setAlert('Enter the doctor\'s full name (first and last).', 'error');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setAlert('Enter a valid email.', 'error');
      if (pwd.length < 6 || !/[A-Za-z]/.test(pwd) || !/[0-9]/.test(pwd))
        return setAlert('Password must be 6+ chars with letters and digits.', 'error');
      const digits = phone.replace(/\D+/g, '');
      if (digits.length < 7 || digits.length > 15) return setAlert('Phone must have 7–15 digits.', 'error');
      if (!spec) return setAlert('Specialization is required.', 'error');
      if (!lic)  return setAlert('License number is required.', 'error');
      if (!/^\d+$/.test(yrs) || +yrs < 0 || +yrs > 70) return setAlert('Years of experience must be 0–70.', 'error');

      const submitBtn = form.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Adding…';

      try {
        const res = await fetch('../php/add_doctor.php', {
          method: 'POST', body: fd, credentials: 'same-origin'
        });
        const text = await res.text();
        let json;
        try { json = JSON.parse(text); }
        catch (_) { throw new Error('Server did not return JSON (HTTP ' + res.status + ').'); }
        if (!json.success) throw new Error(json.message || 'Failed to add doctor.');

        setAlert('Doctor added successfully. Reloading…', 'success');
        form.reset();
        setTimeout(() => location.reload(), 900);
      } catch (err) {
        setAlert(err.message, 'error');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Add Doctor';
      }
    });
  });
})();

// ===== v8: Delete doctor =====
(function () {
  function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

  function renderDoctorsWithActions() {
    const data = window.__dashboardData;
    const tbl = document.getElementById('doctorsTable');
    if (!tbl || !data || !data.doctors) return;
    if (!data.doctors.length) { tbl.innerHTML = '<p style="color:var(--muted);font-size:14px;">No doctors yet.</p>'; return; }
    tbl.innerHTML = `<table>
      <thead><tr><th>Name</th><th>Email</th><th>Specialization</th><th>License</th><th>Years</th><th>Action</th></tr></thead>
      <tbody>${data.doctors.map(d => `<tr>
        <td>${esc(d.full_name)}</td><td>${esc(d.email)}</td>
        <td>${esc(d.specialization)}</td><td>${esc(d.license_no)}</td><td>${esc(d.years_experience)}</td>
        <td><button class="btn btn-secondary" data-del-doctor="${d.doctor_id}" data-name="${esc(d.full_name)}" style="background:#fee2e2;color:#991b1b;border-color:#fecaca">Remove</button></td>
      </tr>`).join('')}</tbody></table>`;

    tbl.querySelectorAll('[data-del-doctor]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-del-doctor');
        const name = btn.getAttribute('data-name');
        if (!confirm(`Remove ${name}? This will delete their account, appointments, and prescriptions. This cannot be undone.`)) return;
        btn.disabled = true; btn.textContent = 'Removing…';
        try {
          const fd = new FormData(); fd.set('doctor_id', id);
          const r = await fetch('../php/delete_doctor.php', {method:'POST',body:fd,credentials:'same-origin'});
          const json = await r.json();
          if (!json.success) throw new Error(json.message);
          location.reload();
        } catch(e) { alert(e.message); btn.disabled = false; btn.textContent = 'Remove'; }
      });
    });
  }

  // Wait until dashboard.js has populated the data
  function waitAndRender(tries) {
    if (tries <= 0) return;
    if (window.__dashboardData && window.__role === 'admin') return renderDoctorsWithActions();
    setTimeout(() => waitAndRender(tries - 1), 200);
  }
  document.addEventListener('DOMContentLoaded', () => waitAndRender(40));
})();

// MediCare — doctor-only UI: clickable patient list, detail drawer,
// prescription / appointment forms, and per-patient printable report.

(function () {
  // After dashboard.js renders the default patients table, replace it with
  // a clickable list that opens the detail drawer.
  function rerenderPatientsAsClickable() {
    const data = window.__dashboardData;
    if (!data || !Array.isArray(data.patients)) return;
    const el = document.getElementById('patientsTable');
    if (!el) return;

    if (data.patients.length === 0) {
      el.innerHTML = '<p style="color:var(--muted);font-size:14px;">No patients in the system yet.</p>';
      return;
    }

    el.innerHTML = `<table>
      <thead><tr>
        <th>Patient</th><th>IoT Device</th><th>Gender</th><th>Blood</th><th>Phone</th><th></th>
      </tr></thead>
      <tbody>${data.patients.map(p => `
        <tr>
          <td>${esc(p.full_name)}</td>
          <td>${esc(p.iot_device_id)}</td>
          <td>${esc(p.gender ?? '—')}</td>
          <td>${esc(p.blood_group ?? '—')}</td>
          <td>${esc(p.phone ?? '—')}</td>
          <td><button class="btn btn-primary" data-pid="${p.patient_id}" data-pname="${esc(p.full_name)}">View</button></td>
        </tr>`).join('')}
      </tbody>
    </table>`;

    el.querySelectorAll('button[data-pid]').forEach(btn => {
      btn.addEventListener('click', () => openPatientDrawer(+btn.dataset.pid, btn.dataset.pname));
    });
  }

  // Poll briefly for dashboard data, then enhance the table.
  let tries = 0;
  const t = setInterval(() => {
    tries++;
    if (window.__dashboardData) {
      clearInterval(t);
      rerenderPatientsAsClickable();
    } else if (tries > 60) {
      clearInterval(t);
    }
  }, 100);

  // ---------------- Drawer + patient detail ----------------
  window.openPatientDrawer = async function (patientId, patientName) {
    const overlay = document.getElementById('patientDrawerOverlay');
    const drawer  = document.getElementById('patientDrawer');
    overlay.style.display = 'block';
    drawer.style.display  = 'block';
    drawer.setAttribute('aria-hidden', 'false');

    document.getElementById('pd_name').textContent = patientName || ('Patient #' + patientId);
    document.getElementById('pd_loading').style.display = 'block';
    document.getElementById('pd_content').style.display = 'none';

    document.getElementById('apptPatientId').value = patientId;
    document.getElementById('rxPatientId').value   = patientId;

    try {
      const res = await fetch('../php/get_patient_detail.php?patient_id=' + patientId, {
        credentials: 'same-origin', headers: { 'Accept': 'application/json' }
      });
      const text = await res.text();
      let data;
      try { data = JSON.parse(text); }
      catch (_) { throw new Error('Server did not return JSON (HTTP ' + res.status + ').'); }
      if (!data.success) throw new Error(data.message || 'Failed to load patient.');

      window.__currentPatient = data;
      renderPatientDetail(data);
      document.getElementById('pd_loading').style.display = 'none';
      document.getElementById('pd_content').style.display = 'block';
    } catch (err) {
      document.getElementById('pd_loading').textContent = 'Error: ' + err.message;
    }
  };

  window.closePatientDrawer = function () {
    document.getElementById('patientDrawerOverlay').style.display = 'none';
    const d = document.getElementById('patientDrawer');
    d.style.display = 'none';
    d.setAttribute('aria-hidden', 'true');
  };

  function renderPatientDetail(data) {
    const p = data.patient;
    const profile = document.getElementById('pd_profile');
    profile.innerHTML = [
      ['Name', p.full_name], ['Email', p.email], ['Phone', p.phone],
      ['IoT Device', p.iot_device_id],
      ['Date of birth', p.date_of_birth || '—'],
      ['Gender', p.gender || '—'], ['Blood group', p.blood_group || '—'],
      ['Address', p.address || '—'],
    ].map(([k, v]) =>
      `<div class="profile-cell"><div class="k">${esc(k)}</div><div class="v">${esc(v ?? '—')}</div></div>`
    ).join('');

    document.getElementById('pd_summary').innerHTML = data.summary.map(s =>
      `<div class="stat"><div class="label">${esc(s.label)}</div><div class="value">${esc(String(s.value))}</div></div>`
    ).join('');

    renderPdTable('pd_vitals', data.vitals,
      ['recorded_at','heart_rate','systolic','diastolic','spo2','temperature'],
      ['Recorded At','HR (bpm)','Sys','Dia','SpO₂ (%)','Temp (°C)']);

    renderPdTable('pd_appointments', data.appointments,
      ['scheduled_at','doctor_name','status','notes'],
      ['When','Doctor','Status','Notes']);

    renderPdTable('pd_prescriptions', data.prescriptions,
      ['issued_at','medication','dosage','instructions','doctor_name'],
      ['Date','Medication','Dosage','Instructions','By']);
  }

  function renderPdTable(id, rows, keys, headers) {
    const el = document.getElementById(id);
    if (!el) return;
    if (!rows || !rows.length) {
      el.innerHTML = '<p style="color:var(--muted);font-size:14px">No records.</p>';
      return;
    }
    el.innerHTML = `<table>
      <thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr>${keys.map(k => `<td>${esc(r[k] ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>`;
  }

  // ---------------- Submit handlers ----------------
  document.addEventListener('DOMContentLoaded', () => {
    const apptForm = document.getElementById('apptForm');
    if (apptForm) {
      apptForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const alertBox = document.getElementById('apptAlert');
        alertBox.style.display = 'none';

        const fd = new FormData(apptForm);
        if (!fd.get('patient_id')) return show(alertBox, 'Open a patient first.', 'error');
        if (!fd.get('scheduled_at')) return show(alertBox, 'Pick a date and time.', 'error');

        const btn = apptForm.querySelector('button[type="submit"]');
        btn.disabled = true; btn.textContent = 'Scheduling…';
        try {
          const res = await fetch('../php/add_appointment.php', { method: 'POST', body: fd, credentials: 'same-origin' });
          const text = await res.text();
          let json; try { json = JSON.parse(text); } catch (_) { throw new Error('Server did not return JSON (HTTP ' + res.status + ').'); }
          if (!json.success) throw new Error(json.message || 'Failed to schedule.');
          show(alertBox, 'Appointment scheduled.', 'success');
          apptForm.reset();
          // refresh detail view
          const pid = fd.get('patient_id');
          const pname = document.getElementById('pd_name').textContent;
          openPatientDrawer(+pid, pname);
        } catch (err) { show(alertBox, err.message, 'error'); }
        finally { btn.disabled = false; btn.textContent = 'Schedule'; }
      });
    }

    const rxForm = document.getElementById('rxForm');
    if (rxForm) {
      rxForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const alertBox = document.getElementById('rxAlert');
        alertBox.style.display = 'none';

        const fd = new FormData(rxForm);
        if (!fd.get('patient_id')) return show(alertBox, 'Open a patient first.', 'error');
        const med = (fd.get('medication') || '').toString().trim();
        if (med.length < 2) return show(alertBox, 'Medication is required.', 'error');

        const btn = rxForm.querySelector('button[type="submit"]');
        btn.disabled = true; btn.textContent = 'Saving…';
        try {
          const res = await fetch('../php/add_prescription.php', { method: 'POST', body: fd, credentials: 'same-origin' });
          const text = await res.text();
          let json; try { json = JSON.parse(text); } catch (_) { throw new Error('Server did not return JSON (HTTP ' + res.status + ').'); }
          if (!json.success) throw new Error(json.message || 'Failed to save prescription.');
          show(alertBox, 'Prescription saved.', 'success');
          rxForm.reset();
          const pid = fd.get('patient_id');
          const pname = document.getElementById('pd_name').textContent;
          openPatientDrawer(+pid, pname);
        } catch (err) { show(alertBox, err.message, 'error'); }
        finally { btn.disabled = false; btn.textContent = 'Save Prescription'; }
      });
    }
  });

  // ---------------- Patient printable report ----------------
  window.generatePatientReport = function () {
    const data = window.__currentPatient;
    if (!data) return alert('Open a patient first.');
    const p = data.patient;
    const now = new Date().toLocaleString();
    const w = window.open('', '_blank');

    const sec = (title, rows) => `
      <h2 style="color:#0b8483;border-bottom:1px solid #e2e8f0;padding-bottom:4px">${title}</h2>
      <table style="width:100%;border-collapse:collapse;margin-bottom:16px">
        ${rows.map(([k,v]) => `<tr>
          <td style="padding:6px 8px;border:1px solid #e2e8f0;background:#f8fafc;width:35%"><b>${esc(k)}</b></td>
          <td style="padding:6px 8px;border:1px solid #e2e8f0">${esc(v ?? '—')}</td>
        </tr>`).join('')}
      </table>`;

    const tbl = (title, rows, keys, headers) => {
      if (!rows || !rows.length) {
        return `<h2 style="color:#0b8483">${title}</h2><p style="color:#64748b">No records.</p>`;
      }
      return `<h2 style="color:#0b8483;border-bottom:1px solid #e2e8f0;padding-bottom:4px">${title}</h2>
        <table style="width:100%;border-collapse:collapse;margin-bottom:16px;font-size:13px">
          <thead><tr>${headers.map(h => `<th style="padding:6px;border:1px solid #e2e8f0;background:#0b8483;color:#fff;text-align:left">${h}</th>`).join('')}</tr></thead>
          <tbody>${rows.map(r => `<tr>${keys.map(k => `<td style="padding:6px;border:1px solid #e2e8f0">${esc(r[k] ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody>
        </table>`;
    };

    w.document.write(`<!doctype html><html><head>
      <title>Patient Report — ${esc(p.full_name)}</title>
      <style>body{font-family:Arial,sans-serif;max-width:880px;margin:30px auto;padding:24px;color:#0f172a}
        .no-print{margin-top:24px;text-align:center}
        @media print { .no-print{display:none} }
      </style>
    </head><body>
      <div style="border-bottom:2px solid #0b8483;padding-bottom:10px;margin-bottom:14px">
        <h1 style="color:#0b8483;margin:0">MediCare — Patient Report</h1>
        <div style="display:flex;justify-content:space-between;color:#64748b;font-size:13px;margin-top:4px">
          <span>Generated: ${now}</span>
          <span>Patient: ${esc(p.full_name)}</span>
        </div>
      </div>

      ${sec('Profile', [
        ['Name', p.full_name], ['Email', p.email], ['Phone', p.phone],
        ['IoT Device', p.iot_device_id],
        ['Date of birth', p.date_of_birth], ['Gender', p.gender],
        ['Blood group', p.blood_group], ['Address', p.address]
      ])}

      ${sec('Summary', data.summary.map(s => [s.label, s.value]))}

      ${tbl('Vitals (latest 50)', data.vitals,
        ['recorded_at','heart_rate','systolic','diastolic','spo2','temperature'],
        ['Recorded','HR','Sys','Dia','SpO₂','Temp °C'])}

      ${tbl('Appointments', data.appointments,
        ['scheduled_at','doctor_name','status','notes'],
        ['When','Doctor','Status','Notes'])}

      ${tbl('Prescriptions', data.prescriptions,
        ['issued_at','medication','dosage','instructions','doctor_name'],
        ['Date','Medication','Dosage','Instructions','By'])}

      <div class="no-print">
        <button onclick="window.print()" style="background:#0b8483;color:#fff;border:0;padding:10px 18px;border-radius:6px;cursor:pointer">Print / Save as PDF</button>
      </div>
    </body></html>`);
    w.document.close();
  };

  function show(box, msg, type) {
    box.textContent = msg;
    box.className = 'alert alert-' + (type || 'info');
    box.style.display = 'block';
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
})();

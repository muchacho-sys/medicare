// MediCare — report generation, CSV export, and "Add Vitals" form wiring.
// Works alongside dashboard.js (which exposes window.__dashboardData).

// ---------- Existing printable report (kept for doctor / admin) ----------
function generateReport(role) {
  const data = window.__dashboardData;
  if (!data) return alert('Dashboard data not loaded yet.');

  const w = window.open('', '_blank');
  const now = new Date().toLocaleString();
  const u = data.user || {};

  let body = '';
  if (role === 'patient') {
    body += sectionHTML('Patient Information', [
      ['Name', u.full_name], ['Email', u.email],
      ['IoT Device ID', u.iot_device_id || '—'],
      ['Blood Group', u.blood_group || '—'],
      ['Date of Birth', u.date_of_birth || '—']
    ]);
    body += listTable('Recent Vitals (IoT readings)', data.vitals,
      ['recorded_at','heart_rate','systolic','diastolic','spo2','temperature'],
      ['Recorded','HR','Sys','Dia','SpO₂','Temp']);
    body += listTable('Appointments', data.appointments,
      ['scheduled_at','doctor_name','status','notes'],
      ['When','Doctor','Status','Notes']);
    body += listTable('Prescriptions', data.prescriptions,
      ['issued_at','medication','dosage','instructions','doctor_name'],
      ['Date','Medication','Dosage','Instructions','Doctor']);
  }
  if (role === 'doctor') {
    body += sectionHTML('Doctor Information', [
      ['Name', u.full_name], ['Email', u.email],
      ['Specialization', u.specialization || '—'],
      ['License', u.license_no || '—']
    ]);
    body += listTable('Appointments', data.appointments,
      ['scheduled_at','patient_name','status','notes'],
      ['When','Patient','Status','Notes']);
    body += listTable('My Patients', data.patients,
      ['full_name','iot_device_id','gender','blood_group','phone'],
      ['Patient','IoT Device','Gender','Blood','Phone']);
    body += listTable('Prescriptions Issued', data.prescriptions,
      ['issued_at','patient_name','medication','dosage'],
      ['Date','Patient','Medication','Dosage']);
  }
  if (role === 'admin') {
    body += sectionHTML('System Statistics',
      data.stats.map(s => [s.label, s.value]));
    body += listTable('Doctors', data.doctors,
      ['full_name','email','specialization','license_no'],
      ['Name','Email','Specialization','License']);
    body += listTable('Patients', data.patients,
      ['full_name','email','iot_device_id','gender','blood_group'],
      ['Name','Email','IoT Device','Gender','Blood']);
    body += listTable('All Appointments', data.appointments,
      ['scheduled_at','patient_name','doctor_name','status'],
      ['When','Patient','Doctor','Status']);
  }

  w.document.write(`<!doctype html><html><head>
    <title>${role.toUpperCase()} Report — MediCare</title>
    <link rel="stylesheet" href="../css/styles.css">
  </head><body>
    <div class="report" style="max-width:880px;margin:30px auto;padding:24px;background:#fff">
      <div class="report-header" style="border-bottom:2px solid #0b8483;padding-bottom:10px;margin-bottom:14px">
        <h1 style="color:#0b8483">MediCare — ${capitalize(role)} Report</h1>
        <div class="report-meta" style="display:flex;justify-content:space-between;color:#64748b;font-size:13px;margin-top:4px">
          <span>Generated: ${now}</span>
          <span>For: ${escapeHtml(u.full_name || '')}</span>
        </div>
      </div>
      ${body}
      <div class="no-print" style="margin-top:24px;text-align:center;">
        <button class="btn btn-primary" onclick="window.print()">Print / Save as PDF</button>
      </div>
    </div>
  </body></html>`);
  w.document.close();
}

// ---------- NEW: Patient Health Report (inline preview + CSV) ----------
document.addEventListener('DOMContentLoaded', () => {
  const form    = document.getElementById('reportForm');
  const preview = document.getElementById('reportPreview');
  const printBtn = document.getElementById('printReportBtn');
  const csvBtn   = document.getElementById('downloadCsvBtn');

  // -- Default date range: last 30 days
  if (form) {
    const today = new Date();
    const past  = new Date(); past.setDate(past.getDate() - 30);
    document.getElementById('reportFrom').value = past.toISOString().slice(0,10);
    document.getElementById('reportTo').value   = today.toISOString().slice(0,10);
  }

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      preview.innerHTML = '<p style="color:var(--muted)">Generating…</p>';
      try {
        const data = await fetchReport(qsParams(form));
        renderReportPreview(preview, data);
        window.__lastReport = data;
      } catch (err) {
        preview.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
      }
    });
  }

  if (printBtn) {
    printBtn.addEventListener('click', async () => {
      try {
        const data = window.__lastReport || await fetchReport(qsParams(form));
        openPrintableReport(data);
      } catch (err) { alert(err.message); }
    });
  }

  if (csvBtn) {
    csvBtn.addEventListener('click', () => {
      const params = qsParams(form); params.set('format', 'csv');
      // Direct download – the browser will handle the CSV stream
      window.location.href = '../php/get_report.php?' + params.toString();
    });
  }

});

function qsParams(form) {
  const fd = new FormData(form);
  const p = new URLSearchParams();
  ['from','to'].forEach(k => { const v = fd.get(k); if (v) p.set(k, v); });
  return p;
}

async function fetchReport(params) {
  const url = '../php/get_report.php' + (params.toString() ? '?' + params.toString() : '');
  const res = await fetch(url, { credentials: 'same-origin', headers: { 'Accept': 'application/json' } });
  const text = await res.text();
  if (!text) throw new Error('Empty response (HTTP ' + res.status + ').');
  let data; try { data = JSON.parse(text); }
  catch { throw new Error('Server did not return JSON: ' + text.slice(0,180)); }
  if (!data.success) throw new Error(data.message || 'Failed');
  return data;
}

function renderReportPreview(el, data) {
  const u = data.user;
  const s = data.summary;
  const range = (data.range.from || '—') + '  →  ' + (data.range.to || 'now');
  const card = (label, info) => `
    <div class="summary-card">
      <div class="label">${label}</div>
      <div class="value">${info.avg ?? '—'}</div>
      <div class="meta">min ${info.min ?? '—'} · max ${info.max ?? '—'} · n=${info.count}</div>
    </div>`;

  el.innerHTML = `
    <div class="report-preview">
      <h4>Patient Profile</h4>
      <table>
        <tr><th style="width:30%">Name</th><td>${escapeHtml(u.full_name)}</td></tr>
        <tr><th>Email</th><td>${escapeHtml(u.email)}</td></tr>
        <tr><th>Phone</th><td>${escapeHtml(u.phone || '—')}</td></tr>
        <tr><th>IoT Device</th><td>${escapeHtml(u.iot_device_id)}</td></tr>
        <tr><th>Blood Group</th><td>${escapeHtml(u.blood_group || '—')}</td></tr>
        <tr><th>Date of Birth</th><td>${escapeHtml(u.date_of_birth || '—')}</td></tr>
        <tr><th>Range</th><td>${escapeHtml(range)}</td></tr>
        <tr><th>Generated</th><td>${escapeHtml(data.generated_at)}</td></tr>
      </table>

      <h4>Vitals Summary (${s.readings} readings)</h4>
      <div class="summary-grid">
        ${card('Heart Rate (bpm)', s.heart_rate)}
        ${card('Systolic',         s.systolic)}
        ${card('Diastolic',        s.diastolic)}
        ${card('SpO₂ (%)',         s.spo2)}
        ${card('Temp (°C)',        s.temperature)}
      </div>

      <h4>Vital Readings</h4>
      ${listTable('', data.vitals,
          ['recorded_at','heart_rate','systolic','diastolic','spo2','temperature'],
          ['Recorded','HR','Sys','Dia','SpO₂','Temp'])}

      <h4>Appointments</h4>
      ${listTable('', data.appointments,
          ['scheduled_at','doctor_name','status','notes'],
          ['When','Doctor','Status','Notes'])}

      <h4>Prescriptions</h4>
      ${listTable('', data.prescriptions,
          ['issued_at','medication','dosage','instructions','doctor_name'],
          ['Date','Medication','Dosage','Instructions','Doctor'])}
    </div>`;
}

function openPrintableReport(data) {
  const w = window.open('', '_blank');
  const u = data.user;
  const s = data.summary;
  const range = (data.range.from || '—') + ' → ' + (data.range.to || 'now');
  const card = (label, info) => `
    <div style="background:#f0fdfa;border:1px solid #ccfbf1;border-radius:10px;padding:10px;min-width:130px">
      <div style="font-size:11px;color:#64748b;text-transform:uppercase">${label}</div>
      <div style="font-size:18px;font-weight:700;color:#0b8483">${info.avg ?? '—'}</div>
      <div style="font-size:11px;color:#64748b">min ${info.min ?? '—'} · max ${info.max ?? '—'} · n=${info.count}</div>
    </div>`;
  w.document.write(`<!doctype html><html><head>
    <title>Health Report — ${escapeHtml(u.full_name)}</title>
    <link rel="stylesheet" href="../css/styles.css">
  </head><body>
    <div style="max-width:880px;margin:30px auto;padding:24px;background:#fff">
      <div style="border-bottom:2px solid #0b8483;padding-bottom:10px;margin-bottom:14px">
        <h1 style="color:#0b8483">MediCare — Patient Health Report</h1>
        <div style="display:flex;justify-content:space-between;color:#64748b;font-size:13px;margin-top:4px">
          <span>Patient: <b>${escapeHtml(u.full_name)}</b> · IoT ${escapeHtml(u.iot_device_id)}</span>
          <span>Range: ${escapeHtml(range)}</span>
        </div>
        <div style="color:#64748b;font-size:12px">Generated ${escapeHtml(data.generated_at)}</div>
      </div>

      ${sectionHTML('Profile', [
        ['Email', u.email], ['Phone', u.phone || '—'],
        ['Blood Group', u.blood_group || '—'], ['Date of Birth', u.date_of_birth || '—'],
        ['Address', u.address || '—']
      ])}

      <h3 style="margin-top:18px">Vitals Summary (${s.readings} readings)</h3>
      <div style="display:flex;flex-wrap:wrap;gap:10px;margin:8px 0 14px">
        ${card('Heart Rate', s.heart_rate)}
        ${card('Systolic',   s.systolic)}
        ${card('Diastolic',  s.diastolic)}
        ${card('SpO₂',       s.spo2)}
        ${card('Temp °C',    s.temperature)}
      </div>

      ${listTable('Vital Readings', data.vitals,
          ['recorded_at','heart_rate','systolic','diastolic','spo2','temperature'],
          ['Recorded','HR','Sys','Dia','SpO₂','Temp'])}
      ${listTable('Appointments', data.appointments,
          ['scheduled_at','doctor_name','status','notes'],
          ['When','Doctor','Status','Notes'])}
      ${listTable('Prescriptions', data.prescriptions,
          ['issued_at','medication','dosage','instructions','doctor_name'],
          ['Date','Medication','Dosage','Instructions','Doctor'])}

      <div class="no-print" style="margin-top:24px;text-align:center;">
        <button class="btn btn-primary" onclick="window.print()">Print / Save as PDF</button>
      </div>
    </div>
  </body></html>`);
  w.document.close();
}

function sectionHTML(title, rows) {
  return `<h3 style="margin-top:18px;">${title}</h3>
    <table>${rows.map(([k,v]) => `<tr><th style="width:35%">${escapeHtml(k)}</th><td>${escapeHtml(v ?? '—')}</td></tr>`).join('')}</table>`;
}

function listTable(title, rows, keys, headers) {
  const heading = title ? `<h3 style="margin-top:18px;">${title}</h3>` : '';
  if (!rows || rows.length === 0) {
    return `${heading}<p style="color:#64748b">No data.</p>`;
  }
  return `${heading}<table>
      <thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r=>`<tr>${keys.map(k=>`<td>${escapeHtml(r[k] ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>`;
}

function capitalize(s){ return s.charAt(0).toUpperCase() + s.slice(1); }
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
}

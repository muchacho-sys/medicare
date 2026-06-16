// Dashboard loader: fetches role-specific data and renders sections.
// Resilient to backend errors — surfaces a clear inline message instead of
// a blank page or a JSON-parse exception.

async function loadDashboard(role) {
  // Logout wiring (works even if data load fails)
  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      try { await fetch('../php/logout.php', { credentials: 'same-origin' }); } catch (_) {}
      window.location.href = '../index.html';
    });
  }

  try {
    const res = await fetch('../php/get_dashboard.php?role=' + encodeURIComponent(role), {
      credentials: 'same-origin',
      headers: { 'Accept': 'application/json' }
    });
    const text = await res.text();

    if (!text || !text.trim()) {
      throw new Error('Server returned an empty response (HTTP ' + res.status +
        '). Check that PHP is running and php/get_dashboard.php is reachable.');
    }
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      if (text.trim().startsWith('<?php') || text.includes('<?php')) {
        throw new Error('PHP is NOT being executed by your web server — the response is raw PHP source code. ' +
          'Run the app through Apache + PHP (XAMPP/WAMP/MAMP). Open ../setup-check.html for a full diagnosis.');
      }
      const snippet = text.replace(/\s+/g, ' ').slice(0, 220);
      throw new Error('Server did not return JSON (HTTP ' + res.status + '): ' + snippet);
    }
    if (res.status === 401) {
      // Not authenticated — back to login.
      window.location.href = '../index.html';
      return;
    }
    if (!data.success) {
      throw new Error(data.message || ('Request failed (HTTP ' + res.status + ')'));
    }

    // Greeting
    const name = data.user && data.user.full_name ? data.user.full_name : '';
    setText('userName', name);
    setText('sideName', name);
    setText('welcomeName', name.replace(/^Dr\.?\s*/i, ''));

    // Stats
    renderStats(data.stats);

    if (role === 'patient') {
      renderTable('vitalsTable', data.vitals,
        ['recorded_at', 'heart_rate', 'systolic', 'diastolic', 'spo2', 'temperature'],
        ['Recorded At', 'HR (bpm)', 'Systolic', 'Diastolic', 'SpO₂ (%)', 'Temp (°C)']);
      renderAppointments('appointmentsTable', data.appointments);
      renderTable('prescriptionsTable', data.prescriptions,
        ['issued_at', 'medication', 'dosage', 'instructions', 'doctor_name'],
        ['Date', 'Medication', 'Dosage', 'Instructions', 'Prescribed By']);
    }
    if (role === 'doctor') {
      renderAppointments('appointmentsTable', data.appointments);
      renderTable('patientsTable', data.patients,
        ['full_name', 'iot_device_id', 'gender', 'blood_group', 'phone'],
        ['Patient', 'IoT Device', 'Gender', 'Blood', 'Phone']);
      renderTable('prescriptionsTable', data.prescriptions,
        ['issued_at', 'patient_name', 'medication', 'dosage'],
        ['Date', 'Patient', 'Medication', 'Dosage']);
    }
    if (role === 'admin') {
      renderTable('doctorsTable', data.doctors,
        ['full_name', 'email', 'specialization', 'license_no', 'years_experience'],
        ['Name', 'Email', 'Specialization', 'License', 'Years']);
      renderTable('patientsTable', data.patients,
        ['full_name', 'email', 'iot_device_id', 'gender', 'blood_group'],
        ['Name', 'Email', 'IoT Device', 'Gender', 'Blood']);
      renderAppointments('appointmentsTable', data.appointments);
    }

    window.__dashboardData = data;
    window.__role = role;
  } catch (err) {
    showDashboardError(err.message);
  }
}

function showDashboardError(msg) {
  // Inline banner — preserves the page chrome (header, logout button).
  const main = document.querySelector('main.content') || document.body;
  const banner = document.createElement('div');
  banner.className = 'alert alert-error';
  banner.style.margin = '20px';
  banner.innerHTML =
    '<strong>Could not load dashboard.</strong><br>' +
    '<span style="font-size:13px">' + escapeHtml(msg) + '</span><br>' +
    '<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">' +
      '<button class="btn btn-primary" onclick="location.reload()">Retry</button> ' +
      '<a class="btn btn-secondary" href="../setup-check.html" target="_blank">Setup check</a> ' +
      '<a class="btn btn-secondary" href="../php/health.php" target="_blank">Health check</a> ' +
      '<a class="btn btn-secondary" href="../index.html">Back to login</a>' +
    '</div>';
  main.prepend(banner);
}

function setText(id, txt) {
  const el = document.getElementById(id);
  if (el) el.textContent = txt;
}

function renderStats(stats) {
  const grid = document.getElementById('statsGrid');
  if (!grid || !stats) return;
  grid.innerHTML = stats.map(s =>
    `<div class="stat">
       <div class="label">${escapeHtml(s.label)}</div>
       <div class="value">${escapeHtml(String(s.value))}</div>
       ${s.delta ? `<div class="delta">${escapeHtml(s.delta)}</div>` : ''}
     </div>`).join('');
}

function renderTable(id, rows, keys, headers) {
  const el = document.getElementById(id);
  if (!el) return;
  if (!rows || rows.length === 0) {
    el.innerHTML = '<p style="color:var(--muted);font-size:14px;">No records yet.</p>';
    return;
  }
  el.innerHTML = `<table>
    <thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => `<tr>${keys.map(k => `<td>${escapeHtml(r[k] ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody>
  </table>`;
}

function renderAppointments(id, rows) {
  const el = document.getElementById(id);
  if (!el) return;
  if (!rows || rows.length === 0) {
    el.innerHTML = '<p style="color:var(--muted);font-size:14px;">No appointments.</p>';
    return;
  }
  el.innerHTML = `<table>
    <thead><tr><th>When</th><th>Patient</th><th>Doctor</th><th>Status</th><th>Notes</th></tr></thead>
    <tbody>${rows.map(r => `<tr>
      <td>${escapeHtml(r.scheduled_at)}</td>
      <td>${escapeHtml(r.patient_name ?? '—')}</td>
      <td>${escapeHtml(r.doctor_name ?? '—')}</td>
      <td><span class="badge badge-${r.status}">${r.status}</span></td>
      <td>${escapeHtml(r.notes ?? '')}</td>
    </tr>`).join('')}</tbody>
  </table>`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
}

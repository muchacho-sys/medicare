// Auth: handles login + registration form submissions.
// Uses a JSON-safe fetch helper so a blank/HTML response from PHP shows a
// clear message instead of "Unexpected end of JSON input".

async function postJSON(url, formData) {
  let res, text;
  try {
    res = await fetch(url, { method: 'POST', body: formData, credentials: 'same-origin' });
  } catch (networkErr) {
    throw new Error('Could not reach server: ' + networkErr.message);
  }
  try {
    text = await res.text();
  } catch (e) {
    throw new Error('Empty response from server (HTTP ' + res.status + ')');
  }
  if (!text || !text.trim()) {
    throw new Error('Server returned an empty response (HTTP ' + res.status +
      '). Check that PHP is running and the file path is correct.');
  }
  try {
    return JSON.parse(text);
  } catch (e) {
    if (text.trim().startsWith('<?php') || text.includes('<?php')) {
      throw new Error('PHP is NOT being executed by your web server. The response contains raw PHP source code. ' +
        'You must run this app through Apache + PHP (XAMPP/WAMP/MAMP) — not a static file server like Live Server, ' +
        'python http.server, or by double-clicking the HTML file. Open setup-check.html for a full diagnosis.');
    }
    if (res.status === 405) {
      throw new Error('HTTP 405: Your web server does not allow POST requests to .php files. This means PHP is not ' +
        'installed/enabled. Use XAMPP/WAMP/MAMP and open the app at http://localhost/telemed/. See setup-check.html.');
    }
    const snippet = text.replace(/\s+/g, ' ').slice(0, 180);
    throw new Error('Server did not return JSON (HTTP ' + res.status + '): ' + snippet);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  // Role tabs on login page
  const roleTabs = document.getElementById('roleTabs');
  const roleInput = document.getElementById('roleInput');
  if (roleTabs && roleInput) {
    roleTabs.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        roleTabs.querySelectorAll('button').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        roleInput.value = btn.dataset.role;
      });
    });
  }

  // Login form
  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    if (window.MediValidate) MediValidate.attachRealtime(loginForm, 'login');
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert();
      if (window.MediValidate) {
        const { ok } = MediValidate.validateForm(loginForm, 'login');
        if (!ok) return showAlert('Please fix the highlighted fields.', 'error');
      }
      try {
        const json = await postJSON('php/login.php', new FormData(loginForm));
        if (!json.success) return showAlert(json.message || 'Login failed', 'error');
        const map = {
          patient: 'pages/patient-dashboard.html',
          doctor:  'pages/doctor-dashboard.html',
          admin:   'pages/admin-dashboard.html'
        };
        window.location.href = map[json.role] || 'index.html';
      } catch (err) {
        showAlert(err.message, 'error');
      }
    });
  }

  // Registration form
  const regForm = document.getElementById('registerForm');
  if (regForm) {
    if (window.MediValidate) MediValidate.attachRealtime(regForm, 'register');

    // Auto-uppercase IoT device id as the user types
    const iot = regForm.elements['iot_device_id'];
    if (iot) iot.addEventListener('input', () => {
      const pos = iot.selectionStart;
      iot.value = iot.value.toUpperCase();
      try { iot.setSelectionRange(pos, pos); } catch (_) {}
    });

    regForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert();
      if (window.MediValidate) {
        const { ok } = MediValidate.validateForm(regForm, 'register');
        if (!ok) return showAlert('Please fix the highlighted fields.', 'error');
      }
      try {
        const json = await postJSON('php/register.php', new FormData(regForm));
        if (!json.success) return showAlert(json.message || 'Registration failed', 'error');
        showAlert('Account created successfully!', 'success');
        regForm.reset();
        const modal = document.getElementById('successModal');
        if (modal) modal.style.display = 'flex';
        else setTimeout(() => window.location.href = 'index.html', 1200);
      } catch (err) {
        showAlert(err.message, 'error');
      }
    });
  }
});

function showAlert(msg, type) {
  const box = document.getElementById('alertBox');
  if (!box) return;
  box.innerHTML = `<div class="alert alert-${type}">${escapeHtml(msg)}</div>`;
}
function clearAlert() {
  const box = document.getElementById('alertBox');
  if (box) box.innerHTML = '';
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
}

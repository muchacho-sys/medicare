// MediCare — shared form validation utilities
// Provides: field-level rules, inline error messages, real-time validation,
// and a single validateForm() entry point used by auth.js.

(function (global) {
  'use strict';

  // ---------- Rules ----------
  const RULES = {
    required: (v) => (v !== null && v !== undefined && String(v).trim() !== '')
      ? null : 'This field is required.',

    email: (v) => {
      if (!v) return null;
      // RFC-5322-lite: local@domain.tld, no spaces, TLD >= 2 chars
      const re = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/;
      return re.test(String(v).trim()) ? null : 'Please enter a valid email address.';
    },

    minLength: (n) => (v) =>
      (!v || String(v).length >= n) ? null : `Must be at least ${n} characters.`,

    maxLength: (n) => (v) =>
      (!v || String(v).length <= n) ? null : `Must be no more than ${n} characters.`,

    fullName: (v) => {
      if (!v) return null;
      const s = String(v).trim();
      if (s.length < 2) return 'Name must be at least 2 characters.';
      if (s.length > 100) return 'Name is too long.';
      if (!/^[A-Za-z][A-Za-z .'\-]*$/.test(s))
        return 'Name may only contain letters, spaces, apostrophes and hyphens.';
      if (!/\s/.test(s)) return 'Please enter your full name (first and last).';
      return null;
    },

    phone: (v) => {
      if (!v) return null;
      const digits = String(v).replace(/[^\d]/g, '');
      if (digits.length < 7 || digits.length > 15)
        return 'Phone number must be 7–15 digits.';
      if (!/^[+]?[\d\s\-()]+$/.test(String(v)))
        return 'Phone may only contain digits, spaces, +, -, ( and ).';
      return null;
    },

    password: (v) => {
      if (!v) return null;
      if (v.length < 6) return 'Password must be at least 6 characters.';
      if (v.length > 128) return 'Password is too long.';
      if (!/[A-Za-z]/.test(v)) return 'Password must contain at least one letter.';
      if (!/[0-9]/.test(v)) return 'Password must contain at least one number.';
      return null;
    },

    dateOfBirth: (v) => {
      if (!v) return null;
      const d = new Date(v);
      if (isNaN(d.getTime())) return 'Invalid date.';
      const now = new Date();
      if (d > now) return 'Date of birth cannot be in the future.';
      const age = (now - d) / (365.25 * 24 * 3600 * 1000);
      if (age < 1) return 'Patient must be at least 1 year old.';
      if (age > 120) return 'Please enter a valid date of birth.';
      return null;
    },

    gender: (v) =>
      ['male', 'female', 'other'].includes(v) ? null : 'Please select a gender.',

    iotDeviceId: (v) => {
      if (!v) return null;
      const s = String(v).trim().toUpperCase();
      // Format: IOT-XXXX-NNNN  (4 alphanumeric block, 4 digit block)
      if (!/^IOT-[A-Z0-9]{3,6}-\d{3,6}$/.test(s))
        return 'Format must be IOT-XXXX-0001 (letters/numbers, then digits).';
      return null;
    },

    bloodGroup: (v) => {
      if (!v) return null; // optional
      return ['A+','A-','B+','B-','AB+','AB-','O+','O-'].includes(v)
        ? null : 'Invalid blood group.';
    },

    role: (v) =>
      ['patient', 'doctor', 'admin'].includes(v) ? null : 'Please choose a role.',
  };

  // ---------- Field configs ----------
  const FIELD_CONFIGS = {
    login: {
      role:     [RULES.required, RULES.role],
      email:    [RULES.required, RULES.email, RULES.maxLength(255)],
      password: [RULES.required], // do not enforce strength on login
    },
    register: {
      full_name:     [RULES.required, RULES.fullName],
      email:         [RULES.required, RULES.email, RULES.maxLength(255)],
      phone:         [RULES.required, RULES.phone],
      password:      [RULES.required, RULES.password],
      date_of_birth: [RULES.required, RULES.dateOfBirth],
      gender:        [RULES.required, RULES.gender],
      blood_group:   [RULES.bloodGroup],
      iot_device_id: [RULES.required, RULES.iotDeviceId],
      address:       [RULES.maxLength(255)],
    },
  };

  // ---------- DOM helpers ----------
  function setError(input, message) {
    if (!input) return;
    const group = input.closest('.form-group') || input.parentElement;
    if (!group) return;
    let err = group.querySelector('.field-error');
    if (!err) {
      err = document.createElement('small');
      err.className = 'field-error';
      group.appendChild(err);
    }
    if (message) {
      err.textContent = message;
      input.classList.add('is-invalid');
      input.setAttribute('aria-invalid', 'true');
    } else {
      err.textContent = '';
      input.classList.remove('is-invalid');
      input.removeAttribute('aria-invalid');
    }
  }

  function runRules(value, rules) {
    for (const r of rules) {
      const msg = r(value);
      if (msg) return msg;
    }
    return null;
  }

  function validateField(form, name, rules) {
    const input = form.elements[name];
    if (!input) return null;
    const value = (input.type === 'checkbox') ? input.checked : input.value;
    const msg = runRules(value, rules);
    setError(input, msg);
    return msg;
  }

  function validateForm(form, configKey) {
    const config = FIELD_CONFIGS[configKey];
    if (!config) return { ok: true, errors: {} };
    const errors = {};
    let firstInvalid = null;
    for (const [name, rules] of Object.entries(config)) {
      const msg = validateField(form, name, rules);
      if (msg) {
        errors[name] = msg;
        if (!firstInvalid) firstInvalid = form.elements[name];
      }
    }
    if (firstInvalid && typeof firstInvalid.focus === 'function') firstInvalid.focus();
    return { ok: Object.keys(errors).length === 0, errors, firstInvalid };
  }

  function attachRealtime(form, configKey) {
    const config = FIELD_CONFIGS[configKey];
    if (!config) return;
    for (const [name, rules] of Object.entries(config)) {
      const input = form.elements[name];
      if (!input) continue;
      const handler = () => validateField(form, name, rules);
      input.addEventListener('blur', handler);
      // re-validate on input only after first blur, to avoid noisy errors
      input.addEventListener('input', () => {
        if (input.classList.contains('is-invalid')) handler();
      });
      input.addEventListener('change', handler);
    }
  }

  global.MediValidate = { validateForm, attachRealtime, RULES, FIELD_CONFIGS };
})(window);

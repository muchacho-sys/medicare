# MediCare — Telemedicine Platform (v4)

A role-based telemedicine app: HTML/CSS/JS frontend + PHP backend + MySQL via phpMyAdmin.

## ⚠ READ THIS FIRST — How to run this app

This app uses **PHP**. PHP files (`.php`) must be **executed by a real PHP-capable web server** (Apache).

You **cannot** run this app by:
- ❌ Double-clicking `index.html` (uses `file://` protocol)
- ❌ VS Code "Live Server" extension (static files only — no PHP)
- ❌ `python -m http.server` / `npx serve` / `http-server` (no PHP)

You **must** use one of:
- ✅ **XAMPP** (Windows/Mac/Linux) — recommended
- ✅ **WAMP** (Windows)
- ✅ **MAMP** (Mac)
- ✅ **Laragon** (Windows)

### Errors that mean PHP isn't running

| Error you see | Cause |
|---|---|
| `Server did not return JSON ... <?php session_start(); ...` | PHP files are being served as plain text. Use XAMPP. |
| `HTTP 405 Method Not Allowed` on register/login | Same — your dev server doesn't allow POST to `.php`. |
| Page just shows raw `<?php ... ?>` code | PHP not installed/enabled. |

## Setup with XAMPP (5 minutes)

1. **Install XAMPP** → https://www.apachefriends.org/
2. **Start Apache + MySQL** from the XAMPP control panel.
3. **Copy this folder** into your htdocs directory:
   - Windows: `C:\xampp\htdocs\telemed\`
   - macOS: `/Applications/XAMPP/htdocs/telemed/`
   - Linux: `/opt/lampp/htdocs/telemed/`
4. **Import the database**:
   - Open http://localhost/phpmyadmin
   - Click **New** → name it `telemed` → Create
   - Click the **Import** tab → choose `sql/schema.sql` → Go
5. **Verify everything works**:
   - Open http://localhost/telemed/setup-check.html
   - All checks should be green ✓
6. **Use the app**:
   - Open http://localhost/telemed/index.html

## Demo accounts (seeded by schema.sql)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@medicare.com` | `admin123` |
| Doctor | `dr.smith@medicare.com` | `doctor123` |
| Patient | `patient@medicare.com` | `patient123` |

## Diagnostics

- **`setup-check.html`** — Browser-side check: confirms PHP runs, DB connects, tables exist.
- **`php/health.php`** — JSON endpoint with PHP version, DB status, table list, hash validity.

## Project structure

```
telemed/
├── index.html              ← Login (patient/doctor/admin tabs)
├── register.html           ← Patient registration (incl. IoT device ID)
├── setup-check.html        ← ⚙ Diagnostics — open this if anything fails
├── css/styles.css
├── js/
│   ├── auth.js             ← Login + register submit handlers
│   ├── dashboard.js        ← Loads role-specific dashboard data
│   └── reports.js          ← Printable report generation
├── pages/
│   ├── patient-dashboard.html
│   ├── doctor-dashboard.html
│   └── admin-dashboard.html
├── php/
│   ├── db.php              ← PDO connection + JSON-safe error handling
│   ├── session.php         ← Auth/role guards (returns JSON 401)
│   ├── login.php
│   ├── register.php
│   ├── logout.php
│   ├── get_dashboard.php   ← Returns role-scoped JSON for the dashboards
│   └── health.php          ← Diagnostic JSON endpoint
└── sql/
    └── schema.sql          ← Tables + seed data + working bcrypt hashes
```

## Database (key tables)

- `users` (id, email, password_hash, role, full_name)
- `patients` (user_id → users, **iot_device_id**, dob, gender, blood_group, …)
- `doctors` (user_id → users, specialization, license_no, years_experience, …)
- `appointments` (patient_id, doctor_id, scheduled_at, status, notes)
- `prescriptions` (appointment_id, medication, dosage, instructions, issued_at)
- `vitals` (patient_id, recorded_at, heart_rate, systolic, diastolic, spo2, temperature) ← IoT data

## Changing DB credentials

Edit `php/db.php`:
```php
$DB_HOST = '127.0.0.1';
$DB_NAME = 'telemed';
$DB_USER = 'root';
$DB_PASS = '';        // XAMPP default
```

---

## v6 — Patient Report Generation & IoT data entry

The Patient Dashboard now includes:

1. **Record New IoT Reading** — form posts to `php/add_vitals.php`, validates and inserts into the `vitals` table (linked to the logged-in patient via session).
2. **Generate Health Report** — date-range filter (default last 30 days) calling `php/get_report.php`:
   - Inline preview with vitals **summary** (avg / min / max / count for HR, BP, SpO₂, Temp).
   - **Print / Save as PDF** opens a printable view (uses browser print → PDF).
   - **Download CSV** streams a CSV export of the same range.

All endpoints require a valid patient session (via `session.php`) and return JSON (or CSV for export).
No schema change required — uses existing `vitals`, `appointments`, `prescriptions`, `patients`, `users` tables.

---

## v7 — Admin & Doctor Workflows

**Admin dashboard:**
- New "Add New Doctor" form. Creates the user account + doctor profile in one transaction (`php/add_doctor.php`).

**Doctor dashboard:**
- "My Patients" list now shows ALL patients in the system; each row has a **View** button.
- Clicking **View** opens a side drawer with the patient's full record:
  - Profile (name, email, phone, IoT device, DOB, gender, blood group, address)
  - Summary stats (avg HR/SpO₂/Temp/BP, totals)
  - Latest 50 vitals readings, all appointments, all prescriptions
  - **Schedule Appointment** form  → `php/add_appointment.php`
  - **Write Prescription** form    → `php/add_prescription.php`
  - **Print / Save as PDF** generates a per-patient report

**New endpoints:**
| File | Method | Role | Purpose |
|---|---|---|---|
| `php/add_doctor.php` | POST | admin | Create doctor account |
| `php/add_appointment.php` | POST | doctor | Schedule appointment |
| `php/add_prescription.php` | POST | doctor | Save prescription |
| `php/get_patient_detail.php` | GET  | doctor / admin | Full patient record + summary |

No SQL schema changes — replace the project files with this archive and you're done.

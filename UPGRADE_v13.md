# Upgrade to v13 — File-Driven Vitals (built on v9)

This build takes the **v9** application as its base and replaces the
**manual vitals input** with a **file-driven vitals feed**. Vitals now
live as JSON files in a separate `vitals/` folder and are uploaded to the
dashboards periodically to mimic changing vital signs.

## What changed vs v9

### Added
- `vitals/` — separate folder holding per-patient vitals files
  (`vitals_patient_1.json`, `vitals_patient_2.json`, `vitals_patient_3.json`)
  plus a `README.md` describing the JSON schema.
- `js/vitals-uploader.js` — `VitalsFeedUploader` class. Loads a JSON/CSV
  vitals file, then POSTs one reading at a time to `php/iot_ingest.php`
  on a configurable interval (default 5 s). Supports `loop` mode.
- `pages/vitals-feed.html` — control panel: pick patient, pick interval,
  pick one of the bundled vitals files (or upload your own), Start/Stop
  the feed, view a live log.
- `php/iot_ingest.php` — secure ingestion endpoint. Validates the
  `device_key`, stores the reading in the `vitals` table, then runs the
  v9 alert rules and writes any breaches to `vital_alerts`.
- `sql/upgrade_v10.sql` — adds `device_key` + `source` columns to
  `vitals` and creates the `iot_devices` table used by `iot_ingest.php`.

### Removed
- `php/add_vitals.php` — manual vitals entry endpoint, deleted.
- The "Add Vitals" form in the patient dashboard (the dashboard now shows
  an "Open Vitals Feed" link instead).
- Manual-vitals handlers in `js/dashboard.js`, `js/reports.js`,
  `js/alerts.js`, and the `manualVitals` rule in `js/validation.js`.

### Unchanged
- All v9 features (chat, payments, registration popup, doctor delete,
  alert generation) still work exactly as before.
- The `vitals` and `vital_alerts` tables keep the same shape — only two
  metadata columns are added via `upgrade_v10.sql`.

## Deploy

1. Extract `medicare-telemed_v13.zip` to the web root.
2. In phpMyAdmin, run (in order, skip the ones you've already applied):
   `sql/schema.sql` → `sql/upgrade_v8.sql` → `sql/upgrade_v9.sql` →
   `sql/upgrade_v10.sql`.
3. Open `pages/vitals-feed.html`, choose a patient + bundled vitals file,
   click **Start**. The patient dashboard will update every few seconds.

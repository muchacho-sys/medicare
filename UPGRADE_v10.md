# MediCare Telemed v10 — IoT Integration

## What changed
- **Added** `js/iot-simulator.js` — browser + Node CLI vitals streamer.
- **Added** `pages/simulator.html` — control panel UI for the simulator.
- **Added** `php/iot_ingest.php` — secure ingestion endpoint that stores readings and triggers v9 alerts.
- **Added** `sql/upgrade_v10.sql` — adds `device_key` + `source` columns and an `iot_devices` table.
- **Removed** `php/add_vitals.php` and the manual "Record New IoT Reading" form on the patient dashboard. All vitals now arrive via the IoT ingestion pipeline.
- The patient dashboard now links directly to the **IoT Simulator** page from the sidebar and the Vitals section.

## Deploy
1. Extract this archive over your existing `medicare-telemed/` install (it is additive except for `php/add_vitals.php`, which can be deleted).
2. Run `sql/upgrade_v10.sql` in phpMyAdmin.
3. Open `pages/simulator.html`, set a patient ID and API base URL, then press **Start**.

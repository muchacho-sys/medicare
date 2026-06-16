# MediCare v9 — Abnormal Vital Alerts

## What's new
Both patient and doctor dashboards now generate **automatic alerts** whenever an
IoT vitals reading falls outside safe clinical ranges.

- New section **Health Alerts** (patient) / **Patient Alerts** (doctor) in the sidebar.
- A red badge on the sidebar link shows unacknowledged count.
- A floating banner pops up the moment a new abnormal reading is saved
  (and a desktop notification, if the browser allows it).
- Each alert can be **Acknowledged** by the relevant party.
- Polling refreshes every 30 seconds.

## Thresholds (warning / critical)
| Vital | Warning band | Critical outside |
|---|---|---|
| Heart rate | 50–100 bpm | <40 or >130 |
| Systolic BP | 90–140 | <80 or >180 |
| Diastolic BP | 60–90 | <50 or >120 |
| SpO₂ | 95–100 % | <90 |
| Temperature | 36.0–37.8 °C | <35 or >39.5 |

## Install
1. Extract `medicare-telemed_v9.zip` over your existing install.
2. Run `sql/upgrade_v9.sql` in phpMyAdmin (additive — keeps all existing data).

## Files added / changed
- `sql/upgrade_v9.sql` *(new)* — `vital_alerts` table
- `php/_alerts_lib.php` *(new)* — threshold evaluator
- `php/get_alerts.php`, `php/ack_alert.php` *(new)*
- `php/add_vitals.php` — now creates alert rows on abnormal readings
- `js/alerts.js` *(new)* — polling, banner, acknowledge
- `pages/patient-dashboard.html`, `pages/doctor-dashboard.html` — Alerts section + nav
- `css/styles.css` — alert styling

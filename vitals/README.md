# Vitals Feed Files

This folder stores **patient vitals as standalone data files**, kept separate
from the application's PHP/JS source so that they can be edited, swapped, or
regenerated without touching code.

Each file is a JSON array of readings. The patient dashboard's "Vitals Feed"
panel uploads one row at a time, on a fixed interval, to `php/iot_ingest.php`
to mimic a wearable device streaming changing values.

## Filename convention

```
vitals_patient_<patientId>.json
```

Example: `vitals_patient_1.json` is the default feed for patient #1.

## Row schema

```json
{
  "heart_rate":    78,        // bpm
  "spo2":          97,        // %
  "temperature_c": 36.7,      // °C
  "systolic_bp":   120,       // mmHg
  "diastolic_bp":  80,        // mmHg
  "respiratory_rate": 16,     // breaths/min
  "glucose":       95         // mg/dL  (optional)
}
```

Any field may be omitted; the ingest endpoint validates ranges and stores
only what is present. A handful of out-of-range rows are included on purpose
so the alerting pipeline (`php/_alerts_lib.php` → `vital_alerts`) fires.

## How it is used

1. Patient opens **Patient Dashboard → Vitals Feed**.
2. They pick a feed file (default = `vitals_patient_<their id>.json`) or
   upload their own.
3. They press **Start streaming**; the page POSTs one row every N seconds
   (default 5s) to `php/iot_ingest.php`.
4. The dashboard auto-refreshes the latest vitals and any new alerts.

Manual entry of vitals is **disabled** by design — all readings enter the
system through this file-driven feed.

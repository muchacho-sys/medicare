# MediCare v8 — What's new

- **Chat + Audio/Video calls** in patient & doctor dashboards (Jitsi Meet rooms)
- **Patient Payments** section with history and total paid
- **Admin can remove doctors** (Remove button in Doctors table)
- **Registration success popup** after a patient registers

## Database upgrade
Run `sql/upgrade_v8.sql` in phpMyAdmin (or import it). It only ADDS the
`messages` and `payments` tables — existing data is preserved.

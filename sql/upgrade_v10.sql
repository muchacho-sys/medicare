-- MediCare Telemed v10 - IoT ingestion upgrade
-- Adds device + source tracking to the existing `vitals` table so we can
-- distinguish manual entries from streamed IoT readings.




USE telemed;
ALTER TABLE vitals
  ADD COLUMN IF NOT EXISTS device_key VARCHAR(64) NULL,
  ADD COLUMN IF NOT EXISTS source ENUM('manual','iot') NOT NULL DEFAULT 'manual' AFTER device_key;

-- Index to speed up the dashboard's "latest reading per patient" query
CREATE INDEX IF NOT EXISTS idx_vitals_patient_recorded
  ON vitals (patient_id, recorded_at DESC);

-- Optional registry of approved IoT devices (used if you later enforce X-Device-Key)
CREATE TABLE IF NOT EXISTS iot_devices (
  id INT AUTO_INCREMENT PRIMARY KEY,
  device_key VARCHAR(64) NOT NULL UNIQUE,
  patient_id INT NOT NULL,
  label VARCHAR(120) NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_iot_device_patient FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Seed the simulator's default device against patient #1 (safe if patient exists)
INSERT IGNORE INTO iot_devices (device_key, patient_id, label)
SELECT 'sim-device-001', id, 'Browser IoT Simulator'
FROM patients ORDER BY id ASC LIMIT 1;

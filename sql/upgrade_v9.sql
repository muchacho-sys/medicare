-- MediCare v9 upgrade — adds abnormal vital alerts (additive, safe to re-run).
USE telemed;

CREATE TABLE IF NOT EXISTS vital_alerts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  patient_id INT NOT NULL,
  vital_id INT NULL,
  vital_type VARCHAR(32) NOT NULL,
  value VARCHAR(32) NOT NULL,
  severity ENUM('warning','critical') NOT NULL DEFAULT 'warning',
  message VARCHAR(255) NOT NULL,
  acknowledged_by_patient TINYINT(1) NOT NULL DEFAULT 0,
  acknowledged_by_doctor  TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (patient_id), INDEX (created_at),
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
  FOREIGN KEY (vital_id)   REFERENCES vitals(id)   ON DELETE SET NULL
) ENGINE=InnoDB;

-- MediCare Telemedicine — Database schema
-- Import this file via phpMyAdmin (Import tab).
-- Safe to re-run: it drops and recreates all tables.

CREATE DATABASE IF NOT EXISTS telemed
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE telemed;

-- Drop in dependency order
DROP TABLE IF EXISTS vitals;
DROP TABLE IF EXISTS prescriptions;
DROP TABLE IF EXISTS appointments;
DROP TABLE IF EXISTS patients;
DROP TABLE IF EXISTS doctors;
DROP TABLE IF EXISTS users;

-- ---------- USERS (all roles) ----------
CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('patient','doctor','admin') NOT NULL,
  phone VARCHAR(30),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ---------- PATIENTS ----------
CREATE TABLE patients (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  iot_device_id VARCHAR(64) NOT NULL UNIQUE,
  date_of_birth DATE,
  gender ENUM('male','female','other'),
  address VARCHAR(255),
  blood_group VARCHAR(5),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------- DOCTORS ----------
CREATE TABLE doctors (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  specialization VARCHAR(120),
  license_no VARCHAR(60),
  years_experience INT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------- APPOINTMENTS ----------
CREATE TABLE appointments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  patient_id INT NOT NULL,
  doctor_id INT NOT NULL,
  scheduled_at DATETIME NOT NULL,
  status ENUM('pending','confirmed','completed','cancelled') DEFAULT 'pending',
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
  FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------- PRESCRIPTIONS ----------
CREATE TABLE prescriptions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  patient_id INT NOT NULL,
  doctor_id INT NOT NULL,
  medication VARCHAR(200) NOT NULL,
  dosage VARCHAR(120),
  instructions TEXT,
  issued_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
  FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------- VITALS (from IoT device) ----------
CREATE TABLE vitals (
  id INT AUTO_INCREMENT PRIMARY KEY,
  patient_id INT NOT NULL,
  iot_device_id VARCHAR(64) NOT NULL,
  heart_rate INT,
  systolic INT,
  diastolic INT,
  spo2 INT,
  temperature DECIMAL(4,1),
  recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===================================================
-- SEED DATA — REAL bcrypt hashes for the demo accounts
--   admin@medicare.com    / admin123
--   dr.smith@medicare.com / doctor123
--   patient@medicare.com  / patient123
-- ===================================================

INSERT INTO users (full_name, email, password_hash, role, phone) VALUES
('System Admin', 'admin@medicare.com',
  '$2y$12$1Yzu5XjLC.S77gPwiFHgKOvWzO0.4m4sOs1n7naf8UTf6cliz5Oqu', 'admin', '+10000000001'),
('Dr. Sarah Smith', 'dr.smith@medicare.com',
  '$2y$12$ZWinc0lXTQjTOm5no919xORcFiEg2IE/UZNa6Q.31Y.xUzSAdNs/K', 'doctor', '+10000000002'),
('John Patient', 'patient@medicare.com',
  '$2y$12$sEJ2MHirl5DtmMEN6XsKCunkoBiztnNKxWeX85..XSbamfnRKEP.i', 'patient', '+10000000003');

INSERT INTO doctors (user_id, specialization, license_no, years_experience) VALUES
(2, 'General Physician', 'LIC-2025-001', 8);

INSERT INTO patients (user_id, iot_device_id, date_of_birth, gender, address, blood_group) VALUES
(3, 'IOT-DEMO-001', '1990-05-14', 'male', '221B Baker Street', 'O+');

INSERT INTO appointments (patient_id, doctor_id, scheduled_at, status, notes) VALUES
(1, 1, DATE_ADD(NOW(), INTERVAL 2 DAY), 'confirmed', 'Routine checkup'),
(1, 1, DATE_SUB(NOW(), INTERVAL 7 DAY), 'completed', 'Follow-up consultation');

INSERT INTO prescriptions (patient_id, doctor_id, medication, dosage, instructions) VALUES
(1, 1, 'Amoxicillin 500mg', '1 tablet 3x/day', 'Take after meals for 7 days'),
(1, 1, 'Vitamin D3 1000IU', '1 capsule daily', 'Take in the morning');

INSERT INTO vitals (patient_id, iot_device_id, heart_rate, systolic, diastolic, spo2, temperature) VALUES
(1, 'IOT-DEMO-001', 72, 120, 80, 98, 36.6),
(1, 'IOT-DEMO-001', 75, 122, 82, 97, 36.7),
(1, 'IOT-DEMO-001', 70, 118, 78, 99, 36.5),
(1, 'IOT-DEMO-001', 78, 125, 84, 98, 36.8);

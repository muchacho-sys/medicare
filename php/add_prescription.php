<?php
session_start();
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/session.php';

require_role('doctor');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['success' => false, 'message' => 'POST required'], 405);
}

$patient_id   = (int)($_POST['patient_id'] ?? 0);
$medication   = trim($_POST['medication'] ?? '');
$dosage       = trim($_POST['dosage'] ?? '');
$instructions = trim($_POST['instructions'] ?? '');

$errors = [];
if ($patient_id <= 0) $errors['patient_id'] = 'Please select a patient.';
if ($medication === '' || mb_strlen($medication) > 200) {
    $errors['medication'] = 'Medication is required (max 200 chars).';
}
if (mb_strlen($dosage) > 120) $errors['dosage'] = 'Dosage too long (max 120).';
if (mb_strlen($instructions) > 1000) $errors['instructions'] = 'Instructions too long (max 1000).';

if (!empty($errors)) {
    json_response(['success' => false, 'message' => reset($errors), 'errors' => $errors], 400);
}

try {
    // Resolve doctor_id from session user
    $stmt = $pdo->prepare("SELECT id FROM doctors WHERE user_id = ?");
    $stmt->execute([(int)$_SESSION['user_id']]);
    $row = $stmt->fetch();
    if (!$row) json_response(['success' => false, 'message' => 'Doctor profile not found.'], 404);
    $doctor_id = (int)$row['id'];

    // Validate patient exists
    $stmt = $pdo->prepare("SELECT id FROM patients WHERE id = ?");
    $stmt->execute([$patient_id]);
    if (!$stmt->fetch()) json_response(['success' => false, 'message' => 'Patient not found.'], 404);

    $stmt = $pdo->prepare(
        "INSERT INTO prescriptions (patient_id, doctor_id, medication, dosage, instructions)
         VALUES (?, ?, ?, ?, ?)"
    );
    $stmt->execute([$patient_id, $doctor_id, $medication, $dosage ?: null, $instructions ?: null]);
    json_response(['success' => true, 'message' => 'Prescription saved.']);
} catch (Exception $e) {
    json_response(['success' => false, 'message' => 'Failed: ' . $e->getMessage()], 500);
}

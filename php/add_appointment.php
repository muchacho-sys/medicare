<?php
session_start();
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/session.php';

require_role('doctor');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['success' => false, 'message' => 'POST required'], 405);
}

$patient_id   = (int)($_POST['patient_id'] ?? 0);
$scheduled_at = trim($_POST['scheduled_at'] ?? ''); // expected: 'YYYY-MM-DDTHH:MM' or 'YYYY-MM-DD HH:MM'
$status       = strtolower(trim($_POST['status'] ?? 'confirmed'));
$notes        = trim($_POST['notes'] ?? '');

$errors = [];
if ($patient_id <= 0) $errors['patient_id'] = 'Please select a patient.';

$scheduled_at = str_replace('T', ' ', $scheduled_at);
$dt = DateTime::createFromFormat('Y-m-d H:i', $scheduled_at)
   ?: DateTime::createFromFormat('Y-m-d H:i:s', $scheduled_at);
if (!$dt) $errors['scheduled_at'] = 'Invalid date/time. Use the date picker.';

if (!in_array($status, ['pending','confirmed','completed','cancelled'], true)) {
    $errors['status'] = 'Invalid status.';
}
if (mb_strlen($notes) > 1000) $errors['notes'] = 'Notes too long (max 1000).';

if (!empty($errors)) {
    json_response(['success' => false, 'message' => reset($errors), 'errors' => $errors], 400);
}

try {
    $stmt = $pdo->prepare("SELECT id FROM doctors WHERE user_id = ?");
    $stmt->execute([(int)$_SESSION['user_id']]);
    $row = $stmt->fetch();
    if (!$row) json_response(['success' => false, 'message' => 'Doctor profile not found.'], 404);
    $doctor_id = (int)$row['id'];

    $stmt = $pdo->prepare("SELECT id FROM patients WHERE id = ?");
    $stmt->execute([$patient_id]);
    if (!$stmt->fetch()) json_response(['success' => false, 'message' => 'Patient not found.'], 404);

    $stmt = $pdo->prepare(
        "INSERT INTO appointments (patient_id, doctor_id, scheduled_at, status, notes)
         VALUES (?, ?, ?, ?, ?)"
    );
    $stmt->execute([
        $patient_id, $doctor_id,
        $dt->format('Y-m-d H:i:s'), $status,
        $notes !== '' ? $notes : null
    ]);
    json_response(['success' => true, 'message' => 'Appointment scheduled.']);
} catch (Exception $e) {
    json_response(['success' => false, 'message' => 'Failed: ' . $e->getMessage()], 500);
}

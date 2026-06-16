<?php
// Acknowledge an alert. POST JSON: { id }
session_start();
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/session.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['success' => false, 'message' => 'Method not allowed.'], 405);
}
if (empty($_SESSION['user_id']) || empty($_SESSION['role'])) {
    json_response(['success' => false, 'message' => 'Unauthorized.'], 401);
}

$role    = $_SESSION['role'];
$user_id = (int)$_SESSION['user_id'];

$in = json_decode(file_get_contents('php://input'), true);
if (!is_array($in)) $in = $_POST;
$id = (int)($in['id'] ?? 0);
if ($id <= 0) json_response(['success' => false, 'message' => 'Invalid alert id.'], 400);

if ($role === 'patient') {
    $stmt = $pdo->prepare(
        "UPDATE vital_alerts a
         JOIN patients p ON p.id = a.patient_id
         SET a.acknowledged_by_patient = 1
         WHERE a.id = ? AND p.user_id = ?"
    );
    $stmt->execute([$id, $user_id]);
} elseif ($role === 'doctor' || $role === 'admin') {
    $stmt = $pdo->prepare("UPDATE vital_alerts SET acknowledged_by_doctor = 1 WHERE id = ?");
    $stmt->execute([$id]);
} else {
    json_response(['success' => false, 'message' => 'Forbidden.'], 403);
}

json_response(['success' => true]);

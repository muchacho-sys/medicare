<?php
session_start();
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/session.php';
require_role('admin');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['success'=>false,'message'=>'POST required'], 405);
}

$doctor_id = (int)($_POST['doctor_id'] ?? 0);
if ($doctor_id <= 0) json_response(['success'=>false,'message'=>'doctor_id required'],400);

$stmt = $pdo->prepare("SELECT d.id, u.id AS user_id, u.full_name FROM doctors d JOIN users u ON u.id = d.user_id WHERE d.id = ?");
$stmt->execute([$doctor_id]);
$doc = $stmt->fetch();
if (!$doc) json_response(['success'=>false,'message'=>'Doctor not found'],404);

try {
    $pdo->beginTransaction();
    // Deleting the user cascades to doctors, appointments, prescriptions (via FK ON DELETE CASCADE)
    $del = $pdo->prepare("DELETE FROM users WHERE id = ?");
    $del->execute([(int)$doc['user_id']]);
    $pdo->commit();
    json_response(['success'=>true, 'message'=>'Removed Dr. '.$doc['full_name']]);
} catch (Exception $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    json_response(['success'=>false,'message'=>'Failed to delete: '.$e->getMessage()],500);
}

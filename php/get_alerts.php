<?php
// Returns abnormal vital alerts visible to the current user.
//   - patient: only their own alerts
//   - doctor : all patients' alerts (most recent 100)
//   - admin  : all alerts
session_start();
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/session.php';

$role = $_GET['role'] ?? '';
require_role($role);

$user_id = (int)$_SESSION['user_id'];
$only_unack = !empty($_GET['unack']);

$sql = "SELECT a.id, a.patient_id, a.vital_type, a.value, a.severity, a.message,
               a.acknowledged_by_patient, a.acknowledged_by_doctor, a.created_at,
               u.full_name AS patient_name
        FROM vital_alerts a
        JOIN patients p ON p.id = a.patient_id
        JOIN users    u ON u.id = p.user_id ";

$params = [];
if ($role === 'patient') {
    $sql .= "WHERE p.user_id = ? ";
    $params[] = $user_id;
    if ($only_unack) $sql .= "AND a.acknowledged_by_patient = 0 ";
} elseif ($role === 'doctor') {
    if ($only_unack) $sql .= "WHERE a.acknowledged_by_doctor = 0 ";
}
$sql .= "ORDER BY a.created_at DESC LIMIT 100";

$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$rows = $stmt->fetchAll();

$counts = ['critical' => 0, 'warning' => 0, 'unack' => 0];
foreach ($rows as $r) {
    $counts[$r['severity']] = ($counts[$r['severity']] ?? 0) + 1;
    $isUnack = ($role === 'patient')
        ? !$r['acknowledged_by_patient']
        : !$r['acknowledged_by_doctor'];
    if ($isUnack) $counts['unack']++;
}

json_response(['success' => true, 'role' => $role, 'alerts' => $rows, 'counts' => $counts]);

<?php
// Build a patient health report (filtered by date range) including
// profile, vitals (with averages/min/max), appointments and prescriptions.
// GET params: from=YYYY-MM-DD, to=YYYY-MM-DD, format=json|csv (default json)

session_start();
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/session.php';

require_role('patient');

$user_id = (int)$_SESSION['user_id'];

$from = $_GET['from'] ?? '';
$to   = $_GET['to']   ?? '';
$fmt  = strtolower($_GET['format'] ?? 'json');

$fromTs = $from ? strtotime($from . ' 00:00:00') : null;
$toTs   = $to   ? strtotime($to   . ' 23:59:59') : null;
if ($from && !$fromTs) json_response(['success'=>false,'message'=>'Invalid "from" date.'], 400);
if ($to   && !$toTs)   json_response(['success'=>false,'message'=>'Invalid "to" date.'], 400);

$stmt = $pdo->prepare(
    "SELECT u.full_name, u.email, u.phone, p.id AS patient_id, p.iot_device_id,
            p.date_of_birth, p.gender, p.blood_group, p.address
     FROM users u JOIN patients p ON p.user_id = u.id WHERE u.id = ?"
);
$stmt->execute([$user_id]);
$user = $stmt->fetch();
if (!$user) json_response(['success'=>false,'message'=>'Patient profile missing.'], 404);
$pid = (int)$user['patient_id'];

// --- Vitals in range ---
$where = 'patient_id = ?'; $args = [$pid];
if ($fromTs) { $where .= ' AND recorded_at >= ?'; $args[] = date('Y-m-d H:i:s', $fromTs); }
if ($toTs)   { $where .= ' AND recorded_at <= ?'; $args[] = date('Y-m-d H:i:s', $toTs); }

$stmt = $pdo->prepare("SELECT recorded_at, heart_rate, systolic, diastolic, spo2, temperature
                       FROM vitals WHERE $where ORDER BY recorded_at DESC");
$stmt->execute($args);
$vitals = $stmt->fetchAll();

// Aggregates
function agg($rows, $key) {
    $vals = array_filter(array_map(fn($r) => $r[$key], $rows), fn($v) => $v !== null && $v !== '');
    if (!$vals) return ['avg'=>null,'min'=>null,'max'=>null,'count'=>0];
    $vals = array_map('floatval', $vals);
    return [
        'avg'   => round(array_sum($vals)/count($vals), 1),
        'min'   => min($vals),
        'max'   => max($vals),
        'count' => count($vals),
    ];
}
$summary = [
    'heart_rate'  => agg($vitals, 'heart_rate'),
    'systolic'    => agg($vitals, 'systolic'),
    'diastolic'   => agg($vitals, 'diastolic'),
    'spo2'        => agg($vitals, 'spo2'),
    'temperature' => agg($vitals, 'temperature'),
    'readings'    => count($vitals),
];

// --- Appointments / prescriptions in range ---
$awhere = 'a.patient_id = ?'; $aargs = [$pid];
if ($fromTs) { $awhere .= ' AND a.scheduled_at >= ?'; $aargs[] = date('Y-m-d H:i:s', $fromTs); }
if ($toTs)   { $awhere .= ' AND a.scheduled_at <= ?'; $aargs[] = date('Y-m-d H:i:s', $toTs); }
$stmt = $pdo->prepare(
    "SELECT a.scheduled_at, a.status, a.notes, du.full_name AS doctor_name
     FROM appointments a
     JOIN doctors d ON d.id = a.doctor_id
     JOIN users du ON du.id = d.user_id
     WHERE $awhere ORDER BY a.scheduled_at DESC"
);
$stmt->execute($aargs);
$appointments = $stmt->fetchAll();

$pwhere = 'pr.patient_id = ?'; $pargs = [$pid];
if ($fromTs) { $pwhere .= ' AND pr.issued_at >= ?'; $pargs[] = date('Y-m-d H:i:s', $fromTs); }
if ($toTs)   { $pwhere .= ' AND pr.issued_at <= ?'; $pargs[] = date('Y-m-d H:i:s', $toTs); }
$stmt = $pdo->prepare(
    "SELECT pr.issued_at, pr.medication, pr.dosage, pr.instructions, du.full_name AS doctor_name
     FROM prescriptions pr
     JOIN doctors d ON d.id = pr.doctor_id
     JOIN users du ON du.id = d.user_id
     WHERE $pwhere ORDER BY pr.issued_at DESC"
);
$stmt->execute($pargs);
$prescriptions = $stmt->fetchAll();

if ($fmt === 'csv') {
    if (ob_get_level() > 0) { @ob_clean(); }
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="health-report-'.date('Ymd-His').'.csv"');
    $out = fopen('php://output', 'w');
    fputcsv($out, ['MediCare Health Report']);
    fputcsv($out, ['Patient', $user['full_name']]);
    fputcsv($out, ['Email', $user['email']]);
    fputcsv($out, ['IoT Device', $user['iot_device_id']]);
    fputcsv($out, ['Range', ($from ?: 'all'), ($to ?: 'now')]);
    fputcsv($out, []);
    fputcsv($out, ['Vitals']);
    fputcsv($out, ['Recorded At','Heart Rate','Systolic','Diastolic','SpO2','Temperature']);
    foreach ($vitals as $v) {
        fputcsv($out, [$v['recorded_at'],$v['heart_rate'],$v['systolic'],$v['diastolic'],$v['spo2'],$v['temperature']]);
    }
    fputcsv($out, []);
    fputcsv($out, ['Summary (avg / min / max / count)']);
    foreach ($summary as $k => $s) {
        if (!is_array($s)) continue;
        fputcsv($out, [$k, $s['avg'], $s['min'], $s['max'], $s['count']]);
    }
    fputcsv($out, []);
    fputcsv($out, ['Appointments']);
    fputcsv($out, ['When','Doctor','Status','Notes']);
    foreach ($appointments as $a) fputcsv($out, [$a['scheduled_at'],$a['doctor_name'],$a['status'],$a['notes']]);
    fputcsv($out, []);
    fputcsv($out, ['Prescriptions']);
    fputcsv($out, ['Date','Medication','Dosage','Instructions','Doctor']);
    foreach ($prescriptions as $p) fputcsv($out, [$p['issued_at'],$p['medication'],$p['dosage'],$p['instructions'],$p['doctor_name']]);
    fclose($out);
    exit;
}

json_response([
    'success'       => true,
    'generated_at'  => date('Y-m-d H:i:s'),
    'range'         => ['from' => $from ?: null, 'to' => $to ?: null],
    'user'          => $user,
    'vitals'        => $vitals,
    'summary'       => $summary,
    'appointments'  => $appointments,
    'prescriptions' => $prescriptions,
]);

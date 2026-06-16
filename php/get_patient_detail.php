<?php
session_start();
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/session.php';

require_role(['doctor', 'admin']);

$patient_id = (int)($_GET['patient_id'] ?? 0);
if ($patient_id <= 0) json_response(['success' => false, 'message' => 'patient_id required'], 400);

try {
    $stmt = $pdo->prepare(
        "SELECT u.id AS user_id, u.full_name, u.email, u.phone,
                p.id AS patient_id, p.iot_device_id, p.date_of_birth,
                p.gender, p.blood_group, p.address
         FROM patients p JOIN users u ON u.id = p.user_id
         WHERE p.id = ?"
    );
    $stmt->execute([$patient_id]);
    $patient = $stmt->fetch();
    if (!$patient) json_response(['success' => false, 'message' => 'Patient not found.'], 404);

    $stmt = $pdo->prepare(
        "SELECT recorded_at, heart_rate, systolic, diastolic, spo2, temperature
         FROM vitals WHERE patient_id = ? ORDER BY recorded_at DESC LIMIT 50"
    );
    $stmt->execute([$patient_id]);
    $vitals = $stmt->fetchAll();

    $stmt = $pdo->prepare(
        "SELECT a.scheduled_at, a.status, a.notes, du.full_name AS doctor_name
         FROM appointments a
         JOIN doctors d ON d.id = a.doctor_id
         JOIN users du ON du.id = d.user_id
         WHERE a.patient_id = ? ORDER BY a.scheduled_at DESC"
    );
    $stmt->execute([$patient_id]);
    $appointments = $stmt->fetchAll();

    $stmt = $pdo->prepare(
        "SELECT pr.issued_at, pr.medication, pr.dosage, pr.instructions,
                du.full_name AS doctor_name
         FROM prescriptions pr
         JOIN doctors d ON d.id = pr.doctor_id
         JOIN users du ON du.id = d.user_id
         WHERE pr.patient_id = ? ORDER BY pr.issued_at DESC"
    );
    $stmt->execute([$patient_id]);
    $prescriptions = $stmt->fetchAll();

    // Aggregates
    $hr = $sp = $tp = []; $sysArr = $diaArr = [];
    foreach ($vitals as $v) {
        if ($v['heart_rate'] !== null)  $hr[]    = (int)$v['heart_rate'];
        if ($v['spo2'] !== null)        $sp[]    = (int)$v['spo2'];
        if ($v['temperature'] !== null) $tp[]    = (float)$v['temperature'];
        if ($v['systolic'] !== null)    $sysArr[] = (int)$v['systolic'];
        if ($v['diastolic'] !== null)   $diaArr[] = (int)$v['diastolic'];
    }
    $avg = fn($a) => $a ? round(array_sum($a) / count($a), 1) : null;

    json_response([
        'success'       => true,
        'patient'       => $patient,
        'vitals'        => $vitals,
        'appointments'  => $appointments,
        'prescriptions' => $prescriptions,
        'summary' => [
            ['label' => 'Vitals Recorded',  'value' => count($vitals)],
            ['label' => 'Avg Heart Rate',   'value' => $avg($hr) ?? '—'],
            ['label' => 'Avg SpO₂',         'value' => $avg($sp) !== null ? $avg($sp) . '%' : '—'],
            ['label' => 'Avg Temp (°C)',    'value' => $avg($tp) ?? '—'],
            ['label' => 'Avg BP',           'value' => ($avg($sysArr) && $avg($diaArr)) ? ($avg($sysArr).'/'.$avg($diaArr)) : '—'],
            ['label' => 'Appointments',     'value' => count($appointments)],
            ['label' => 'Prescriptions',    'value' => count($prescriptions)],
        ],
    ]);
} catch (Exception $e) {
    json_response(['success' => false, 'message' => 'Server error: ' . $e->getMessage()], 500);
}

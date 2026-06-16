<?php
session_start();
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/session.php';

$role = $_GET['role'] ?? '';
require_role($role);

$user_id = (int)$_SESSION['user_id'];
$response = [
    'success'      => true,
    'role'         => $role,
    'user'         => null,
    'stats'        => [],
    'appointments' => [],
    'vitals'       => [],
    'prescriptions'=> [],
    'patients'     => [],
    'doctors'      => [],
];

if ($role === 'patient') {
    $stmt = $pdo->prepare(
        "SELECT u.full_name, u.email, u.phone, p.id AS patient_id, p.iot_device_id,
                p.date_of_birth, p.gender, p.blood_group, p.address
         FROM users u JOIN patients p ON p.user_id = u.id WHERE u.id = ?"
    );
    $stmt->execute([$user_id]);
    $user = $stmt->fetch();
    if (!$user) json_response(['success'=>false,'message'=>'Patient profile missing'], 404);
    $response['user'] = $user;
    $pid = (int)$user['patient_id'];

    $stmt = $pdo->prepare("SELECT recorded_at, heart_rate, systolic, diastolic, spo2, temperature
                           FROM vitals WHERE patient_id = ? ORDER BY recorded_at DESC LIMIT 20");
    $stmt->execute([$pid]);
    $response['vitals'] = $stmt->fetchAll();

    $stmt = $pdo->prepare(
        "SELECT a.scheduled_at, a.status, a.notes,
                du.full_name AS doctor_name, pu.full_name AS patient_name
         FROM appointments a
         JOIN doctors d ON d.id = a.doctor_id
         JOIN users du ON du.id = d.user_id
         JOIN patients p ON p.id = a.patient_id
         JOIN users pu ON pu.id = p.user_id
         WHERE a.patient_id = ? ORDER BY a.scheduled_at DESC"
    );
    $stmt->execute([$pid]);
    $response['appointments'] = $stmt->fetchAll();

    $stmt = $pdo->prepare(
        "SELECT pr.issued_at, pr.medication, pr.dosage, pr.instructions,
                du.full_name AS doctor_name
         FROM prescriptions pr
         JOIN doctors d ON d.id = pr.doctor_id
         JOIN users du ON du.id = d.user_id
         WHERE pr.patient_id = ? ORDER BY pr.issued_at DESC"
    );
    $stmt->execute([$pid]);
    $response['prescriptions'] = $stmt->fetchAll();

    $latest = $response['vitals'][0] ?? null;
    $response['stats'] = [
        ['label'=>'Heart Rate',    'value'=>$latest['heart_rate'] ?? '—', 'delta'=>'bpm'],
        ['label'=>'Blood Pressure','value'=>$latest ? ($latest['systolic'].'/'.$latest['diastolic']) : '—'],
        ['label'=>'SpO₂',          'value'=>($latest['spo2'] ?? '—').'%'],
        ['label'=>'Temperature',   'value'=>($latest['temperature'] ?? '—').'°C'],
        ['label'=>'Appointments',  'value'=>count($response['appointments'])],
    ];
}

if ($role === 'doctor') {
    $stmt = $pdo->prepare(
        "SELECT u.full_name, u.email, u.phone, d.id AS doctor_id,
                d.specialization, d.license_no, d.years_experience
         FROM users u JOIN doctors d ON d.user_id = u.id WHERE u.id = ?"
    );
    $stmt->execute([$user_id]);
    $user = $stmt->fetch();
    if (!$user) json_response(['success'=>false,'message'=>'Doctor profile missing'], 404);
    $response['user'] = $user;
    $did = (int)$user['doctor_id'];

    $stmt = $pdo->prepare(
        "SELECT a.scheduled_at, a.status, a.notes,
                pu.full_name AS patient_name, du.full_name AS doctor_name
         FROM appointments a
         JOIN patients p ON p.id = a.patient_id
         JOIN users pu ON pu.id = p.user_id
         JOIN doctors d ON d.id = a.doctor_id
         JOIN users du ON du.id = d.user_id
         WHERE a.doctor_id = ? ORDER BY a.scheduled_at DESC"
    );
    $stmt->execute([$did]);
    $response['appointments'] = $stmt->fetchAll();

    // ALL patients in the system — the doctor can view any patient profile,
    // write prescriptions, schedule appointments, and generate reports.
    $stmt = $pdo->query(
        "SELECT p.id AS patient_id, u.full_name, u.email, u.phone,
                p.iot_device_id, p.gender, p.blood_group, p.date_of_birth
         FROM patients p JOIN users u ON u.id = p.user_id
         ORDER BY u.full_name"
    );
    $response['patients'] = $stmt->fetchAll();

    $stmt = $pdo->prepare(
        "SELECT pr.issued_at, pr.medication, pr.dosage, u.full_name AS patient_name
         FROM prescriptions pr
         JOIN patients p ON p.id = pr.patient_id
         JOIN users u ON u.id = p.user_id
         WHERE pr.doctor_id = ? ORDER BY pr.issued_at DESC LIMIT 30"
    );
    $stmt->execute([$did]);
    $response['prescriptions'] = $stmt->fetchAll();

    $upcoming = 0; $completed = 0;
    foreach ($response['appointments'] as $a) {
        if ($a['status'] === 'completed') $completed++;
        if (in_array($a['status'], ['pending','confirmed'], true)) $upcoming++;
    }
    $response['stats'] = [
        ['label'=>'My Patients',      'value'=>count($response['patients'])],
        ['label'=>'Upcoming',         'value'=>$upcoming],
        ['label'=>'Completed Visits', 'value'=>$completed],
        ['label'=>'Prescriptions',    'value'=>count($response['prescriptions'])],
    ];
}

if ($role === 'admin') {
    $stmt = $pdo->prepare("SELECT id, full_name, email, role FROM users WHERE id = ?");
    $stmt->execute([$user_id]);
    $user = $stmt->fetch();
    if (!$user) json_response(['success'=>false,'message'=>'Admin user not found'], 404);
    $response['user'] = $user;

    $totals = $pdo->query("
      SELECT
        (SELECT COUNT(*) FROM users WHERE role='patient') AS patients,
        (SELECT COUNT(*) FROM users WHERE role='doctor')  AS doctors,
        (SELECT COUNT(*) FROM appointments)               AS appointments,
        (SELECT COUNT(*) FROM patients)                   AS iot_devices,
        (SELECT COUNT(*) FROM prescriptions)              AS prescriptions
    ")->fetch();

    $response['stats'] = [
        ['label'=>'Total Patients', 'value'=>(int)$totals['patients']],
        ['label'=>'Total Doctors',  'value'=>(int)$totals['doctors']],
        ['label'=>'Appointments',   'value'=>(int)$totals['appointments']],
        ['label'=>'IoT Devices',    'value'=>(int)$totals['iot_devices']],
        ['label'=>'Prescriptions',  'value'=>(int)$totals['prescriptions']],
    ];

    $response['doctors'] = $pdo->query(
        "SELECT d.id AS doctor_id, u.id AS user_id, u.full_name, u.email, u.phone,
                d.specialization, d.license_no, d.years_experience
         FROM doctors d JOIN users u ON u.id = d.user_id ORDER BY u.full_name"
    )->fetchAll();

    $response['patients'] = $pdo->query(
        "SELECT p.id AS patient_id, u.full_name, u.email, p.iot_device_id, p.gender, p.blood_group
         FROM patients p JOIN users u ON u.id = p.user_id ORDER BY u.full_name"
    )->fetchAll();

    $response['appointments'] = $pdo->query(
        "SELECT a.scheduled_at, a.status, a.notes,
                pu.full_name AS patient_name, du.full_name AS doctor_name
         FROM appointments a
         JOIN patients p ON p.id = a.patient_id
         JOIN users pu ON pu.id = p.user_id
         JOIN doctors d ON d.id = a.doctor_id
         JOIN users du ON du.id = d.user_id
         ORDER BY a.scheduled_at DESC LIMIT 50"
    )->fetchAll();
}

json_response($response);

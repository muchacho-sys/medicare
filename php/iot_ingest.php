<?php
/**
 * php/iot_ingest.php
 * Receives JSON vital readings from the IoT simulator (or any device).
 * Stores them in `vitals`, evaluates clinical thresholds via _alerts_lib.php,
 * inserts any abnormal results into `vital_alerts`, and returns a JSON summary
 * the patient dashboard polls.
 *
 * POST JSON body:
 *   { "patient_id": 1, "device_key": "sim-device-001",
 *     "heart_rate": 88, "spo2": 97, "temperature_c": 36.8,
 *     "systolic_bp": 120, "diastolic_bp": 78,
 *     "respiratory_rate": 16, "glucose_mgdl": 105,
 *     "recorded_at": "2026-06-10T12:00:00Z" }
 */
require_once __DIR__ . '/_db.php';
require_once __DIR__ . '/_alerts_lib.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-Device-Key');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
    exit;
}

$raw = file_get_contents('php://input');
$body = json_decode($raw, true);
if (!is_array($body)) {
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'Invalid JSON body']);
    exit;
}

// --- Validation -----------------------------------------------------------
$patientId = isset($body['patient_id']) ? (int)$body['patient_id'] : 0;
if ($patientId <= 0) {
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'patient_id required']);
    exit;
}

$deviceKey = isset($body['device_key']) ? substr(trim($body['device_key']), 0, 64)
            : (isset($_SERVER['HTTP_X_DEVICE_KEY']) ? substr(trim($_SERVER['HTTP_X_DEVICE_KEY']), 0, 64) : 'unknown');

function numOrNull($v, $min, $max) {
    if ($v === null || $v === '') return null;
    if (!is_numeric($v)) return null;
    $n = (float)$v;
    if ($n < $min || $n > $max) return null;
    return $n;
}

$reading = [
    'heart_rate'       => numOrNull($body['heart_rate']       ?? null, 20,  250),
    'spo2'             => numOrNull($body['spo2']             ?? null, 50,  100),
    'temperature_c'    => numOrNull($body['temperature_c']    ?? null, 30,  45),
    'systolic_bp'      => numOrNull($body['systolic_bp']      ?? null, 60,  250),
    'diastolic_bp'     => numOrNull($body['diastolic_bp']     ?? null, 30,  160),
    'respiratory_rate' => numOrNull($body['respiratory_rate'] ?? null, 4,   60),
    'glucose_mgdl'     => numOrNull($body['glucose_mgdl']     ?? null, 20,  600),
];
if (count(array_filter($reading, fn($v) => $v !== null)) === 0) {
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'No valid vitals supplied']);
    exit;
}

$recordedAt = !empty($body['recorded_at'])
    ? date('Y-m-d H:i:s', strtotime($body['recorded_at']))
    : date('Y-m-d H:i:s');

// --- Confirm patient exists ----------------------------------------------
$chk = $pdo->prepare('SELECT id FROM patients WHERE id = ? LIMIT 1');
$chk->execute([$patientId]);
if (!$chk->fetchColumn()) {
    http_response_code(404);
    echo json_encode(['success' => false, 'error' => 'Unknown patient_id']);
    exit;
}

// --- Insert reading ------------------------------------------------------
try {
    $pdo->beginTransaction();

    $sql = 'INSERT INTO vitals
        (patient_id, heart_rate, spo2, temperature_c, systolic_bp, diastolic_bp,
         respiratory_rate, glucose_mgdl, device_key, source, recorded_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, "iot", ?)';
    $stmt = $pdo->prepare($sql);
    $stmt->execute([
        $patientId,
        $reading['heart_rate'],
        $reading['spo2'],
        $reading['temperature_c'],
        $reading['systolic_bp'],
        $reading['diastolic_bp'],
        $reading['respiratory_rate'],
        $reading['glucose_mgdl'],
        $deviceKey,
        $recordedAt,
    ]);
    $vitalId = (int)$pdo->lastInsertId();

    // --- Threshold evaluation + alerts -----------------------------------
    $alerts = evaluate_vitals($reading); // from _alerts_lib.php
    $stored = [];
    if (!empty($alerts)) {
        $ins = $pdo->prepare(
            'INSERT INTO vital_alerts
             (patient_id, vital_id, metric, value, severity, message, created_at)
             VALUES (?, ?, ?, ?, ?, ?, NOW())'
        );
        foreach ($alerts as $a) {
            $ins->execute([
                $patientId, $vitalId,
                $a['metric'], $a['value'], $a['severity'], $a['message'],
            ]);
            $a['id'] = (int)$pdo->lastInsertId();
            $stored[] = $a;
        }
    }

    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'DB error: ' . $e->getMessage()]);
    exit;
}

// --- Response (consumed by patient/doctor dashboards on next poll) -------
echo json_encode([
    'success'     => true,
    'vital_id'    => $vitalId,
    'recorded_at' => $recordedAt,
    'reading'     => $reading,
    'alerts'      => $stored,
]);

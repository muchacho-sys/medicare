<?php
// Shared helper: evaluate a vitals reading and create alert rows for any
// abnormal values. Returns the alerts that were generated.

function evaluate_vitals_and_alert(PDO $pdo, int $patient_id, ?int $vital_id, array $v): array {
    // Clinical thresholds (typical adult ranges; warning vs critical bands).
    $checks = [
        // [field, label, value, [warnLow, warnHigh, critLow, critHigh], unit]
        ['heart_rate',  'Heart rate',     $v['heart_rate']  ?? null, [50, 100, 40, 130], 'bpm'],
        ['systolic',    'Systolic BP',    $v['systolic']    ?? null, [90, 140, 80, 180], 'mmHg'],
        ['diastolic',   'Diastolic BP',   $v['diastolic']   ?? null, [60, 90,  50, 120], 'mmHg'],
        ['spo2',        'SpO₂',           $v['spo2']        ?? null, [95, 100, 90, 100], '%'],
        ['temperature', 'Temperature',    $v['temperature'] ?? null, [36.0, 37.8, 35.0, 39.5], '°C'],
    ];

    $alerts = [];
    $stmt = $pdo->prepare(
        "INSERT INTO vital_alerts (patient_id, vital_id, vital_type, value, severity, message)
         VALUES (?, ?, ?, ?, ?, ?)"
    );

    foreach ($checks as [$field, $label, $val, $bands, $unit]) {
        if ($val === null || $val === '') continue;
        [$wLo, $wHi, $cLo, $cHi] = $bands;
        $severity = null;
        if ($val < $cLo || $val > $cHi)      $severity = 'critical';
        elseif ($val < $wLo || $val > $wHi)  $severity = 'warning';
        if (!$severity) continue;

        $direction = ($val < $wLo) ? 'low' : 'high';
        $msg = sprintf('%s %s: %s %s (normal %s–%s %s)',
            ucfirst($severity), $label, $val, $unit, $wLo, $wHi, $unit);

        $stmt->execute([$patient_id, $vital_id, $field, (string)$val, $severity, $msg]);
        $alerts[] = [
            'id'         => (int)$pdo->lastInsertId(),
            'vital_type' => $field,
            'value'      => (string)$val,
            'severity'   => $severity,
            'direction'  => $direction,
            'message'    => $msg,
        ];
    }
    return $alerts;
}

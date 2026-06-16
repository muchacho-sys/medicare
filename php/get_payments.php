<?php
session_start();
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/session.php';
require_role('patient');

$user_id = (int)$_SESSION['user_id'];
$stmt = $pdo->prepare("SELECT id FROM patients WHERE user_id = ?");
$stmt->execute([$user_id]);
$p = $stmt->fetch();
if (!$p) json_response(['success'=>false,'message'=>'Patient profile missing'],404);

$stmt = $pdo->prepare(
  "SELECT id, amount, currency, method, reference, description, status, created_at
     FROM payments WHERE patient_id = ? ORDER BY created_at DESC LIMIT 100"
);
$stmt->execute([(int)$p['id']]);
$rows = $stmt->fetchAll();
$total = 0.0;
foreach ($rows as $r) if ($r['status'] === 'paid') $total += (float)$r['amount'];

json_response(['success'=>true,'payments'=>$rows,'total_paid'=>round($total,2)]);

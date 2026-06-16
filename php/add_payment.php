<?php
session_start();
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/session.php';
require_role('patient');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['success'=>false,'message'=>'POST required'], 405);
}

$user_id = (int)$_SESSION['user_id'];
$stmt = $pdo->prepare("SELECT id FROM patients WHERE user_id = ?");
$stmt->execute([$user_id]);
$p = $stmt->fetch();
if (!$p) json_response(['success'=>false,'message'=>'Patient profile missing'],404);
$pid = (int)$p['id'];

$amount = (float)($_POST['amount'] ?? 0);
$method = $_POST['method'] ?? '';
$desc   = trim((string)($_POST['description'] ?? ''));
$currency = strtoupper(trim((string)($_POST['currency'] ?? 'USD')));

$valid_methods = ['card','mobile_money','bank_transfer','cash'];
if ($amount <= 0 || $amount > 100000) json_response(['success'=>false,'message'=>'Amount must be between 0.01 and 100000'],400);
if (!in_array($method, $valid_methods, true)) json_response(['success'=>false,'message'=>'Invalid payment method'],400);
if (!preg_match('/^[A-Z]{3}$/', $currency)) $currency = 'USD';
if (mb_strlen($desc) > 255) json_response(['success'=>false,'message'=>'Description too long'],400);

// Mock card validation
if ($method === 'card') {
    $card = preg_replace('/\D+/','', (string)($_POST['card_number'] ?? ''));
    $cvv  = preg_replace('/\D+/','', (string)($_POST['cvv'] ?? ''));
    $exp  = trim((string)($_POST['expiry'] ?? ''));
    if (strlen($card) < 12 || strlen($card) > 19) json_response(['success'=>false,'message'=>'Invalid card number'],400);
    if (strlen($cvv) < 3 || strlen($cvv) > 4)    json_response(['success'=>false,'message'=>'Invalid CVV'],400);
    if (!preg_match('#^(0[1-9]|1[0-2])/\d{2}$#', $exp)) json_response(['success'=>false,'message'=>'Expiry must be MM/YY'],400);
}

$reference = strtoupper('PAY-'.substr(bin2hex(random_bytes(6)),0,10));

$stmt = $pdo->prepare(
  "INSERT INTO payments (patient_id, amount, currency, method, reference, description, status)
   VALUES (?, ?, ?, ?, ?, ?, 'paid')"
);
$stmt->execute([$pid, $amount, $currency, $method, $reference, $desc !== '' ? $desc : null]);

json_response(['success'=>true, 'reference'=>$reference, 'message'=>'Payment recorded']);

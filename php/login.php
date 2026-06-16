<?php
session_start();
require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['success'=>false,'message'=>'POST required'], 405);
}

$email    = strtolower(trim($_POST['email'] ?? ''));
$password = (string)($_POST['password'] ?? '');
$role     = trim($_POST['role'] ?? '');

$errors = [];
if ($email === '') {
    $errors['email'] = 'Email is required.';
} elseif (strlen($email) > 255 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    $errors['email'] = 'Please enter a valid email address.';
}
if ($password === '') {
    $errors['password'] = 'Password is required.';
} elseif (strlen($password) > 128) {
    $errors['password'] = 'Password is too long.';
}
if (!in_array($role, ['patient','doctor','admin'], true)) {
    $errors['role'] = 'Please choose a valid role.';
}

if (!empty($errors)) {
    json_response([
        'success' => false,
        'message' => reset($errors),
        'errors'  => $errors,
    ], 400);
}

try {
    $stmt = $pdo->prepare("SELECT id, full_name, email, role, password_hash FROM users WHERE email = ? AND role = ?");
    $stmt->execute([$email, $role]);
    $user = $stmt->fetch();
} catch (Exception $e) {
    json_response(['success'=>false,'message'=>'Database error: '.$e->getMessage()], 500);
}

// Generic message to avoid account enumeration
if (!$user || !password_verify($password, $user['password_hash'])) {
    json_response(['success'=>false,'message'=>'Invalid email or password.'], 401);
}

session_regenerate_id(true);
$_SESSION['user_id']   = (int)$user['id'];
$_SESSION['role']      = $user['role'];
$_SESSION['full_name'] = $user['full_name'];

json_response([
    'success' => true,
    'role'    => $user['role'],
    'name'    => $user['full_name']
]);

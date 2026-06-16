<?php
session_start();
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/session.php';

require_role('admin');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['success' => false, 'message' => 'POST required'], 405);
}

$full_name        = trim($_POST['full_name'] ?? '');
$email            = strtolower(trim($_POST['email'] ?? ''));
$password         = (string)($_POST['password'] ?? '');
$phone            = trim($_POST['phone'] ?? '');
$specialization   = trim($_POST['specialization'] ?? '');
$license_no       = trim($_POST['license_no'] ?? '');
$years_experience = trim($_POST['years_experience'] ?? '');

$errors = [];

if ($full_name === '' || mb_strlen($full_name) < 2 || mb_strlen($full_name) > 100) {
    $errors['full_name'] = 'Full name must be 2–100 characters.';
} elseif (!preg_match("/^[A-Za-z][A-Za-z .'\\-]*$/", $full_name)) {
    $errors['full_name'] = "Full name may only contain letters, spaces, apostrophes and hyphens.";
} elseif (!preg_match('/\s/', $full_name)) {
    $errors['full_name'] = 'Please enter the doctor\'s full name (first and last).';
}

if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 255) {
    $errors['email'] = 'Please enter a valid email address.';
}

if (strlen($password) < 6 || strlen($password) > 128 ||
    !preg_match('/[A-Za-z]/', $password) || !preg_match('/[0-9]/', $password)) {
    $errors['password'] = 'Password must be 6–128 chars, with letters and digits.';
}

$phone_digits = preg_replace('/\D+/', '', $phone);
if ($phone === '' || strlen($phone_digits) < 7 || strlen($phone_digits) > 15) {
    $errors['phone'] = 'Phone must be 7–15 digits.';
}

if ($specialization === '' || mb_strlen($specialization) > 120) {
    $errors['specialization'] = 'Specialization is required (max 120 chars).';
}
if ($license_no === '' || mb_strlen($license_no) > 60) {
    $errors['license_no'] = 'License number is required (max 60 chars).';
}
$years = (int)$years_experience;
if ($years_experience === '' || !ctype_digit($years_experience) || $years < 0 || $years > 70) {
    $errors['years_experience'] = 'Years of experience must be 0–70.';
}

if (!empty($errors)) {
    json_response(['success' => false, 'message' => reset($errors), 'errors' => $errors], 400);
}

try {
    $stmt = $pdo->prepare("SELECT id FROM users WHERE email = ?");
    $stmt->execute([$email]);
    if ($stmt->fetch()) {
        json_response([
            'success' => false,
            'message' => 'Email already registered.',
            'errors'  => ['email' => 'Email already registered.'],
        ], 409);
    }

    $pdo->beginTransaction();
    $hash = password_hash($password, PASSWORD_BCRYPT);
    $stmt = $pdo->prepare(
        "INSERT INTO users (full_name, email, password_hash, role, phone)
         VALUES (?, ?, ?, 'doctor', ?)"
    );
    $stmt->execute([$full_name, $email, $hash, $phone]);
    $user_id = (int)$pdo->lastInsertId();

    $stmt = $pdo->prepare(
        "INSERT INTO doctors (user_id, specialization, license_no, years_experience)
         VALUES (?, ?, ?, ?)"
    );
    $stmt->execute([$user_id, $specialization, $license_no, $years]);

    $pdo->commit();
    json_response(['success' => true, 'message' => 'Doctor added successfully.']);
} catch (Exception $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    json_response(['success' => false, 'message' => 'Failed to add doctor: ' . $e->getMessage()], 500);
}

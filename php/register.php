<?php
session_start();
require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['success' => false, 'message' => 'POST required'], 405);
}

// ----- Collect & normalize -----
$full_name     = trim($_POST['full_name']     ?? '');
$email         = strtolower(trim($_POST['email'] ?? ''));
$password      = (string)($_POST['password']  ?? '');
$phone         = trim($_POST['phone']         ?? '');
$dob           = trim($_POST['date_of_birth'] ?? '');
$gender        = strtolower(trim($_POST['gender'] ?? ''));
$blood_group   = trim($_POST['blood_group']   ?? '');
$address       = trim($_POST['address']       ?? '');
$iot_device_id = strtoupper(trim($_POST['iot_device_id'] ?? ''));

// ----- Field-level validation -----
$errors = [];

// Full name
if ($full_name === '') {
    $errors['full_name'] = 'Full name is required.';
} elseif (mb_strlen($full_name) < 2 || mb_strlen($full_name) > 100) {
    $errors['full_name'] = 'Full name must be 2–100 characters.';
} elseif (!preg_match("/^[A-Za-z][A-Za-z .'\\-]*$/", $full_name)) {
    $errors['full_name'] = "Full name may only contain letters, spaces, apostrophes and hyphens.";
} elseif (!preg_match('/\s/', $full_name)) {
    $errors['full_name'] = 'Please enter your full name (first and last).';
}

// Email
if ($email === '') {
    $errors['email'] = 'Email is required.';
} elseif (strlen($email) > 255 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    $errors['email'] = 'Please enter a valid email address.';
}

// Password (registration policy: ≥6, letter + digit)
if ($password === '') {
    $errors['password'] = 'Password is required.';
} elseif (strlen($password) < 6 || strlen($password) > 128) {
    $errors['password'] = 'Password must be 6–128 characters.';
} elseif (!preg_match('/[A-Za-z]/', $password) || !preg_match('/[0-9]/', $password)) {
    $errors['password'] = 'Password must contain at least one letter and one number.';
}

// Phone
$phone_digits = preg_replace('/\D+/', '', $phone);
if ($phone === '') {
    $errors['phone'] = 'Phone is required.';
} elseif (!preg_match('/^[+]?[\d\s\-()]+$/', $phone)) {
    $errors['phone'] = 'Phone may only contain digits, spaces, +, -, ( and ).';
} elseif (strlen($phone_digits) < 7 || strlen($phone_digits) > 15) {
    $errors['phone'] = 'Phone must be 7–15 digits.';
}

// Date of birth
if ($dob === '') {
    $errors['date_of_birth'] = 'Date of birth is required.';
} else {
    $d = DateTime::createFromFormat('Y-m-d', $dob);
    if (!$d || $d->format('Y-m-d') !== $dob) {
        $errors['date_of_birth'] = 'Invalid date.';
    } else {
        $now = new DateTime('today');
        if ($d > $now) {
            $errors['date_of_birth'] = 'Date of birth cannot be in the future.';
        } else {
            $age = (int)$d->diff($now)->y;
            if ($age < 1) $errors['date_of_birth'] = 'Patient must be at least 1 year old.';
            elseif ($age > 120) $errors['date_of_birth'] = 'Please enter a valid date of birth.';
        }
    }
}

// Gender
if (!in_array($gender, ['male','female','other'], true)) {
    $errors['gender'] = 'Please select a gender.';
}

// Blood group (optional)
$valid_bg = ['','A+','A-','B+','B-','AB+','AB-','O+','O-'];
if (!in_array($blood_group, $valid_bg, true)) {
    $errors['blood_group'] = 'Invalid blood group.';
}

// IoT device id
if ($iot_device_id === '') {
    $errors['iot_device_id'] = 'IoT device ID is required.';
} elseif (!preg_match('/^IOT-[A-Z0-9]{3,6}-\d{3,6}$/', $iot_device_id)) {
    $errors['iot_device_id'] = 'Format must be IOT-XXXX-0001.';
}

// Address (optional but bounded)
if (mb_strlen($address) > 255) {
    $errors['address'] = 'Address must be no more than 255 characters.';
}

if (!empty($errors)) {
    // Pick the first error message for the alert, also return field map.
    $first = reset($errors);
    json_response([
        'success' => false,
        'message' => $first,
        'errors'  => $errors,
    ], 400);
}

// ----- Uniqueness checks -----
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

    $stmt = $pdo->prepare("SELECT id FROM patients WHERE iot_device_id = ?");
    $stmt->execute([$iot_device_id]);
    if ($stmt->fetch()) {
        json_response([
            'success' => false,
            'message' => 'IoT device ID already in use.',
            'errors'  => ['iot_device_id' => 'IoT device ID already in use.'],
        ], 409);
    }
} catch (Exception $e) {
    json_response(['success'=>false,'message'=>'Database error: '.$e->getMessage()], 500);
}

// ----- Insert -----
try {
    $pdo->beginTransaction();

    $hash = password_hash($password, PASSWORD_BCRYPT);
    $stmt = $pdo->prepare(
        "INSERT INTO users (full_name, email, password_hash, role, phone)
         VALUES (?, ?, ?, 'patient', ?)"
    );
    $stmt->execute([$full_name, $email, $hash, $phone]);
    $user_id = (int)$pdo->lastInsertId();

    $stmt = $pdo->prepare(
        "INSERT INTO patients (user_id, iot_device_id, date_of_birth, gender, address, blood_group)
         VALUES (?, ?, ?, ?, ?, ?)"
    );
    $stmt->execute([
        $user_id,
        $iot_device_id,
        $dob,
        $gender,
        $address !== '' ? $address : null,
        $blood_group !== '' ? $blood_group : null,
    ]);

    $pdo->commit();
    json_response(['success' => true, 'message' => 'Registered successfully']);
} catch (Exception $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    json_response(['success'=>false,'message'=>'Registration failed: '.$e->getMessage()], 500);
}

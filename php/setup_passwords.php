<?php
// OPTIONAL: re-hash the demo accounts. Normally NOT needed — the latest
// sql/schema.sql already ships with valid bcrypt hashes for:
//   admin@medicare.com    / admin123
//   dr.smith@medicare.com / doctor123
//   patient@medicare.com  / patient123
//
// Use this only if you imported an older schema or changed the demo passwords.
// URL: http://localhost/telemed/php/setup_passwords.php
//
// DELETE this file after use — it has no auth.

require_once __DIR__ . '/db.php';

$users = [
    ['admin@medicare.com',    'admin123'],
    ['dr.smith@medicare.com', 'doctor123'],
    ['patient@medicare.com',  'patient123'],
];

$out = [];
foreach ($users as [$email, $plain]) {
    $hash = password_hash($plain, PASSWORD_BCRYPT);
    $stmt = $pdo->prepare("UPDATE users SET password_hash = ? WHERE email = ?");
    $stmt->execute([$hash, $email]);
    $rows = $stmt->rowCount();
    $out[] = ($rows ? 'OK    ' : 'MISS  ') . $email . ($rows ? '' : '  (account not found — import schema.sql first)');
}

// Discard any buffered output and send plain text.
if (ob_get_level() > 0) { @ob_clean(); }
header('Content-Type: text/plain; charset=utf-8');
echo implode("\n", $out) . "\n\nDone. Now DELETE this file.\n";
exit;

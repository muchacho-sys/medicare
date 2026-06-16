<?php
// Diagnostic endpoint — open in a browser to verify the backend is in sync.
// URL: http://localhost/telemed/php/health.php
//
// Reports:
//   - PHP version
//   - DB connection status
//   - Presence of every required table
//   - Row counts (so you can confirm the seed data imported)

require_once __DIR__ . '/db.php';

$required_tables = ['users', 'patients', 'doctors', 'appointments', 'prescriptions', 'vitals'];

$tables_status = [];
foreach ($required_tables as $t) {
    try {
        $count = (int)$pdo->query("SELECT COUNT(*) FROM `$t`")->fetchColumn();
        $tables_status[$t] = ['ok' => true, 'rows' => $count];
    } catch (Exception $e) {
        $tables_status[$t] = ['ok' => false, 'error' => $e->getMessage()];
    }
}

// Quick check: do the seeded demo accounts have valid bcrypt hashes?
$demo_accounts = [];
try {
    $stmt = $pdo->query("SELECT email, role, password_hash FROM users WHERE email IN
        ('admin@medicare.com','dr.smith@medicare.com','patient@medicare.com')");
    foreach ($stmt as $row) {
        $info = password_get_info($row['password_hash']);
        $demo_accounts[] = [
            'email'       => $row['email'],
            'role'        => $row['role'],
            'hash_valid'  => $info['algoName'] !== 'unknown',
            'algo'        => $info['algoName'],
        ];
    }
} catch (Exception $e) {
    $demo_accounts = ['error' => $e->getMessage()];
}

json_response([
    'success'        => true,
    'php_version'    => PHP_VERSION,
    'database'       => 'connected',
    'tables'         => $tables_status,
    'demo_accounts'  => $demo_accounts,
    'hint'           => 'If any table is missing, import sql/schema.sql via phpMyAdmin. '
                      . 'If demo hashes are invalid, re-import the latest schema.sql '
                      . '(it now ships with real bcrypt hashes).'
]);

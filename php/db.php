<?php
// Database connection (PDO) + JSON-safe error handling.
// Edit the credentials below for your environment. Defaults match XAMPP / WAMP.

// ---------- JSON-safe runtime ----------
// Never print PHP warnings/notices into the response body — they break JSON parsing
// on the client ("Unexpected end of JSON input" / "Unexpected token <").
ini_set('display_errors', '0');
ini_set('display_startup_errors', '0');
error_reporting(E_ALL);

// Buffer ALL output so stray whitespace/notices can't corrupt the JSON body.
if (ob_get_level() === 0) { ob_start(); }

// NOTE: We intentionally do NOT send a Content-Type header here.
// Endpoints that return JSON call json_response(); endpoints that return
// other content types (e.g. setup_passwords.php, health.php in text mode)
// set their own header. Sending it from db.php was causing those scripts
// to mix conflicting headers in some Apache configs.

// Helper: send JSON and exit cleanly (discards any buffered noise first).
function json_response($data, $code = 200) {
    if (ob_get_level() > 0) { @ob_clean(); }
    if (!headers_sent()) {
        http_response_code($code);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
    }
    echo json_encode($data);
    exit;
}

// Convert PHP warnings/notices into exceptions so they go through our JSON handler
// instead of being printed as HTML before the JSON body.
set_error_handler(function ($severity, $message, $file, $line) {
    if (!(error_reporting() & $severity)) return false;
    throw new ErrorException($message, 0, $severity, $file, $line);
});

// Catch any uncaught exception and return JSON.
set_exception_handler(function ($e) {
    json_response([
        'success' => false,
        'message' => 'Server error: ' . $e->getMessage()
    ], 500);
});

// Catch fatal errors (parse/compile/etc.) and return JSON instead of a blank body.
register_shutdown_function(function () {
    $err = error_get_last();
    if ($err && in_array($err['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR, E_USER_ERROR])) {
        if (ob_get_level() > 0) { @ob_clean(); }
        if (!headers_sent()) {
            http_response_code(500);
            header('Content-Type: application/json; charset=utf-8');
        }
        echo json_encode([
            'success' => false,
            'message' => 'Fatal error: ' . $err['message']
        ]);
    } else {
        // Flush normal output.
        if (ob_get_level() > 0) { @ob_end_flush(); }
    }
});

// ---------- Database ----------
$DB_HOST = 'localhost';
$DB_NAME = 'telemed';
$DB_USER = 'root';
$DB_PASS = '';

try {
    $pdo = new PDO(
        "mysql:host=$DB_HOST;dbname=$DB_NAME;charset=utf8mb4",
        $DB_USER, $DB_PASS,
        [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]
    );
} catch (PDOException $e) {
    json_response([
        'success' => false,
        'message' => 'Database connection failed: ' . $e->getMessage()
                   . ' — make sure MySQL is running and the "telemed" database exists '
                   . '(import sql/schema.sql via phpMyAdmin).'
    ], 500);
}

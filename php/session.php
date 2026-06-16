<?php
// Helper: require an authenticated session. Used by other endpoints.
// IMPORTANT: requires db.php (for json_response) to be loaded first.

function require_role($allowedRoles) {
    if (session_status() === PHP_SESSION_NONE) session_start();

    if (empty($_SESSION['user_id']) || empty($_SESSION['role'])) {
        json_response(['success' => false, 'message' => 'Not authenticated. Please sign in again.'], 401);
    }
    if (!in_array($_SESSION['role'], (array)$allowedRoles, true)) {
        json_response(['success' => false, 'message' => 'Forbidden — role mismatch.'], 403);
    }
}

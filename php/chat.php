<?php
session_start();
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/session.php';

require_role(['patient','doctor']);
$me   = (int)$_SESSION['user_id'];
$role = $_SESSION['role'];

$action = $_REQUEST['action'] ?? 'thread';

// ---------- Contacts list ----------
if ($action === 'contacts') {
    if ($role === 'patient') {
        // doctors as contacts
        $rows = $pdo->query(
          "SELECT u.id AS user_id, u.full_name, 'doctor' AS role, d.specialization AS subtitle
           FROM doctors d JOIN users u ON u.id = d.user_id ORDER BY u.full_name"
        )->fetchAll();
    } else {
        // patients the doctor can see (all patients)
        $rows = $pdo->query(
          "SELECT u.id AS user_id, u.full_name, 'patient' AS role, p.iot_device_id AS subtitle
           FROM patients p JOIN users u ON u.id = p.user_id ORDER BY u.full_name"
        )->fetchAll();
    }
    // unread counts per contact
    $stmt = $pdo->prepare(
      "SELECT sender_id, COUNT(*) c FROM messages
        WHERE receiver_id = ? AND is_read = 0 GROUP BY sender_id"
    );
    $stmt->execute([$me]);
    $unread = [];
    foreach ($stmt->fetchAll() as $r) $unread[(int)$r['sender_id']] = (int)$r['c'];
    foreach ($rows as &$r) $r['unread'] = $unread[(int)$r['user_id']] ?? 0;
    json_response(['success'=>true, 'contacts'=>$rows]);
}

// ---------- Thread (between me and ?with=) ----------
if ($action === 'thread') {
    $with = (int)($_GET['with'] ?? 0);
    if ($with <= 0) json_response(['success'=>false,'message'=>'Missing peer id'], 400);

    $stmt = $pdo->prepare(
      "SELECT id, sender_id, receiver_id, body, kind, call_url, call_mode, created_at, is_read
         FROM messages
        WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
        ORDER BY id ASC LIMIT 500"
    );
    $stmt->execute([$me, $with, $with, $me]);
    $msgs = $stmt->fetchAll();

    // mark inbound as read
    $up = $pdo->prepare("UPDATE messages SET is_read = 1 WHERE receiver_id = ? AND sender_id = ? AND is_read = 0");
    $up->execute([$me, $with]);

    json_response(['success'=>true, 'messages'=>$msgs, 'me'=>$me]);
}

// ---------- Send ----------
if ($action === 'send') {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(['success'=>false,'message'=>'POST required'],405);
    $with = (int)($_POST['to'] ?? 0);
    $body = trim((string)($_POST['body'] ?? ''));
    $kind = $_POST['kind'] ?? 'text';
    $callMode = $_POST['call_mode'] ?? null;
    $callUrl  = null;

    if ($with <= 0) json_response(['success'=>false,'message'=>'Recipient required'],400);

    // peer must exist with the opposite role
    $peerRole = $role === 'patient' ? 'doctor' : 'patient';
    $stmt = $pdo->prepare("SELECT id, full_name FROM users WHERE id = ? AND role = ?");
    $stmt->execute([$with, $peerRole]);
    $peer = $stmt->fetch();
    if (!$peer) json_response(['success'=>false,'message'=>'Invalid recipient'],400);

    if ($kind === 'call') {
        if (!in_array($callMode, ['audio','video'], true))
            json_response(['success'=>false,'message'=>'call_mode must be audio or video'],400);
        // Use a public Jitsi Meet room — works without extra infra.
        $room = 'medicare-' . substr(bin2hex(random_bytes(8)), 0, 12);
        $callUrl = 'https://meet.jit.si/' . $room
                 . ($callMode === 'audio' ? '#config.startWithVideoMuted=true' : '');
        $body = ($callMode === 'video' ? 'Video' : 'Audio') . ' call invitation';
    } else {
        if ($body === '') json_response(['success'=>false,'message'=>'Message cannot be empty'],400);
        if (mb_strlen($body) > 2000) json_response(['success'=>false,'message'=>'Message too long (max 2000)'],400);
        $kind = 'text';
        $callMode = null;
    }

    $stmt = $pdo->prepare(
      "INSERT INTO messages (sender_id, receiver_id, body, kind, call_url, call_mode)
       VALUES (?, ?, ?, ?, ?, ?)"
    );
    $stmt->execute([$me, $with, $body, $kind, $callUrl, $callMode]);
    json_response(['success'=>true, 'id'=>(int)$pdo->lastInsertId(), 'call_url'=>$callUrl]);
}

json_response(['success'=>false,'message'=>'Unknown action'],400);

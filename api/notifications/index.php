<?php
declare(strict_types=1);

require_once __DIR__ . '/../_bootstrap.php';

$pdo = get_pdo();
$authUser = require_auth($pdo);
$method = $_SERVER['REQUEST_METHOD'];
$id = $_GET['id'] ?? null;

if ($method === 'GET') {
    if (in_array($authUser['role'], ['ict_officer', 'admin'], true)) {
        check_due_preventative_maintenance_reminders($pdo);
    }
    $stmt = $pdo->prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC');
    $stmt->execute([$authUser['id']]);
    json_response($stmt->fetchAll());
}

if ($method === 'PUT') {
    if ($id === 'all') {
        $stmt = $pdo->prepare('UPDATE notifications SET read_at = NOW() WHERE user_id = ? AND read_at IS NULL');
        $stmt->execute([$authUser['id']]);
    } elseif ($id) {
        $stmt = $pdo->prepare('UPDATE notifications SET read_at = NOW() WHERE id = ? AND user_id = ?');
        $stmt->execute([$id, $authUser['id']]);
    }
    json_response(['ok' => true]);
}

json_error('Method not allowed', 405);

<?php
declare(strict_types=1);

require_once __DIR__ . '/../_bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_error('Method not allowed', 405);
}

$pdo = get_pdo();
$token = get_bearer_token();
if ($token) {
    $find = $pdo->prepare('SELECT user_id FROM auth_tokens WHERE token = ? LIMIT 1');
    $find->execute([$token]);
    $tokRow = $find->fetch();
    if ($tokRow && !empty($tokRow['user_id'])) {
        write_audit_log(
            $pdo,
            (string) $tokRow['user_id'],
            'logout',
            'user',
            (string) $tokRow['user_id'],
            null,
            ['ip' => $_SERVER['REMOTE_ADDR'] ?? null]
        );
    }
    $stmt = $pdo->prepare('DELETE FROM auth_tokens WHERE token = ?');
    $stmt->execute([$token]);
}

json_response(['ok' => true]);

<?php
declare(strict_types=1);

require_once __DIR__ . '/../_bootstrap.php';

$pdo = get_pdo();
$authUser = require_auth($pdo);
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    if ($authUser['role'] !== 'admin') {
        json_error('Forbidden: only administrators can view audit logs', 403);
    }
    $stmt = $pdo->query(
        'SELECT a.*, p.full_name AS user_full_name, p.username AS user_username, p.email AS user_email, p.role AS user_role
         FROM audit_logs a
         LEFT JOIN profiles p ON p.id = a.user_id
         ORDER BY a.created_at DESC
         LIMIT 500'
    );
    $rows = array_map(function ($row) {
        $row['old_values'] = $row['old_values'] ? json_decode((string) $row['old_values'], true) : null;
        $row['new_values'] = $row['new_values'] ? json_decode((string) $row['new_values'], true) : null;
        if (!empty($row['user_full_name'])) {
            $row['user'] = [
                'id' => $row['user_id'],
                'full_name' => $row['user_full_name'],
                'username' => $row['user_username'],
                'email' => $row['user_email'],
                'role' => $row['user_role'],
            ];
        }
        unset($row['user_full_name'], $row['user_username'], $row['user_email'], $row['user_role']);
        return $row;
    }, $stmt->fetchAll());
    json_response($rows);
}

if ($method === 'POST') {
    $body = get_json_body();
    $action = trim((string) ($body['action'] ?? ''));
    $entityType = trim((string) ($body['entity_type'] ?? ''));
    $entityId = !empty($body['entity_id']) ? (string) $body['entity_id'] : null;
    $oldValues = isset($body['old_values']) ? json_encode($body['old_values']) : null;
    $newValues = isset($body['new_values']) ? json_encode($body['new_values']) : null;

    if ($action === '' || $entityType === '') {
        json_error('action and entity_type are required', 400);
    }

    $stmt = $pdo->prepare(
        'INSERT INTO audit_logs (id, user_id, action, entity_type, entity_id, old_values, new_values)
         VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([uuid_v4(), $authUser['id'], $action, $entityType, $entityId, $oldValues, $newValues]);
    json_response(['ok' => true], 201);
}

json_error('Method not allowed', 405);

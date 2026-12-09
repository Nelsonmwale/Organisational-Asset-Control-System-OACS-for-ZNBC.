<?php
declare(strict_types=1);

require_once __DIR__ . '/../_bootstrap.php';

$pdo = get_pdo();
$authUser = require_auth($pdo);
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $stmt = $pdo->query('SELECT * FROM asset_categories ORDER BY name ASC');
    json_response($stmt->fetchAll());
}

if ($method === 'POST') {
    if (!in_array($authUser['role'], ['admin', 'ict_officer'], true)) {
        json_error('Only administrators and ICT officers can create categories', 403);
    }

    $body = get_json_body();
    $name = trim((string) ($body['name'] ?? ''));
    $code = strtoupper(trim((string) ($body['code'] ?? '')));
    $description = isset($body['description']) && trim((string) $body['description']) !== ''
        ? trim((string) $body['description'])
        : null;

    if ($name === '' || $code === '') {
        json_error('Category name and code are required', 400);
    }

    $dup = $pdo->prepare('SELECT id FROM asset_categories WHERE LOWER(name) = LOWER(?) OR UPPER(code) = ? LIMIT 1');
    $dup->execute([$name, $code]);
    if ($dup->fetch()) {
        json_error('A category with that name or code already exists', 409);
    }

    $id = uuid_v4();
    $stmt = $pdo->prepare('INSERT INTO asset_categories (id, name, code, description) VALUES (?, ?, ?, ?)');
    $stmt->execute([$id, $name, $code, $description]);

    $fetch = $pdo->prepare('SELECT * FROM asset_categories WHERE id = ?');
    $fetch->execute([$id]);
    $created = $fetch->fetch();
    write_audit_log($pdo, $authUser['id'], 'created', 'category', $id, null, $created);
    json_response($created, 201);
}

json_error('Method not allowed', 405);

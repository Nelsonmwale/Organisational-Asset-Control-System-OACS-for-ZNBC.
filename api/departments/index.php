<?php
declare(strict_types=1);

require_once __DIR__ . '/../_bootstrap.php';

$pdo = get_pdo();
$authUser = require_auth($pdo);
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $stmt = $pdo->query('SELECT * FROM departments ORDER BY name ASC');
    json_response($stmt->fetchAll());
}

if ($method === 'POST') {
    $body = get_json_body();
    $name = trim((string) ($body['name'] ?? ''));
    $code = strtoupper(trim((string) ($body['code'] ?? '')));
    if ($name === '' || $code === '') {
        json_error('name and code are required', 400);
    }
    $id = uuid_v4();
    $stmt = $pdo->prepare('INSERT INTO departments (id, name, code) VALUES (?, ?, ?)');
    $stmt->execute([$id, $name, $code]);

    $fetch = $pdo->prepare('SELECT * FROM departments WHERE id = ?');
    $fetch->execute([$id]);
    $created = $fetch->fetch();
    write_audit_log($pdo, $authUser['id'], 'created', 'department', $id, null, $created);
    json_response($created, 201);
}

if ($method === 'DELETE') {
    if ($authUser['role'] !== 'admin') {
        json_error('Only administrators can delete departments', 403);
    }

    $id = $_GET['id'] ?? null;
    $body = get_json_body();
    $ids = [];
    if ($id) {
        $ids[] = (string) $id;
    } elseif (!empty($body['ids']) && is_array($body['ids'])) {
        $ids = array_values(array_unique(array_filter(array_map('strval', $body['ids']))));
    }

    if (!$ids) {
        json_error('Department id or ids array is required', 400);
    }

    $deleted = [];
    $skipped = [];

    foreach ($ids as $did) {
        $fetch = $pdo->prepare('SELECT * FROM departments WHERE id = ?');
        $fetch->execute([$did]);
        $existing = $fetch->fetch();
        if (!$existing) {
            $skipped[] = ['id' => $did, 'name' => $did, 'reason' => 'Not found'];
            continue;
        }

        $empChk = $pdo->prepare('SELECT COUNT(*) FROM employees WHERE department_id = ?');
        $empChk->execute([$did]);
        $empCount = (int) $empChk->fetchColumn();

        $profChk = $pdo->prepare('SELECT COUNT(*) FROM profiles WHERE department_id = ?');
        $profChk->execute([$did]);
        $profCount = (int) $profChk->fetchColumn();

        $assetChk = $pdo->prepare('SELECT COUNT(*) FROM assets WHERE owner_department_id = ?');
        $assetChk->execute([$did]);
        $assetCount = (int) $assetChk->fetchColumn();

        if ($empCount > 0 || $profCount > 0 || $assetCount > 0) {
            $parts = [];
            if ($empCount > 0) {
                $parts[] = "{$empCount} employee" . ($empCount === 1 ? '' : 's');
            }
            if ($profCount > 0) {
                $parts[] = "{$profCount} user" . ($profCount === 1 ? '' : 's');
            }
            if ($assetCount > 0) {
                $parts[] = "{$assetCount} asset" . ($assetCount === 1 ? '' : 's');
            }
            $skipped[] = [
                'id' => $did,
                'name' => $existing['name'],
                'reason' => 'Linked to ' . implode(', ', $parts) . ' (reassign or remove them first)',
            ];
            continue;
        }

        try {
            $pdo->beginTransaction();
            $pdo->prepare('DELETE FROM departments WHERE id = ?')->execute([$did]);
            $pdo->commit();
            $deleted[] = $did;
            write_audit_log($pdo, $authUser['id'], 'deleted', 'department', $did, $existing, null);
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            $skipped[] = [
                'id' => $did,
                'name' => $existing['name'],
                'reason' => 'Referenced by existing records',
            ];
        }
    }

    if ($id && !$deleted && $skipped) {
        json_error("Cannot delete {$skipped[0]['name']}: {$skipped[0]['reason']}", 409);
    }

    json_response(['deleted' => $deleted, 'skipped' => $skipped]);
}

json_error('Method not allowed', 405);

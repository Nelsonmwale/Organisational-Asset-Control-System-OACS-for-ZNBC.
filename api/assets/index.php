<?php
declare(strict_types=1);

require_once __DIR__ . '/../_bootstrap.php';

$pdo = get_pdo();
$authUser = require_auth($pdo);
$method = $_SERVER['REQUEST_METHOD'];
$id = $_GET['id'] ?? null;

function format_asset(PDO $pdo, array $row): array {
    $cat = null;
    if (!empty($row['cat_id'])) {
        $cat = [
            'id' => $row['cat_id'],
            'name' => $row['cat_name'],
            'code' => $row['cat_code'],
            'description' => $row['cat_desc'],
            'created_at' => $row['cat_created_at'],
        ];
    }
    $dept = null;
    if (!empty($row['dept_id'])) {
        $dept = [
            'id' => $row['dept_id'],
            'name' => $row['dept_name'],
            'code' => $row['dept_code'],
            'created_at' => $row['dept_created_at'],
        ];
    }
    unset(
        $row['cat_id'], $row['cat_name'], $row['cat_code'], $row['cat_desc'], $row['cat_created_at'],
        $row['dept_id'], $row['dept_name'], $row['dept_code'], $row['dept_created_at']
    );
    if ($cat) {
        $row['category'] = $cat;
    }
    if ($dept) {
        $row['owner_department'] = $dept;
    }

    $accStmt = $pdo->prepare('SELECT * FROM asset_accessories WHERE asset_id = ?');
    $accStmt->execute([$row['id']]);
    $accessories = array_map(function ($a) {
        $a['required'] = (bool) $a['required'];
        return $a;
    }, $accStmt->fetchAll());
    $row['accessories'] = $accessories;

    return $row;
}

function fetch_asset(PDO $pdo, string $id): ?array {
    $stmt = $pdo->prepare(
        'SELECT a.*,
                c.id AS cat_id, c.name AS cat_name, c.code AS cat_code, c.description AS cat_desc, c.created_at AS cat_created_at,
                d.id AS dept_id, d.name AS dept_name, d.code AS dept_code, d.created_at AS dept_created_at
         FROM assets a
         LEFT JOIN asset_categories c ON c.id = a.category_id
         LEFT JOIN departments d ON d.id = a.owner_department_id
         WHERE a.id = ?'
    );
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    return $row ? format_asset($pdo, $row) : null;
}

if ($method === 'GET') {
    $isDeptScoped = in_array($authUser['role'], ['dept_supervisor', 'giving_officer'], true);
    $userDeptId = $authUser['department_id'] ?? null;

    if ($id) {
        $asset = fetch_asset($pdo, $id);
        if (!$asset) {
            json_error('Asset not found', 404);
        }
        if ($isDeptScoped && $asset['owner_department_id'] !== $userDeptId) {
            json_error('Forbidden: asset belongs to another department', 403);
        }
        json_response($asset);
    }

    if ($isDeptScoped && empty($userDeptId)) {
        json_response([]);
    }

    $where = [];
    $params = [];
    if ($isDeptScoped) {
        $where[] = 'a.owner_department_id = ?';
        $params[] = $userDeptId;
    } elseif (!empty($_GET['department_id'])) {
        $where[] = 'a.owner_department_id = ?';
        $params[] = $_GET['department_id'];
    }
    if (!empty($_GET['status'])) {
        $where[] = 'a.status = ?';
        $params[] = $_GET['status'];
    }
    if (!empty($_GET['category_id'])) {
        $where[] = 'a.category_id = ?';
        $params[] = $_GET['category_id'];
    }
    if (!empty($_GET['verification_status'])) {
        $where[] = 'a.verification_status = ?';
        $params[] = $_GET['verification_status'];
    }
    if (!empty($_GET['search'])) {
        $q = '%' . $_GET['search'] . '%';
        $where[] = '(a.asset_tag LIKE ? OR a.tag_number LIKE ? OR a.serial_number LIKE ? OR a.manufacturer LIKE ? OR a.model LIKE ?)';
        array_push($params, $q, $q, $q, $q, $q);
    }

    $sql = 'SELECT a.*,
                   c.id AS cat_id, c.name AS cat_name, c.code AS cat_code, c.description AS cat_desc, c.created_at AS cat_created_at,
                   d.id AS dept_id, d.name AS dept_name, d.code AS dept_code, d.created_at AS dept_created_at
            FROM assets a
            LEFT JOIN asset_categories c ON c.id = a.category_id
            LEFT JOIN departments d ON d.id = a.owner_department_id';
    if ($where) {
        $sql .= ' WHERE ' . implode(' AND ', $where);
    }
    $sql .= ' ORDER BY a.created_at DESC';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();
    $result = array_map(fn($r) => format_asset($pdo, $r), $rows);
    json_response($result);
}

if ($method === 'POST') {
    $body = get_json_body();
    $newId = uuid_v4();
    $assetTag = trim((string) ($body['asset_tag'] ?? ''));
    $tagNumber = isset($body['tag_number']) ? (string) $body['tag_number'] : null;
    $serial = trim((string) ($body['serial_number'] ?? ''));
    $categoryId = trim((string) ($body['category_id'] ?? ''));
    $manufacturer = trim((string) ($body['manufacturer'] ?? ''));
    $model = trim((string) ($body['model'] ?? ''));
    $deptId = trim((string) ($body['owner_department_id'] ?? ''));
    $location = trim((string) ($body['location'] ?? ''));
    $purchaseDate = !empty($body['purchase_date']) ? (string) $body['purchase_date'] : null;
    $condition = (string) ($body['condition'] ?? 'Good');
    $status = (string) ($body['status'] ?? 'Pending verification');
    $verStatus = (string) ($body['verification_status'] ?? 'pending');
    $registeredBy = !empty($body['registered_by']) ? (string) $body['registered_by'] : $authUser['id'];

    if ($serial === '' || $categoryId === '' || $manufacturer === '' || $model === '' || $deptId === '' || $location === '') {
        json_error('Missing required asset fields', 400);
    }

    $stmt = $pdo->prepare(
        'INSERT INTO assets (id, asset_tag, tag_number, serial_number, category_id, manufacturer, model, owner_department_id, location, purchase_date, `condition`, status, verification_status, registered_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        $newId, $assetTag, $tagNumber, $serial, $categoryId, $manufacturer, $model,
        $deptId, $location, $purchaseDate, $condition, $status, $verStatus, $registeredBy
    ]);

    if (!empty($body['accessories']) && is_array($body['accessories'])) {
        $accStmt = $pdo->prepare('INSERT INTO asset_accessories (id, asset_id, name, required) VALUES (?, ?, ?, ?)');
        foreach ($body['accessories'] as $acc) {
            if (!empty($acc['name'])) {
                $accStmt->execute([uuid_v4(), $newId, (string) $acc['name'], !empty($acc['required']) ? 1 : 0]);
            }
        }
    }

    $custStmt = $pdo->prepare(
        'INSERT INTO custody_events (id, asset_id, from_party, to_party, event_type, recorded_by)
         VALUES (?, ?, NULL, ?, ?, ?)'
    );
    $custStmt->execute([uuid_v4(), $newId, $location, 'Registered', $authUser['id']]);

    $createdAsset = fetch_asset($pdo, $newId);
    write_audit_log($pdo, $authUser['id'], 'created', 'asset', $newId, null, $createdAsset);
    if ($createdAsset && $createdAsset['verification_status'] === 'pending') {
        notify_recipients(
            $pdo,
            [],
            ['ict_officer', 'admin'],
            'New Asset Pending Verification',
            "{$createdAsset['asset_tag']} ({$manufacturer} {$model}) was registered by {$authUser['full_name']}.",
            "/assets/{$newId}",
            $authUser['id']
        );
    }

    json_response($createdAsset, 201);
}

if ($method === 'PUT') {
    if (!$id) {
        json_error('Asset id is required', 400);
    }
    $existingAsset = fetch_asset($pdo, $id);
    if (!$existingAsset) {
        json_error('Asset not found', 404);
    }
    $body = get_json_body();
    $allowed = [
        'asset_tag', 'tag_number', 'serial_number', 'category_id', 'manufacturer', 'model',
        'owner_department_id', 'location', 'purchase_date', 'condition', 'status', 'verification_status'
    ];
    $fields = [];
    $params = [];
    foreach ($allowed as $col) {
        if (array_key_exists($col, $body)) {
            $fields[] = "`$col` = ?";
            $params[] = $body[$col];
        }
    }
    if ($fields) {
        $params[] = $id;
        $stmt = $pdo->prepare('UPDATE assets SET ' . implode(', ', $fields) . ' WHERE id = ?');
        $stmt->execute($params);
    }

    $asset = fetch_asset($pdo, $id);
    if (!$asset) {
        json_error('Asset not found', 404);
    }
    $auditAction = 'updated';
    if (isset($body['verification_status']) && $body['verification_status'] !== $existingAsset['verification_status']) {
        $auditAction = $body['verification_status'] === 'verified' ? 'verified' : 'rejected';
    } elseif (isset($body['status']) && $body['status'] !== $existingAsset['status']) {
        $auditAction = 'status_changed';
    }
    write_audit_log($pdo, $authUser['id'], $auditAction, 'asset', $id, $existingAsset, $asset);
    if (
        isset($body['verification_status'])
        && $body['verification_status'] !== $existingAsset['verification_status']
        && in_array($body['verification_status'], ['verified', 'rejected'], true)
    ) {
        $verLabel = ucfirst((string) $body['verification_status']);
        notify_recipients(
            $pdo,
            !empty($existingAsset['registered_by']) ? [(string) $existingAsset['registered_by']] : [],
            ['admin'],
            "Asset {$verLabel}",
            "{$asset['asset_tag']} ({$asset['manufacturer']} {$asset['model']}) was {$body['verification_status']} by {$authUser['full_name']}.",
            "/assets/{$id}",
            $authUser['id']
        );
    }
    json_response($asset);
}

if ($method === 'DELETE') {
    if (!in_array($authUser['role'], ['admin', 'ict_officer'], true)) {
        json_error('Only administrators and ICT officers can delete assets', 403);
    }

    $body = get_json_body();
    $ids = [];
    if ($id) {
        $ids[] = $id;
    } elseif (!empty($body['ids']) && is_array($body['ids'])) {
        $ids = array_values(array_unique(array_filter(array_map('strval', $body['ids']))));
    }

    if (!$ids) {
        json_error('Asset id or ids array is required', 400);
    }

    $deleted = [];
    $skipped = [];

    foreach ($ids as $aid) {
        $existing = fetch_asset($pdo, $aid);
        if (!$existing) {
            $skipped[] = ['id' => $aid, 'asset_tag' => $aid, 'reason' => 'Not found'];
            continue;
        }

        $reqChk = $pdo->prepare('SELECT COUNT(*) FROM asset_requests WHERE asset_id = ?');
        $reqChk->execute([$aid]);
        $issChk = $pdo->prepare('SELECT COUNT(*) FROM issuance_records WHERE asset_id = ?');
        $issChk->execute([$aid]);

        if ((int) $reqChk->fetchColumn() > 0 || (int) $issChk->fetchColumn() > 0) {
            $skipped[] = [
                'id' => $aid,
                'asset_tag' => $existing['asset_tag'],
                'reason' => 'Has historical request or issuance records (retire it instead)',
            ];
            continue;
        }

        try {
            $pdo->beginTransaction();
            $pdo->prepare('DELETE FROM custody_events WHERE asset_id = ?')->execute([$aid]);
            $pdo->prepare('DELETE FROM maintenance_records WHERE asset_id = ?')->execute([$aid]);
            $pdo->prepare('DELETE FROM assets WHERE id = ?')->execute([$aid]);
            $pdo->commit();
            $deleted[] = $aid;
            write_audit_log($pdo, $authUser['id'], 'deleted', 'asset', $aid, $existing, null);
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            $skipped[] = [
                'id' => $aid,
                'asset_tag' => $existing['asset_tag'],
                'reason' => 'Referenced by historical records',
            ];
        }
    }

    if ($id && !$deleted && $skipped) {
        json_error("Cannot delete {$skipped[0]['asset_tag']}: {$skipped[0]['reason']}", 409);
    }

    json_response(['deleted' => $deleted, 'skipped' => $skipped]);
}

json_error('Method not allowed', 405);

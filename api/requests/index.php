<?php
declare(strict_types=1);

require_once __DIR__ . '/../_bootstrap.php';

$pdo = get_pdo();
$authUser = require_auth($pdo);
$method = $_SERVER['REQUEST_METHOD'];
$id = $_GET['id'] ?? null;

function format_request(PDO $pdo, array $row): array {
    $row['handover_items'] = $row['handover_items'] ? json_decode((string) $row['handover_items'], true) : [];
    $row['ict_comments'] = !empty($row['ict_comments']) ? json_decode((string) $row['ict_comments'], true) : [];
    $row['return_comments'] = $row['return_comments'] ? json_decode((string) $row['return_comments'], true) : [];
    $row['return_details'] = !empty($row['return_details']) ? json_decode((string) $row['return_details'], true) : null;

    // Fetch employee
    $empStmt = $pdo->prepare(
        'SELECT e.*, d.id AS dept_id, d.name AS dept_name, d.code AS dept_code, d.created_at AS dept_created_at
         FROM employees e LEFT JOIN departments d ON d.id = e.department_id WHERE e.id = ?'
    );
    $empStmt->execute([$row['employee_id']]);
    if ($emp = $empStmt->fetch()) {
        if (!empty($emp['dept_id'])) {
            $emp['department'] = [
                'id' => $emp['dept_id'],
                'name' => $emp['dept_name'],
                'code' => $emp['dept_code'],
                'created_at' => $emp['dept_created_at'],
            ];
        }
        unset($emp['dept_id'], $emp['dept_name'], $emp['dept_code'], $emp['dept_created_at']);
        $emp['active'] = (bool) $emp['active'];
        $row['employee'] = $emp;
    }

    // Fetch supervisor
    $supStmt = $pdo->prepare(
        'SELECT p.*, d.name AS department_name FROM profiles p LEFT JOIN departments d ON d.id = p.department_id WHERE p.id = ?'
    );
    $supStmt->execute([$row['supervisor_id']]);
    if ($sup = $supStmt->fetch()) {
        $row['supervisor'] = format_profile($sup);
    }

    // Fetch asset
    $assetStmt = $pdo->prepare(
        'SELECT a.*, c.id AS cat_id, c.name AS cat_name, c.code AS cat_code, c.description AS cat_desc, c.created_at AS cat_created_at,
                d.id AS dept_id, d.name AS dept_name, d.code AS dept_code, d.created_at AS dept_created_at
         FROM assets a
         LEFT JOIN asset_categories c ON c.id = a.category_id
         LEFT JOIN departments d ON d.id = a.owner_department_id
         WHERE a.id = ?'
    );
    $assetStmt->execute([$row['asset_id']]);
    if ($asset = $assetStmt->fetch()) {
        if (!empty($asset['cat_id'])) {
            $asset['category'] = [
                'id' => $asset['cat_id'],
                'name' => $asset['cat_name'],
                'code' => $asset['cat_code'],
                'description' => $asset['cat_desc'],
                'created_at' => $asset['cat_created_at'],
            ];
        }
        if (!empty($asset['dept_id'])) {
            $asset['owner_department'] = [
                'id' => $asset['dept_id'],
                'name' => $asset['dept_name'],
                'code' => $asset['dept_code'],
                'created_at' => $asset['dept_created_at'],
            ];
        }
        unset(
            $asset['cat_id'], $asset['cat_name'], $asset['cat_code'], $asset['cat_desc'], $asset['cat_created_at'],
            $asset['dept_id'], $asset['dept_name'], $asset['dept_code'], $asset['dept_created_at']
        );
        $row['asset'] = $asset;
    }

    return $row;
}

function fetch_request(PDO $pdo, string $id): ?array {
    $stmt = $pdo->prepare('SELECT * FROM asset_requests WHERE id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    return $row ? format_request($pdo, $row) : null;
}

if ($method === 'GET') {
    if ($id) {
        $req = fetch_request($pdo, $id);
        if (!$req) {
            json_error('Request not found', 404);
        }
        json_response($req);
    }

    $where = [];
    $params = [];
    foreach (['status', 'supervisor_id', 'employee_id', 'asset_id'] as $col) {
        if (!empty($_GET[$col])) {
            $where[] = "r.`$col` = ?";
            $params[] = $_GET[$col];
        }
    }
    if (!empty($_GET['search'])) {
        $q = '%' . $_GET['search'] . '%';
        $where[] = '(r.request_number LIKE ? OR r.purpose LIKE ?)';
        array_push($params, $q, $q);
    }

    $sql = 'SELECT r.* FROM asset_requests r';
    if ($where) {
        $sql .= ' WHERE ' . implode(' AND ', $where);
    }
    $sql .= ' ORDER BY r.created_at DESC';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();
    json_response(array_map(fn($r) => format_request($pdo, $r), $rows));
}

if ($method === 'POST') {
    $body = get_json_body();
    $newId = uuid_v4();
    $reqNum = 'REQ-' . date('Ymd') . '-' . strtoupper(substr(bin2hex(random_bytes(2)), 0, 4));
    $employeeId = trim((string) ($body['employee_id'] ?? ''));
    $supervisorId = trim((string) ($body['supervisor_id'] ?? $authUser['id']));
    $assetId = trim((string) ($body['asset_id'] ?? ''));
    $purpose = trim((string) ($body['purpose'] ?? ''));
    $dateReq = trim((string) ($body['date_required'] ?? ''));
    $expRet = trim((string) ($body['expected_return_date'] ?? ''));
    $remarks = isset($body['remarks']) ? (string) $body['remarks'] : null;

    if ($employeeId === '' || $assetId === '' || $purpose === '' || $dateReq === '' || $expRet === '') {
        json_error('Missing required request fields', 400);
    }

    $stmt = $pdo->prepare(
        'INSERT INTO asset_requests (id, request_number, employee_id, supervisor_id, asset_id, purpose, date_required, expected_return_date, status, remarks)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([$newId, $reqNum, $employeeId, $supervisorId, $assetId, $purpose, $dateReq, $expRet, 'Awaiting Giving Officer', $remarks]);

    $pdo->prepare('UPDATE assets SET status = ? WHERE id = ?')->execute(['Reserved', $assetId]);

    $created = fetch_request($pdo, $newId);
    write_audit_log($pdo, $authUser['id'], 'created', 'asset_request', $newId, null, [
        'request_number' => $reqNum,
        'asset_id' => $assetId,
        'employee_id' => $employeeId,
        'status' => 'Awaiting Giving Officer',
    ]);
    $assetTag = $created['asset']['asset_tag'] ?? 'Equipment';
    $empName = $created['employee']['full_name'] ?? 'an employee';
    notify_recipients(
        $pdo,
        [],
        ['giving_officer', 'admin'],
        'New Equipment Request',
        "{$reqNum}: {$authUser['full_name']} requested {$assetTag} for {$empName}.",
        "/requests/{$newId}",
        $authUser['id']
    );

    json_response($created, 201);
}

if ($method === 'PUT') {
    if (!$id) {
        json_error('Request id is required', 400);
    }
    $existing = fetch_request($pdo, $id);
    if (!$existing) {
        json_error('Request not found', 404);
    }

    $body = get_json_body();
    $action = (string) ($body['action'] ?? 'update');

    if ($action === 'cancel') {
        $reason = (string) ($body['reason'] ?? '');
        $pdo->prepare('UPDATE asset_requests SET status = ?, cancel_reason = ? WHERE id = ?')
            ->execute(['Cancelled', $reason, $id]);
        $pdo->prepare('UPDATE assets SET status = ? WHERE id = ?')
            ->execute(['Available', $existing['asset_id']]);
        write_audit_log($pdo, $authUser['id'], 'cancelled', 'asset_request', $id, ['status' => $existing['status']], ['status' => 'Cancelled', 'cancel_reason' => $reason]);
        notify_recipients(
            $pdo,
            [$existing['supervisor_id']],
            ['giving_officer', 'ict_officer', 'admin'],
            'Request Cancelled',
            "{$existing['request_number']} was cancelled by {$authUser['full_name']}.",
            "/requests/{$id}",
            $authUser['id']
        );
    } elseif ($action === 'give') {
        $givenBy = (string) ($body['given_by'] ?? $authUser['full_name']);
        $items = json_encode($body['items'] ?? []);
        $pdo->prepare('UPDATE asset_requests SET status = ?, handover_items = ?, given_by = ?, given_at = NOW() WHERE id = ?')
            ->execute(['Awaiting ICT Confirmation', $items, $givenBy, $id]);
        write_audit_log($pdo, $authUser['id'], 'handover', 'asset_request', $id, ['status' => $existing['status']], ['status' => 'Awaiting ICT Confirmation', 'given_by' => $givenBy]);
        notify_recipients(
            $pdo,
            [$existing['supervisor_id']],
            ['ict_officer', 'admin'],
            'Handover Sent to ICT Confirmation',
            "{$existing['request_number']}: {$givenBy} handed over items and sent to ICT for confirmation.",
            "/requests/{$id}",
            $authUser['id']
        );
    } elseif ($action === 'ict_confirm') {
        $officer = (string) ($body['officer_name'] ?? $authUser['full_name']);
        $decision = (string) ($body['decision'] ?? 'Approved');
        $notes = (string) ($body['notes'] ?? '');
        $items = json_encode($body['items'] ?? []);
        $ictComments = json_encode($body['ict_comments'] ?? []);
        $nextStatus = $decision === 'Approved' ? 'Issued' : 'ICT Denied';
        $pdo->prepare(
            'UPDATE asset_requests SET status = ?, ict_confirmed_by = ?, ict_decision = ?, ict_decision_notes = ?, ict_comments = ?, ict_decided_at = NOW(), handover_items = ? WHERE id = ?'
        )->execute([$nextStatus, $officer, $decision, $notes, $ictComments, $items, $id]);

        $assetStatus = $decision === 'Approved' ? 'Issued' : 'Available';
        $pdo->prepare('UPDATE assets SET status = ? WHERE id = ?')->execute([$assetStatus, $existing['asset_id']]);
        write_audit_log(
            $pdo,
            $authUser['id'],
            $decision === 'Approved' ? 'approved' : 'rejected',
            'asset_request',
            $id,
            ['status' => $existing['status']],
            ['status' => $nextStatus, 'ict_decision' => $decision, 'notes' => $notes, 'ict_comments' => $body['ict_comments'] ?? []]
        );
        if ($decision === 'Approved') {
            write_audit_log(
                $pdo,
                $authUser['id'],
                'issued',
                'issuance_record',
                $id,
                null,
                ['request_number' => $existing['request_number'], 'asset_id' => $existing['asset_id'], 'employee_id' => $existing['employee_id']]
            );
        }
        notify_recipients(
            $pdo,
            [$existing['supervisor_id']],
            ['giving_officer', 'admin'],
            "ICT Confirmation: {$decision}",
            "{$existing['request_number']}: {$officer} {$decision} the equipment handover.",
            "/requests/{$id}",
            $authUser['id']
        );
    } elseif ($action === 'ict_return') {
        $officer = (string) ($body['officer_name'] ?? $authUser['full_name']);
        $outcome = (string) ($body['outcome'] ?? 'Okay');
        $notes = (string) ($body['notes'] ?? '');
        $items = json_encode($body['items'] ?? []);
        $comments = json_encode($body['return_comments'] ?? []);
        $detailsArr = is_array($body['return_details'] ?? null) ? $body['return_details'] : null;
        $details = $detailsArr ? json_encode($detailsArr) : null;
        $nextStatus = $outcome === 'Okay' ? 'ICT Return Cleared' : 'ICT Return Flagged';

        $pdo->prepare(
            'UPDATE asset_requests SET status = ?, return_inspected_by = ?, return_outcome = ?, return_notes = ?, return_inspected_at = NOW(), handover_items = ?, return_comments = ?, return_details = ? WHERE id = ?'
        )->execute([$nextStatus, $officer, $outcome, $notes, $items, $comments, $details, $id]);

        $returnAction = $detailsArr['action'] ?? ($outcome === 'Okay' ? 'available' : 'maintenance');
        $assetStatus = match ($returnAction) {
            'investigate' => 'Under Investigation',
            'hold' => 'Return Processing',
            'maintenance' => 'Maintenance',
            default => 'Available',
        };
        $pdo->prepare('UPDATE assets SET status = ? WHERE id = ?')->execute([$assetStatus, $existing['asset_id']]);

        if ($assetStatus === 'Maintenance') {
            $issueDesc = trim($notes !== '' ? $notes : 'Faults or missing items flagged during return inspection.');
            $maintId = uuid_v4();
            $pdo->prepare(
                'INSERT INTO maintenance_records (id, asset_id, source_assessment_id, issue_description, status) VALUES (?, ?, NULL, ?, ?)'
            )->execute([$maintId, $existing['asset_id'], $issueDesc, 'Open']);
            write_audit_log($pdo, $authUser['id'], 'created', 'maintenance', $maintId, null, ['asset_id' => $existing['asset_id'], 'issue_description' => $issueDesc]);
        }

        $pdo->prepare(
            'INSERT INTO custody_events (id, asset_id, from_party, to_party, event_type, recorded_by) VALUES (?, ?, ?, ?, ?, ?)'
        )->execute([
            uuid_v4(),
            $existing['asset_id'],
            $existing['employee']['full_name'] ?? 'Employee',
            $assetStatus === 'Available' ? 'ICT Store' : $assetStatus,
            'Returned',
            $authUser['id'],
        ]);

        write_audit_log(
            $pdo,
            $authUser['id'],
            'returned',
            'return_record',
            $id,
            ['status' => $existing['status']],
            ['status' => $nextStatus, 'outcome' => $outcome, 'asset_status' => $assetStatus, 'details' => $detailsArr]
        );
        notify_recipients(
            $pdo,
            [$existing['supervisor_id']],
            ['giving_officer', 'admin'],
            "Return Inspection: {$outcome}",
            "{$existing['request_number']}: {$officer} completed the return check ({$outcome}).",
            "/requests/{$id}",
            $authUser['id']
        );
    } elseif ($action === 'close') {
        $closedBy = (string) ($body['closed_by'] ?? $authUser['full_name']);
        $pdo->prepare('UPDATE asset_requests SET status = ?, closed_by = ?, closed_at = NOW() WHERE id = ?')
            ->execute(['Done', $closedBy, $id]);
        write_audit_log($pdo, $authUser['id'], 'closed', 'asset_request', $id, ['status' => $existing['status']], ['status' => 'Done', 'closed_by' => $closedBy]);
        notify_recipients(
            $pdo,
            [$existing['supervisor_id']],
            ['ict_officer', 'admin'],
            'Request Closed',
            "{$existing['request_number']} was closed and marked Done by {$closedBy}.",
            "/requests/{$id}",
            $authUser['id']
        );
    } else {
        $status = (string) ($body['status'] ?? $existing['status']);
        $reason = isset($body['reason']) ? (string) $body['reason'] : null;
        $pdo->prepare('UPDATE asset_requests SET status = ?, remarks = COALESCE(?, remarks) WHERE id = ?')
            ->execute([$status, $reason, $id]);
        if ($status !== $existing['status']) {
            write_audit_log($pdo, $authUser['id'], 'status_changed', 'asset_request', $id, ['status' => $existing['status']], ['status' => $status, 'reason' => $reason]);
        }
        if ($status === 'Return Processing') {
            notify_recipients(
                $pdo,
                [$existing['supervisor_id']],
                ['ict_officer', 'admin'],
                'Equipment Return Initiated',
                "{$existing['request_number']}: Equipment submitted for ICT return inspection.",
                "/requests/{$id}",
                $authUser['id']
            );
        } elseif ($status !== $existing['status']) {
            notify_recipients(
                $pdo,
                [$existing['supervisor_id']],
                ['giving_officer', 'ict_officer', 'admin'],
                "Request Status: {$status}",
                "{$existing['request_number']} moved to {$status}.",
                "/requests/{$id}",
                $authUser['id']
            );
        }
    }

    json_response(fetch_request($pdo, $id));
}

json_error('Method not allowed', 405);

<?php
declare(strict_types=1);

require_once __DIR__ . '/../_bootstrap.php';

$pdo = get_pdo();
$authUser = require_auth($pdo);
$method = $_SERVER['REQUEST_METHOD'];
$id = $_GET['id'] ?? null;

function format_maintenance(PDO $pdo, array $row): array {
    $row['preventative_form'] = !empty($row['preventative_form'])
        ? json_decode((string) $row['preventative_form'], true)
        : null;
    $row['reminder_sent'] = (bool) ($row['reminder_sent'] ?? false);
    $stmt = $pdo->prepare('SELECT * FROM assets WHERE id = ?');
    $stmt->execute([$row['asset_id']]);
    if ($asset = $stmt->fetch()) {
        $row['asset'] = $asset;
    }
    return $row;
}

if ($method === 'GET') {
    check_due_preventative_maintenance_reminders($pdo);
    $assetId = $_GET['asset_id'] ?? null;
    if ($assetId) {
        $stmt = $pdo->prepare('SELECT * FROM maintenance_records WHERE asset_id = ? ORDER BY created_at DESC');
        $stmt->execute([$assetId]);
    } else {
        $stmt = $pdo->query('SELECT * FROM maintenance_records ORDER BY created_at DESC');
    }
    $rows = $stmt->fetchAll();
    json_response(array_map(fn($r) => format_maintenance($pdo, $r), $rows));
}

if ($method === 'POST') {
    $body = get_json_body();
    $assetId = trim((string) ($body['asset_id'] ?? ''));
    $srcId = !empty($body['source_assessment_id']) ? (string) $body['source_assessment_id'] : null;
    $maintType = ($body['maintenance_type'] ?? 'general') === 'preventative' ? 'preventative' : 'general';
    $desc = trim((string) ($body['issue_description'] ?? ''));
    $prevForm = is_array($body['preventative_form'] ?? null) ? $body['preventative_form'] : null;
    $completeNow = isset($body['complete_now']) ? (bool) $body['complete_now'] : ($maintType === 'preventative');

    if ($assetId === '') {
        json_error('asset_id is required', 400);
    }
    if ($desc === '') {
        $desc = $maintType === 'preventative'
            ? 'Systematic Windows PC Preventative Maintenance'
            : '';
    }
    if ($desc === '') {
        json_error('issue_description is required', 400);
    }

    $newId = uuid_v4();
    $status = ($maintType === 'preventative' && $completeNow) ? 'Resolved' : 'Open';
    $resolvedAt = ($status === 'Resolved') ? date('Y-m-d H:i:s') : null;
    $nextDate = $maintType === 'preventative' ? date('Y-m-d', strtotime('+6 months')) : null;
    $resolution = ($maintType === 'preventative' && $completeNow)
        ? "Preventative maintenance checklist completed. Next scheduled maintenance: {$nextDate}."
        : null;

    if ($prevForm !== null) {
        if (isset($prevForm['general']) && is_array($prevForm['general'])) {
            if (empty($prevForm['general']['next_maintenance_date']) && $nextDate) {
                $prevForm['general']['next_maintenance_date'] = $nextDate;
            }
        }
        if (!isset($prevForm['signoff']) || !is_array($prevForm['signoff'])) {
            $prevForm['signoff'] = [];
        }
        // Lock performed_by to the authenticated user so it cannot be altered
        $prevForm['signoff']['performed_by'] = $authUser['full_name'];
    }

    $stmt = $pdo->prepare(
        'INSERT INTO maintenance_records
         (id, asset_id, source_assessment_id, maintenance_type, issue_description, preventative_form, next_maintenance_date, reminder_sent, status, resolution, resolved_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)'
    );
    $stmt->execute([
        $newId,
        $assetId,
        $srcId,
        $maintType,
        $desc,
        $prevForm ? json_encode($prevForm, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : null,
        $nextDate,
        $status,
        $resolution,
        $resolvedAt,
    ]);

    if ($status !== 'Resolved') {
        $pdo->prepare('UPDATE assets SET status = ? WHERE id = ?')->execute(['Maintenance', $assetId]);
    } else {
        // Ensure asset returns/stays Available if it was under Maintenance
        $pdo->prepare("UPDATE assets SET status = 'Available' WHERE id = ? AND status = 'Maintenance'")->execute([$assetId]);
    }

    $pdo->prepare(
        'INSERT INTO custody_events (id, asset_id, from_party, to_party, event_type, recorded_by) VALUES (?, ?, ?, ?, ?, ?)'
    )->execute([
        uuid_v4(),
        $assetId,
        'Inventory',
        $status === 'Resolved' ? 'Available' : 'Maintenance',
        $maintType === 'preventative' ? 'Preventative Maintenance' : 'Maintenance',
        $authUser['id'],
    ]);

    $fetch = $pdo->prepare('SELECT * FROM maintenance_records WHERE id = ?');
    $fetch->execute([$newId]);
    $created = format_maintenance($pdo, $fetch->fetch());
    write_audit_log($pdo, $authUser['id'], 'created', 'maintenance', $newId, null, [
        'asset_id' => $assetId,
        'maintenance_type' => $maintType,
        'issue_description' => $desc,
        'status' => $status,
        'next_maintenance_date' => $nextDate,
    ]);

    $assetTag = $created['asset']['asset_tag'] ?? 'Asset';
    if ($maintType === 'preventative') {
        notify_recipients(
            $pdo,
            [],
            ['ict_officer', 'admin'],
            'Preventative Maintenance Logged',
            "{$assetTag}: Systematic preventative maintenance recorded by {$authUser['full_name']}. Next due on {$nextDate} (6-month reminder scheduled).",
            "/assets/{$assetId}",
            $authUser['id']
        );
    } else {
        notify_recipients(
            $pdo,
            [],
            ['ict_officer', 'admin'],
            'New Maintenance Ticket',
            "{$assetTag}: {$desc}",
            '/maintenance',
            $authUser['id']
        );
    }
    json_response($created, 201);
}

if ($method === 'PUT') {
    if (!$id) {
        json_error('Maintenance record id is required', 400);
    }
    $oldStmt = $pdo->prepare('SELECT * FROM maintenance_records WHERE id = ?');
    $oldStmt->execute([$id]);
    $oldRow = $oldStmt->fetch();
    if (!$oldRow) {
        json_error('Maintenance record not found', 404);
    }
    $body = get_json_body();
    $status = (string) ($body['status'] ?? $oldRow['status']);
    $resolution = isset($body['resolution']) ? (string) $body['resolution'] : null;
    $resolvedAt = in_array($status, ['Resolved', 'Closed'], true) ? date('Y-m-d H:i:s') : null;
    $prevForm = is_array($body['preventative_form'] ?? null) ? $body['preventative_form'] : null;
    if ($prevForm !== null) {
        $oldForm = !empty($oldRow['preventative_form'])
            ? json_decode((string) $oldRow['preventative_form'], true)
            : null;
        $lockedPerformedBy = is_array($oldForm) && !empty($oldForm['signoff']['performed_by'])
            ? (string) $oldForm['signoff']['performed_by']
            : $authUser['full_name'];
        if (!isset($prevForm['signoff']) || !is_array($prevForm['signoff'])) {
            $prevForm['signoff'] = [];
        }
        $prevForm['signoff']['performed_by'] = $lockedPerformedBy;
    }

    $nextDate = $oldRow['next_maintenance_date'];
    if ($oldRow['maintenance_type'] === 'preventative' && in_array($status, ['Resolved', 'Closed'], true) && empty($nextDate)) {
        $nextDate = date('Y-m-d', strtotime('+6 months'));
    }

    $stmt = $pdo->prepare(
        'UPDATE maintenance_records
         SET status = ?,
             resolution = COALESCE(?, resolution),
             resolved_at = COALESCE(?, resolved_at),
             preventative_form = COALESCE(?, preventative_form),
             next_maintenance_date = COALESCE(?, next_maintenance_date)
         WHERE id = ?'
    );
    $stmt->execute([
        $status,
        $resolution,
        $resolvedAt,
        $prevForm ? json_encode($prevForm, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : null,
        $nextDate,
        $id,
    ]);

    $fetch = $pdo->prepare('SELECT * FROM maintenance_records WHERE id = ?');
    $fetch->execute([$id]);
    $row = $fetch->fetch();
    if (in_array($status, ['Resolved', 'Closed'], true)) {
        $pdo->prepare("UPDATE assets SET status = 'Available' WHERE id = ? AND status = 'Maintenance'")->execute([$row['asset_id']]);
    }
    $updated = format_maintenance($pdo, $row);
    write_audit_log($pdo, $authUser['id'], 'updated', 'maintenance', $id, $oldRow, $row);
    $assetTag = $updated['asset']['asset_tag'] ?? 'Asset';
    notify_recipients(
        $pdo,
        [],
        ['ict_officer', 'admin'],
        "Maintenance {$status}",
        "{$assetTag} maintenance ticket updated to {$status} by {$authUser['full_name']}.",
        '/maintenance',
        $authUser['id']
    );
    json_response($updated);
}

json_error('Method not allowed', 405);

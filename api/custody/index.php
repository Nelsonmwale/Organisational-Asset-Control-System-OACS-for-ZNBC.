<?php
declare(strict_types=1);

require_once __DIR__ . '/../_bootstrap.php';

$pdo = get_pdo();
require_auth($pdo);

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_error('Method not allowed', 405);
}

$assetId = $_GET['asset_id'] ?? '';
if ($assetId === '') {
    json_response([]);
}

$stmt = $pdo->prepare(
    'SELECT c.id, c.asset_id, c.from_party, c.to_party, c.event_type,
            COALESCE(p.full_name, c.recorded_by) AS recorded_by,
            c.recorded_by AS recorded_by_id,
            c.occurred_at
     FROM custody_events c
     LEFT JOIN profiles p ON p.id = c.recorded_by
     WHERE c.asset_id = ?
     ORDER BY c.occurred_at DESC'
);
$stmt->execute([$assetId]);
json_response($stmt->fetchAll());

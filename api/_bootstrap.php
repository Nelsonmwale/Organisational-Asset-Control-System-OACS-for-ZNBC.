<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

const DB_HOST = '127.0.0.1';
const DB_NAME = 'oacs';
const DB_USER = 'root';
const DB_PASS = '';

function get_pdo(): PDO {
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    $dsn = 'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4';
    try {
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        return $pdo;
    } catch (PDOException $e) {
        json_error('Database connection failed: ' . $e->getMessage(), 500);
    }
}

function json_response($data, int $status = 200): never {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function json_error(string $message, int $status = 400): never {
    json_response(['error' => $message], $status);
}

function get_json_body(): array {
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function uuid_v4(): string {
    $bytes = random_bytes(16);
    $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
    $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
}

function get_bearer_token(): ?string {
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if ($header === '' && function_exists('getallheaders')) {
        $headers = getallheaders();
        $header = $headers['Authorization'] ?? $headers['authorization'] ?? '';
    }
    if (preg_match('/Bearer\s+(\S+)/i', $header, $matches)) {
        return $matches[1];
    }
    return null;
}

function format_profile(array $row): array {
    unset($row['password_hash']);
    $row['active'] = (bool) $row['active'];
    return $row;
}

function require_auth(PDO $pdo): array {
    $token = get_bearer_token();
    if (!$token) {
        json_error('Unauthorized', 401);
    }

    $stmt = $pdo->prepare(
        'SELECT p.*, d.name AS department_name
         FROM auth_tokens t
         JOIN profiles p ON p.id = t.user_id
         LEFT JOIN departments d ON d.id = p.department_id
         WHERE t.token = ? AND t.expires_at > NOW() AND p.active = 1
         LIMIT 1'
    );
    $stmt->execute([$token]);
    $user = $stmt->fetch();
    if (!$user) {
        json_error('Invalid or expired session', 401);
    }
    return format_profile($user);
}

function notify_recipients(
    PDO $pdo,
    array $userIds,
    array $roles,
    string $title,
    string $message,
    ?string $link = null,
    ?string $excludeUserId = null
): void {
    try {
        $targets = [];
        foreach ($userIds as $uid) {
            if (is_string($uid) && $uid !== '') {
                $targets[$uid] = true;
            }
        }
        if ($roles) {
            $placeholders = implode(',', array_fill(0, count($roles), '?'));
            $stmt = $pdo->prepare("SELECT id FROM profiles WHERE active = 1 AND role IN ($placeholders)");
            $stmt->execute(array_values($roles));
            foreach ($stmt->fetchAll() as $row) {
                if (!empty($row['id'])) {
                    $targets[(string) $row['id']] = true;
                }
            }
        }
        if ($excludeUserId !== null && $excludeUserId !== '') {
            unset($targets[$excludeUserId]);
        }
        if (!$targets) {
            return;
        }
        $ins = $pdo->prepare(
            'INSERT INTO notifications (id, user_id, title, message, link) VALUES (?, ?, ?, ?, ?)'
        );
        foreach (array_keys($targets) as $uid) {
            $ins->execute([uuid_v4(), $uid, $title, $message, $link]);
        }
    } catch (Throwable $e) {
        // Never block the primary workflow if notification creation fails
    }
}

function write_audit_log(
    PDO $pdo,
    ?string $userId,
    string $action,
    string $entityType,
    ?string $entityId = null,
    mixed $oldValues = null,
    mixed $newValues = null
): void {
    try {
        $stmt = $pdo->prepare(
            'INSERT INTO audit_logs (id, user_id, action, entity_type, entity_id, old_values, new_values)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            uuid_v4(),
            ($userId !== null && $userId !== '') ? $userId : null,
            $action,
            $entityType,
            ($entityId !== null && $entityId !== '') ? $entityId : null,
            $oldValues !== null ? json_encode($oldValues, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : null,
            $newValues !== null ? json_encode($newValues, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : null,
        ]);
    } catch (Throwable $e) {
        // Never block the primary request if audit logging fails
    }
}

function check_due_preventative_maintenance_reminders(PDO $pdo): void {
    try {
        $stmt = $pdo->query(
            "SELECT m.id, m.asset_id, m.next_maintenance_date, a.asset_tag, a.manufacturer, a.model
             FROM maintenance_records m
             JOIN assets a ON a.id = m.asset_id
             WHERE m.maintenance_type = 'preventative'
               AND m.next_maintenance_date IS NOT NULL
               AND m.next_maintenance_date <= CURDATE()
               AND m.reminder_sent = 0
               AND a.status NOT IN ('Lost', 'Retired')"
        );
        $due = $stmt->fetchAll();
        if (!$due) {
            return;
        }
        $mark = $pdo->prepare('UPDATE maintenance_records SET reminder_sent = 1 WHERE id = ?');
        foreach ($due as $row) {
            $label = "{$row['asset_tag']} ({$row['manufacturer']} {$row['model']})";
            notify_recipients(
                $pdo,
                [],
                ['ict_officer', 'admin'],
                '6-Month Preventative Maintenance Due',
                "{$label} is due for its scheduled 6-month preventative maintenance (due {$row['next_maintenance_date']}).",
                "/assets/{$row['asset_id']}"
            );
            $mark->execute([$row['id']]);
        }
    } catch (Throwable $e) {
        // Never block notifications or maintenance fetch
    }
}

<?php
declare(strict_types=1);

require_once __DIR__ . '/../_bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_error('Method not allowed', 405);
}

$pdo = get_pdo();
$body = get_json_body();
$username = trim((string) ($body['username'] ?? ''));
$password = (string) ($body['password'] ?? '');

if ($username === '' || $password === '') {
    json_error('Username and password are required', 400);
}

$stmt = $pdo->prepare(
    'SELECT p.*, d.name AS department_name
     FROM profiles p
     LEFT JOIN departments d ON d.id = p.department_id
     WHERE (LOWER(p.username) = LOWER(?) OR LOWER(p.email) = LOWER(?)) AND p.active = 1
     LIMIT 1'
);
$stmt->execute([$username, $username]);
$user = $stmt->fetch();

if (!$user) {
    $nameStmt = $pdo->prepare(
        "SELECT p.*, d.name AS department_name
         FROM profiles p
         LEFT JOIN departments d ON d.id = p.department_id
         WHERE p.active = 1
           AND (
             LOWER(TRIM(p.full_name)) = LOWER(?)
             OR LOWER(SUBSTRING_INDEX(TRIM(p.full_name), ' ', 1)) = LOWER(?)
           )
         LIMIT 10"
    );
    $nameStmt->execute([$username, $username]);
    $candidates = $nameStmt->fetchAll();

    if (count($candidates) === 1) {
        $user = $candidates[0];
    } elseif (count($candidates) > 1) {
        $matched = [];
        foreach ($candidates as $cand) {
            if (!empty($cand['password_hash']) && password_verify($password, $cand['password_hash'])) {
                $matched[] = $cand;
            }
        }
        if (count($matched) === 1) {
            $user = $matched[0];
        } elseif (count($matched) > 1) {
            json_error('Multiple accounts match that name. Please sign in with your full name, username, or email.', 409);
        }
    }
}

if (!$user || !$user['password_hash'] || !password_verify($password, $user['password_hash'])) {
    write_audit_log(
        $pdo,
        $user['id'] ?? null,
        'login_failed',
        'user',
        $user['id'] ?? null,
        null,
        ['username' => $username, 'ip' => $_SERVER['REMOTE_ADDR'] ?? null]
    );
    json_error('Invalid username or password', 401);
}

if ($user['role'] === 'employee') {
    write_audit_log(
        $pdo,
        $user['id'],
        'login_failed',
        'user',
        $user['id'],
        null,
        ['username' => $username, 'reason' => 'Borrower-only employee account', 'ip' => $_SERVER['REMOTE_ADDR'] ?? null]
    );
    json_error('Employee accounts are borrowers only and do not have system access.', 403);
}

$token = bin2hex(random_bytes(32));
$insert = $pdo->prepare(
    'INSERT INTO auth_tokens (token, user_id, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 7 DAY))'
);
$insert->execute([$token, $user['id']]);

$formatted = format_profile($user);
write_audit_log(
    $pdo,
    $user['id'],
    'login',
    'user',
    $user['id'],
    null,
    [
        'username' => $user['username'] ?? $user['email'],
        'full_name' => $user['full_name'],
        'role' => $user['role'],
        'ip' => $_SERVER['REMOTE_ADDR'] ?? null,
    ]
);

json_response([
    'token' => $token,
    'user' => $formatted,
]);

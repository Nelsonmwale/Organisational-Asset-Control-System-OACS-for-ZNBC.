<?php
declare(strict_types=1);

require_once __DIR__ . '/../_bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_error('Method not allowed', 405);
}

$pdo = get_pdo();
$body = get_json_body();
$identifier = trim((string) ($body['identifier'] ?? $body['username'] ?? ''));
$oldPassword = (string) ($body['old_password'] ?? '');
$newPassword = (string) ($body['new_password'] ?? '');
$confirmPassword = isset($body['confirm_password']) ? (string) $body['confirm_password'] : null;

if ($identifier === '' || $oldPassword === '' || $newPassword === '') {
    json_error('Username/email/name, current password, and new password are required', 400);
}

if (strlen($newPassword) < 6) {
    json_error('New password must be at least 6 characters', 400);
}

if ($confirmPassword !== null && $confirmPassword !== $newPassword) {
    json_error('New passwords do not match', 400);
}

$stmt = $pdo->prepare(
    'SELECT id, username, full_name, email, password_hash, role, active
     FROM profiles
     WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)
     LIMIT 1'
);
$stmt->execute([$identifier, $identifier]);
$user = $stmt->fetch();

if (!$user) {
    $nameStmt = $pdo->prepare(
        "SELECT id, username, full_name, email, password_hash, role, active
         FROM profiles
         WHERE active = 1
           AND (
             LOWER(TRIM(full_name)) = LOWER(?)
             OR LOWER(SUBSTRING_INDEX(TRIM(full_name), ' ', 1)) = LOWER(?)
           )
         LIMIT 5"
    );
    $nameStmt->execute([$identifier, $identifier]);
    $candidates = $nameStmt->fetchAll();
    if (count($candidates) === 1) {
        $user = $candidates[0];
    } elseif (count($candidates) > 1) {
        json_error('Multiple accounts match that name. Please enter your full name, username, or email.', 409);
    }
}

if (!$user || !(bool) $user['active']) {
    json_error('No active user account found with that username, email, or name', 404);
}

if ($user['role'] === 'employee') {
    json_error('Employee accounts are borrowers only and do not have system login access', 403);
}

if (empty($user['password_hash']) || !password_verify($oldPassword, $user['password_hash'])) {
    json_error('Current (old) password is incorrect. Password was not changed.', 401);
}

$hash = password_hash($newPassword, PASSWORD_BCRYPT);
$pdo->prepare('UPDATE profiles SET password_hash = ? WHERE id = ?')->execute([$hash, $user['id']]);
$pdo->prepare('DELETE FROM auth_tokens WHERE user_id = ?')->execute([$user['id']]);

write_audit_log(
    $pdo,
    $user['id'],
    'updated',
    'user',
    $user['id'],
    null,
    [
        'action' => 'password_reset',
        'username' => $user['username'] ?? $user['email'],
        'ip' => $_SERVER['REMOTE_ADDR'] ?? null,
    ]
);

json_response(['ok' => true, 'message' => 'Password updated successfully. You can now sign in.']);

<?php
declare(strict_types=1);

require_once __DIR__ . '/../_bootstrap.php';

$pdo = get_pdo();
$authUser = require_auth($pdo);
$method = $_SERVER['REQUEST_METHOD'];
$id = $_GET['id'] ?? null;

if ($method === 'GET') {
    if ($authUser['role'] !== 'admin') {
        if ($id && $id === $authUser['id']) {
            $stmt = $pdo->prepare(
                'SELECT p.*, d.name AS department_name
                 FROM profiles p
                 LEFT JOIN departments d ON d.id = p.department_id
                 WHERE p.id = ?'
            );
            $stmt->execute([$id]);
            $row = $stmt->fetch();
            if (!$row) {
                json_error('User not found', 404);
            }
            json_response(format_profile($row));
        }
        json_error('Only administrators can view user profiles', 403);
    }

    $stmt = $pdo->query(
        'SELECT p.*, d.name AS department_name
         FROM profiles p
         LEFT JOIN departments d ON d.id = p.department_id
         ORDER BY p.created_at DESC'
    );
    $rows = array_map('format_profile', $stmt->fetchAll());
    json_response($rows);
}

if ($method === 'POST') {
    if ($authUser['role'] !== 'admin') {
        json_error('Only administrators can create users', 403);
    }
    $body = get_json_body();
    $username = trim((string) ($body['username'] ?? ''));
    $fullName = trim((string) ($body['full_name'] ?? ''));
    $email = trim((string) ($body['email'] ?? ''));
    $password = (string) ($body['password'] ?? 'Login01');
    if ($password === '') {
        $password = 'Login01';
    }
    $role = (string) ($body['role'] ?? 'giving_officer');
    $deptId = !empty($body['department_id']) ? (string) $body['department_id'] : null;
    $empId = !empty($body['employee_id']) ? (string) $body['employee_id'] : null;

    if ($username === '' || $fullName === '' || $email === '') {
        json_error('username, full_name, and email are required', 400);
    }

    $newId = uuid_v4();
    $hash = password_hash($password, PASSWORD_BCRYPT);

    $stmt = $pdo->prepare(
        'INSERT INTO profiles (id, username, full_name, email, password_hash, role, department_id, employee_id, active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)'
    );
    $stmt->execute([$newId, $username, $fullName, $email, $hash, $role, $deptId, $empId]);

    if ($empId !== null && $empId !== '') {
        $pdo->prepare('UPDATE employees SET profile_id = ? WHERE employee_number = ?')->execute([$newId, $empId]);
    }

    $fetch = $pdo->prepare(
        'SELECT p.*, d.name AS department_name
         FROM profiles p LEFT JOIN departments d ON d.id = p.department_id
         WHERE p.id = ?'
    );
    $fetch->execute([$newId]);
    $createdUser = format_profile($fetch->fetch());
    write_audit_log($pdo, $authUser['id'], 'created', 'user', $newId, null, $createdUser);
    json_response($createdUser, 201);
}

if ($method === 'PUT') {
    if (!$id) {
        json_error('User id is required', 400);
    }
    if ($authUser['role'] !== 'admin' && $authUser['id'] !== $id) {
        json_error('Forbidden', 403);
    }
    $oldStmt = $pdo->prepare(
        'SELECT p.*, d.name AS department_name
         FROM profiles p LEFT JOIN departments d ON d.id = p.department_id
         WHERE p.id = ?'
    );
    $oldStmt->execute([$id]);
    $oldRow = $oldStmt->fetch();
    if (!$oldRow) {
        json_error('User not found', 404);
    }
    $oldUser = format_profile($oldRow);

    $body = get_json_body();
    $fields = [];
    $params = [];

    foreach (['username', 'full_name', 'email', 'role'] as $col) {
        if (array_key_exists($col, $body)) {
            $fields[] = "`$col` = ?";
            $params[] = $body[$col];
        }
    }
    foreach (['department_id', 'employee_id'] as $col) {
        if (array_key_exists($col, $body)) {
            $fields[] = "`$col` = ?";
            $params[] = !empty($body[$col]) ? $body[$col] : null;
        }
    }
    if (array_key_exists('active', $body)) {
        $fields[] = '`active` = ?';
        $params[] = $body['active'] ? 1 : 0;
    }
    if (!empty($body['password'])) {
        $fields[] = '`password_hash` = ?';
        $params[] = password_hash((string) $body['password'], PASSWORD_BCRYPT);
    }

    if ($fields) {
        $params[] = $id;
        $stmt = $pdo->prepare('UPDATE profiles SET ' . implode(', ', $fields) . ' WHERE id = ?');
        $stmt->execute($params);
    }

    $fetch = $pdo->prepare(
        'SELECT p.*, d.name AS department_name
         FROM profiles p LEFT JOIN departments d ON d.id = p.department_id
         WHERE p.id = ?'
    );
    $fetch->execute([$id]);
    $row = $fetch->fetch();
    if (!$row) {
        json_error('User not found', 404);
    }
    $updatedUser = format_profile($row);
    write_audit_log($pdo, $authUser['id'], 'updated', 'user', $id, $oldUser, $updatedUser);
    json_response($updatedUser);
}

if ($method === 'DELETE') {
    if (!$id) {
        json_error('User id is required', 400);
    }
    if ($authUser['role'] !== 'admin') {
        json_error('Forbidden', 403);
    }
    $oldStmt = $pdo->prepare('SELECT id, username, full_name, email, role, active FROM profiles WHERE id = ?');
    $oldStmt->execute([$id]);
    $oldRow = $oldStmt->fetch();
    if (!$oldRow) {
        json_error('User not found', 404);
    }

    $permanent = !empty($_GET['permanent']);
    if ($permanent) {
        if ($authUser['id'] === $id) {
            json_error('You cannot delete your own active admin account', 400);
        }
        try {
            $pdo->beginTransaction();
            $pdo->prepare('UPDATE employees SET profile_id = NULL WHERE profile_id = ?')->execute([$id]);
            $pdo->prepare('UPDATE assets SET registered_by = NULL WHERE registered_by = ?')->execute([$id]);
            $pdo->prepare('UPDATE audit_logs SET user_id = NULL WHERE user_id = ?')->execute([$id]);
            $pdo->prepare('UPDATE return_extensions SET approved_by = NULL WHERE approved_by = ?')->execute([$id]);
            $pdo->prepare('DELETE FROM profiles WHERE id = ?')->execute([$id]);
            $pdo->commit();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            json_error('Cannot permanently delete this user because they have historical requests or custody records. Deactivate the account instead.', 409);
        }
        write_audit_log($pdo, $authUser['id'], 'deleted', 'user', $id, $oldRow, null);
        json_response(['ok' => true, 'deleted' => true]);
    }

    $stmt = $pdo->prepare('UPDATE profiles SET active = 0 WHERE id = ?');
    $stmt->execute([$id]);
    write_audit_log($pdo, $authUser['id'], 'updated', 'user', $id, $oldRow, ['active' => false]);
    json_response(['ok' => true]);
}

json_error('Method not allowed', 405);

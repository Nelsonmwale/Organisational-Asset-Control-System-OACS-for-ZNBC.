<?php
declare(strict_types=1);

require_once __DIR__ . '/../_bootstrap.php';

$pdo = get_pdo();
$authUser = require_auth($pdo);
$method = $_SERVER['REQUEST_METHOD'];
$id = $_GET['id'] ?? null;

function compute_is_unassigned(PDO $pdo, string $deptId, ?string $section): int {
    $sec = strtolower(trim((string) $section));
    if ($sec === '' || str_contains($sec, 'unassigned')) {
        return 1;
    }
    $stmt = $pdo->prepare('SELECT name FROM departments WHERE id = ? LIMIT 1');
    $stmt->execute([$deptId]);
    $deptName = strtolower(trim((string) ($stmt->fetchColumn() ?: '')));
    if ($deptName === '' || str_contains($deptName, 'unassigned')) {
        return 1;
    }
    return 0;
}

function fetch_employee(PDO $pdo, string $id): ?array {
    $stmt = $pdo->prepare(
        'SELECT e.*,
                d.id AS dept_id, d.name AS dept_name, d.code AS dept_code, d.created_at AS dept_created_at,
                p.role AS profile_role, p.username AS profile_username, p.active AS profile_active
         FROM employees e
         LEFT JOIN departments d ON d.id = e.department_id
         LEFT JOIN profiles p ON p.id = e.profile_id
         WHERE e.id = ?'
    );
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }
    return format_employee($row);
}

function format_employee(array $row): array {
    $dept = null;
    if (!empty($row['dept_id'])) {
        $dept = [
            'id' => $row['dept_id'],
            'name' => $row['dept_name'],
            'code' => $row['dept_code'],
            'created_at' => $row['dept_created_at'],
        ];
    }
    $profileRole = $row['profile_role'] ?? null;
    $profileUsername = $row['profile_username'] ?? null;
    $profileActive = isset($row['profile_active']) ? (bool) $row['profile_active'] : null;

    unset(
        $row['dept_id'], $row['dept_name'], $row['dept_code'], $row['dept_created_at'],
        $row['profile_role'], $row['profile_username'], $row['profile_active']
    );
    $row['active'] = (bool) $row['active'];
    $row['is_unassigned'] = (bool) ($row['is_unassigned'] ?? false);
    if ($dept) {
        $row['department'] = $dept;
    }
    if ($profileRole !== null) {
        $row['profile_role'] = $profileRole;
        $row['profile_username'] = $profileUsername;
        $row['profile_active'] = $profileActive;
    }
    return $row;
}

if ($method === 'GET') {
    if ($id) {
        $emp = fetch_employee($pdo, $id);
        if (!$emp) {
            json_error('Employee not found', 404);
        }
        json_response($emp);
    }

    $deptId = $_GET['department_id'] ?? null;
    $sql = 'SELECT e.*,
                   d.id AS dept_id, d.name AS dept_name, d.code AS dept_code, d.created_at AS dept_created_at,
                   p.role AS profile_role, p.username AS profile_username, p.active AS profile_active
            FROM employees e
            LEFT JOIN departments d ON d.id = e.department_id
            LEFT JOIN profiles p ON p.id = e.profile_id';
    $params = [];
    if ($deptId) {
        $sql .= ' WHERE e.department_id = ?';
        $params[] = $deptId;
    }
    $sql .= ' ORDER BY e.full_name ASC';
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    json_response(array_map('format_employee', $stmt->fetchAll()));
}

if ($method === 'POST') {
    $body = get_json_body();
    $empNo = trim((string) ($body['employee_number'] ?? ''));
    $fullName = trim((string) ($body['full_name'] ?? ''));
    $deptId = trim((string) ($body['department_id'] ?? ''));
    $section = isset($body['section']) ? trim((string) $body['section']) : null;
    $email = isset($body['email']) ? trim((string) $body['email']) : null;
    $profileId = !empty($body['profile_id']) ? (string) $body['profile_id'] : null;

    if ($empNo === '' || $fullName === '' || $deptId === '') {
        json_error('employee_number, full_name, and department_id are required', 400);
    }

    $isUnassigned = compute_is_unassigned($pdo, $deptId, $section);
    $newId = uuid_v4();
    $stmt = $pdo->prepare(
        'INSERT INTO employees (id, employee_number, full_name, department_id, section, email, profile_id, active, is_unassigned)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)'
    );
    $stmt->execute([$newId, $empNo, $fullName, $deptId, $section ?: null, $email ?: null, $profileId, $isUnassigned]);
    $created = fetch_employee($pdo, $newId);
    write_audit_log($pdo, $authUser['id'], 'created', 'employee', $newId, null, $created);
    json_response($created, 201);
}

if ($method === 'PUT') {
    if (!$id) {
        json_error('Employee id is required', 400);
    }
    $oldEmp = fetch_employee($pdo, $id);
    if (!$oldEmp) {
        json_error('Employee not found', 404);
    }
    $body = get_json_body();

    // Promote or change system role for an employee
    if (($body['action'] ?? '') === 'promote') {
        if ($authUser['role'] !== 'admin') {
            json_error('Only administrators can promote employees or assign system roles', 403);
        }
        $targetRole = (string) ($body['role'] ?? 'employee');
        $allowedRoles = ['admin', 'dept_supervisor', 'giving_officer', 'ict_officer', 'employee'];
        if (!in_array($targetRole, $allowedRoles, true)) {
            json_error('Invalid target role', 400);
        }

        $deptId = !empty($body['department_id']) ? (string) $body['department_id'] : $oldEmp['department_id'];
        $section = array_key_exists('section', $body) ? trim((string) $body['section']) : ($oldEmp['section'] ?? null);
        $email = trim((string) ($body['email'] ?? $oldEmp['email'] ?? ''));
        $username = trim((string) ($body['username'] ?? ''));
        $password = (string) ($body['password'] ?? '');

        if ($targetRole === 'employee') {
            // Demote back to borrower-only
            if (!empty($oldEmp['profile_id'])) {
                $pdo->prepare('UPDATE profiles SET role = ?, active = 0 WHERE id = ?')
                    ->execute(['employee', $oldEmp['profile_id']]);
            }
            $isUnassigned = compute_is_unassigned($pdo, $deptId, $section);
            $pdo->prepare('UPDATE employees SET department_id = ?, section = ?, email = ?, is_unassigned = ? WHERE id = ?')
                ->execute([$deptId, $section ?: null, $email ?: null, $isUnassigned, $id]);

            $updatedEmp = fetch_employee($pdo, $id);
            write_audit_log($pdo, $authUser['id'], 'updated', 'employee', $id, $oldEmp, $updatedEmp);
            json_response($updatedEmp);
        }

        if ($username === '' || $email === '') {
            json_error('Username and email are required to grant system access', 400);
        }

        $profileId = $oldEmp['profile_id'] ?? null;
        if ($profileId) {
            $fields = ['username = ?', 'full_name = ?', 'email = ?', 'role = ?', 'department_id = ?', 'active = 1'];
            $params = [$username, $oldEmp['full_name'], $email, $targetRole, $deptId];
            if ($password !== '') {
                $fields[] = 'password_hash = ?';
                $params[] = password_hash($password, PASSWORD_BCRYPT);
            }
            $params[] = $profileId;
            $pdo->prepare('UPDATE profiles SET ' . implode(', ', $fields) . ' WHERE id = ?')->execute($params);
        } else {
            if ($password === '') {
                $password = 'Login01';
            }
            $profileId = uuid_v4();
            $hash = password_hash($password, PASSWORD_BCRYPT);
            $pdo->prepare(
                'INSERT INTO profiles (id, username, full_name, email, password_hash, employee_id, department_id, role, active)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)'
            )->execute([$profileId, $username, $oldEmp['full_name'], $email, $hash, $oldEmp['employee_number'], $deptId, $targetRole]);
        }

        $isUnassigned = compute_is_unassigned($pdo, $deptId, $section);
        $pdo->prepare('UPDATE employees SET profile_id = ?, department_id = ?, section = ?, email = ?, is_unassigned = ? WHERE id = ?')
            ->execute([$profileId, $deptId, $section ?: null, $email, $isUnassigned, $id]);

        $updatedEmp = fetch_employee($pdo, $id);
        write_audit_log($pdo, $authUser['id'], 'updated', 'user', $profileId, ['role' => $oldEmp['profile_role'] ?? 'employee'], ['role' => $targetRole, 'username' => $username, 'department_id' => $deptId]);
        write_audit_log($pdo, $authUser['id'], 'updated', 'employee', $id, $oldEmp, $updatedEmp);
        json_response($updatedEmp);
    }

    $fields = [];
    $params = [];

    foreach (['employee_number', 'full_name', 'department_id', 'section', 'email'] as $col) {
        if (array_key_exists($col, $body)) {
            $fields[] = "`$col` = ?";
            $val = $body[$col];
            $params[] = ($col === 'section' || $col === 'email') && $val === '' ? null : $val;
        }
    }
    if (array_key_exists('profile_id', $body)) {
        $fields[] = '`profile_id` = ?';
        $params[] = !empty($body['profile_id']) ? $body['profile_id'] : null;
    }
    if (array_key_exists('active', $body)) {
        $nextActive = (bool) $body['active'];
        if ($nextActive !== (bool) $oldEmp['active'] && $authUser['role'] !== 'admin') {
            json_error('Only administrators can deactivate or reactivate employees', 403);
        }
        $fields[] = '`active` = ?';
        $params[] = $nextActive ? 1 : 0;
    }

    $nextDeptId = (string) ($body['department_id'] ?? $oldEmp['department_id']);
    $nextSection = array_key_exists('section', $body) ? (string) ($body['section'] ?? '') : (string) ($oldEmp['section'] ?? '');
    $fields[] = '`is_unassigned` = ?';
    $params[] = compute_is_unassigned($pdo, $nextDeptId, $nextSection);

    if ($fields) {
        $params[] = $id;
        $stmt = $pdo->prepare('UPDATE employees SET ' . implode(', ', $fields) . ' WHERE id = ?');
        $stmt->execute($params);
    }

    $emp = fetch_employee($pdo, $id);
    if (!$emp) {
        json_error('Employee not found', 404);
    }
    write_audit_log($pdo, $authUser['id'], 'updated', 'employee', $id, $oldEmp, $emp);
    json_response($emp);
}

if ($method === 'DELETE') {
    if ($authUser['role'] !== 'admin') {
        json_error('Only administrators can delete employees', 403);
    }
    if (!$id) {
        json_error('Employee id is required', 400);
    }

    $existing = fetch_employee($pdo, $id);
    if (!$existing) {
        json_error('Employee not found', 404);
    }

    if (!empty($existing['profile_id']) && $existing['profile_id'] === $authUser['id']) {
        json_error('Cannot delete the employee record linked to your own active administrator account', 409);
    }

    $reqChk = $pdo->prepare('SELECT COUNT(*) FROM asset_requests WHERE employee_id = ?');
    $reqChk->execute([$id]);
    $issChk = $pdo->prepare('SELECT COUNT(*) FROM issuance_records WHERE employee_id = ?');
    $issChk->execute([$id]);

    if ((int) $reqChk->fetchColumn() > 0 || (int) $issChk->fetchColumn() > 0) {
        json_error("Cannot delete {$existing['full_name']}: employee has historical request or issuance records (deactivate instead).", 409);
    }

    try {
        $pdo->beginTransaction();
        $pdo->prepare('DELETE FROM employees WHERE id = ?')->execute([$id]);
        $pdo->commit();
        write_audit_log($pdo, $authUser['id'], 'deleted', 'employee', $id, $existing, null);
        json_response(['deleted' => true, 'id' => $id]);
    } catch (PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_error('Cannot delete employee because it is referenced by existing records (deactivate instead).', 409);
    }
}

json_error('Method not allowed', 405);

import { useState, useEffect } from 'react';
import { UserPlus, Edit2, Key, UserX, UserCheck, Shield, Trash2 } from 'lucide-react';
import { getUsers, createUser, updateUser, deactivateUser, deleteUser } from '../../services/userService';
import { getDepartments, getEmployees } from '../../services/employeeService';
import { useAuth } from '../../context/AuthContext';
import { getRoleLabel } from '../../utils/permissions';
import { DataTable, Modal, SearchBar, Card, type Column } from '../../components/common';
import type { Department, Employee, Profile, UserRole } from '../../types';

const ROLES: { value: UserRole; label: string }[] = [
  { value: 'admin', label: 'System Administrator' },
  { value: 'dept_supervisor', label: 'Department Supervisor' },
  { value: 'giving_officer', label: 'Giving Officer' },
  { value: 'ict_officer', label: 'ICT Officer' },
  { value: 'employee', label: 'Employee (Borrower Only)' },
];

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<Profile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Profile | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    username: '',
    full_name: '',
    email: '',
    password: '',
    role: 'dept_supervisor' as UserRole,
    department_id: '',
    employee_id: '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [u, d, e] = await Promise.all([getUsers(), getDepartments(), getEmployees()]);
      setUsers(u);
      setDepartments(d);
      setEmployees(e);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openCreateModal = () => {
    setEditingUser(null);
    setError('');
    setForm({
      username: '',
      full_name: '',
      email: '',
      password: 'Login01',
      role: 'dept_supervisor',
      department_id: departments[0]?.id ?? '',
      employee_id: '',
    });
    setShowModal(true);
  };

  const openEditModal = (u: Profile) => {
    setEditingUser(u);
    setError('');
    setForm({
      username: u.username ?? '',
      full_name: u.full_name,
      email: u.email,
      password: '',
      role: u.role,
      department_id: u.department_id ?? '',
      employee_id: u.employee_id ?? '',
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (editingUser) {
        const updated = await updateUser(editingUser.id, {
          username: form.username.trim(),
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          role: form.role,
          department_id: form.department_id || null,
          employee_id: form.employee_id.trim() || null,
          ...(form.password ? { password: form.password } : {}),
        });
        setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      } else {
        if (!form.password) {
          setError('Password is required when creating a user');
          setSaving(false);
          return;
        }
        const created = await createUser({
          username: form.username.trim(),
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          password: form.password,
          role: form.role,
          department_id: form.department_id || null,
          employee_id: form.employee_id.trim() || null,
        });
        setUsers((prev) => [...prev, created]);
      }
      setShowModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save user');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (u: Profile) => {
    try {
      if (u.active) {
        await deactivateUser(u.id);
        setUsers((prev) => prev.map((item) => (item.id === u.id ? { ...item, active: false } : item)));
      } else {
        const updated = await updateUser(u.id, { active: true });
        setUsers((prev) => prev.map((item) => (item.id === u.id ? updated : item)));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setError('');
    setSaving(true);
    try {
      await deleteUser(deleteTarget.id);
      setUsers((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete user');
      setDeleteTarget(null);
    } finally {
      setSaving(false);
    }
  };

  const filtered = users.filter((u) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      u.full_name.toLowerCase().includes(q) ||
      (u.username ?? '').toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      getRoleLabel(u.role).toLowerCase().includes(q) ||
      (u.department_name ?? '').toLowerCase().includes(q)
    );
  });

  const columns: Column<Profile>[] = [
    {
      key: 'username',
      label: 'Username',
      render: (r) => <span className="font-mono text-sm font-medium text-blue-700">{r.username || '—'}</span>,
    },
    {
      key: 'full_name',
      label: 'Full Name',
      render: (r) => (
        <div>
          <p className="font-medium text-gray-900">{r.full_name}</p>
          <p className="text-xs text-gray-500">{r.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      label: 'Role',
      render: (r) => (
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
          <Shield className="h-3 w-3" />
          {getRoleLabel(r.role)}
        </span>
      ),
    },
    {
      key: 'department_name',
      label: 'Department',
      render: (r) => <span className="text-sm text-gray-700">{r.department_name || 'All / System'}</span>,
    },
    {
      key: 'active',
      label: 'Status',
      render: (r) => (
        <span
          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
            r.active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
          }`}
        >
          {r.active ? 'Active' : 'Inactive'}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <div className="flex items-center gap-2">
          <button
            onClick={() => openEditModal(r)}
            className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
            title="Edit user or reset password"
          >
            <Edit2 className="h-3.5 w-3.5" /> Edit / <Key className="h-3 w-3" />
          </button>
          {currentUser?.id !== r.id && (
            <>
              <button
                onClick={() => handleToggleActive(r)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                  r.active
                    ? 'border-amber-200 text-amber-700 hover:bg-amber-50'
                    : 'border-green-200 text-green-700 hover:bg-green-50'
                }`}
              >
                {r.active ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                {r.active ? 'Deactivate' : 'Activate'}
              </button>
              <button
                onClick={() => setDeleteTarget(r)}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                title="Permanently delete user"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">User Management</h1>
          <p className="text-sm text-gray-500">
            Create user accounts, assign roles & departments, and manage passwords
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <UserPlus className="h-4 w-4" /> Create User
        </button>
      </div>

      {error && !showModal && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>
      )}

      <Card>
        <div className="mb-4 max-w-sm">
          <SearchBar value={search} onChange={setSearch} placeholder="Search users by name, username, role, department…" />
        </div>
        <DataTable columns={columns} data={filtered} loading={loading} emptyMessage="No users found." />
      </Card>

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editingUser ? `Edit User: ${editingUser.full_name}` : 'Create New User'}
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>
          )}

          {!editingUser && employees.length > 0 && (
            <div className="rounded-lg border border-blue-100 bg-blue-50/60 p-3">
              <label className="block text-xs font-semibold text-blue-900 mb-1">
                Promote from Employee Register (optional)
              </label>
              <select
                value={form.employee_id}
                onChange={(e) => {
                  const empNo = e.target.value;
                  const emp = employees.find((x) => x.employee_number === empNo);
                  if (!emp) {
                    setForm((f) => ({ ...f, employee_id: '' }));
                    return;
                  }
                  const suggestedUser =
                    emp.email && emp.email.includes('@')
                      ? emp.email.split('@')[0].toLowerCase()
                      : emp.full_name.trim().toLowerCase().replace(/\s+/g, '.').replace(/[^a-z0-9.]/g, '');
                  setForm((f) => ({
                    ...f,
                    employee_id: emp.employee_number,
                    full_name: emp.full_name,
                    email: emp.email ?? f.email,
                    username: suggestedUser,
                    department_id: emp.department_id || f.department_id,
                  }));
                }}
                className="w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">— Create standalone user or pick an employee —</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.employee_number}>
                    {emp.full_name} ({emp.employee_number}) — {emp.department?.name ?? 'No Dept'}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Username *</label>
              <input
                required
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                placeholder="e.g. jmwale"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Full Name *</label>
              <input
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                placeholder="e.g. Jane Mwale"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Email *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="jane@oacs.local"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {editingUser ? 'New Password (leave blank to keep)' : 'Password * (default: Login01)'}
              </label>
              <input
                type={editingUser ? 'password' : 'text'}
                required={!editingUser}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder={editingUser ? '••••••••' : 'Login01'}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Role *</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                {ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Department {(form.role === 'dept_supervisor' || form.role === 'giving_officer') ? '(Recommended)' : '(Optional)'}
              </label>
              <select
                value={form.department_id}
                onChange={(e) => setForm({ ...form, department_id: e.target.value })}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">All / No Specific Department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Saving…' : editingUser ? 'Save Changes' : 'Create User'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete User Account"
        size="sm"
        footer={
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleConfirmDelete}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              {saving ? 'Deleting…' : 'Delete User'}
            </button>
          </div>
        }
      >
        <p className="text-sm text-gray-700">
          Are you sure you want to permanently delete <strong>{deleteTarget?.full_name}</strong> (
          <span className="font-mono text-xs">{deleteTarget?.username || deleteTarget?.email}</span>)?
        </p>
        <p className="mt-2 text-xs text-gray-500">
          Their login account will be removed. If they are linked to an employee in the Employee Register, the employee record will remain as a borrower.
        </p>
      </Modal>
    </div>
  );
}

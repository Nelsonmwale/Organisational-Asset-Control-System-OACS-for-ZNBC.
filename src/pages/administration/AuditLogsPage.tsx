import { useState, useEffect } from 'react';
import { getAuditLogs } from '../../services/auditService';
import { formatDateTime } from '../../lib/utils';
import { DataTable, Card, SearchBar, LoadingSpinner, EmptyState, Pagination } from '../../components/common';
import type { Column } from '../../components/common';
import type { AuditLog } from '../../types';

const ENTITY_TYPES = ['user', 'asset', 'asset_request', 'issuance_record', 'return_record', 'maintenance', 'employee', 'department', 'category'];
const ACTIONS = ['login', 'login_failed', 'logout', 'created', 'updated', 'status_changed', 'handover', 'verified', 'approved', 'rejected', 'cancelled', 'issued', 'returned', 'closed', 'deleted'];

const FIELD_LABELS: Record<string, string> = {
  username: 'Username',
  full_name: 'Full Name',
  email: 'Email',
  role: 'Role',
  active: 'Active',
  department: 'Department',
  department_name: 'Department',
  department_id: 'Department',
  owner_department: 'Department',
  owner_department_id: 'Department',
  employee_number: 'Employee Number',
  employee_id: 'Employee',
  asset_tag: 'Asset ID',
  tag_number: 'Tag Number',
  serial_number: 'Serial Number',
  category: 'Category',
  category_id: 'Category',
  manufacturer: 'Manufacturer',
  model: 'Model',
  location: 'Location',
  purchase_date: 'Purchase Date',
  condition: 'Condition',
  status: 'Status',
  verification_status: 'Verification',
  accessories: 'Accessories',
  request_number: 'Request #',
  asset_id: 'Asset',
  purpose: 'Purpose',
  date_required: 'Date Required',
  expected_return_date: 'Expected Return Date',
  cancel_reason: 'Cancellation Reason',
  remarks: 'Remarks',
  given_by: 'Given By',
  ict_decision: 'ICT Decision',
  notes: 'Notes',
  ict_comments: 'ICT Comments',
  outcome: 'Return Outcome',
  asset_status: 'Asset Status',
  details: 'Return Follow-up',
  closed_by: 'Closed By',
  reason: 'Reason',
  issue_description: 'Issue Description',
  resolution: 'Resolution',
  resolved_at: 'Resolved At',
  ip: 'IP Address',
  name: 'Name',
  code: 'Code',
  description: 'Description',
};

const IGNORED_KEYS = new Set([
  'id',
  'created_at',
  'updated_at',
  'password_hash',
  'registered_by',
  'profile_id',
  'source_assessment_id',
]);

function formatFieldLabel(key: string): string {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
}

function formatAuditValue(val: unknown): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'number') return String(val);
  if (typeof val === 'string') {
    if (val === 'dept_supervisor') return 'Department Supervisor';
    if (val === 'giving_officer') return 'Giving Officer';
    if (val === 'ict_officer') return 'ICT Officer';
    if (val === 'admin') return 'System Administrator';
    return val;
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return 'None';
    return val
      .map(item => {
        if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          if (typeof obj.text === 'string') return obj.text;
          if (typeof obj.name === 'string') return obj.name;
          if (typeof obj.label === 'string') return obj.label;
        }
        return String(item);
      })
      .join(', ');
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (typeof obj.name === 'string') return obj.name;
    if (typeof obj.full_name === 'string') return obj.full_name;
    if (typeof obj.asset_tag === 'string') {
      return `${obj.asset_tag}${obj.model ? ` (${obj.manufacturer ?? ''} ${obj.model})`.trim() : ''}`;
    }
    if ('action' in obj || 'issues' in obj || 'followup_notes' in obj) {
      const parts: string[] = [];
      if (obj.action) parts.push(`Action: ${String(obj.action)}`);
      if (Array.isArray(obj.issues) && obj.issues.length > 0) {
        parts.push(`Issues: ${obj.issues.join(', ')}`);
      }
      if (obj.followup_notes) parts.push(`Follow-up: ${String(obj.followup_notes)}`);
      return parts.length > 0 ? parts.join(' | ') : '—';
    }
    return Object.entries(obj)
      .map(([k, v]) => `${formatFieldLabel(k)}: ${formatAuditValue(v)}`)
      .join(', ');
  }
  return String(val);
}

function normalizeAuditObject(raw: Record<string, unknown> | null): Record<string, string> {
  if (!raw) return {};
  const result: Record<string, string> = {};
  const hasDeptName = 'department_name' in raw || 'department' in raw;
  const hasOwnerDept = 'owner_department' in raw;
  const hasCategory = 'category' in raw;

  for (const [key, val] of Object.entries(raw)) {
    if (IGNORED_KEYS.has(key)) continue;
    if (key === 'department_id' && hasDeptName) continue;
    if (key === 'owner_department_id' && hasOwnerDept) continue;
    if (key === 'category_id' && hasCategory) continue;
    result[key] = formatAuditValue(val);
  }
  return result;
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterEntity, setFilterEntity] = useState('');
  const [filterAction, setFilterAction] = useState('');
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<string | null>(null);
  const pageSize = 15;

  useEffect(() => {
    setLoading(true);
    getAuditLogs({ entity_type: filterEntity || undefined, action: filterAction || undefined }).then(l => {
      setLogs(l);
      setLoading(false);
    });
  }, [filterEntity, filterAction]);

  const filtered = logs.filter(l => {
    if (search) {
      const q = search.toLowerCase();
      return (l.user?.full_name ?? '').toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.entity_type.toLowerCase().includes(q) ||
        (l.entity_id ?? '').toLowerCase().includes(q);
    }
    return true;
  });

  const totalPages = Math.ceil(filtered.length / pageSize);
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const columns: Column<AuditLog>[] = [
    { key: 'created_at', label: 'Date / Time', render: l => <span className="text-xs whitespace-nowrap">{formatDateTime(l.created_at)}</span> },
    { key: 'user', label: 'User', render: l => <span className="text-sm">{l.user?.full_name ?? (l.user_id ? l.user_id.slice(0, 12) : (l.new_values?.username as string | undefined) ?? 'System')}</span> },
    {
      key: 'action', label: 'Action', render: l => (
        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium capitalize ${
          l.action.includes('created') || l.action === 'login' ? 'bg-green-100 text-green-800' :
          l.action.includes('approved') || l.action === 'issued' || l.action === 'verified' ? 'bg-blue-100 text-blue-800' :
          l.action.includes('rejected') || l.action.includes('cancelled') || l.action === 'login_failed' || l.action === 'deleted' ? 'bg-red-100 text-red-800' :
          l.action.includes('updated') || l.action === 'status_changed' || l.action === 'handover' ? 'bg-yellow-100 text-yellow-800' :
          l.action === 'returned' || l.action === 'closed' ? 'bg-purple-100 text-purple-800' :
          'bg-gray-100 text-gray-700'
        }`}>{l.action.replace(/_/g, ' ')}</span>
      )
    },
    { key: 'entity_type', label: 'Entity', render: l => <span className="text-xs capitalize">{l.entity_type.replace(/_/g, ' ')}</span> },
    { key: 'entity_id', label: 'ID', render: l => <span className="font-mono text-xs text-gray-500">{l.entity_id ? l.entity_id.slice(0, 12) + '…' : '—'}</span> },
    {
      key: 'diff', label: '', render: l => (
        (l.old_values || l.new_values) ? (
          <button onClick={e => { e.stopPropagation(); setExpanded(expanded === l.id ? null : l.id); }} className="rounded bg-gray-50 px-2 py-0.5 text-xs text-gray-500 hover:bg-gray-100">
            {expanded === l.id ? 'Hide' : 'View diff'}
          </button>
        ) : null
      )
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Audit Logs</h1>
        <p className="text-sm text-gray-500">Insert-only system activity trail</p>
      </div>

      <div className="flex flex-wrap gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <SearchBar value={search} onChange={v => { setSearch(v); setPage(1); }} placeholder="Search user, action, entity…" className="flex-1 min-w-48" />
        <select value={filterEntity} onChange={e => { setFilterEntity(e.target.value); setPage(1); }} className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500">
          <option value="">All Entity Types</option>
          {ENTITY_TYPES.map(e => <option key={e} value={e}>{e.replace(/_/g, ' ')}</option>)}
        </select>
        <select value={filterAction} onChange={e => { setFilterAction(e.target.value); setPage(1); }} className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500">
          <option value="">All Actions</option>
          {ACTIONS.map(a => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>

      <Card>
        {loading ? <div className="flex h-48 items-center justify-center"><LoadingSpinner size="lg" /></div>
          : paged.length === 0 ? <EmptyState title="No audit logs found" />
          : (
            <div>
              <DataTable columns={columns} data={paged} />
              {/* Expanded human-readable diff / details */}
              {paged.filter(l => expanded === l.id).map(l => {
                const beforeMap = normalizeAuditObject(l.old_values);
                const afterMap = normalizeAuditObject(l.new_values);
                const hasBoth = Boolean(l.old_values && l.new_values);
                const allKeys = Array.from(new Set([...Object.keys(beforeMap), ...Object.keys(afterMap)]));
                const changedKeys = hasBoth
                  ? allKeys.filter(k => beforeMap[k] !== afterMap[k])
                  : allKeys;

                return (
                  <div key={l.id + '-diff'} className="border-t border-gray-200 bg-gray-50/80 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-600">
                        {hasBoth ? 'What Changed' : 'Activity Details'} —{' '}
                        <span className="capitalize text-gray-900">
                          {l.action.replace(/_/g, ' ')} {l.entity_type.replace(/_/g, ' ')}
                        </span>
                      </p>
                      <button
                        type="button"
                        onClick={() => setExpanded(null)}
                        className="text-xs text-gray-500 hover:text-gray-800"
                      >
                        Close
                      </button>
                    </div>

                    {hasBoth ? (
                      changedKeys.length === 0 ? (
                        <p className="text-xs text-gray-500 italic">No field changes recorded.</p>
                      ) : (
                        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-gray-100 text-gray-600">
                              <tr>
                                <th className="px-3 py-2 font-semibold w-1/4">Field</th>
                                <th className="px-3 py-2 font-semibold w-[37.5%]">Before</th>
                                <th className="px-3 py-2 font-semibold w-[37.5%]">After</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {changedKeys.map(k => (
                                <tr key={k}>
                                  <td className="px-3 py-2 font-medium text-gray-700">{formatFieldLabel(k)}</td>
                                  <td className="px-3 py-2 text-red-700 bg-red-50/40">{beforeMap[k] ?? '—'}</td>
                                  <td className="px-3 py-2 text-green-700 bg-green-50/40 font-medium">{afterMap[k] ?? '—'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 rounded-lg border border-gray-200 bg-white p-3 text-xs">
                        {allKeys.map(k => (
                          <div key={k} className="rounded-md bg-gray-50 px-3 py-2">
                            <p className="text-[11px] font-medium text-gray-500">{formatFieldLabel(k)}</p>
                            <p className="mt-0.5 font-medium text-gray-900 break-words">
                              {(l.new_values ? afterMap[k] : beforeMap[k]) ?? '—'}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
      </Card>

      {totalPages > 1 && <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} totalItems={filtered.length} pageSize={pageSize} />}
    </div>
  );
}

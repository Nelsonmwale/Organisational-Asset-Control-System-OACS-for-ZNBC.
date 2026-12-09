import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2, CheckSquare, Square } from 'lucide-react';
import { getAssets, getAssetCategories, deleteAsset, bulkDeleteAssets } from '../../services/assetService';
import { getDepartments } from '../../services/employeeService';
import { useAuth } from '../../context/AuthContext';
import { hasPermission } from '../../utils/permissions';
import {
  DataTable, StatusBadge, SearchBar, Pagination, Card, LoadingSpinner, EmptyState, Modal,
} from '../../components/common';
import type { Column } from '../../components/common';
import type { Asset, AssetCategory, Department, AssetStatus } from '../../types';

const STATUS_OPTIONS: AssetStatus[] = [
  'Available','Reserved','Under Assessment','Issued','Return Processing','Maintenance','Under Investigation','Lost','Retired','Pending verification',
];

export default function AssetListPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [categories, setCategories] = useState<AssetCategory[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterDept, setFilterDept] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<{ mode: 'single'; asset: Asset } | { mode: 'bulk'; ids: string[] } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const pageSize = 12;

  const canDelete = user?.role === 'admin' || user?.role === 'ict_officer';

  const loadAssets = async () => {
    setLoading(true);
    const [a, c, d] = await Promise.all([getAssets(), getAssetCategories(), getDepartments()]);
    setAssets(a); setCategories(c); setDepartments(d);
    setLoading(false);
  };

  useEffect(() => {
    loadAssets();
  }, []);

  const filtered = assets.filter((a) => {
    if (filterCategory && a.category_id !== filterCategory) return false;
    if (filterDept && a.owner_department_id !== filterDept) return false;
    if (filterStatus && a.status !== filterStatus) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        a.asset_tag.toLowerCase().includes(q) ||
        (a.tag_number ?? '').toLowerCase().includes(q) ||
        a.serial_number.toLowerCase().includes(q) ||
        a.manufacturer.toLowerCase().includes(q) ||
        a.model.toLowerCase().includes(q) ||
        a.location.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const totalPages = Math.ceil(filtered.length / pageSize);
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const allPageSelected = paged.length > 0 && paged.every((a) => selectedIds.includes(a.id));

  const toggleSelectPage = () => {
    if (allPageSelected) {
      const pageIds = new Set(paged.map((a) => a.id));
      setSelectedIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      const next = new Set(selectedIds);
      paged.forEach((a) => next.add(a.id));
      setSelectedIds(Array.from(next));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      if (deleteTarget.mode === 'single') {
        await deleteAsset(deleteTarget.asset.id);
        setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.asset.id));
        setFeedback({ type: 'success', text: `Deleted ${deleteTarget.asset.asset_tag}.` });
      } else {
        const res = await bulkDeleteAssets(deleteTarget.ids);
        setSelectedIds((prev) => prev.filter((id) => !res.deleted.includes(id)));
        if (res.skipped.length > 0) {
          setFeedback({
            type: 'error',
            text: `Deleted ${res.deleted.length} asset(s). Skipped ${res.skipped.length} (${res.skipped.map((s) => `${s.asset_tag}: ${s.reason}`).join('; ')}).`,
          });
        } else {
          setFeedback({ type: 'success', text: `Deleted ${res.deleted.length} asset(s).` });
        }
      }
      await loadAssets();
      setDeleteTarget(null);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to delete asset(s)' });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const columns: Column<Asset>[] = [
    ...(canDelete
      ? [
          {
            key: 'select',
            label: '',
            render: (a: Asset) => (
              <input
                type="checkbox"
                checked={selectedIds.includes(a.id)}
                onChange={() => toggleSelect(a.id)}
                onClick={(e) => e.stopPropagation()}
                aria-label={`Select ${a.asset_tag}`}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
            ),
          },
        ]
      : []),
    { key: 'asset_tag', label: 'Asset ID', render: (a) => <span className="font-mono text-xs font-semibold text-blue-700">{a.asset_tag}</span> },
    { key: 'tag_number', label: 'Tag #', render: (a) => <span className="font-mono text-xs text-gray-700">{a.tag_number || '—'}</span> },
    { key: 'category', label: 'Category', render: (a) => a.category?.name ?? '—' },
    { key: 'manufacturer', label: 'Manufacturer / Model', render: (a) => <span>{a.manufacturer} <span className="text-gray-400">/</span> {a.model}</span> },
    { key: 'serial_number', label: 'Serial #', render: (a) => <span className="font-mono text-xs">{a.serial_number}</span> },
    { key: 'owner_department', label: 'Department', render: (a) => a.owner_department?.name ?? '—' },
    { key: 'location', label: 'Location', render: (a) => <span className="text-xs">{a.location}</span> },
    { key: 'condition', label: 'Condition', render: (a) => <span className="text-xs">{a.condition}</span> },
    { key: 'status', label: 'Status', render: (a) => <StatusBadge status={a.status} /> },
    ...(canDelete
      ? [
          {
            key: 'actions',
            label: '',
            render: (a: Asset) => (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setDeleteTarget({ mode: 'single', asset: a });
                }}
                title={`Delete ${a.asset_tag}`}
                className="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            ),
          },
        ]
      : []),
  ];

  const canRegister = user ? hasPermission(user.role, 'canRegisterAssets') : false;
  const canViewAllDepts = user ? hasPermission(user.role, 'canViewAllDepartments') : true;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Asset Inventory</h1>
          <p className="text-sm text-gray-500">
            {filtered.length} asset{filtered.length !== 1 ? 's' : ''} found
            {!canViewAllDepts && user?.department_name ? ` • ${user.department_name} Department` : ''}
          </p>
        </div>
        {canRegister && (
          <button onClick={() => navigate('/assets/new')} className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700">
            <Plus className="h-4 w-4" /> Register Asset
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <SearchBar value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search asset ID, tag #, serial, model…" className="flex-1 min-w-48" />
        <select value={filterCategory} onChange={(e) => { setFilterCategory(e.target.value); setPage(1); }} className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500">
          <option value="">All Categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {canViewAllDepts && (
          <select value={filterDept} onChange={(e) => { setFilterDept(e.target.value); setPage(1); }} className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500">
            <option value="">All Departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        )}
        <select value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); setPage(1); }} className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500">
          <option value="">All Statuses</option>
          {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border p-3 text-sm ${
            feedback.type === 'success'
              ? 'border-green-200 bg-green-50 text-green-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {canDelete && paged.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={toggleSelectPage}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-700 hover:text-blue-700"
            >
              {allPageSelected ? <CheckSquare className="h-4 w-4 text-blue-600" /> : <Square className="h-4 w-4 text-gray-400" />}
              {allPageSelected ? 'Deselect Page' : 'Select Page'}
            </button>
            {filtered.length > paged.length && (
              <button
                type="button"
                onClick={() => setSelectedIds(filtered.map((a) => a.id))}
                className="text-xs font-medium text-blue-600 hover:underline"
              >
                Select all {filtered.length} matching
              </button>
            )}
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-xs text-gray-500 hover:text-gray-800"
              >
                Clear ({selectedIds.length})
              </button>
            )}
          </div>
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setDeleteTarget({ mode: 'bulk', ids: selectedIds })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Selected ({selectedIds.length})
            </button>
          )}
        </div>
      )}

      <Card>
        {loading ? (
          <div className="flex h-48 items-center justify-center"><LoadingSpinner size="lg" /></div>
        ) : paged.length === 0 ? (
          <EmptyState title="No assets found" description="Try adjusting your search or filters." />
        ) : (
          <DataTable columns={columns} data={paged} onRowClick={(a) => navigate(`/assets/${a.id}`)} />
        )}
      </Card>

      {totalPages > 1 && (
        <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} totalItems={filtered.length} pageSize={pageSize} />
      )}

      <Modal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title={deleteTarget?.mode === 'bulk' ? `Delete ${deleteTarget.ids.length} Selected Assets` : 'Delete Asset'}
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
              disabled={deleting}
              onClick={handleConfirmDelete}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              {deleting ? 'Deleting…' : 'Confirm Delete'}
            </button>
          </div>
        }
      >
        <p className="text-sm text-gray-700">
          {deleteTarget?.mode === 'single' ? (
            <>
              Are you sure you want to permanently delete <strong>{deleteTarget.asset.asset_tag}</strong> (
              {deleteTarget.asset.manufacturer} {deleteTarget.asset.model})?
            </>
          ) : (
            <>
              Are you sure you want to permanently delete <strong>{deleteTarget?.ids.length}</strong> selected asset(s)?
            </>
          )}
        </p>
        <p className="mt-2 text-xs text-gray-500">
          Assets that have historical requests or issuance records cannot be deleted and will be skipped automatically.
        </p>
      </Modal>
    </div>
  );
}

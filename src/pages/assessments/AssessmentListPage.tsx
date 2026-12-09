import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAssessments } from '../../services/assessmentService';
import { formatDate } from '../../lib/utils';
import { DataTable, StatusBadge, Card, LoadingSpinner, EmptyState, Pagination, SearchBar } from '../../components/common';
import type { Column } from '../../components/common';
import type { Assessment } from '../../types';

export default function AssessmentListPage() {
  const navigate = useNavigate();
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'all' | 'outgoing' | 'return' | 'pending'>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 12;

  useEffect(() => {
    setLoading(true);
    getAssessments({}).then(a => { setAssessments(a); setLoading(false); });
  }, []);

  const filtered = assessments.filter(a => {
    if (tab === 'outgoing' && a.type !== 'outgoing') return false;
    if (tab === 'return' && a.type !== 'return') return false;
    if (tab === 'pending' && a.status !== 'submitted') return false;
    if (search) {
      const q = search.toLowerCase();
      return (a.officer?.full_name ?? '').toLowerCase().includes(q) ||
        (a.request?.request_number ?? '').toLowerCase().includes(q) ||
        (a.request?.asset?.asset_tag ?? '').toLowerCase().includes(q) ||
        (a.request?.asset?.tag_number ?? '').toLowerCase().includes(q);
    }
    return true;
  });

  const totalPages = Math.ceil(filtered.length / pageSize);
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const columns: Column<Assessment>[] = [
    { key: 'id', label: 'Assessment ID', render: a => <span className="font-mono text-xs text-blue-700">{a.id.slice(0,12)}…</span> },
    { key: 'type', label: 'Type', render: a => <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${a.type === 'outgoing' ? 'bg-blue-100 text-blue-800' : 'bg-orange-100 text-orange-800'}`}>{a.type}</span> },
    { key: 'asset', label: 'Asset', render: a => a.request?.asset ? <span className="font-mono text-xs">{a.request.asset.asset_tag}</span> : '—' },
    { key: 'request', label: 'Request #', render: a => <span className="font-mono text-xs">{a.request?.request_number ?? '—'}</span> },
    { key: 'officer', label: 'Officer', render: a => a.officer?.full_name ?? '—' },
    { key: 'recommendation', label: 'Recommendation', render: a => <StatusBadge status={a.recommendation} /> },
    { key: 'status', label: 'Status', render: a => <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${a.status === 'approved' ? 'bg-green-100 text-green-800' : a.status === 'rejected' ? 'bg-red-100 text-red-800' : a.status === 'submitted' ? 'bg-yellow-100 text-yellow-800' : 'bg-gray-100 text-gray-700'}`}>{a.status}</span> },
    { key: 'assessed_at', label: 'Date', render: a => formatDate(a.assessed_at) },
  ];

  const TABS = [
    { key: 'all', label: 'All Assessments' },
    { key: 'outgoing', label: 'Outgoing' },
    { key: 'return', label: 'Return' },
    { key: 'pending', label: 'Awaiting Approval' },
  ] as const;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">ICT Assessments</h1>
        <p className="text-sm text-gray-500">{filtered.length} assessment{filtered.length !== 1 ? 's' : ''}</p>
      </div>

      <div className="border-b border-gray-200">
        <nav className="flex gap-1">
          {TABS.map(t => (
            <button key={t.key} onClick={() => { setTab(t.key); setPage(1); }} className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${tab === t.key ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      <div className="flex gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <SearchBar value={search} onChange={v => { setSearch(v); setPage(1); }} placeholder="Search officer, request #, asset tag…" className="flex-1" />
      </div>

      <Card>
        {loading ? <div className="flex h-48 items-center justify-center"><LoadingSpinner size="lg" /></div>
          : paged.length === 0 ? <EmptyState title="No assessments found" description="No assessments match your current filter." />
          : <DataTable columns={columns} data={paged} onRowClick={a => navigate(`/assessments/${a.id}`)} />}
      </Card>

      {totalPages > 1 && <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} totalItems={filtered.length} pageSize={pageSize} />}
    </div>
  );
}

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Package, CheckCircle, ArrowLeftRight, Wrench, FileText,
  Clock, AlertTriangle, Users, Plus, Eye
} from 'lucide-react';
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis,
  Tooltip, ResponsiveContainer
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { getRoleLabel } from '../../utils/permissions';
import { formatDate } from '../../lib/utils';
import { StatusBadge, Card, LoadingSpinner, DataTable } from '../../components/common';
import type { Column } from '../../components/common';
import StatCard from './StatCard';
import { getAssetsByStatus, getAssetsByDepartment, getAssets } from '../../services/assetService';
import { getRequests } from '../../services/requestService';
import { getActiveIssuances } from '../../services/issuanceService';
import { getMaintenanceRecords } from '../../services/maintenanceService';
import type { AssetRequest, IssuanceRecord } from '../../types';

const COLORS = ['#00529b', '#109040', '#c8102e', '#f59e0b', '#0ea5e9', '#6366f1', '#0d9488'];

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalAssets: 0, available: 0, issued: 0, maintenance: 0,
    pendingRequests: 0, overdue: 0, pendingApprovals: 0, pendingVerifications: 0, maintenanceOpen: 0,
    activeIssuancesCount: 0,
  });
  const [assetsByStatus, setAssetsByStatus] = useState<{ name: string; count: number }[]>([]);
  const [assetsByDept, setAssetsByDept] = useState<{ name: string; count: number }[]>([]);
  const [allRequests, setAllRequests] = useState<AssetRequest[]>([]);
  const [activeIssuances, setActiveIssuances] = useState<IssuanceRecord[]>([]);

  useEffect(() => {
    if (!user) return;
    async function load() {
      setLoading(true);
      try {
        const [assets, byStatus, byDept, requests, issuances, maintenance] =
          await Promise.all([
            getAssets(),
            getAssetsByStatus(),
            getAssetsByDepartment(),
            getRequests(),
            getActiveIssuances(),
            getMaintenanceRecords({ status: 'Open' }),
          ]);
        const now = new Date();
        const overdue = issuances.filter(
          (i) => i.request?.expected_return_date && new Date(i.request.expected_return_date) < now
        ).length;
        const pendingVerifications = assets.filter((a) => a.verification_status === 'pending').length;
        const awaitingIctActions = requests.filter((r) =>
          ['Awaiting ICT Confirmation', 'Return Processing', 'Awaiting ICT', 'Submitted'].includes(r.status)
        ).length;
        const terminalStatuses = ['Done', 'Completed', 'Cancelled', 'ICT Denied', 'Rejected', 'Expired'];
        setStats({
          totalAssets: assets.length,
          available: assets.filter((a) => a.status === 'Available').length,
          issued: assets.filter((a) => a.status === 'Issued').length,
          maintenance: assets.filter((a) => a.status === 'Maintenance').length,
          pendingRequests: requests.filter((r) => !terminalStatuses.includes(r.status)).length,
          overdue,
          pendingApprovals: awaitingIctActions + pendingVerifications,
          pendingVerifications,
          maintenanceOpen: maintenance.length,
          activeIssuancesCount: issuances.length,
        });
        setAssetsByStatus(byStatus);
        setAssetsByDept(byDept);
        setAllRequests(requests);
        setActiveIssuances(issuances.slice(0, 5));
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [user]);

  if (!user) return null;
  if (loading) return <div className="flex h-64 items-center justify-center"><LoadingSpinner size="lg" /></div>;

  const requestCols: Column<AssetRequest>[] = [
    { key: 'request_number', label: 'Request #', render: (r) => <span className="font-mono text-xs text-blue-700">{r.request_number}</span> },
    { key: 'employee', label: 'Employee', render: (r) => r.employee?.full_name ?? '—' },
    { key: 'asset', label: 'Asset', render: (r) => r.asset ? `${r.asset.asset_tag} – ${r.asset.model}` : '—' },
    { key: 'date_required', label: 'Date Required', render: (r) => formatDate(r.date_required) },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
  ];

  const issuanceCols: Column<IssuanceRecord>[] = [
    { key: 'asset', label: 'Asset', render: (r) => r.asset ? `${r.asset.asset_tag}` : '—' },
    { key: 'employee', label: 'Employee', render: (r) => r.employee?.full_name ?? '—' },
    { key: 'issued_at', label: 'Issued', render: (r) => formatDate(r.issued_at) },
    {
      key: 'return', label: 'Return Due', render: (r) => {
        if (!r.request?.expected_return_date) return '—';
        const due = new Date(r.request.expected_return_date);
        const isOverdue = due < new Date();
        return <span className={isOverdue ? 'text-red-600 font-semibold' : ''}>{formatDate(due)}{isOverdue ? ' ⚠' : ''}</span>;
      }
    },
  ];

  /* ── Admin ── */
  if (user.role === 'admin') return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">System Dashboard</h1>
          <p className="text-sm text-gray-500 mt-0.5">Welcome back, {user.full_name} · {getRoleLabel(user.role)}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => navigate('/requests')} className="flex items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-sm font-medium text-orange-700 hover:bg-orange-100">
            <Clock className="h-4 w-4" /> Pending Actions ({stats.pendingApprovals})
          </button>
          <button onClick={() => navigate('/assets/new')} className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700">
            <Plus className="h-4 w-4" /> Register Asset
          </button>
          <button onClick={() => navigate('/users')} className="flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
            <Users className="h-4 w-4" /> Manage Users
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard title="Total Assets" value={stats.totalAssets} icon={<Package />} color="blue" />
        <StatCard title="Available" value={stats.available} icon={<CheckCircle />} color="green" />
        <StatCard title="Issued" value={stats.issued} icon={<ArrowLeftRight />} color="purple" />
        <StatCard title="Maintenance" value={stats.maintenance} icon={<Wrench />} color="red" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Assets by Status">
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie data={assetsByStatus} dataKey="count" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`} labelLine={false}>
                {assetsByStatus.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </Card>
        <Card title="Assets by Department">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={assetsByDept} margin={{ top: 5, right: 10, left: -20, bottom: 40 }}>
              <XAxis dataKey="name" tick={{ fontSize: 11 }} angle={-30} textAnchor="end" />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#00529b" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Recent Requests" action={<button onClick={() => navigate('/requests')} className="text-xs text-blue-600 hover:underline">View all</button>}>
          <DataTable columns={requestCols} data={allRequests.slice(0, 5)} onRowClick={(r) => navigate(`/requests/${r.id}`)} emptyMessage="No recent requests" />
        </Card>
        <Card title="Active Issuances" action={<button onClick={() => navigate('/issuance')} className="text-xs text-blue-600 hover:underline">View all</button>}>
          <DataTable columns={issuanceCols} data={activeIssuances} onRowClick={(r) => navigate(`/issuance/${r.id}`)} emptyMessage="No active issuances" />
        </Card>
      </div>
    </div>
  );

  /* ── Dept Supervisor ── */
  if (user.role === 'dept_supervisor') {
    const myRequests = allRequests.filter(r => r.supervisor_id === user.id);
    const myActiveRequests = myRequests.filter(r => !['Done', 'Completed', 'Cancelled', 'ICT Denied', 'Rejected', 'Expired'].includes(r.status));
    const myOverdue = myRequests.filter(
      r => ['ICT Approved', 'Issued'].includes(r.status) && r.expected_return_date && new Date(r.expected_return_date) < new Date()
    );
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Department Dashboard</h1>
            <p className="text-sm text-gray-500 mt-0.5">Welcome, {user.full_name}{user.department_name ? ` · ${user.department_name}` : ''}</p>
          </div>
          <button onClick={() => navigate('/requests/new')} className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700">
            <Plus className="h-4 w-4" /> New Request
          </button>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard title="My Active Requests" value={myActiveRequests.length} icon={<FileText />} color="blue" />
          <StatCard title="Issued to Dept" value={stats.issued} icon={<ArrowLeftRight />} color="purple" />
          <StatCard title="Overdue" value={myOverdue.length} icon={<AlertTriangle />} color="red" />
          <StatCard title="Dept Assets" value={stats.totalAssets} icon={<Package />} color="cyan" />
        </div>
        <Card title="Recent Requests" action={<button onClick={() => navigate('/requests')} className="text-xs text-blue-600 hover:underline">View all</button>}>
          <DataTable columns={requestCols} data={myRequests.slice(0, 5)} onRowClick={(r) => navigate(`/requests/${r.id}`)} emptyMessage="No requests yet. Create your first request." />
        </Card>
      </div>
    );
  }

  /* ── ICT Officer ── */
  if (user.role === 'ict_officer') {
    const ictActionable = allRequests.filter(r =>
      ['Awaiting ICT Confirmation', 'Return Processing', 'ICT Approved', 'Issued', 'Awaiting ICT'].includes(r.status)
    );
    const awaitingIctCheck = allRequests.filter(r =>
      ['Awaiting ICT Confirmation', 'Return Processing', 'Awaiting ICT', 'Submitted'].includes(r.status)
    );
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-gray-900">ICT Officer Dashboard</h1>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard title="Awaiting ICT Check" value={awaitingIctCheck.length} icon={<FileText />} color="blue" />
          <StatCard title="Pending Verifications" value={stats.pendingVerifications} icon={<Clock />} color="orange" />
          <StatCard title="Active Issuances" value={stats.activeIssuancesCount} icon={<ArrowLeftRight />} color="purple" />
          <StatCard title="Maintenance Open" value={stats.maintenanceOpen} icon={<Wrench />} color="red" />
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Awaiting ICT Confirmation / Return Check" action={<button onClick={() => navigate('/requests')} className="text-xs text-blue-600 hover:underline">View all</button>}>
            <DataTable columns={requestCols} data={ictActionable.slice(0, 5)} onRowClick={(r) => navigate(`/requests/${r.id}`)} emptyMessage="No pending requests" />
          </Card>
          <Card title="Active Issuances" action={<button onClick={() => navigate('/issuance')} className="text-xs text-blue-600 hover:underline">View all</button>}>
            <DataTable columns={issuanceCols} data={activeIssuances} onRowClick={(r) => navigate(`/issuance/${r.id}`)} emptyMessage="No active issuances" />
          </Card>
        </div>
      </div>
    );
  }

  /* ── Giving Officer ── */
  const awaitingHandover = allRequests.filter(r => r.status === 'Awaiting Giving Officer' || r.status === 'Submitted');
  const awaitingICTConfirm = allRequests.filter(r => r.status === 'Awaiting ICT Confirmation');
  const readyToClose = allRequests.filter(r => r.status === 'ICT Return Cleared' || r.status === 'ICT Return Flagged');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Giving Officer Dashboard</h1>
          <p className="text-sm text-gray-500 mt-0.5">Welcome, {user.full_name} · Hand over equipment, view ICT decisions & close returns</p>
        </div>
        <button onClick={() => navigate('/requests')} className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700">
          <Eye className="h-4 w-4" /> View All Requests
        </button>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard title="Awaiting Handover" value={awaitingHandover.length} icon={<Package />} color="blue" />
        <StatCard title="Awaiting ICT Check" value={awaitingICTConfirm.length} icon={<Clock />} color="orange" />
        <StatCard title="Ready to Close" value={readyToClose.length} icon={<CheckCircle />} color="green" />
        <StatCard title="Active Issuances" value={stats.activeIssuancesCount} icon={<ArrowLeftRight />} color="purple" />
      </div>
      <Card title="Requests & ICT Outcomes" action={<button onClick={() => navigate('/requests')} className="text-xs text-blue-600 hover:underline">View all</button>}>
        <DataTable columns={requestCols} data={allRequests.slice(0, 5)} onRowClick={(r) => navigate(`/requests/${r.id}`)} emptyMessage="No requests assigned yet." />
      </Card>
    </div>
  );
}

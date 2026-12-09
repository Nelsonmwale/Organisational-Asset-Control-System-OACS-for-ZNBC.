import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Edit, CheckCircle, AlertTriangle, Wrench, CalendarClock, ClipboardCheck, Trash2 } from 'lucide-react';
import { getAssetById, getAssetHistory, verifyAsset, deleteAsset } from '../../services/assetService';
import { getAssessments } from '../../services/assessmentService';
import { getMaintenanceRecords } from '../../services/maintenanceService';
import { useAuth } from '../../context/AuthContext';
import { hasPermission } from '../../utils/permissions';
import { formatDate, formatDateTime } from '../../lib/utils';
import { StatusBadge, Card, LoadingSpinner, EmptyState, Modal, DataTable } from '../../components/common';
import MaintenanceActionModal from '../../components/maintenance/MaintenanceActionModal';
import PreventativeProofModal from '../../components/maintenance/PreventativeProofModal';
import type { Column } from '../../components/common';
import type { Asset, CustodyEvent, Assessment, MaintenanceRecord } from '../../types';

export default function AssetDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [asset, setAsset] = useState<Asset | null>(null);
  const [history, setHistory] = useState<CustodyEvent[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [maintenance, setMaintenance] = useState<MaintenanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'details'|'history'|'assessments'|'maintenance'>('details');
  const [verifying, setVerifying] = useState(false);
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [showMaintModal, setShowMaintModal] = useState(false);
  const [proofRecord, setProofRecord] = useState<MaintenanceRecord | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const reloadAssetData = async () => {
    if (!id) return;
    setLoading(true);
    const [a, h, asmts, maint] = await Promise.all([
      getAssetById(id),
      getAssetHistory(id),
      getAssessments({}),
      getMaintenanceRecords({ asset_id: id }),
    ]);
    setAsset(a);
    setHistory(h);
    setAssessments(asmts.filter(as => as.request?.asset_id === id));
    setMaintenance(maint);
    setLoading(false);
  };

  useEffect(() => {
    reloadAssetData();
  }, [id]);

  const canVerify = user ? (hasPermission(user.role, 'canVerifyAssets') && asset?.verification_status === 'pending') : false;
  const canEdit = user ? hasPermission(user.role, 'canRegisterAssets') : false;
  const canDelete = user?.role === 'admin' || user?.role === 'ict_officer';
  const canFlagMaintenance = user
    ? (hasPermission(user.role, 'canFlagMaintenance') && asset?.status !== 'Maintenance' && asset?.status !== 'Lost' && asset?.status !== 'Retired')
    : false;

  const handleDeleteAsset = async () => {
    if (!id) return;
    setDeleteError('');
    setDeleting(true);
    try {
      await deleteAsset(id);
      navigate('/assets');
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete asset');
      setDeleting(false);
    }
  };

  const handleVerify = async () => {
    if (!id) return;
    setVerifying(true);
    const updated = await verifyAsset(id, 'verified');
    setAsset(updated);
    setShowVerifyModal(false);
    setVerifying(false);
  };

  const latestPreventative = maintenance.find(m => m.maintenance_type === 'preventative');

  const historyCols: Column<CustodyEvent>[] = [
    { key: 'occurred_at', label: 'Date/Time', render: (e) => formatDateTime(e.occurred_at) },
    { key: 'event_type', label: 'Event', render: (e) => <span className="font-medium">{e.event_type}</span> },
    { key: 'from_party', label: 'From', render: (e) => e.from_party ?? '—' },
    { key: 'to_party', label: 'To', render: (e) => e.to_party ?? '—' },
    { key: 'recorded_by', label: 'Recorded By', render: (e) => e.recorded_by },
  ];

  const asmtCols: Column<Assessment>[] = [
    { key: 'assessed_at', label: 'Date', render: (a) => formatDate(a.assessed_at) },
    { key: 'type', label: 'Type', render: (a) => <StatusBadge status={a.type === 'outgoing' ? 'Reserved' : 'Return Processing'} /> },
    { key: 'officer', label: 'Officer', render: (a) => a.officer?.full_name ?? '—' },
    { key: 'recommendation', label: 'Recommendation', render: (a) => <StatusBadge status={a.recommendation} /> },
    { key: 'status', label: 'Status', render: (a) => <span className="text-xs capitalize">{a.status}</span> },
  ];

  const maintCols: Column<MaintenanceRecord>[] = [
    { key: 'created_at', label: 'Date', render: (m) => formatDate(m.created_at) },
    {
      key: 'maintenance_type',
      label: 'Type',
      render: (m) => (
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
            m.maintenance_type === 'preventative'
              ? 'bg-blue-100 text-blue-800'
              : 'bg-orange-100 text-orange-800'
          }`}
        >
          {m.maintenance_type === 'preventative' ? 'Preventative' : 'General'}
        </span>
      ),
    },
    { key: 'issue_description', label: 'Issue / Summary', render: (m) => <span className="text-sm">{m.issue_description}</span> },
    { key: 'status', label: 'Status', render: (m) => <StatusBadge status={m.status} /> },
    {
      key: 'next_maintenance_date',
      label: 'Next 6-Mo Due',
      render: (m) => (m.next_maintenance_date ? formatDate(m.next_maintenance_date) : '—'),
    },
    {
      key: 'resolution',
      label: 'Proof / Resolution',
      render: (m) =>
        m.preventative_form ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setProofRecord(m);
            }}
            className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            View Proof ({m.preventative_form.checklist.filter(i => i.checked).length}/{m.preventative_form.checklist.length} Ticked)
          </button>
        ) : (
          <span className="text-xs text-gray-600">{m.resolution ?? '—'}</span>
        ),
    },
  ];

  if (loading) return <div className="flex h-64 items-center justify-center"><LoadingSpinner size="lg" /></div>;
  if (!asset) return <EmptyState title="Asset not found" description="This asset does not exist or has been removed." action={<button onClick={() => navigate('/assets')} className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm text-white">Back to Inventory</button>} />;

  const TABS = ['details','history','assessments','maintenance'] as const;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/assets')} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><ArrowLeft className="h-5 w-5" /></button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-gray-900">{asset.asset_tag}</h1>
              <StatusBadge status={asset.status} />
              {asset.verification_status === 'pending' && (
                <span className="rounded-full bg-yellow-100 px-2 py-0.5 text-xs font-medium text-yellow-800">Pending Verification</span>
              )}
            </div>
            <p className="text-sm text-gray-500">{asset.manufacturer} {asset.model} · {asset.category?.name}{asset.tag_number ? ` · Tag # ${asset.tag_number}` : ''}</p>
          </div>
        </div>
        <div className="flex gap-2">
          {canVerify && (
            <button onClick={() => setShowVerifyModal(true)} className="flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-2 text-sm font-medium text-white hover:bg-green-700">
              <CheckCircle className="h-4 w-4" /> Verify Asset
            </button>
          )}
          {canFlagMaintenance && (
            <button onClick={() => setShowMaintModal(true)} className="flex items-center gap-1.5 rounded-lg bg-orange-600 px-3 py-2 text-sm font-medium text-white hover:bg-orange-700">
              <Wrench className="h-4 w-4" /> Put Under Maintenance
            </button>
          )}
          {canEdit && (
            <button onClick={() => navigate(`/assets/${id}/edit`)} className="flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
              <Edit className="h-4 w-4" /> Edit
            </button>
          )}
          {canDelete && (
            <button onClick={() => { setDeleteError(''); setShowDeleteModal(true); }} className="flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-sm text-red-600 hover:bg-red-50">
              <Trash2 className="h-4 w-4" /> Delete
            </button>
          )}
        </div>
      </div>

      {/* Verification Banner */}
      {asset.verification_status === 'pending' && (
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4 flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-yellow-600 shrink-0" />
          <div>
            <p className="text-sm font-medium text-yellow-800">Asset Pending ICT Verification</p>
            <p className="text-xs text-yellow-700">This asset was registered by a department supervisor and must be verified by an ICT officer before it becomes available.</p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="flex gap-1">
          {TABS.map((tab) => (
            <button key={tab} onClick={() => setActiveTab(tab)} className={`px-4 py-2.5 text-sm font-medium capitalize border-b-2 transition-colors ${activeTab === tab ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
              {tab}
            </button>
          ))}
        </nav>
      </div>

      {/* Details Tab */}
      {activeTab === 'details' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Asset Information">
            <dl className="space-y-3 text-sm">
              {[
                ['Asset ID', asset.asset_tag],
                ['Tag Number', asset.tag_number || '—'],
                ['Category', asset.category?.name],
                ['Manufacturer', asset.manufacturer],
                ['Model', asset.model],
                ['Serial Number', asset.serial_number],
                ['Owner Department', asset.owner_department?.name],
                ['Location', asset.location],
                ['Purchase Date', asset.purchase_date ? formatDate(asset.purchase_date) : '—'],
                ['Condition', asset.condition],
                ['Verification', asset.verification_status],
                ['Registered', formatDate(asset.created_at)],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between border-b border-gray-100 pb-2 last:border-0">
                  <dt className="text-gray-500">{label}</dt>
                  <dd className="font-medium text-gray-900 text-right max-w-56">{value ?? '—'}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card title="Standard Accessories">
            {asset.accessories && asset.accessories.length > 0 ? (
              <ul className="space-y-2">
                {asset.accessories.map((acc) => (
                  <li key={acc.id} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm">
                    <span>{acc.name}</span>
                    {acc.required && <span className="text-xs text-red-600 font-medium">Required</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-400">No accessories listed.</p>
            )}
          </Card>
        </div>
      )}

      {/* History Tab */}
      {activeTab === 'history' && (
        <Card title="Custody History">
          {history.length === 0 ? (
            <EmptyState title="No history yet" description="Custody events will appear here." />
          ) : (
            <DataTable columns={historyCols} data={history} />
          )}
        </Card>
      )}

      {/* Assessments Tab */}
      {activeTab === 'assessments' && (
        <Card title="Assessment Records">
          {assessments.length === 0 ? (
            <EmptyState title="No assessments yet" description="Assessments will appear here when conducted." />
          ) : (
            <DataTable columns={asmtCols} data={assessments} onRowClick={(a) => navigate(`/assessments/${a.id}`)} />
          )}
        </Card>
      )}

      {/* Maintenance Tab */}
      {activeTab === 'maintenance' && (
        <div className="space-y-4">
          {latestPreventative?.next_maintenance_date && (
            <div
              className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                new Date(latestPreventative.next_maintenance_date) <= new Date()
                  ? 'border-red-200 bg-red-50 text-red-900'
                  : 'border-blue-200 bg-blue-50 text-blue-900'
              }`}
            >
              <div className="flex items-center gap-2.5 text-sm">
                <CalendarClock className="h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold">
                    {new Date(latestPreventative.next_maintenance_date) <= new Date()
                      ? '6-Month Preventative Maintenance Due'
                      : 'Next Scheduled Preventative Maintenance (6-Month Cycle)'}
                  </p>
                  <p className="text-xs opacity-80">
                    Due Date: <strong>{formatDate(latestPreventative.next_maintenance_date)}</strong> · Last completed on {formatDate(latestPreventative.created_at)}
                  </p>
                </div>
              </div>
              {latestPreventative.preventative_form && (
                <button
                  type="button"
                  onClick={() => setProofRecord(latestPreventative)}
                  className="rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-blue-700 border border-blue-200 hover:bg-blue-100"
                >
                  View Latest Checklist Proof
                </button>
              )}
            </div>
          )}

          <Card title="Maintenance Records">
            {maintenance.length === 0 ? (
              <EmptyState title="No maintenance records" description="Maintenance records will appear here." />
            ) : (
              <DataTable columns={maintCols} data={maintenance} />
            )}
          </Card>
        </div>
      )}

      {/* Verify Modal */}
      <Modal isOpen={showVerifyModal} onClose={() => setShowVerifyModal(false)} title="Verify Asset" size="sm"
        footer={
          <div className="flex gap-2 justify-end">
            <button onClick={() => setShowVerifyModal(false)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
            <button onClick={handleVerify} disabled={verifying} className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50">
              {verifying ? 'Verifying…' : 'Confirm Verification'}
            </button>
          </div>
        }>
        <p className="text-sm text-gray-600">Confirm that asset <strong>{asset.asset_tag}</strong> ({asset.manufacturer} {asset.model}) has been physically inspected and all details are correct. The asset status will change to <strong>Available</strong>.</p>
      </Modal>

      {/* Put Under Maintenance Modal (General + Preventative Form) */}
      <MaintenanceActionModal
        isOpen={showMaintModal}
        onClose={() => setShowMaintModal(false)}
        onSaved={reloadAssetData}
        asset={asset}
        performedBy={user?.full_name ?? ''}
        lastPreventativeDate={latestPreventative?.created_at}
      />

      {/* Preventative Maintenance Proof Modal */}
      <PreventativeProofModal
        record={proofRecord}
        onClose={() => setProofRecord(null)}
      />

      {/* Delete Asset Modal */}
      <Modal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title="Delete Asset"
        size="sm"
        footer={
          <div className="flex gap-2 justify-end">
            <button onClick={() => setShowDeleteModal(false)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
            <button onClick={handleDeleteAsset} disabled={deleting} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50">
              {deleting ? 'Deleting…' : 'Confirm Delete'}
            </button>
          </div>
        }
      >
        <div className="space-y-2">
          {deleteError && (
            <p className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">{deleteError}</p>
          )}
          <p className="text-sm text-gray-700">
            Are you sure you want to permanently delete <strong>{asset.asset_tag}</strong> ({asset.manufacturer} {asset.model})?
          </p>
        </div>
      </Modal>
    </div>
  );
}

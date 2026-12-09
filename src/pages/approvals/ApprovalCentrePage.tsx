import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, CheckCircle, XCircle, MessageSquare, AlertTriangle } from 'lucide-react';
import { getAssessments, approveAssessment } from '../../services/assessmentService';
import { useAuth } from '../../context/AuthContext';
import { formatDateTime } from '../../lib/utils';
import { StatusBadge, Card, LoadingSpinner, EmptyState, Modal } from '../../components/common';
import StatCard from '../dashboard/StatCard';
import type { Assessment } from '../../types';

export default function ApprovalCentrePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'pending' | 'approved' | 'rejected' | 'correction'>('pending');
  const [actionModal, setActionModal] = useState<{ assessment: Assessment; type: 'approve' | 'reject' | 'correction' } | null>(null);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const reload = async () => {
    setLoading(true);
    const all = await getAssessments({});
    setAssessments(all);
    setLoading(false);
  };

  useEffect(() => { reload(); }, []);

  const pending = assessments.filter(a => a.status === 'submitted');
  const approved = assessments.filter(a => a.status === 'approved');
  const rejected = assessments.filter(a => a.status === 'rejected');
  const corrections = assessments.filter(a => a.status === 'correction_requested');

  const displayedList = tab === 'pending' ? pending : tab === 'approved' ? approved : tab === 'rejected' ? rejected : corrections;

  const handleAction = async () => {
    if (!actionModal || !user) return;
    const { assessment, type } = actionModal;
    if ((type === 'reject' || type === 'correction') && !comment.trim()) return;
    setSubmitting(true);
    await approveAssessment(
      assessment.id, user.id,
      type === 'approve' ? 'Approved' : type === 'reject' ? 'Rejected' : 'Correction Requested',
      comment || undefined
    );
    await reload();
    setActionModal(null);
    setComment('');
    setSubmitting(false);
  };

  const isOwnAssessment = (a: Assessment) => a.officer_id === user?.id;
  const cannotApproveOutgoing = (a: Assessment) => a.type === 'outgoing' && (a.recommendation === 'Fail' || a.recommendation === 'Requires further investigation');

  const TABS = [
    { key: 'pending' as const, label: `Pending (${pending.length})` },
    { key: 'approved' as const, label: `Approved (${approved.length})` },
    { key: 'rejected' as const, label: `Rejected (${rejected.length})` },
    { key: 'correction' as const, label: `Corrections (${corrections.length})` },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Approval Centre</h1>
        <p className="text-sm text-gray-500">Review and act on ICT assessment submissions</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard title="Pending" value={pending.length} icon={<Clock />} color="orange" />
        <StatCard title="Approved" value={approved.length} icon={<CheckCircle />} color="green" />
        <StatCard title="Rejected" value={rejected.length} icon={<XCircle />} color="red" />
        <StatCard title="Corrections" value={corrections.length} icon={<MessageSquare />} color="cyan" />
      </div>

      <div className="border-b border-gray-200">
        <nav className="flex gap-1">
          {TABS.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)} className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${tab === t.key ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      {loading ? (
        <div className="flex h-48 items-center justify-center"><LoadingSpinner size="lg" /></div>
      ) : displayedList.length === 0 ? (
        <EmptyState title={`No ${tab} assessments`} description="Nothing requires action here." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {displayedList.map(assessment => {
            const sodBlocked = isOwnAssessment(assessment);
            const issuanceBlocked = cannotApproveOutgoing(assessment);
            return (
              <Card key={assessment.id}>
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${assessment.type === 'outgoing' ? 'bg-blue-100 text-blue-800' : 'bg-orange-100 text-orange-800'}`}>{assessment.type}</span>
                        <StatusBadge status={assessment.recommendation} />
                      </div>
                      <p className="mt-1 text-sm font-medium text-gray-900">{assessment.request?.asset?.asset_tag}{assessment.request?.asset?.tag_number ? ` (${assessment.request.asset.tag_number})` : ''} – {assessment.request?.asset?.model ?? '—'}</p>
                      <p className="text-xs text-gray-500">Request: {assessment.request?.request_number}</p>
                      <p className="text-xs text-gray-500">Officer: {assessment.officer?.full_name}</p>
                      <p className="text-xs text-gray-400">{formatDateTime(assessment.assessed_at)}</p>
                    </div>
                  </div>

                  {sodBlocked && (
                    <div className="rounded-md bg-red-50 border border-red-200 px-2 py-1.5 flex items-center gap-1.5 text-xs text-red-700">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> SoD: You conducted this assessment — you cannot approve it.
                    </div>
                  )}
                  {issuanceBlocked && !sodBlocked && (
                    <div className="rounded-md bg-orange-50 border border-orange-200 px-2 py-1.5 flex items-center gap-1.5 text-xs text-orange-700">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {assessment.recommendation} — cannot approve for issuance.
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => navigate(`/assessments/${assessment.id}`)} className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs text-gray-700 hover:bg-gray-50">View Full</button>
                    {!sodBlocked && tab === 'pending' && (
                      <>
                        {!issuanceBlocked && (
                          <button onClick={() => { setActionModal({ assessment, type: 'approve' }); setComment(''); }} className="rounded-lg bg-green-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-green-700">
                            ✓ Approve
                          </button>
                        )}
                        <button onClick={() => { setActionModal({ assessment, type: 'correction' }); setComment(''); }} className="rounded-lg bg-orange-500 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-orange-600">
                          ↩ Correction
                        </button>
                        <button onClick={() => { setActionModal({ assessment, type: 'reject' }); setComment(''); }} className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700">
                          ✕ Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {actionModal && (
        <Modal isOpen={true} onClose={() => { setActionModal(null); setComment(''); }}
          title={actionModal.type === 'approve' ? 'Approve Assessment' : actionModal.type === 'reject' ? 'Reject Assessment' : 'Request Correction'}
          footer={
            <div className="flex gap-2 justify-end">
              <button onClick={() => { setActionModal(null); setComment(''); }} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700">Cancel</button>
              <button disabled={submitting || (actionModal.type !== 'approve' && !comment.trim())} onClick={handleAction}
                className={`rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-50 ${actionModal.type === 'approve' ? 'bg-green-600 hover:bg-green-700' : actionModal.type === 'reject' ? 'bg-red-600 hover:bg-red-700' : 'bg-orange-500 hover:bg-orange-600'}`}>
                {submitting ? 'Saving…' : 'Confirm'}
              </button>
            </div>
          }>
          <div className="space-y-3">
            <p className="text-sm text-gray-700">Asset: <strong>{actionModal.assessment.request?.asset?.asset_tag} – {actionModal.assessment.request?.asset?.model}</strong></p>
            {actionModal.type === 'approve' ? (
              <p className="text-sm text-gray-600">Confirm approval. The department supervisor will be notified to collect the equipment.</p>
            ) : (
              <>
                <p className="text-sm text-gray-600">A comment is required when {actionModal.type === 'reject' ? 'rejecting' : 'requesting a correction'}.</p>
                <textarea value={comment} onChange={e => setComment(e.target.value)} rows={3} placeholder="Enter your comments here…" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
              </>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, AlertTriangle, CheckCircle, XCircle, MessageSquare } from 'lucide-react';
import { getAssessmentById, approveAssessment } from '../../services/assessmentService';
import { useAuth } from '../../context/AuthContext';
import { formatDateTime } from '../../lib/utils';
import { StatusBadge, Card, LoadingSpinner, EmptyState, Modal } from '../../components/common';
import type { Assessment, AssessmentItem } from '../../types';

export default function AssessmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [loading, setLoading] = useState(true);
  const [approvalModal, setApprovalModal] = useState<'approve' | 'reject' | 'correction' | null>(null);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!id) return;
    getAssessmentById(id).then(a => { setAssessment(a); setLoading(false); });
  }, [id]);

  const isSupervisor = user?.role === 'admin';
  const isOwnAssessment = assessment?.officer_id === user?.id;
  const canApprove = isSupervisor && assessment?.status === 'submitted' && !isOwnAssessment;
  const wouldBlockIssuance = assessment?.type === 'outgoing' && (assessment.recommendation === 'Fail' || assessment.recommendation === 'Requires further investigation');

  const handleApprove = async (decision: 'Approved' | 'Rejected' | 'Correction Requested') => {
    if (!id || !user) return;
    if ((decision === 'Rejected' || decision === 'Correction Requested') && !comment.trim()) return;
    if (decision === 'Approved' && wouldBlockIssuance) return;
    setSubmitting(true);
    await approveAssessment(id, user.id, decision, comment || undefined);
    const updated = await getAssessmentById(id);
    setAssessment(updated);
    setApprovalModal(null);
    setComment('');
    setSubmitting(false);
  };

  if (loading) return <div className="flex h-64 items-center justify-center"><LoadingSpinner size="lg" /></div>;
  if (!assessment) return <EmptyState title="Assessment not found" action={<button onClick={() => navigate('/assessments')} className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm text-white">Back</button>} />;

  const conditionBadge = (cond: string) => {
    const cls = cond === 'Good' ? 'bg-green-100 text-green-800' : cond === 'Faulty' ? 'bg-red-100 text-red-800' : 'bg-gray-100 text-gray-500';
    return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{cond}</span>;
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/assessments')} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><ArrowLeft className="h-5 w-5" /></button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-gray-900">Assessment Report</h1>
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${assessment.type === 'outgoing' ? 'bg-blue-100 text-blue-800' : 'bg-orange-100 text-orange-800'}`}>{assessment.type}</span>
              <StatusBadge status={assessment.recommendation} />
              <span className="text-xs capitalize text-gray-500">{assessment.status}</span>
            </div>
            <p className="text-sm text-gray-500">Conducted {formatDateTime(assessment.assessed_at)}</p>
          </div>
        </div>
        {/* Approval actions */}
        {canApprove && (
          <div className="flex gap-2">
            {!wouldBlockIssuance && (
              <button onClick={() => setApprovalModal('approve')} className="flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-2 text-sm font-medium text-white hover:bg-green-700">
                <CheckCircle className="h-4 w-4" /> Approve
              </button>
            )}
            <button onClick={() => setApprovalModal('correction')} className="flex items-center gap-1.5 rounded-lg bg-orange-500 px-3 py-2 text-sm font-medium text-white hover:bg-orange-600">
              <MessageSquare className="h-4 w-4" /> Request Correction
            </button>
            <button onClick={() => setApprovalModal('reject')} className="flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700">
              <XCircle className="h-4 w-4" /> Reject
            </button>
          </div>
        )}
      </div>

      {/* SoD warning */}
      {isSupervisor && isOwnAssessment && assessment.status === 'submitted' && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 flex items-center gap-2 text-sm text-red-800">
          <AlertTriangle className="h-4 w-4 shrink-0" /> <strong>Separation of duties:</strong> You conducted this assessment and cannot approve it.
        </div>
      )}
      {canApprove && wouldBlockIssuance && (
        <div className="rounded-lg border border-orange-200 bg-orange-50 p-3 flex items-center gap-2 text-sm text-orange-800">
          <AlertTriangle className="h-4 w-4 shrink-0" /> This assessment has a <strong>{assessment.recommendation}</strong> recommendation and cannot be approved for issuance. Only Reject or Request Correction is allowed.
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Assessment Details">
          <dl className="space-y-3 text-sm">
            {[
              ['Officer', assessment.officer?.full_name],
              ['Request #', assessment.request?.request_number],
              ['Asset', assessment.request?.asset ? `${assessment.request.asset.asset_tag}${assessment.request.asset.tag_number ? ` (${assessment.request.asset.tag_number})` : ''} – ${assessment.request.asset.model}` : '—'],
              ['Date & Time', formatDateTime(assessment.assessed_at)],
              ['Overall Condition', assessment.overall_condition],
              ['Recommendation', assessment.recommendation],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between border-b border-gray-100 pb-2 last:border-0">
                <dt className="text-gray-500">{label}</dt>
                <dd className="font-medium text-gray-900 text-right">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>

        {assessment.approval && (
          <Card title="Approval Decision">
            <dl className="space-y-3 text-sm">
              {[
                ['Decision', assessment.approval.decision],
                ['Supervisor', assessment.approval.supervisor?.full_name],
                ['Date', formatDateTime(assessment.approval.decided_at)],
                ['Comments', assessment.approval.comments ?? '—'],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between border-b border-gray-100 pb-2 last:border-0">
                  <dt className="text-gray-500">{label}</dt>
                  <dd className="font-medium text-gray-900 text-right max-w-56">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>
        )}
      </div>

      {/* Checklist */}
      <Card title="Inspection Checklist">
        {assessment.items && assessment.items.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-gray-200">
                <th className="pb-2 text-left font-medium text-gray-500">Item</th>
                <th className="pb-2 text-center font-medium text-gray-500">Condition</th>
                <th className="pb-2 text-left font-medium text-gray-500">Comments</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-100">
                {assessment.items.map((item: AssessmentItem) => (
                  <tr key={item.id} className="hover:bg-gray-50">
                    <td className="py-2 pr-4">{item.checklist_item}</td>
                    <td className="py-2 text-center">{conditionBadge(item.condition)}</td>
                    <td className="py-2 text-gray-500">{item.comments ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-sm text-gray-400">No checklist items recorded.</p>}
      </Card>

      {/* Return comparison */}
      {assessment.type === 'return' && (
        <Card title="Outgoing vs Return Comparison">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-gray-200">
                <th className="pb-2 text-left font-medium text-gray-500">Item</th>
                <th className="pb-2 text-center font-medium text-gray-500">Outgoing</th>
                <th className="pb-2 text-center font-medium text-gray-500">Returned</th>
                <th className="pb-2 text-center font-medium text-gray-500">Difference</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-100">
                {assessment.items?.map(item => (
                  <tr key={item.id} className={item.condition === 'Faulty' ? 'bg-red-50' : ''}>
                    <td className="py-2 pr-4">{item.checklist_item}</td>
                    <td className="py-2 text-center">{conditionBadge('Good')}</td>
                    <td className="py-2 text-center">{conditionBadge(item.condition)}</td>
                    <td className="py-2 text-center">
                      {item.condition === 'Good' ? <span className="text-xs text-green-600">None</span> : <span className="text-xs font-semibold text-red-600">Changed</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Approval Modal */}
      {approvalModal && (
        <Modal isOpen={true} onClose={() => { setApprovalModal(null); setComment(''); }} title={approvalModal === 'approve' ? 'Approve Assessment' : approvalModal === 'reject' ? 'Reject Assessment' : 'Request Correction'}
          footer={
            <div className="flex gap-2 justify-end">
              <button onClick={() => { setApprovalModal(null); setComment(''); }} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700">Cancel</button>
              <button disabled={submitting || (approvalModal !== 'approve' && !comment.trim())}
                onClick={() => handleApprove(approvalModal === 'approve' ? 'Approved' : approvalModal === 'reject' ? 'Rejected' : 'Correction Requested')}
                className={`rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-50 ${approvalModal === 'approve' ? 'bg-green-600 hover:bg-green-700' : approvalModal === 'reject' ? 'bg-red-600 hover:bg-red-700' : 'bg-orange-500 hover:bg-orange-600'}`}>
                {submitting ? 'Saving…' : approvalModal === 'approve' ? 'Confirm Approval' : approvalModal === 'reject' ? 'Confirm Rejection' : 'Request Correction'}
              </button>
            </div>
          }>
          <div className="space-y-3">
            {approvalModal === 'approve' && <p className="text-sm text-gray-600">Approve this assessment. The asset will proceed to the collection stage.</p>}
            {approvalModal !== 'approve' && (
              <>
                <p className="text-sm text-gray-600">A comment is required.</p>
                <textarea value={comment} onChange={e => setComment(e.target.value)} rows={3} placeholder="Enter your comments…" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
              </>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

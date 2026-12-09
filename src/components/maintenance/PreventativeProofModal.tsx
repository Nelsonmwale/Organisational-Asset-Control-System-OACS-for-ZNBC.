import { CheckCircle, XCircle, CalendarClock } from 'lucide-react';
import { Modal } from '../common';
import { formatDate } from '../../lib/utils';
import type { MaintenanceRecord } from '../../types';

interface PreventativeProofModalProps {
  record: MaintenanceRecord | null;
  onClose: () => void;
}

export default function PreventativeProofModal({ record, onClose }: PreventativeProofModalProps) {
  if (!record || !record.preventative_form) return null;

  const form = record.preventative_form;
  const ticked = form.checklist.filter((i) => i.checked);
  const notTicked = form.checklist.filter((i) => !i.checked);

  const grouped = form.checklist.reduce<Record<string, typeof form.checklist>>((acc, item) => {
    if (!acc[item.section]) acc[item.section] = [];
    acc[item.section].push(item);
    return acc;
  }, {});

  return (
    <Modal
      isOpen={!!record}
      onClose={onClose}
      title={`Preventative Maintenance Proof — ${record.asset?.asset_tag ?? ''}`}
      size="xl"
      footer={
        <div className="flex justify-end">
          <button
            onClick={onClose}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            Close Proof
          </button>
        </div>
      }
    >
      <div className="space-y-4 max-h-[68vh] overflow-y-auto pr-1">
        {/* Proof Summary */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-green-200 bg-green-50 p-3">
            <p className="text-xs font-medium text-green-700">Ticked (Completed)</p>
            <p className="text-2xl font-bold text-green-900 mt-0.5">{ticked.length}</p>
          </div>
          <div className="rounded-lg border border-red-200 bg-red-50 p-3">
            <p className="text-xs font-medium text-red-700">Not Ticked (Skipped)</p>
            <p className="text-2xl font-bold text-red-900 mt-0.5">{notTicked.length}</p>
          </div>
          <div className="rounded-lg border border-blue-200 bg-blue-50 p-3">
            <p className="text-xs font-medium text-blue-700 flex items-center gap-1">
              <CalendarClock className="h-3.5 w-3.5" /> Next 6-Month Due Date
            </p>
            <p className="text-lg font-bold text-blue-900 mt-1">
              {record.next_maintenance_date ? formatDate(record.next_maintenance_date) : '—'}
            </p>
          </div>
        </div>

        {/* Section 1: General Info */}
        <div className="rounded-lg border border-gray-200 p-3.5">
          <h4 className="text-xs font-bold uppercase tracking-wide text-blue-800 mb-2">Section 1: General Information</h4>
          <div className="grid gap-2 sm:grid-cols-3 text-xs">
            <div><span className="text-gray-500">Device:</span> <strong>{form.general.device_name_id || '—'}</strong></div>
            <div><span className="text-gray-500">Owner / User:</span> <strong>{form.general.owner_user || '—'}</strong></div>
            <div><span className="text-gray-500">OS:</span> <strong>{form.general.operating_system || '—'}</strong></div>
            <div><span className="text-gray-500">Model / Serial:</span> <strong>{form.general.device_model_id || '—'}</strong></div>
            <div><span className="text-gray-500">RAM Size:</span> <strong>{form.general.device_ram_size || '—'}</strong></div>
            <div><span className="text-gray-500">Maintenance Date:</span> <strong>{form.general.last_maintenance_date || formatDate(record.created_at)}</strong></div>
          </div>
        </div>

        {/* Section 2: Ticked vs Not Ticked Checklist Proof */}
        <div className="rounded-lg border border-gray-200 p-3.5 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wide text-blue-800">
            Section 2: Checklist Proof (What Was Ticked & What Was Not Ticked)
          </h4>
          {Object.entries(grouped).map(([section, items]) => (
            <div key={section} className="rounded-lg bg-gray-50 p-3 space-y-1.5">
              <p className="text-xs font-bold text-gray-800">{section}</p>
              {items.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-3 rounded border px-2.5 py-1.5 text-xs ${
                    item.checked
                      ? 'border-green-200 bg-white text-gray-900'
                      : 'border-red-200 bg-red-50/60 text-red-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {item.checked ? (
                      <CheckCircle className="h-4 w-4 text-green-600 shrink-0" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-500 shrink-0" />
                    )}
                    <span>
                      <strong>{item.subsection}:</strong> {item.label}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      item.checked ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {item.checked ? 'Ticked' : 'Not Ticked'}
                  </span>
                </div>
              ))}
              {section.startsWith('E.') && form.chkdsk_result && (
                <p className="text-xs text-gray-700 pt-1">
                  <strong>CHKDSK Result:</strong> {form.chkdsk_result}
                </p>
              )}
            </div>
          ))}
        </div>

        {/* Section 3 & 4 */}
        <div className="rounded-lg border border-gray-200 p-3.5 space-y-2 text-xs">
          <h4 className="font-bold uppercase tracking-wide text-blue-800">Section 3 & 4: Performance & Notes</h4>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded bg-gray-50 p-2">
              <p className="font-semibold text-gray-700 mb-1">Pre-Maintenance</p>
              <p>Boot Time: <strong>{form.performance.pre_boot_time || '—'}</strong></p>
              <p>Responsiveness: <strong>{form.performance.pre_responsiveness || '—'}</strong></p>
              <p>Parameter: <strong>{form.performance.pre_parameter || '—'}</strong></p>
            </div>
            <div className="rounded bg-gray-50 p-2">
              <p className="font-semibold text-gray-700 mb-1">Post-Maintenance</p>
              <p>Boot Time: <strong>{form.performance.post_boot_time || '—'}</strong></p>
              <p>Responsiveness: <strong>{form.performance.post_responsiveness || '—'}</strong></p>
              <p>Parameter: <strong>{form.performance.post_parameter || '—'}</strong></p>
            </div>
          </div>
          {form.performance.issues_identified && (
            <p><strong>Issues Identified:</strong> {form.performance.issues_identified}</p>
          )}
          {form.performance.recommendations && (
            <p><strong>Recommendations:</strong> {form.performance.recommendations}</p>
          )}
          {form.additional_notes && (
            <p><strong>Additional Notes:</strong> {form.additional_notes}</p>
          )}
        </div>

        {/* Section 5: Sign-Off */}
        <div className="rounded-lg border border-gray-200 p-3.5 text-xs">
          <h4 className="font-bold uppercase tracking-wide text-blue-800 mb-2">Section 5: Sign-Off</h4>
          <div className="grid gap-2 sm:grid-cols-3">
            <div>
              <p className="text-gray-500">Performed By</p>
              <p className="font-semibold">{form.signoff.performed_by || '—'}</p>
              <p className="text-gray-400">{form.signoff.performed_date} · Sig: {form.signoff.performed_signature || '—'}</p>
            </div>
            <div>
              <p className="text-gray-500">Owner Signed</p>
              <p className="font-semibold">{form.signoff.owner_signed || '—'}</p>
              <p className="text-gray-400">{form.signoff.owner_date} · Sig: {form.signoff.owner_signature || '—'}</p>
            </div>
            <div>
              <p className="text-gray-500">Supervisor</p>
              <p className="font-semibold">{form.signoff.supervisor || '—'}</p>
              <p className="text-gray-400">{form.signoff.supervisor_date} · Sig: {form.signoff.supervisor_signature || '—'}</p>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}

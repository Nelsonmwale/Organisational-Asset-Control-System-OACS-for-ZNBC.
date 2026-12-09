import { useState, useEffect } from 'react';
import { Wrench, ClipboardCheck, CheckSquare, Square, CalendarClock } from 'lucide-react';
import { Modal } from '../common';
import { createMaintenanceRecord } from '../../services/maintenanceService';
import { createInitialPreventativeForm } from '../../data/preventativeChecklist';
import type { Asset, MaintenanceType, PreventativeMaintenanceForm } from '../../types';

interface MaintenanceActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
  asset?: Asset | null;
  assetsList?: Asset[];
  performedBy: string;
  lastPreventativeDate?: string;
}

export default function MaintenanceActionModal({
  isOpen,
  onClose,
  onSaved,
  asset,
  assetsList = [],
  performedBy,
  lastPreventativeDate,
}: MaintenanceActionModalProps) {
  const [maintType, setMaintType] = useState<MaintenanceType>('general');
  const [selectedAssetId, setSelectedAssetId] = useState(asset?.id ?? '');
  const [generalIssue, setGeneralIssue] = useState('');
  const [completeNow, setCompleteNow] = useState(true);
  const [form, setForm] = useState<PreventativeMaintenanceForm>(() =>
    createInitialPreventativeForm(asset, performedBy, lastPreventativeDate)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const activeAsset = asset ?? assetsList.find((a) => a.id === selectedAssetId) ?? null;

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    const targetAsset = asset ?? null;
    setSelectedAssetId(targetAsset?.id ?? '');
    setGeneralIssue('');
    setCompleteNow(true);
    setForm(createInitialPreventativeForm(targetAsset, performedBy, lastPreventativeDate));
  }, [isOpen, asset, performedBy, lastPreventativeDate]);

  useEffect(() => {
    if (!asset && selectedAssetId) {
      const found = assetsList.find((a) => a.id === selectedAssetId);
      if (found) {
        setForm(createInitialPreventativeForm(found, performedBy, lastPreventativeDate));
      }
    }
  }, [selectedAssetId, asset, assetsList, performedBy, lastPreventativeDate]);

  const toggleItem = (itemId: string) => {
    setForm((prev) => ({
      ...prev,
      checklist: prev.checklist.map((item) =>
        item.id === itemId ? { ...item, checked: !item.checked } : item
      ),
    }));
  };

  const setAllChecked = (checked: boolean) => {
    setForm((prev) => ({
      ...prev,
      checklist: prev.checklist.map((item) => ({ ...item, checked })),
    }));
  };

  const tickedCount = form.checklist.filter((i) => i.checked).length;
  const totalCount = form.checklist.length;

  // Group checklist items by section
  const groupedSections = form.checklist.reduce<Record<string, typeof form.checklist>>((acc, item) => {
    if (!acc[item.section]) acc[item.section] = [];
    acc[item.section].push(item);
    return acc;
  }, {});

  const handleSubmit = async () => {
    const targetId = asset?.id ?? selectedAssetId;
    if (!targetId) {
      setError('Please select an asset.');
      return;
    }
    if (maintType === 'general' && !generalIssue.trim()) {
      setError('Please describe the maintenance issue.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      if (maintType === 'general') {
        await createMaintenanceRecord({
          asset_id: targetId,
          maintenance_type: 'general',
          issue_description: generalIssue.trim(),
          complete_now: false,
        });
      } else {
        const summary = `Systematic Windows PC Preventative Maintenance (${tickedCount}/${totalCount} items ticked)`;
        const lockedForm = {
          ...form,
          signoff: {
            ...form.signoff,
            performed_by: performedBy,
          },
        };
        await createMaintenanceRecord({
          asset_id: targetId,
          maintenance_type: 'preventative',
          issue_description: summary,
          preventative_form: lockedForm,
          complete_now: completeNow,
        });
      }
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save maintenance record');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        activeAsset
          ? `Maintenance — ${activeAsset.asset_tag} (${activeAsset.manufacturer} ${activeAsset.model})`
          : 'Put Asset Under Maintenance'
      }
      size={maintType === 'preventative' ? 'xl' : 'md'}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          {maintType === 'preventative' ? (
            <div className="flex items-center gap-2 text-xs text-gray-600">
              <CalendarClock className="h-4 w-4 text-blue-600" />
              <span>
                Next 6-month reminder: <strong>{form.general.next_maintenance_date}</strong> ({tickedCount}/{totalCount} ticked)
              </span>
            </div>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving || (!asset && !selectedAssetId) || (maintType === 'general' && !generalIssue.trim())}
              onClick={handleSubmit}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving
                ? 'Saving…'
                : maintType === 'preventative'
                ? completeNow
                  ? 'Submit Form & Set 6-Month Reminder'
                  : 'Save Form & Keep Under Maintenance'
                : 'Confirm General Maintenance'}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Asset picker when launched from global Maintenance page */}
        {!asset && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Select Asset <span className="text-red-500">*</span>
            </label>
            <select
              value={selectedAssetId}
              onChange={(e) => setSelectedAssetId(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            >
              <option value="">Choose an asset…</option>
              {assetsList.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.asset_tag}
                  {a.tag_number ? ` (${a.tag_number})` : ''} — {a.manufacturer} {a.model}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Two Maintenance Options */}
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setMaintType('general')}
            className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
              maintType === 'general'
                ? 'border-orange-500 bg-orange-50 ring-1 ring-orange-500'
                : 'border-gray-200 hover:border-gray-300'
            }`}
          >
            <Wrench className={`h-5 w-5 shrink-0 mt-0.5 ${maintType === 'general' ? 'text-orange-600' : 'text-gray-400'}`} />
            <div>
              <p className="text-sm font-semibold text-gray-900">General Maintenance</p>
              <p className="text-xs text-gray-500 mt-0.5">
                Log a hardware/software fault or repair. Removes device from available inventory until resolved.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMaintType('preventative')}
            className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
              maintType === 'preventative'
                ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-600'
                : 'border-gray-200 hover:border-gray-300'
            }`}
          >
            <ClipboardCheck className={`h-5 w-5 shrink-0 mt-0.5 ${maintType === 'preventative' ? 'text-blue-600' : 'text-gray-400'}`} />
            <div>
              <p className="text-sm font-semibold text-gray-900">Systematic Preventative Maintenance</p>
              <p className="text-xs text-gray-500 mt-0.5">
                Complete the Windows PC checklist form. Schedules a 6-month reminder for ICT & Admin and saves ticked proof.
              </p>
            </div>
          </button>
        </div>

        {/* GENERAL MAINTENANCE */}
        {maintType === 'general' && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Issue / Maintenance Reason <span className="text-red-500">*</span>
            </label>
            <textarea
              value={generalIssue}
              onChange={(e) => setGeneralIssue(e.target.value)}
              rows={3}
              placeholder="Describe the fault, damage, or repair needed…"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
        )}

        {/* SYSTEMATIC PREVENTATIVE MAINTENANCE FORM */}
        {maintType === 'preventative' && (
          <div className="max-h-[60vh] overflow-y-auto pr-1 space-y-5 border-t border-gray-200 pt-4">
            {/* Section 1: General Information */}
            <div className="rounded-lg border border-gray-200 p-4 space-y-3">
              <h4 className="text-sm font-bold text-blue-800">Section 1: General Information</h4>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Device Name / ID</label>
                  <input
                    value={form.general.device_name_id}
                    onChange={(e) => setForm((f) => ({ ...f, general: { ...f.general, device_name_id: e.target.value } }))}
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Owner / User</label>
                  <input
                    value={form.general.owner_user}
                    onChange={(e) => setForm((f) => ({ ...f, general: { ...f.general, owner_user: e.target.value } }))}
                    placeholder="Department or user"
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Operating System</label>
                  <input
                    value={form.general.operating_system}
                    onChange={(e) => setForm((f) => ({ ...f, general: { ...f.general, operating_system: e.target.value } }))}
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Device Model / Serial</label>
                  <input
                    value={form.general.device_model_id}
                    onChange={(e) => setForm((f) => ({ ...f, general: { ...f.general, device_model_id: e.target.value } }))}
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Device RAM Size</label>
                  <input
                    value={form.general.device_ram_size}
                    onChange={(e) => setForm((f) => ({ ...f, general: { ...f.general, device_ram_size: e.target.value } }))}
                    placeholder="e.g. 16 GB"
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Last Maintenance Date</label>
                  <input
                    type="date"
                    value={form.general.last_maintenance_date}
                    onChange={(e) => setForm((f) => ({ ...f, general: { ...f.general, last_maintenance_date: e.target.value } }))}
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Next Scheduled Maintenance (+6 mo)</label>
                  <input
                    type="date"
                    value={form.general.next_maintenance_date}
                    onChange={(e) => setForm((f) => ({ ...f, general: { ...f.general, next_maintenance_date: e.target.value } }))}
                    className="w-full rounded-md border border-blue-300 bg-blue-50/50 px-2.5 py-1.5 text-sm font-medium text-blue-800"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Maintenance Checklist */}
            <div className="rounded-lg border border-gray-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-blue-800">
                  Section 2: Maintenance Checklist ({tickedCount}/{totalCount} Ticked)
                </h4>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setAllChecked(true)}
                    className="inline-flex items-center gap-1 rounded border border-green-300 bg-green-50 px-2.5 py-1 text-xs font-medium text-green-800 hover:bg-green-100"
                  >
                    <CheckSquare className="h-3.5 w-3.5" /> Tick All
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllChecked(false)}
                    className="inline-flex items-center gap-1 rounded border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-600 hover:bg-gray-50"
                  >
                    <Square className="h-3.5 w-3.5" /> Clear All
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                {Object.entries(groupedSections).map(([sectionName, sectionItems]) => (
                  <div key={sectionName} className="rounded-lg bg-gray-50 p-3 space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wide text-gray-700">{sectionName}</p>
                    <div className="space-y-1.5">
                      {sectionItems.map((item) => (
                        <label
                          key={item.id}
                          className={`flex items-start gap-2.5 rounded-md border px-3 py-2 text-xs cursor-pointer transition-colors ${
                            item.checked
                              ? 'border-green-300 bg-green-50/70 text-gray-900'
                              : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={item.checked}
                            onChange={() => toggleItem(item.id)}
                            className="mt-0.5 h-4 w-4 rounded border-gray-300 text-green-600 focus:ring-green-500"
                          />
                          <span>
                            <strong className="text-gray-600">{item.subsection}:</strong> {item.label}
                          </span>
                        </label>
                      ))}
                    </div>
                    {sectionName.startsWith('E.') && (
                      <div className="pt-1">
                        <label className="block text-xs font-medium text-gray-700 mb-1">CHKDSK Result</label>
                        <input
                          value={form.chkdsk_result}
                          onChange={(e) => setForm((f) => ({ ...f, chkdsk_result: e.target.value }))}
                          placeholder="e.g. No bad sectors / errors repaired"
                          className="w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Section 3: Performance Testing and Reporting */}
            <div className="rounded-lg border border-gray-200 p-4 space-y-3">
              <h4 className="text-sm font-bold text-blue-800">Section 3: Performance Testing and Reporting</h4>
              <div className="grid gap-3 sm:grid-cols-3 text-xs">
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Pre-Maintenance Boot Time</label>
                  <input
                    value={form.performance.pre_boot_time}
                    onChange={(e) => setForm((f) => ({ ...f, performance: { ...f.performance, pre_boot_time: e.target.value } }))}
                    placeholder="e.g. 45s"
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Pre-Maintenance Responsiveness</label>
                  <input
                    value={form.performance.pre_responsiveness}
                    onChange={(e) => setForm((f) => ({ ...f, performance: { ...f.performance, pre_responsiveness: e.target.value } }))}
                    placeholder="e.g. Slow / Fair"
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Pre-Maintenance Parameter Used</label>
                  <input
                    value={form.performance.pre_parameter}
                    onChange={(e) => setForm((f) => ({ ...f, performance: { ...f.performance, pre_parameter: e.target.value } }))}
                    placeholder="e.g. Task Manager / Stopwatch"
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Post-Maintenance Boot Time</label>
                  <input
                    value={form.performance.post_boot_time}
                    onChange={(e) => setForm((f) => ({ ...f, performance: { ...f.performance, post_boot_time: e.target.value } }))}
                    placeholder="e.g. 18s"
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Post-Maintenance Responsiveness</label>
                  <input
                    value={form.performance.post_responsiveness}
                    onChange={(e) => setForm((f) => ({ ...f, performance: { ...f.performance, post_responsiveness: e.target.value } }))}
                    placeholder="e.g. Fast"
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Post-Maintenance Parameter Used</label>
                  <input
                    value={form.performance.post_parameter}
                    onChange={(e) => setForm((f) => ({ ...f, performance: { ...f.performance, post_parameter: e.target.value } }))}
                    placeholder="e.g. Task Manager / Stopwatch"
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 text-xs">
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Issues Identified During Maintenance</label>
                  <textarea
                    rows={2}
                    value={form.performance.issues_identified}
                    onChange={(e) => setForm((f) => ({ ...f, performance: { ...f.performance, issues_identified: e.target.value } }))}
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Recommendations for Improvements / Upgrades</label>
                  <textarea
                    rows={2}
                    value={form.performance.recommendations}
                    onChange={(e) => setForm((f) => ({ ...f, performance: { ...f.performance, recommendations: e.target.value } }))}
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Section 4: Additional Notes */}
            <div className="rounded-lg border border-gray-200 p-4 space-y-2">
              <h4 className="text-sm font-bold text-blue-800">Section 4: Additional Notes</h4>
              <textarea
                rows={2}
                value={form.additional_notes}
                onChange={(e) => setForm((f) => ({ ...f, additional_notes: e.target.value }))}
                placeholder="Any extra observations or notes…"
                className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
              />
            </div>

            {/* Section 5: Sign-Off */}
            <div className="rounded-lg border border-gray-200 p-4 space-y-3">
              <h4 className="text-sm font-bold text-blue-800">Section 5: Sign-Off</h4>
              <div className="grid gap-3 sm:grid-cols-3 text-xs">
                <div>
                  <label className="block font-medium text-gray-700 mb-1">
                    Maintenance Performed By <span className="text-[11px] font-normal text-gray-400">(Locked)</span>
                  </label>
                  <input
                    value={performedBy}
                    readOnly
                    disabled
                    className="w-full rounded-md border border-gray-200 bg-gray-100 px-2.5 py-1.5 text-sm font-medium text-gray-700 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={form.signoff.performed_date}
                    onChange={(e) => setForm((f) => ({ ...f, signoff: { ...f.signoff, performed_date: e.target.value } }))}
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Signature</label>
                  <input
                    value={form.signoff.performed_signature}
                    onChange={(e) => setForm((f) => ({ ...f, signoff: { ...f.signoff, performed_signature: e.target.value } }))}
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block font-medium text-gray-700 mb-1">Owner Signed</label>
                  <input
                    value={form.signoff.owner_signed}
                    onChange={(e) => setForm((f) => ({ ...f, signoff: { ...f.signoff, owner_signed: e.target.value } }))}
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={form.signoff.owner_date}
                    onChange={(e) => setForm((f) => ({ ...f, signoff: { ...f.signoff, owner_date: e.target.value } }))}
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Signature</label>
                  <input
                    value={form.signoff.owner_signature}
                    onChange={(e) => setForm((f) => ({ ...f, signoff: { ...f.signoff, owner_signature: e.target.value } }))}
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block font-medium text-gray-700 mb-1">Supervisor</label>
                  <input
                    value={form.signoff.supervisor}
                    onChange={(e) => setForm((f) => ({ ...f, signoff: { ...f.signoff, supervisor: e.target.value } }))}
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={form.signoff.supervisor_date}
                    onChange={(e) => setForm((f) => ({ ...f, signoff: { ...f.signoff, supervisor_date: e.target.value } }))}
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Signature</label>
                  <input
                    value={form.signoff.supervisor_signature}
                    onChange={(e) => setForm((f) => ({ ...f, signoff: { ...f.signoff, supervisor_signature: e.target.value } }))}
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
            </div>

            <label className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs font-medium text-blue-900 cursor-pointer">
              <input
                type="checkbox"
                checked={completeNow}
                onChange={(e) => setCompleteNow(e.target.checked)}
                className="h-4 w-4 rounded border-blue-300 text-blue-600"
              />
              Mark preventative maintenance as completed now (keeps device Available & schedules 6-month reminder to ICT Officer & Admin)
            </label>
          </div>
        )}
      </div>
    </Modal>
  );
}

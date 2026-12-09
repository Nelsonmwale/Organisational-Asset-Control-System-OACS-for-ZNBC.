import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Camera, AlertCircle, CheckCircle, Loader2 } from 'lucide-react';
import { Card } from '../../components/common';
import { useAuth } from '../../context/AuthContext';
import { getRequestById } from '../../services/requestService';
import {
  createAssessment,
  submitAssessment,
  getInspectionTemplate,
} from '../../services/assessmentService';
import { getAssetById } from '../../services/assetService';
import type {
  AssetRequest,
  Asset,
  InspectionTemplate,
  ChecklistCondition,
  Recommendation,
} from '../../types';

interface ChecklistRow {
  label: string;
  condition: ChecklistCondition;
  comments: string;
}

export default function AssessmentFormPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const requestId = searchParams.get('request') ?? '';
  const assessmentType = (searchParams.get('type') ?? 'outgoing') as 'outgoing' | 'return';

  const [request, setRequest] = useState<AssetRequest | null>(null);
  const [asset, setAsset] = useState<Asset | null>(null);
  const [template, setTemplate] = useState<InspectionTemplate | null>(null);
  const [checklist, setChecklist] = useState<ChecklistRow[]>([]);
  const [recommendation, setRecommendation] = useState<Recommendation>('Pass');
  const [overallCondition, setOverallCondition] = useState('Good');
  const [photos, setPhotos] = useState<File[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      if (!requestId) {
        setError('No request ID provided. Use ?request=<id> in the URL.');
        return;
      }

      const req = await getRequestById(requestId);
      if (!req) {
        setError('Request not found.');
        return;
      }
      setRequest(req);

      const assetData = await getAssetById(req.asset_id);
      setAsset(assetData);

      if (assetData?.category_id) {
        const tpl = await getInspectionTemplate(assetData.category_id);
        setTemplate(tpl);
        if (tpl?.items) {
          setChecklist(
            tpl.items
              .sort((a, b) => a.sort_order - b.sort_order)
              .map((item) => ({
                label: item.item_label,
                condition: 'Good' as ChecklistCondition,
                comments: '',
              }))
          );
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, [requestId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const updateChecklist = (index: number, field: 'condition' | 'comments', value: string) => {
    setChecklist((prev) =>
      prev.map((row, i) =>
        i === index ? { ...row, [field]: value } : row
      )
    );
  };

  const handlePhotoAdd = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setPhotos((prev) => [...prev, ...Array.from(e.target.files!)]);
    }
  };

  const handleSubmit = async () => {
    if (!user || !request) return;

    const faultyCount = checklist.filter((c) => c.condition === 'Faulty').length;
    if (faultyCount > 0 && recommendation === 'Pass') {
      setError('Cannot recommend "Pass" when there are faulty checklist items. Please change the recommendation.');
      return;
    }

    const minPhotos = template?.required_photo_count ?? 2;
    if (photos.length < minPhotos) {
      setError(`At least ${minPhotos} photos are required. You have ${photos.length}.`);
      return;
    }

    try {
      setSubmitting(true);
      setError('');

      // Create the assessment
      const assessment = await createAssessment({
        request_id: request.id,
        type: assessmentType,
        officer_id: user.id,
        template_version: template?.version ?? 1,
        overall_condition: overallCondition,
        recommendation,
      });

      // Submit with checklist items
      await submitAssessment(
        assessment.id,
        checklist.map((row) => ({
          checklist_item: row.label,
          condition: row.condition,
          comments: row.comments || null,
        })),
        recommendation,
        overallCondition
      );

      setSuccess(true);
      setTimeout(() => navigate('/assessments'), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit assessment');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (success) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-3">
        <CheckCircle className="h-12 w-12 text-green-500" />
        <p className="text-lg font-semibold text-green-700">Assessment submitted successfully!</p>
        <p className="text-sm text-gray-500">Redirecting to assessments…</p>
      </div>
    );
  }

  const conditionColor = (c: ChecklistCondition) => {
    switch (c) {
      case 'Good': return 'bg-green-50 text-green-700 border-green-200';
      case 'Faulty': return 'bg-red-50 text-red-700 border-red-200';
      case 'N/A': return 'bg-gray-50 text-gray-500 border-gray-200';
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate('/assessments')}
          className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Conduct {assessmentType === 'return' ? 'Return' : 'Outgoing'} Assessment
          </h1>
          <p className="text-sm text-gray-500">
            {request?.request_number} · {asset?.asset_tag}{asset?.tag_number ? ` (${asset.tag_number})` : ''}
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Assessment Information */}
      <Card title="Assessment Information">
        <div className="grid gap-4 sm:grid-cols-2 text-sm">
          <div>
            <p className="text-gray-500 mb-1">Asset ID</p>
            <p className="font-medium">{asset?.asset_tag ?? '—'}</p>
          </div>
          <div>
            <p className="text-gray-500 mb-1">Tag Number</p>
            <p className="font-medium">{asset?.tag_number || '—'}</p>
          </div>
          <div>
            <p className="text-gray-500 mb-1">Request #</p>
            <p className="font-medium">{request?.request_number ?? '—'}</p>
          </div>
          <div>
            <p className="text-gray-500 mb-1">Asset</p>
            <p className="font-medium">
              {asset ? `${asset.manufacturer} ${asset.model}` : '—'}
            </p>
          </div>
          <div>
            <p className="text-gray-500 mb-1">Category</p>
            <p className="font-medium">{asset?.category?.name ?? '—'}</p>
          </div>
          <div>
            <p className="text-gray-500 mb-1">Assessing Officer</p>
            <p className="font-medium">{user?.full_name ?? '—'}</p>
          </div>
          <div>
            <p className="text-gray-500 mb-1">Assessment Type</p>
            <p className="font-medium capitalize">{assessmentType}</p>
          </div>
        </div>
      </Card>

      {/* Inspection Checklist */}
      <Card
        title="Inspection Checklist"
        action={
          <span className="text-xs text-gray-400">
            Template v{template?.version ?? 1} · {checklist.length} items
          </span>
        }
      >
        {checklist.length === 0 ? (
          <p className="text-sm text-gray-500">No checklist items found for this asset category.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {checklist.map((row, idx) => (
              <div key={idx} className="py-3 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium text-gray-800">{row.label}</span>
                  <select
                    value={row.condition}
                    onChange={(e) =>
                      updateChecklist(idx, 'condition', e.target.value)
                    }
                    className={`rounded-lg border px-3 py-1.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 ${conditionColor(row.condition)}`}
                  >
                    <option value="Good">Good</option>
                    <option value="Faulty">Faulty</option>
                    <option value="N/A">N/A</option>
                  </select>
                </div>
                {row.condition === 'Faulty' && (
                  <input
                    type="text"
                    placeholder="Describe the fault…"
                    value={row.comments}
                    onChange={(e) => updateChecklist(idx, 'comments', e.target.value)}
                    className="w-full rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-sm text-red-700 placeholder:text-red-300 focus:border-red-400 focus:outline-none"
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Overall Condition */}
      <Card title="Overall Condition">
        <select
          value={overallCondition}
          onChange={(e) => setOverallCondition(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
          <option>Good</option>
          <option>Fair</option>
          <option>Poor</option>
          <option>Non-functional</option>
        </select>
      </Card>

      {/* Photos */}
      <Card
        title="Photos"
        action={
          <div className="flex items-center gap-1 text-xs text-gray-500">
            <Camera className="h-4 w-4" />
            Min. {template?.required_photo_count ?? 2} required ({photos.length} added)
          </div>
        }
      >
        <div className="grid grid-cols-3 gap-2">
          {photos.map((file, i) => (
            <div
              key={i}
              className="relative flex h-24 items-center justify-center rounded-lg border border-green-200 bg-green-50"
            >
              <div className="text-center">
                <CheckCircle className="mx-auto h-5 w-5 text-green-500" />
                <span className="text-xs text-green-600 mt-1 block truncate max-w-[80px]">
                  {file.name}
                </span>
              </div>
              <button
                onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}
                className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-white text-xs hover:bg-red-600"
              >
                ×
              </button>
            </div>
          ))}
          <label className="flex h-24 cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-gray-300 hover:border-blue-400 hover:bg-blue-50 transition-colors">
            <div className="text-center">
              <Camera className="mx-auto h-6 w-6 text-gray-400" />
              <span className="text-xs text-gray-400 mt-1 block">Add photo</span>
            </div>
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={handlePhotoAdd}
            />
          </label>
        </div>
      </Card>

      {/* Recommendation */}
      <Card title="Recommendation">
        <div className="space-y-2">
          {(['Pass', 'Fail', 'Requires further investigation'] as Recommendation[]).map(
            (opt) => (
              <label
                key={opt}
                className={`flex items-center gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${
                  recommendation === opt
                    ? opt === 'Pass'
                      ? 'border-green-300 bg-green-50'
                      : opt === 'Fail'
                        ? 'border-red-300 bg-red-50'
                        : 'border-yellow-300 bg-yellow-50'
                    : 'border-gray-200 hover:border-blue-300 hover:bg-blue-50'
                }`}
              >
                <input
                  type="radio"
                  name="recommendation"
                  value={opt}
                  checked={recommendation === opt}
                  onChange={() => setRecommendation(opt)}
                  className="text-blue-600"
                />
                <span className="text-sm font-medium">{opt}</span>
              </label>
            )
          )}
        </div>
      </Card>

      {/* Actions */}
      <div className="flex gap-3">
        <button
          onClick={handleSubmit}
          disabled={submitting || checklist.length === 0}
          className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          Submit Assessment
        </button>
        <button
          onClick={() => navigate('/assessments')}
          className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm text-gray-700 hover:bg-gray-50"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

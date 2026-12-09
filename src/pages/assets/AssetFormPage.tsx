import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { createAsset, updateAsset, getAssetById, getAssetCategories, createCategory } from '../../services/assetService';
import { getDepartments } from '../../services/employeeService';
import { useAuth } from '../../context/AuthContext';
import { Card, LoadingSpinner, Modal } from '../../components/common';
import type { AssetCategory, Department } from '../../types';

export default function AssetFormPage() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isEdit = Boolean(id);

  const [categories, setCategories] = useState<AssetCategory[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catForm, setCatForm] = useState({ name: '', code: '', description: '' });
  const [catSubmitting, setCatSubmitting] = useState(false);
  const [catError, setCatError] = useState('');

  const [form, setForm] = useState({
    category_id: '', manufacturer: '', model: '', serial_number: '', tag_number: '',
    owner_department_id: user?.department_id ?? '', location: '',
    purchase_date: '', condition: 'Good',
    accessories: [] as { name: string; required: boolean }[],
  });

  useEffect(() => {
    async function load() {
      setLoading(true);
      const [cats, depts] = await Promise.all([getAssetCategories(), getDepartments()]);
      setCategories(cats); setDepartments(depts);
      if (isEdit && id) {
        const asset = await getAssetById(id);
        if (asset) {
          setForm({
            category_id: asset.category_id,
            manufacturer: asset.manufacturer,
            model: asset.model,
            serial_number: asset.serial_number,
            tag_number: asset.tag_number ?? '',
            owner_department_id: asset.owner_department_id,
            location: asset.location,
            purchase_date: asset.purchase_date ?? '',
            condition: asset.condition,
            accessories: asset.accessories?.map(a => ({ name: a.name, required: a.required })) ?? [],
          });
        }
      }
      setLoading(false);
    }
    load();
  }, [id, isEdit]);

  const addAccessory = () => setForm((f) => ({ ...f, accessories: [...f.accessories, { name: '', required: false }] }));
  const removeAccessory = (i: number) => setForm((f) => ({ ...f, accessories: f.accessories.filter((_, idx) => idx !== i) }));
  const updateAccessory = (i: number, field: 'name' | 'required', value: string | boolean) =>
    setForm((f) => { const acc = [...f.accessories]; acc[i] = { ...acc[i], [field]: value }; return { ...f, accessories: acc }; });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.category_id || !form.manufacturer || !form.model || !form.serial_number || !form.location) {
      setError('Please fill in all required fields.'); return;
    }
    setSubmitting(true);
    try {
      const isICT = user?.role === 'ict_officer' || user?.role === 'admin';
      if (isEdit && id) {
        const { accessories: _acc, ...assetUpdates } = form;
        await updateAsset(id, assetUpdates);
      } else {
        const cat = categories.find(c => c.id === form.category_id);
        const seq = String(Math.floor(Math.random() * 9000) + 1000);
        const asset_tag = `OACS-${cat?.code ?? 'AST'}-${seq}`;
        await createAsset({
          ...form,
          asset_tag,
          status: isICT ? 'Available' : 'Pending verification',
          verification_status: isICT ? 'verified' : 'pending',
          registered_by: user?.id,
        });
      }
      navigate('/assets');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save asset');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="flex h-64 items-center justify-center"><LoadingSpinner /></div>;

  const isDeptSupervisor = user?.role === 'dept_supervisor';
  const canCreateCategory = user?.role === 'admin' || user?.role === 'ict_officer';

  const handleCreateCategory = async () => {
    setCatError('');
    if (!catForm.name.trim() || !catForm.code.trim()) {
      setCatError('Category name and code are required.');
      return;
    }
    setCatSubmitting(true);
    try {
      const created = await createCategory({
        name: catForm.name.trim(),
        code: catForm.code.trim().toUpperCase(),
        description: catForm.description.trim() || null,
      });
      setCategories((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name))
      );
      setForm((f) => ({ ...f, category_id: created.id }));
      setCatModalOpen(false);
      setCatForm({ name: '', code: '', description: '' });
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Failed to create category');
    } finally {
      setCatSubmitting(false);
    }
  };

  return (
    <>
    <form onSubmit={handleSubmit} className="space-y-5 max-w-3xl">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => navigate('/assets')} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><ArrowLeft className="h-5 w-5" /></button>
        <h1 className="text-2xl font-bold text-gray-900">{isEdit ? 'Edit Asset' : 'Register New Asset'}</h1>
      </div>

      {!isEdit && isDeptSupervisor && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
          Assets registered by department supervisors enter as <strong>Pending Verification</strong> and must be verified by ICT before becoming available.
        </div>
      )}

      {error && <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">{error}</div>}

      <Card title="Asset Information">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-sm font-medium text-gray-700">Category <span className="text-red-500">*</span></label>
              {canCreateCategory && (
                <button
                  type="button"
                  onClick={() => {
                    setCatError('');
                    setCatForm({ name: '', code: '', description: '' });
                    setCatModalOpen(true);
                  }}
                  className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800"
                >
                  <Plus className="h-3.5 w-3.5" /> New Category
                </button>
              )}
            </div>
            <select value={form.category_id} onChange={e => setForm(f => ({...f, category_id: e.target.value}))} required className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500">
              <option value="">Select category…</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Owner Department <span className="text-red-500">*</span></label>
            <select value={form.owner_department_id} onChange={e => setForm(f => ({...f, owner_department_id: e.target.value}))} disabled={isDeptSupervisor} required className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-gray-50">
              <option value="">Select department…</option>
              {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Manufacturer <span className="text-red-500">*</span></label>
            <input value={form.manufacturer} onChange={e => setForm(f => ({...f, manufacturer: e.target.value}))} required placeholder="e.g. Lenovo, Dell, HP" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Model <span className="text-red-500">*</span></label>
            <input value={form.model} onChange={e => setForm(f => ({...f, model: e.target.value}))} required placeholder="e.g. ThinkPad T14 Gen 4" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Serial Number <span className="text-red-500">*</span></label>
            <input value={form.serial_number} onChange={e => setForm(f => ({...f, serial_number: e.target.value}))} required placeholder="e.g. PF123456" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Tag Number</label>
            <input value={form.tag_number} onChange={e => setForm(f => ({...f, tag_number: e.target.value}))} placeholder="e.g. TAG-00142" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Location <span className="text-red-500">*</span></label>
            <input value={form.location} onChange={e => setForm(f => ({...f, location: e.target.value}))} required placeholder="e.g. ICT Store Room A" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Purchase Date</label>
            <input type="date" value={form.purchase_date} onChange={e => setForm(f => ({...f, purchase_date: e.target.value}))} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Condition <span className="text-red-500">*</span></label>
            <select value={form.condition} onChange={e => setForm(f => ({...f, condition: e.target.value}))} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500">
              {['New','Good','Fair','Poor'].map(c => <option key={c}>{c}</option>)}
            </select>
          </div>
        </div>
      </Card>

      <Card title="Standard Accessories" action={<button type="button" onClick={addAccessory} className="flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800"><Plus className="h-4 w-4" /> Add</button>}>
        {form.accessories.length === 0 ? (
          <p className="text-sm text-gray-400">No accessories added. Click "Add" to add accessories.</p>
        ) : (
          <div className="space-y-2">
            {form.accessories.map((acc, i) => (
              <div key={i} className="flex items-center gap-2">
                <input value={acc.name} onChange={e => updateAccessory(i, 'name', e.target.value)} placeholder="Accessory name" className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
                <label className="flex items-center gap-1 text-sm text-gray-600 whitespace-nowrap">
                  <input type="checkbox" checked={acc.required} onChange={e => updateAccessory(i, 'required', e.target.checked)} className="rounded" /> Required
                </label>
                <button type="button" onClick={() => removeAccessory(i)} className="rounded p-1 text-red-500 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="flex gap-3">
        <button type="submit" disabled={submitting} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
          {submitting ? 'Saving…' : isEdit ? 'Save Changes' : 'Register Asset'}
        </button>
        <button type="button" onClick={() => navigate('/assets')} className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
      </div>
    </form>

    <Modal
      isOpen={catModalOpen}
      onClose={() => !catSubmitting && setCatModalOpen(false)}
      title="New Asset Category"
      size="sm"
      footer={
        <div className="flex gap-2 justify-end">
          <button
            type="button"
            disabled={catSubmitting}
            onClick={() => setCatModalOpen(false)}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={catSubmitting}
            onClick={handleCreateCategory}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {catSubmitting ? 'Creating…' : 'Create Category'}
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        {catError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {catError}
          </div>
        )}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Category Name <span className="text-red-500">*</span>
          </label>
          <input
            value={catForm.name}
            onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="e.g. Laptop, Projector, Router"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Category Code <span className="text-red-500">*</span>
          </label>
          <input
            value={catForm.code}
            onChange={(e) => setCatForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
            placeholder="e.g. LPT, PRJ, RTR"
            maxLength={12}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          <p className="mt-1 text-xs text-gray-500">Used in generated asset tags (e.g. OACS-LPT-1234).</p>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
          <input
            value={catForm.description}
            onChange={(e) => setCatForm((f) => ({ ...f, description: e.target.value }))}
            placeholder="Optional description"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>
      </div>
    </Modal>
  </>
  );
}

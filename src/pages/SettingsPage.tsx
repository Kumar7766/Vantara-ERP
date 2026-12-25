import { Database, Download, Save, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { inputClass, labelClass, PageHeader, primaryBtnClass, secondaryBtnClass } from '../components/ui/Primitives';
import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import { useToast } from '../context/ToastContext';
import { INDIAN_STATES } from '../lib/calculations';
import { clearDemoRecords, saveSettings } from '../lib/erpService';
import { loadSampleWholesaleData } from '../lib/seedData';

export function SettingsPage() {
  const { profile } = useAuth();
  const {
    settings,
    customers,
    suppliers,
    products,
    salesBills,
    purchaseBills,
    moneyReceipts,
    deliveryChallans,
    hasDemoData,
    refreshAll,
  } = useErpData();
  const { notify, confirm } = useToast();

  const [form, setForm] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const stateObj = INDIAN_STATES.find((s) => s.code === form.stateCode);
    setSaving(true);
    try {
      await saveSettings({ ...form, state: stateObj?.name || form.state, updatedBy: profile.uid }, profile);
      await refreshAll();
      notify('Settings saved', 'success');
    } catch (err) {
      notify('Save failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleLoadDemo = async () => {
    if (!profile) return;
    setDemoBusy(true);
    try {
      await loadSampleWholesaleData(profile);
      await refreshAll();
      notify('Sample data loaded', 'success');
    } catch (err) {
      notify('Failed to load sample data', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setDemoBusy(false);
    }
  };

  const handleClearDemo = async () => {
    if (!profile) return;
    const ok = await confirm({
      title: 'Clear all sample demo records?',
      description: 'Only records flagged as demo data will be removed. Your real production entries remain untouched.',
      confirmLabel: 'Clear Sample Data',
      danger: true,
    });
    if (!ok) return;
    setDemoBusy(true);
    try {
      await clearDemoRecords(profile);
      await refreshAll();
      notify('Sample data cleared', 'info');
    } catch (err) {
      notify('Clear failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setDemoBusy(false);
    }
  };

  const handleExportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      settings,
      customers,
      suppliers,
      products,
      salesBills,
      purchaseBills,
      moneyReceipts,
      deliveryChallans,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vantara-erp-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('JSON backup downloaded', 'success');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Company GST profile, branch configuration, numbering prefixes, backups, and sample data management."
      />

      <form onSubmit={handleSave} className="rounded-[12px] border border-[#E5EAF1] bg-white p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div><label className={labelClass}>Company Name</label><input className={inputClass} value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} required /></div>
          <div><label className={labelClass}>Branch Name</label><input className={inputClass} value={form.branchName} onChange={(e) => setForm({ ...form, branchName: e.target.value })} required /></div>
          <div><label className={labelClass}>GSTIN</label><input className={`${inputClass} font-mono uppercase`} value={form.gstin || ''} onChange={(e) => setForm({ ...form, gstin: e.target.value })} /></div>
          <div>
            <label className={labelClass}>Branch State (Tax Place of Supply)</label>
            <select className={inputClass} value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value })}>
              {INDIAN_STATES.map((s) => <option key={s.code} value={s.code}>{s.code} — {s.name}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2"><label className={labelClass}>Address</label><input className={inputClass} value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
          <div><label className={labelClass}>Phone</label><input className={inputClass} value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div><label className={labelClass}>Email</label><input type="email" className={inputClass} value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
        </div>

        <div className="pt-5 border-t border-[#E5EAF1]">
          <h3 className="text-[14px] font-semibold text-[#111827] mb-3">Document Numbering Prefixes</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div><label className={labelClass}>Sales Prefix</label><input className={`${inputClass} font-mono uppercase`} value={form.salesPrefix} onChange={(e) => setForm({ ...form, salesPrefix: e.target.value })} /></div>
            <div><label className={labelClass}>Purchase Prefix</label><input className={`${inputClass} font-mono uppercase`} value={form.purchasePrefix} onChange={(e) => setForm({ ...form, purchasePrefix: e.target.value })} /></div>
            <div><label className={labelClass}>Receipt Prefix</label><input className={`${inputClass} font-mono uppercase`} value={form.receiptPrefix} onChange={(e) => setForm({ ...form, receiptPrefix: e.target.value })} /></div>
            <div><label className={labelClass}>Challan Prefix</label><input className={`${inputClass} font-mono uppercase`} value={form.challanPrefix} onChange={(e) => setForm({ ...form, challanPrefix: e.target.value })} /></div>
          </div>
        </div>

        <div className="pt-5 border-t border-[#E5EAF1] grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <div>
            <label className={labelClass}>Employee Capacity</label>
            <input type="number" min="1" max="50" className={`${inputClass} font-mono w-40`} value={form.employeeCapacity} onChange={(e) => setForm({ ...form, employeeCapacity: Number(e.target.value) })} />
          </div>
          <label className="flex items-center gap-2.5 text-[13px] text-[#111827] cursor-pointer">
            <input
              type="checkbox"
              checked={form.requireApprovalForPosting}
              onChange={(e) => setForm({ ...form, requireApprovalForPosting: e.target.checked })}
              className="rounded border-[#CBD5E1]"
            />
            Require Super Admin approval before posting transactions
          </label>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className={primaryBtnClass}>
            <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Data Backup & Demo Environment separation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-[12px] border border-[#E5EAF1] bg-white p-6 space-y-3">
          <h3 className="text-[15px] font-semibold text-[#111827]">Snapshot Backup</h3>
          <p className="text-[13px] text-[#64748B]">
            Export a full JSON snapshot of company settings, masters, and transactions for archival or migration.
          </p>
          <button type="button" onClick={handleExportBackup} className={secondaryBtnClass}>
            <Download className="w-4 h-4" /> Download JSON Backup
          </button>
        </div>

        <div className="rounded-[12px] border border-[#E5EAF1] bg-white p-6 space-y-3">
          <h3 className="text-[15px] font-semibold text-[#111827]">Sample Wholesale Dataset</h3>
          <p className="text-[13px] text-[#64748B]">
            Sample records are strictly tagged (<code className="font-mono text-[12px]">isDemoData</code>) so they can be
            cleared cleanly without affecting live production entries.
          </p>
          <div className="flex items-center gap-2.5 flex-wrap">
            <button type="button" disabled={demoBusy} onClick={handleLoadDemo} className={secondaryBtnClass}>
              <Database className="w-4 h-4" /> Load Sample Data
            </button>
            {hasDemoData && (
              <button
                type="button"
                disabled={demoBusy}
                onClick={handleClearDemo}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-[13px] font-medium text-[#DC2626] bg-white border border-[#DC2626]/30 hover:bg-[#DC2626]/5 rounded-[9px]"
              >
                <Trash2 className="w-4 h-4" /> Clear Sample Data
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}


import {
  Database,
  Download,
  Save,
  Trash2,
  KeyRound,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';

import { useEffect, useState, type FormEvent } from 'react';

import {
  inputClass,
  labelClass,
  PageHeader,
  primaryBtnClass,
  secondaryBtnClass,
} from '../components/ui/Primitives';

import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import { useToast } from '../context/ToastContext';

import { INDIAN_STATES } from '../lib/calculations';
import { clearDemoRecords, saveSettings } from '../lib/erpService';
import { loadSampleWholesaleData } from '../lib/seedData';

export function SettingsPage() {
  const {
    profile,
    isSuperAdmin,
    firebaseUser,
    linkEmailPassword,
  } = useAuth();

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

  // Password setup state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const hasPasswordProvider =
    firebaseUser?.providerData.some(
      (provider) => provider.providerId === 'password'
    ) ?? false;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!profile) return;

    const stateObj = INDIAN_STATES.find(
      (s) => s.code === form.stateCode
    );

    setSaving(true);

    try {
      await saveSettings(
        {
          ...form,
          state: stateObj?.name || form.state,
          updatedBy: profile.uid,
        },
        profile
      );

      await refreshAll();

      notify('Settings saved', 'success');
    } catch (err) {
      notify(
        'Save failed',
        'error',
        err instanceof Error ? err.message : undefined
      );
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
      notify(
        'Failed to load sample data',
        'error',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setDemoBusy(false);
    }
  };

  const handleClearDemo = async () => {
    if (!profile) return;

    const ok = await confirm({
      title: 'Clear all sample demo records?',
      description:
        'Only records flagged as demo data will be removed. Your real production entries remain untouched.',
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
      notify(
        'Clear failed',
        'error',
        err instanceof Error ? err.message : undefined
      );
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

    const blob = new Blob(
      [JSON.stringify(payload, null, 2)],
      { type: 'application/json' }
    );

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');

    a.href = url;
    a.download = `vantara-erp-backup-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;

    a.click();
    URL.revokeObjectURL(url);

    notify('JSON backup downloaded', 'success');
  };

  // Create password for the existing Google account.
  const handleCreatePassword = async (
    e: FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    setPasswordError('');
    setPasswordSuccess(false);

    if (!isSuperAdmin || !firebaseUser) {
      setPasswordError('Only an active Super Admin can perform this action.');
      return;
    }

    if (hasPasswordProvider) {
      setPasswordError('Email and password login is already enabled.');
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError('Password must contain at least 8 characters.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }

    setPasswordBusy(true);

    try {
      const success = await linkEmailPassword(newPassword);

      if (success) {
        setPasswordSuccess(true);
        setNewPassword('');
        setConfirmPassword('');

        notify(
          'Password created successfully. Google login remains enabled.',
          'success'
        );
      }
    } catch (err) {
      setPasswordError(
        err instanceof Error
          ? err.message
          : 'Unable to create password.'
      );
    } finally {
      setPasswordBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Company GST profile, branch configuration, numbering prefixes, backups, and sample data management."
      />

      {/* Company Settings */}
      <form
        onSubmit={handleSave}
        className="rounded-[12px] border border-[#E5EAF1] bg-white p-6 space-y-6"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Company Name</label>
            <input
              className={inputClass}
              value={form.companyName}
              onChange={(e) =>
                setForm({ ...form, companyName: e.target.value })
              }
              required
            />
          </div>

          <div>
            <label className={labelClass}>Branch Name</label>
            <input
              className={inputClass}
              value={form.branchName}
              onChange={(e) =>
                setForm({ ...form, branchName: e.target.value })
              }
              required
            />
          </div>

          <div>
            <label className={labelClass}>GSTIN</label>
            <input
              className={`${inputClass} font-mono uppercase`}
              value={form.gstin || ''}
              onChange={(e) =>
                setForm({ ...form, gstin: e.target.value })
              }
            />
          </div>

          <div>
            <label className={labelClass}>
              Branch State (Tax Place of Supply)
            </label>

            <select
              className={inputClass}
              value={form.stateCode}
              onChange={(e) =>
                setForm({ ...form, stateCode: e.target.value })
              }
            >
              {INDIAN_STATES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className={labelClass}>Address</label>
            <input
              className={inputClass}
              value={form.address || ''}
              onChange={(e) =>
                setForm({ ...form, address: e.target.value })
              }
            />
          </div>

          <div>
            <label className={labelClass}>Phone</label>
            <input
              className={inputClass}
              value={form.phone || ''}
              onChange={(e) =>
                setForm({ ...form, phone: e.target.value })
              }
            />
          </div>

          <div>
            <label className={labelClass}>Email</label>
            <input
              type="email"
              className={inputClass}
              value={form.email || ''}
              onChange={(e) =>
                setForm({ ...form, email: e.target.value })
              }
            />
          </div>
        </div>

        {/* Document numbering */}
        <div className="pt-5 border-t border-[#E5EAF1]">
          <h3 className="text-[14px] font-semibold text-[#111827] mb-3">
            Document Numbering Prefixes
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className={labelClass}>Sales Prefix</label>
              <input
                className={`${inputClass} font-mono uppercase`}
                value={form.salesPrefix}
                onChange={(e) =>
                  setForm({ ...form, salesPrefix: e.target.value })
                }
              />
            </div>

            <div>
              <label className={labelClass}>Purchase Prefix</label>
              <input
                className={`${inputClass} font-mono uppercase`}
                value={form.purchasePrefix}
                onChange={(e) =>
                  setForm({ ...form, purchasePrefix: e.target.value })
                }
              />
            </div>

            <div>
              <label className={labelClass}>Receipt Prefix</label>
              <input
                className={`${inputClass} font-mono uppercase`}
                value={form.receiptPrefix}
                onChange={(e) =>
                  setForm({ ...form, receiptPrefix: e.target.value })
                }
              />
            </div>

            <div>
              <label className={labelClass}>Challan Prefix</label>
              <input
                className={`${inputClass} font-mono uppercase`}
                value={form.challanPrefix}
                onChange={(e) =>
                  setForm({ ...form, challanPrefix: e.target.value })
                }
              />
            </div>
          </div>
        </div>

        {/* Employee capacity */}
        <div className="pt-5 border-t border-[#E5EAF1] grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <div>
            <label className={labelClass}>Employee Capacity</label>
            <input
              type="number"
              min="1"
              max="50"
              className={`${inputClass} font-mono w-40`}
              value={form.employeeCapacity}
              onChange={(e) =>
                setForm({
                  ...form,
                  employeeCapacity: Number(e.target.value),
                })
              }
            />
          </div>

          <label className="flex items-center gap-2.5 text-[13px] text-[#111827] cursor-pointer">
            <input
              type="checkbox"
              checked={form.requireApprovalForPosting}
              onChange={(e) =>
                setForm({
                  ...form,
                  requireApprovalForPosting: e.target.checked,
                })
              }
              className="rounded border-[#CBD5E1]"
            />

            Require Super Admin approval before posting transactions
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className={primaryBtnClass}
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Super Admin Login & Security */}
      {isSuperAdmin && firebaseUser && (
        <section className="rounded-[12px] border border-[#E5EAF1] bg-white p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-[10px] bg-[#172554] text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>

            <div>
              <h3 className="text-[15px] font-semibold text-[#111827]">
                Super Admin Login & Security
              </h3>

              <p className="text-[13px] text-[#64748B] mt-1">
                Manage your Google and email/password login credentials.
              </p>
            </div>
          </div>

          <div className="rounded-[10px] bg-[#F6F8FC] border border-[#E5EAF1] p-4">
            <p className="text-[12px] text-[#64748B]">
              Signed-in account
            </p>

            <p className="text-[14px] font-semibold text-[#111827] mt-1">
              {firebaseUser.email}
            </p>

            <div className="flex flex-wrap gap-2 mt-3">
              {firebaseUser.providerData.map((provider) => (
                <span
                  key={provider.providerId}
                  className="inline-flex items-center rounded-full border border-[#DCE3ED] bg-white px-3 py-1 text-[11px] font-medium text-[#334155]"
                >
                  {provider.providerId === 'google.com'
                    ? 'Google'
                    : provider.providerId === 'password'
                      ? 'Email & Password'
                      : provider.providerId}
                </span>
              ))}
            </div>
          </div>

          {hasPasswordProvider ? (
            <div className="rounded-[10px] border border-green-200 bg-green-50 p-4">
              <div className="flex items-center gap-2 text-green-800">
                <CheckCircle2 className="w-5 h-5" />
                <span className="text-[13px] font-semibold">
                  Email and password login is enabled.
                </span>
              </div>

              <p className="text-[12px] text-green-700 mt-2">
                You can now sign in using either Google or your email and password.
              </p>
            </div>
          ) : (
            <form onSubmit={handleCreatePassword} className="space-y-4">
              <div>
                <h4 className="text-[14px] font-semibold text-[#111827]">
                  Create your Super Admin password
                </h4>

                <p className="text-[12px] text-[#64748B] mt-1">
                  This links a password to your existing Google account.
                  Your Firebase UID and Super Admin permissions remain unchanged.
                </p>
              </div>

              <div>
                <label className={labelClass}>
                  New Password
                </label>

                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  className={inputClass}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                />
              </div>

              <div>
                <label className={labelClass}>
                  Confirm Password
                </label>

                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  className={inputClass}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Enter your password again"
                />
              </div>

              {passwordError && (
                <div className="rounded-[9px] border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-700">
                  {passwordError}
                </div>
              )}

              {passwordSuccess && (
                <div className="rounded-[9px] border border-green-200 bg-green-50 px-4 py-3 text-[12px] text-green-800">
                  Password successfully added. Google login remains enabled.
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={passwordBusy}
                  className={primaryBtnClass}
                >
                  <KeyRound className="w-4 h-4" />
                  {passwordBusy
                    ? 'Creating Password...'
                    : 'Create Password'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Data Backup & Demo Environment */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-[12px] border border-[#E5EAF1] bg-white p-6 space-y-3">
          <h3 className="text-[15px] font-semibold text-[#111827]">
            Snapshot Backup
          </h3>

          <p className="text-[13px] text-[#64748B]">
            Export a full JSON snapshot of company settings, masters,
            and transactions for archival or migration.
          </p>

          <button
            type="button"
            onClick={handleExportBackup}
            className={secondaryBtnClass}
          >
            <Download className="w-4 h-4" />
            Download JSON Backup
          </button>
        </div>

        <div className="rounded-[12px] border border-[#E5EAF1] bg-white p-6 space-y-3">
          <h3 className="text-[15px] font-semibold text-[#111827]">
            Sample Wholesale Dataset
          </h3>

          <p className="text-[13px] text-[#64748B]">
            Sample records are strictly tagged (
            <code className="font-mono text-[12px]">isDemoData</code>)
            so they can be cleared cleanly without affecting live production entries.
          </p>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              disabled={demoBusy}
              onClick={handleLoadDemo}
              className={secondaryBtnClass}
            >
              <Database className="w-4 h-4" />
              Load Sample Data
            </button>

            {hasDemoData && (
              <button
                type="button"
                disabled={demoBusy}
                onClick={handleClearDemo}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-[13px] font-medium text-[#DC2626] bg-white border border-[#DC2626]/30 hover:bg-[#DC2626]/5 rounded-[9px]"
              >
                <Trash2 className="w-4 h-4" />
                Clear Sample Data
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

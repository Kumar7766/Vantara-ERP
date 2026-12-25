import { Plus } from 'lucide-react';
import { useState } from 'react';
import {
  DataTable,
  inputClass,
  labelClass,
  Modal,
  PageHeader,
  primaryBtnClass,
  secondaryBtnClass,
  StatusText,
} from '../components/ui/Primitives';
import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import { useToast } from '../context/ToastContext';
import { generateId } from '../lib/calculations';
import { saveEmployee } from '../lib/erpService';
import { ALL_PERMISSIONS, type Employee } from '../types/erp';

export function EmployeesPage() {
  const { profile, isSuperAdmin } = useAuth();
  const { employees, settings, salesBills, purchaseBills, refreshAll } = useErpData();
  const { notify } = useToast();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    id: '',
    employeeCode: '',
    fullName: '',
    email: '',
    phone: '',
    designation: 'Sales Executive',
    status: 'active' as 'active' | 'inactive',
    permissions: ['sales.view', 'sales.create'] as string[],
    linkedUid: '',
  });

  const activeCount = employees.filter((e) => e.status === 'active').length;
  const capacity = settings.employeeCapacity || 5;

  const openCreate = () => {
    if (activeCount >= capacity) {
      notify('Employee capacity reached', 'error', `Current plan capacity is ${capacity} active employees. Update capacity in Settings if needed.`);
      return;
    }
    setForm({
      id: generateId('emp'),
      employeeCode: `EMP-${String(employees.length + 1).padStart(3, '0')}`,
      fullName: '',
      email: '',
      phone: '',
      designation: 'Sales Executive',
      status: 'active',
      permissions: ['sales.view', 'sales.create'],
      linkedUid: '',
    });
    setEditing(false);
    setOpen(true);
  };

  const openEdit = (e: Employee) => {
    setForm({
      id: e.id,
      employeeCode: e.employeeCode,
      fullName: e.fullName,
      email: e.email,
      phone: e.phone || '',
      designation: e.designation,
      status: e.status,
      permissions: e.permissions,
      linkedUid: e.linkedUid || '',
    });
    setEditing(true);
    setOpen(true);
  };

  const togglePerm = (key: string) => {
    setForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(key)
        ? prev.permissions.filter((p) => p !== key)
        : [...prev.permissions, key],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !isSuperAdmin) return;
    setSaving(true);
    try {
      await saveEmployee(
        {
          id: form.id,
          employeeCode: form.employeeCode.trim().toUpperCase(),
          fullName: form.fullName.trim(),
          email: form.email.trim().toLowerCase(),
          phone: form.phone.trim(),
          designation: form.designation.trim(),
          status: form.status,
          permissions: form.permissions,
          linkedUid: form.linkedUid || undefined,
        },
        !editing,
        profile,
      );
      await refreshAll();
      setOpen(false);
      notify(editing ? 'Employee updated' : 'Employee slot created', 'success');
    } catch (err) {
      notify('Save failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Employee Management"
        description={`Role-based access slots (${activeCount} of ${capacity} active employees used). Employees cannot approve their own transactions.`}
        actions={
          <button type="button" onClick={openCreate} className={primaryBtnClass}>
            <Plus className="w-4 h-4" /> Add Employee
          </button>
        }
      />

      <DataTable
        rows={employees}
        searchPlaceholder="Search name, code, email, or designation..."
        searchFilter={(e, q) =>
          e.fullName.toLowerCase().includes(q) ||
          e.employeeCode.toLowerCase().includes(q) ||
          e.email.toLowerCase().includes(q)
        }
        emptyTitle="No employees configured"
        emptyDescription="Create up to 5 employee accounts with tailored module permissions."
        columns={[
          { key: 'code', label: 'Code', render: (e) => <span className="font-mono text-[12.5px] text-[#64748B]">{e.employeeCode}</span> },
          {
            key: 'name',
            label: 'Employee',
            render: (e) => (
              <div>
                <p className="font-medium text-[#111827]">{e.fullName}</p>
                <p className="text-[12px] text-[#64748B]">{e.email}</p>
              </div>
            ),
          },
          { key: 'role', label: 'Designation', render: (e) => <span>{e.designation}</span> },
          { key: 'perms', label: 'Permissions', render: (e) => <span className="text-[12px] text-[#64748B] font-mono tabular-nums">{e.permissions.length} assigned</span> },
          {
            key: 'activity',
            label: 'Transactions',
            align: 'right',
            render: (e) => {
              const count =
                salesBills.filter((b) => b.createdByName === e.fullName).length +
                purchaseBills.filter((b) => b.createdByName === e.fullName).length;
              return <span className="font-mono tabular-nums">{count}</span>;
            },
          },
          { key: 'status', label: 'Status', render: (e) => <StatusText status={e.status} /> },
          {
            key: 'actions',
            label: 'Manage',
            align: 'right',
            render: (e) => (
              <button type="button" onClick={() => openEdit(e)} className="text-[12.5px] font-medium text-[#2563EB] hover:underline">
                Edit Access
              </button>
            ),
          },
        ]}
      />

      <p className="text-[12px] text-[#64748B] mt-4">
        Authentication uses Google Sign-In for account security and password resets are managed centrally via the employee&apos;s Google Workspace account.
      </p>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit Employee Account' : 'Create Employee Account'}
        subtitle="Employees can prepare drafts and submit for approval, never self-approve."
        footer={
          <>
            <button type="button" onClick={() => setOpen(false)} className={secondaryBtnClass}>Cancel</button>
            <button type="submit" form="emp-form" disabled={saving} className={primaryBtnClass}>
              {saving ? 'Saving...' : 'Save Employee'}
            </button>
          </>
        }
      >
        <form id="emp-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Employee Code</label>
              <input className={`${inputClass} font-mono`} value={form.employeeCode} onChange={(e) => setForm({ ...form, employeeCode: e.target.value })} required />
            </div>
            <div>
              <label className={labelClass}>Full Name</label>
              <input className={inputClass} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
            </div>
            <div>
              <label className={labelClass}>Google Account Email</label>
              <input type="email" className={inputClass} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            </div>
            <div>
              <label className={labelClass}>Phone</label>
              <input className={inputClass} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div>
              <label className={labelClass}>Designation</label>
              <input className={inputClass} value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} required />
            </div>
            <div>
              <label className={labelClass}>Status</label>
              <select className={inputClass} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'active' | 'inactive' })}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label className={labelClass}>Module Permissions</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-[10px] border border-[#E5EAF1] bg-[#F6F8FC]/60">
              {ALL_PERMISSIONS.map((perm) => (
                <label key={perm.key} className="flex items-center gap-2 text-[12.5px] text-[#111827] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.permissions.includes(perm.key)}
                    onChange={() => togglePerm(perm.key)}
                    className="rounded border-[#CBD5E1] text-[#172554] focus:ring-[#2563EB]"
                  />
                  <span>{perm.label}</span>
                </label>
              ))}
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}

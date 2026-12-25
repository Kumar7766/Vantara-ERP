import { Eye, Plus } from 'lucide-react';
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
import { formatCurrency, formatDateDisplay, generateId, INDIAN_STATES } from '../lib/calculations';
import { saveSupplier } from '../lib/erpService';
import type { Supplier } from '../types/erp';

const EMPTY_FORM = {
  id: '',
  code: '',
  name: '',
  contactPerson: '',
  phone: '',
  email: '',
  gstin: '',
  stateCode: '27',
  address: '',
  openingBalance: 0,
  payableBalance: 0,
  status: 'active' as 'active' | 'inactive',
};

export function SuppliersPage() {
  const { profile } = useAuth();
  const { suppliers, purchaseBills, refreshAll } = useErpData();
  const { notify } = useToast();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [viewing, setViewing] = useState<Supplier | null>(null);

  const openCreate = () => {
    setForm({
      ...EMPTY_FORM,
      id: generateId('sup'),
      code: `SUP-${String(suppliers.length + 201).padStart(3, '0')}`,
    });
    setEditing(false);
    setOpen(true);
  };

  const openEdit = (s: Supplier) => {
    setForm({
      id: s.id,
      code: s.code,
      name: s.name,
      contactPerson: s.contactPerson || '',
      phone: s.phone,
      email: s.email || '',
      gstin: s.gstin || '',
      stateCode: s.stateCode,
      address: s.address,
      openingBalance: s.openingBalance || 0,
      payableBalance: s.payableBalance,
      status: s.status,
    });
    setEditing(true);
    setOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const stateName = INDIAN_STATES.find((st) => st.code === form.stateCode)?.name || 'Maharashtra';
    setSaving(true);
    try {
      await saveSupplier(
        {
          id: form.id,
          code: form.code.trim(),
          name: form.name.trim(),
          contactPerson: form.contactPerson.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          gstin: form.gstin.trim().toUpperCase(),
          state: stateName,
          stateCode: form.stateCode,
          address: form.address.trim(),
          openingBalance: Number(form.openingBalance) || 0,
          payableBalance: editing ? form.payableBalance : Number(form.openingBalance) || 0,
          status: form.status,
        },
        !editing,
        profile,
      );
      await refreshAll();
      setOpen(false);
      notify(editing ? 'Supplier updated' : 'Supplier created', 'success');
    } catch (err) {
      notify('Save failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Suppliers"
        description="Vendor master directory, GSTIN verification details, and payable balances."
        actions={
          <button type="button" onClick={openCreate} className={primaryBtnClass}>
            <Plus className="w-4 h-4" />
            Add Supplier
          </button>
        }
      />

      <DataTable
        rows={suppliers}
        searchPlaceholder="Search by supplier name, code, or GSTIN..."
        searchFilter={(s, q) =>
          s.name.toLowerCase().includes(q) ||
          s.code.toLowerCase().includes(q) ||
          (s.gstin || '').toLowerCase().includes(q)
        }
        emptyTitle="No suppliers yet"
        emptyDescription="Add wholesale vendors to track purchases and inward inventory."
        columns={[
          { key: 'code', label: 'Code', render: (s) => <span className="font-mono text-[12.5px] text-[#64748B]">{s.code}</span> },
          {
            key: 'name',
            label: 'Supplier',
            render: (s) => (
              <div>
                <p className="font-medium text-[#111827]">{s.name}</p>
                <p className="text-[12px] text-[#64748B]">{s.state} · {s.phone}</p>
              </div>
            ),
          },
          { key: 'gstin', label: 'GSTIN', render: (s) => <span className="font-mono text-[12.5px]">{s.gstin || 'Unregistered'}</span> },
          {
            key: 'payable',
            label: 'Payable Balance',
            align: 'right',
            render: (s) => <span className="font-mono tabular-nums font-medium">{formatCurrency(s.payableBalance)}</span>,
          },
          { key: 'status', label: 'Status', render: (s) => <StatusText status={s.status} /> },
          {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (s) => (
              <div className="inline-flex items-center gap-2">
                <button type="button" onClick={() => setViewing(s)} className="text-[12.5px] font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5" /> History
                </button>
                <button type="button" onClick={() => openEdit(s)} className="text-[12.5px] font-medium text-[#475569] hover:text-[#111827]">
                  Edit
                </button>
              </div>
            ),
          },
        ]}
      />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit Supplier' : 'Add Supplier'}
        footer={
          <>
            <button type="button" onClick={() => setOpen(false)} className={secondaryBtnClass}>Cancel</button>
            <button type="submit" form="supplier-form" disabled={saving} className={primaryBtnClass}>
              {saving ? 'Saving...' : 'Save Supplier'}
            </button>
          </>
        }
      >
        <form id="supplier-form" onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Supplier Code</label>
            <input className={inputClass} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
          </div>
          <div>
            <label className={labelClass}>Business Name</label>
            <input className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div>
            <label className={labelClass}>Contact Person</label>
            <input className={inputClass} value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} />
          </div>
          <div>
            <label className={labelClass}>Phone</label>
            <input className={inputClass} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
          </div>
          <div>
            <label className={labelClass}>Email</label>
            <input type="email" className={inputClass} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label className={labelClass}>GSTIN</label>
            <input className={`${inputClass} font-mono uppercase`} value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} />
          </div>
          <div>
            <label className={labelClass}>State</label>
            <select className={inputClass} value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value })}>
              {INDIAN_STATES.map((s) => (
                <option key={s.code} value={s.code}>{s.code} — {s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Status</label>
            <select className={inputClass} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'active' | 'inactive' })}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass}>Address</label>
            <input className={inputClass} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} required />
          </div>
          {!editing && (
            <div>
              <label className={labelClass}>Opening Payable (INR)</label>
              <input type="number" className={`${inputClass} font-mono tabular-nums`} value={form.openingBalance} onChange={(e) => setForm({ ...form, openingBalance: Number(e.target.value) })} />
            </div>
          )}
        </form>
      </Modal>

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? viewing.name : ''}
        subtitle={viewing ? `${viewing.code} · Payable: ${formatCurrency(viewing.payableBalance)}` : ''}
        maxWidth="max-w-3xl"
      >
        {viewing && (
          <div className="rounded-[10px] border border-[#E5EAF1] overflow-hidden">
            <table className="w-full text-[12.5px] text-left">
              <thead className="bg-[#F6F8FC] border-b border-[#E5EAF1] text-[#64748B]">
                <tr>
                  <th className="px-3 py-2">Bill #</th>
                  <th className="px-3 py-2">Supplier Inv #</th>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF1]">
                {purchaseBills.filter((b) => b.supplierId === viewing.id).map((b) => (
                  <tr key={b.id}>
                    <td className="px-3 py-2 font-mono">{b.billNumber}</td>
                    <td className="px-3 py-2 text-[#64748B] font-mono">{b.supplierInvoiceNumber}</td>
                    <td className="px-3 py-2 text-[#64748B]">{formatDateDisplay(b.invoiceDate)}</td>
                    <td className="px-3 py-2"><StatusText status={b.status} /></td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">{formatCurrency(b.grandTotal)}</td>
                  </tr>
                ))}
                {purchaseBills.filter((b) => b.supplierId === viewing.id).length === 0 && (
                  <tr><td colSpan={5} className="px-3 py-6 text-center text-[#64748B]">No purchase bills recorded.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}

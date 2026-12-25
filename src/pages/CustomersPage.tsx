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
import { saveCustomer } from '../lib/erpService';
import type { Customer } from '../types/erp';

const EMPTY_FORM = {
  id: '',
  code: '',
  name: '',
  contactPerson: '',
  phone: '',
  email: '',
  gstin: '',
  stateCode: '27',
  billingAddress: '',
  shippingAddress: '',
  creditLimit: 250000,
  openingBalance: 0,
  outstandingBalance: 0,
  status: 'active' as 'active' | 'inactive',
};

export function CustomersPage() {
  const { profile, isSuperAdmin } = useAuth();
  const { customers, salesBills, moneyReceipts, refreshAll } = useErpData();
  const { notify } = useToast();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [viewing, setViewing] = useState<Customer | null>(null);

  const openCreate = () => {
    setForm({
      ...EMPTY_FORM,
      id: generateId('cust'),
      code: `CUST-${String(customers.length + 101).padStart(3, '0')}`,
    });
    setEditing(false);
    setOpen(true);
  };

  const openEdit = (c: Customer) => {
    setForm({
      id: c.id,
      code: c.code,
      name: c.name,
      contactPerson: c.contactPerson || '',
      phone: c.phone,
      email: c.email || '',
      gstin: c.gstin || '',
      stateCode: c.stateCode,
      billingAddress: c.billingAddress,
      shippingAddress: c.shippingAddress || c.billingAddress,
      creditLimit: c.creditLimit,
      openingBalance: c.openingBalance || 0,
      outstandingBalance: c.outstandingBalance,
      status: c.status,
    });
    setEditing(true);
    setOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!form.name.trim() || !form.phone.trim() || !form.billingAddress.trim()) {
      notify('Missing required fields', 'error', 'Name, phone, and billing address are required.');
      return;
    }
    const stateName = INDIAN_STATES.find((s) => s.code === form.stateCode)?.name || 'Maharashtra';
    setSaving(true);
    try {
      await saveCustomer(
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
          billingAddress: form.billingAddress.trim(),
          shippingAddress: (form.shippingAddress || form.billingAddress).trim(),
          creditLimit: Number(form.creditLimit) || 0,
          openingBalance: Number(form.openingBalance) || 0,
          outstandingBalance: editing ? form.outstandingBalance : Number(form.openingBalance) || 0,
          status: form.status,
        },
        !editing,
        profile,
      );
      await refreshAll();
      setOpen(false);
      notify(editing ? 'Customer updated' : 'Customer created', 'success');
    } catch (err) {
      notify('Save failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Customers"
        description="Wholesale buyer directory, GSTIN records, credit limits, and live receivables."
        actions={
          <button type="button" onClick={openCreate} className={primaryBtnClass}>
            <Plus className="w-4 h-4" />
            Add Customer
          </button>
        }
      />

      <DataTable
        rows={customers}
        searchPlaceholder="Search by name, code, GSTIN, or phone..."
        searchFilter={(c, q) =>
          c.name.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q) ||
          (c.gstin || '').toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q)
        }
        emptyTitle="No customers yet"
        emptyDescription="Add wholesale customers to start raising GST and Non-GST invoices."
        emptyAction={
          <button type="button" onClick={openCreate} className={primaryBtnClass}>
            Add First Customer
          </button>
        }
        columns={[
          { key: 'code', label: 'Code', render: (c) => <span className="font-mono text-[12.5px] text-[#64748B]">{c.code}</span> },
          {
            key: 'name',
            label: 'Customer',
            render: (c) => (
              <div>
                <p className="font-medium text-[#111827]">{c.name}</p>
                <p className="text-[12px] text-[#64748B]">{c.state} · {c.phone}</p>
              </div>
            ),
          },
          { key: 'gstin', label: 'GSTIN', render: (c) => <span className="font-mono text-[12.5px]">{c.gstin || 'Unregistered'}</span> },
          {
            key: 'creditLimit',
            label: 'Credit Limit',
            align: 'right',
            render: (c) => <span className="font-mono tabular-nums">{formatCurrency(c.creditLimit)}</span>,
          },
          {
            key: 'outstanding',
            label: 'Receivable',
            align: 'right',
            render: (c) => (
              <span className={`font-mono tabular-nums font-medium ${c.outstandingBalance > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
                {formatCurrency(c.outstandingBalance)}
              </span>
            ),
          },
          { key: 'status', label: 'Status', render: (c) => <StatusText status={c.status} /> },
          {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (c) => (
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewing(c)}
                  className="text-[12.5px] font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Ledger
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(c)}
                  className="text-[12.5px] font-medium text-[#475569] hover:text-[#111827]"
                >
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
        title={editing ? 'Edit Customer' : 'Add Customer'}
        subtitle="Customer GSTIN and state code determine CGST/SGST vs IGST automatically."
        footer={
          <>
            <button type="button" onClick={() => setOpen(false)} className={secondaryBtnClass}>Cancel</button>
            <button type="submit" form="customer-form" disabled={saving} className={primaryBtnClass}>
              {saving ? 'Saving...' : 'Save Customer'}
            </button>
          </>
        }
      >
        <form id="customer-form" onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Customer Code</label>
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
            <input className={`${inputClass} font-mono uppercase`} value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} placeholder="27AADCS1234A1Z2" />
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
            <label className={labelClass}>Billing Address</label>
            <input className={inputClass} value={form.billingAddress} onChange={(e) => setForm({ ...form, billingAddress: e.target.value })} required />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass}>Shipping Address</label>
            <input className={inputClass} value={form.shippingAddress} onChange={(e) => setForm({ ...form, shippingAddress: e.target.value })} />
          </div>
          <div>
            <label className={labelClass}>Credit Limit (INR)</label>
            <input
              type="number"
              min="0"
              disabled={editing && !isSuperAdmin}
              className={`${inputClass} font-mono tabular-nums`}
              value={form.creditLimit}
              onChange={(e) => setForm({ ...form, creditLimit: Number(e.target.value) })}
            />
          </div>
          {!editing && (
            <div>
              <label className={labelClass}>Opening Balance (INR)</label>
              <input
                type="number"
                className={`${inputClass} font-mono tabular-nums`}
                value={form.openingBalance}
                onChange={(e) => setForm({ ...form, openingBalance: Number(e.target.value) })}
              />
            </div>
          )}
        </form>
      </Modal>

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? viewing.name : ''}
        subtitle={viewing ? `${viewing.code} · GSTIN: ${viewing.gstin || 'Unregistered'} · Outstanding: ${formatCurrency(viewing.outstandingBalance)}` : ''}
        maxWidth="max-w-3xl"
      >
        {viewing && (
          <div className="space-y-6">
            <div>
              <h3 className="text-[13.5px] font-semibold text-[#111827] mb-2">Sales Bills</h3>
              <div className="rounded-[10px] border border-[#E5EAF1] overflow-hidden">
                <table className="w-full text-[12.5px] text-left">
                  <thead className="bg-[#F6F8FC] border-b border-[#E5EAF1] text-[#64748B]">
                    <tr>
                      <th className="px-3 py-2">Invoice #</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-right">Total</th>
                      <th className="px-3 py-2 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5EAF1]">
                    {salesBills.filter((b) => b.customerId === viewing.id).map((b) => (
                      <tr key={b.id}>
                        <td className="px-3 py-2 font-mono">{b.invoiceNumber}</td>
                        <td className="px-3 py-2 text-[#64748B]">{formatDateDisplay(b.invoiceDate)}</td>
                        <td className="px-3 py-2"><StatusText status={b.status} /></td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{formatCurrency(b.grandTotal)}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{formatCurrency(b.balanceAmount)}</td>
                      </tr>
                    ))}
                    {salesBills.filter((b) => b.customerId === viewing.id).length === 0 && (
                      <tr><td colSpan={5} className="px-3 py-6 text-center text-[#64748B]">No invoices recorded.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            <div>
              <h3 className="text-[13.5px] font-semibold text-[#111827] mb-2">Payment History</h3>
              <div className="rounded-[10px] border border-[#E5EAF1] overflow-hidden">
                <table className="w-full text-[12.5px] text-left">
                  <thead className="bg-[#F6F8FC] border-b border-[#E5EAF1] text-[#64748B]">
                    <tr>
                      <th className="px-3 py-2">Receipt #</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Mode</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5EAF1]">
                    {moneyReceipts.filter((r) => r.customerId === viewing.id).map((r) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2 font-mono">{r.receiptNumber}</td>
                        <td className="px-3 py-2 text-[#64748B]">{formatDateDisplay(r.receiptDate)}</td>
                        <td className="px-3 py-2">{r.paymentMode}</td>
                        <td className="px-3 py-2"><StatusText status={r.status} /></td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{formatCurrency(r.amount)}</td>
                      </tr>
                    ))}
                    {moneyReceipts.filter((r) => r.customerId === viewing.id).length === 0 && (
                      <tr><td colSpan={5} className="px-3 py-6 text-center text-[#64748B]">No receipts recorded.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

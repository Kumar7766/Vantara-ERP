import { Download, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  DataTable,
  inputClass,
  labelClass,
  PageHeader,
  primaryBtnClass,
  royalBtnClass,
  secondaryBtnClass,
  StatusText,
} from '../components/ui/Primitives';
import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDateDisplay, generateDocNumber, generateId, round2, todayISO } from '../lib/calculations';
import { saveMoneyReceipt } from '../lib/erpService';
import { downloadMoneyReceiptPdf, exportRowsToCsv, exportRowsToExcel } from '../lib/exporters';
import type { AppRoute, PaymentMode, ReceiptAllocation } from '../types/erp';

export function ReceiptsPage({
  mode,
  onNavigate,
}: {
  mode: 'create' | 'register';
  onNavigate: (r: AppRoute) => void;
}) {
  const { profile } = useAuth();
  const { moneyReceipts, customers, salesBills, settings, refreshAll } = useErpData();
  const { notify } = useToast();

  const [receiptNumber, setReceiptNumber] = useState(() =>
    generateDocNumber(settings.receiptPrefix, moneyReceipts.length + 1),
  );
  const [receiptDate, setReceiptDate] = useState(todayISO());
  const [customerId, setCustomerId] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('Bank');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [amount, setAmount] = useState<number>(0);
  const [remarks, setRemarks] = useState('');
  const [allocMap, setAllocMap] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);

  const selectedCustomer = customers.find((c) => c.id === customerId);
  const openInvoices = useMemo(
    () =>
      salesBills.filter(
        (b) => b.customerId === customerId && b.status === 'approved' && b.balanceAmount > 0,
      ),
    [salesBills, customerId],
  );

  const totalAllocated = round2(
    Object.values(allocMap).reduce((acc, v) => acc + Math.max(0, Number(v) || 0), 0),
  );
  const unallocated = round2(Math.max(0, (Number(amount) || 0) - totalAllocated));

  const autoAllocate = () => {
    let remaining = Number(amount) || 0;
    const next: Record<string, number> = {};
    for (const inv of openInvoices) {
      if (remaining <= 0) break;
      const take = round2(Math.min(remaining, inv.balanceAmount));
      next[inv.id] = take;
      remaining = round2(remaining - take);
    }
    setAllocMap(next);
  };

  const persist = async (status: 'draft' | 'pending_approval') => {
    if (!profile) return;
    if (!selectedCustomer || (Number(amount) || 0) <= 0) {
      notify('Invalid receipt', 'error', 'Select a customer and enter a payment amount greater than zero.');
      return;
    }
    if (totalAllocated > Number(amount) + 0.01) {
      notify('Allocation exceeds amount', 'error', 'Total allocated amount cannot exceed receipt amount.');
      return;
    }

    const allocations: ReceiptAllocation[] = openInvoices
      .filter((inv) => (Number(allocMap[inv.id]) || 0) > 0)
      .map((inv) => ({
        salesBillId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        invoiceDate: inv.invoiceDate,
        invoiceTotal: inv.grandTotal,
        previousPaid: inv.paidAmount,
        allocatedAmount: round2(Number(allocMap[inv.id])),
      }));

    setSaving(true);
    try {
      await saveMoneyReceipt(
        {
          id: generateId('rcp'),
          receiptNumber: receiptNumber.trim() || generateDocNumber(settings.receiptPrefix, moneyReceipts.length + 1),
          receiptDate,
          customerId: selectedCustomer.id,
          customerName: selectedCustomer.name,
          paymentMode,
          referenceNumber: referenceNumber.trim(),
          amount: round2(Number(amount)),
          allocations,
          unallocatedAmount: unallocated,
          remarks: remarks.trim(),
          status,
          idempotencyKey: generateId('idem'),
          tallySyncStatus: 'not_queued',
        },
        true,
        profile,
      );
      await refreshAll();
      notify(status === 'pending_approval' ? 'Receipt submitted for approval' : 'Receipt draft saved', 'success');
      setCustomerId('');
      setAmount(0);
      setAllocMap({});
      setReferenceNumber('');
      setRemarks('');
      setReceiptNumber(generateDocNumber(settings.receiptPrefix, moneyReceipts.length + 2));
      onNavigate('receipts-register');
    } catch (err) {
      notify('Save failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  if (mode === 'create') {
    return (
      <div>
        <PageHeader
          title="Create Money Receipt"
          description="Record partial or full payments and allocate across multiple open invoices."
          actions={
            <button type="button" onClick={() => onNavigate('receipts-register')} className={secondaryBtnClass}>
              Back to Register
            </button>
          }
        />

        <div className="space-y-5">
          <div className="rounded-[12px] border border-[#E5EAF1] bg-white p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Receipt Number</label>
              <input className={`${inputClass} font-mono`} value={receiptNumber} onChange={(e) => setReceiptNumber(e.target.value)} />
            </div>
            <div>
              <label className={labelClass}>Receipt Date</label>
              <input type="date" className={inputClass} value={receiptDate} onChange={(e) => setReceiptDate(e.target.value)} />
            </div>
            <div>
              <label className={labelClass}>Customer</label>
              <select className={inputClass} value={customerId} onChange={(e) => { setCustomerId(e.target.value); setAllocMap({}); }}>
                <option value="">Select customer...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} · Due {formatCurrency(c.outstandingBalance)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Payment Amount (INR)</label>
              <input type="number" min="0" step="0.01" className={`${inputClass} font-mono tabular-nums`} value={amount || ''} onChange={(e) => setAmount(Number(e.target.value))} placeholder="0.00" />
            </div>
            <div>
              <label className={labelClass}>Payment Mode</label>
              <div className="flex items-center gap-1 p-1 bg-[#F6F8FC] border border-[#E5EAF1] rounded-[8px] h-9">
                {(['Cash', 'Bank', 'UPI'] as PaymentMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMode(m)}
                    className={`flex-1 h-7 text-[12px] font-medium rounded-[6px] ${
                      paymentMode === m ? 'bg-[#172554] text-white' : 'text-[#64748B]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className={labelClass}>Transaction Ref / UTR</label>
              <input className={`${inputClass} font-mono`} value={referenceNumber} onChange={(e) => setReferenceNumber(e.target.value)} placeholder="NEFT / UPI Ref ID" />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className={labelClass}>Remarks</label>
              <input className={inputClass} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Optional payment remarks..." />
            </div>
          </div>

          <div className="rounded-[12px] border border-[#E5EAF1] bg-white overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E5EAF1]">
              <div>
                <h2 className="text-[14.5px] font-semibold text-[#111827]">Invoice Allocation</h2>
                <p className="text-[12px] text-[#64748B]">
                  Outstanding balances update after Super Admin approval.
                </p>
              </div>
              {openInvoices.length > 0 && amount > 0 && (
                <button type="button" onClick={autoAllocate} className={secondaryBtnClass}>
                  Auto-allocate FIFO
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px] text-left">
                <thead className="bg-[#F6F8FC] border-b border-[#E5EAF1] text-[#64748B]">
                  <tr>
                    <th className="px-4 py-2.5">Invoice #</th>
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5 text-right">Invoice Total</th>
                    <th className="px-4 py-2.5 text-right">Already Paid</th>
                    <th className="px-4 py-2.5 text-right">Balance Due</th>
                    <th className="px-4 py-2.5 text-right w-40">Allocate Now</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF1]">
                  {openInvoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-4 py-2.5 font-mono font-medium text-[#172554]">{inv.invoiceNumber}</td>
                      <td className="px-4 py-2.5 text-[#64748B]">{formatDateDisplay(inv.invoiceDate)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCurrency(inv.grandTotal)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#16A34A]">{formatCurrency(inv.paidAmount)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium text-[#DC2626]">{formatCurrency(inv.balanceAmount)}</td>
                      <td className="px-4 py-2.5">
                        <input
                          type="number"
                          min="0"
                          max={inv.balanceAmount}
                          step="0.01"
                          className="w-full h-8 px-2 text-right font-mono tabular-nums border border-[#E5EAF1] rounded-[6px]"
                          value={allocMap[inv.id] ?? ''}
                          onChange={(e) =>
                            setAllocMap((prev) => ({
                              ...prev,
                              [inv.id]: Math.min(inv.balanceAmount, Math.max(0, Number(e.target.value))),
                            }))
                          }
                        />
                      </td>
                    </tr>
                  ))}
                  {openInvoices.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-[#64748B]">
                        {customerId ? 'No open approved invoices for this customer. Receipt will be saved as advance / on-account.' : 'Select a customer to view open invoices.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end">
            <div className="w-full max-w-sm rounded-[12px] border border-[#E5EAF1] bg-white p-5 space-y-2 text-[13px]">
              <div className="flex justify-between"><span className="text-[#64748B]">Receipt Amount</span><span className="font-mono tabular-nums font-semibold">{formatCurrency(amount || 0)}</span></div>
              <div className="flex justify-between"><span className="text-[#64748B]">Allocated</span><span className="font-mono tabular-nums text-[#16A34A]">{formatCurrency(totalAllocated)}</span></div>
              <div className="flex justify-between pt-2 border-t border-[#E5EAF1]"><span className="text-[#64748B]">Unallocated / On-Account</span><span className="font-mono tabular-nums">{formatCurrency(unallocated)}</span></div>
              <div className="pt-3 space-y-2">
                <button type="button" disabled={saving} onClick={() => persist('pending_approval')} className={`${royalBtnClass} w-full`}>{saving ? 'Submitting...' : 'Submit for Approval'}</button>
                <button type="button" disabled={saving} onClick={() => persist('draft')} className={`${secondaryBtnClass} w-full`}>Save Draft</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Receipt Register"
        description="Customer payment collections, invoice allocations, and downloadable receipt PDFs."
        actions={
          <>
            <button type="button" onClick={() => exportRowsToExcel('receipt-register', 'Receipts', ['Receipt #', 'Date', 'Customer', 'Mode', 'Ref', 'Amount', 'Status'], moneyReceipts.map((r) => [r.receiptNumber, r.receiptDate, r.customerName, r.paymentMode, r.referenceNumber || '', r.amount, r.status]))} className={secondaryBtnClass}>
              <Download className="w-4 h-4" /> Excel
            </button>
            <button type="button" onClick={() => exportRowsToCsv('receipt-register', ['Receipt #', 'Date', 'Customer', 'Mode', 'Amount', 'Status'], moneyReceipts.map((r) => [r.receiptNumber, r.receiptDate, r.customerName, r.paymentMode, r.amount, r.status]))} className={secondaryBtnClass}>CSV</button>
            <button type="button" onClick={() => onNavigate('receipts-create')} className={primaryBtnClass}>
              <Plus className="w-4 h-4" /> Create Receipt
            </button>
          </>
        }
      />

      <DataTable
        rows={moneyReceipts}
        searchPlaceholder="Search receipt #, customer, or reference..."
        searchFilter={(r, q) =>
          r.receiptNumber.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          (r.referenceNumber || '').toLowerCase().includes(q)
        }
        columns={[
          { key: 'number', label: 'Receipt #', render: (r) => <span className="font-mono font-medium text-[#172554]">{r.receiptNumber}</span> },
          { key: 'date', label: 'Date', render: (r) => <span className="text-[#64748B] whitespace-nowrap">{formatDateDisplay(r.receiptDate)}</span> },
          { key: 'customer', label: 'Customer', render: (r) => <span className="font-medium">{r.customerName}</span> },
          { key: 'mode', label: 'Mode / Ref', render: (r) => <div><p>{r.paymentMode}</p><p className="text-[11px] font-mono text-[#64748B]">{r.referenceNumber || '—'}</p></div> },
          { key: 'alloc', label: 'Invoices', render: (r) => <span className="text-[#64748B] text-[12.5px]">{r.allocations.length > 0 ? r.allocations.map((a) => a.invoiceNumber).join(', ') : 'On-account'}</span> },
          { key: 'status', label: 'Status', render: (r) => <StatusText status={r.status} /> },
          { key: 'amount', label: 'Amount', align: 'right', render: (r) => <span className="font-mono tabular-nums font-semibold text-[#16A34A]">{formatCurrency(r.amount)}</span> },
          {
            key: 'pdf',
            label: 'PDF',
            align: 'right',
            render: (r) => (
              <button type="button" onClick={() => downloadMoneyReceiptPdf(r, settings)} className="text-[12.5px] font-medium text-[#2563EB] hover:underline">
                Download
              </button>
            ),
          },
        ]}
      />
    </div>
  );
}

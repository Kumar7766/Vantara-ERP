import { Check, Eye, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  DataTable,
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
import { formatCurrency, formatDateDisplay, timestampToDateString } from '../lib/calculations';
import { approveOrRejectDocument } from '../lib/erpService';
import type { ApprovalDocType, DeliveryChallan, MoneyReceipt, PurchaseBill, SalesBill } from '../types/erp';

interface ApprovalRow {
  id: string;
  docId: string;
  docType: ApprovalDocType;
  typeLabel: string;
  docNumber: string;
  party: string;
  employeeName: string;
  amount: number;
  date: string;
  status: string;
  raw: SalesBill | PurchaseBill | MoneyReceipt | DeliveryChallan;
}

export function ApprovalsPage() {
  const { profile, isSuperAdmin } = useAuth();
  const { salesBills, purchaseBills, moneyReceipts, deliveryChallans, approvalHistory, refreshAll } = useErpData();
  const { notify } = useToast();

  const [tab, setTab] = useState<'all' | 'pending_approval' | 'approved' | 'rejected'>('pending_approval');
  const [selected, setSelected] = useState<ApprovalRow | null>(null);
  const [remarks, setRemarks] = useState('');
  const [processing, setProcessing] = useState(false);

  const allRows = useMemo<ApprovalRow[]>(() => {
    const out: ApprovalRow[] = [];
    salesBills.forEach((b) =>
      out.push({
        id: `sb_${b.id}`,
        docId: b.id,
        docType: 'sales_bill',
        typeLabel: 'Sales Bill',
        docNumber: b.invoiceNumber,
        party: b.customerName,
        employeeName: b.createdByName,
        amount: b.grandTotal,
        date: b.invoiceDate,
        status: b.status,
        raw: b,
      }),
    );
    purchaseBills.forEach((b) =>
      out.push({
        id: `pb_${b.id}`,
        docId: b.id,
        docType: 'purchase_bill',
        typeLabel: 'Purchase Bill',
        docNumber: b.billNumber,
        party: b.supplierName,
        employeeName: b.createdByName,
        amount: b.grandTotal,
        date: b.invoiceDate,
        status: b.status,
        raw: b,
      }),
    );
    moneyReceipts.forEach((r) =>
      out.push({
        id: `rcp_${r.id}`,
        docId: r.id,
        docType: 'money_receipt',
        typeLabel: 'Money Receipt',
        docNumber: r.receiptNumber,
        party: r.customerName,
        employeeName: r.createdByName,
        amount: r.amount,
        date: r.receiptDate,
        status: r.status,
        raw: r,
      }),
    );
    deliveryChallans.forEach((c) =>
      out.push({
        id: `dc_${c.id}`,
        docId: c.id,
        docType: 'delivery_challan',
        typeLabel: 'Delivery Challan',
        docNumber: c.challanNumber,
        party: c.customerName,
        employeeName: c.createdByName,
        amount: 0,
        date: c.challanDate,
        status: c.status,
        raw: c,
      }),
    );
    return out.sort((a, b) => b.date.localeCompare(a.date));
  }, [salesBills, purchaseBills, moneyReceipts, deliveryChallans]);

  const filtered = useMemo(() => {
    if (tab === 'all') return allRows;
    return allRows.filter((r) => r.status === tab);
  }, [allRows, tab]);

  const handleDecision = async (decision: 'approved' | 'rejected') => {
    if (!profile || !selected) return;
    if (!isSuperAdmin) {
      notify('Restricted action', 'error', 'Only Super Admin can approve or reject documents.');
      return;
    }
    if (decision === 'rejected' && !remarks.trim()) {
      notify('Rejection remarks required', 'error', 'Please explain what the employee needs to correct.');
      return;
    }
    setProcessing(true);
    try {
      await approveOrRejectDocument({
        docType: selected.docType,
        docData: selected.raw,
        decision,
        remarks: remarks.trim(),
        actor: profile,
      });
      await refreshAll();
      notify(
        decision === 'approved' ? `${selected.docNumber} approved & posted` : `${selected.docNumber} rejected`,
        decision === 'approved' ? 'success' : 'info',
        decision === 'approved' && selected.docType !== 'delivery_challan'
          ? 'Inventory/balances updated and Tally voucher queued.'
          : undefined,
      );
      setSelected(null);
      setRemarks('');
    } catch (err) {
      notify('Decision failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setProcessing(false);
    }
  };

  const docHistory = selected
    ? approvalHistory.filter((h) => h.docType === selected.docType && h.docId === selected.docId)
    : [];

  return (
    <div>
      <PageHeader
        title="Super Admin Approval Panel"
        description="Review submitted documents before stock posting, ledger balance updates, and Tally voucher queueing."
      />

      <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#E5EAF1] rounded-[10px] mb-5 flex-wrap">
        {([
          ['all', `All Requests (${allRows.length})`],
          ['pending_approval', `Pending (${allRows.filter((r) => r.status === 'pending_approval').length})`],
          ['approved', `Approved (${allRows.filter((r) => r.status === 'approved').length})`],
          ['rejected', `Rejected (${allRows.filter((r) => r.status === 'rejected').length})`],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-1.5 text-[12.5px] font-medium rounded-[7px] transition-colors whitespace-nowrap ${
              tab === key ? 'bg-[#172554] text-white' : 'text-[#64748B] hover:text-[#111827]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <DataTable
        rows={filtered}
        searchPlaceholder="Search document #, party, or employee..."
        searchFilter={(r, q) =>
          r.docNumber.toLowerCase().includes(q) ||
          r.party.toLowerCase().includes(q) ||
          r.employeeName.toLowerCase().includes(q) ||
          r.typeLabel.toLowerCase().includes(q)
        }
        emptyTitle="No requests in this queue"
        emptyDescription="Submitted sales bills, purchase bills, money receipts, and delivery challans will appear here."
        columns={[
          { key: 'doc', label: 'Document #', render: (r) => <span className="font-mono font-medium text-[#172554]">{r.docNumber}</span> },
          { key: 'type', label: 'Type', render: (r) => <span className="text-[#64748B]">{r.typeLabel}</span> },
          { key: 'emp', label: 'Employee', render: (r) => <span>{r.employeeName}</span> },
          { key: 'party', label: 'Customer / Supplier', render: (r) => <span className="font-medium">{r.party}</span> },
          { key: 'date', label: 'Submission Date', render: (r) => <span className="text-[#64748B] whitespace-nowrap">{formatDateDisplay(r.date)}</span> },
          { key: 'amount', label: 'Amount', align: 'right', render: (r) => <span className="font-mono tabular-nums font-semibold">{r.amount > 0 ? formatCurrency(r.amount) : 'Operational'}</span> },
          { key: 'status', label: 'Status', render: (r) => <StatusText status={r.status} /> },
          {
            key: 'review',
            label: 'Action',
            align: 'right',
            render: (r) => (
              <button
                type="button"
                onClick={() => { setSelected(r); setRemarks(''); }}
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#2563EB] hover:underline"
              >
                <Eye className="w-3.5 h-3.5" />
                {r.status === 'pending_approval' ? 'Review' : 'Preview'}
              </button>
            ),
          },
        ]}
      />

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.typeLabel} · ${selected.docNumber}` : ''}
        subtitle={selected ? `Prepared by ${selected.employeeName} · Party: ${selected.party}` : ''}
        maxWidth="max-w-3xl"
        footer={
          selected?.status === 'pending_approval' && isSuperAdmin ? (
            <>
              <button type="button" onClick={() => setSelected(null)} className={secondaryBtnClass}>Close</button>
              <button
                type="button"
                disabled={processing}
                onClick={() => handleDecision('rejected')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-[9px] disabled:opacity-50"
              >
                <X className="w-4 h-4" /> Reject
              </button>
              <button type="button" disabled={processing} onClick={() => handleDecision('approved')} className={primaryBtnClass}>
                <Check className="w-4 h-4" /> {processing ? 'Posting...' : 'Approve & Post'}
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setSelected(null)} className={secondaryBtnClass}>Close</button>
          )
        }
      >
        {selected && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[12.5px]">
              <div>
                <p className="text-[#64748B]">Document Date</p>
                <p className="font-medium mt-0.5">{formatDateDisplay(selected.date)}</p>
              </div>
              <div>
                <p className="text-[#64748B]">Status</p>
                <div className="mt-0.5"><StatusText status={selected.status} /></div>
              </div>
              <div>
                <p className="text-[#64748B]">Amount</p>
                <p className="font-mono font-semibold mt-0.5">{selected.amount > 0 ? formatCurrency(selected.amount) : 'N/A'}</p>
              </div>
              <div>
                <p className="text-[#64748B]">Tally Impact</p>
                <p className="font-medium mt-0.5">
                  {selected.docType === 'delivery_challan'
                    ? 'Operational only'
                    : selected.docType === 'sales_bill'
                      ? 'Sales Voucher'
                      : selected.docType === 'purchase_bill'
                        ? 'Purchase Voucher'
                        : 'Receipt Voucher'}
                </p>
              </div>
            </div>

            {/* Line item preview */}
            {'items' in selected.raw && selected.raw.items.length > 0 && (
              <div className="rounded-[8px] border border-[#E5EAF1] overflow-hidden">
                <table className="w-full text-[12.5px] text-left">
                  <thead className="bg-[#F6F8FC] border-b border-[#E5EAF1] text-[#64748B]">
                    <tr>
                      <th className="px-3 py-2">Product</th>
                      <th className="px-3 py-2">HSN</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      {'rate' in selected.raw.items[0] && (
                        <>
                          <th className="px-3 py-2 text-right">Rate</th>
                          <th className="px-3 py-2 text-right">Total</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5EAF1]">
                    {selected.raw.items.map((it, i) => (
                      <tr key={i}>
                        <td className="px-3 py-2 font-medium">{it.name}</td>
                        <td className="px-3 py-2 font-mono text-[#64748B]">{it.hsnCode}</td>
                        <td className="px-3 py-2 text-right font-mono">{it.qty} {it.unit}</td>
                        {'rate' in it && (
                          <>
                            <td className="px-3 py-2 text-right font-mono">{formatCurrency(it.rate)}</td>
                            <td className="px-3 py-2 text-right font-mono font-semibold">{formatCurrency(it.lineTotal)}</td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {selected.docType === 'money_receipt' && (
              <div className="text-[13px] rounded-[8px] border border-[#E5EAF1] p-4 space-y-1.5">
                <p><span className="text-[#64748B]">Payment Mode:</span> {(selected.raw as MoneyReceipt).paymentMode}</p>
                <p><span className="text-[#64748B]">Reference:</span> <span className="font-mono">{(selected.raw as MoneyReceipt).referenceNumber || '—'}</span></p>
                <p><span className="text-[#64748B]">Allocations:</span> {(selected.raw as MoneyReceipt).allocations.map((a) => `${a.invoiceNumber} (${formatCurrency(a.allocatedAmount)})`).join(', ') || 'On-account / Advance'}</p>
              </div>
            )}

            {selected.docType === 'sales_bill' && (selected.raw as SalesBill).linkedChallanNumber && (
              <p className="text-[12.5px] text-[#2563EB]">
                Linked Delivery Challan: {(selected.raw as SalesBill).linkedChallanNumber}. Stock will not be deducted a second time if the challan already posted stock.
              </p>
            )}

            {selected.status === 'pending_approval' && isSuperAdmin && (
              <div>
                <label className={labelClass}>Approval / Rejection Remarks (Required to reject)</label>
                <textarea
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full p-3 text-[13px] border border-[#E5EAF1] rounded-[8px] focus:border-[#2563EB] focus:outline-none"
                  placeholder="Enter verification notes or correction instructions..."
                />
              </div>
            )}

            {docHistory.length > 0 && (
              <div>
                <h4 className="text-[13px] font-semibold text-[#111827] mb-2">Transaction Approval History</h4>
                <div className="space-y-2">
                  {docHistory.map((h) => (
                    <div key={h.id} className="flex items-center justify-between text-[12px] py-2 border-b border-[#E5EAF1] last:border-b-0">
                      <div>
                        <span className="font-medium text-[#111827]">{h.actorName}</span>
                        <span className="text-[#64748B]"> · {h.remarks || h.action}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <StatusText status={h.action} />
                        <span className="text-[#64748B] font-mono text-[11px]">{timestampToDateString(h.createdAt)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

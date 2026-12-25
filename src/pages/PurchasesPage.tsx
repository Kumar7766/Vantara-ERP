import { Download, Plus, Trash2 } from 'lucide-react';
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
import {
  computeBillTotals,
  computeLineItem,
  formatCurrency,
  formatDateDisplay,
  generateDocNumber,
  generateId,
  todayISO,
} from '../lib/calculations';
import { savePurchaseBill } from '../lib/erpService';
import { downloadPurchaseBillPdf, exportRowsToCsv, exportRowsToExcel } from '../lib/exporters';
import type { AppRoute, BillLineItem, PurchaseBill } from '../types/erp';

export function PurchasesPage({
  mode,
  onNavigate,
}: {
  mode: 'list' | 'create' | 'register';
  onNavigate: (r: AppRoute) => void;
}) {
  const { profile } = useAuth();
  const { purchaseBills, suppliers, products, settings, refreshAll } = useErpData();
  const { notify } = useToast();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [billNumber, setBillNumber] = useState(() =>
    generateDocNumber(settings.purchasePrefix, purchaseBills.length + 1),
  );
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(todayISO());
  const [supplierId, setSupplierId] = useState('');
  const [additionalCharges, setAdditionalCharges] = useState(0);
  const [remarks, setRemarks] = useState('');
  const [items, setItems] = useState<BillLineItem[]>([]);
  const [saving, setSaving] = useState(false);

  const [supplierFilter, setSupplierFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const selectedSupplier = suppliers.find((s) => s.id === supplierId);
  const totals = useMemo(
    () => computeBillTotals(items, 'GST', settings.stateCode, selectedSupplier?.stateCode, additionalCharges),
    [items, settings.stateCode, selectedSupplier, additionalCharges],
  );

  const resetForm = () => {
    setEditingId(null);
    setBillNumber(generateDocNumber(settings.purchasePrefix, purchaseBills.length + 1));
    setSupplierInvoiceNumber('');
    setInvoiceDate(todayISO());
    setSupplierId('');
    setAdditionalCharges(0);
    setRemarks('');
    setItems([]);
  };

  const addProduct = (productId: string) => {
    const p = products.find((x) => x.id === productId);
    if (!p) return;
    setItems((prev) => [
      ...prev,
      computeLineItem(
        {
          productId: p.id,
          sku: p.sku,
          name: p.name,
          hsnCode: p.hsnCode,
          unit: p.unit,
          qty: 1,
          rate: p.purchaseRate,
          discountPercent: 0,
          taxPercent: p.taxPercent,
        },
        'GST',
      ),
    ]);
  };

  const updateItem = (idx: number, patch: Partial<Pick<BillLineItem, 'qty' | 'rate' | 'discountPercent' | 'taxPercent'>>) => {
    setItems((prev) => {
      const next = [...prev];
      next[idx] = computeLineItem({ ...next[idx], ...patch }, 'GST');
      return next;
    });
  };

  const persist = async (status: 'draft' | 'pending_approval') => {
    if (!profile) return;
    if (!selectedSupplier || !supplierInvoiceNumber.trim() || items.length === 0) {
      notify('Incomplete purchase bill', 'error', 'Select supplier, enter supplier invoice number, and add at least one item.');
      return;
    }
    setSaving(true);
    try {
      const id = editingId || generateId('pb');
      const existing = editingId ? purchaseBills.find((b) => b.id === editingId) : undefined;
      await savePurchaseBill(
        {
          id,
          billNumber: billNumber.trim() || generateDocNumber(settings.purchasePrefix, purchaseBills.length + 1),
          supplierInvoiceNumber: supplierInvoiceNumber.trim(),
          invoiceDate,
          supplierId: selectedSupplier.id,
          supplierName: selectedSupplier.name,
          supplierGstin: selectedSupplier.gstin || '',
          supplierStateCode: selectedSupplier.stateCode,
          items,
          subtotal: totals.subtotal,
          totalDiscount: totals.totalDiscount,
          taxableAmount: totals.taxableAmount,
          cgst: totals.cgst,
          sgst: totals.sgst,
          igst: totals.igst,
          additionalCharges: totals.additionalCharges,
          roundOff: totals.roundOff,
          grandTotal: totals.grandTotal,
          remarks: remarks.trim(),
          stockPosted: false,
          status,
          idempotencyKey: existing?.idempotencyKey || generateId('idem'),
          tallySyncStatus: 'not_queued',
        },
        !editingId,
        profile,
      );
      await refreshAll();
      notify(status === 'pending_approval' ? 'Purchase submitted for approval' : 'Draft saved', 'success');
      resetForm();
      onNavigate('purchases');
    } catch (err) {
      notify('Save failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const loadForEdit = (b: PurchaseBill) => {
    setEditingId(b.id);
    setBillNumber(b.billNumber);
    setSupplierInvoiceNumber(b.supplierInvoiceNumber);
    setInvoiceDate(b.invoiceDate);
    setSupplierId(b.supplierId);
    setAdditionalCharges(b.additionalCharges);
    setRemarks(b.remarks || '');
    setItems(b.items);
    onNavigate('purchases-create');
  };

  const filtered = useMemo(
    () =>
      purchaseBills.filter(
        (b) =>
          (supplierFilter === 'all' || b.supplierId === supplierFilter) &&
          (!dateFrom || b.invoiceDate >= dateFrom) &&
          (!dateTo || b.invoiceDate <= dateTo),
      ),
    [purchaseBills, supplierFilter, dateFrom, dateTo],
  );

  if (mode === 'create') {
    return (
      <div>
        <PageHeader
          title={editingId ? `Edit Purchase Bill · ${billNumber}` : 'Create Purchase Bill'}
          description="Inventory is updated only after Super Admin approval and posting."
          actions={
            <button type="button" onClick={() => { resetForm(); onNavigate('purchases'); }} className={secondaryBtnClass}>
              Back to Purchase Bills
            </button>
          }
        />

        <div className="space-y-5">
          <div className="rounded-[12px] border border-[#E5EAF1] bg-white p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className={labelClass}>Purchase Bill #</label>
              <input className={`${inputClass} font-mono`} value={billNumber} onChange={(e) => setBillNumber(e.target.value)} />
            </div>
            <div>
              <label className={labelClass}>Supplier Invoice #</label>
              <input className={`${inputClass} font-mono`} value={supplierInvoiceNumber} onChange={(e) => setSupplierInvoiceNumber(e.target.value)} placeholder="e.g. SUP/26-27/102" />
            </div>
            <div>
              <label className={labelClass}>Invoice Date</label>
              <input type="date" className={inputClass} value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
            </div>
            <div>
              <label className={labelClass}>Supplier GSTIN</label>
              <input className={`${inputClass} font-mono bg-[#F6F8FC]`} readOnly value={selectedSupplier?.gstin || '—'} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Supplier</label>
              <select className={inputClass} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">Select supplier...</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Additional Charges (INR)</label>
              <input type="number" min="0" className={`${inputClass} font-mono tabular-nums`} value={additionalCharges} onChange={(e) => setAdditionalCharges(Number(e.target.value))} />
            </div>
            <div>
              <label className={labelClass}>Remarks</label>
              <input className={inputClass} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Freight, packing notes..." />
            </div>
          </div>

          <div className="rounded-[12px] border border-[#E5EAF1] bg-white overflow-hidden">
            <div className="p-4 border-b border-[#E5EAF1]">
              <select className={`${inputClass} sm:w-80`} value="" onChange={(e) => e.target.value && addProduct(e.target.value)}>
                <option value="">+ Add product to purchase bill...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.sku}) · ₹{p.purchaseRate}</option>
                ))}
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12.5px]">
                <thead className="bg-[#F6F8FC] border-b border-[#E5EAF1] text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2.5">Product</th>
                    <th className="px-3 py-2.5 w-24 text-right">Qty</th>
                    <th className="px-3 py-2.5 w-28 text-right">Purchase Rate</th>
                    <th className="px-3 py-2.5 w-24 text-right">Disc %</th>
                    <th className="px-3 py-2.5 w-20 text-right">GST %</th>
                    <th className="px-3 py-2.5 text-right">Line Total</th>
                    <th className="px-3 py-2.5 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF1]">
                  {items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2.5 font-medium">{it.name} <span className="text-[11px] font-mono text-[#64748B] ml-1">{it.sku}</span></td>
                      <td className="px-3 py-2.5"><input type="number" min="1" className="w-full h-8 px-2 text-right font-mono border border-[#E5EAF1] rounded-[6px]" value={it.qty} onChange={(e) => updateItem(idx, { qty: Number(e.target.value) })} /></td>
                      <td className="px-3 py-2.5"><input type="number" min="0" step="0.01" className="w-full h-8 px-2 text-right font-mono border border-[#E5EAF1] rounded-[6px]" value={it.rate} onChange={(e) => updateItem(idx, { rate: Number(e.target.value) })} /></td>
                      <td className="px-3 py-2.5"><input type="number" min="0" max="100" className="w-full h-8 px-2 text-right font-mono border border-[#E5EAF1] rounded-[6px]" value={it.discountPercent} onChange={(e) => updateItem(idx, { discountPercent: Number(e.target.value) })} /></td>
                      <td className="px-3 py-2.5 text-right font-mono">{it.taxPercent}%</td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold">{formatCurrency(it.lineTotal)}</td>
                      <td className="px-3 py-2.5"><button type="button" onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} className="text-[#64748B] hover:text-[#DC2626]"><Trash2 className="w-4 h-4" /></button></td>
                    </tr>
                  ))}
                  {items.length === 0 && <tr><td colSpan={7} className="py-10 text-center text-[#64748B]">Add products to calculate purchase bill totals.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end">
            <div className="w-full max-w-sm rounded-[12px] border border-[#E5EAF1] bg-white p-5 space-y-2 text-[13px]">
              <div className="flex justify-between"><span className="text-[#64748B]">Taxable Value</span><span className="font-mono tabular-nums">{formatCurrency(totals.taxableAmount)}</span></div>
              <div className="flex justify-between"><span className="text-[#64748B]">GST</span><span className="font-mono tabular-nums">{formatCurrency(totals.totalTax)}</span></div>
              <div className="flex justify-between"><span className="text-[#64748B]">Additional Charges</span><span className="font-mono tabular-nums">{formatCurrency(totals.additionalCharges)}</span></div>
              <div className="flex justify-between pt-2 border-t border-[#E5EAF1] font-semibold text-[16px] text-[#172554]"><span>Grand Total</span><span className="font-mono tabular-nums">{formatCurrency(totals.grandTotal)}</span></div>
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
        title={mode === 'register' ? 'Purchase Register' : 'Purchase Bills'}
        description="Supplier invoices, inward GST tracking, approval workflow, and PDF printing."
        actions={
          <>
            {mode === 'register' && (
              <>
                <button type="button" onClick={() => exportRowsToExcel('purchase-register', 'Purchases', ['Bill #', 'Supplier Inv #', 'Date', 'Supplier', 'Taxable', 'GST', 'Total', 'Status'], filtered.map((b) => [b.billNumber, b.supplierInvoiceNumber, b.invoiceDate, b.supplierName, b.taxableAmount, b.cgst + b.sgst + b.igst, b.grandTotal, b.status]))} className={secondaryBtnClass}>
                  <Download className="w-4 h-4" /> Excel
                </button>
                <button type="button" onClick={() => exportRowsToCsv('purchase-register', ['Bill #', 'Supplier', 'Date', 'Total', 'Status'], filtered.map((b) => [b.billNumber, b.supplierName, b.invoiceDate, b.grandTotal, b.status]))} className={secondaryBtnClass}>CSV</button>
              </>
            )}
            <button type="button" onClick={() => { resetForm(); onNavigate('purchases-create'); }} className={primaryBtnClass}>
              <Plus className="w-4 h-4" /> Create Purchase Bill
            </button>
          </>
        }
      />

      <DataTable
        rows={filtered}
        searchPlaceholder="Search bill #, supplier, or supplier invoice #..."
        searchFilter={(b, q) =>
          b.billNumber.toLowerCase().includes(q) ||
          b.supplierName.toLowerCase().includes(q) ||
          b.supplierInvoiceNumber.toLowerCase().includes(q)
        }
        toolbarExtra={
          <div className="flex items-center gap-2 flex-wrap">
            <select className="h-9 px-2.5 text-[12.5px] bg-[#F6F8FC] border border-[#E5EAF1] rounded-[8px]" value={supplierFilter} onChange={(e) => setSupplierFilter(e.target.value)}>
              <option value="all">All Suppliers</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <input type="date" className="h-9 px-2 text-[12px] bg-[#F6F8FC] border border-[#E5EAF1] rounded-[8px]" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            <input type="date" className="h-9 px-2 text-[12px] bg-[#F6F8FC] border border-[#E5EAF1] rounded-[8px]" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
        }
        columns={[
          { key: 'billNo', label: 'Bill #', render: (b) => <span className="font-mono font-medium text-[#172554]">{b.billNumber}</span> },
          { key: 'supInv', label: 'Supplier Inv #', render: (b) => <span className="font-mono text-[#64748B]">{b.supplierInvoiceNumber}</span> },
          { key: 'date', label: 'Date', render: (b) => <span className="text-[#64748B] whitespace-nowrap">{formatDateDisplay(b.invoiceDate)}</span> },
          { key: 'supplier', label: 'Supplier', render: (b) => <span className="font-medium">{b.supplierName}</span> },
          { key: 'status', label: 'Status', render: (b) => <StatusText status={b.status} /> },
          { key: 'total', label: 'Total', align: 'right', render: (b) => <span className="font-mono tabular-nums font-semibold">{formatCurrency(b.grandTotal)}</span> },
          {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (b) => (
              <div className="inline-flex items-center gap-2.5">
                <button type="button" onClick={() => downloadPurchaseBillPdf(b, settings)} className="text-[12.5px] font-medium text-[#2563EB] hover:underline">PDF</button>
                {(b.status === 'draft' || b.status === 'rejected') && (
                  <button type="button" onClick={() => loadForEdit(b)} className="text-[12.5px] font-medium text-[#172554] hover:underline">Edit</button>
                )}
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}

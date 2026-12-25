import { Download, Eye, Plus, Printer, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  DataTable,
  inputClass,
  labelClass,
  Modal,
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
import { cancelDraftTransaction, saveSalesBill } from '../lib/erpService';
import { downloadSalesBillPdf, exportRowsToCsv, exportRowsToExcel } from '../lib/exporters';
import type { AppRoute, BillLineItem, InvoiceType, SalesBill } from '../types/erp';

export function SalesPage({
  mode,
  onNavigate,
}: {
  mode: 'list' | 'create' | 'register';
  onNavigate: (r: AppRoute) => void;
}) {
  const { profile } = useAuth();
  const { salesBills, customers, products, deliveryChallans, settings, refreshAll } = useErpData();
  const { notify, confirm } = useToast();

  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState(() =>
    generateDocNumber(settings.salesPrefix, salesBills.length + 1),
  );
  const [invoiceDate, setInvoiceDate] = useState(todayISO());
  const [invoiceType, setInvoiceType] = useState<InvoiceType>('GST');
  const [customerId, setCustomerId] = useState('');
  const [linkedChallanId, setLinkedChallanId] = useState('');
  const [billingAddress, setBillingAddress] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [remarks, setRemarks] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [items, setItems] = useState<BillLineItem[]>([]);
  const [saving, setSaving] = useState(false);

  const [previewBill, setPreviewBill] = useState<SalesBill | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');

  const selectedCustomer = customers.find((c) => c.id === customerId);
  const openChallans = useMemo(
    () => deliveryChallans.filter((c) => c.status === 'approved' && !c.linkedSalesBillId && (!customerId || c.customerId === customerId)),
    [deliveryChallans, customerId],
  );

  const totals = useMemo(
    () => computeBillTotals(items, invoiceType, settings.stateCode, selectedCustomer?.stateCode),
    [items, invoiceType, settings.stateCode, selectedCustomer],
  );

  const resetForm = () => {
    setEditingBillId(null);
    setInvoiceNumber(generateDocNumber(settings.salesPrefix, salesBills.length + 1));
    setInvoiceDate(todayISO());
    setInvoiceType('GST');
    setCustomerId('');
    setLinkedChallanId('');
    setBillingAddress('');
    setShippingAddress('');
    setRemarks('');
    setBarcodeInput('');
    setItems([]);
  };

  const handleCustomerChange = (id: string) => {
    setCustomerId(id);
    const c = customers.find((x) => x.id === id);
    if (c) {
      setBillingAddress(c.billingAddress);
      setShippingAddress(c.shippingAddress || c.billingAddress);
    }
  };

  const handleChallanLink = (chId: string) => {
    setLinkedChallanId(chId);
    const ch = deliveryChallans.find((c) => c.id === chId);
    if (!ch) return;
    handleCustomerChange(ch.customerId);
    const mapped = ch.items.map((ci) => {
      const p = products.find((x) => x.id === ci.productId);
      return computeLineItem(
        {
          productId: ci.productId,
          sku: ci.sku,
          barcode: p?.barcode,
          name: ci.name,
          hsnCode: ci.hsnCode,
          unit: ci.unit,
          qty: ci.qty,
          rate: p?.saleRate ?? 0,
          discountPercent: 0,
          taxPercent: p?.taxPercent ?? 18,
        },
        invoiceType,
      );
    });
    setItems(mapped);
    notify('Challan items loaded', 'info', 'Stock will not be deducted again on invoice approval.');
  };

  const addProductRow = (productId: string) => {
    const p = products.find((x) => x.id === productId);
    if (!p) return;
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.productId === p.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = computeLineItem({ ...next[idx], qty: next[idx].qty + 1 }, invoiceType);
        return next;
      }
      return [
        ...prev,
        computeLineItem(
          {
            productId: p.id,
            sku: p.sku,
            barcode: p.barcode,
            name: p.name,
            hsnCode: p.hsnCode,
            unit: p.unit,
            qty: 1,
            rate: p.saleRate,
            discountPercent: 0,
            taxPercent: p.taxPercent,
          },
          invoiceType,
        ),
      ];
    });
  };

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = barcodeInput.trim().toLowerCase();
    if (!q) return;
    const match = products.find((p) => p.barcode.toLowerCase() === q || p.sku.toLowerCase() === q);
    if (match) {
      addProductRow(match.id);
      setBarcodeInput('');
    } else {
      notify('Barcode not found', 'error', `No product matches "${barcodeInput}".`);
    }
  };

  const updateItem = (idx: number, patch: Partial<Pick<BillLineItem, 'qty' | 'rate' | 'discountPercent' | 'taxPercent'>>) => {
    setItems((prev) => {
      const next = [...prev];
      next[idx] = computeLineItem({ ...next[idx], ...patch }, invoiceType);
      return next;
    });
  };

  const handleInvoiceTypeSwitch = (nextType: InvoiceType) => {
    setInvoiceType(nextType);
    setItems((prev) =>
      prev.map((it) => {
        const p = products.find((x) => x.id === it.productId);
        return computeLineItem({ ...it, taxPercent: nextType === 'GST' ? p?.taxPercent ?? it.taxPercent : 0 }, nextType);
      }),
    );
  };

  const persistBill = async (targetStatus: 'draft' | 'pending_approval') => {
    if (!profile) return;
    if (!customerId || !selectedCustomer) {
      notify('Select a customer', 'error', 'Please choose a customer before saving.');
      return;
    }
    if (items.length === 0) {
      notify('Add at least one item', 'error');
      return;
    }
    setSaving(true);
    try {
      const billId = editingBillId || generateId('sb');
      const existing = editingBillId ? salesBills.find((b) => b.id === editingBillId) : undefined;
      const linkedChallan = linkedChallanId ? deliveryChallans.find((c) => c.id === linkedChallanId) : undefined;

      await saveSalesBill(
        {
          id: billId,
          invoiceNumber: invoiceNumber.trim() || generateDocNumber(settings.salesPrefix, salesBills.length + 1),
          invoiceDate,
          invoiceType,
          source: existing?.source || 'WEB_ERP',
          customerId: selectedCustomer.id,
          customerName: selectedCustomer.name,
          customerGstin: selectedCustomer.gstin || '',
          customerStateCode: selectedCustomer.stateCode,
          billingAddress: billingAddress.trim(),
          shippingAddress: shippingAddress.trim(),
          items,
          subtotal: totals.subtotal,
          totalDiscount: totals.totalDiscount,
          taxableAmount: totals.taxableAmount,
          cgst: totals.cgst,
          sgst: totals.sgst,
          igst: totals.igst,
          roundOff: totals.roundOff,
          grandTotal: totals.grandTotal,
          paidAmount: existing?.paidAmount || 0,
          balanceAmount: totals.grandTotal - (existing?.paidAmount || 0),
          amountInWords: totals.amountInWords,
          linkedChallanId: linkedChallan?.id || '',
          linkedChallanNumber: linkedChallan?.challanNumber || '',
          stockPosted: false,
          remarks: remarks.trim(),
          status: targetStatus,
          idempotencyKey: existing?.idempotencyKey || generateId('idem'),
          tallySyncStatus: 'not_queued',
        },
        !editingBillId,
        profile,
      );
      await refreshAll();
      notify(
        targetStatus === 'pending_approval' ? 'Submitted for approval' : 'Draft saved',
        'success',
        `Invoice ${invoiceNumber} saved successfully.`,
      );
      resetForm();
      onNavigate('sales');
    } catch (err) {
      notify('Could not save sales bill', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const loadForEdit = (b: SalesBill) => {
    setEditingBillId(b.id);
    setInvoiceNumber(b.invoiceNumber);
    setInvoiceDate(b.invoiceDate);
    setInvoiceType(b.invoiceType);
    setCustomerId(b.customerId);
    setLinkedChallanId(b.linkedChallanId || '');
    setBillingAddress(b.billingAddress || '');
    setShippingAddress(b.shippingAddress || '');
    setRemarks(b.remarks || '');
    setItems(b.items);
    onNavigate('sales-create');
  };

  const handleCancelDraft = async (b: SalesBill) => {
    if (!profile) return;
    const ok = await confirm({
      title: `Cancel ${b.invoiceNumber}?`,
      description: 'This draft will be marked cancelled and cannot be submitted later.',
      confirmLabel: 'Cancel Draft',
      danger: true,
    });
    if (!ok) return;
    await cancelDraftTransaction('sales_bill', b.id, b.invoiceNumber, profile);
    await refreshAll();
    notify('Draft cancelled', 'info');
  };

  const filteredBills = useMemo(
    () =>
      salesBills.filter(
        (b) => (statusFilter === 'all' || b.status === statusFilter) && (typeFilter === 'all' || b.invoiceType === typeFilter),
      ),
    [salesBills, statusFilter, typeFilter],
  );

  if (mode === 'create') {
    return (
      <div>
        <PageHeader
          title={editingBillId ? `Edit Sales Bill · ${invoiceNumber}` : 'Create Sales Bill'}
          description="GST and Non-GST billing with automatic CGST/SGST or IGST tax calculation and approval submission."
          actions={
            <button type="button" onClick={() => { resetForm(); onNavigate('sales'); }} className={secondaryBtnClass}>
              Back to Sales Bills
            </button>
          }
        />

        <div className="space-y-5">
          {/* Header fields */}
          <div className="rounded-[12px] border border-[#E5EAF1] bg-white p-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className={labelClass}>Invoice Number</label>
                <input className={`${inputClass} font-mono`} value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} />
              </div>
              <div>
                <label className={labelClass}>Invoice Date</label>
                <input type="date" className={inputClass} value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
              </div>
              <div>
                <label className={labelClass}>Invoice Type</label>
                <div className="flex items-center gap-1 p-1 bg-[#F6F8FC] border border-[#E5EAF1] rounded-[8px] h-9">
                  {(['GST', 'NON_GST'] as InvoiceType[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => handleInvoiceTypeSwitch(t)}
                      className={`flex-1 h-7 text-[12px] font-medium rounded-[6px] transition-colors ${
                        invoiceType === t ? 'bg-[#172554] text-white' : 'text-[#64748B] hover:text-[#111827]'
                      }`}
                    >
                      {t === 'GST' ? 'GST Invoice' : 'Non-GST'}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className={labelClass}>Link Delivery Challan (Optional)</label>
                <select className={inputClass} value={linkedChallanId} onChange={(e) => handleChallanLink(e.target.value)}>
                  <option value="">None (Deduct stock on approval)</option>
                  {openChallans.map((c) => (
                    <option key={c.id} value={c.id}>{c.challanNumber} — {c.customerName}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>Customer</label>
                <select className={inputClass} value={customerId} onChange={(e) => handleCustomerChange(e.target.value)}>
                  <option value="">Select customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code}) {c.gstin ? `· ${c.gstin}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Customer GSTIN</label>
                <input className={`${inputClass} font-mono bg-[#F6F8FC]`} readOnly value={selectedCustomer?.gstin || '—'} />
              </div>
              <div>
                <label className={labelClass}>Tax Supply Mode</label>
                <input
                  className={`${inputClass} bg-[#F6F8FC]`}
                  readOnly
                  value={
                    invoiceType === 'NON_GST'
                      ? 'Non-GST (Bill of Supply)'
                      : selectedCustomer && selectedCustomer.stateCode !== settings.stateCode
                        ? 'Inter-State (IGST)'
                        : 'Intra-State (CGST + SGST)'
                  }
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>Billing Address</label>
                <input className={inputClass} value={billingAddress} onChange={(e) => setBillingAddress(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>Shipping Address</label>
                <input className={inputClass} value={shippingAddress} onChange={(e) => setShippingAddress(e.target.value)} />
              </div>
            </div>
          </div>

          {/* Product line items */}
          <div className="rounded-[12px] border border-[#E5EAF1] bg-white overflow-hidden">
            <div className="p-4 border-b border-[#E5EAF1] flex flex-col sm:flex-row gap-3">
              <select
                className={`${inputClass} sm:w-80`}
                value=""
                onChange={(e) => {
                  if (e.target.value) addProductRow(e.target.value);
                }}
              >
                <option value="">+ Add product to bill...</option>
                {products.filter((p) => p.status === 'active').map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku}) · ₹{p.saleRate} · Stock {p.stockQty}
                  </option>
                ))}
              </select>
              <input
                className={`${inputClass} sm:w-64 font-mono`}
                placeholder="Scan barcode or SKU + Enter"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                onKeyDown={handleBarcodeEnter}
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead>
                  <tr className="bg-[#F6F8FC] border-b border-[#E5EAF1] text-[#64748B]">
                    <th className="px-3 py-2.5 font-semibold">Product</th>
                    <th className="px-3 py-2.5 font-semibold">HSN</th>
                    <th className="px-3 py-2.5 font-semibold w-24 text-right">Qty</th>
                    <th className="px-3 py-2.5 font-semibold w-28 text-right">Rate</th>
                    <th className="px-3 py-2.5 font-semibold w-24 text-right">Disc %</th>
                    <th className="px-3 py-2.5 font-semibold w-24 text-right">GST %</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Tax</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Line Total</th>
                    <th className="px-3 py-2.5 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF1]">
                  {items.map((it, idx) => (
                    <tr key={`${it.productId}_${idx}`}>
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-[#111827]">{it.name}</p>
                        <p className="text-[11px] font-mono text-[#64748B]">{it.sku} · {it.unit}</p>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[#64748B]">{it.hsnCode}</td>
                      <td className="px-3 py-2.5">
                        <input
                          type="number"
                          min="1"
                          className="w-full h-8 px-2 text-right font-mono tabular-nums border border-[#E5EAF1] rounded-[6px]"
                          value={it.qty}
                          onChange={(e) => updateItem(idx, { qty: Number(e.target.value) })}
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className="w-full h-8 px-2 text-right font-mono tabular-nums border border-[#E5EAF1] rounded-[6px]"
                          value={it.rate}
                          onChange={(e) => updateItem(idx, { rate: Number(e.target.value) })}
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.5"
                          className="w-full h-8 px-2 text-right font-mono tabular-nums border border-[#E5EAF1] rounded-[6px]"
                          value={it.discountPercent}
                          onChange={(e) => updateItem(idx, { discountPercent: Number(e.target.value) })}
                        />
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {invoiceType === 'GST' ? `${it.taxPercent}%` : '0%'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#64748B]">
                        {formatCurrency(it.taxAmount)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold">
                        {formatCurrency(it.lineTotal)}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-[#64748B] hover:text-[#DC2626]"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={9} className="px-4 py-10 text-center text-[#64748B]">
                        Add products above or scan a barcode to build this invoice.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Summary & actions */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 rounded-[12px] border border-[#E5EAF1] bg-white p-5 space-y-4">
              <div>
                <label className={labelClass}>Amount in Words</label>
                <p className="text-[13.5px] font-medium text-[#172554] bg-[#F6F8FC] border border-[#E5EAF1] rounded-[8px] px-3 py-2">
                  {totals.amountInWords}
                </p>
              </div>
              <div>
                <label className={labelClass}>Remarks / Delivery Notes</label>
                <textarea
                  rows={3}
                  className="w-full p-3 text-[13px] border border-[#E5EAF1] rounded-[8px] focus:border-[#2563EB] focus:outline-none"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Optional payment terms or dispatch instructions..."
                />
              </div>
              {linkedChallanId && (
                <p className="text-[12.5px] text-[#2563EB]">
                  Linked to Delivery Challan: stock deduction will be skipped on approval to avoid double deduction.
                </p>
              )}
            </div>

            <div className="rounded-[12px] border border-[#E5EAF1] bg-white p-5 space-y-2.5 text-[13px]">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Subtotal</span>
                <span className="font-mono tabular-nums">{formatCurrency(totals.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Total Discount</span>
                <span className="font-mono tabular-nums text-[#DC2626]">- {formatCurrency(totals.totalDiscount)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#E5EAF1]">
                <span className="text-[#64748B]">Taxable Amount</span>
                <span className="font-mono tabular-nums font-medium">{formatCurrency(totals.taxableAmount)}</span>
              </div>
              {invoiceType === 'GST' && totals.igst > 0 ? (
                <div className="flex justify-between">
                  <span className="text-[#64748B]">IGST</span>
                  <span className="font-mono tabular-nums">{formatCurrency(totals.igst)}</span>
                </div>
              ) : invoiceType === 'GST' ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">CGST</span>
                    <span className="font-mono tabular-nums">{formatCurrency(totals.cgst)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">SGST</span>
                    <span className="font-mono tabular-nums">{formatCurrency(totals.sgst)}</span>
                  </div>
                </>
              ) : null}
              <div className="flex justify-between">
                <span className="text-[#64748B]">Round Off</span>
                <span className="font-mono tabular-nums">{formatCurrency(totals.roundOff)}</span>
              </div>
              <div className="flex justify-between pt-3 border-t border-[#E5EAF1] text-[16px] font-semibold text-[#172554]">
                <span>Grand Total</span>
                <span className="font-mono tabular-nums">{formatCurrency(totals.grandTotal)}</span>
              </div>

              <div className="pt-4 space-y-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => persistBill('pending_approval')}
                  className={`${royalBtnClass} w-full`}
                >
                  {saving ? 'Submitting...' : 'Submit for Approval'}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => persistBill('draft')}
                  className={`${secondaryBtnClass} w-full`}
                >
                  Save Draft
                </button>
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
        title={mode === 'register' ? 'Sales Register' : 'Sales Bills'}
        description={
          mode === 'register'
            ? 'Complete GST and Non-GST sales register with PDF, Excel, and CSV export.'
            : 'Manage sales invoices, review approval status, and download A4 tax invoices.'
        }
        actions={
          <>
            {mode === 'register' && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    exportRowsToExcel(
                      'sales-register',
                      'Sales',
                      ['Invoice #', 'Date', 'Type', 'Customer', 'GSTIN', 'Taxable', 'CGST', 'SGST', 'IGST', 'Grand Total', 'Status'],
                      filteredBills.map((b) => [
                        b.invoiceNumber, b.invoiceDate, b.invoiceType, b.customerName, b.customerGstin || '', b.taxableAmount, b.cgst, b.sgst, b.igst, b.grandTotal, b.status,
                      ]),
                    )
                  }
                  className={secondaryBtnClass}
                >
                  <Download className="w-4 h-4" />
                  Excel
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportRowsToCsv(
                      'sales-register',
                      ['Invoice #', 'Date', 'Type', 'Customer', 'Taxable', 'Grand Total', 'Status'],
                      filteredBills.map((b) => [b.invoiceNumber, b.invoiceDate, b.invoiceType, b.customerName, b.taxableAmount, b.grandTotal, b.status]),
                    )
                  }
                  className={secondaryBtnClass}
                >
                  CSV
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => { resetForm(); onNavigate('sales-create'); }}
              className={primaryBtnClass}
            >
              <Plus className="w-4 h-4" />
              Create Sales Bill
            </button>
          </>
        }
      />

      <DataTable
        rows={filteredBills}
        searchPlaceholder="Search invoice #, customer, or GSTIN..."
        searchFilter={(b, q) =>
          b.invoiceNumber.toLowerCase().includes(q) ||
          b.customerName.toLowerCase().includes(q) ||
          (b.customerGstin || '').toLowerCase().includes(q)
        }
        toolbarExtra={
          <div className="flex items-center gap-2">
            <select className="h-9 px-2.5 text-[12.5px] bg-[#F6F8FC] border border-[#E5EAF1] rounded-[8px]" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="all">All Types</option>
              <option value="GST">GST</option>
              <option value="NON_GST">Non-GST</option>
            </select>
            <select className="h-9 px-2.5 text-[12.5px] bg-[#F6F8FC] border border-[#E5EAF1] rounded-[8px]" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All Status</option>
              <option value="draft">Draft</option>
              <option value="pending_approval">Pending Approval</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        }
        columns={[
          {
            key: 'number',
            label: 'Invoice #',
            render: (b) => (
              <div>
                <p className="font-mono font-medium text-[#172554]">{b.invoiceNumber}</p>
                <p className="text-[11px] text-[#64748B]">{b.source === 'POS' ? 'Counter POS' : 'Web ERP'}</p>
              </div>
            ),
          },
          { key: 'date', label: 'Date', render: (b) => <span className="text-[#64748B] whitespace-nowrap">{formatDateDisplay(b.invoiceDate)}</span> },
          { key: 'customer', label: 'Customer', render: (b) => <span className="font-medium">{b.customerName}</span> },
          { key: 'type', label: 'Type', render: (b) => <span className="text-[#64748B]">{b.invoiceType === 'GST' ? 'GST' : 'Non-GST'}</span> },
          { key: 'status', label: 'Status', render: (b) => <StatusText status={b.status} /> },
          { key: 'total', label: 'Grand Total', align: 'right', render: (b) => <span className="font-mono tabular-nums font-semibold">{formatCurrency(b.grandTotal)}</span> },
          { key: 'balance', label: 'Balance', align: 'right', render: (b) => <span className={`font-mono tabular-nums ${b.balanceAmount > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>{formatCurrency(b.balanceAmount)}</span> },
          {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (b) => (
              <div className="inline-flex items-center gap-2.5">
                <button type="button" onClick={() => setPreviewBill(b)} className="text-[#2563EB] hover:underline text-[12.5px] font-medium inline-flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5" /> View
                </button>
                <button type="button" onClick={() => downloadSalesBillPdf(b, settings)} className="text-[#475569] hover:text-[#111827] text-[12.5px]">
                  PDF
                </button>
                {(b.status === 'draft' || b.status === 'rejected') && (
                  <>
                    <button type="button" onClick={() => loadForEdit(b)} className="text-[#172554] font-medium text-[12.5px] hover:underline">
                      Edit
                    </button>
                    <button type="button" onClick={() => handleCancelDraft(b)} className="text-[#DC2626] text-[12.5px] hover:underline">
                      Cancel
                    </button>
                  </>
                )}
              </div>
            ),
          },
        ]}
      />

      {/* A4 Invoice Preview Modal */}
      <Modal
        open={Boolean(previewBill)}
        onClose={() => setPreviewBill(null)}
        title={previewBill ? `Invoice Preview · ${previewBill.invoiceNumber}` : ''}
        maxWidth="max-w-3xl"
        footer={
          previewBill && (
            <>
              <button type="button" onClick={() => window.print()} className={secondaryBtnClass}>
                <Printer className="w-4 h-4" /> Print
              </button>
              <button type="button" onClick={() => downloadSalesBillPdf(previewBill, settings)} className={primaryBtnClass}>
                <Download className="w-4 h-4" /> Download A4 PDF
              </button>
            </>
          )
        }
      >
        {previewBill && (
          <div className="rounded-[10px] border border-[#E5EAF1] p-6 bg-white space-y-5">
            <div className="flex flex-col sm:flex-row justify-between gap-4 pb-4 border-b border-[#E5EAF1]">
              <div>
                <h3 className="text-[18px] font-semibold text-[#172554]">{settings.companyName}</h3>
                <p className="text-[12px] text-[#64748B]">{settings.branchName}</p>
                {settings.gstin && <p className="text-[12px] font-mono text-[#64748B]">GSTIN: {settings.gstin}</p>}
              </div>
              <div className="sm:text-right">
                <p className="text-[14px] font-semibold text-[#111827]">
                  {previewBill.invoiceType === 'GST' ? 'TAX INVOICE' : 'BILL OF SUPPLY'}
                </p>
                <p className="font-mono text-[13px] text-[#172554]">{previewBill.invoiceNumber}</p>
                <p className="text-[12px] text-[#64748B]">{formatDateDisplay(previewBill.invoiceDate)}</p>
                <div className="mt-1"><StatusText status={previewBill.status} /></div>
              </div>
            </div>

            {previewBill.rejectionRemarks && (
              <div className="rounded-[8px] border border-[#DC2626]/25 bg-[#DC2626]/5 px-3.5 py-2.5 text-[12.5px] text-[#991B1B]">
                Rejection remarks: {previewBill.rejectionRemarks}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4 text-[12.5px]">
              <div>
                <p className="text-[#64748B] font-medium mb-1">Bill To</p>
                <p className="font-semibold text-[#111827]">{previewBill.customerName}</p>
                {previewBill.billingAddress && <p className="text-[#64748B]">{previewBill.billingAddress}</p>}
                {previewBill.customerGstin && <p className="font-mono text-[#64748B] mt-0.5">GSTIN: {previewBill.customerGstin}</p>}
              </div>
              <div className="sm:text-right">
                <p className="text-[#64748B]">Prepared by: <span className="text-[#111827] font-medium">{previewBill.createdByName}</span></p>
                {previewBill.approvedByName && (
                  <p className="text-[#64748B]">Approved by: <span className="text-[#111827] font-medium">{previewBill.approvedByName}</span></p>
                )}
                {previewBill.linkedChallanNumber && (
                  <p className="text-[#2563EB] mt-1">Linked Challan: {previewBill.linkedChallanNumber}</p>
                )}
              </div>
            </div>

            <div className="overflow-x-auto border border-[#E5EAF1] rounded-[8px]">
              <table className="w-full text-[12.5px] text-left">
                <thead className="bg-[#F6F8FC] border-b border-[#E5EAF1] text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2">Item</th>
                    <th className="px-3 py-2">HSN</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Rate</th>
                    <th className="px-3 py-2 text-right">GST</th>
                    <th className="px-3 py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF1]">
                  {previewBill.items.map((it, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2 font-medium">{it.name}</td>
                      <td className="px-3 py-2 font-mono text-[#64748B]">{it.hsnCode}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{it.qty} {it.unit}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{formatCurrency(it.rate)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{it.taxPercent}%</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-medium">{formatCurrency(it.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row justify-between gap-4 pt-2 text-[13px]">
              <p className="text-[#64748B] max-w-sm"><span className="font-medium text-[#111827]">Amount in words:</span> {previewBill.amountInWords}</p>
              <div className="w-full sm:w-64 space-y-1.5">
                <div className="flex justify-between"><span className="text-[#64748B]">Taxable</span><span className="font-mono tabular-nums">{formatCurrency(previewBill.taxableAmount)}</span></div>
                {previewBill.igst > 0 ? (
                  <div className="flex justify-between"><span className="text-[#64748B]">IGST</span><span className="font-mono tabular-nums">{formatCurrency(previewBill.igst)}</span></div>
                ) : previewBill.invoiceType === 'GST' ? (
                  <>
                    <div className="flex justify-between"><span className="text-[#64748B]">CGST</span><span className="font-mono tabular-nums">{formatCurrency(previewBill.cgst)}</span></div>
                    <div className="flex justify-between"><span className="text-[#64748B]">SGST</span><span className="font-mono tabular-nums">{formatCurrency(previewBill.sgst)}</span></div>
                  </>
                ) : null}
                <div className="flex justify-between pt-2 border-t border-[#E5EAF1] font-semibold text-[#172554]">
                  <span>Grand Total</span>
                  <span className="font-mono tabular-nums">{formatCurrency(previewBill.grandTotal)}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

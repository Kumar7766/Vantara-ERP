import {
  CloudOff,
  Download,
  Laptop,
  Minus,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  inputClass,
  Modal,
  PageHeader,
  primaryBtnClass,
  royalBtnClass,
  secondaryBtnClass,
} from '../components/ui/Primitives';
import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import { useToast } from '../context/ToastContext';
import {
  computeBillTotals,
  computeLineItem,
  formatCurrency,
  generateId,
  todayISO,
} from '../lib/calculations';
import { syncLocalPosInvoiceToErp } from '../lib/erpService';
import { downloadSalesBillPdf } from '../lib/exporters';
import {
  decrementCachedProductStock,
  getCachedCatalog,
  getLocalPosInvoices,
  getOrCreatePosDeviceId,
  saveLocalPosInvoice,
  updateLocalPosInvoiceStatus,
} from '../lib/posOfflineDb';
import type {
  BillLineItem,
  Customer,
  InvoiceType,
  PaymentMode,
  PosLocalInvoice,
  Product,
  SalesBill,
} from '../types/erp';

export function PosPage() {
  const { profile } = useAuth();
  const { products: liveProducts, customers: liveCustomers, settings, refreshAll } = useErpData();
  const { notify } = useToast();

  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [simulateOffline, setSimulateOffline] = useState(false);
  const effectiveOnline = isOnline && !simulateOffline;

  const [deviceId, setDeviceId] = useState('POS-WEB');
  const [lastCatalogSync, setLastCatalogSync] = useState<string | null>(null);
  const [cachedProducts, setCachedProducts] = useState<Product[]>([]);
  const [cachedCustomers, setCachedCustomers] = useState<Customer[]>([]);
  const [localInvoices, setLocalInvoices] = useState<PosLocalInvoice[]>([]);
  const [syncing, setSyncing] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [barcode, setBarcode] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [invoiceType, setInvoiceType] = useState<InvoiceType>('GST');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('Cash');
  const [cart, setCart] = useState<BillLineItem[]>([]);
  const [globalDiscount, setGlobalDiscount] = useState(0);
  const [showQueueModal, setShowQueueModal] = useState(false);
  const [showDesktopSpec, setShowDesktopSpec] = useState(false);

  const loadLocalState = useCallback(async () => {
    try {
      const [catalog, invs, devId] = await Promise.all([
        getCachedCatalog(),
        getLocalPosInvoices(),
        getOrCreatePosDeviceId(),
      ]);
      setCachedProducts(catalog.products);
      setCachedCustomers(catalog.customers);
      setLastCatalogSync(catalog.lastCatalogSync);
      setLocalInvoices(invs);
      setDeviceId(devId);
    } catch (e) {
      console.error('Failed to read IndexedDB POS cache:', e);
    }
  }, []);

  useEffect(() => {
    loadLocalState();
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [loadLocalState]);

  const productsSource = effectiveOnline && liveProducts.length > 0 ? liveProducts : cachedProducts;
  const customersSource = effectiveOnline && liveCustomers.length > 0 ? liveCustomers : cachedCustomers;

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return productsSource
      .filter((p) => p.status === 'active')
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.barcode.toLowerCase().includes(q));
  }, [productsSource, searchTerm]);

  const selectedCustomer = customersSource.find((c) => c.id === customerId) || {
    id: 'walkin',
    name: 'Walk-in Counter Customer',
    stateCode: settings.stateCode,
    gstin: '',
    billingAddress: settings.branchName,
  };

  const discountedCart = useMemo(
    () =>
      cart.map((it) =>
        computeLineItem({ ...it, discountPercent: Math.max(it.discountPercent, globalDiscount) }, invoiceType),
      ),
    [cart, globalDiscount, invoiceType],
  );

  const totals = useMemo(
    () => computeBillTotals(discountedCart, invoiceType, settings.stateCode, selectedCustomer.stateCode),
    [discountedCart, invoiceType, settings.stateCode, selectedCustomer.stateCode],
  );

  const addToCart = (p: Product) => {
    setCart((prev) => {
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

  const handleBarcodeKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = barcode.trim().toLowerCase();
    if (!q) return;
    const match = productsSource.find((p) => p.barcode.toLowerCase() === q || p.sku.toLowerCase() === q);
    if (match) {
      addToCart(match);
      setBarcode('');
    } else {
      notify('Item not found', 'error', `Barcode "${barcode}" is not in the catalog.`);
    }
  };

  const syncPendingInvoices = useCallback(async () => {
    if (!profile || !effectiveOnline) return;
    const pending = (await getLocalPosInvoices()).filter((inv) => inv.syncStatus === 'pending' || inv.syncStatus === 'failed');
    if (pending.length === 0) return;

    setSyncing(true);
    let syncedCount = 0;
    for (const inv of pending) {
      try {
        await updateLocalPosInvoiceStatus(inv.operationId, { syncStatus: 'syncing', syncError: '' });
        const result = await syncLocalPosInvoiceToErp(inv, profile);
        await updateLocalPosInvoiceStatus(inv.operationId, {
          syncStatus: 'synced',
          syncedBillId: result.billId,
          syncError: result.status === 'duplicate' ? 'Duplicate skipped (idempotency matched)' : '',
        });
        syncedCount += 1;
      } catch (err) {
        await updateLocalPosInvoiceStatus(inv.operationId, {
          syncStatus: 'failed',
          syncError: err instanceof Error ? err.message : 'Sync failed',
        });
      }
    }
    await loadLocalState();
    await refreshAll();
    setSyncing(false);
    if (syncedCount > 0) {
      notify('POS sync completed', 'success', `${syncedCount} offline invoice(s) submitted to ERP approval queue.`);
    }
  }, [profile, effectiveOnline, loadLocalState, refreshAll, notify]);

  // Auto-sync when connectivity returns
  useEffect(() => {
    if (effectiveOnline) {
      const pendingCount = localInvoices.filter((i) => i.syncStatus === 'pending').length;
      if (pendingCount > 0 && !syncing) {
        syncPendingInvoices();
      }
    }
  }, [effectiveOnline]);

  const handleCheckout = async (shouldPrint: boolean) => {
    if (!profile) return;
    if (discountedCart.length === 0) {
      notify('Cart is empty', 'error', 'Add at least one product before completing the sale.');
      return;
    }

    const opId = generateId('op');
    const invNum = `POS-${deviceId.slice(-4)}-${String(localInvoices.length + 1).padStart(4, '0')}`;
    const localInv: PosLocalInvoice = {
      operationId: opId,
      invoiceNumber: invNum,
      invoiceDate: todayISO(),
      invoiceType,
      customerId: selectedCustomer.id,
      customerName: selectedCustomer.name,
      customerGstin: selectedCustomer.gstin || '',
      customerStateCode: selectedCustomer.stateCode,
      billingAddress: selectedCustomer.billingAddress || '',
      items: discountedCart,
      subtotal: totals.subtotal,
      totalDiscount: totals.totalDiscount,
      taxableAmount: totals.taxableAmount,
      cgst: totals.cgst,
      sgst: totals.sgst,
      igst: totals.igst,
      roundOff: totals.roundOff,
      grandTotal: totals.grandTotal,
      amountInWords: totals.amountInWords,
      paymentMode,
      syncStatus: 'pending',
      createdAtIso: new Date().toISOString(),
      createdBy: profile.uid,
      createdByName: profile.displayName,
      deviceId,
    };

    // CRITICAL: Save locally BEFORE printing or attempting network sync
    await saveLocalPosInvoice(localInv);
    await decrementCachedProductStock(discountedCart.map((i) => ({ productId: i.productId, qty: i.qty })));
    await loadLocalState();

    if (shouldPrint) {
      const asBill: SalesBill = {
        id: opId,
        invoiceNumber: invNum,
        invoiceDate: localInv.invoiceDate,
        invoiceType: localInv.invoiceType,
        source: 'POS',
        customerId: localInv.customerId,
        customerName: localInv.customerName,
        customerGstin: localInv.customerGstin,
        customerStateCode: localInv.customerStateCode,
        billingAddress: localInv.billingAddress,
        shippingAddress: localInv.billingAddress,
        items: localInv.items,
        subtotal: localInv.subtotal,
        totalDiscount: localInv.totalDiscount,
        taxableAmount: localInv.taxableAmount,
        cgst: localInv.cgst,
        sgst: localInv.sgst,
        igst: localInv.igst,
        roundOff: localInv.roundOff,
        grandTotal: localInv.grandTotal,
        paidAmount: 0,
        balanceAmount: localInv.grandTotal,
        amountInWords: localInv.amountInWords,
        stockPosted: false,
        status: 'pending_approval',
        idempotencyKey: opId,
        createdBy: localInv.createdBy,
        createdByName: localInv.createdByName,
        tallySyncStatus: 'not_queued',
      };
      downloadSalesBillPdf(asBill, settings);
    }

    setCart([]);
    setGlobalDiscount(0);

    if (effectiveOnline) {
      await syncPendingInvoices();
    } else {
      notify('Saved locally (OFFLINE)', 'info', `${invNum} queued safely in IndexedDB. It will auto-sync when online.`);
    }
  };

  const pendingSyncCount = localInvoices.filter((i) => i.syncStatus === 'pending').length;
  const failedSyncCount = localInvoices.filter((i) => i.syncStatus === 'failed').length;
  const completedSyncCount = localInvoices.filter((i) => i.syncStatus === 'synced').length;

  return (
    <div>
      <PageHeader
        title="Counter POS (Offline-First)"
        description={`Device ${deviceId} · Persistent IndexedDB storage with unique operation IDs & duplicate-safe sync queue.`}
        actions={
          <>
            <button
              type="button"
              onClick={() => setSimulateOffline((s) => !s)}
              className={secondaryBtnClass}
              title="Test offline billing persistence safely"
            >
              {effectiveOnline ? <WifiOff className="w-4 h-4 text-[#64748B]" /> : <Wifi className="w-4 h-4 text-[#16A34A]" />}
              {effectiveOnline ? 'Test Offline Mode' : 'Go Back Online'}
            </button>
            <button type="button" onClick={() => setShowQueueModal(true)} className={secondaryBtnClass}>
              Sync Queue ({pendingSyncCount + failedSyncCount})
            </button>
            <button type="button" onClick={() => setShowDesktopSpec(true)} className={secondaryBtnClass}>
              <Laptop className="w-4 h-4 text-[#64748B]" />
              Desktop Electron Spec
            </button>
          </>
        }
      />

      {/* Explicit POS Status Strip */}
      <div className="mb-5 rounded-[12px] border border-[#E5EAF1] bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-4 text-[12.5px]">
        <div className="flex items-center gap-5 flex-wrap font-mono font-semibold">
          <span className={effectiveOnline ? 'text-[#16A34A]' : 'text-[#DC2626]'}>
            {effectiveOnline ? 'ONLINE' : 'OFFLINE'}
          </span>
          <span className="text-[#D97706]">PENDING SYNC: {pendingSyncCount}</span>
          <span className="text-[#DC2626]">SYNC FAILED: {failedSyncCount}</span>
          <span className="text-[#16A34A]">SYNC COMPLETED: {completedSyncCount}</span>
        </div>
        <div className="flex items-center gap-3 text-[#64748B]">
          <span>
            Stock values: {effectiveOnline ? 'Live catalog' : 'Last synchronized'}
            {lastCatalogSync ? ` (${new Date(lastCatalogSync).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })})` : ''}
          </span>
          {effectiveOnline && (pendingSyncCount > 0 || failedSyncCount > 0) && (
            <button
              type="button"
              disabled={syncing}
              onClick={syncPendingInvoices}
              className="inline-flex items-center gap-1 text-[#2563EB] font-semibold hover:underline"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              Sync Now
            </button>
          )}
        </div>
      </div>

      {/* Main Split POS Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
        {/* Left: Product search + grid */}
        <div className="xl:col-span-2 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search products by name or SKU..."
                className="w-full h-11 pl-10 pr-4 text-[14px] bg-white border border-[#E5EAF1] rounded-[10px] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <input
              type="text"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              onKeyDown={handleBarcodeKey}
              placeholder="Scan barcode + Enter"
              className="sm:w-64 h-11 px-4 text-[13.5px] font-mono bg-white border border-[#E5EAF1] rounded-[10px] focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredProducts.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => addToCart(p)}
                className="text-left rounded-[12px] border border-[#E5EAF1] bg-white p-4 hover:border-[#2563EB] hover:shadow-sm transition-all flex flex-col justify-between gap-3"
              >
                <div>
                  <p className="text-[11px] font-mono text-[#64748B]">{p.sku} · GST {p.taxPercent}%</p>
                  <p className="text-[14px] font-semibold text-[#111827] mt-1 line-clamp-2">{p.name}</p>
                </div>
                <div className="flex items-end justify-between pt-2 border-t border-[#E5EAF1]">
                  <span className="text-[16px] font-semibold font-mono tabular-nums text-[#172554]">
                    {formatCurrency(p.saleRate)}
                  </span>
                  <span className={`text-[11.5px] font-mono tabular-nums ${p.stockQty <= p.reorderLevel ? 'text-[#DC2626]' : 'text-[#64748B]'}`}>
                    {effectiveOnline ? 'Stock' : 'Synced'}: {p.stockQty} {p.unit}
                  </span>
                </div>
              </button>
            ))}
            {filteredProducts.length === 0 && (
              <div className="sm:col-span-2 lg:col-span-3 rounded-[12px] border border-dashed border-[#CBD5E1] bg-white py-12 text-center text-[13px] text-[#64748B]">
                No products available in local cache.
              </div>
            )}
          </div>
        </div>

        {/* Right: Active Cart & Checkout */}
        <div className="rounded-[12px] border border-[#E5EAF1] bg-white p-5 sticky top-20 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#E5EAF1]">
            <div className="flex items-center gap-2 font-semibold text-[15px] text-[#111827]">
              <ShoppingCart className="w-4 h-4 text-[#172554]" />
              Current Bill ({discountedCart.reduce((a, b) => a + b.qty, 0)})
            </div>
            {cart.length > 0 && (
              <button type="button" onClick={() => setCart([])} className="text-[12px] text-[#DC2626] hover:underline">
                Clear
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            <select className={inputClass} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">Walk-in Counter Customer</option>
              {customersSource.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-1 p-1 bg-[#F6F8FC] border border-[#E5EAF1] rounded-[8px]">
                {(['GST', 'NON_GST'] as InvoiceType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setInvoiceType(t)}
                    className={`flex-1 py-1 text-[11.5px] font-medium rounded-[6px] ${invoiceType === t ? 'bg-[#172554] text-white' : 'text-[#64748B]'}`}
                  >
                    {t === 'GST' ? 'GST' : 'Non-GST'}
                  </button>
                ))}
              </div>
              <select className={inputClass} value={paymentMode} onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}>
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Bank">Bank / Card</option>
              </select>
            </div>
          </div>

          {/* Cart items */}
          <div className="max-h-64 overflow-y-auto divide-y divide-[#E5EAF1] border-y border-[#E5EAF1] -mx-5 px-5">
            {discountedCart.map((it, idx) => (
              <div key={it.productId} className="py-2.5 flex items-center justify-between gap-2 text-[12.5px]">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-[#111827] truncate">{it.name}</p>
                  <p className="font-mono text-[11px] text-[#64748B]">{formatCurrency(it.rate)} × {it.qty}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setCart((prev) =>
                        prev
                          .map((r, i) => (i === idx ? computeLineItem({ ...r, qty: r.qty - 1 }, invoiceType) : r))
                          .filter((r) => r.qty > 0),
                      )
                    }
                    className="w-6 h-6 rounded border border-[#E5EAF1] flex items-center justify-center hover:bg-[#F6F8FC]"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-6 text-center font-mono tabular-nums">{it.qty}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setCart((prev) =>
                        prev.map((r, i) => (i === idx ? computeLineItem({ ...r, qty: r.qty + 1 }, invoiceType) : r)),
                      )
                    }
                    className="w-6 h-6 rounded border border-[#E5EAF1] flex items-center justify-center hover:bg-[#F6F8FC]"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCart((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-[#64748B] hover:text-[#DC2626]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {discountedCart.length === 0 && (
              <div className="py-10 text-center text-[12.5px] text-[#64748B]">Tap a product or scan a barcode.</div>
            )}
          </div>

          <div className="space-y-1.5 text-[13px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#64748B]">Bill Discount %</span>
              <input
                type="number"
                min="0"
                max="100"
                className="w-20 h-7 px-2 text-right font-mono border border-[#E5EAF1] rounded-[6px]"
                value={globalDiscount}
                onChange={(e) => setGlobalDiscount(Math.min(100, Math.max(0, Number(e.target.value))))}
              />
            </div>
            <div className="flex justify-between"><span className="text-[#64748B]">Taxable</span><span className="font-mono tabular-nums">{formatCurrency(totals.taxableAmount)}</span></div>
            <div className="flex justify-between"><span className="text-[#64748B]">Tax (GST)</span><span className="font-mono tabular-nums">{formatCurrency(totals.totalTax)}</span></div>
            <div className="flex justify-between pt-2 border-t border-[#E5EAF1] text-[17px] font-semibold text-[#172554]">
              <span>Grand Total</span>
              <span className="font-mono tabular-nums">{formatCurrency(totals.grandTotal)}</span>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <button type="button" onClick={() => handleCheckout(true)} className={`${royalBtnClass} w-full h-11`}>
              <Printer className="w-4 h-4" />
              Save Locally &amp; Print Invoice
            </button>
            <button type="button" onClick={() => handleCheckout(false)} className={`${primaryBtnClass} w-full`}>
              {effectiveOnline ? 'Save & Queue to ERP' : <><CloudOff className="w-4 h-4" /> Save Offline</>}
            </button>
          </div>
        </div>
      </div>

      {/* Offline Queue Modal */}
      <Modal
        open={showQueueModal}
        onClose={() => setShowQueueModal(false)}
        title="Local POS Invoice Queue (IndexedDB)"
        subtitle="Invoices are persisted locally before printing and synced with deterministic idempotency keys."
        maxWidth="max-w-3xl"
        footer={
          effectiveOnline && (
            <button type="button" disabled={syncing} onClick={syncPendingInvoices} className={primaryBtnClass}>
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} /> Sync Pending Now
            </button>
          )
        }
      >
        <div className="rounded-[10px] border border-[#E5EAF1] overflow-hidden">
          <table className="w-full text-[12.5px] text-left">
            <thead className="bg-[#F6F8FC] border-b border-[#E5EAF1] text-[#64748B]">
              <tr>
                <th className="px-3 py-2">Invoice #</th>
                <th className="px-3 py-2">Customer</th>
                <th className="px-3 py-2">Op ID</th>
                <th className="px-3 py-2 text-right">Amount</th>
                <th className="px-3 py-2">Sync Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EAF1]">
              {localInvoices.map((inv) => (
                <tr key={inv.operationId}>
                  <td className="px-3 py-2 font-mono font-medium text-[#172554]">{inv.invoiceNumber}</td>
                  <td className="px-3 py-2">{inv.customerName}</td>
                  <td className="px-3 py-2 font-mono text-[11px] text-[#64748B]">{inv.operationId}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">{formatCurrency(inv.grandTotal)}</td>
                  <td className="px-3 py-2 font-mono text-[11.5px] font-semibold">
                    <span className={inv.syncStatus === 'synced' ? 'text-[#16A34A]' : inv.syncStatus === 'failed' ? 'text-[#DC2626]' : 'text-[#D97706]'}>
                      {inv.syncStatus === 'synced' ? 'SYNC COMPLETED' : inv.syncStatus === 'failed' ? 'SYNC FAILED' : 'PENDING SYNC'}
                    </span>
                  </td>
                </tr>
              ))}
              {localInvoices.length === 0 && (
                <tr><td colSpan={5} className="px-3 py-8 text-center text-[#64748B]">No local counter invoices stored yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Modal>

      {/* Electron Desktop SQLite Packaging Spec */}
      <Modal
        open={showDesktopSpec}
        onClose={() => setShowDesktopSpec(false)}
        title="Desktop Electron + SQLite POS Architecture"
        subtitle="Browser POS runs offline via IndexedDB; Windows/macOS desktop counters package the same React UI inside Electron + better-sqlite3."
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4 text-[13px] text-[#475569] leading-relaxed">
          <p>
            This web Counter POS genuinely persists products, customers, and offline invoices in browser{' '}
            <strong className="text-[#111827]">IndexedDB</strong> and synchronizes via idempotent operation IDs when
            connectivity resumes.
          </p>
          <div className="rounded-[10px] border border-[#E5EAF1] bg-[#F6F8FC] p-4 space-y-2 text-[12.5px]">
            <p className="font-semibold text-[#111827]">Desktop Counter Deployment Steps (External Build)</p>
            <ol className="list-decimal pl-5 space-y-1">
              <li>Wrap the built <code className="font-mono">dist/</code> bundle inside an Electron shell.</li>
              <li>Bind IPC handlers to a local <code className="font-mono">better-sqlite3</code> database file (<code className="font-mono">vantara-pos.sqlite</code>).</li>
              <li>Mirror the exact <code className="font-mono">operationId</code>, <code className="font-mono">syncStatus</code>, and catalog snapshot schema used here.</li>
              <li>Route silent thermal / A4 printing via Electron&apos;s <code className="font-mono">webContents.print()</code> API after SQLite commit.</li>
            </ol>
          </div>
          <button
            type="button"
            onClick={() => {
              const sample = {
                deviceId,
                schema: ['products_cache', 'customers_cache', 'local_invoices', 'sync_queue'],
                idempotencyField: 'operationId',
                offlinePolicy: 'save_before_print',
                stockLabelPolicy: 'last_synchronized',
              };
              const blob = new Blob([JSON.stringify(sample, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'vantara-pos-sync-contract.json';
              a.click();
              URL.revokeObjectURL(url);
            }}
            className={secondaryBtnClass}
          >
            <Download className="w-4 h-4" /> Download Sync Contract JSON
          </button>
        </div>
      </Modal>
    </div>
  );
}

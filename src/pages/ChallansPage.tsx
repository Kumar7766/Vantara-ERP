import { Download, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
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
import { formatDateDisplay, generateDocNumber, generateId, todayISO } from '../lib/calculations';
import { saveDeliveryChallan, updateChallanDeliveryStatus } from '../lib/erpService';
import { downloadDeliveryChallanPdf, exportRowsToCsv } from '../lib/exporters';
import type { AppRoute, ChallanLineItem, DeliveryChallan } from '../types/erp';

export function ChallansPage({
  mode,
  onNavigate,
}: {
  mode: 'create' | 'register';
  onNavigate: (r: AppRoute) => void;
}) {
  const { profile } = useAuth();
  const { deliveryChallans, customers, products, settings, refreshAll } = useErpData();
  const { notify } = useToast();

  const [challanNumber, setChallanNumber] = useState(() =>
    generateDocNumber(settings.challanPrefix, deliveryChallans.length + 1),
  );
  const [challanDate, setChallanDate] = useState(todayISO());
  const [customerId, setCustomerId] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [dispatchDetails, setDispatchDetails] = useState('');
  const [transportDetails, setTransportDetails] = useState('');
  const [remarks, setRemarks] = useState('');
  const [items, setItems] = useState<ChallanLineItem[]>([]);
  const [saving, setSaving] = useState(false);

  const selectedCustomer = customers.find((c) => c.id === customerId);

  const addProduct = (productId: string) => {
    const p = products.find((x) => x.id === productId);
    if (!p) return;
    setItems((prev) => [
      ...prev,
      { productId: p.id, sku: p.sku, name: p.name, hsnCode: p.hsnCode, unit: p.unit, qty: 1 },
    ]);
  };

  const persist = async (status: 'draft' | 'pending_approval') => {
    if (!profile) return;
    if (!selectedCustomer || !deliveryAddress.trim() || items.length === 0) {
      notify('Incomplete challan', 'error', 'Select customer, confirm delivery address, and add items.');
      return;
    }
    setSaving(true);
    try {
      await saveDeliveryChallan(
        {
          id: generateId('dc'),
          challanNumber: challanNumber.trim() || generateDocNumber(settings.challanPrefix, deliveryChallans.length + 1),
          challanDate,
          customerId: selectedCustomer.id,
          customerName: selectedCustomer.name,
          deliveryAddress: deliveryAddress.trim(),
          items,
          dispatchDetails: dispatchDetails.trim(),
          transportDetails: transportDetails.trim(),
          deliveryStatus: 'pending',
          stockPosted: false,
          remarks: remarks.trim(),
          status,
          idempotencyKey: generateId('idem'),
        },
        true,
        profile,
      );
      await refreshAll();
      notify(status === 'pending_approval' ? 'Challan submitted for approval' : 'Draft saved', 'success');
      setItems([]);
      setCustomerId('');
      setDeliveryAddress('');
      setDispatchDetails('');
      setTransportDetails('');
      setRemarks('');
      setChallanNumber(generateDocNumber(settings.challanPrefix, deliveryChallans.length + 2));
      onNavigate('challans-register');
    } catch (err) {
      notify('Save failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const changeDeliveryStatus = async (c: DeliveryChallan, next: DeliveryChallan['deliveryStatus']) => {
    if (!profile) return;
    await updateChallanDeliveryStatus(c.id, c.challanNumber, next, profile);
    await refreshAll();
    notify('Delivery status updated', 'success');
  };

  if (mode === 'create') {
    return (
      <div>
        <PageHeader
          title="Create Delivery Challan"
          description="Operational dispatch document. Linking to a sales bill prevents double stock deduction."
          actions={
            <button type="button" onClick={() => onNavigate('challans-register')} className={secondaryBtnClass}>
              Back to Register
            </button>
          }
        />

        <div className="space-y-5">
          <div className="rounded-[12px] border border-[#E5EAF1] bg-white p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Challan Number</label>
              <input className={`${inputClass} font-mono`} value={challanNumber} onChange={(e) => setChallanNumber(e.target.value)} />
            </div>
            <div>
              <label className={labelClass}>Challan Date</label>
              <input type="date" className={inputClass} value={challanDate} onChange={(e) => setChallanDate(e.target.value)} />
            </div>
            <div>
              <label className={labelClass}>Customer</label>
              <select
                className={inputClass}
                value={customerId}
                onChange={(e) => {
                  const id = e.target.value;
                  setCustomerId(id);
                  const c = customers.find((x) => x.id === id);
                  if (c) setDeliveryAddress(c.shippingAddress || c.billingAddress);
                }}
              >
                <option value="">Select customer...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className={labelClass}>Delivery Address</label>
              <input className={inputClass} value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} />
            </div>
            <div>
              <label className={labelClass}>Dispatch Details</label>
              <input className={inputClass} value={dispatchDetails} onChange={(e) => setDispatchDetails(e.target.value)} placeholder="e.g. Bay 2, Morning Shift" />
            </div>
            <div>
              <label className={labelClass}>Transport / Vehicle Details</label>
              <input className={inputClass} value={transportDetails} onChange={(e) => setTransportDetails(e.target.value)} placeholder="e.g. MH-04-DK-8821" />
            </div>
            <div>
              <label className={labelClass}>Remarks</label>
              <input className={inputClass} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            </div>
          </div>

          <div className="rounded-[12px] border border-[#E5EAF1] bg-white overflow-hidden">
            <div className="p-4 border-b border-[#E5EAF1]">
              <select className={`${inputClass} sm:w-80`} value="" onChange={(e) => e.target.value && addProduct(e.target.value)}>
                <option value="">+ Add product to dispatch...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.sku}) · Stock {p.stockQty}</option>
                ))}
              </select>
            </div>
            <table className="w-full text-left text-[12.5px]">
              <thead className="bg-[#F6F8FC] border-b border-[#E5EAF1] text-[#64748B]">
                <tr>
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-4 py-2.5">SKU</th>
                  <th className="px-4 py-2.5">HSN</th>
                  <th className="px-4 py-2.5 text-right w-32">Quantity</th>
                  <th className="px-4 py-2.5">Unit</th>
                  <th className="px-4 py-2.5 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF1]">
                {items.map((it, idx) => (
                  <tr key={idx}>
                    <td className="px-4 py-2.5 font-medium">{it.name}</td>
                    <td className="px-4 py-2.5 font-mono text-[#64748B]">{it.sku}</td>
                    <td className="px-4 py-2.5 font-mono text-[#64748B]">{it.hsnCode}</td>
                    <td className="px-4 py-2.5">
                      <input
                        type="number"
                        min="1"
                        className="w-full h-8 px-2 text-right font-mono border border-[#E5EAF1] rounded-[6px]"
                        value={it.qty}
                        onChange={(e) => {
                          const qty = Math.max(1, Number(e.target.value));
                          setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, qty } : row)));
                        }}
                      />
                    </td>
                    <td className="px-4 py-2.5 text-[#64748B]">{it.unit}</td>
                    <td className="px-4 py-2.5">
                      <button type="button" onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))} className="text-[#64748B] hover:text-[#DC2626]">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr><td colSpan={6} className="py-10 text-center text-[#64748B]">Add dispatch items to create this challan.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <button type="button" disabled={saving} onClick={() => persist('draft')} className={secondaryBtnClass}>Save Draft</button>
            <button type="button" disabled={saving} onClick={() => persist('pending_approval')} className={royalBtnClass}>{saving ? 'Submitting...' : 'Submit for Approval'}</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Challan Register"
        description="Operational dispatch challans (excluded from Tally sales vouchers)."
        actions={
          <>
            <button type="button" onClick={() => exportRowsToCsv('challan-register', ['Challan #', 'Date', 'Customer', 'Delivery Status', 'Linked Invoice', 'Approval'], deliveryChallans.map((c) => [c.challanNumber, c.challanDate, c.customerName, c.deliveryStatus, c.linkedSalesBillNumber || '', c.status]))} className={secondaryBtnClass}>
              <Download className="w-4 h-4" /> CSV
            </button>
            <button type="button" onClick={() => onNavigate('challans-create')} className={primaryBtnClass}>
              <Plus className="w-4 h-4" /> Create Challan
            </button>
          </>
        }
      />

      <DataTable
        rows={deliveryChallans}
        searchPlaceholder="Search challan #, customer, or transport..."
        searchFilter={(c, q) =>
          c.challanNumber.toLowerCase().includes(q) ||
          c.customerName.toLowerCase().includes(q) ||
          (c.transportDetails || '').toLowerCase().includes(q)
        }
        columns={[
          { key: 'num', label: 'Challan #', render: (c) => <span className="font-mono font-medium text-[#172554]">{c.challanNumber}</span> },
          { key: 'date', label: 'Date', render: (c) => <span className="text-[#64748B] whitespace-nowrap">{formatDateDisplay(c.challanDate)}</span> },
          { key: 'customer', label: 'Customer', render: (c) => <div><p className="font-medium">{c.customerName}</p><p className="text-[11.5px] text-[#64748B]">{c.transportDetails || '—'}</p></div> },
          { key: 'linked', label: 'Linked Invoice', render: (c) => <span className="font-mono text-[12px] text-[#2563EB]">{c.linkedSalesBillNumber || 'Unlinked'}</span> },
          { key: 'approval', label: 'Approval', render: (c) => <StatusText status={c.status} /> },
          {
            key: 'delivery',
            label: 'Delivery',
            render: (c) =>
              c.status === 'approved' ? (
                <select
                  className="h-8 px-2 text-[12px] border border-[#E5EAF1] rounded-[6px] bg-white"
                  value={c.deliveryStatus}
                  onChange={(e) => changeDeliveryStatus(c, e.target.value as DeliveryChallan['deliveryStatus'])}
                >
                  <option value="pending">Pending</option>
                  <option value="dispatched">Dispatched</option>
                  <option value="delivered">Delivered</option>
                </select>
              ) : (
                <StatusText status={c.deliveryStatus} />
              ),
          },
          {
            key: 'pdf',
            label: 'PDF',
            align: 'right',
            render: (c) => (
              <button type="button" onClick={() => downloadDeliveryChallanPdf(c, settings)} className="text-[12.5px] font-medium text-[#2563EB] hover:underline">
                Download
              </button>
            ),
          },
        ]}
      />
    </div>
  );
}

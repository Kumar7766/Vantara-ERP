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
import { formatCurrency, generateId } from '../lib/calculations';
import { saveProduct } from '../lib/erpService';
import type { Product } from '../types/erp';

const EMPTY_FORM = {
  id: '',
  sku: '',
  barcode: '',
  name: '',
  category: 'General',
  hsnCode: '',
  unit: 'Box',
  purchaseRate: 0,
  saleRate: 0,
  taxPercent: 18,
  stockQty: 0,
  reorderLevel: 10,
  status: 'active' as 'active' | 'inactive',
};

export function ProductsPage() {
  const { profile, isSuperAdmin } = useAuth();
  const { products, refreshAll } = useErpData();
  const { notify } = useToast();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const visibleProducts = lowStockOnly ? products.filter((p) => p.stockQty <= p.reorderLevel) : products;

  const openCreate = () => {
    setForm({
      ...EMPTY_FORM,
      id: generateId('prd'),
      sku: `SKU-${String(products.length + 101).padStart(3, '0')}`,
      barcode: `8901001${String(Math.floor(10000 + Math.random() * 89999))}`,
    });
    setEditing(false);
    setOpen(true);
  };

  const openEdit = (p: Product) => {
    setForm({
      id: p.id,
      sku: p.sku,
      barcode: p.barcode,
      name: p.name,
      category: p.category,
      hsnCode: p.hsnCode,
      unit: p.unit,
      purchaseRate: p.purchaseRate,
      saleRate: p.saleRate,
      taxPercent: p.taxPercent,
      stockQty: p.stockQty,
      reorderLevel: p.reorderLevel,
      status: p.status,
    });
    setEditing(true);
    setOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    try {
      await saveProduct(
        {
          id: form.id,
          sku: form.sku.trim().toUpperCase(),
          barcode: form.barcode.trim(),
          name: form.name.trim(),
          category: form.category.trim(),
          hsnCode: form.hsnCode.trim(),
          unit: form.unit.trim(),
          purchaseRate: Number(form.purchaseRate) || 0,
          saleRate: Number(form.saleRate) || 0,
          taxPercent: Number(form.taxPercent) || 0,
          stockQty: Number(form.stockQty) || 0,
          reorderLevel: Number(form.reorderLevel) || 0,
          status: form.status,
        },
        !editing,
        profile,
      );
      await refreshAll();
      setOpen(false);
      notify(editing ? 'Product updated' : 'Product added', 'success');
    } catch (err) {
      notify('Save failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const lowCount = products.filter((p) => p.stockQty <= p.reorderLevel).length;

  return (
    <div>
      <PageHeader
        title="Products & Inventory"
        description="SKU master, barcode registry, HSN codes, GST tax slabs, and posted stock quantities."
        actions={
          <button type="button" onClick={openCreate} className={primaryBtnClass}>
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        }
      />

      <DataTable
        rows={visibleProducts}
        searchPlaceholder="Search by name, SKU, barcode, or HSN..."
        searchFilter={(p, q) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q) ||
          p.hsnCode.toLowerCase().includes(q)
        }
        toolbarExtra={
          <div className="inline-flex items-center gap-1 p-1 bg-[#F6F8FC] border border-[#E5EAF1] rounded-[8px]">
            <button
              type="button"
              onClick={() => setLowStockOnly(false)}
              className={`px-3 py-1 text-[12px] font-medium rounded-[6px] ${!lowStockOnly ? 'bg-white text-[#111827] shadow-sm' : 'text-[#64748B]'}`}
            >
              All ({products.length})
            </button>
            <button
              type="button"
              onClick={() => setLowStockOnly(true)}
              className={`px-3 py-1 text-[12px] font-medium rounded-[6px] ${lowStockOnly ? 'bg-white text-[#DC2626] shadow-sm' : 'text-[#64748B]'}`}
            >
              Low Stock ({lowCount})
            </button>
          </div>
        }
        emptyTitle="No products in catalog"
        emptyDescription="Add SKUs with HSN codes and GST slabs to enable fast billing and barcode POS."
        columns={[
          { key: 'sku', label: 'SKU / Barcode', render: (p) => <div><p className="font-mono text-[12.5px] font-medium text-[#172554]">{p.sku}</p><p className="font-mono text-[11px] text-[#64748B]">{p.barcode}</p></div> },
          { key: 'name', label: 'Product', render: (p) => <div><p className="font-medium text-[#111827]">{p.name}</p><p className="text-[12px] text-[#64748B]">{p.category} · HSN {p.hsnCode}</p></div> },
          { key: 'purchase', label: 'Purchase Rate', align: 'right', render: (p) => <span className="font-mono tabular-nums text-[#64748B]">{formatCurrency(p.purchaseRate)}</span> },
          { key: 'sale', label: 'Sale Rate', align: 'right', render: (p) => <span className="font-mono tabular-nums font-medium">{formatCurrency(p.saleRate)}</span> },
          { key: 'gst', label: 'GST %', align: 'right', render: (p) => <span className="font-mono tabular-nums">{p.taxPercent}%</span> },
          {
            key: 'stock',
            label: 'Stock',
            align: 'right',
            render: (p) => (
              <span className={`font-mono tabular-nums font-semibold ${p.stockQty <= p.reorderLevel ? 'text-[#DC2626]' : 'text-[#111827]'}`}>
                {p.stockQty} {p.unit}
              </span>
            ),
          },
          { key: 'status', label: 'Status', render: (p) => <StatusText status={p.status} /> },
          {
            key: 'actions',
            label: 'Edit',
            align: 'right',
            render: (p) => (
              <button type="button" onClick={() => openEdit(p)} className="text-[12.5px] font-medium text-[#2563EB] hover:underline">
                Edit
              </button>
            ),
          },
        ]}
      />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit Product' : 'Add Product'}
        subtitle="Approved sales bills deduct stock and approved purchases add stock automatically."
        footer={
          <>
            <button type="button" onClick={() => setOpen(false)} className={secondaryBtnClass}>Cancel</button>
            <button type="submit" form="product-form" disabled={saving} className={primaryBtnClass}>
              {saving ? 'Saving...' : 'Save Product'}
            </button>
          </>
        }
      >
        <form id="product-form" onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className={labelClass}>Product Name</label>
            <input className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div>
            <label className={labelClass}>SKU</label>
            <input className={`${inputClass} font-mono uppercase`} value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} required />
          </div>
          <div>
            <label className={labelClass}>Barcode</label>
            <input className={`${inputClass} font-mono`} value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} required />
          </div>
          <div>
            <label className={labelClass}>Category</label>
            <input className={inputClass} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} required />
          </div>
          <div>
            <label className={labelClass}>HSN Code</label>
            <input className={`${inputClass} font-mono`} value={form.hsnCode} onChange={(e) => setForm({ ...form, hsnCode: e.target.value })} required />
          </div>
          <div>
            <label className={labelClass}>Unit</label>
            <select className={inputClass} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
              {['Pcs', 'Box', 'Case', 'Carton', 'Bag', 'Tin', 'Pack', 'Bundle', 'Kg', 'Ltr'].map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>GST Slab (%)</label>
            <select className={inputClass} value={form.taxPercent} onChange={(e) => setForm({ ...form, taxPercent: Number(e.target.value) })}>
              {[0, 5, 12, 18, 28].map((t) => (
                <option key={t} value={t}>{t}%</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Purchase Rate (INR)</label>
            <input type="number" min="0" step="0.01" className={`${inputClass} font-mono tabular-nums`} value={form.purchaseRate} onChange={(e) => setForm({ ...form, purchaseRate: Number(e.target.value) })} required />
          </div>
          <div>
            <label className={labelClass}>Sale Rate (INR)</label>
            <input type="number" min="0" step="0.01" className={`${inputClass} font-mono tabular-nums`} value={form.saleRate} onChange={(e) => setForm({ ...form, saleRate: Number(e.target.value) })} required />
          </div>
          <div>
            <label className={labelClass}>Stock Quantity</label>
            <input
              type="number"
              disabled={editing && !isSuperAdmin}
              className={`${inputClass} font-mono tabular-nums`}
              value={form.stockQty}
              onChange={(e) => setForm({ ...form, stockQty: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className={labelClass}>Reorder Level</label>
            <input type="number" min="0" className={`${inputClass} font-mono tabular-nums`} value={form.reorderLevel} onChange={(e) => setForm({ ...form, reorderLevel: Number(e.target.value) })} />
          </div>
        </form>
      </Modal>
    </div>
  );
}

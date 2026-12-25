import {
  ArrowUpRight,
  Database,
  FilePlus2,
  MonitorSmartphone,
  ReceiptIndianRupee,
  ShoppingBag,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  EmptyState,
  ErrorBanner,
  PageHeader,
  primaryBtnClass,
  secondaryBtnClass,
  StatCard,
  StatusText,
  TableSkeleton,
} from '../components/ui/Primitives';
import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import { useToast } from '../context/ToastContext';
import { formatCompactCurrency, formatCurrency, formatDateDisplay, todayISO } from '../lib/calculations';
import { loadSampleWholesaleData } from '../lib/seedData';
import type { AppRoute } from '../types/erp';

type DateRangePreset = 'today' | 'week' | 'month' | 'all' | 'custom';

function getStartDate(preset: DateRangePreset, customStart: string): string {
  const now = new Date();
  if (preset === 'today') return todayISO();
  if (preset === 'week') {
    const d = new Date(now);
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  }
  if (preset === 'month') {
    const d = new Date(now.getFullYear(), now.getMonth(), 1);
    return d.toISOString().slice(0, 10);
  }
  if (preset === 'custom') return customStart || '2000-01-01';
  return '2000-01-01';
}

export function DashboardPage({ onNavigate }: { onNavigate: (r: AppRoute) => void }) {
  const { profile, isSuperAdmin } = useAuth();
  const {
    loading,
    error,
    salesBills,
    purchaseBills,
    moneyReceipts,
    deliveryChallans,
    customers,
    approvalHistory,
    tallyJobs,
    pendingApprovalCount,
    refreshAll,
  } = useErpData();
  const { notify } = useToast();

  const [preset, setPreset] = useState<DateRangePreset>('all');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState(todayISO());
  const [seeding, setSeeding] = useState(false);

  const rangeStart = getStartDate(preset, customStart);
  const rangeEnd = preset === 'custom' ? customEnd || todayISO() : '2099-12-31';

  const inRange = (isoDate: string) => isoDate >= rangeStart && isoDate <= rangeEnd;

  const filteredSales = useMemo(() => salesBills.filter((b) => inRange(b.invoiceDate)), [salesBills, rangeStart, rangeEnd]);
  const filteredPurchases = useMemo(
    () => purchaseBills.filter((b) => inRange(b.invoiceDate)),
    [purchaseBills, rangeStart, rangeEnd],
  );
  const filteredReceipts = useMemo(
    () => moneyReceipts.filter((r) => inRange(r.receiptDate)),
    [moneyReceipts, rangeStart, rangeEnd],
  );
  const filteredChallans = useMemo(
    () => deliveryChallans.filter((c) => inRange(c.challanDate)),
    [deliveryChallans, rangeStart, rangeEnd],
  );

  const todaysSales = useMemo(
    () =>
      salesBills
        .filter((b) => b.invoiceDate === todayISO() && b.status !== 'cancelled' && b.status !== 'rejected')
        .reduce((acc, b) => acc + b.grandTotal, 0),
    [salesBills],
  );

  const totalPurchases = useMemo(
    () => filteredPurchases.filter((b) => b.status === 'approved').reduce((acc, b) => acc + b.grandTotal, 0),
    [filteredPurchases],
  );

  const moneyReceived = useMemo(
    () => filteredReceipts.filter((r) => r.status === 'approved').reduce((acc, r) => acc + r.amount, 0),
    [filteredReceipts],
  );

  const approvedCount =
    filteredSales.filter((b) => b.status === 'approved').length +
    filteredPurchases.filter((b) => b.status === 'approved').length +
    filteredReceipts.filter((r) => r.status === 'approved').length +
    filteredChallans.filter((c) => c.status === 'approved').length;

  const outstandingAmount = useMemo(
    () => customers.reduce((acc, c) => acc + Math.max(0, c.outstandingBalance), 0),
    [customers],
  );

  // Sales vs Purchase by date/month
  const monthlyChartData = useMemo(() => {
    const map = new Map<string, { label: string; sales: number; purchases: number; receipts: number }>();
    const keyOf = (iso: string) => iso.slice(0, 7);
    const labelOf = (ym: string) => {
      const [y, m] = ym.split('-');
      const d = new Date(Number(y), Number(m) - 1, 1);
      return d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
    };
    for (const s of filteredSales) {
      if (s.status === 'cancelled' || s.status === 'rejected') continue;
      const k = keyOf(s.invoiceDate);
      const entry = map.get(k) || { label: labelOf(k), sales: 0, purchases: 0, receipts: 0 };
      entry.sales += s.grandTotal;
      map.set(k, entry);
    }
    for (const p of filteredPurchases) {
      if (p.status === 'cancelled' || p.status === 'rejected') continue;
      const k = keyOf(p.invoiceDate);
      const entry = map.get(k) || { label: labelOf(k), sales: 0, purchases: 0, receipts: 0 };
      entry.purchases += p.grandTotal;
      map.set(k, entry);
    }
    for (const r of filteredReceipts) {
      if (r.status === 'cancelled' || r.status === 'rejected') continue;
      const k = keyOf(r.receiptDate);
      const entry = map.get(k) || { label: labelOf(k), sales: 0, purchases: 0, receipts: 0 };
      entry.receipts += r.amount;
      map.set(k, entry);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);
  }, [filteredSales, filteredPurchases, filteredReceipts]);

  const txDistribution = useMemo(
    () =>
      [
        { name: 'Sales Bills', value: filteredSales.length, color: '#172554' },
        { name: 'Purchase Bills', value: filteredPurchases.length, color: '#2563EB' },
        { name: 'Money Receipts', value: filteredReceipts.length, color: '#16A34A' },
        { name: 'Delivery Challans', value: filteredChallans.length, color: '#F59E0B' },
      ].filter((x) => x.value > 0),
    [filteredSales, filteredPurchases, filteredReceipts, filteredChallans],
  );

  const employeePerf = useMemo(() => {
    const map = new Map<string, { name: string; count: number; value: number }>();
    for (const s of filteredSales) {
      const name = s.createdByName || 'Staff';
      const e = map.get(name) || { name, count: 0, value: 0 };
      e.count += 1;
      e.value += s.grandTotal;
      map.set(name, e);
    }
    for (const p of filteredPurchases) {
      const name = p.createdByName || 'Staff';
      const e = map.get(name) || { name, count: 0, value: 0 };
      e.count += 1;
      e.value += p.grandTotal;
      map.set(name, e);
    }
    return Array.from(map.values()).sort((a, b) => b.value - a.value).slice(0, 6);
  }, [filteredSales, filteredPurchases]);

  const pendingQueue = useMemo(() => {
    const items: { id: string; docNumber: string; type: string; party: string; amount: number; date: string; by: string }[] = [];
    salesBills
      .filter((b) => b.status === 'pending_approval')
      .forEach((b) =>
        items.push({ id: b.id, docNumber: b.invoiceNumber, type: 'Sales Bill', party: b.customerName, amount: b.grandTotal, date: b.invoiceDate, by: b.createdByName }),
      );
    purchaseBills
      .filter((b) => b.status === 'pending_approval')
      .forEach((b) =>
        items.push({ id: b.id, docNumber: b.billNumber, type: 'Purchase Bill', party: b.supplierName, amount: b.grandTotal, date: b.invoiceDate, by: b.createdByName }),
      );
    moneyReceipts
      .filter((r) => r.status === 'pending_approval')
      .forEach((r) =>
        items.push({ id: r.id, docNumber: r.receiptNumber, type: 'Money Receipt', party: r.customerName, amount: r.amount, date: r.receiptDate, by: r.createdByName }),
      );
    deliveryChallans
      .filter((c) => c.status === 'pending_approval')
      .forEach((c) =>
        items.push({ id: c.id, docNumber: c.challanNumber, type: 'Delivery Challan', party: c.customerName, amount: 0, date: c.challanDate, by: c.createdByName }),
      );
    return items.slice(0, 6);
  }, [salesBills, purchaseBills, moneyReceipts, deliveryChallans]);

  const handleSeedDemo = async () => {
    if (!profile) return;
    setSeeding(true);
    try {
      await loadSampleWholesaleData(profile);
      await refreshAll();
      notify('Sample data loaded', 'success', 'Demo wholesale records have been added and flagged clearly.');
    } catch (err) {
      notify('Failed to load sample data', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSeeding(false);
    }
  };

  const hasAnyData =
    salesBills.length > 0 || purchaseBills.length > 0 || customers.length > 0 || moneyReceipts.length > 0;

  return (
    <div>
      <PageHeader
        title={isSuperAdmin ? 'Executive Dashboard' : 'Operations Overview'}
        description={`Real-time financial snapshot for ${isSuperAdmin ? 'all branch transactions' : 'your submitted transactions'}.`}
        actions={
          <>
            <button type="button" onClick={() => onNavigate('sales-create')} className={primaryBtnClass}>
              <FilePlus2 className="w-4 h-4" />
              New Sales Bill
            </button>
            <button type="button" onClick={() => onNavigate('pos')} className={secondaryBtnClass}>
              <MonitorSmartphone className="w-4 h-4" />
              POS Mode
            </button>
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={refreshAll} />}

      {/* Date Range Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#E5EAF1] rounded-[10px] w-fit flex-wrap">
          {([
            ['today', 'Today'],
            ['week', 'This Week'],
            ['month', 'This Month'],
            ['all', 'All Time'],
            ['custom', 'Custom Range'],
          ] as [DateRangePreset, string][]).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPreset(key)}
              className={`px-3 py-1.5 text-[12.5px] font-medium rounded-[7px] transition-colors whitespace-nowrap ${
                preset === key ? 'bg-[#172554] text-white' : 'text-[#64748B] hover:text-[#111827]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {preset === 'custom' && (
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="h-9 px-2.5 text-[12.5px] bg-white border border-[#E5EAF1] rounded-[8px]"
            />
            <span className="text-[#64748B] text-[12px]">to</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="h-9 px-2.5 text-[12.5px] bg-white border border-[#E5EAF1] rounded-[8px]"
            />
          </div>
        )}
      </div>

      {loading && !hasAnyData ? (
        <TableSkeleton rows={6} />
      ) : !hasAnyData ? (
        <EmptyState
          title="Your ERP workspace is ready"
          description="No transactions recorded yet. Create your first customer and sales bill, or load a flagged sample wholesale dataset to explore all charts, approvals, and Tally exports."
          action={
            <div className="flex items-center justify-center gap-3 flex-wrap">
              {isSuperAdmin && (
                <button type="button" disabled={seeding} onClick={handleSeedDemo} className={primaryBtnClass}>
                  <Database className="w-4 h-4" />
                  {seeding ? 'Loading Sample Data...' : 'Load Sample Wholesale Data'}
                </button>
              )}
              <button type="button" onClick={() => onNavigate('sales-create')} className={secondaryBtnClass}>
                Create First Sales Bill
              </button>
            </div>
          }
        />
      ) : (
        <>
          {/* 6 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 mb-6">
            <StatCard
              label="Today's Sales"
              value={formatCurrency(todaysSales)}
              meta={`${salesBills.filter((b) => b.invoiceDate === todayISO()).length} bill(s) dated today`}
              tone="accent"
              onClick={() => onNavigate('sales')}
            />
            <StatCard
              label="Total Purchases (Approved)"
              value={formatCurrency(totalPurchases)}
              meta={`${filteredPurchases.length} bill(s) in selected range`}
              onClick={() => onNavigate('purchases')}
            />
            <StatCard
              label="Money Received (Approved)"
              value={formatCurrency(moneyReceived)}
              meta={`${filteredReceipts.length} receipt(s) recorded`}
              tone="success"
              onClick={() => onNavigate('receipts-register')}
            />
            <StatCard
              label="Pending Approvals"
              value={String(pendingApprovalCount)}
              meta="Awaiting Super Admin review"
              tone={pendingApprovalCount > 0 ? 'warning' : 'default'}
              onClick={isSuperAdmin ? () => onNavigate('approvals') : undefined}
            />
            <StatCard
              label="Approved Transactions"
              value={String(approvedCount)}
              meta="Posted across all 4 modules"
              onClick={() => onNavigate('reports')}
            />
            <StatCard
              label="Outstanding Receivables"
              value={formatCurrency(outstandingAmount)}
              meta={`Across ${customers.filter((c) => c.outstandingBalance > 0).length} customer(s)`}
              tone={outstandingAmount > 0 ? 'danger' : 'default'}
              onClick={() => onNavigate('customers')}
            />
          </div>

          {/* Primary Quick Actions row */}
          <div className="flex items-center gap-2.5 flex-wrap mb-6">
            <button type="button" onClick={() => onNavigate('purchases-create')} className={secondaryBtnClass}>
              <ShoppingBag className="w-4 h-4 text-[#64748B]" />
              Create Purchase Bill
            </button>
            <button type="button" onClick={() => onNavigate('receipts-create')} className={secondaryBtnClass}>
              <ReceiptIndianRupee className="w-4 h-4 text-[#64748B]" />
              Record Money Receipt
            </button>
            <button type="button" onClick={() => onNavigate('challans-create')} className={secondaryBtnClass}>
              Create Delivery Challan
            </button>
            {isSuperAdmin && (
              <button type="button" onClick={() => onNavigate('approvals')} className={secondaryBtnClass}>
                Review Approvals ({pendingApprovalCount})
              </button>
            )}
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 mb-6">
            <div className="xl:col-span-2 rounded-[12px] border border-[#E5EAF1] bg-white p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#111827]">Sales vs Purchase Trend</h2>
                  <p className="text-[12px] text-[#64748B]">Monthly transaction value (INR)</p>
                </div>
              </div>
              <div className="h-[270px] w-full">
                {monthlyChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyChartData} barGap={6}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF1" vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                      <YAxis
                        tick={{ fill: '#64748B', fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v) => formatCompactCurrency(Number(v))}
                      />
                      <Tooltip
                        formatter={(val) => formatCurrency(Number(val))}
                        contentStyle={{ borderRadius: 10, border: '1px solid #E5EAF1', fontSize: 12 }}
                      />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="sales" name="Sales" fill="#172554" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="purchases" name="Purchases" fill="#2563EB" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-[13px] text-[#64748B]">
                    No monthly data in selected range
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-[12px] border border-[#E5EAF1] bg-white p-5">
              <h2 className="text-[15px] font-semibold text-[#111827]">Transaction Distribution</h2>
              <p className="text-[12px] text-[#64748B] mb-3">Document count by module</p>
              <div className="h-[270px] w-full">
                {txDistribution.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={txDistribution}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={56}
                        outerRadius={88}
                        paddingAngle={3}
                      >
                        {txDistribution.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E5EAF1', fontSize: 12 }} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-[13px] text-[#64748B]">
                    No documents in range
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 mb-6">
            <div className="rounded-[12px] border border-[#E5EAF1] bg-white p-5">
              <h2 className="text-[15px] font-semibold text-[#111827]">Revenue &amp; Collections</h2>
              <p className="text-[12px] text-[#64748B] mb-4">Sales billed compared to money received</p>
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={monthlyChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF1" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis
                      tick={{ fill: '#64748B', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatCompactCurrency(Number(v))}
                    />
                    <Tooltip
                      formatter={(val) => formatCurrency(Number(val))}
                      contentStyle={{ borderRadius: 10, border: '1px solid #E5EAF1', fontSize: 12 }}
                    />
                    <Area type="monotone" dataKey="sales" name="Sales" stroke="#172554" fill="#172554" fillOpacity={0.08} strokeWidth={2} />
                    <Area type="monotone" dataKey="receipts" name="Collections" stroke="#16A34A" fill="#16A34A" fillOpacity={0.08} strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-[12px] border border-[#E5EAF1] bg-white p-5">
              <h2 className="text-[15px] font-semibold text-[#111827]">Employee Transaction Value</h2>
              <p className="text-[12px] text-[#64748B] mb-4">Sales &amp; purchase entries prepared per staff member</p>
              <div className="h-[240px]">
                {employeePerf.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={employeePerf} layout="vertical" margin={{ left: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF1" horizontal={false} />
                      <XAxis
                        type="number"
                        tick={{ fill: '#64748B', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v) => formatCompactCurrency(Number(v))}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={110}
                        tick={{ fill: '#111827', fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(val) => formatCurrency(Number(val))}
                        contentStyle={{ borderRadius: 10, border: '1px solid #E5EAF1', fontSize: 12 }}
                      />
                      <Bar dataKey="value" name="Total Value" fill="#2563EB" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-[13px] text-[#64748B]">
                    No employee activity recorded
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Operational queues */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            <div className="xl:col-span-2 rounded-[12px] border border-[#E5EAF1] bg-white overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5EAF1]">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#111827]">Pending Approval Queue</h2>
                  <p className="text-[12px] text-[#64748B]">Documents waiting to be posted</p>
                </div>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => onNavigate('approvals')}
                    className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#2563EB] hover:underline whitespace-nowrap"
                  >
                    Open Approvals <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {pendingQueue.length === 0 ? (
                <div className="py-10 px-5 text-center text-[13px] text-[#64748B]">
                  All submitted transactions have been reviewed.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F6F8FC] border-b border-[#E5EAF1] text-[12px] text-[#64748B]">
                        <th className="px-4 py-2.5 font-semibold">Document</th>
                        <th className="px-4 py-2.5 font-semibold">Type</th>
                        <th className="px-4 py-2.5 font-semibold">Party</th>
                        <th className="px-4 py-2.5 font-semibold">Prepared By</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5EAF1] text-[13px]">
                      {pendingQueue.map((item) => (
                        <tr key={`${item.type}_${item.id}`} className="hover:bg-[#F6F8FC]/60">
                          <td className="px-4 py-3 font-mono font-medium text-[#172554]">{item.docNumber}</td>
                          <td className="px-4 py-3 text-[#64748B]">{item.type}</td>
                          <td className="px-4 py-3">{item.party}</td>
                          <td className="px-4 py-3 text-[#64748B]">{item.by}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums font-medium">
                            {item.amount > 0 ? formatCurrency(item.amount) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="space-y-5">
              {isSuperAdmin && (
                <div className="rounded-[12px] border border-[#E5EAF1] bg-white p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-[15px] font-semibold text-[#111827]">Tally Sync Queue</h2>
                    <button
                      type="button"
                      onClick={() => onNavigate('tally')}
                      className="text-[12px] font-medium text-[#2563EB] hover:underline"
                    >
                      Manage
                    </button>
                  </div>
                  <div className="space-y-2.5 text-[13px]">
                    <div className="flex items-center justify-between">
                      <span className="text-[#64748B]">Synced Vouchers</span>
                      <span className="font-mono font-semibold text-[#16A34A] tabular-nums">
                        {tallyJobs.filter((j) => j.status === 'synced').length}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#64748B]">Pending Local Agent</span>
                      <span className="font-mono font-semibold text-[#D97706] tabular-nums">
                        {tallyJobs.filter((j) => j.status === 'pending' || j.status === 'exported').length}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#64748B]">Failed Jobs</span>
                      <span className="font-mono font-semibold text-[#DC2626] tabular-nums">
                        {tallyJobs.filter((j) => j.status === 'failed').length}
                      </span>
                    </div>
                  </div>
                  <p className="text-[11.5px] text-[#64748B] mt-3 pt-3 border-t border-[#E5EAF1]">
                    Requires local Tally.ERP 9 integration agent running on the branch PC.
                  </p>
                </div>
              )}

              <div className="rounded-[12px] border border-[#E5EAF1] bg-white p-5">
                <h2 className="text-[15px] font-semibold text-[#111827] mb-3">Recent Activity</h2>
                <div className="space-y-3">
                  {approvalHistory.slice(0, 5).map((h) => (
                    <div key={h.id} className="text-[12.5px] border-b border-[#E5EAF1] last:border-b-0 pb-2.5 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-medium text-[#172554]">{h.docNumber}</span>
                        <StatusText status={h.action} />
                      </div>
                      <p className="text-[#64748B] mt-0.5 truncate">
                        {h.actorName} · {h.remarks || h.docType.replace('_', ' ')}
                      </p>
                    </div>
                  ))}
                  {approvalHistory.length === 0 && (
                    <p className="text-[13px] text-[#64748B]">No recent workflow events.</p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Recent Sales Bills */}
          <div className="mt-5 rounded-[12px] border border-[#E5EAF1] bg-white overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5EAF1]">
              <h2 className="text-[15px] font-semibold text-[#111827]">Recent Sales Bills</h2>
              <button
                type="button"
                onClick={() => onNavigate('sales')}
                className="text-[12.5px] font-medium text-[#2563EB] hover:underline"
              >
                View all
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F6F8FC] border-b border-[#E5EAF1] text-[12px] text-[#64748B]">
                    <th className="px-4 py-2.5 font-semibold">Invoice #</th>
                    <th className="px-4 py-2.5 font-semibold">Date</th>
                    <th className="px-4 py-2.5 font-semibold">Customer</th>
                    <th className="px-4 py-2.5 font-semibold">Type</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Grand Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF1] text-[13px]">
                  {salesBills.slice(0, 5).map((b) => (
                    <tr key={b.id} className="hover:bg-[#F6F8FC]/60">
                      <td className="px-4 py-3 font-mono font-medium text-[#172554]">{b.invoiceNumber}</td>
                      <td className="px-4 py-3 text-[#64748B] whitespace-nowrap">{formatDateDisplay(b.invoiceDate)}</td>
                      <td className="px-4 py-3">{b.customerName}</td>
                      <td className="px-4 py-3 text-[#64748B]">{b.invoiceType === 'GST' ? 'GST' : 'Non-GST'}</td>
                      <td className="px-4 py-3">
                        <StatusText status={b.status} />
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-medium">
                        {formatCurrency(b.grandTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

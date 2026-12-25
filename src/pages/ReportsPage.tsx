import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PageHeader, secondaryBtnClass } from '../components/ui/Primitives';
import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import { formatCurrency } from '../lib/calculations';
import { exportReportToPdf, exportRowsToCsv, exportRowsToExcel } from '../lib/exporters';

type ReportKey =
  | 'sales_register'
  | 'purchase_register'
  | 'receipt_register'
  | 'challan_register'
  | 'customer_sales'
  | 'supplier_purchases'
  | 'employee_perf'
  | 'approval_report'
  | 'outstanding_receivables'
  | 'tally_sync';

const REPORTS: { key: ReportKey; label: string; adminOnly?: boolean }[] = [
  { key: 'sales_register', label: 'Sales Bill Register' },
  { key: 'purchase_register', label: 'Purchase Bill Register' },
  { key: 'receipt_register', label: 'Money Receipt Register' },
  { key: 'challan_register', label: 'Delivery Challan Register' },
  { key: 'customer_sales', label: 'Customer-wise Sales' },
  { key: 'supplier_purchases', label: 'Supplier-wise Purchases' },
  { key: 'employee_perf', label: 'Employee Performance' },
  { key: 'approval_report', label: 'Approval Report' },
  { key: 'outstanding_receivables', label: 'Outstanding Receivables' },
  { key: 'tally_sync', label: 'Tally Synchronization Report', adminOnly: true },
];

export function ReportsPage() {
  const { isSuperAdmin } = useAuth();
  const { salesBills, purchaseBills, moneyReceipts, deliveryChallans, customers, approvalHistory, tallyJobs } = useErpData();

  const [active, setActive] = useState<ReportKey>('sales_register');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const inRange = (d: string) => (!dateFrom || d >= dateFrom) && (!dateTo || d <= dateTo);

  const reportData = useMemo<{ title: string; headers: string[]; rows: (string | number)[][] }>(() => {
    switch (active) {
      case 'sales_register':
        return {
          title: 'Sales Bill Register',
          headers: ['Invoice #', 'Date', 'Type', 'Customer', 'Taxable', 'GST', 'Grand Total', 'Paid', 'Status'],
          rows: salesBills
            .filter((b) => inRange(b.invoiceDate) && (statusFilter === 'all' || b.status === statusFilter))
            .map((b) => [b.invoiceNumber, b.invoiceDate, b.invoiceType, b.customerName, b.taxableAmount, b.cgst + b.sgst + b.igst, b.grandTotal, b.paidAmount, b.status]),
        };
      case 'purchase_register':
        return {
          title: 'Purchase Bill Register',
          headers: ['Bill #', 'Supplier Inv #', 'Date', 'Supplier', 'Taxable', 'GST', 'Grand Total', 'Status'],
          rows: purchaseBills
            .filter((b) => inRange(b.invoiceDate) && (statusFilter === 'all' || b.status === statusFilter))
            .map((b) => [b.billNumber, b.supplierInvoiceNumber, b.invoiceDate, b.supplierName, b.taxableAmount, b.cgst + b.sgst + b.igst, b.grandTotal, b.status]),
        };
      case 'receipt_register':
        return {
          title: 'Money Receipt Register',
          headers: ['Receipt #', 'Date', 'Customer', 'Mode', 'Reference', 'Amount', 'Status'],
          rows: moneyReceipts
            .filter((r) => inRange(r.receiptDate) && (statusFilter === 'all' || r.status === statusFilter))
            .map((r) => [r.receiptNumber, r.receiptDate, r.customerName, r.paymentMode, r.referenceNumber || '', r.amount, r.status]),
        };
      case 'challan_register':
        return {
          title: 'Delivery Challan Register',
          headers: ['Challan #', 'Date', 'Customer', 'Transport', 'Linked Bill', 'Delivery', 'Status'],
          rows: deliveryChallans
            .filter((c) => inRange(c.challanDate) && (statusFilter === 'all' || c.status === statusFilter))
            .map((c) => [c.challanNumber, c.challanDate, c.customerName, c.transportDetails || '', c.linkedSalesBillNumber || 'Unlinked', c.deliveryStatus, c.status]),
        };
      case 'customer_sales': {
        const map = new Map<string, { name: string; count: number; total: number; paid: number }>();
        salesBills.filter((b) => inRange(b.invoiceDate) && b.status === 'approved').forEach((b) => {
          const e = map.get(b.customerId) || { name: b.customerName, count: 0, total: 0, paid: 0 };
          e.count += 1; e.total += b.grandTotal; e.paid += b.paidAmount;
          map.set(b.customerId, e);
        });
        return {
          title: 'Customer-wise Approved Sales',
          headers: ['Customer', 'Invoices', 'Total Sales (INR)', 'Collected (INR)', 'Balance (INR)'],
          rows: Array.from(map.values()).map((v) => [v.name, v.count, v.total, v.paid, v.total - v.paid]),
        };
      }
      case 'supplier_purchases': {
        const map = new Map<string, { name: string; count: number; total: number }>();
        purchaseBills.filter((b) => inRange(b.invoiceDate) && b.status === 'approved').forEach((b) => {
          const e = map.get(b.supplierId) || { name: b.supplierName, count: 0, total: 0 };
          e.count += 1; e.total += b.grandTotal;
          map.set(b.supplierId, e);
        });
        return {
          title: 'Supplier-wise Approved Purchases',
          headers: ['Supplier', 'Bills', 'Total Purchases (INR)'],
          rows: Array.from(map.values()).map((v) => [v.name, v.count, v.total]),
        };
      }
      case 'employee_perf': {
        const map = new Map<string, { name: string; sales: number; purchases: number; receipts: number; value: number }>();
        salesBills.filter((b) => inRange(b.invoiceDate)).forEach((b) => {
          const e = map.get(b.createdByName) || { name: b.createdByName, sales: 0, purchases: 0, receipts: 0, value: 0 };
          e.sales += 1; e.value += b.grandTotal; map.set(b.createdByName, e);
        });
        purchaseBills.filter((b) => inRange(b.invoiceDate)).forEach((b) => {
          const e = map.get(b.createdByName) || { name: b.createdByName, sales: 0, purchases: 0, receipts: 0, value: 0 };
          e.purchases += 1; e.value += b.grandTotal; map.set(b.createdByName, e);
        });
        moneyReceipts.filter((r) => inRange(r.receiptDate)).forEach((r) => {
          const e = map.get(r.createdByName) || { name: r.createdByName, sales: 0, purchases: 0, receipts: 0, value: 0 };
          e.receipts += 1; map.set(r.createdByName, e);
        });
        return {
          title: 'Employee Performance Summary',
          headers: ['Employee', 'Sales Bills', 'Purchase Bills', 'Receipts', 'Gross Bill Value (INR)'],
          rows: Array.from(map.values()).map((v) => [v.name, v.sales, v.purchases, v.receipts, v.value]),
        };
      }
      case 'approval_report':
        return {
          title: 'Approval Workflow Report',
          headers: ['Document #', 'Type', 'Action', 'Actor', 'Role', 'Remarks'],
          rows: approvalHistory.map((h) => [h.docNumber, h.docType, h.action, h.actorName, h.actorRole, h.remarks || '']),
        };
      case 'outstanding_receivables':
        return {
          title: 'Outstanding Receivables',
          headers: ['Code', 'Customer', 'Phone', 'Credit Limit (INR)', 'Outstanding (INR)'],
          rows: customers.filter((c) => c.outstandingBalance > 0).map((c) => [c.code, c.name, c.phone, c.creditLimit, c.outstandingBalance]),
        };
      case 'tally_sync':
        return {
          title: 'Tally.ERP 9 Synchronization Report',
          headers: ['Document #', 'Voucher Type', 'Party', 'Amount (INR)', 'Status', 'Attempts', 'Last Error'],
          rows: tallyJobs.map((j) => [j.docNumber, j.voucherType, j.partyName, j.amount, j.status, j.attempts, j.lastError || '']),
        };
    }
  }, [active, salesBills, purchaseBills, moneyReceipts, deliveryChallans, customers, approvalHistory, tallyJobs, dateFrom, dateTo, statusFilter]);

  const visibleReports = REPORTS.filter((r) => !r.adminOnly || isSuperAdmin);

  return (
    <div>
      <PageHeader
        title="Reports & Analytics"
        description="Filter registers and executive summaries, then export directly to PDF, Excel, or CSV."
        actions={
          <>
            <button
              type="button"
              onClick={() => exportReportToPdf(reportData.title, `Generated ${new Date().toLocaleString('en-IN')}`, reportData.headers, reportData.rows, active)}
              className={secondaryBtnClass}
            >
              <FileText className="w-4 h-4" /> PDF
            </button>
            <button
              type="button"
              onClick={() => exportRowsToExcel(active, reportData.title, reportData.headers, reportData.rows)}
              className={secondaryBtnClass}
            >
              <FileSpreadsheet className="w-4 h-4" /> Excel
            </button>
            <button
              type="button"
              onClick={() => exportRowsToCsv(active, reportData.headers, reportData.rows)}
              className={secondaryBtnClass}
            >
              <Download className="w-4 h-4" /> CSV
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5 items-start">
        <div className="rounded-[12px] border border-[#E5EAF1] bg-white p-2 space-y-0.5">
          {visibleReports.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => setActive(r.key)}
              className={`w-full text-left px-3 py-2 rounded-[8px] text-[13px] font-medium transition-colors ${
                active === r.key ? 'bg-[#172554] text-white' : 'text-[#475569] hover:bg-[#F6F8FC] hover:text-[#111827]'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="lg:col-span-3 rounded-[12px] border border-[#E5EAF1] bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5EAF1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-[15.5px] font-semibold text-[#111827]">{reportData.title}</h2>
              <p className="text-[12px] text-[#64748B] tabular-nums">{reportData.rows.length} row(s)</p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-8 px-2 text-[12px] bg-[#F6F8FC] border border-[#E5EAF1] rounded-[7px]" />
              <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-8 px-2 text-[12px] bg-[#F6F8FC] border border-[#E5EAF1] rounded-[7px]" />
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-8 px-2 text-[12px] bg-[#F6F8FC] border border-[#E5EAF1] rounded-[7px]">
                <option value="all">All Status</option>
                <option value="draft">Draft</option>
                <option value="pending_approval">Pending Approval</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="bg-[#F6F8FC] border-b border-[#E5EAF1] text-[#64748B]">
                <tr>
                  {reportData.headers.map((h) => (
                    <th key={h} className="px-4 py-2.5 font-semibold whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF1]">
                {reportData.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#F6F8FC]/60">
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-4 py-2.5 whitespace-nowrap tabular-nums">
                        {typeof cell === 'number' && (reportData.headers[ci].includes('Total') || reportData.headers[ci].includes('Amount') || reportData.headers[ci].includes('INR') || reportData.headers[ci].includes('Taxable') || reportData.headers[ci].includes('GST') || reportData.headers[ci].includes('Paid'))
                          ? <span className="font-mono">{formatCurrency(cell)}</span>
                          : String(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
                {reportData.rows.length === 0 && (
                  <tr>
                    <td colSpan={reportData.headers.length} className="px-4 py-12 text-center text-[#64748B]">
                      No rows match the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

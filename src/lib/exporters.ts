import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type {
  CompanySettings,
  DeliveryChallan,
  MoneyReceipt,
  PurchaseBill,
  SalesBill,
  TallyConfig,
  TallySyncJob,
} from '../types/erp';
import { formatDateDisplay } from './calculations';

function formatPdfINR(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `INR ${safe.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportRowsToCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

export function exportRowsToExcel(filename: string, sheetName: string, headers: string[], rows: (string | number)[][]) {
  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportReportToPdf(
  title: string,
  subtitle: string,
  headers: string[],
  rows: (string | number)[][],
  filename: string,
) {
  const doc = new jsPDF({ orientation: headers.length > 7 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  doc.setFillColor(23, 37, 84);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 62, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(title, 32, 30);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(subtitle, 32, 46);

  autoTable(doc, {
    startY: 78,
    head: [headers],
    body: rows.map((r) => r.map((c) => String(c ?? ''))),
    styles: { fontSize: 8, cellPadding: 5, textColor: [17, 24, 39] },
    headStyles: { fillColor: [23, 37, 84], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [246, 248, 252] },
    margin: { left: 28, right: 28 },
  });

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

export function downloadSalesBillPdf(bill: SalesBill, settings: CompanySettings) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();

  doc.setFillColor(23, 37, 84);
  doc.rect(0, 0, pageW, 76, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(settings.companyName, 36, 34);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`${settings.branchName}${settings.gstin ? `  |  GSTIN: ${settings.gstin}` : ''}`, 36, 50);
  if (settings.address) doc.text(settings.address, 36, 63);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(bill.invoiceType === 'GST' ? 'TAX INVOICE' : 'BILL OF SUPPLY', pageW - 36, 36, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Status: ${bill.status.replace('_', ' ').toUpperCase()}`, pageW - 36, 52, { align: 'right' });

  doc.setTextColor(17, 24, 39);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('BILL TO', 36, 102);
  doc.text('INVOICE DETAILS', pageW - 220, 102);

  doc.setFont('helvetica', 'normal');
  doc.text(bill.customerName, 36, 118);
  if (bill.billingAddress) doc.text(bill.billingAddress, 36, 131, { maxWidth: 260 });
  if (bill.customerGstin) doc.text(`GSTIN: ${bill.customerGstin}`, 36, 158);
  if (bill.customerStateCode) doc.text(`State Code: ${bill.customerStateCode}`, 36, 171);

  doc.text(`Invoice No: ${bill.invoiceNumber}`, pageW - 220, 118);
  doc.text(`Date: ${formatDateDisplay(bill.invoiceDate)}`, pageW - 220, 131);
  doc.text(`Source: ${bill.source === 'POS' ? 'Counter POS' : 'Web ERP'}`, pageW - 220, 144);
  if (bill.linkedChallanNumber) {
    doc.text(`Linked Challan: ${bill.linkedChallanNumber}`, pageW - 220, 157);
  }

  autoTable(doc, {
    startY: 196,
    head: [['#', 'Product', 'HSN', 'Qty', 'Unit', 'Rate', 'Disc %', bill.invoiceType === 'GST' ? 'GST %' : 'Tax', 'Amount']],
    body: bill.items.map((it, idx) => [
      String(idx + 1),
      it.name,
      it.hsnCode,
      String(it.qty),
      it.unit,
      it.rate.toFixed(2),
      `${it.discountPercent}%`,
      bill.invoiceType === 'GST' ? `${it.taxPercent}%` : '—',
      it.lineTotal.toFixed(2),
    ]),
    styles: { fontSize: 8.5, cellPadding: 6, textColor: [17, 24, 39] },
    headStyles: { fillColor: [23, 37, 84], textColor: 255 },
    columnStyles: {
      3: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right' },
    },
    margin: { left: 36, right: 36 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 400;
  const summaryX = pageW - 220;
  let y = finalY + 24;

  const drawRow = (label: string, value: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 10 : 9);
    doc.text(label, summaryX, y);
    doc.text(value, pageW - 36, y, { align: 'right' });
    y += 16;
  };

  drawRow('Subtotal', formatPdfINR(bill.subtotal));
  drawRow('Total Discount', `- ${formatPdfINR(bill.totalDiscount)}`);
  drawRow('Taxable Amount', formatPdfINR(bill.taxableAmount));
  if (bill.invoiceType === 'GST') {
    if (bill.igst > 0) {
      drawRow('IGST', formatPdfINR(bill.igst));
    } else {
      drawRow('CGST', formatPdfINR(bill.cgst));
      drawRow('SGST', formatPdfINR(bill.sgst));
    }
  }
  drawRow('Round Off', formatPdfINR(bill.roundOff));
  doc.setDrawColor(229, 234, 241);
  doc.line(summaryX, y - 6, pageW - 36, y - 6);
  drawRow('Grand Total', formatPdfINR(bill.grandTotal), true);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Amount in Words:', 36, finalY + 24);
  doc.setFont('helvetica', 'normal');
  doc.text(bill.amountInWords, 36, finalY + 38, { maxWidth: 300 });

  if (bill.remarks) {
    doc.setFont('helvetica', 'bold');
    doc.text('Remarks:', 36, finalY + 68);
    doc.setFont('helvetica', 'normal');
    doc.text(bill.remarks, 36, finalY + 82, { maxWidth: 300 });
  }

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`For ${settings.companyName}`, pageW - 36, y + 48, { align: 'right' });
  doc.text('Authorized Signatory', pageW - 36, y + 84, { align: 'right' });
  doc.text('Computer generated document — Vantara ERP', 36, 810);

  doc.save(`${bill.invoiceNumber}.pdf`);
}

export function downloadPurchaseBillPdf(bill: PurchaseBill, settings: CompanySettings) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();

  doc.setFillColor(23, 37, 84);
  doc.rect(0, 0, pageW, 72, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(settings.companyName, 36, 32);
  doc.setFontSize(12);
  doc.text('PURCHASE BILL', pageW - 36, 32, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(settings.branchName, 36, 48);
  doc.text(`Status: ${bill.status.replace('_', ' ').toUpperCase()}`, pageW - 36, 48, { align: 'right' });

  doc.setTextColor(17, 24, 39);
  doc.setFontSize(9);
  doc.text(`Supplier: ${bill.supplierName}`, 36, 102);
  if (bill.supplierGstin) doc.text(`GSTIN: ${bill.supplierGstin}`, 36, 116);
  doc.text(`Purchase Bill No: ${bill.billNumber}`, pageW - 220, 102);
  doc.text(`Supplier Invoice No: ${bill.supplierInvoiceNumber}`, pageW - 220, 116);
  doc.text(`Invoice Date: ${formatDateDisplay(bill.invoiceDate)}`, pageW - 220, 130);

  autoTable(doc, {
    startY: 152,
    head: [['#', 'Product', 'HSN', 'Qty', 'Unit', 'Rate', 'Disc %', 'GST %', 'Amount']],
    body: bill.items.map((it, idx) => [
      String(idx + 1),
      it.name,
      it.hsnCode,
      String(it.qty),
      it.unit,
      it.rate.toFixed(2),
      `${it.discountPercent}%`,
      `${it.taxPercent}%`,
      it.lineTotal.toFixed(2),
    ]),
    styles: { fontSize: 8.5, cellPadding: 6 },
    headStyles: { fillColor: [23, 37, 84], textColor: 255 },
    margin: { left: 36, right: 36 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 360;
  const sx = pageW - 220;
  let y = finalY + 24;
  const rows: [string, string][] = [
    ['Taxable Amount', formatPdfINR(bill.taxableAmount)],
    ['CGST', formatPdfINR(bill.cgst)],
    ['SGST', formatPdfINR(bill.sgst)],
    ['IGST', formatPdfINR(bill.igst)],
    ['Additional Charges', formatPdfINR(bill.additionalCharges)],
    ['Round Off', formatPdfINR(bill.roundOff)],
    ['Grand Total', formatPdfINR(bill.grandTotal)],
  ];
  rows.forEach(([k, v], i) => {
    doc.setFont('helvetica', i === rows.length - 1 ? 'bold' : 'normal');
    doc.text(k, sx, y);
    doc.text(v, pageW - 36, y, { align: 'right' });
    y += 16;
  });

  doc.save(`${bill.billNumber}.pdf`);
}

export function downloadMoneyReceiptPdf(receipt: MoneyReceipt, settings: CompanySettings) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();

  doc.setFillColor(23, 37, 84);
  doc.rect(0, 0, pageW, 72, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(settings.companyName, 36, 32);
  doc.setFontSize(12);
  doc.text('MONEY RECEIPT', pageW - 36, 32, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(settings.branchName, 36, 48);
  doc.text(`Receipt No: ${receipt.receiptNumber}`, pageW - 36, 48, { align: 'right' });

  doc.setTextColor(17, 24, 39);
  doc.setFontSize(10);
  doc.text(`Received With Thanks From: ${receipt.customerName}`, 36, 108);
  doc.text(`Amount Received: ${formatPdfINR(receipt.amount)}`, 36, 126);
  doc.text(`Payment Mode: ${receipt.paymentMode}`, 36, 144);
  if (receipt.referenceNumber) doc.text(`Transaction Ref: ${receipt.referenceNumber}`, 36, 162);
  doc.text(`Receipt Date: ${formatDateDisplay(receipt.receiptDate)}`, pageW - 210, 108);
  doc.text(`Status: ${receipt.status.replace('_', ' ').toUpperCase()}`, pageW - 210, 126);

  if (receipt.allocations.length > 0) {
    autoTable(doc, {
      startY: 192,
      head: [['Invoice Number', 'Invoice Date', 'Invoice Total', 'Allocated Amount']],
      body: receipt.allocations.map((a) => [
        a.invoiceNumber,
        formatDateDisplay(a.invoiceDate),
        formatPdfINR(a.invoiceTotal),
        formatPdfINR(a.allocatedAmount),
      ]),
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [23, 37, 84], textColor: 255 },
      margin: { left: 36, right: 36 },
    });
  }

  doc.save(`${receipt.receiptNumber}.pdf`);
}

export function downloadDeliveryChallanPdf(challan: DeliveryChallan, settings: CompanySettings) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();

  doc.setFillColor(23, 37, 84);
  doc.rect(0, 0, pageW, 72, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(settings.companyName, 36, 32);
  doc.setFontSize(12);
  doc.text('DELIVERY CHALLAN', pageW - 36, 32, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(settings.branchName, 36, 48);
  doc.text(`Challan No: ${challan.challanNumber}`, pageW - 36, 48, { align: 'right' });

  doc.setTextColor(17, 24, 39);
  doc.setFontSize(9.5);
  doc.text(`Customer: ${challan.customerName}`, 36, 102);
  doc.text(`Delivery Address: ${challan.deliveryAddress}`, 36, 118, { maxWidth: 280 });
  doc.text(`Challan Date: ${formatDateDisplay(challan.challanDate)}`, pageW - 220, 102);
  doc.text(`Delivery Status: ${challan.deliveryStatus.toUpperCase()}`, pageW - 220, 118);
  if (challan.transportDetails) doc.text(`Transport: ${challan.transportDetails}`, pageW - 220, 134);
  if (challan.dispatchDetails) doc.text(`Dispatch: ${challan.dispatchDetails}`, pageW - 220, 150);

  autoTable(doc, {
    startY: 176,
    head: [['#', 'SKU', 'Product', 'HSN', 'Qty', 'Unit']],
    body: challan.items.map((it, idx) => [String(idx + 1), it.sku, it.name, it.hsnCode, String(it.qty), it.unit]),
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [23, 37, 84], textColor: 255 },
    margin: { left: 36, right: 36 },
  });

  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Receiver Signature', 36, 760);
  doc.text('Authorized Dispatch Signatory', pageW - 36, 760, { align: 'right' });
  doc.save(`${challan.challanNumber}.pdf`);
}

function escapeXml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildTallyVoucherXml(job: TallySyncJob, config: TallyConfig): string {
  const company = escapeXml(config.tallyCompanyName);
  const vchType = escapeXml(job.voucherType);
  const party = escapeXml(job.partyName);
  const ref = escapeXml(job.docNumber);
  const amount = job.amount.toFixed(2);
  const ledger =
    job.voucherType === 'Sales'
      ? escapeXml(config.ledgerMappings.salesLedger)
      : job.voucherType === 'Purchase'
        ? escapeXml(config.ledgerMappings.purchaseLedger)
        : escapeXml(config.ledgerMappings.bankLedger);

  return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${company}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <VOUCHER VCHTYPE="${vchType}" ACTION="Create">
            <VOUCHERTYPENAME>${vchType}</VOUCHERTYPENAME>
            <VOUCHERNUMBER>${ref}</VOUCHERNUMBER>
            <REFERENCE>${ref}</REFERENCE>
            <PARTYLEDGERNAME>${party}</PARTYLEDGERNAME>
            <NARRATION>Synced via Vantara ERP Local Agent | IdempotencyKey: ${escapeXml(job.idempotencyKey)}</NARRATION>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>${party}</LEDGERNAME>
              <ISDEEMEDPOSITIVE>${job.voucherType === 'Sales' ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE>
              <AMOUNT>${job.voucherType === 'Sales' ? `-${amount}` : amount}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>${ledger}</LEDGERNAME>
              <ISDEEMEDPOSITIVE>${job.voucherType === 'Sales' ? 'No' : 'Yes'}</ISDEEMEDPOSITIVE>
              <AMOUNT>${job.voucherType === 'Sales' ? amount : `-${amount}`}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
          </VOUCHER>
        </TALLYMESSAGE>
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
}

export function downloadTextFile(filename: string, content: string, mime = 'application/xml') {
  downloadBlob(new Blob([content], { type: mime }), filename);
}

import type { BillLineItem, InvoiceType } from '../types/erp';

export const INDIAN_STATES: { code: string; name: string }[] = [
  { code: '01', name: 'Jammu & Kashmir' },
  { code: '03', name: 'Punjab' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
];

export function round2(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function generateId(prefix = 'id'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `${prefix}_${rand}`;
}

export function generateDocNumber(prefix: string, sequence: number, dateStr?: string): string {
  const d = dateStr ? new Date(dateStr) : new Date();
  const yr = d.getFullYear().toString().slice(-2);
  const nextYr = ((d.getFullYear() + 1) % 100).toString().padStart(2, '0');
  const padded = String(sequence).padStart(4, '0');
  return `${prefix}-${yr}${nextYr}-${padded}`;
}

export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatCompactCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (Math.abs(safe) >= 10000000) {
    return `₹${(safe / 10000000).toFixed(2)} Cr`;
  }
  if (Math.abs(safe) >= 100000) {
    return `₹${(safe / 100000).toFixed(2)} L`;
  }
  if (Math.abs(safe) >= 1000) {
    return `₹${(safe / 1000).toFixed(1)}K`;
  }
  return `₹${safe.toFixed(0)}`;
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateDisplay(isoDate: string): string {
  if (!isoDate) return '—';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function timestampToDateString(ts: unknown): string {
  if (!ts) return '—';
  if (typeof ts === 'string') return formatDateDisplay(ts);
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    const d = (ts as { toDate: () => Date }).toDate();
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return '—';
}

export function computeLineItem(
  item: Omit<BillLineItem, 'taxableAmount' | 'taxAmount' | 'lineTotal'>,
  invoiceType: InvoiceType,
): BillLineItem {
  const qty = Math.max(0, Number(item.qty) || 0);
  const rate = Math.max(0, Number(item.rate) || 0);
  const discountPercent = Math.min(100, Math.max(0, Number(item.discountPercent) || 0));
  const taxPercent = invoiceType === 'GST' ? Math.min(40, Math.max(0, Number(item.taxPercent) || 0)) : 0;

  const gross = round2(qty * rate);
  const discount = round2((gross * discountPercent) / 100);
  const taxableAmount = round2(gross - discount);
  const taxAmount = invoiceType === 'GST' ? round2((taxableAmount * taxPercent) / 100) : 0;
  const lineTotal = round2(taxableAmount + taxAmount);

  return {
    ...item,
    qty,
    rate,
    discountPercent,
    taxPercent,
    taxableAmount,
    taxAmount,
    lineTotal,
  };
}

export interface BillTotals {
  subtotal: number;
  totalDiscount: number;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
  additionalCharges: number;
  roundOff: number;
  grandTotal: number;
  amountInWords: string;
}

export function computeBillTotals(
  items: BillLineItem[],
  invoiceType: InvoiceType,
  companyStateCode: string,
  partyStateCode?: string,
  additionalCharges = 0,
): BillTotals {
  const subtotal = round2(items.reduce((acc, it) => acc + round2(it.qty * it.rate), 0));
  const taxableAmount = round2(items.reduce((acc, it) => acc + it.taxableAmount, 0));
  const totalDiscount = round2(subtotal - taxableAmount);
  const rawTax = invoiceType === 'GST' ? round2(items.reduce((acc, it) => acc + it.taxAmount, 0)) : 0;

  const isInterState =
    invoiceType === 'GST' &&
    Boolean(partyStateCode) &&
    Boolean(companyStateCode) &&
    partyStateCode !== companyStateCode;

  const cgst = isInterState ? 0 : round2(rawTax / 2);
  const sgst = isInterState ? 0 : round2(rawTax - cgst);
  const igst = isInterState ? rawTax : 0;

  const charges = Math.max(0, round2(additionalCharges || 0));
  const exactTotal = round2(taxableAmount + cgst + sgst + igst + charges);
  const grandTotal = Math.round(exactTotal);
  const roundOff = round2(grandTotal - exactTotal);

  return {
    subtotal,
    totalDiscount,
    taxableAmount,
    cgst,
    sgst,
    igst,
    totalTax: round2(cgst + sgst + igst),
    additionalCharges: charges,
    roundOff,
    grandTotal,
    amountInWords: numberToIndianWords(grandTotal),
  };
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function threeDigitsToWords(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (h > 0) parts.push(`${ONES[h]} Hundred`);
  if (rem > 0) parts.push(twoDigitsToWords(rem));
  return parts.join(' ');
}

export function numberToIndianWords(amount: number): string {
  const num = Math.round(Math.abs(amount));
  if (num === 0) return 'Indian Rupees Zero Only';

  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const rest = num % 1000;

  const parts: string[] = [];
  if (crore > 0) parts.push(`${threeDigitsToWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (rest > 0) parts.push(threeDigitsToWords(rest));

  return `Indian Rupees ${parts.join(' ')} Only`;
}

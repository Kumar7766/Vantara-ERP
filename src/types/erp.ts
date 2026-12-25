export type UserRole = 'super_admin' | 'employee' | 'pending';
export type RecordStatus = 'active' | 'inactive';
export type DocumentStatus = 'draft' | 'pending_approval' | 'approved' | 'rejected' | 'cancelled';
export type InvoiceType = 'GST' | 'NON_GST';
export type PaymentMode = 'Cash' | 'Bank' | 'UPI';
export type TallySyncState = 'not_queued' | 'pending' | 'synced' | 'failed';
export type TallyJobStatus = 'pending' | 'exported' | 'synced' | 'failed';
export type DeliveryStatus = 'pending' | 'dispatched' | 'delivered';

export const ALL_PERMISSIONS = [
  { key: 'sales.view', label: 'View Sales' },
  { key: 'sales.create', label: 'Create Sales Bills' },
  { key: 'purchases.view', label: 'View Purchases' },
  { key: 'purchases.create', label: 'Create Purchase Bills' },
  { key: 'receipts.view', label: 'View Money Receipts' },
  { key: 'receipts.create', label: 'Create Money Receipts' },
  { key: 'challans.view', label: 'View Delivery Challans' },
  { key: 'challans.create', label: 'Create Delivery Challans' },
  { key: 'masters.manage', label: 'Manage Customers, Suppliers & Products' },
  { key: 'pos.access', label: 'Access Counter POS' },
  { key: 'reports.view', label: 'View Own Reports' },
] as const;

export type PermissionKey = (typeof ALL_PERMISSIONS)[number]['key'];

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  employeeId?: string;
  status: 'active' | 'inactive' | 'pending';
  permissions: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Employee {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone?: string;
  designation: string;
  status: RecordStatus;
  permissions: string[];
  linkedUid?: string;
  isDemoData?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CompanySettings {
  id: string;
  companyName: string;
  branchName: string;
  gstin?: string;
  state: string;
  stateCode: string;
  address?: string;
  phone?: string;
  email?: string;
  salesPrefix: string;
  purchasePrefix: string;
  receiptPrefix: string;
  challanPrefix: string;
  employeeCapacity: number;
  requireApprovalForPosting: boolean;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface Customer {
  id: string;
  code: string;
  name: string;
  contactPerson?: string;
  phone: string;
  email?: string;
  gstin?: string;
  state: string;
  stateCode: string;
  billingAddress: string;
  shippingAddress?: string;
  creditLimit: number;
  openingBalance?: number;
  outstandingBalance: number;
  status: RecordStatus;
  isDemoData?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  contactPerson?: string;
  phone: string;
  email?: string;
  gstin?: string;
  state: string;
  stateCode: string;
  address: string;
  openingBalance?: number;
  payableBalance: number;
  status: RecordStatus;
  isDemoData?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  hsnCode: string;
  unit: string;
  purchaseRate: number;
  saleRate: number;
  taxPercent: number;
  stockQty: number;
  reorderLevel: number;
  status: RecordStatus;
  isDemoData?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BillLineItem {
  productId: string;
  sku: string;
  barcode?: string;
  name: string;
  hsnCode: string;
  unit: string;
  qty: number;
  rate: number;
  discountPercent: number;
  taxPercent: number;
  taxableAmount: number;
  taxAmount: number;
  lineTotal: number;
}

export interface SalesBill {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  invoiceType: InvoiceType;
  source: 'WEB_ERP' | 'POS';
  customerId: string;
  customerName: string;
  customerGstin?: string;
  customerStateCode?: string;
  billingAddress?: string;
  shippingAddress?: string;
  items: BillLineItem[];
  subtotal: number;
  totalDiscount: number;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  roundOff: number;
  grandTotal: number;
  paidAmount: number;
  balanceAmount: number;
  amountInWords: string;
  linkedChallanId?: string;
  linkedChallanNumber?: string;
  stockPosted: boolean;
  remarks?: string;
  status: DocumentStatus;
  rejectionRemarks?: string;
  idempotencyKey: string;
  createdBy: string;
  createdByName: string;
  approvedBy?: string;
  approvedByName?: string;
  tallySyncStatus: TallySyncState;
  isDemoData?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PurchaseBill {
  id: string;
  billNumber: string;
  supplierInvoiceNumber: string;
  invoiceDate: string;
  supplierId: string;
  supplierName: string;
  supplierGstin?: string;
  supplierStateCode?: string;
  items: BillLineItem[];
  subtotal: number;
  totalDiscount: number;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  additionalCharges: number;
  roundOff: number;
  grandTotal: number;
  remarks?: string;
  stockPosted: boolean;
  status: DocumentStatus;
  rejectionRemarks?: string;
  idempotencyKey: string;
  createdBy: string;
  createdByName: string;
  approvedBy?: string;
  approvedByName?: string;
  tallySyncStatus: TallySyncState;
  isDemoData?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReceiptAllocation {
  salesBillId: string;
  invoiceNumber: string;
  invoiceDate: string;
  invoiceTotal: number;
  previousPaid: number;
  allocatedAmount: number;
}

export interface MoneyReceipt {
  id: string;
  receiptNumber: string;
  receiptDate: string;
  customerId: string;
  customerName: string;
  paymentMode: PaymentMode;
  referenceNumber?: string;
  amount: number;
  allocations: ReceiptAllocation[];
  unallocatedAmount: number;
  remarks?: string;
  status: DocumentStatus;
  rejectionRemarks?: string;
  idempotencyKey: string;
  createdBy: string;
  createdByName: string;
  approvedBy?: string;
  approvedByName?: string;
  tallySyncStatus: TallySyncState;
  isDemoData?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChallanLineItem {
  productId: string;
  sku: string;
  name: string;
  hsnCode: string;
  unit: string;
  qty: number;
}

export interface DeliveryChallan {
  id: string;
  challanNumber: string;
  challanDate: string;
  customerId: string;
  customerName: string;
  deliveryAddress: string;
  items: ChallanLineItem[];
  dispatchDetails?: string;
  transportDetails?: string;
  deliveryStatus: DeliveryStatus;
  linkedSalesBillId?: string;
  linkedSalesBillNumber?: string;
  stockPosted: boolean;
  remarks?: string;
  status: DocumentStatus;
  rejectionRemarks?: string;
  idempotencyKey: string;
  createdBy: string;
  createdByName: string;
  approvedBy?: string;
  approvedByName?: string;
  isDemoData?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ApprovalDocType = 'sales_bill' | 'purchase_bill' | 'money_receipt' | 'delivery_challan';

export interface ApprovalHistory {
  id: string;
  docType: ApprovalDocType;
  docId: string;
  docNumber: string;
  action: 'submitted' | 'approved' | 'rejected' | 'cancelled' | 'resubmitted';
  actorUid: string;
  actorName: string;
  actorRole: string;
  remarks?: string;
  isDemoData?: boolean;
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  module: string;
  action: string;
  entityId: string;
  entityNumber?: string;
  summary: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  isDemoData?: boolean;
  createdAt?: unknown;
}

export interface StockItemMapping {
  productId: string;
  sku: string;
  erpName: string;
  tallyStockItemName: string;
}

export interface TallyConfig {
  id: string;
  agentEndpointLabel: string;
  tallyCompanyName: string;
  agentConnected: boolean;
  voucherMappings: {
    salesBill: string;
    purchaseBill: string;
    moneyReceipt: string;
    deliveryChallan: string;
  };
  ledgerMappings: {
    salesLedger: string;
    purchaseLedger: string;
    cashLedger: string;
    bankLedger: string;
    upiLedger: string;
    roundOffLedger: string;
  };
  gstLedgerMappings: {
    cgstOutput: string;
    sgstOutput: string;
    igstOutput: string;
    cgstInput: string;
    sgstInput: string;
    igstInput: string;
  };
  stockItemMappings?: StockItemMapping[];
  updatedBy: string;
  updatedAt?: unknown;
}

export interface TallySyncJob {
  id: string;
  docType: 'sales_bill' | 'purchase_bill' | 'money_receipt';
  docId: string;
  docNumber: string;
  voucherType: 'Sales' | 'Purchase' | 'Receipt';
  partyName: string;
  amount: number;
  status: TallyJobStatus;
  attempts: number;
  lastError?: string;
  idempotencyKey: string;
  isDemoData?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PosSyncRecord {
  id: string;
  operationId: string;
  invoiceNumber: string;
  deviceId: string;
  status: 'pending' | 'synced' | 'conflict' | 'failed';
  amount: number;
  customerName: string;
  syncedBillId?: string;
  notes?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PosLocalInvoice {
  operationId: string;
  invoiceNumber: string;
  invoiceDate: string;
  invoiceType: InvoiceType;
  customerId: string;
  customerName: string;
  customerGstin?: string;
  customerStateCode?: string;
  billingAddress?: string;
  items: BillLineItem[];
  subtotal: number;
  totalDiscount: number;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  roundOff: number;
  grandTotal: number;
  amountInWords: string;
  paymentMode: PaymentMode;
  syncStatus: 'pending' | 'syncing' | 'synced' | 'failed' | 'conflict';
  syncError?: string;
  syncedBillId?: string;
  createdAtIso: string;
  createdBy: string;
  createdByName: string;
  deviceId: string;
}

export type AppRoute =
  | 'dashboard'
  | 'sales'
  | 'sales-create'
  | 'sales-register'
  | 'purchases'
  | 'purchases-create'
  | 'purchases-register'
  | 'receipts'
  | 'receipts-create'
  | 'receipts-register'
  | 'challans'
  | 'challans-create'
  | 'challans-register'
  | 'customers'
  | 'suppliers'
  | 'products'
  | 'approvals'
  | 'reports'
  | 'tally'
  | 'pos'
  | 'employees'
  | 'audit-logs'
  | 'settings';

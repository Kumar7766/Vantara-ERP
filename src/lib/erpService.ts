import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  ApprovalDocType,
  ApprovalHistory,
  AuditLog,
  CompanySettings,
  Customer,
  DeliveryChallan,
  Employee,
  MoneyReceipt,
  PosLocalInvoice,
  PosSyncRecord,
  Product,
  PurchaseBill,
  SalesBill,
  Supplier,
  TallyConfig,
  TallySyncJob,
  UserProfile,
} from '../types/erp';
import { generateId, round2 } from './calculations';
import { db, handleFirestoreError, OperationType } from './firebase';

export const DEFAULT_SETTINGS: Omit<CompanySettings, 'updatedBy' | 'updatedAt'> = {
  id: 'default',
  companyName: 'Vantara Distributors Pvt. Ltd.',
  branchName: 'Head Office — Main Branch',
  gstin: '27AABCV1234F1Z5',
  state: 'Maharashtra',
  stateCode: '27',
  address: 'Plot 42, MIDC Logistics Park, Andheri East, Mumbai 400093',
  phone: '+91 22 4890 1200',
  email: 'accounts@vantaradistributors.in',
  salesPrefix: 'INV',
  purchasePrefix: 'PUR',
  receiptPrefix: 'RCP',
  challanPrefix: 'DC',
  employeeCapacity: 5,
  requireApprovalForPosting: true,
};

export const DEFAULT_TALLY_CONFIG: Omit<TallyConfig, 'updatedBy' | 'updatedAt'> = {
  id: 'default',
  agentEndpointLabel: 'http://localhost:9000 (Local Windows Agent Only)',
  tallyCompanyName: 'Vantara Distributors Pvt Ltd - FY 2026-27',
  agentConnected: false,
  voucherMappings: {
    salesBill: 'Sales',
    purchaseBill: 'Purchase',
    moneyReceipt: 'Receipt',
    deliveryChallan: 'Do Not Sync (Operational Only)',
  },
  ledgerMappings: {
    salesLedger: 'Local Wholesale Sales',
    purchaseLedger: 'Local Wholesale Purchases',
    cashLedger: 'Cash-in-Hand',
    bankLedger: 'HDFC Current Account',
    upiLedger: 'UPI Settlement Clearing',
    roundOffLedger: 'Round Off',
  },
  gstLedgerMappings: {
    cgstOutput: 'Output CGST',
    sgstOutput: 'Output SGST',
    igstOutput: 'Output IGST',
    cgstInput: 'Input CGST',
    sgstInput: 'Input SGST',
    igstInput: 'Input IGST',
  },
  stockItemMappings: [],
};

function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k as keyof T] = v as T[keyof T];
    }
  }
  return out;
}

export async function writeAuditLog(params: {
  module: string;
  action: string;
  entityId: string;
  entityNumber?: string;
  summary: string;
  actor: UserProfile;
  isDemoData?: boolean;
}) {
  const id = generateId('aud');
  try {
    await setDoc(
      doc(db, 'auditLogs', id),
      stripUndefined({
        id,
        module: params.module.slice(0, 48),
        action: params.action.slice(0, 80),
        entityId: params.entityId.slice(0, 128),
        entityNumber: params.entityNumber?.slice(0, 64),
        summary: params.summary.slice(0, 400),
        actorUid: params.actor.uid,
        actorName: params.actor.displayName.slice(0, 120),
        actorRole: params.actor.role,
        isDemoData: params.isDemoData,
        createdAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `auditLogs/${id}`);
  }
}

export async function fetchSettings(): Promise<CompanySettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'default'));
    if (snap.exists()) return snap.data() as CompanySettings;
    return { ...DEFAULT_SETTINGS, updatedBy: 'system' };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'settings/default');
  }
}

export async function saveSettings(data: Omit<CompanySettings, 'updatedAt'>, actor: UserProfile) {
  try {
    await setDoc(
      doc(db, 'settings', 'default'),
      stripUndefined({
        ...data,
        id: 'default',
        updatedBy: actor.uid,
        updatedAt: serverTimestamp(),
      }),
    );
    await writeAuditLog({
      module: 'Settings',
      action: 'settings_updated',
      entityId: 'default',
      summary: `Updated company settings for ${data.companyName}`,
      actor,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/default');
  }
}

export async function fetchMasterData() {
  try {
    const [customersSnap, suppliersSnap, productsSnap] = await Promise.all([
      getDocs(query(collection(db, 'customers'), limit(200))),
      getDocs(query(collection(db, 'suppliers'), limit(200))),
      getDocs(query(collection(db, 'products'), limit(300))),
    ]);
    return {
      customers: customersSnap.docs.map((d) => d.data() as Customer).sort((a, b) => a.name.localeCompare(b.name)),
      suppliers: suppliersSnap.docs.map((d) => d.data() as Supplier).sort((a, b) => a.name.localeCompare(b.name)),
      products: productsSnap.docs.map((d) => d.data() as Product).sort((a, b) => a.name.localeCompare(b.name)),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'customers|suppliers|products');
  }
}

export async function fetchTransactionsForUser(actor: UserProfile) {
  const isAdmin = actor.role === 'super_admin';
  const scope = isAdmin ? [] : [where('createdBy', '==', actor.uid)];
  try {
    const [salesSnap, purchaseSnap, receiptsSnap, challansSnap] = await Promise.all([
      getDocs(query(collection(db, 'salesBills'), ...scope, limit(200))),
      getDocs(query(collection(db, 'purchaseBills'), ...scope, limit(200))),
      getDocs(query(collection(db, 'moneyReceipts'), ...scope, limit(200))),
      getDocs(query(collection(db, 'deliveryChallans'), ...scope, limit(200))),
    ]);
    const byDateDesc = <T extends { invoiceDate?: string; receiptDate?: string; challanDate?: string }>(a: T, b: T) =>
      (b.invoiceDate || b.receiptDate || b.challanDate || '').localeCompare(
        a.invoiceDate || a.receiptDate || a.challanDate || '',
      );

    return {
      salesBills: salesSnap.docs.map((d) => d.data() as SalesBill).sort(byDateDesc),
      purchaseBills: purchaseSnap.docs.map((d) => d.data() as PurchaseBill).sort(byDateDesc),
      moneyReceipts: receiptsSnap.docs.map((d) => d.data() as MoneyReceipt).sort(byDateDesc),
      deliveryChallans: challansSnap.docs.map((d) => d.data() as DeliveryChallan).sort(byDateDesc),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'transactions');
  }
}

export async function fetchEmployees(actor: UserProfile): Promise<Employee[]> {
  try {
    const q =
      actor.role === 'super_admin'
        ? query(collection(db, 'employees'), limit(50))
        : query(collection(db, 'employees'), where('email', '==', actor.email), limit(5));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Employee).sort((a, b) => a.employeeCode.localeCompare(b.employeeCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'employees');
  }
}

export async function fetchApprovalHistory(): Promise<ApprovalHistory[]> {
  try {
    const snap = await getDocs(query(collection(db, 'approvalHistory'), orderBy('createdAt', 'desc'), limit(200)));
    return snap.docs.map((d) => d.data() as ApprovalHistory);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'approvalHistory');
  }
}

export async function fetchAuditLogs(): Promise<AuditLog[]> {
  try {
    const snap = await getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(250)));
    return snap.docs.map((d) => d.data() as AuditLog);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auditLogs');
  }
}

export async function fetchTallyData(): Promise<{ config: TallyConfig; jobs: TallySyncJob[] }> {
  try {
    const [cfgSnap, jobsSnap] = await Promise.all([
      getDoc(doc(db, 'tallyConfigs', 'default')),
      getDocs(query(collection(db, 'tallySyncJobs'), limit(200))),
    ]);
    return {
      config: cfgSnap.exists() ? (cfgSnap.data() as TallyConfig) : { ...DEFAULT_TALLY_CONFIG, updatedBy: 'system' },
      jobs: jobsSnap.docs.map((d) => d.data() as TallySyncJob).sort((a, b) => b.docNumber.localeCompare(a.docNumber)),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'tallyConfigs|tallySyncJobs');
  }
}

export async function saveTallyConfig(config: Omit<TallyConfig, 'updatedAt'>, actor: UserProfile) {
  try {
    await setDoc(
      doc(db, 'tallyConfigs', 'default'),
      stripUndefined({
        ...config,
        id: 'default',
        updatedBy: actor.uid,
        updatedAt: serverTimestamp(),
      }),
    );
    await writeAuditLog({
      module: 'Tally Integration',
      action: 'tally_config_updated',
      entityId: 'default',
      summary: `Updated Tally mapping config for ${config.tallyCompanyName}`,
      actor,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'tallyConfigs/default');
  }
}

export async function updateTallyJobStatus(
  job: TallySyncJob,
  status: TallySyncJob['status'],
  actor: UserProfile,
  lastError?: string,
) {
  const collectionName =
    job.docType === 'sales_bill'
      ? 'salesBills'
      : job.docType === 'purchase_bill'
        ? 'purchaseBills'
        : 'moneyReceipts';
  try {
    const batch = writeBatch(db);
    batch.update(
      doc(db, 'tallySyncJobs', job.id),
      stripUndefined({
        status,
        attempts: job.attempts + (status === 'pending' || status === 'exported' || status === 'synced' ? 1 : 0),
        lastError: lastError ?? '',
        updatedAt: serverTimestamp(),
      }),
    );
    batch.update(doc(db, collectionName, job.docId), {
      tallySyncStatus: status === 'exported' ? 'pending' : status,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await writeAuditLog({
      module: 'Tally Integration',
      action: `tally_job_${status}`,
      entityId: job.id,
      entityNumber: job.docNumber,
      summary: `Marked Tally sync job ${job.docNumber} (${job.voucherType}) as ${status}`,
      actor,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tallySyncJobs/${job.id}`);
  }
}

// --- Master CRUD ---
export async function saveCustomer(
  customer: Omit<Customer, 'createdAt' | 'updatedAt' | 'createdBy'>,
  isNew: boolean,
  actor: UserProfile,
) {
  try {
    if (isNew) {
      await setDoc(
        doc(db, 'customers', customer.id),
        stripUndefined({
          ...customer,
          createdBy: actor.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      await updateDoc(doc(db, 'customers', customer.id), {
        ...stripUndefined(customer as unknown as Record<string, unknown>),
        updatedAt: serverTimestamp(),
      });
    }
    await writeAuditLog({
      module: 'Customers',
      action: isNew ? 'customer_created' : 'customer_updated',
      entityId: customer.id,
      entityNumber: customer.code,
      summary: `${isNew ? 'Created' : 'Updated'} customer ${customer.name}`,
      actor,
    });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `customers/${customer.id}`);
  }
}

export async function saveSupplier(
  supplier: Omit<Supplier, 'createdAt' | 'updatedAt' | 'createdBy'>,
  isNew: boolean,
  actor: UserProfile,
) {
  try {
    if (isNew) {
      await setDoc(
        doc(db, 'suppliers', supplier.id),
        stripUndefined({
          ...supplier,
          createdBy: actor.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      await updateDoc(doc(db, 'suppliers', supplier.id), {
        ...stripUndefined(supplier as unknown as Record<string, unknown>),
        updatedAt: serverTimestamp(),
      });
    }
    await writeAuditLog({
      module: 'Suppliers',
      action: isNew ? 'supplier_created' : 'supplier_updated',
      entityId: supplier.id,
      entityNumber: supplier.code,
      summary: `${isNew ? 'Created' : 'Updated'} supplier ${supplier.name}`,
      actor,
    });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `suppliers/${supplier.id}`);
  }
}

export async function saveProduct(
  product: Omit<Product, 'createdAt' | 'updatedAt' | 'createdBy'>,
  isNew: boolean,
  actor: UserProfile,
) {
  try {
    if (isNew) {
      await setDoc(
        doc(db, 'products', product.id),
        stripUndefined({
          ...product,
          createdBy: actor.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      await updateDoc(doc(db, 'products', product.id), {
        ...stripUndefined(product as unknown as Record<string, unknown>),
        updatedAt: serverTimestamp(),
      });
    }
    await writeAuditLog({
      module: 'Inventory',
      action: isNew ? 'product_created' : 'product_updated',
      entityId: product.id,
      entityNumber: product.sku,
      summary: `${isNew ? 'Added' : 'Updated'} product ${product.name} (${product.sku})`,
      actor,
    });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `products/${product.id}`);
  }
}

export async function saveEmployee(
  employee: Omit<Employee, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
  actor: UserProfile,
) {
  try {
    if (isNew) {
      await setDoc(
        doc(db, 'employees', employee.id),
        stripUndefined({
          ...employee,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      await updateDoc(doc(db, 'employees', employee.id), {
        ...stripUndefined(employee as unknown as Record<string, unknown>),
        updatedAt: serverTimestamp(),
      });
      if (employee.linkedUid) {
        await updateDoc(doc(db, 'users', employee.linkedUid), {
          status: employee.status,
          permissions: employee.permissions,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await writeAuditLog({
      module: 'Employees',
      action: isNew ? 'employee_created' : 'employee_updated',
      entityId: employee.id,
      entityNumber: employee.employeeCode,
      summary: `${isNew ? 'Created' : 'Updated'} employee account ${employee.fullName} (${employee.email})`,
      actor,
    });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `employees/${employee.id}`);
  }
}

// --- Transaction Saving ---
export async function saveSalesBill(
  bill: Omit<SalesBill, 'createdAt' | 'updatedAt' | 'createdBy' | 'createdByName'>,
  isNew: boolean,
  actor: UserProfile,
) {
  const path = `salesBills/${bill.id}`;
  try {
    const batch = writeBatch(db);
    if (isNew) {
      batch.set(
        doc(db, 'salesBills', bill.id),
        stripUndefined({
          ...bill,
          createdBy: actor.uid,
          createdByName: actor.displayName,
          stockPosted: false,
          tallySyncStatus: 'not_queued',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      batch.update(doc(db, 'salesBills', bill.id), {
        ...stripUndefined(bill as unknown as Record<string, unknown>),
        updatedAt: serverTimestamp(),
      });
    }

    if (bill.status === 'pending_approval') {
      const hid = generateId('aph');
      batch.set(doc(db, 'approvalHistory', hid), {
        id: hid,
        docType: 'sales_bill',
        docId: bill.id,
        docNumber: bill.invoiceNumber,
        action: isNew ? 'submitted' : 'resubmitted',
        actorUid: actor.uid,
        actorName: actor.displayName,
        actorRole: actor.role,
        remarks: bill.remarks || 'Submitted for Super Admin approval',
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();

    await writeAuditLog({
      module: 'Sales',
      action: bill.status === 'pending_approval' ? 'sales_bill_submitted' : 'sales_bill_saved',
      entityId: bill.id,
      entityNumber: bill.invoiceNumber,
      summary: `${bill.status === 'pending_approval' ? 'Submitted' : 'Saved'} sales bill ${bill.invoiceNumber} (${bill.customerName}) for INR ${bill.grandTotal}`,
      actor,
    });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function savePurchaseBill(
  bill: Omit<PurchaseBill, 'createdAt' | 'updatedAt' | 'createdBy' | 'createdByName'>,
  isNew: boolean,
  actor: UserProfile,
) {
  const path = `purchaseBills/${bill.id}`;
  try {
    const batch = writeBatch(db);
    if (isNew) {
      batch.set(
        doc(db, 'purchaseBills', bill.id),
        stripUndefined({
          ...bill,
          createdBy: actor.uid,
          createdByName: actor.displayName,
          stockPosted: false,
          tallySyncStatus: 'not_queued',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      batch.update(doc(db, 'purchaseBills', bill.id), {
        ...stripUndefined(bill as unknown as Record<string, unknown>),
        updatedAt: serverTimestamp(),
      });
    }

    if (bill.status === 'pending_approval') {
      const hid = generateId('aph');
      batch.set(doc(db, 'approvalHistory', hid), {
        id: hid,
        docType: 'purchase_bill',
        docId: bill.id,
        docNumber: bill.billNumber,
        action: isNew ? 'submitted' : 'resubmitted',
        actorUid: actor.uid,
        actorName: actor.displayName,
        actorRole: actor.role,
        remarks: bill.remarks || 'Submitted for Super Admin approval',
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();

    await writeAuditLog({
      module: 'Purchases',
      action: bill.status === 'pending_approval' ? 'purchase_bill_submitted' : 'purchase_bill_saved',
      entityId: bill.id,
      entityNumber: bill.billNumber,
      summary: `${bill.status === 'pending_approval' ? 'Submitted' : 'Saved'} purchase bill ${bill.billNumber} (${bill.supplierName})`,
      actor,
    });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function saveMoneyReceipt(
  receipt: Omit<MoneyReceipt, 'createdAt' | 'updatedAt' | 'createdBy' | 'createdByName'>,
  isNew: boolean,
  actor: UserProfile,
) {
  const path = `moneyReceipts/${receipt.id}`;
  try {
    const batch = writeBatch(db);
    if (isNew) {
      batch.set(
        doc(db, 'moneyReceipts', receipt.id),
        stripUndefined({
          ...receipt,
          createdBy: actor.uid,
          createdByName: actor.displayName,
          tallySyncStatus: 'not_queued',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      batch.update(doc(db, 'moneyReceipts', receipt.id), {
        ...stripUndefined(receipt as unknown as Record<string, unknown>),
        updatedAt: serverTimestamp(),
      });
    }

    if (receipt.status === 'pending_approval') {
      const hid = generateId('aph');
      batch.set(doc(db, 'approvalHistory', hid), {
        id: hid,
        docType: 'money_receipt',
        docId: receipt.id,
        docNumber: receipt.receiptNumber,
        action: isNew ? 'submitted' : 'resubmitted',
        actorUid: actor.uid,
        actorName: actor.displayName,
        actorRole: actor.role,
        remarks: receipt.remarks || 'Submitted for Super Admin approval',
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();

    await writeAuditLog({
      module: 'Money Receipts',
      action: receipt.status === 'pending_approval' ? 'receipt_submitted' : 'receipt_saved',
      entityId: receipt.id,
      entityNumber: receipt.receiptNumber,
      summary: `${receipt.status === 'pending_approval' ? 'Submitted' : 'Saved'} receipt ${receipt.receiptNumber} (${receipt.customerName}) for INR ${receipt.amount}`,
      actor,
    });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function saveDeliveryChallan(
  challan: Omit<DeliveryChallan, 'createdAt' | 'updatedAt' | 'createdBy' | 'createdByName'>,
  isNew: boolean,
  actor: UserProfile,
) {
  const path = `deliveryChallans/${challan.id}`;
  try {
    const batch = writeBatch(db);
    if (isNew) {
      batch.set(
        doc(db, 'deliveryChallans', challan.id),
        stripUndefined({
          ...challan,
          createdBy: actor.uid,
          createdByName: actor.displayName,
          stockPosted: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      batch.update(doc(db, 'deliveryChallans', challan.id), {
        ...stripUndefined(challan as unknown as Record<string, unknown>),
        updatedAt: serverTimestamp(),
      });
    }

    if (challan.status === 'pending_approval') {
      const hid = generateId('aph');
      batch.set(doc(db, 'approvalHistory', hid), {
        id: hid,
        docType: 'delivery_challan',
        docId: challan.id,
        docNumber: challan.challanNumber,
        action: isNew ? 'submitted' : 'resubmitted',
        actorUid: actor.uid,
        actorName: actor.displayName,
        actorRole: actor.role,
        remarks: challan.remarks || 'Submitted for Super Admin approval',
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();

    await writeAuditLog({
      module: 'Delivery Challan',
      action: challan.status === 'pending_approval' ? 'challan_submitted' : 'challan_saved',
      entityId: challan.id,
      entityNumber: challan.challanNumber,
      summary: `${challan.status === 'pending_approval' ? 'Submitted' : 'Saved'} delivery challan ${challan.challanNumber} (${challan.customerName})`,
      actor,
    });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function cancelDraftTransaction(
  docType: ApprovalDocType,
  docId: string,
  docNumber: string,
  actor: UserProfile,
) {
  const collectionName =
    docType === 'sales_bill'
      ? 'salesBills'
      : docType === 'purchase_bill'
        ? 'purchaseBills'
        : docType === 'money_receipt'
          ? 'moneyReceipts'
          : 'deliveryChallans';
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, collectionName, docId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
    const hid = generateId('aph');
    batch.set(doc(db, 'approvalHistory', hid), {
      id: hid,
      docType,
      docId,
      docNumber,
      action: 'cancelled',
      actorUid: actor.uid,
      actorName: actor.displayName,
      actorRole: actor.role,
      remarks: 'Draft cancelled',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    await writeAuditLog({
      module: docType,
      action: 'document_cancelled',
      entityId: docId,
      entityNumber: docNumber,
      summary: `Cancelled ${docNumber}`,
      actor,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${collectionName}/${docId}`);
  }
}

// --- Super Admin Approval / Rejection Engine (Atomic Financial Posting) ---
export async function approveOrRejectDocument(params: {
  docType: ApprovalDocType;
  docData: SalesBill | PurchaseBill | MoneyReceipt | DeliveryChallan;
  decision: 'approved' | 'rejected';
  remarks: string;
  actor: UserProfile;
}) {
  if (params.actor.role !== 'super_admin') {
    throw new Error('Only Super Admin may approve or reject transactions.');
  }

  const { docType, docData, decision, remarks, actor } = params;
  const docNumber =
    docType === 'sales_bill'
      ? (docData as SalesBill).invoiceNumber
      : docType === 'purchase_bill'
        ? (docData as PurchaseBill).billNumber
        : docType === 'money_receipt'
          ? (docData as MoneyReceipt).receiptNumber
          : (docData as DeliveryChallan).challanNumber;

  const collectionName =
    docType === 'sales_bill'
      ? 'salesBills'
      : docType === 'purchase_bill'
        ? 'purchaseBills'
        : docType === 'money_receipt'
          ? 'moneyReceipts'
          : 'deliveryChallans';

  try {
    const batch = writeBatch(db);
    const hid = generateId('aph');

    batch.set(doc(db, 'approvalHistory', hid), {
      id: hid,
      docType,
      docId: docData.id,
      docNumber,
      action: decision,
      actorUid: actor.uid,
      actorName: actor.displayName,
      actorRole: actor.role,
      remarks: remarks || (decision === 'approved' ? 'Approved and posted' : 'Rejected for correction'),
      createdAt: serverTimestamp(),
    });

    if (decision === 'rejected') {
      batch.update(doc(db, collectionName, docData.id), {
        status: 'rejected',
        rejectionRemarks: remarks || 'Returned for correction',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await writeAuditLog({
        module: 'Approvals',
        action: `${docType}_rejected`,
        entityId: docData.id,
        entityNumber: docNumber,
        summary: `Rejected ${docNumber}: ${remarks || 'Returned for correction'}`,
        actor,
      });
      return;
    }

    // Approved -> Atomic Posting
    if (docType === 'sales_bill') {
      const bill = docData as SalesBill;
      let shouldPostStock = !bill.stockPosted;

      // Double-deduction guard: if linked challan already deducted stock, skip deducting again!
      if (bill.linkedChallanId) {
        const challanSnap = await getDoc(doc(db, 'deliveryChallans', bill.linkedChallanId));
        if (challanSnap.exists()) {
          const ch = challanSnap.data() as DeliveryChallan;
          if (ch.stockPosted) {
            shouldPostStock = false;
          }
          batch.update(doc(db, 'deliveryChallans', bill.linkedChallanId), {
            linkedSalesBillId: bill.id,
            linkedSalesBillNumber: bill.invoiceNumber,
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (shouldPostStock) {
        for (const item of bill.items) {
          batch.update(doc(db, 'products', item.productId), {
            stockQty: increment(-item.qty),
            updatedAt: serverTimestamp(),
          });
        }
      }

      batch.update(doc(db, 'customers', bill.customerId), {
        outstandingBalance: increment(bill.balanceAmount),
        updatedAt: serverTimestamp(),
      });

      const jobId = generateId('tly');
      batch.set(doc(db, 'tallySyncJobs', jobId), {
        id: jobId,
        docType: 'sales_bill',
        docId: bill.id,
        docNumber: bill.invoiceNumber,
        voucherType: 'Sales',
        partyName: bill.customerName,
        amount: bill.grandTotal,
        status: 'pending',
        attempts: 0,
        idempotencyKey: `tally_${bill.idempotencyKey}`,
        isDemoData: bill.isDemoData ?? false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(db, 'salesBills', bill.id), {
        status: 'approved',
        stockPosted: true,
        approvedBy: actor.uid,
        approvedByName: actor.displayName,
        rejectionRemarks: '',
        tallySyncStatus: 'pending',
        updatedAt: serverTimestamp(),
      });
    } else if (docType === 'purchase_bill') {
      const bill = docData as PurchaseBill;
      if (!bill.stockPosted) {
        for (const item of bill.items) {
          batch.update(doc(db, 'products', item.productId), {
            stockQty: increment(item.qty),
            updatedAt: serverTimestamp(),
          });
        }
      }
      batch.update(doc(db, 'suppliers', bill.supplierId), {
        payableBalance: increment(bill.grandTotal),
        updatedAt: serverTimestamp(),
      });
      const jobId = generateId('tly');
      batch.set(doc(db, 'tallySyncJobs', jobId), {
        id: jobId,
        docType: 'purchase_bill',
        docId: bill.id,
        docNumber: bill.billNumber,
        voucherType: 'Purchase',
        partyName: bill.supplierName,
        amount: bill.grandTotal,
        status: 'pending',
        attempts: 0,
        idempotencyKey: `tally_${bill.idempotencyKey}`,
        isDemoData: bill.isDemoData ?? false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'purchaseBills', bill.id), {
        status: 'approved',
        stockPosted: true,
        approvedBy: actor.uid,
        approvedByName: actor.displayName,
        rejectionRemarks: '',
        tallySyncStatus: 'pending',
        updatedAt: serverTimestamp(),
      });
    } else if (docType === 'money_receipt') {
      const receipt = docData as MoneyReceipt;
      for (const alloc of receipt.allocations) {
        const billSnap = await getDoc(doc(db, 'salesBills', alloc.salesBillId));
        if (billSnap.exists()) {
          const b = billSnap.data() as SalesBill;
          const newPaid = round2(b.paidAmount + alloc.allocatedAmount);
          const newBal = round2(Math.max(0, b.grandTotal - newPaid));
          batch.update(doc(db, 'salesBills', alloc.salesBillId), {
            paidAmount: newPaid,
            balanceAmount: newBal,
            updatedAt: serverTimestamp(),
          });
        }
      }
      batch.update(doc(db, 'customers', receipt.customerId), {
        outstandingBalance: increment(-receipt.amount),
        updatedAt: serverTimestamp(),
      });
      const jobId = generateId('tly');
      batch.set(doc(db, 'tallySyncJobs', jobId), {
        id: jobId,
        docType: 'money_receipt',
        docId: receipt.id,
        docNumber: receipt.receiptNumber,
        voucherType: 'Receipt',
        partyName: receipt.customerName,
        amount: receipt.amount,
        status: 'pending',
        attempts: 0,
        idempotencyKey: `tally_${receipt.idempotencyKey}`,
        isDemoData: receipt.isDemoData ?? false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'moneyReceipts', receipt.id), {
        status: 'approved',
        approvedBy: actor.uid,
        approvedByName: actor.displayName,
        rejectionRemarks: '',
        tallySyncStatus: 'pending',
        updatedAt: serverTimestamp(),
      });
    } else {
      // Delivery Challan: operational dispatch; NO Tally sales voucher queued!
      const challan = docData as DeliveryChallan;
      if (!challan.stockPosted && !challan.linkedSalesBillId) {
        for (const item of challan.items) {
          batch.update(doc(db, 'products', item.productId), {
            stockQty: increment(-item.qty),
            updatedAt: serverTimestamp(),
          });
        }
      }
      batch.update(doc(db, 'deliveryChallans', challan.id), {
        status: 'approved',
        stockPosted: true,
        deliveryStatus: 'dispatched',
        approvedBy: actor.uid,
        approvedByName: actor.displayName,
        rejectionRemarks: '',
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    await writeAuditLog({
      module: 'Approvals',
      action: `${docType}_approved`,
      entityId: docData.id,
      entityNumber: docNumber,
      summary: `Approved and posted ${docNumber}`,
      actor,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${collectionName}/${docData.id}`);
  }
}

export async function updateChallanDeliveryStatus(
  challanId: string,
  challanNumber: string,
  deliveryStatus: DeliveryChallan['deliveryStatus'],
  actor: UserProfile,
) {
  try {
    await updateDoc(doc(db, 'deliveryChallans', challanId), {
      deliveryStatus,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      module: 'Delivery Challan',
      action: 'challan_delivery_status',
      entityId: challanId,
      entityNumber: challanNumber,
      summary: `Updated delivery status of ${challanNumber} to ${deliveryStatus}`,
      actor,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `deliveryChallans/${challanId}`);
  }
}

// --- Offline POS Sync with Duplicate Prevention ---
export async function syncLocalPosInvoiceToErp(
  localInv: PosLocalInvoice,
  actor: UserProfile,
): Promise<{ status: 'synced' | 'duplicate'; billId: string }> {
  const billId = `pos_${localInv.operationId}`;
  const syncRecId = `sync_${localInv.operationId}`;

  try {
    // Check idempotency via deterministic doc ID
    const existing = await getDoc(doc(db, 'salesBills', billId));
    if (existing.exists()) {
      return { status: 'duplicate', billId };
    }

    const batch = writeBatch(db);
    batch.set(
      doc(db, 'salesBills', billId),
      stripUndefined({
        id: billId,
        invoiceNumber: localInv.invoiceNumber,
        invoiceDate: localInv.invoiceDate,
        invoiceType: localInv.invoiceType,
        source: 'POS',
        customerId: localInv.customerId,
        customerName: localInv.customerName,
        customerGstin: localInv.customerGstin || '',
        customerStateCode: localInv.customerStateCode || '',
        billingAddress: localInv.billingAddress || '',
        shippingAddress: localInv.billingAddress || '',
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
        remarks: `POS Counter Sale (${localInv.paymentMode}) · Device ${localInv.deviceId}`,
        status: 'pending_approval',
        idempotencyKey: localInv.operationId,
        createdBy: actor.uid,
        createdByName: actor.displayName,
        tallySyncStatus: 'not_queued',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    batch.set(doc(db, 'posSyncRecords', syncRecId), {
      id: syncRecId,
      operationId: localInv.operationId,
      invoiceNumber: localInv.invoiceNumber,
      deviceId: localInv.deviceId,
      status: 'synced',
      amount: localInv.grandTotal,
      customerName: localInv.customerName,
      syncedBillId: billId,
      notes: 'Queued in ERP as pending_approval',
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const hid = generateId('aph');
    batch.set(doc(db, 'approvalHistory', hid), {
      id: hid,
      docType: 'sales_bill',
      docId: billId,
      docNumber: localInv.invoiceNumber,
      action: 'submitted',
      actorUid: actor.uid,
      actorName: actor.displayName,
      actorRole: actor.role,
      remarks: `Synced from Offline POS (${localInv.deviceId})`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { status: 'synced', billId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `salesBills/${billId}`);
  }
}

export async function fetchPosSyncRecords(actor: UserProfile): Promise<PosSyncRecord[]> {
  try {
    const scope = actor.role === 'super_admin' ? [] : [where('createdBy', '==', actor.uid)];
    const snap = await getDocs(query(collection(db, 'posSyncRecords'), ...scope, limit(100)));
    return snap.docs.map((d) => d.data() as PosSyncRecord).sort((a, b) => b.invoiceNumber.localeCompare(a.invoiceNumber));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'posSyncRecords');
  }
}

export async function clearDemoRecords(actor: UserProfile) {
  if (actor.role !== 'super_admin') throw new Error('Only Super Admin can clear sample data.');
  const collections = [
    'customers',
    'suppliers',
    'products',
    'employees',
    'salesBills',
    'purchaseBills',
    'moneyReceipts',
    'deliveryChallans',
    'approvalHistory',
    'tallySyncJobs',
  ];
  for (const col of collections) {
    const snap = await getDocs(query(collection(db, col), where('isDemoData', '==', true), limit(200)));
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  }
  await writeAuditLog({
    module: 'Settings',
    action: 'demo_data_cleared',
    entityId: 'default',
    summary: 'Cleared all flagged sample demonstration records',
    actor,
  });
}

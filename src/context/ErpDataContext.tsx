import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  DEFAULT_SETTINGS,
  DEFAULT_TALLY_CONFIG,
  fetchApprovalHistory,
  fetchAuditLogs,
  fetchEmployees,
  fetchMasterData,
  fetchPosSyncRecords,
  fetchSettings,
  fetchTallyData,
  fetchTransactionsForUser,
} from '../lib/erpService';
import { cacheCatalogForOffline } from '../lib/posOfflineDb';
import type {
  ApprovalHistory,
  AuditLog,
  CompanySettings,
  Customer,
  DeliveryChallan,
  Employee,
  MoneyReceipt,
  PosSyncRecord,
  Product,
  PurchaseBill,
  SalesBill,
  Supplier,
  TallyConfig,
  TallySyncJob,
} from '../types/erp';
import { useAuth } from './AuthContext';

interface ErpDataContextValue {
  loading: boolean;
  error: string | null;
  settings: CompanySettings;
  customers: Customer[];
  suppliers: Supplier[];
  products: Product[];
  employees: Employee[];
  salesBills: SalesBill[];
  purchaseBills: PurchaseBill[];
  moneyReceipts: MoneyReceipt[];
  deliveryChallans: DeliveryChallan[];
  approvalHistory: ApprovalHistory[];
  auditLogs: AuditLog[];
  tallyConfig: TallyConfig;
  tallyJobs: TallySyncJob[];
  posSyncRecords: PosSyncRecord[];
  pendingApprovalCount: number;
  hasDemoData: boolean;
  refreshAll: () => Promise<void>;
}

const ErpDataContext = createContext<ErpDataContextValue | null>(null);

export function ErpDataProvider({ children }: { children: ReactNode }) {
  const { profile, authReady, isActiveStaff, isSuperAdmin } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<CompanySettings>({ ...DEFAULT_SETTINGS, updatedBy: 'system' });
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [salesBills, setSalesBills] = useState<SalesBill[]>([]);
  const [purchaseBills, setPurchaseBills] = useState<PurchaseBill[]>([]);
  const [moneyReceipts, setMoneyReceipts] = useState<MoneyReceipt[]>([]);
  const [deliveryChallans, setDeliveryChallans] = useState<DeliveryChallan[]>([]);
  const [approvalHistory, setApprovalHistory] = useState<ApprovalHistory[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [tallyConfig, setTallyConfig] = useState<TallyConfig>({ ...DEFAULT_TALLY_CONFIG, updatedBy: 'system' });
  const [tallyJobs, setTallyJobs] = useState<TallySyncJob[]>([]);
  const [posSyncRecords, setPosSyncRecords] = useState<PosSyncRecord[]>([]);

  const refreshAll = useCallback(async () => {
    if (!profile || !isActiveStaff) return;
    setLoading(true);
    setError(null);
    try {
      const [cfg, masters, txns, emps, history, posRecs] = await Promise.all([
        fetchSettings(),
        fetchMasterData(),
        fetchTransactionsForUser(profile),
        fetchEmployees(profile),
        fetchApprovalHistory(),
        fetchPosSyncRecords(profile),
      ]);

      setSettings(cfg);
      setCustomers(masters.customers);
      setSuppliers(masters.suppliers);
      setProducts(masters.products);
      setSalesBills(txns.salesBills);
      setPurchaseBills(txns.purchaseBills);
      setMoneyReceipts(txns.moneyReceipts);
      setDeliveryChallans(txns.deliveryChallans);
      setEmployees(emps);
      setApprovalHistory(history);
      setPosSyncRecords(posRecs);

      // Update local IndexedDB offline catalog cache for Counter POS
      cacheCatalogForOffline(masters.products, masters.customers).catch((e) =>
        console.warn('Offline catalog cache update skipped:', e),
      );

      if (isSuperAdmin) {
        const [logs, tally] = await Promise.all([fetchAuditLogs(), fetchTallyData()]);
        setAuditLogs(logs);
        setTallyConfig(tally.config);
        setTallyJobs(tally.jobs);
      }
    } catch (err) {
      console.error('Failed to load ERP data:', err);
      setError('Unable to load some workspace records. Verify your connection and try refreshing.');
    } finally {
      setLoading(false);
    }
  }, [profile, isActiveStaff, isSuperAdmin]);

  useEffect(() => {
    if (authReady && isActiveStaff) {
      refreshAll();
    }
  }, [authReady, isActiveStaff, refreshAll]);

  const pendingApprovalCount =
    salesBills.filter((b) => b.status === 'pending_approval').length +
    purchaseBills.filter((b) => b.status === 'pending_approval').length +
    moneyReceipts.filter((r) => r.status === 'pending_approval').length +
    deliveryChallans.filter((c) => c.status === 'pending_approval').length;

  const hasDemoData =
    customers.some((c) => c.isDemoData) ||
    products.some((p) => p.isDemoData) ||
    salesBills.some((b) => b.isDemoData);

  return (
    <ErpDataContext.Provider
      value={{
        loading,
        error,
        settings,
        customers,
        suppliers,
        products,
        employees,
        salesBills,
        purchaseBills,
        moneyReceipts,
        deliveryChallans,
        approvalHistory,
        auditLogs,
        tallyConfig,
        tallyJobs,
        posSyncRecords,
        pendingApprovalCount,
        hasDemoData,
        refreshAll,
      }}
    >
      {children}
    </ErpDataContext.Provider>
  );
}

export function useErpData() {
  const ctx = useContext(ErpDataContext);
  if (!ctx) throw new Error('useErpData must be used inside ErpDataProvider');
  return ctx;
}

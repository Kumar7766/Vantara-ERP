import type { Customer, PosLocalInvoice, Product } from '../types/erp';

const DB_NAME = 'vantara_pos_offline_db';
const DB_VERSION = 1;

const STORES = {
  PRODUCTS: 'products_cache',
  CUSTOMERS: 'customers_cache',
  INVOICES: 'local_invoices',
  META: 'meta',
} as const;

function openPosDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.PRODUCTS)) {
        db.createObjectStore(STORES.PRODUCTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.CUSTOMERS)) {
        db.createObjectStore(STORES.CUSTOMERS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.INVOICES)) {
        const store = db.createObjectStore(STORES.INVOICES, { keyPath: 'operationId' });
        store.createIndex('syncStatus', 'syncStatus', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.META)) {
        db.createObjectStore(STORES.META, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function wrapRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function cacheCatalogForOffline(products: Product[], customers: Customer[]): Promise<string> {
  const db = await openPosDb();
  const syncedAt = new Date().toISOString();

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORES.PRODUCTS, STORES.CUSTOMERS, STORES.META], 'readwrite');
    const pStore = tx.objectStore(STORES.PRODUCTS);
    const cStore = tx.objectStore(STORES.CUSTOMERS);
    const mStore = tx.objectStore(STORES.META);

    pStore.clear();
    cStore.clear();

    products.forEach((p) => {
      pStore.put({ ...p, createdAt: undefined, updatedAt: undefined });
    });
    customers.forEach((c) => {
      cStore.put({ ...c, createdAt: undefined, updatedAt: undefined });
    });
    mStore.put({ key: 'lastCatalogSync', value: syncedAt });

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  db.close();
  return syncedAt;
}

export async function getCachedCatalog(): Promise<{
  products: Product[];
  customers: Customer[];
  lastCatalogSync: string | null;
}> {
  const db = await openPosDb();
  const tx = db.transaction([STORES.PRODUCTS, STORES.CUSTOMERS, STORES.META], 'readonly');
  const [products, customers, meta] = await Promise.all([
    wrapRequest(tx.objectStore(STORES.PRODUCTS).getAll() as IDBRequest<Product[]>),
    wrapRequest(tx.objectStore(STORES.CUSTOMERS).getAll() as IDBRequest<Customer[]>),
    wrapRequest(tx.objectStore(STORES.META).get('lastCatalogSync') as IDBRequest<{ key: string; value: string } | undefined>),
  ]);
  db.close();
  return {
    products: products || [],
    customers: customers || [],
    lastCatalogSync: meta?.value ?? null,
  };
}

export async function saveLocalPosInvoice(invoice: PosLocalInvoice): Promise<void> {
  const db = await openPosDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORES.INVOICES, 'readwrite');
    tx.objectStore(STORES.INVOICES).put(invoice);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function getLocalPosInvoices(): Promise<PosLocalInvoice[]> {
  const db = await openPosDb();
  const tx = db.transaction(STORES.INVOICES, 'readonly');
  const rows = await wrapRequest(tx.objectStore(STORES.INVOICES).getAll() as IDBRequest<PosLocalInvoice[]>);
  db.close();
  return (rows || []).sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
}

export async function updateLocalPosInvoiceStatus(
  operationId: string,
  patch: Partial<Pick<PosLocalInvoice, 'syncStatus' | 'syncError' | 'syncedBillId'>>,
): Promise<void> {
  const db = await openPosDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORES.INVOICES, 'readwrite');
    const store = tx.objectStore(STORES.INVOICES);
    const getReq = store.get(operationId);
    getReq.onsuccess = () => {
      const existing = getReq.result as PosLocalInvoice | undefined;
      if (!existing) {
        resolve();
        return;
      }
      store.put({ ...existing, ...patch });
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function getOrCreatePosDeviceId(): Promise<string> {
  const db = await openPosDb();
  const tx = db.transaction(STORES.META, 'readwrite');
  const store = tx.objectStore(STORES.META);
  const meta = await wrapRequest(store.get('deviceId') as IDBRequest<{ key: string; value: string } | undefined>);
  if (meta?.value) {
    db.close();
    return meta.value;
  }
  const newId = `POS-WEB-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  store.put({ key: 'deviceId', value: newId });
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return newId;
}

export async function decrementCachedProductStock(items: { productId: string; qty: number }[]): Promise<void> {
  const db = await openPosDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORES.PRODUCTS, 'readwrite');
    const store = tx.objectStore(STORES.PRODUCTS);
    for (const item of items) {
      const req = store.get(item.productId);
      req.onsuccess = () => {
        const prod = req.result as Product | undefined;
        if (prod) {
          store.put({ ...prod, stockQty: prod.stockQty - item.qty });
        }
      };
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

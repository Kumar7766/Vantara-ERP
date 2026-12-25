import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import type { UserProfile } from '../types/erp';
import { computeBillTotals, computeLineItem, todayISO } from './calculations';
import { DEFAULT_SETTINGS, DEFAULT_TALLY_CONFIG, writeAuditLog } from './erpService';
import { db, handleFirestoreError, OperationType } from './firebase';

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function loadSampleWholesaleData(actor: UserProfile) {
  if (actor.role !== 'super_admin') {
    throw new Error('Only Super Admin can load sample demonstration data.');
  }

  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    // Settings & Tally config
    batch.set(doc(db, 'settings', 'default'), {
      ...DEFAULT_SETTINGS,
      updatedBy: actor.uid,
      updatedAt: now,
    });
    batch.set(doc(db, 'tallyConfigs', 'default'), {
      ...DEFAULT_TALLY_CONFIG,
      updatedBy: actor.uid,
      updatedAt: now,
    });

    // 5 Employee Slots
    const employees = [
      {
        id: 'demo_emp_1',
        employeeCode: 'EMP-001',
        fullName: 'Rohan Deshmukh',
        email: 'rohan.deshmukh@vantaradistributors.in',
        phone: '+91 98201 44101',
        designation: 'Senior Sales Executive',
        status: 'active',
        permissions: ['sales.view', 'sales.create', 'challans.view', 'challans.create', 'pos.access', 'reports.view'],
      },
      {
        id: 'demo_emp_2',
        employeeCode: 'EMP-002',
        fullName: 'Ananya Kulkarni',
        email: 'ananya.kulkarni@vantaradistributors.in',
        phone: '+91 98201 44102',
        designation: 'Purchase Coordinator',
        status: 'active',
        permissions: ['purchases.view', 'purchases.create', 'masters.manage', 'reports.view'],
      },
      {
        id: 'demo_emp_3',
        employeeCode: 'EMP-003',
        fullName: 'Vikram Nair',
        email: 'vikram.nair@vantaradistributors.in',
        phone: '+91 98201 44103',
        designation: 'Accounts & Collections',
        status: 'active',
        permissions: ['receipts.view', 'receipts.create', 'sales.view', 'reports.view'],
      },
      {
        id: 'demo_emp_4',
        employeeCode: 'EMP-004',
        fullName: 'Meera Joshi',
        email: 'meera.joshi@vantaradistributors.in',
        phone: '+91 98201 44104',
        designation: 'Dispatch Supervisor',
        status: 'active',
        permissions: ['challans.view', 'challans.create', 'masters.manage'],
      },
      {
        id: 'demo_emp_5',
        employeeCode: 'EMP-005',
        fullName: 'Arjun Malhotra',
        email: 'arjun.malhotra@vantaradistributors.in',
        phone: '+91 98201 44105',
        designation: 'Counter Billing Associate',
        status: 'active',
        permissions: ['sales.view', 'sales.create', 'pos.access'],
      },
    ];
    for (const emp of employees) {
      batch.set(doc(db, 'employees', emp.id), { ...emp, isDemoData: true, createdAt: now, updatedAt: now });
    }

    // Customers
    const customers = [
      {
        id: 'demo_cust_1',
        code: 'CUST-101',
        name: 'Shree Ganesh Supermart',
        contactPerson: 'Prakash Sawant',
        phone: '+91 98111 22001',
        email: 'purchase@ganeshsupermart.in',
        gstin: '27AADCS1234A1Z2',
        state: 'Maharashtra',
        stateCode: '27',
        billingAddress: 'Shop 12-16, Linking Road Market, Thane West 400601',
        shippingAddress: 'Warehouse B, Bhiwandi Bypass, Thane 421302',
        creditLimit: 500000,
        openingBalance: 45000,
        outstandingBalance: 162400,
        status: 'active',
      },
      {
        id: 'demo_cust_2',
        code: 'CUST-102',
        name: 'Apex Retail Distributors',
        contactPerson: 'Nikhil Shah',
        phone: '+91 98222 33002',
        email: 'billing@apexretail.co.in',
        gstin: '24AAECA8891B1Z8',
        state: 'Gujarat',
        stateCode: '24',
        billingAddress: 'GIDC Phase II, Ring Road, Surat 395002',
        shippingAddress: 'GIDC Phase II, Ring Road, Surat 395002',
        creditLimit: 750000,
        openingBalance: 0,
        outstandingBalance: 98500,
        status: 'active',
      },
      {
        id: 'demo_cust_3',
        code: 'CUST-103',
        name: 'Bharat Kirana & Wholesale',
        contactPerson: 'Suresh Agarwal',
        phone: '+91 98333 44003',
        email: 'orders@bharatkirana.in',
        gstin: '27BBFPA5521C1Z9',
        state: 'Maharashtra',
        stateCode: '27',
        billingAddress: 'APMC Market Yard, Vashi, Navi Mumbai 400703',
        shippingAddress: 'APMC Market Yard, Vashi, Navi Mumbai 400703',
        creditLimit: 400000,
        openingBalance: 20000,
        outstandingBalance: 20000,
        status: 'active',
      },
      {
        id: 'demo_cust_4',
        code: 'CUST-104',
        name: 'Deccan Provision Hub',
        contactPerson: 'Kavitha Reddy',
        phone: '+91 98444 55004',
        email: 'accounts@deccanhub.in',
        gstin: '29AABCD7762D1Z4',
        state: 'Karnataka',
        stateCode: '29',
        billingAddress: 'Yeshwanthpur Industrial Suburb, Bengaluru 560022',
        shippingAddress: 'Yeshwanthpur Industrial Suburb, Bengaluru 560022',
        creditLimit: 600000,
        openingBalance: 0,
        outstandingBalance: 0,
        status: 'active',
      },
    ];
    for (const c of customers) {
      batch.set(doc(db, 'customers', c.id), { ...c, isDemoData: true, createdBy: actor.uid, createdAt: now, updatedAt: now });
    }

    // Suppliers
    const suppliers = [
      {
        id: 'demo_sup_1',
        code: 'SUP-201',
        name: 'Hindustan Consumer Goods Co.',
        contactPerson: 'Rajeev Menon',
        phone: '+91 22 6610 9001',
        email: 'dispatch@hcgwholesale.in',
        gstin: '27AAACH1092E1Z7',
        state: 'Maharashtra',
        stateCode: '27',
        address: 'Taloja Industrial Area, Navi Mumbai 410208',
        openingBalance: 0,
        payableBalance: 148200,
        status: 'active',
      },
      {
        id: 'demo_sup_2',
        code: 'SUP-202',
        name: 'Surya Packaging & Essentials',
        contactPerson: 'Harshvardhan Patel',
        phone: '+91 79 2640 8821',
        email: 'sales@suryapack.in',
        gstin: '24AABCS9123F1Z1',
        state: 'Gujarat',
        stateCode: '24',
        address: 'Naroda GIDC, Ahmedabad 382330',
        openingBalance: 25000,
        payableBalance: 76400,
        status: 'active',
      },
      {
        id: 'demo_sup_3',
        code: 'SUP-203',
        name: 'Kaveri Agro Mills Ltd.',
        contactPerson: 'Mahesh Iyer',
        phone: '+91 44 2819 3340',
        email: 'orders@kaverimills.in',
        gstin: '33AAACK4410G1Z3',
        state: 'Tamil Nadu',
        stateCode: '33',
        address: 'Ambattur Industrial Estate, Chennai 600058',
        openingBalance: 0,
        payableBalance: 0,
        status: 'active',
      },
    ];
    for (const s of suppliers) {
      batch.set(doc(db, 'suppliers', s.id), { ...s, isDemoData: true, createdBy: actor.uid, createdAt: now, updatedAt: now });
    }

    // Products
    const products = [
      { id: 'demo_prd_1', sku: 'VAN-OIL-01', barcode: '890100100101', name: 'Refined Sunflower Oil 15L Tin', category: 'Edible Oils', hsnCode: '1512', unit: 'Tin', purchaseRate: 1820, saleRate: 2050, taxPercent: 5, stockQty: 145, reorderLevel: 30, status: 'active' },
      { id: 'demo_prd_2', sku: 'VAN-RIC-02', barcode: '890100100102', name: 'Basmati Rice Premium 25kg Bag', category: 'Grains', hsnCode: '1006', unit: 'Bag', purchaseRate: 2150, saleRate: 2480, taxPercent: 5, stockQty: 92, reorderLevel: 25, status: 'active' },
      { id: 'demo_prd_3', sku: 'VAN-DET-03', barcode: '890100100103', name: 'Detergent Powder Case (24x1kg)', category: 'Home Care', hsnCode: '3402', unit: 'Case', purchaseRate: 1420, saleRate: 1690, taxPercent: 18, stockQty: 68, reorderLevel: 20, status: 'active' },
      { id: 'demo_prd_4', sku: 'VAN-SOP-04', barcode: '890100100104', name: 'Antibacterial Bath Soap Carton', category: 'Personal Care', hsnCode: '3401', unit: 'Carton', purchaseRate: 2680, saleRate: 3120, taxPercent: 18, stockQty: 14, reorderLevel: 20, status: 'active' },
      { id: 'demo_prd_5', sku: 'VAN-BEV-05', barcode: '890100100105', name: 'Assam CTC Tea 10kg Master Pack', category: 'Beverages', hsnCode: '0902', unit: 'Pack', purchaseRate: 2400, saleRate: 2850, taxPercent: 5, stockQty: 54, reorderLevel: 15, status: 'active' },
      { id: 'demo_prd_6', sku: 'VAN-PCK-06', barcode: '890100100106', name: 'Heavy Corrugated Box (Pack of 50)', category: 'Packaging', hsnCode: '4819', unit: 'Bundle', purchaseRate: 980, saleRate: 1220, taxPercent: 12, stockQty: 110, reorderLevel: 30, status: 'active' },
    ];
    for (const p of products) {
      batch.set(doc(db, 'products', p.id), { ...p, isDemoData: true, createdBy: actor.uid, createdAt: now, updatedAt: now });
    }

    // Sales Bill 1 (Approved - Intra-State GST)
    const sb1Items = [
      computeLineItem({ productId: 'demo_prd_1', sku: 'VAN-OIL-01', barcode: '890100100101', name: 'Refined Sunflower Oil 15L Tin', hsnCode: '1512', unit: 'Tin', qty: 30, rate: 2050, discountPercent: 2, taxPercent: 5 }, 'GST'),
      computeLineItem({ productId: 'demo_prd_3', sku: 'VAN-DET-03', barcode: '890100100103', name: 'Detergent Powder Case (24x1kg)', hsnCode: '3402', unit: 'Case', qty: 25, rate: 1690, discountPercent: 0, taxPercent: 18 }, 'GST'),
    ];
    const sb1Totals = computeBillTotals(sb1Items, 'GST', '27', '27');
    batch.set(doc(db, 'salesBills', 'demo_sb_1'), {
      id: 'demo_sb_1',
      invoiceNumber: 'INV-2627-0001',
      invoiceDate: daysAgoIso(12),
      invoiceType: 'GST',
      source: 'WEB_ERP',
      customerId: 'demo_cust_1',
      customerName: 'Shree Ganesh Supermart',
      customerGstin: '27AADCS1234A1Z2',
      customerStateCode: '27',
      billingAddress: 'Shop 12-16, Linking Road Market, Thane West 400601',
      shippingAddress: 'Warehouse B, Bhiwandi Bypass, Thane 421302',
      items: sb1Items,
      subtotal: sb1Totals.subtotal,
      totalDiscount: sb1Totals.totalDiscount,
      taxableAmount: sb1Totals.taxableAmount,
      cgst: sb1Totals.cgst,
      sgst: sb1Totals.sgst,
      igst: sb1Totals.igst,
      roundOff: sb1Totals.roundOff,
      grandTotal: sb1Totals.grandTotal,
      paidAmount: 50000,
      balanceAmount: sb1Totals.grandTotal - 50000,
      amountInWords: sb1Totals.amountInWords,
      stockPosted: true,
      remarks: 'Standard monthly replenishment order',
      status: 'approved',
      idempotencyKey: 'idem_demo_sb_1',
      createdBy: actor.uid,
      createdByName: 'Rohan Deshmukh',
      approvedBy: actor.uid,
      approvedByName: actor.displayName,
      tallySyncStatus: 'synced',
      isDemoData: true,
      createdAt: now,
      updatedAt: now,
    });

    // Sales Bill 2 (Approved - Inter-State IGST)
    const sb2Items = [
      computeLineItem({ productId: 'demo_prd_2', sku: 'VAN-RIC-02', barcode: '890100100102', name: 'Basmati Rice Premium 25kg Bag', hsnCode: '1006', unit: 'Bag', qty: 35, rate: 2480, discountPercent: 3, taxPercent: 5 }, 'GST'),
    ];
    const sb2Totals = computeBillTotals(sb2Items, 'GST', '27', '24');
    batch.set(doc(db, 'salesBills', 'demo_sb_2'), {
      id: 'demo_sb_2',
      invoiceNumber: 'INV-2627-0002',
      invoiceDate: daysAgoIso(5),
      invoiceType: 'GST',
      source: 'WEB_ERP',
      customerId: 'demo_cust_2',
      customerName: 'Apex Retail Distributors',
      customerGstin: '24AAECA8891B1Z8',
      customerStateCode: '24',
      billingAddress: 'GIDC Phase II, Ring Road, Surat 395002',
      shippingAddress: 'GIDC Phase II, Ring Road, Surat 395002',
      items: sb2Items,
      subtotal: sb2Totals.subtotal,
      totalDiscount: sb2Totals.totalDiscount,
      taxableAmount: sb2Totals.taxableAmount,
      cgst: sb2Totals.cgst,
      sgst: sb2Totals.sgst,
      igst: sb2Totals.igst,
      roundOff: sb2Totals.roundOff,
      grandTotal: sb2Totals.grandTotal,
      paidAmount: 0,
      balanceAmount: sb2Totals.grandTotal,
      amountInWords: sb2Totals.amountInWords,
      stockPosted: true,
      status: 'approved',
      idempotencyKey: 'idem_demo_sb_2',
      createdBy: actor.uid,
      createdByName: 'Rohan Deshmukh',
      approvedBy: actor.uid,
      approvedByName: actor.displayName,
      tallySyncStatus: 'pending',
      isDemoData: true,
      createdAt: now,
      updatedAt: now,
    });

    // Sales Bill 3 (Pending Approval - Today)
    const sb3Items = [
      computeLineItem({ productId: 'demo_prd_5', sku: 'VAN-BEV-05', barcode: '890100100105', name: 'Assam CTC Tea 10kg Master Pack', hsnCode: '0902', unit: 'Pack', qty: 18, rate: 2850, discountPercent: 1, taxPercent: 5 }, 'GST'),
      computeLineItem({ productId: 'demo_prd_4', sku: 'VAN-SOP-04', barcode: '890100100104', name: 'Antibacterial Bath Soap Carton', hsnCode: '3401', unit: 'Carton', qty: 6, rate: 3120, discountPercent: 0, taxPercent: 18 }, 'GST'),
    ];
    const sb3Totals = computeBillTotals(sb3Items, 'GST', '27', '27');
    batch.set(doc(db, 'salesBills', 'demo_sb_3'), {
      id: 'demo_sb_3',
      invoiceNumber: 'INV-2627-0003',
      invoiceDate: todayISO(),
      invoiceType: 'GST',
      source: 'POS',
      customerId: 'demo_cust_3',
      customerName: 'Bharat Kirana & Wholesale',
      customerGstin: '27BBFPA5521C1Z9',
      customerStateCode: '27',
      billingAddress: 'APMC Market Yard, Vashi, Navi Mumbai 400703',
      shippingAddress: 'APMC Market Yard, Vashi, Navi Mumbai 400703',
      items: sb3Items,
      subtotal: sb3Totals.subtotal,
      totalDiscount: sb3Totals.totalDiscount,
      taxableAmount: sb3Totals.taxableAmount,
      cgst: sb3Totals.cgst,
      sgst: sb3Totals.sgst,
      igst: sb3Totals.igst,
      roundOff: sb3Totals.roundOff,
      grandTotal: sb3Totals.grandTotal,
      paidAmount: 0,
      balanceAmount: sb3Totals.grandTotal,
      amountInWords: sb3Totals.amountInWords,
      stockPosted: false,
      remarks: 'Urgent festival dispatch requested',
      status: 'pending_approval',
      idempotencyKey: 'idem_demo_sb_3',
      createdBy: actor.uid,
      createdByName: 'Arjun Malhotra',
      tallySyncStatus: 'not_queued',
      isDemoData: true,
      createdAt: now,
      updatedAt: now,
    });

    // Purchase Bill 1 (Approved)
    const pb1Items = [
      computeLineItem({ productId: 'demo_prd_1', sku: 'VAN-OIL-01', name: 'Refined Sunflower Oil 15L Tin', hsnCode: '1512', unit: 'Tin', qty: 60, rate: 1820, discountPercent: 0, taxPercent: 5 }, 'GST'),
      computeLineItem({ productId: 'demo_prd_6', sku: 'VAN-PCK-06', name: 'Heavy Corrugated Box (Pack of 50)', hsnCode: '4819', unit: 'Bundle', qty: 20, rate: 980, discountPercent: 0, taxPercent: 12 }, 'GST'),
    ];
    const pb1Totals = computeBillTotals(pb1Items, 'GST', '27', '27', 2500);
    batch.set(doc(db, 'purchaseBills', 'demo_pb_1'), {
      id: 'demo_pb_1',
      billNumber: 'PUR-2627-0001',
      supplierInvoiceNumber: 'HCG/26-27/8821',
      invoiceDate: daysAgoIso(18),
      supplierId: 'demo_sup_1',
      supplierName: 'Hindustan Consumer Goods Co.',
      supplierGstin: '27AAACH1092E1Z7',
      supplierStateCode: '27',
      items: pb1Items,
      subtotal: pb1Totals.subtotal,
      totalDiscount: pb1Totals.totalDiscount,
      taxableAmount: pb1Totals.taxableAmount,
      cgst: pb1Totals.cgst,
      sgst: pb1Totals.sgst,
      igst: pb1Totals.igst,
      additionalCharges: 2500,
      roundOff: pb1Totals.roundOff,
      grandTotal: pb1Totals.grandTotal,
      stockPosted: true,
      status: 'approved',
      idempotencyKey: 'idem_demo_pb_1',
      createdBy: actor.uid,
      createdByName: 'Ananya Kulkarni',
      approvedBy: actor.uid,
      approvedByName: actor.displayName,
      tallySyncStatus: 'synced',
      isDemoData: true,
      createdAt: now,
      updatedAt: now,
    });

    // Purchase Bill 2 (Pending Approval)
    const pb2Items = [
      computeLineItem({ productId: 'demo_prd_3', sku: 'VAN-DET-03', name: 'Detergent Powder Case (24x1kg)', hsnCode: '3402', unit: 'Case', qty: 40, rate: 1420, discountPercent: 2, taxPercent: 18 }, 'GST'),
    ];
    const pb2Totals = computeBillTotals(pb2Items, 'GST', '27', '24', 1800);
    batch.set(doc(db, 'purchaseBills', 'demo_pb_2'), {
      id: 'demo_pb_2',
      billNumber: 'PUR-2627-0002',
      supplierInvoiceNumber: 'SPE-4410',
      invoiceDate: daysAgoIso(1),
      supplierId: 'demo_sup_2',
      supplierName: 'Surya Packaging & Essentials',
      supplierGstin: '24AABCS9123F1Z1',
      supplierStateCode: '24',
      items: pb2Items,
      subtotal: pb2Totals.subtotal,
      totalDiscount: pb2Totals.totalDiscount,
      taxableAmount: pb2Totals.taxableAmount,
      cgst: pb2Totals.cgst,
      sgst: pb2Totals.sgst,
      igst: pb2Totals.igst,
      additionalCharges: 1800,
      roundOff: pb2Totals.roundOff,
      grandTotal: pb2Totals.grandTotal,
      remarks: 'Includes freight inward charges',
      stockPosted: false,
      status: 'pending_approval',
      idempotencyKey: 'idem_demo_pb_2',
      createdBy: actor.uid,
      createdByName: 'Ananya Kulkarni',
      tallySyncStatus: 'not_queued',
      isDemoData: true,
      createdAt: now,
      updatedAt: now,
    });

    // Money Receipt 1 (Approved)
    batch.set(doc(db, 'moneyReceipts', 'demo_rcp_1'), {
      id: 'demo_rcp_1',
      receiptNumber: 'RCP-2627-0001',
      receiptDate: daysAgoIso(6),
      customerId: 'demo_cust_1',
      customerName: 'Shree Ganesh Supermart',
      paymentMode: 'Bank',
      referenceNumber: 'UTR609912448120',
      amount: 50000,
      allocations: [
        {
          salesBillId: 'demo_sb_1',
          invoiceNumber: 'INV-2627-0001',
          invoiceDate: daysAgoIso(12),
          invoiceTotal: sb1Totals.grandTotal,
          previousPaid: 0,
          allocatedAmount: 50000,
        },
      ],
      unallocatedAmount: 0,
      remarks: 'Part payment via NEFT',
      status: 'approved',
      idempotencyKey: 'idem_demo_rcp_1',
      createdBy: actor.uid,
      createdByName: 'Vikram Nair',
      approvedBy: actor.uid,
      approvedByName: actor.displayName,
      tallySyncStatus: 'synced',
      isDemoData: true,
      createdAt: now,
      updatedAt: now,
    });

    // Delivery Challan 1 (Pending Approval)
    batch.set(doc(db, 'deliveryChallans', 'demo_dc_1'), {
      id: 'demo_dc_1',
      challanNumber: 'DC-2627-0001',
      challanDate: todayISO(),
      customerId: 'demo_cust_4',
      customerName: 'Deccan Provision Hub',
      deliveryAddress: 'Yeshwanthpur Industrial Suburb, Bengaluru 560022',
      items: [
        { productId: 'demo_prd_2', sku: 'VAN-RIC-02', name: 'Basmati Rice Premium 25kg Bag', hsnCode: '1006', unit: 'Bag', qty: 15 },
      ],
      dispatchDetails: 'Bay 2 — Morning Fleet',
      transportDetails: 'MH-04-DK-8821 (VRL Logistics)',
      deliveryStatus: 'pending',
      stockPosted: false,
      remarks: 'To be converted into tax invoice post POD',
      status: 'pending_approval',
      idempotencyKey: 'idem_demo_dc_1',
      createdBy: actor.uid,
      createdByName: 'Meera Joshi',
      isDemoData: true,
      createdAt: now,
      updatedAt: now,
    });

    // Tally Sync Jobs
    batch.set(doc(db, 'tallySyncJobs', 'demo_tly_1'), {
      id: 'demo_tly_1',
      docType: 'sales_bill',
      docId: 'demo_sb_1',
      docNumber: 'INV-2627-0001',
      voucherType: 'Sales',
      partyName: 'Shree Ganesh Supermart',
      amount: sb1Totals.grandTotal,
      status: 'synced',
      attempts: 1,
      idempotencyKey: 'tally_idem_demo_sb_1',
      isDemoData: true,
      createdAt: now,
      updatedAt: now,
    });
    batch.set(doc(db, 'tallySyncJobs', 'demo_tly_2'), {
      id: 'demo_tly_2',
      docType: 'sales_bill',
      docId: 'demo_sb_2',
      docNumber: 'INV-2627-0002',
      voucherType: 'Sales',
      partyName: 'Apex Retail Distributors',
      amount: sb2Totals.grandTotal,
      status: 'pending',
      attempts: 0,
      idempotencyKey: 'tally_idem_demo_sb_2',
      isDemoData: true,
      createdAt: now,
      updatedAt: now,
    });
    batch.set(doc(db, 'tallySyncJobs', 'demo_tly_3'), {
      id: 'demo_tly_3',
      docType: 'purchase_bill',
      docId: 'demo_pb_1',
      docNumber: 'PUR-2627-0001',
      voucherType: 'Purchase',
      partyName: 'Hindustan Consumer Goods Co.',
      amount: pb1Totals.grandTotal,
      status: 'failed',
      attempts: 2,
      lastError: 'Local Tally.ERP 9 agent unreachable on localhost:9000',
      idempotencyKey: 'tally_idem_demo_pb_1',
      isDemoData: true,
      createdAt: now,
      updatedAt: now,
    });

    // Approval History
    batch.set(doc(db, 'approvalHistory', 'demo_aph_1'), {
      id: 'demo_aph_1',
      docType: 'sales_bill',
      docId: 'demo_sb_1',
      docNumber: 'INV-2627-0001',
      action: 'approved',
      actorUid: actor.uid,
      actorName: actor.displayName,
      actorRole: actor.role,
      remarks: 'Verified pricing and GST slab; posted to stock & Tally queue.',
      isDemoData: true,
      createdAt: now,
    });

    await batch.commit();
    await writeAuditLog({
      module: 'Settings',
      action: 'demo_data_loaded',
      entityId: 'default',
      summary: 'Loaded sample Wholesale & Distribution ERP dataset (flagged as demo records)',
      actor,
      isDemoData: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'demo_seed');
  }
}

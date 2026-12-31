import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWarehouseSummaries,
  calculatePurchaseInvoice,
  calculateReturnableQuantity,
  calculateSupplierOwedPiasters,
  distributeByValue,
  findDuplicateSupplierInvoice,
} from './invoiceMath';
import type {
  Product,
  PurchaseInvoice,
  Supplier,
  SupplierCredit,
  SupplierPayment,
} from '../types';

test('exact user test example: invoice 1 and invoice 2 match to the piaster', () => {
  const inv1Calc = calculatePurchaseInvoice({
    items: [
      { id: 'l1', productId: 'pA', productNameSnapshot: 'A', quantity: 10, unitPricePiasters: 100000 },
      { id: 'l2', productId: 'pB', productNameSnapshot: 'B', quantity: 5, unitPricePiasters: 50000 },
    ],
    discountMode: 'amount',
    discountValue: 0,
    taxEnabled: true,
    taxMode: 'percent',
    taxValue: 14,
    shippingReferencePiasters: 25000, // 250 EGP display only
  });

  // Items total = 12,500
  assert.equal(inv1Calc.itemsTotalPiasters, 1250000);
  // Tax 14% = 1,750
  assert.equal(inv1Calc.taxPiasters, 175000);
  // Total = 14,250 (shipping 250 NOT included)
  assert.equal(inv1Calc.totalPiasters, 1425000);
  assert.equal(inv1Calc.shippingReferencePiasters, 25000);

  // Final unit costs: A = 1,140, B = 570
  assert.equal(inv1Calc.lines[0].finalUnitCostPiasters, 114000);
  assert.equal(inv1Calc.lines[1].finalUnitCostPiasters, 57000);

  const inv2Calc = calculatePurchaseInvoice({
    items: [
      { id: 'l3', productId: 'pA', productNameSnapshot: 'A', quantity: 5, unitPricePiasters: 119000 },
    ],
    discountMode: 'amount',
    discountValue: 0,
    taxEnabled: false,
    taxMode: 'percent',
    taxValue: 0,
    shippingReferencePiasters: 0,
  });

  assert.equal(inv2Calc.totalPiasters, 595000);
  assert.equal(inv2Calc.lines[0].finalUnitCostPiasters, 119000);

  const supplier: Supplier = {
    id: 'sup1',
    ownerId: 'owner1',
    name: 'Test Supplier',
    phone: '',
    openingBalancePiasters: 0,
    notes: '',
    archived: false,
    archivedAt: null,
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    history: [],
  };

  const products: Product[] = [
    { id: 'pA', ownerId: 'owner1', name: 'A', brand: '', category: '', notes: '', archived: false, archivedAt: null, createdAt: '', updatedAt: '', history: [] },
    { id: 'pB', ownerId: 'owner1', name: 'B', brand: '', category: '', notes: '', archived: false, archivedAt: null, createdAt: '', updatedAt: '', history: [] },
  ];

  const inv1: PurchaseInvoice = {
    id: 'inv1',
    ownerId: 'owner1',
    supplierId: 'sup1',
    supplierNameSnapshot: 'Test Supplier',
    date: '2026-12-10',
    supplierInvoiceNumber: '101',
    items: inv1Calc.lines,
    itemsTotalPiasters: inv1Calc.itemsTotalPiasters,
    discountMode: 'amount',
    discountValue: 0,
    discountPiasters: 0,
    taxEnabled: true,
    taxMode: 'percent',
    taxValue: 14,
    taxPiasters: inv1Calc.taxPiasters,
    totalPiasters: inv1Calc.totalPiasters,
    shippingReferencePiasters: 25000,
    amountPaidPiasters: 1000000,
    photoDataUrl: null,
    notes: '',
    status: 'active',
    cancelledAt: null,
    cancelReason: '',
    version: 1,
    createdAt: '2026-12-10T10:00:00Z',
    updatedAt: '2026-12-10T10:00:00Z',
    history: [],
  };

  const payment1: SupplierPayment = {
    id: 'pay1',
    ownerId: 'owner1',
    supplierId: 'sup1',
    date: '2026-12-10',
    amountPiasters: 1000000,
    source: 'invoice',
    invoiceId: 'inv1',
    notes: '',
    cancelled: false,
    createdAt: '2026-12-10T10:00:00Z',
    updatedAt: '2026-12-10T10:00:00Z',
  };

  // After Invoice 1 & payment of 10,000 => owed = 4,250
  assert.equal(calculateSupplierOwedPiasters(supplier, [inv1], [payment1]), 425000);

  const inv2: PurchaseInvoice = {
    ...inv1,
    id: 'inv2',
    date: '2026-12-15',
    supplierInvoiceNumber: '102',
    items: inv2Calc.lines,
    itemsTotalPiasters: inv2Calc.itemsTotalPiasters,
    taxEnabled: false,
    taxValue: 0,
    taxPiasters: 0,
    totalPiasters: inv2Calc.totalPiasters,
    shippingReferencePiasters: 0,
    amountPaidPiasters: 0,
    createdAt: '2026-12-15T10:00:00Z',
    updatedAt: '2026-12-15T10:00:00Z',
  };

  // After Invoice 2 => owed = 10,200
  assert.equal(calculateSupplierOwedPiasters(supplier, [inv1, inv2], [payment1]), 1020000);

  const summaries = buildWarehouseSummaries([inv1, inv2], products);
  const sumA = summaries.find((s) => s.productId === 'pA')!;
  const sumB = summaries.find((s) => s.productId === 'pB')!;

  assert.equal(sumA.totalPurchasedQuantity, 15);
  assert.equal(sumA.averageUnitCostPiasters, 115667); // 1,156.67 EGP
  assert.equal(sumA.lastUnitCostPiasters, 119000);
  assert.equal(sumB.totalPurchasedQuantity, 5);
  assert.equal(sumB.averageUnitCostPiasters, 57000);
});

test('calculateReturnableQuantity limits returns per supplier and ignores cancelled docs', () => {
  const makeInvoice = (
    id: string,
    supplierId: string,
    qty: number,
    status: 'active' | 'cancelled' = 'active'
  ): PurchaseInvoice => ({
    id,
    ownerId: 'o1',
    supplierId,
    supplierNameSnapshot: supplierId,
    date: '2026-12-01',
    supplierInvoiceNumber: id,
    items: [
      {
        id: 'l',
        productId: 'pA',
        productNameSnapshot: 'A',
        quantity: qty,
        unitPricePiasters: 100,
        lineValuePiasters: qty * 100,
        discountSharePiasters: 0,
        taxSharePiasters: 0,
        finalTotalPiasters: qty * 100,
        finalUnitCostPiasters: 100,
      },
    ],
    itemsTotalPiasters: qty * 100,
    discountMode: 'amount',
    discountValue: 0,
    discountPiasters: 0,
    taxEnabled: false,
    taxMode: 'percent',
    taxValue: 0,
    taxPiasters: 0,
    totalPiasters: qty * 100,
    shippingReferencePiasters: 0,
    amountPaidPiasters: 0,
    photoDataUrl: null,
    notes: '',
    status,
    cancelledAt: null,
    cancelReason: '',
    version: 1,
    createdAt: '',
    updatedAt: '',
    history: [],
  });

  const makeCredit = (
    id: string,
    supplierId: string,
    qty: number | null,
    cancelled = false
  ): SupplierCredit => ({
    id,
    ownerId: 'o1',
    supplierId,
    date: '2026-12-02',
    amountPiasters: 0,
    reason: 'مرتجع',
    productId: qty === null ? null : 'pA',
    productNameSnapshot: 'A',
    quantity: qty,
    unitCostPiasters: 100,
    cancelled,
    cancelledAt: null,
    cancelReason: '',
    createdAt: '',
    updatedAt: '',
    history: [],
  });

  const invoices = [
    makeInvoice('i1', 's1', 10),
    makeInvoice('i2', 's1', 5),
    makeInvoice('i3', 's2', 4),
    makeInvoice('i4', 's1', 7, 'cancelled'),
  ];
  const credits = [
    makeCredit('c1', 's1', 3),
    makeCredit('c2', 's1', 2, true),
    makeCredit('c3', 's2', 1),
  ];

  // s1: 15 active bought - 3 active returned = 12 (cancelled invoice and credit ignored)
  assert.equal(calculateReturnableQuantity('pA', 's1', invoices, credits), 12);
  // s2: 4 bought - 1 returned = 3
  assert.equal(calculateReturnableQuantity('pA', 's2', invoices, credits), 3);
  // Editing c1 excludes it: 15 - 0 = 15
  assert.equal(calculateReturnableQuantity('pA', 's1', invoices, credits, 'c1'), 15);
});

test('distributeByValue puts leftover piaster on the largest line', () => {
  // 3 equal lines of 100 each with 100 piasters -> 33, 33, 33 + leftover 1 on index 0 (first largest)
  assert.deepEqual(distributeByValue([10000, 10000, 10000], 100), [34, 33, 33]);
  // Largest line is index 1 (500 vs 250, 250)
  const shares = distributeByValue([25000, 50000, 25000], 101);
  assert.equal(shares.reduce((a, b) => a + b, 0), 101);
  assert.equal(shares[1], 51);
  assert.equal(shares[0], 25);
  assert.equal(shares[2], 25);
});

test('discount and fixed tax split cleanly and never include shipping', () => {
  const calc = calculatePurchaseInvoice({
    items: [
      { id: '1', productId: 'p1', productNameSnapshot: 'SSD', quantity: 2, unitPricePiasters: 100000 },
      { id: '2', productId: 'p2', productNameSnapshot: 'RAM', quantity: 1, unitPricePiasters: 100000 },
    ],
    discountMode: 'amount',
    discountValue: 30000, // 300 EGP discount across 3,000 EGP
    taxEnabled: true,
    taxMode: 'amount',
    taxValue: 13500, // 135 EGP tax on 2,700 taxable base (5%)
    shippingReferencePiasters: 50000, // 500 EGP display only
  });

  assert.equal(calc.itemsTotalPiasters, 300000);
  assert.equal(calc.discountPiasters, 30000);
  assert.equal(calc.taxPiasters, 13500);
  assert.equal(calc.totalPiasters, 283500);
  // Line 1 (2000 value -> 200 discount -> 1800 net -> 90 tax -> 1890 total -> 945 unit)
  assert.equal(calc.lines[0].discountSharePiasters, 20000);
  assert.equal(calc.lines[0].taxSharePiasters, 9000);
  assert.equal(calc.lines[0].finalUnitCostPiasters, 94500);
  // Line 2 (1000 value -> 100 discount -> 900 net -> 45 tax -> 945 total -> 945 unit)
  assert.equal(calc.lines[1].finalUnitCostPiasters, 94500);
});

test('cancelled invoices are excluded from warehouse, averages, owed, and duplicate checks', () => {
  const activeInv: PurchaseInvoice = {
    id: 'i1',
    ownerId: 'o1',
    supplierId: 's1',
    supplierNameSnapshot: 'S1',
    date: '2026-12-01',
    supplierInvoiceNumber: 'INV-55',
    items: [
      {
        id: 'l1',
        productId: 'p1',
        productNameSnapshot: 'GPU',
        quantity: 2,
        unitPricePiasters: 100000,
        lineValuePiasters: 200000,
        discountSharePiasters: 0,
        taxSharePiasters: 0,
        finalTotalPiasters: 200000,
        finalUnitCostPiasters: 100000,
      },
    ],
    itemsTotalPiasters: 200000,
    discountMode: 'amount',
    discountValue: 0,
    discountPiasters: 0,
    taxEnabled: false,
    taxMode: 'percent',
    taxValue: 0,
    taxPiasters: 0,
    totalPiasters: 200000,
    shippingReferencePiasters: 0,
    amountPaidPiasters: 0,
    photoDataUrl: null,
    notes: '',
    status: 'cancelled',
    cancelledAt: '2026-12-02T00:00:00Z',
    cancelReason: 'إلغاء تجريبي',
    version: 1,
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-02T00:00:00Z',
    history: [],
  };

  assert.equal(buildWarehouseSummaries([activeInv], []).length, 0);
  assert.equal(findDuplicateSupplierInvoice([activeInv], 's1', 'INV-55'), null);
  const sup: Supplier = {
    id: 's1',
    ownerId: 'o1',
    name: 'S1',
    phone: '',
    openingBalancePiasters: 10000,
    notes: '',
    archived: false,
    archivedAt: null,
    createdAt: '',
    updatedAt: '',
    history: [],
  };
  assert.equal(calculateSupplierOwedPiasters(sup, [activeInv], []), 10000);
});

test('supplier credits reduce owed balance, warehouse quantity, and average at item final unit cost', () => {
  const sup: Supplier = {
    id: 's1',
    ownerId: 'o1',
    name: 'S1',
    phone: '',
    openingBalancePiasters: 0,
    notes: '',
    archived: false,
    archivedAt: null,
    createdAt: '',
    updatedAt: '',
    history: [],
  };

  const prd: Product = {
    id: 'pA',
    ownerId: 'o1',
    name: 'A',
    brand: '',
    category: '',
    notes: '',
    archived: false,
    archivedAt: null,
    createdAt: '',
    updatedAt: '',
    history: [],
  };

  const inv1: PurchaseInvoice = {
    id: 'i1',
    ownerId: 'o1',
    supplierId: 's1',
    supplierNameSnapshot: 'S1',
    date: '2026-12-01',
    supplierInvoiceNumber: '1',
    items: [
      {
        id: 'l1',
        productId: 'pA',
        productNameSnapshot: 'A',
        quantity: 10,
        unitPricePiasters: 100000,
        lineValuePiasters: 1000000,
        discountSharePiasters: 0,
        taxSharePiasters: 140000,
        finalTotalPiasters: 1140000,
        finalUnitCostPiasters: 114000,
      },
    ],
    itemsTotalPiasters: 1000000,
    discountMode: 'amount',
    discountValue: 0,
    discountPiasters: 0,
    taxEnabled: true,
    taxMode: 'percent',
    taxValue: 14,
    taxPiasters: 140000,
    totalPiasters: 1140000,
    shippingReferencePiasters: 0,
    amountPaidPiasters: 0,
    photoDataUrl: null,
    notes: '',
    status: 'active',
    cancelledAt: null,
    cancelReason: '',
    version: 1,
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    history: [],
  };

  const inv2: PurchaseInvoice = {
    ...inv1,
    id: 'i2',
    date: '2026-12-05',
    supplierInvoiceNumber: '2',
    items: [
      {
        id: 'l2',
        productId: 'pA',
        productNameSnapshot: 'A',
        quantity: 5,
        unitPricePiasters: 119000,
        lineValuePiasters: 595000,
        discountSharePiasters: 0,
        taxSharePiasters: 0,
        finalTotalPiasters: 595000,
        finalUnitCostPiasters: 119000,
      },
    ],
    itemsTotalPiasters: 595000,
    taxEnabled: false,
    taxValue: 0,
    taxPiasters: 0,
    totalPiasters: 595000,
    createdAt: '2026-12-05T10:00:00Z',
    updatedAt: '2026-12-05T10:00:00Z',
  };

  // Return 5 units of A at 1,190 EGP (final unit cost from inv2)
  const credit = {
    id: 'c1',
    ownerId: 'o1',
    supplierId: 's1',
    date: '2026-12-06',
    amountPiasters: 595000,
    reason: 'مرتجع عيب صناعة',
    productId: 'pA',
    productNameSnapshot: 'A',
    quantity: 5,
    unitCostPiasters: 119000,
    cancelled: false,
    cancelledAt: null,
    cancelReason: '',
    createdAt: '2026-12-06T10:00:00Z',
    updatedAt: '2026-12-06T10:00:00Z',
    history: [],
  };

  // Owed = 11,400 + 5,950 - 5,950 = 11,400
  assert.equal(calculateSupplierOwedPiasters(sup, [inv1, inv2], [], [credit]), 1140000);

  // Warehouse: 10 + 5 - 5 = 10, average = 1,140
  const summaries = buildWarehouseSummaries([inv1, inv2], [prd], [credit]);
  assert.equal(summaries[0].totalPurchasedQuantity, 10);
  assert.equal(summaries[0].averageUnitCostPiasters, 114000);

  // Negative balance («ليك عند المورد») when credit exceeds owed
  const bigCredit = { ...credit, id: 'c2', amountPiasters: 2000000, productId: null, quantity: null, unitCostPiasters: null };
  assert.equal(calculateSupplierOwedPiasters(sup, [inv1], [], [bigCredit]), -860000);
});


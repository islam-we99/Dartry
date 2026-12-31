import type {
  CalculatedInvoiceLine,
  InvoiceCalculationInput,
  InvoiceCalculationResult,
  Product,
  ProductPurchaseRecord,
  ProductWarehouseSummary,
  PurchaseInvoice,
  Supplier,
  SupplierCredit,
  SupplierPayment,
} from '../types';
import { normalizeSearchText } from './validation';

/**
 * Distributes an integer piaster total proportionally across line values.
 * Any leftover piaster from integer rounding is added to the largest line.
 */
export function distributeByValue(
  lineValues: number[],
  totalToDistributePiasters: number
): number[] {
  const count = lineValues.length;
  if (count === 0 || totalToDistributePiasters <= 0) {
    return lineValues.map(() => 0);
  }

  const sumValues = lineValues.reduce((acc, v) => acc + v, 0);
  if (sumValues <= 0) {
    const res = lineValues.map(() => 0);
    res[0] = totalToDistributePiasters;
    return res;
  }

  let largestIdx = 0;
  for (let i = 1; i < count; i++) {
    if (lineValues[i] > lineValues[largestIdx]) {
      largestIdx = i;
    }
  }

  const shares = lineValues.map((val) =>
    Math.floor((val * totalToDistributePiasters) / sumValues)
  );
  const distributed = shares.reduce((acc, s) => acc + s, 0);
  const leftover = totalToDistributePiasters - distributed;
  if (leftover !== 0) {
    shares[largestIdx] += leftover;
  }

  return shares;
}

/**
 * Computes exact purchase invoice totals and per-item final unit costs.
 * Rules:
 * - invoice total = items total - discount + tax
 * - discount and tax are split by line item value; leftover piaster goes to largest line
 * - final unit cost = (line value - discount share + tax share) / quantity
 * - shipping is reference-only and NEVER added to totals, balance, or item costs
 */
export function calculatePurchaseInvoice(
  input: InvoiceCalculationInput
): InvoiceCalculationResult {
  const lineValues = input.items.map((item) =>
    Math.round(item.quantity * item.unitPricePiasters)
  );
  const itemsTotalPiasters = lineValues.reduce((acc, v) => acc + v, 0);

  let discountPiasters = 0;
  if (input.discountValue > 0 && itemsTotalPiasters > 0) {
    if (input.discountMode === 'percent') {
      discountPiasters = Math.round((itemsTotalPiasters * input.discountValue) / 100);
    } else {
      discountPiasters = Math.round(input.discountValue);
    }
  }
  if (discountPiasters > itemsTotalPiasters) {
    discountPiasters = itemsTotalPiasters;
  }

  const taxableBase = Math.max(0, itemsTotalPiasters - discountPiasters);

  let taxPiasters = 0;
  if (input.taxEnabled && input.taxValue > 0 && taxableBase > 0) {
    if (input.taxMode === 'percent') {
      taxPiasters = Math.round((taxableBase * input.taxValue) / 100);
    } else {
      taxPiasters = Math.round(input.taxValue);
    }
  }

  const totalPiasters = taxableBase + taxPiasters;

  const discountShares = distributeByValue(lineValues, discountPiasters);
  const netLineValues = lineValues.map((v, i) => Math.max(0, v - discountShares[i]));
  const taxShares = distributeByValue(netLineValues, taxPiasters);

  const lines: CalculatedInvoiceLine[] = input.items.map((item, i) => {
    const lineValuePiasters = lineValues[i];
    const discountSharePiasters = discountShares[i];
    const taxSharePiasters = taxShares[i];
    const finalTotalPiasters =
      lineValuePiasters - discountSharePiasters + taxSharePiasters;
    const finalUnitCostPiasters =
      item.quantity > 0 ? Math.round(finalTotalPiasters / item.quantity) : 0;

    return {
      ...item,
      lineValuePiasters,
      discountSharePiasters,
      taxSharePiasters,
      finalTotalPiasters,
      finalUnitCostPiasters,
    };
  });

  return {
    lines,
    itemsTotalPiasters,
    discountPiasters,
    taxPiasters,
    totalPiasters,
    // Kept untouched as a display-only reference number
    shippingReferencePiasters: Math.max(0, Math.round(input.shippingReferencePiasters)),
  };
}

/**
 * Checks whether an active invoice from the same supplier already uses this invoice number.
 */
export function findDuplicateSupplierInvoice(
  invoices: PurchaseInvoice[],
  supplierId: string,
  supplierInvoiceNumber: string,
  excludeInvoiceId?: string
): PurchaseInvoice | null {
  const normNumber = normalizeSearchText(supplierInvoiceNumber);
  if (!supplierId || !normNumber) {
    return null;
  }

  for (const inv of invoices) {
    if (inv.status === 'cancelled') continue;
    if (excludeInvoiceId && inv.id === excludeInvoiceId) continue;
    if (inv.supplierId !== supplierId) continue;
    if (normalizeSearchText(inv.supplierInvoiceNumber) === normNumber) {
      return inv;
    }
  }
  return null;
}

/**
 * Builds warehouse and average purchase price summaries from active (non-cancelled) invoices.
 * Average price = sum(finalTotalPiasters) / sum(quantity), rounded to nearest integer piaster.
 */
export function buildWarehouseSummaries(
  invoices: PurchaseInvoice[],
  products: Product[],
  credits: SupplierCredit[] = []
): ProductWarehouseSummary[] {
  const productById = new Map(products.map((p) => [p.id, p]));
  const map = new Map<string, ProductPurchaseRecord[]>();

  for (const inv of invoices) {
    if (inv.status === 'cancelled') continue;
    for (const line of inv.items) {
      if (line.quantity <= 0) continue;
      const list = map.get(line.productId) ?? [];
      list.push({
        entryType: 'purchase',
        invoiceId: inv.id,
        invoiceDate: inv.date,
        invoiceCreatedAt: inv.createdAt,
        supplierId: inv.supplierId,
        supplierName: inv.supplierNameSnapshot,
        supplierInvoiceNumber: inv.supplierInvoiceNumber,
        quantity: line.quantity,
        unitPricePiasters: line.unitPricePiasters,
        discountSharePiasters: line.discountSharePiasters,
        taxSharePiasters: line.taxSharePiasters,
        finalUnitCostPiasters: line.finalUnitCostPiasters,
        finalTotalPiasters: line.finalTotalPiasters,
      });
      map.set(line.productId, list);
    }
  }

  for (const credit of credits) {
    if (credit.cancelled) continue;
    if (!credit.productId || !credit.quantity || credit.quantity <= 0) continue;
    const unitCost = credit.unitCostPiasters ?? Math.round(credit.amountPiasters / credit.quantity);
    const totalReduction = Math.round(credit.quantity * unitCost);
    const list = map.get(credit.productId) ?? [];
    list.push({
      entryType: 'return',
      invoiceId: '',
      creditId: credit.id,
      invoiceDate: credit.date,
      invoiceCreatedAt: credit.createdAt,
      supplierId: credit.supplierId,
      supplierName: '',
      supplierInvoiceNumber: '',
      quantity: -credit.quantity,
      unitPricePiasters: unitCost,
      discountSharePiasters: 0,
      taxSharePiasters: 0,
      finalUnitCostPiasters: unitCost,
      finalTotalPiasters: -totalReduction,
      reason: credit.reason,
    });
    map.set(credit.productId, list);
  }

  const summaries: ProductWarehouseSummary[] = [];

  for (const [productId, records] of map.entries()) {
    // Sort newest first by date, then creation timestamp
    records.sort((a, b) => {
      const dateCmp = b.invoiceDate.localeCompare(a.invoiceDate);
      if (dateCmp !== 0) return dateCmp;
      return b.invoiceCreatedAt.localeCompare(a.invoiceCreatedAt);
    });

    const purchaseRecords = records.filter((r) => r.entryType !== 'return');
    const totalPurchasedQuantity = records.reduce((acc, r) => acc + r.quantity, 0);
    const totalFinalCostPiasters = records.reduce((acc, r) => acc + r.finalTotalPiasters, 0);
    const averageUnitCostPiasters =
      totalPurchasedQuantity > 0
        ? Math.max(0, Math.round(totalFinalCostPiasters / totalPurchasedQuantity))
        : 0;

    const product = productById.get(productId);
    const latestPurchase = purchaseRecords[0] ?? records[0];

    // If a product only has return entries with no purchases, skip or keep cleanly
    if (purchaseRecords.length === 0 && totalPurchasedQuantity <= 0) {
      continue;
    }

    summaries.push({
      productId,
      productName:
        product?.name ??
        invoices
          .flatMap((inv) => inv.items)
          .find((it) => it.productId === productId)?.productNameSnapshot ??
        credits.find((c) => c.productId === productId)?.productNameSnapshot ??
        '',
      brand: product?.brand ?? '',
      category: product?.category ?? '',
      totalPurchasedQuantity,
      totalFinalCostPiasters,
      averageUnitCostPiasters,
      lastUnitCostPiasters: latestPurchase.finalUnitCostPiasters,
      lastPurchaseDate: latestPurchase.invoiceDate,
      purchaseCount: purchaseRecords.length,
      history: records,
    });
  }

  summaries.sort((a, b) => {
    const cmp = b.lastPurchaseDate.localeCompare(a.lastPurchaseDate);
    if (cmp !== 0) return cmp;
    return a.productName.localeCompare(b.productName, 'ar');
  });

  return summaries;
}

/**
 * Quantity of a product that can still be returned to a supplier:
 * active purchased quantity from that supplier minus active returns already
 * recorded for the same supplier and product. Returns to other suppliers do
 * not reduce this number. Pass `excludeCreditId` when editing a credit so the
 * credit being edited does not count against itself.
 */
export function calculateReturnableQuantity(
  productId: string,
  supplierId: string,
  invoices: PurchaseInvoice[],
  credits: SupplierCredit[],
  excludeCreditId?: string
): number {
  let purchased = 0;
  for (const inv of invoices) {
    if (inv.status !== 'active' || inv.supplierId !== supplierId) continue;
    for (const line of inv.items) {
      if (line.productId === productId && line.quantity > 0) {
        purchased += line.quantity;
      }
    }
  }

  let returned = 0;
  for (const c of credits) {
    if (c.cancelled) continue;
    if (c.supplierId !== supplierId || c.productId !== productId) continue;
    if (excludeCreditId && c.id === excludeCreditId) continue;
    if (c.quantity && c.quantity > 0) {
      returned += c.quantity;
    }
  }

  return Math.max(0, purchased - returned);
}

/**
 * Calculates amount owed to a supplier (positive = you owe supplier, negative = «ليك عند المورد»).
 * Formula: opening balance + active invoice totals - active payments - active supplier credits.
 * Shipping is NEVER included.
 */
export function calculateSupplierOwedPiasters(
  supplier: Supplier,
  invoices: PurchaseInvoice[],
  payments: SupplierPayment[],
  credits: SupplierCredit[] = []
): number {
  const activeInvoicesTotal = invoices
    .filter((inv) => inv.supplierId === supplier.id && inv.status === 'active')
    .reduce((acc, inv) => acc + inv.totalPiasters, 0);

  const activePaymentsTotal = payments
    .filter((pay) => pay.supplierId === supplier.id && !pay.cancelled)
    .reduce((acc, pay) => acc + pay.amountPiasters, 0);

  const activeCreditsTotal = credits
    .filter((c) => c.supplierId === supplier.id && !c.cancelled)
    .reduce((acc, c) => acc + c.amountPiasters, 0);

  return (
    supplier.openingBalancePiasters +
    activeInvoicesTotal -
    activePaymentsTotal -
    activeCreditsTotal
  );
}

export function calculateTotalSuppliersBalance(
  suppliers: Supplier[],
  invoices: PurchaseInvoice[],
  payments: SupplierPayment[],
  credits: SupplierCredit[] = []
): { totalOwedToSuppliersPiasters: number; totalCreditWithSuppliersPiasters: number; netPiasters: number } {
  let totalOwedToSuppliersPiasters = 0;
  let totalCreditWithSuppliersPiasters = 0;

  for (const sup of suppliers) {
    const bal = calculateSupplierOwedPiasters(sup, invoices, payments, credits);
    if (bal > 0) {
      totalOwedToSuppliersPiasters += bal;
    } else if (bal < 0) {
      totalCreditWithSuppliersPiasters += Math.abs(bal);
    }
  }

  return {
    totalOwedToSuppliersPiasters,
    totalCreditWithSuppliersPiasters,
    netPiasters: totalOwedToSuppliersPiasters - totalCreditWithSuppliersPiasters,
  };
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatIsoDateDisplay(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return ymd;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

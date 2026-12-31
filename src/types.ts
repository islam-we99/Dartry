export interface OwnerProfile {
  id: string;
  name: string;
  businessName: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface SessionState {
  ownerId: string;
  loggedInAt: string;
}

export interface SupplierVersion {
  name: string;
  phone: string;
  openingBalancePiasters: number;
  notes: string;
  savedAt: string;
}

export interface Supplier {
  id: string;
  ownerId: string;
  name: string;
  phone: string;
  openingBalancePiasters: number;
  notes: string;
  archived: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  history: SupplierVersion[];
}

export interface ProductVersion {
  name: string;
  category: string;
  brand: string;
  notes: string;
  savedAt: string;
}

export type SalePriceMode = 'fixed' | 'percent';

export interface Product {
  id: string;
  ownerId: string;
  name: string;
  category: string;
  brand: string;
  notes: string;
  /** How the trader defines the selling price: a fixed amount or a markup % over cost. */
  salePriceMode?: SalePriceMode;
  /** Fixed selling price in piasters (used when salePriceMode === 'fixed'). */
  salePricePiasters?: number | null;
  /** Markup percentage over average purchase cost, e.g. 20 means +20%. */
  salePricePercent?: number | null;
  archived: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  history: ProductVersion[];
}

export type AppTab =
  | 'home'
  | 'purchases'
  | 'warehouse'
  | 'suppliers'
  | 'more';

export type MoreSubView =
  | 'menu'
  | 'products'
  | 'averages'
  | 'export'
  | 'settings';

export type StorageErrorKind = 'quota' | 'corrupted' | 'unavailable' | 'unknown';

export interface StorageResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  errorKind?: StorageErrorKind;
}

export type AdjustmentMode = 'amount' | 'percent';

export interface InvoiceLineInput {
  id: string;
  productId: string;
  productNameSnapshot: string;
  quantity: number;
  unitPricePiasters: number;
}

export interface CalculatedInvoiceLine extends InvoiceLineInput {
  lineValuePiasters: number;
  discountSharePiasters: number;
  taxSharePiasters: number;
  finalTotalPiasters: number;
  finalUnitCostPiasters: number;
}

export interface InvoiceCalculationInput {
  items: InvoiceLineInput[];
  discountMode: AdjustmentMode;
  discountValue: number; // percent (e.g. 5 or 10.5) if mode==='percent', or integer piasters if mode==='amount'
  taxEnabled: boolean;
  taxMode: AdjustmentMode;
  taxValue: number; // percent (e.g. 14) if mode==='percent', or integer piasters if mode==='amount'
  shippingReferencePiasters: number;
}

export interface InvoiceCalculationResult {
  lines: CalculatedInvoiceLine[];
  itemsTotalPiasters: number;
  discountPiasters: number;
  taxPiasters: number;
  totalPiasters: number;
  shippingReferencePiasters: number;
}

export type InvoiceStatus = 'active' | 'cancelled';

export interface PurchaseInvoiceVersion {
  supplierId: string;
  supplierNameSnapshot: string;
  date: string;
  supplierInvoiceNumber: string;
  items: CalculatedInvoiceLine[];
  itemsTotalPiasters: number;
  discountMode: AdjustmentMode;
  discountValue: number;
  discountPiasters: number;
  taxEnabled: boolean;
  taxMode: AdjustmentMode;
  taxValue: number;
  taxPiasters: number;
  totalPiasters: number;
  shippingReferencePiasters: number;
  amountPaidPiasters: number;
  notes: string;
  savedAt: string;
}

export interface PurchaseInvoice {
  id: string;
  ownerId: string;
  supplierId: string;
  supplierNameSnapshot: string;
  date: string; // YYYY-MM-DD
  supplierInvoiceNumber: string;
  items: CalculatedInvoiceLine[];
  itemsTotalPiasters: number;
  discountMode: AdjustmentMode;
  discountValue: number;
  discountPiasters: number;
  taxEnabled: boolean;
  taxMode: AdjustmentMode;
  taxValue: number;
  taxPiasters: number;
  totalPiasters: number;
  /** Reference only. NEVER added to total, balance, or item costs. */
  shippingReferencePiasters: number;
  /** Recorded as a linked SupplierPayment entry with source: 'invoice'. */
  amountPaidPiasters: number;
  photoDataUrl: string | null;
  notes: string;
  status: InvoiceStatus;
  cancelledAt: string | null;
  cancelReason: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  history: PurchaseInvoiceVersion[];
}

export interface PaymentVersion {
  supplierId: string;
  date: string;
  amountPiasters: number;
  notes: string;
  savedAt: string;
}

export interface SupplierPayment {
  id: string;
  ownerId: string;
  supplierId: string;
  date: string; // YYYY-MM-DD
  amountPiasters: number;
  source: 'invoice' | 'manual';
  invoiceId: string | null;
  notes: string;
  cancelled: boolean;
  cancelledAt?: string | null;
  cancelReason?: string;
  createdAt: string;
  updatedAt: string;
  history?: PaymentVersion[];
}

export interface SupplierCreditVersion {
  supplierId: string;
  date: string;
  amountPiasters: number;
  reason: string;
  productId: string | null;
  productNameSnapshot: string;
  quantity: number | null;
  unitCostPiasters: number | null;
  savedAt: string;
}

export interface SupplierCredit {
  id: string;
  ownerId: string;
  supplierId: string;
  date: string; // YYYY-MM-DD
  amountPiasters: number;
  reason: string;
  /** Optional returned item that also reduces المخزن and average price at its final unit cost */
  productId: string | null;
  productNameSnapshot: string;
  quantity: number | null;
  unitCostPiasters: number | null;
  cancelled: boolean;
  cancelledAt: string | null;
  cancelReason: string;
  createdAt: string;
  updatedAt: string;
  history: SupplierCreditVersion[];
}

export interface InvoiceDraftItem {
  id: string;
  productId: string;
  quantityText: string;
  unitPriceText: string;
}

export interface InvoiceDraft {
  supplierId: string;
  date: string;
  items: InvoiceDraftItem[];
  /**
   * True once the user has advanced from step 1 (supplier & date) into
   * step 2 (items). Drafts that only contain step-1 data are not considered
   * resumable pending invoices. Optional for backwards compatibility with
   * drafts saved by older versions.
   */
  reachedStep2?: boolean;
  discountMode: AdjustmentMode;
  discountText: string;
  taxEnabled: boolean;
  taxMode: AdjustmentMode;
  taxText: string;
  shippingText: string;
  amountPaidText: string;
  supplierInvoiceNumber: string;
  photoDataUrl: string | null;
  notes: string;
  showExtra: boolean;
  updatedAt: string;
}

export interface ProductPurchaseRecord {
  entryType?: 'purchase' | 'return';
  invoiceId: string;
  creditId?: string;
  invoiceDate: string;
  invoiceCreatedAt: string;
  supplierId: string;
  supplierName: string;
  supplierInvoiceNumber: string;
  quantity: number;
  unitPricePiasters: number;
  discountSharePiasters: number;
  taxSharePiasters: number;
  finalUnitCostPiasters: number;
  finalTotalPiasters: number;
  reason?: string;
}

export interface ProductWarehouseSummary {
  productId: string;
  productName: string;
  brand: string;
  category: string;
  totalPurchasedQuantity: number;
  totalFinalCostPiasters: number;
  averageUnitCostPiasters: number;
  lastUnitCostPiasters: number;
  lastPurchaseDate: string;
  purchaseCount: number;
  history: ProductPurchaseRecord[];
}


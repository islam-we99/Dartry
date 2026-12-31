import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AppTab,
  InvoiceDraft,
  MoreSubView,
  OwnerProfile,
  Product,
  PurchaseInvoice,
  Supplier,
  SupplierCredit,
  SupplierPayment,
} from './types';
import { clearSession, loadOwnerProfile, loadSession } from './auth/localAuth';
import {
  addInvoice,
  addManualPayment,
  addProduct,
  addProductWithCreated,
  addSupplier,
  addSupplierCredit,
  addSupplierWithCreated,
  cancelInvoice,
  cancelPayment,
  cancelSupplierCredit,
  clearInvoiceDraft,
  deleteArchivedProduct,
  deleteArchivedSupplier,
  deleteCancelledCredit,
  deleteCancelledInvoice,
  deleteCancelledPayment,
  isResumableInvoiceDraft,
  loadCredits,
  loadInvoiceDraft,
  loadInvoices,
  loadPayments,
  loadProducts,
  loadSuppliers,
  saveInvoiceDraft,
  setProductArchived,
  setProductSalePrice,
  setSupplierArchived,
  updateInvoice,
  updatePayment,
  updateProduct,
  updateSupplier,
  updateSupplierCredit,
  type ProductSalePriceInput,
  type SaveInvoicePayload,
} from './db/storage';
import { AuthScreen } from './components/AuthScreen';
import { AppShell } from './components/AppShell';
import { HomeView } from './components/HomeView';
import { SuppliersView } from './components/SuppliersView';
import { SupplierAccountView } from './components/SupplierAccountView';
import { ProductsView } from './components/ProductsView';
import { MoreView } from './components/MoreView';
import { SettingsView } from './components/SettingsView';
import { PurchasesView } from './components/PurchasesView';
import { InvoiceWizard } from './components/InvoiceWizard';
import { InvoiceDetailsView } from './components/InvoiceDetailsView';
import { WarehouseView } from './components/WarehouseView';
import { ProductDetailView } from './components/ProductDetailView';
import { AveragePricesView } from './components/AveragePricesView';
import { ExportView } from './components/ExportView';
import { PaymentModal } from './components/PaymentModal';
import { CreditModal } from './components/CreditModal';
import { ToastHost, type ToastData, type ToastKind } from './components/Toast';

type InvoiceScreenMode = 'list' | 'wizard' | 'details';
type ReturnOrigin = 'home' | 'purchases' | 'warehouse' | 'supplier';

export default function App() {
  const [owner, setOwner] = useState<OwnerProfile | null>(null);
  const [existingOwner, setExistingOwner] = useState<OwnerProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [moreSubView, setMoreSubView] = useState<MoreSubView>('menu');

  const [invoiceMode, setInvoiceMode] = useState<InvoiceScreenMode>('list');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [wizardDefaultSupplierId, setWizardDefaultSupplierId] = useState<string | undefined>(undefined);
  const [detailsReturnOrigin, setDetailsReturnOrigin] = useState<ReturnOrigin>('purchases');
  const [averagesReturnTab, setAveragesReturnTab] = useState<'more' | 'warehouse'>('more');

  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [wizardResetKey, setWizardResetKey] = useState(0);
  const [toast, setToast] = useState<ToastData | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((message: string, kind: ToastKind = 'success') => {
    setToast({ id: Date.now(), message, kind });
    if (toastTimer.current !== null) {
      window.clearTimeout(toastTimer.current);
    }
    toastTimer.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const [paymentModal, setPaymentModal] = useState<{
    open: boolean;
    defaultSupplierId?: string;
    lockSupplier?: boolean;
    editing: SupplierPayment | null;
  }>({ open: false, editing: null });

  const [creditModal, setCreditModal] = useState<{
    open: boolean;
    defaultSupplierId?: string;
    lockSupplier?: boolean;
    editing: SupplierCredit | null;
  }>({ open: false, editing: null });

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [invoices, setInvoices] = useState<PurchaseInvoice[]>([]);
  const [payments, setPayments] = useState<SupplierPayment[]>([]);
  const [credits, setCredits] = useState<SupplierCredit[]>([]);
  const [draft, setDraft] = useState<InvoiceDraft | null>(null);

  const [suppliersError, setSuppliersError] = useState<string | null>(null);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [invoicesError, setInvoicesError] = useState<string | null>(null);

  useEffect(() => {
    const profileRes = loadOwnerProfile();
    if (!profileRes.ok) {
      setAuthError(profileRes.error ?? 'حصلت مشكلة في قراءة بيانات الحساب.');
      setReady(true);
      return;
    }

    const storedOwner = profileRes.data ?? null;
    setExistingOwner(storedOwner);

    if (storedOwner) {
      const session = loadSession();
      if (session && session.ownerId === storedOwner.id) {
        setOwner(storedOwner);
      }
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!owner) {
      setSuppliers([]);
      setProducts([]);
      setInvoices([]);
      setPayments([]);
      setCredits([]);
      setDraft(null);
      return;
    }

    const supRes = loadSuppliers(owner.id);
    if (supRes.ok && supRes.data) {
      setSuppliers(supRes.data);
      setSuppliersError(null);
    } else {
      setSuppliersError(supRes.error ?? 'مقدرناش نقرأ الموردين.');
    }

    const prdRes = loadProducts(owner.id);
    if (prdRes.ok && prdRes.data) {
      setProducts(prdRes.data);
      setProductsError(null);
    } else {
      setProductsError(prdRes.error ?? 'مقدرناش نقرأ الأصناف.');
    }

    const invRes = loadInvoices(owner.id);
    if (invRes.ok && invRes.data) {
      setInvoices(invRes.data);
      setInvoicesError(null);
    } else {
      setInvoicesError(invRes.error ?? 'مقدرناش نقرأ فواتير الشراء.');
    }

    const payRes = loadPayments(owner.id);
    if (payRes.ok && payRes.data) {
      setPayments(payRes.data);
    }

    const crdRes = loadCredits(owner.id);
    if (crdRes.ok && crdRes.data) {
      setCredits(crdRes.data);
    }

    const storedDraft = loadInvoiceDraft(owner.id);
    if (storedDraft && !isResumableInvoiceDraft(storedDraft)) {
      // Old drafts autosaved during step 1 only are not pending invoices.
      clearInvoiceDraft(owner.id);
      setDraft(null);
    } else {
      setDraft(storedDraft);
    }
  }, [owner]);

  // Only drafts that reached step 2 should surface the "complete invoice" UI.
  const resumableDraft = isResumableInvoiceDraft(draft) ? draft : null;

  function handleSelectTab(tab: AppTab) {
    setActiveTab(tab);
    if (tab === 'more') {
      setMoreSubView('menu');
    }
    if (tab === 'purchases') {
      setInvoiceMode('list');
      setEditingInvoiceId(null);
      setWizardDefaultSupplierId(undefined);
    }
    if (tab === 'suppliers') {
      setSelectedSupplierId(null);
    }
    if (tab === 'warehouse') {
      setSelectedProductId(null);
    }
  }

  // Open the focused product card (used by global search and product lists).
  function openProductDetail(productId: string) {
    setSelectedProductId(productId);
    setActiveTab('warehouse');
  }

  // Deep links from the shell's "More" dropdown / drawer.
  function handleNavigateMore(sub: MoreSubView) {
    setActiveTab('more');
    if (sub === 'averages') {
      handleOpenAverages('more');
    } else {
      setMoreSubView(sub);
    }
  }

  function openInvoiceFromChrome(invoiceId: string) {
    const origin: ReturnOrigin =
      activeTab === 'suppliers'
        ? 'supplier'
        : activeTab === 'warehouse'
          ? 'warehouse'
          : activeTab === 'home'
            ? 'home'
            : 'purchases';
    handleOpenInvoiceDetails(invoiceId, origin);
  }

  function handleOpenNewInvoice(supplierId?: string) {
    setActiveTab('purchases');
    setEditingInvoiceId(null);
    setSelectedInvoiceId(null);
    setWizardDefaultSupplierId(supplierId);
    setInvoiceMode('wizard');
  }

  function handleOpenInvoiceDetails(invoiceId: string, from: ReturnOrigin) {
    setDetailsReturnOrigin(from);
    setSelectedInvoiceId(invoiceId);
    setEditingInvoiceId(null);
    setActiveTab('purchases');
    setInvoiceMode('details');
  }

  function handleOpenAverages(from: 'more' | 'warehouse') {
    setAveragesReturnTab(from);
    setActiveTab('more');
    setMoreSubView('averages');
  }

  function handleAuthenticated(profile: OwnerProfile) {
    setExistingOwner(profile);
    setOwner(profile);
    setAuthError(null);
    setActiveTab('home');
    setMoreSubView('menu');
    setInvoiceMode('list');
    setSelectedSupplierId(null);
  }

  function handleSignOut() {
    clearSession();
    setOwner(null);
  }

  // Suppliers
  function handleAddSupplier(input: {
    name: string;
    phone: string;
    openingBalancePiasters: number;
    notes: string;
  }): string | null {
    if (!owner) return 'لازم تسجل الدخول الأول.';
    const res = addSupplier(owner.id, input);
    if (!res.ok || !res.data) return res.error ?? 'مقدرناش نحفظ المورد.';
    setSuppliers(res.data);
    setSuppliersError(null);
    return null;
  }

  function handleQuickAddSupplier(input: {
    name: string;
    phone: string;
    openingBalancePiasters: number;
    notes: string;
  }): { error: string | null; created?: Supplier } {
    if (!owner) return { error: 'لازم تسجل الدخول الأول.' };
    const res = addSupplierWithCreated(owner.id, input);
    if (!res.ok || !res.data) return { error: res.error ?? 'مقدرناش نحفظ المورد.' };
    setSuppliers(res.data.list);
    setSuppliersError(null);
    return { error: null, created: res.data.created };
  }

  function handleUpdateSupplier(
    id: string,
    input: {
      name: string;
      phone: string;
      openingBalancePiasters: number;
      notes: string;
    }
  ): string | null {
    if (!owner) return 'لازم تسجل الدخول الأول.';
    const res = updateSupplier(owner.id, id, input);
    if (!res.ok || !res.data) return res.error ?? 'مقدرناش نعدل بيانات المورد.';
    setSuppliers(res.data);
    setSuppliersError(null);
    return null;
  }

  function handleSetSupplierArchived(id: string, archived: boolean): string | null {
    if (!owner) return 'لازم تسجل الدخول الأول.';
    const res = setSupplierArchived(owner.id, id, archived);
    if (!res.ok || !res.data) return res.error ?? 'مقدرناش نغير حالة المورد.';
    setSuppliers(res.data);
    setSuppliersError(null);
    return null;
  }

  function handleDeleteSupplier(id: string): string | null {
    if (!owner) return 'لازم تسجل الدخول الأول.';
    const res = deleteArchivedSupplier(owner.id, id);
    if (!res.ok || !res.data) return res.error ?? 'مقدرناش نحذف المورد.';
    setSuppliers(res.data);
    setSuppliersError(null);
    showToast('تم حذف المورد نهائياً');
    return null;
  }

  // Products
  function handleAddProduct(input: {
    name: string;
    category: string;
    brand: string;
    notes: string;
  }): string | null {
    if (!owner) return 'لازم تسجل الدخول الأول.';
    const res = addProduct(owner.id, input);
    if (!res.ok || !res.data) return res.error ?? 'مقدرناش نحفظ الصنف.';
    setProducts(res.data);
    setProductsError(null);
    return null;
  }

  function handleQuickAddProduct(input: {
    name: string;
    category: string;
    brand: string;
    notes: string;
  }): { error: string | null; created?: Product } {
    if (!owner) return { error: 'لازم تسجل الدخول الأول.' };
    const res = addProductWithCreated(owner.id, input);
    if (!res.ok || !res.data) return { error: res.error ?? 'مقدرناش نحفظ الصنف.' };
    setProducts(res.data.list);
    setProductsError(null);
    return { error: null, created: res.data.created };
  }

  function handleUpdateProduct(
    id: string,
    input: {
      name: string;
      category: string;
      brand: string;
      notes: string;
    }
  ): string | null {
    if (!owner) return 'لازم تسجل الدخول الأول.';
    const res = updateProduct(owner.id, id, input);
    if (!res.ok || !res.data) return res.error ?? 'مقدرناش نعدل بيانات الصنف.';
    setProducts(res.data);
    setProductsError(null);
    return null;
  }

  function handleSetProductArchived(id: string, archived: boolean): string | null {
    if (!owner) return 'لازم تسجل الدخول الأول.';
    const res = setProductArchived(owner.id, id, archived);
    if (!res.ok || !res.data) return res.error ?? 'مقدرناش نغير حالة الصنف.';
    setProducts(res.data);
    setProductsError(null);
    return null;
  }

  function handleDeleteProduct(id: string): string | null {
    if (!owner) return 'لازم تسجل الدخول الأول.';
    const res = deleteArchivedProduct(owner.id, id);
    if (!res.ok || !res.data) return res.error ?? 'مقدرناش نحذف الصنف.';
    setProducts(res.data);
    setProductsError(null);
    if (selectedProductId === id) setSelectedProductId(null);
    showToast('تم حذف الصنف نهائياً');
    return null;
  }

  function handleSetProductSalePrice(
    productId: string,
    pricing: ProductSalePriceInput
  ): string | null {
    if (!owner) return 'لازم تسجل الدخول الأول.';
    const res = setProductSalePrice(owner.id, productId, pricing);
    if (!res.ok || !res.data) return res.error ?? 'مقدرناش نحفظ سعر البيع.';
    setProducts(res.data);
    setProductsError(null);
    return null;
  }

  // Invoice Draft
  const handleSaveDraft = useCallback(
    (nextDraft: InvoiceDraft) => {
      if (!owner) return;
      saveInvoiceDraft(owner.id, nextDraft);
      setDraft(nextDraft);
    },
    [owner]
  );

  const handleClearDraft = useCallback(() => {
    if (!owner) return;
    clearInvoiceDraft(owner.id);
    setDraft(null);
  }, [owner]);

  // Invoices
  function handleSaveInvoice(
    payload: SaveInvoicePayload,
    editingId: string | null
  ): string | null {
    if (!owner) return 'لازم تسجل الدخول الأول.';

    if (editingId) {
      const res = updateInvoice(owner.id, editingId, payload);
      if (!res.ok || !res.data) {
        showToast(res.error ?? 'مقدرناش نحفظ تعديل الفاتورة.', 'error');
        return res.error ?? 'مقدرناش نحفظ تعديل الفاتورة.';
      }
      setInvoices(res.data.invoices);
      setPayments(res.data.payments);
      setInvoicesError(null);
      setEditingInvoiceId(null);
      setWizardDefaultSupplierId(undefined);
      setSelectedInvoiceId(res.data.updated.id);
      setInvoiceMode('details');
      showToast('تم حفظ تعديلات الفاتورة بنجاح');
      return null;
    }

    const res = addInvoice(owner.id, payload);
    if (!res.ok || !res.data) {
      showToast(res.error ?? 'مقدرناش نحفظ الفاتورة.', 'error');
      return res.error ?? 'مقدرناش نحفظ الفاتورة.';
    }

    // A saved invoice must never linger as an autosaved draft.
    clearInvoiceDraft(owner.id);
    setDraft(null);
    setInvoices(res.data.invoices);
    setPayments(res.data.payments);
    setInvoicesError(null);

    // Confirm success, then reset the wizard to a fresh invoice so the user
    // can immediately record the next one (instead of opening the details).
    setWizardDefaultSupplierId(undefined);
    setEditingInvoiceId(null);
    setSelectedInvoiceId(null);
    setInvoiceMode('wizard');
    setWizardResetKey((k) => k + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast('تم حفظ الفاتورة بنجاح');
    return null;
  }

  function handleCancelInvoice(invoiceId: string, reason: string): string | null {
    if (!owner) return 'لازم تسجل الدخول الأول.';
    const res = cancelInvoice(owner.id, invoiceId, reason);
    if (!res.ok || !res.data) {
      return res.error ?? 'مقدرناش نلغي الفاتورة.';
    }
    setInvoices(res.data.invoices);
    setPayments(res.data.payments);
    setInvoicesError(null);
    return null;
  }

  function handleDeleteInvoice(invoiceId: string): string | null {
    if (!owner) return 'لازم تسجل الدخول الأول.';
    const res = deleteCancelledInvoice(owner.id, invoiceId);
    if (!res.ok || !res.data) {
      return res.error ?? 'مقدرناش نحذف الفاتورة.';
    }
    setInvoices(res.data.invoices);
    setPayments(res.data.payments);
    setInvoicesError(null);
    setSelectedInvoiceId(null);
    setInvoiceMode('list');
    showToast('تم حذف الفاتورة نهائياً');
    return null;
  }

  // Payments
  function handleSavePayment(
    payload: {
      supplierId: string;
      date: string;
      amountPiasters: number;
      notes: string;
    },
    editingId: string | null
  ): string | null {
    if (!owner) return 'لازم تسجل الدخول الأول.';
    const res = editingId
      ? updatePayment(owner.id, editingId, payload)
      : addManualPayment(owner.id, payload);
    if (!res.ok || !res.data) {
      return res.error ?? 'مقدرناش نحفظ الدفعة.';
    }
    setPayments(res.data);
    return null;
  }

  function handleCancelPayment(paymentId: string, reason: string): string | null {
    if (!owner) return 'لازم تسجل الدخول الأول.';
    const res = cancelPayment(owner.id, paymentId, reason);
    if (!res.ok || !res.data) {
      return res.error ?? 'مقدرناش نلغي الدفعة.';
    }
    setPayments(res.data);
    return null;
  }

  function handleDeletePayment(paymentId: string): string | null {
    if (!owner) return 'لازم تسجل الدخول الأول.';
    const res = deleteCancelledPayment(owner.id, paymentId);
    if (!res.ok || !res.data) return res.error ?? 'مقدرناش نحذف الدفعة.';
    setPayments(res.data);
    showToast('تم حذف الدفعة نهائياً');
    return null;
  }

  // Supplier Credits / Returns
  function handleSaveCredit(
    payload: {
      supplierId: string;
      date: string;
      amountPiasters: number;
      reason: string;
      productId: string | null;
      productNameSnapshot: string;
      quantity: number | null;
      unitCostPiasters: number | null;
    },
    editingId: string | null
  ): string | null {
    if (!owner) return 'لازم تسجل الدخول الأول.';
    const res = editingId
      ? updateSupplierCredit(owner.id, editingId, payload)
      : addSupplierCredit(owner.id, payload);
    if (!res.ok || !res.data) {
      return res.error ?? 'مقدرناش نحفظ الخصم.';
    }
    setCredits(res.data);
    return null;
  }

  function handleCancelCredit(creditId: string, reason: string): string | null {
    if (!owner) return 'لازم تسجل الدخول الأول.';
    const res = cancelSupplierCredit(owner.id, creditId, reason);
    if (!res.ok || !res.data) {
      return res.error ?? 'مقدرناش نلغي الخصم.';
    }
    setCredits(res.data);
    return null;
  }

  function handleDeleteCredit(creditId: string): string | null {
    if (!owner) return 'لازم تسجل الدخول الأول.';
    const res = deleteCancelledCredit(owner.id, creditId);
    if (!res.ok || !res.data) return res.error ?? 'مقدرناش نحذف الخصم.';
    setCredits(res.data);
    showToast('تم حذف الخصم نهائياً');
    return null;
  }

  if (!ready) {
    return (
      <div className="min-h-dvh bg-[#F6F8FB] flex items-center justify-center text-base text-[#64748B]">
        جاري التحميل...
      </div>
    );
  }

  if (!owner) {
    return (
      <AuthScreen
        existingOwner={existingOwner}
        storageError={authError}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const activeProductsCount = products.filter((p) => !p.archived).length;

  const editingInvoice = editingInvoiceId
    ? invoices.find((inv) => inv.id === editingInvoiceId) ?? null
    : null;

  const selectedInvoice = selectedInvoiceId
    ? invoices.find((inv) => inv.id === selectedInvoiceId) ?? null
    : null;

  const selectedSupplier = selectedSupplierId
    ? suppliers.find((s) => s.id === selectedSupplierId) ?? null
    : null;

  const selectedProduct = selectedProductId
    ? products.find((p) => p.id === selectedProductId) ?? null
    : null;

  function getPageTitle(): string {
    if (activeTab === 'home') return 'الرئيسية';
    if (activeTab === 'purchases') {
      if (invoiceMode === 'wizard') {
        return editingInvoice ? 'تعديل فاتورة' : 'فاتورة جديدة';
      }
      if (invoiceMode === 'details') return 'تفاصيل الفاتورة';
      return 'المشتريات';
    }
    if (activeTab === 'warehouse') return 'المخزن';
    if (activeTab === 'suppliers') {
      return selectedSupplier ? 'حساب المورد' : 'الموردين';
    }
    if (moreSubView === 'products') return 'الأصناف';
    if (moreSubView === 'averages') return 'متوسط أسعار الشراء';
    if (moreSubView === 'export') return 'تصدير إكسل';
    if (moreSubView === 'settings') return 'الإعدادات';
    return 'المزيد';
  }

  return (
    <AppShell
      owner={owner}
      activeTab={activeTab}
      pageTitle={getPageTitle()}
      onSelectTab={handleSelectTab}
      suppliers={suppliers}
      products={products}
      invoices={invoices}
      payments={payments}
      onOpenInvoice={openInvoiceFromChrome}
      onOpenProduct={openProductDetail}
      onOpenSupplier={(supplierId) => {
        setSelectedSupplierId(supplierId);
        setActiveTab('suppliers');
      }}
      onOpenPayments={() =>
        setPaymentModal({ open: true, editing: null, defaultSupplierId: undefined, lockSupplier: false })
      }
      onOpenSettings={() => {
        setActiveTab('more');
        setMoreSubView('settings');
      }}
      onNavigateMore={handleNavigateMore}
      onLogout={handleSignOut}
    >
      {activeTab === 'home' && (
        <HomeView
          owner={owner}
          suppliers={suppliers}
          products={products}
          invoices={invoices}
          payments={payments}
          credits={credits}
          onBuyGoods={() => handleOpenNewInvoice()}
          onPaySupplier={() =>
            setPaymentModal({ open: true, editing: null })
          }
          onOpenInvoice={(id) => handleOpenInvoiceDetails(id, 'home')}
          onGoSuppliers={() => handleSelectTab('suppliers')}
          onGoPurchases={() => handleSelectTab('purchases')}
          onGoWarehouse={() => handleSelectTab('warehouse')}
        />
      )}

      {activeTab === 'purchases' && invoiceMode === 'list' && (
        <PurchasesView
          invoices={invoices}
          suppliers={suppliers}
          hasDraft={resumableDraft}
          storageError={invoicesError}
          onNewInvoice={() => handleOpenNewInvoice()}
          onOpenInvoice={(id) => handleOpenInvoiceDetails(id, 'purchases')}
        />
      )}

      {activeTab === 'purchases' && invoiceMode === 'wizard' && (
        <InvoiceWizard
          key={editingInvoiceId ? `edit-${editingInvoiceId}` : `new-${wizardResetKey}`}
          suppliers={suppliers}
          products={products}
          existingInvoices={invoices}
          editingInvoice={editingInvoice}
          initialDraft={editingInvoice || wizardDefaultSupplierId ? null : resumableDraft}
          defaultSupplierId={wizardDefaultSupplierId}
          onSaveDraft={handleSaveDraft}
          onClearDraft={handleClearDraft}
          onQuickAddSupplier={handleQuickAddSupplier}
          onQuickAddProduct={handleQuickAddProduct}
          onSaveInvoice={handleSaveInvoice}
          onCancel={() => {
            if (editingInvoice) {
              setEditingInvoiceId(null);
              setInvoiceMode('details');
            } else if (wizardDefaultSupplierId) {
              setWizardDefaultSupplierId(undefined);
              setActiveTab('suppliers');
            } else {
              setInvoiceMode('list');
            }
          }}
        />
      )}

      {activeTab === 'purchases' && invoiceMode === 'details' && selectedInvoice && (
        <InvoiceDetailsView
          invoice={selectedInvoice}
          onBack={() => {
            if (detailsReturnOrigin === 'warehouse') {
              setActiveTab('warehouse');
            } else if (detailsReturnOrigin === 'home') {
              setActiveTab('home');
            } else if (detailsReturnOrigin === 'supplier' && selectedSupplierId) {
              setActiveTab('suppliers');
            } else {
              setInvoiceMode('list');
            }
          }}
          onEdit={(inv) => {
            setEditingInvoiceId(inv.id);
            setInvoiceMode('wizard');
          }}
          onCancelInvoice={handleCancelInvoice}
          onDeleteInvoice={handleDeleteInvoice}
        />
      )}

      {activeTab === 'warehouse' && selectedProduct && (
        <ProductDetailView
          key={selectedProduct.id}
          product={selectedProduct}
          invoices={invoices}
          products={products}
          credits={credits}
          suppliers={suppliers}
          onBack={() => setSelectedProductId(null)}
          onOpenInvoice={(id) => handleOpenInvoiceDetails(id, 'warehouse')}
          onSaveSalePrice={handleSetProductSalePrice}
        />
      )}

      {activeTab === 'warehouse' && !selectedProduct && (
        <WarehouseView
          invoices={invoices}
          products={products}
          credits={credits}
          suppliers={suppliers}
          onOpenAverages={() => handleOpenAverages('warehouse')}
          onOpenInvoice={(id) => handleOpenInvoiceDetails(id, 'warehouse')}
          onOpenProduct={openProductDetail}
          onNewInvoice={() => handleOpenNewInvoice()}
        />
      )}

      {activeTab === 'suppliers' && !selectedSupplier && (
        <SuppliersView
          suppliers={suppliers}
          invoices={invoices}
          payments={payments}
          credits={credits}
          storageError={suppliersError}
          onOpenAccount={(supId) => setSelectedSupplierId(supId)}
          onAdd={handleAddSupplier}
          onUpdate={handleUpdateSupplier}
          onSetArchived={handleSetSupplierArchived}
          onDelete={handleDeleteSupplier}
        />
      )}

      {activeTab === 'suppliers' && selectedSupplier && (
        <SupplierAccountView
          supplier={selectedSupplier}
          invoices={invoices}
          payments={payments}
          credits={credits}
          onBack={() => setSelectedSupplierId(null)}
          onNewInvoiceForSupplier={(supId) => handleOpenNewInvoice(supId)}
          onOpenNewPayment={(supId) =>
            setPaymentModal({
              open: true,
              defaultSupplierId: supId,
              lockSupplier: true,
              editing: null,
            })
          }
          onEditPayment={(pay) =>
            setPaymentModal({
              open: true,
              defaultSupplierId: pay.supplierId,
              lockSupplier: true,
              editing: pay,
            })
          }
          onCancelPayment={handleCancelPayment}
          onDeletePayment={handleDeletePayment}
          onOpenNewCredit={(supId) =>
            setCreditModal({
              open: true,
              defaultSupplierId: supId,
              lockSupplier: true,
              editing: null,
            })
          }
          onEditCredit={(crd) =>
            setCreditModal({
              open: true,
              defaultSupplierId: crd.supplierId,
              lockSupplier: true,
              editing: crd,
            })
          }
          onCancelCredit={handleCancelCredit}
          onDeleteCredit={handleDeleteCredit}
          onOpenInvoice={(id) => handleOpenInvoiceDetails(id, 'supplier')}
        />
      )}

      {activeTab === 'more' && moreSubView === 'menu' && (
        <MoreView
          productsCount={activeProductsCount}
          onOpenSubView={(view) => {
            if (view === 'averages') {
              handleOpenAverages('more');
            } else {
              setMoreSubView(view);
            }
          }}
        />
      )}

      {activeTab === 'more' && moreSubView === 'products' && (
        <ProductsView
          products={products}
          storageError={productsError}
          onBack={() => setMoreSubView('menu')}
          onAdd={handleAddProduct}
          onUpdate={handleUpdateProduct}
          onSetArchived={handleSetProductArchived}
          onDelete={handleDeleteProduct}
          onOpenProduct={openProductDetail}
        />
      )}

      {activeTab === 'more' && moreSubView === 'averages' && (
        <AveragePricesView
          invoices={invoices}
          products={products}
          credits={credits}
          onBack={() => {
            if (averagesReturnTab === 'warehouse') {
              setActiveTab('warehouse');
            } else {
              setMoreSubView('menu');
            }
          }}
          onNewInvoice={() => handleOpenNewInvoice()}
        />
      )}

      {activeTab === 'more' && moreSubView === 'export' && (
        <ExportView
          suppliers={suppliers}
          products={products}
          invoices={invoices}
          payments={payments}
          credits={credits}
          onBack={() => setMoreSubView('menu')}
        />
      )}

      {activeTab === 'more' && moreSubView === 'settings' && (
        <SettingsView
          owner={owner}
          onBack={() => setMoreSubView('menu')}
          onOwnerUpdated={(updated) => {
            setOwner(updated);
            setExistingOwner(updated);
          }}
          onSignOut={handleSignOut}
        />
      )}

      <PaymentModal
        open={paymentModal.open}
        suppliers={suppliers}
        editingPayment={paymentModal.editing}
        defaultSupplierId={paymentModal.defaultSupplierId}
        lockSupplier={paymentModal.lockSupplier}
        onSave={handleSavePayment}
        onClose={() => setPaymentModal({ open: false, editing: null })}
        onGoSuppliers={() => handleSelectTab('suppliers')}
      />

      <CreditModal
        open={creditModal.open}
        suppliers={suppliers}
        products={products}
        invoices={invoices}
        credits={credits}
        editingCredit={creditModal.editing}
        defaultSupplierId={creditModal.defaultSupplierId}
        lockSupplier={creditModal.lockSupplier}
        onSave={handleSaveCredit}
        onClose={() => setCreditModal({ open: false, editing: null })}
      />

      <ToastHost toast={toast} onClose={() => setToast(null)} />
    </AppShell>
  );
}

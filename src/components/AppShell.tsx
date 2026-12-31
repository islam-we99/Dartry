import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Home,
  Receipt,
  Package,
  Users,
  UserRound,
  Wallet,
  LayoutGrid,
  TrendingUp,
  FileSpreadsheet,
  Settings,
  Bell,
  Search,
  Menu,
  X,
  ChevronDown,
  ChevronLeft,
  LogOut,
  CheckCircle2,
  Clock,
  FileText,
} from 'lucide-react';
import type {
  AppTab,
  MoreSubView,
  OwnerProfile,
  Product,
  PurchaseInvoice,
  Supplier,
  SupplierPayment,
} from '../types';
import { formatPiasters } from '../utils/money';
import { normalizeSearchText } from '../utils/validation';

interface AppShellProps {
  owner: OwnerProfile;
  activeTab: AppTab;
  pageTitle: string;
  onSelectTab: (tab: AppTab) => void;
  children: ReactNode;
  suppliers: Supplier[];
  products: Product[];
  invoices: PurchaseInvoice[];
  payments: SupplierPayment[];
  onOpenInvoice: (invoiceId: string) => void;
  onOpenProduct: (productId: string) => void;
  onOpenSupplier: (supplierId: string) => void;
  onOpenPayments: () => void;
  onOpenSettings: () => void;
  onNavigateMore: (sub: MoreSubView) => void;
  onLogout: () => void;
}

interface NavItem {
  id: AppTab;
  label: string;
  icon: typeof Home;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'الرئيسية', icon: Home },
  { id: 'purchases', label: 'المشتريات', icon: Receipt },
  { id: 'warehouse', label: 'المخازن', icon: Package },
  { id: 'suppliers', label: 'الموردين', icon: Users },
];

const MORE_ITEMS: { sub: MoreSubView; label: string; icon: typeof Home }[] = [
  { sub: 'menu', label: 'كل الخيارات', icon: LayoutGrid },
  { sub: 'products', label: 'الأصناف', icon: Package },
  { sub: 'averages', label: 'متوسط الأسعار', icon: TrendingUp },
  { sub: 'export', label: 'تصدير إكسل', icon: FileSpreadsheet },
  { sub: 'settings', label: 'الإعدادات', icon: Settings },
];

type SearchGroups = {
  invoices: PurchaseInvoice[];
  suppliers: Supplier[];
  products: Product[];
} | null;

function formatDateShort(iso: string): string {
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

function BrandMark() {
  return (
    <span className="select-none whitespace-nowrap text-[26px] font-extrabold leading-none tracking-tight text-slate-900">
      دفتر
      <span className="brand-k">ك</span>
    </span>
  );
}

function SearchResultsList({
  groups,
  onInvoice,
  onSupplier,
  onProduct,
}: {
  groups: SearchGroups;
  onInvoice: (id: string) => void;
  onSupplier: (id: string) => void;
  onProduct: (id: string) => void;
}) {
  if (!groups) return null;
  const total =
    groups.invoices.length + groups.suppliers.length + groups.products.length;

  if (total === 0) {
    return (
      <div className="px-4 py-8 text-center">
        <Search className="mx-auto mb-2 h-6 w-6 text-slate-300" aria-hidden="true" />
        <p className="text-sm font-medium text-slate-500">لا توجد نتائج مطابقة لبحثك</p>
        <p className="mt-1 text-xs text-slate-400">جرّب اسم صنف أو فاتورة أو مورد آخر</p>
      </div>
    );
  }

  return (
    <div className="max-h-[62vh] overflow-y-auto p-2">
      {groups.invoices.length > 0 && (
        <div className="mb-1">
          <p className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">
            الفواتير
          </p>
          {groups.invoices.map((inv) => (
            <button
              key={inv.id}
              type="button"
              onClick={() => onInvoice(inv.id)}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right transition-colors hover:bg-slate-50 cursor-pointer"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                <FileText className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-slate-800">
                  {inv.supplierNameSnapshot}
                </span>
                <span className="block truncate text-xs text-slate-500 tabular-nums">
                  {formatDateShort(inv.date)} · {inv.items.length} صنف
                  {inv.supplierInvoiceNumber ? ` · فاتورة ${inv.supplierInvoiceNumber}` : ''}
                </span>
              </span>
              <span className="shrink-0 text-sm font-extrabold text-slate-900 tabular-nums">
                {formatPiasters(inv.totalPiasters)}
              </span>
            </button>
          ))}
        </div>
      )}

      {groups.suppliers.length > 0 && (
        <div className="mb-1">
          <p className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">
            الموردون
          </p>
          {groups.suppliers.map((sup) => (
            <button
              key={sup.id}
              type="button"
              onClick={() => onSupplier(sup.id)}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right transition-colors hover:bg-slate-50 cursor-pointer"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-500/10 text-accent-600">
                <UserRound className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-slate-800">{sup.name}</span>
                <span className="block truncate text-xs text-slate-500 tabular-nums" dir="ltr">
                  {sup.phone || '—'}
                </span>
              </span>
              <ChevronLeft className="h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

      {groups.products.length > 0 && (
        <div>
          <p className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">
            الأصناف
          </p>
          {groups.products.map((prd) => (
            <button
              key={prd.id}
              type="button"
              onClick={() => onProduct(prd.id)}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right transition-colors hover:bg-slate-50 cursor-pointer"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <Package className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-slate-800">{prd.name}</span>
                <span className="block truncate text-xs text-slate-500">
                  {[prd.brand, prd.category].filter(Boolean).join(' · ') || 'صنف'}
                </span>
              </span>
              <ChevronLeft className="h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function AppShell({
  owner,
  activeTab,
  pageTitle,
  onSelectTab,
  children,
  suppliers = [],
  products = [],
  invoices = [],
  payments: _payments = [],
  onOpenInvoice,
  onOpenProduct,
  onOpenSupplier,
  onOpenPayments,
  onOpenSettings,
  onNavigateMore,
  onLogout,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [query, setQuery] = useState('');

  const searchRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.title = pageTitle ? `${pageTitle} · دفترك` : 'دفترك';
  }, [pageTitle]);

  useEffect(() => {
    function onPointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (moreOpen && moreRef.current && !moreRef.current.contains(target)) setMoreOpen(false);
      if (notifOpen && notifRef.current && !notifRef.current.contains(target)) setNotifOpen(false);
      if (profileOpen && profileRef.current && !profileRef.current.contains(target))
        setProfileOpen(false);
      if (query.trim() && searchRef.current && !searchRef.current.contains(target))
        setQuery('');
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
        setMoreOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [moreOpen, notifOpen, profileOpen, query]);

  useEffect(() => {
    document.body.style.overflow = drawerOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [drawerOpen]);

  const normalizedQuery = normalizeSearchText(query);

  const searchGroups = useMemo<SearchGroups>(() => {
    const q = normalizedQuery;
    if (!q) return null;
    return {
      invoices: invoices
        .filter(
          (inv) =>
            inv.status === 'active' &&
            (normalizeSearchText(inv.supplierNameSnapshot).includes(q) ||
              normalizeSearchText(inv.supplierInvoiceNumber).includes(q))
        )
        .slice(0, 4),
      suppliers: suppliers
        .filter(
          (s) =>
            !s.archived &&
            (normalizeSearchText(s.name).includes(q) || normalizeSearchText(s.phone).includes(q))
        )
        .slice(0, 4),
      products: products
        .filter(
          (p) =>
            !p.archived &&
            (normalizeSearchText(p.name).includes(q) ||
              normalizeSearchText(p.brand).includes(q) ||
              normalizeSearchText(p.category).includes(q))
        )
        .slice(0, 4),
    };
  }, [normalizedQuery, invoices, suppliers, products]);

  const dueInvoices = useMemo(
    () =>
      invoices
        .filter((inv) => inv.status === 'active')
        .map((inv) => ({
          ...inv,
          remaining: Math.max(0, inv.totalPiasters - inv.amountPaidPiasters),
        }))
        .filter((inv) => inv.remaining > 0)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 6),
    [invoices]
  );

  function closePopovers() {
    setMoreOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
  }

  function goTab(tab: AppTab) {
    onSelectTab(tab);
    setDrawerOpen(false);
    closePopovers();
  }

  function goMore(sub: MoreSubView) {
    onNavigateMore(sub);
    setDrawerOpen(false);
    closePopovers();
  }

  function pickInvoice(id: string) {
    onOpenInvoice(id);
    setQuery('');
    setDrawerOpen(false);
    closePopovers();
  }
  function pickSupplier(id: string) {
    onOpenSupplier(id);
    setQuery('');
    setDrawerOpen(false);
    closePopovers();
  }
  function pickProduct(productId: string) {
    onOpenProduct(productId);
    setQuery('');
    setDrawerOpen(false);
    closePopovers();
  }

  const searchInput = (
    <>
      <Search
        className="pointer-events-none absolute start-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400"
        aria-hidden="true"
      />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="ابحث عن صنف، فاتورة أو مورد..."
        aria-label="بحث عام"
        className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/90 ps-10 pe-4 text-sm font-medium text-slate-800 placeholder:font-normal placeholder:text-slate-400 transition focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-600/10"
      />
    </>
  );

  return (
    <div className="min-h-dvh bg-[var(--dt-bg)] text-slate-900">
      {/* ======================= Sticky top navigation ======================= */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center gap-1.5 sm:gap-2 lg:h-[72px] 2xl:gap-3">
            {/* Start (RTL right): hamburger + brand */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="فتح القائمة"
              aria-expanded={drawerOpen}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/20 cursor-pointer xl:hidden"
            >
              <Menu className="h-6 w-6" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => goTab('home')}
              aria-label="دفترك — الرئيسية"
              className="shrink-0 rounded-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/20 cursor-pointer"
            >
              <BrandMark />
            </button>

            {/* Desktop inline navigation */}
            <nav aria-label="التنقل الرئيسي" className="ms-1 hidden items-center gap-0.5 xl:flex 2xl:ms-2 2xl:gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => goTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-[14px] font-bold transition-colors cursor-pointer whitespace-nowrap 2xl:gap-1.5 2xl:px-3 2xl:text-[15px] ${
                      active
                        ? 'bg-brand-50 text-brand-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              {/* More dropdown */}
              <div ref={moreRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen((v) => !v);
                    setNotifOpen(false);
                    setProfileOpen(false);
                  }}
                  aria-haspopup="menu"
                  aria-expanded={moreOpen}
                  className={`inline-flex h-10 items-center gap-1 rounded-xl px-2.5 text-[14px] font-bold transition-colors cursor-pointer whitespace-nowrap 2xl:px-3 2xl:text-[15px] ${
                    activeTab === 'more'
                      ? 'bg-brand-50 text-brand-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <LayoutGrid className="h-[18px] w-[18px]" aria-hidden="true" />
                  <span>المزيد</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${moreOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
                {moreOpen && (
                  <div
                    role="menu"
                    className="dt-pop absolute end-0 top-full z-50 mt-2 w-60 rounded-2xl border border-slate-200 bg-white p-2 shadow-[var(--dt-shadow-pop)]"
                  >
                    {MORE_ITEMS.map((m) => {
                      const Icon = m.icon;
                      return (
                        <button
                          key={m.sub}
                          type="button"
                          role="menuitem"
                          onClick={() => goMore(m.sub)}
                          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 hover:text-brand-700 cursor-pointer"
                        >
                          <Icon className="h-[18px] w-[18px] text-slate-400" aria-hidden="true" />
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </nav>

            {/* Spacer pushes actions to the end (RTL left) */}
            <div className="flex-1" />

            {/* Global search (tablet/desktop) */}
            <div ref={searchRef} className="relative hidden w-52 md:block lg:w-60 xl:w-64 2xl:w-80">
              {searchInput}
              {query.trim() && searchGroups && (
                <div className="dt-pop absolute start-0 top-full z-50 mt-2 w-[min(92vw,400px)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[var(--dt-shadow-pop)]">
                  <SearchResultsList
                    groups={searchGroups}
                    onInvoice={pickInvoice}
                    onSupplier={pickSupplier}
                    onProduct={pickProduct}
                  />
                </div>
              )}
            </div>

            {/* Notifications */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                  setMoreOpen(false);
                }}
                aria-label="التنبيهات"
                aria-expanded={notifOpen}
                className="relative inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/20 cursor-pointer"
              >
                <Bell className="h-5 w-5" aria-hidden="true" />
                {dueInvoices.length > 0 && (
                  <span className="absolute end-2.5 top-2.5 h-2 w-2 rounded-full bg-danger-deep ring-2 ring-white" />
                )}
              </button>
              {notifOpen && (
                <div className="dt-pop absolute end-0 top-full z-50 mt-2 w-[min(92vw,360px)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[var(--dt-shadow-pop)]">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <h3 className="text-sm font-extrabold text-slate-900">التنبيهات</h3>
                    {dueInvoices.length > 0 && (
                      <span className="rounded-full bg-danger-deep/10 px-2 py-0.5 text-xs font-bold text-danger-deep tabular-nums">
                        {dueInvoices.length} فاتورة مستحقة
                      </span>
                    )}
                  </div>
                  <div className="max-h-[60vh] overflow-y-auto p-2">
                    {dueInvoices.length === 0 ? (
                      <div className="px-4 py-8 text-center">
                        <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-success" aria-hidden="true" />
                        <p className="text-sm font-bold text-slate-700">كل الأمور محدثة</p>
                        <p className="mt-1 text-xs text-slate-400">مفيش فواتير عليها مبالغ متبقية حاليًا</p>
                      </div>
                    ) : (
                      dueInvoices.map((inv) => (
                        <button
                          key={inv.id}
                          type="button"
                          onClick={() => pickInvoice(inv.id)}
                          className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-right transition-colors hover:bg-slate-50 cursor-pointer"
                        >
                          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-warning-bg text-warning-ink">
                            <Clock className="h-4.5 w-4.5" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-bold text-slate-800">
                              {inv.supplierNameSnapshot}
                            </span>
                            <span className="block text-xs text-slate-500 tabular-nums">
                              متبقي {formatPiasters(inv.remaining)} · {inv.date}
                            </span>
                          </span>
                          <ChevronLeft className="mt-1 h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Settings shortcut */}
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="الإعدادات"
              className="hidden h-11 w-11 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/20 2xl:inline-flex cursor-pointer"
            >
              <Settings className="h-5 w-5" aria-hidden="true" />
            </button>

            {/* Profile */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                  setMoreOpen(false);
                }}
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                className="flex items-center gap-2 rounded-xl p-1 pe-1 sm:pe-2 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/20 cursor-pointer"
              >
                <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-accent-500 text-base font-extrabold text-white">
                  {owner.name.trim().charAt(0) || 'د'}
                  <span className="dt-dot-live absolute -bottom-0.5 -end-0.5 h-3 w-3 rounded-full border-2 border-white bg-success" />
                </span>
                <span className="hidden max-w-[150px] flex-col items-start leading-tight 2xl:flex">
                  <span className="truncate text-sm font-extrabold text-slate-900">
                    {owner.name}
                  </span>
                  <span className="text-[11px] font-medium text-success">متصل الآن</span>
                </span>
                <ChevronDown
                  className={`hidden h-4 w-4 text-slate-400 transition-transform 2xl:block ${profileOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
              {profileOpen && (
                <div
                  role="menu"
                  className="dt-pop absolute end-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[var(--dt-shadow-pop)]"
                >
                  <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-accent-500 text-lg font-extrabold text-white">
                      {owner.name.trim().charAt(0) || 'د'}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-slate-900">{owner.name}</p>
                      <p className="truncate text-xs text-slate-500">حفظ محلي على هذا الجهاز</p>
                    </div>
                  </div>
                  <div className="p-2">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileOpen(false);
                        onOpenSettings();
                      }}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer"
                    >
                      <Settings className="h-[18px] w-[18px] text-slate-400" aria-hidden="true" />
                      الإعدادات
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileOpen(false);
                        onLogout();
                      }}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right text-sm font-bold text-danger-deep transition-colors hover:bg-danger-deep/5 cursor-pointer"
                    >
                      <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
                      تسجيل الخروج
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* ======================= Mobile / tablet drawer ======================= */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 xl:hidden" role="dialog" aria-modal="true" aria-label="قائمة التنقل">
          <div
            className="dt-fade absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="dt-drawer absolute bottom-0 start-0 top-0 flex w-[88%] max-w-sm flex-col bg-white shadow-2xl">
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-100 px-4">
              <BrandMark />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="إغلاق القائمة"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-6 w-6" aria-hidden="true" />
              </button>
            </div>

            <div className="shrink-0 px-4 pt-4">
              <div className="relative">
                {searchInput}
              </div>
              {query.trim() && searchGroups && (
                <div className="mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <SearchResultsList
                    groups={searchGroups}
                    onInvoice={pickInvoice}
                    onSupplier={pickSupplier}
                    onProduct={pickProduct}
                  />
                </div>
              )}
            </div>

            <nav aria-label="تنقل الجوال" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => goTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-[52px] w-full items-center gap-3 rounded-2xl px-4 text-base font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-brand-50 text-brand-700'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    {item.label}
                    {active && <ChevronLeft className="ms-auto h-5 w-5" aria-hidden="true" />}
                  </button>
                );
              })}

              <p className="px-4 pb-1 pt-4 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                المزيد
              </p>
              {MORE_ITEMS.map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.sub}
                    type="button"
                    onClick={() => goMore(m.sub)}
                    className="flex min-h-[48px] w-full items-center gap-3 rounded-2xl px-4 text-[15px] font-bold text-slate-600 transition-colors hover:bg-slate-50 cursor-pointer"
                  >
                    <Icon className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
                    {m.label}
                  </button>
                );
              })}
            </nav>

            <div className="shrink-0 border-t border-slate-100 p-4">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenPayments();
                }}
                className="mb-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 text-sm font-extrabold text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer"
              >
                <Wallet className="h-5 w-5 text-brand-600" aria-hidden="true" />
                دفوعات الموردين
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onLogout();
                }}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-extrabold text-danger-deep transition-colors hover:bg-danger-deep/5 cursor-pointer"
              >
                <LogOut className="h-5 w-5" aria-hidden="true" />
                تسجيل الخروج
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* ======================= Page content ======================= */}
      <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {/* The dashboard uses the full wide canvas; the rest of the app was
            designed around a ~1024px reading width. */}
        <div className={activeTab === 'home' ? 'w-full' : 'mx-auto w-full max-w-5xl'}>
          {children}
        </div>
      </main>
    </div>
  );
}

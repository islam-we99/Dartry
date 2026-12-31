import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowRight,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type {
  Product,
  PurchaseInvoice,
  Supplier,
  SupplierCredit,
  SupplierPayment,
} from '../types';
import {
  buildWarehouseSummaries,
  calculateSupplierOwedPiasters,
  formatIsoDateDisplay,
  getTodayIsoDate,
} from '../utils/invoiceMath';

interface ExportViewProps {
  suppliers: Supplier[];
  products: Product[];
  invoices: PurchaseInvoice[];
  payments: SupplierPayment[];
  credits: SupplierCredit[];
  onBack: () => void;
}

function piastersToEgpNumber(piasters: number): number {
  return Math.round(piasters) / 100;
}

export function ExportView({
  suppliers,
  products,
  invoices,
  payments,
  credits,
  onBack,
}: ExportViewProps) {
  const [exportedFileName, setExportedFileName] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const summaries = useMemo(
    () => buildWarehouseSummaries(invoices, products, credits),
    [invoices, products, credits]
  );

  const supplierNameById = useMemo(
    () => new Map(suppliers.map((s) => [s.id, s.name])),
    [suppliers]
  );

  const counts = [
    { label: 'الموردين', value: suppliers.length },
    { label: 'الأصناف', value: products.length },
    { label: 'الفواتير', value: invoices.length },
    { label: 'المدفوعات', value: payments.length },
    { label: 'الخصومات والمرتجعات', value: credits.length },
  ];

  function handleExportExcel() {
    setExportedFileName(null);
    setErrorMessage(null);

    try {
      const wb = XLSX.utils.book_new();

      // Sheet 1: Suppliers
      const suppliersRows = suppliers.map((s) => {
        const owed = calculateSupplierOwedPiasters(s, invoices, payments, credits);
        return {
          'اسم المورد': s.name,
          'رقم التليفون': s.phone || '',
          'رصيد افتتاحي (ج.م)': piastersToEgpNumber(s.openingBalancePiasters),
          'الرصيد الحالي (ج.م)': piastersToEgpNumber(owed),
          'حالة الرصيد':
            owed > 0 ? 'عليك للمورد' : owed < 0 ? 'ليك عند المورد' : 'الحساب خالص',
          'الحالة': s.archived ? 'مؤرشف' : 'حالي',
          'ملاحظات': s.notes || '',
        };
      });
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          suppliersRows.length > 0
            ? suppliersRows
            : [{ 'ملاحظة': 'لا يوجد موردين مسجلين حتى الآن' }]
        ),
        'الموردين'
      );

      // Sheet 2: Products
      const productsRows = products.map((p) => ({
        'اسم الصنف': p.name,
        'الماركة': p.brand || '',
        'القسم': p.category || '',
        'الحالة': p.archived ? 'مؤرشف' : 'حالي',
        'ملاحظات': p.notes || '',
      }));
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          productsRows.length > 0
            ? productsRows
            : [{ 'ملاحظة': 'لا يوجد أصناف مسجلة حتى الآن' }]
        ),
        'الأصناف'
      );

      // Sheet 3: Warehouse & Average Prices
      const warehouseRows = summaries.map((w) => ({
        'اسم الصنف': w.productName,
        'الماركة': w.brand || '',
        'القسم': w.category || '',
        'الكمية المشتراة': w.totalPurchasedQuantity,
        'متوسط سعر الشراء (ج.م)': piastersToEgpNumber(w.averageUnitCostPiasters),
        'آخر سعر شراء (ج.م)': piastersToEgpNumber(w.lastUnitCostPiasters),
        'إجمالي التكلفة النهائية (ج.م)': piastersToEgpNumber(w.totalFinalCostPiasters),
        'تاريخ آخر شراء': formatIsoDateDisplay(w.lastPurchaseDate),
      }));
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          warehouseRows.length > 0
            ? warehouseRows
            : [{ 'ملاحظة': 'لا يوجد مشتريات حتى الآن' }]
        ),
        'المخزن ومتوسط الأسعار'
      );

      // Sheet 4: Invoices
      const invoicesRows = invoices.map((inv) => ({
        'التاريخ': formatIsoDateDisplay(inv.date),
        'المورد': inv.supplierNameSnapshot,
        'رقم فاتورة المورد': inv.supplierInvoiceNumber || '',
        'إجمالي الأصناف (ج.م)': piastersToEgpNumber(inv.itemsTotalPiasters),
        'الخصم (ج.م)': piastersToEgpNumber(inv.discountPiasters),
        'الضريبة (ج.م)': piastersToEgpNumber(inv.taxPiasters),
        'الإجمالي النهائي (ج.م)': piastersToEgpNumber(inv.totalPiasters),
        'الشحن للعلم فقط (ج.م)': piastersToEgpNumber(inv.shippingReferencePiasters),
        'المدفوع مع الفاتورة (ج.م)': piastersToEgpNumber(inv.amountPaidPiasters),
        'الحالة': inv.status === 'cancelled' ? 'ملغاة' : 'فعّالة',
        'سبب الإلغاء': inv.cancelReason || '',
        'ملاحظات': inv.notes || '',
      }));
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          invoicesRows.length > 0
            ? invoicesRows
            : [{ 'ملاحظة': 'لا يوجد فواتير شراء حتى الآن' }]
        ),
        'الفواتير'
      );

      // Sheet 5: Invoice Items
      const itemRows = invoices.flatMap((inv) =>
        inv.items.map((line) => ({
          'التاريخ': formatIsoDateDisplay(inv.date),
          'المورد': inv.supplierNameSnapshot,
          'رقم فاتورة المورد': inv.supplierInvoiceNumber || '',
          'حالة الفاتورة': inv.status === 'cancelled' ? 'ملغاة' : 'فعّالة',
          'الصنف': line.productNameSnapshot,
          'الكمية': line.quantity,
          'سعر القطعة قبل الخصم والضريبة (ج.م)': piastersToEgpNumber(line.unitPricePiasters),
          'نصيب الخصم (ج.م)': piastersToEgpNumber(line.discountSharePiasters),
          'نصيب الضريبة (ج.م)': piastersToEgpNumber(line.taxSharePiasters),
          'التكلفة النهائية للقطعة (ج.م)': piastersToEgpNumber(line.finalUnitCostPiasters),
          'إجمالي البند النهائي (ج.م)': piastersToEgpNumber(line.finalTotalPiasters),
        }))
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          itemRows.length > 0
            ? itemRows
            : [{ 'ملاحظة': 'لا يوجد بنود فواتير حتى الآن' }]
        ),
        'بنود الفواتير'
      );

      // Sheet 6: Payments
      const paymentsRows = payments.map((p) => ({
        'التاريخ': formatIsoDateDisplay(p.date),
        'المورد': supplierNameById.get(p.supplierId) ?? '',
        'المبلغ (ج.م)': piastersToEgpNumber(p.amountPiasters),
        'النوع': p.source === 'invoice' ? 'مع فاتورة شراء' : 'دفعة مستقلة',
        'الحالة': p.cancelled ? 'ملغاة' : 'فعّالة',
        'سبب الإلغاء': p.cancelReason || '',
        'ملاحظات': p.notes || '',
      }));
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          paymentsRows.length > 0
            ? paymentsRows
            : [{ 'ملاحظة': 'لا يوجد مدفوعات حتى الآن' }]
        ),
        'المدفوعات'
      );

      // Sheet 7: Credits / Returns
      const creditsRows = credits.map((c) => ({
        'التاريخ': formatIsoDateDisplay(c.date),
        'المورد': supplierNameById.get(c.supplierId) ?? '',
        'مبلغ الخصم (ج.م)': piastersToEgpNumber(c.amountPiasters),
        'السبب': c.reason,
        'صنف مرتجع': c.productNameSnapshot || '',
        'الكمية المرتجعة': c.quantity ?? '',
        'تكلفة القطعة (ج.م)':
          c.unitCostPiasters !== null ? piastersToEgpNumber(c.unitCostPiasters) : '',
        'الحالة': c.cancelled ? 'ملغى' : 'فعّال',
        'سبب الإلغاء': c.cancelReason || '',
      }));
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          creditsRows.length > 0
            ? creditsRows
            : [{ 'ملاحظة': 'لا يوجد خصومات أو مرتجعات حتى الآن' }]
        ),
        'الخصومات والمرتجعات'
      );

      const fileName = `PC-Trader-Pro-${getTodayIsoDate()}.xlsx`;
      XLSX.writeFile(wb, fileName);
      setExportedFileName(fileName);
    } catch {
      setErrorMessage(
        'مقدرناش نجهّز ملف إكسل دلوقتي. جرّب تاني أو اتأكد إن المتصفح بيسمح بتحميل الملفات.'
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] -ms-2 px-2 rounded-xl text-base font-medium text-[#2563EB] hover:bg-[#2563EB]/5 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowRight className="w-5 h-5" aria-hidden="true" />
          <span>رجوع</span>
        </button>
        <h2 className="hidden lg:block text-2xl font-bold text-[#0F172A]">
          تصدير إكسل
        </h2>
        <p className="text-base text-[#64748B]">
          حمّل نسخة كاملة من دفترك في ملف إكسل واحد فيه كل الأوراق مرتّبة بالعربي.
        </p>
      </div>

      {exportedFileName && (
        <div
          role="status"
          className="rounded-xl border border-[#2E7D5B]/30 bg-[#2E7D5B]/5 px-4 py-3 text-[#2E7D5B] flex items-start gap-3"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-base">
            تم تحميل ملف إكسل بنجاح باسم{' '}
            <span dir="ltr" className="inline-block font-semibold">
              {exportedFileName}
            </span>
          </p>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-[#B3423A]/30 bg-[#B3423A]/5 px-4 py-3 text-[#B3423A] flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-base">{errorMessage}</p>
        </div>
      )}

      <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-6 space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#F6F8FB] border border-[#E5E7EB] flex items-center justify-center text-[#2563EB] shrink-0">
            <FileSpreadsheet className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3 className="text-xl font-semibold text-[#0F172A]">محتوى الملف</h3>
            <p className="text-base text-[#64748B]">
              7 أوراق: الموردين، الأصناف، المخزن ومتوسط الأسعار، الفواتير، بنود الفواتير، المدفوعات، الخصومات والمرتجعات.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-[#E5E7EB]">
          {counts.map((c) => (
            <div key={c.label} className="rounded-xl bg-[#F6F8FB] p-3">
              <div className="text-sm text-[#64748B]">{c.label}</div>
              <div className="text-xl font-bold text-[#0F172A] tabular-nums mt-0.5">
                {c.value}
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={handleExportExcel}
          className="w-full sm:w-auto min-h-[52px] px-7 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Download className="w-5 h-5" aria-hidden="true" />
          <span>تحميل ملف إكسل</span>
        </button>

        <p className="text-sm text-[#64748B]">
          الملف يتضمن حالة كل حركة (فعّالة / ملغاة)، والشحن مكتوب في عمود منفصل للعلم فقط.
        </p>
      </section>
    </div>
  );
}

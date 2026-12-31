import { useState, type FormEvent } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  LogIn,
  UserPlus,
  AlertCircle,
  Info,
  CheckCircle2,
  Phone,
} from 'lucide-react';
import type { OwnerProfile } from '../types';
import { createOwnerAccount, signInOwner } from '../auth/supabaseAuth';

interface AuthScreenProps {
  storageError: string | null;
  onAuthenticated: (owner: OwnerProfile) => void;
}

export function AuthScreen({ storageError, onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const isSetup = mode === 'signup';

  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showExtra, setShowExtra] = useState(false);
  const [error, setError] = useState<string | null>(storageError);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function switchMode(next: 'login' | 'signup') {
    setMode(next);
    setError(null);
    setInfo(null);
    setPassword('');
    setConfirmPassword('');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);

    try {
      if (isSetup) {
        const res = await createOwnerAccount({
          name,
          businessName,
          phone,
          password,
          confirmPassword,
        });
        if (res.needsConfirmation) {
          setInfo(
            'تم إنشاء الحساب بس محتاج تفعيل. في سوبابيز: Authentication ثم Providers ثم Email، اقفل خيار Confirm email، وبعدها سجل الدخول برقمك وكلمة المرور.'
          );
          setPassword('');
          setConfirmPassword('');
          setMode('login');
          return;
        }
        if (!res.ok || !res.data) {
          setError(res.error ?? 'حصل خطأ أثناء إنشاء الحساب. جرب تاني.');
          return;
        }
        onAuthenticated(res.data);
      } else {
        const res = await signInOwner(phone, password);
        if (!res.ok || !res.data) {
          setError(res.error ?? 'مقدرناش نسجل الدخول. تأكد من البيانات وجرب تاني.');
          return;
        }
        onAuthenticated(res.data);
      }
    } catch {
      setError('حصلت مشكلة غير متوقعة. حدث الصفحة وجرب تاني.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#F6F8FB] text-[#0F172A] flex flex-col items-center justify-center px-4 py-8">
      <main className="w-full max-w-md">
        <div className="mb-6 text-center">
          <h1 className="text-4xl font-extrabold tracking-tight text-[#0F172A]">
            دفتر
            <span className="brand-k">ك</span>
          </h1>
          <p className="mt-2 text-base text-[#64748B]">
            دفتر بسيط لمتابعة مشتريات قطع الكمبيوتر والموردين
          </p>
        </div>

        <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-6">
          <div className="mb-5">
            <h2 className="text-xl font-semibold text-[#0F172A]">
              {isSetup ? 'إنشاء حساب جديد' : 'تسجيل الدخول'}
            </h2>
            <p className="mt-1 text-base text-[#64748B]">
              {isSetup
                ? 'اعمل حسابك برقم تليفونك وكلمة مرور، وتقدر تفتح دفترك من أي جهاز.'
                : 'ادخل برقم تليفونك وكلمة المرور عشان تفتح دفترك.'}
            </p>
          </div>

          <div className="mb-5 rounded-xl bg-[#EAF2FF] px-4 py-3 text-[#1D4ED8] flex items-start gap-3">
            <Info className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-sm leading-relaxed">
              بياناتك بتتحفظ على حسابك في السحابة، فتقدر تدخل عليها من أي جهاز برقم تليفونك وكلمة المرور.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-[#B3423A]/30 bg-[#B3423A]/5 px-4 py-3 text-[#B3423A] flex items-start gap-3"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-base leading-relaxed">{error}</p>
            </div>
          )}

          {info && (
            <div
              role="status"
              className="mb-5 rounded-xl border border-[#2E7D5B]/30 bg-[#2E7D5B]/5 px-4 py-3 text-[#2E7D5B] flex items-start gap-3"
            >
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-base leading-relaxed">{info}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {isSetup && (
              <div>
                <label
                  htmlFor="owner-name"
                  className="block text-base font-medium text-[#0F172A] mb-1.5"
                >
                  اسمك
                </label>
                <input
                  id="owner-name"
                  type="text"
                  autoComplete="name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: أحمد محمد"
                  className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] placeholder:text-[#64748B]/70 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="owner-phone"
                className="block text-base font-medium text-[#0F172A] mb-1.5"
              >
                رقم التليفون
              </label>
              <div className="relative">
                <input
                  id="owner-phone"
                  type="tel"
                  dir="ltr"
                  inputMode="tel"
                  autoComplete="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01012345678"
                  className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] ps-10 pe-4 text-base text-[#0F172A] placeholder:text-[#64748B]/70 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 text-left"
                />
                <Phone
                  className="w-5 h-5 text-[#64748B] absolute inset-y-0 start-3 my-auto"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-1.5 text-sm text-[#64748B]">
                رقم موبايل مصري: 010 أو 011 أو 012 أو 015.
              </p>
            </div>

            <div>
              <label
                htmlFor="owner-password"
                className="block text-base font-medium text-[#0F172A] mb-1.5"
              >
                كلمة المرور
              </label>
              <div className="relative">
                <input
                  id="owner-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isSetup ? 'new-password' : 'current-password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isSetup ? '6 حروف أو أرقام على الأقل' : 'اكتب كلمة المرور'}
                  className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] ps-4 pe-24 text-base text-[#0F172A] placeholder:text-[#64748B]/70 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 end-1 my-auto min-h-[44px] px-2.5 flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#0F172A] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40"
                >
                  {showPassword ? (
                    <>
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                      <span>إخفاء</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-4 h-4" aria-hidden="true" />
                      <span>إظهار</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {isSetup && (
              <div>
                <label
                  htmlFor="owner-confirm"
                  className="block text-base font-medium text-[#0F172A] mb-1.5"
                >
                  تأكيد كلمة المرور
                </label>
                <input
                  id="owner-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="اكتب كلمة المرور مرة تانية"
                  className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] placeholder:text-[#64748B]/70 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>
            )}

            {isSetup && (
              <div className="pt-1">
                <button
                  type="button"
                  aria-expanded={showExtra}
                  onClick={() => setShowExtra((v) => !v)}
                  className="min-h-[44px] text-base font-medium text-[#2563EB] hover:text-[#1D4ED8] underline-offset-4 hover:underline"
                >
                  {showExtra ? 'إخفاء خيارات إضافية' : 'خيارات إضافية'}
                </button>
                {showExtra && (
                  <div className="mt-3">
                    <label
                      htmlFor="business-name"
                      className="block text-base font-medium text-[#0F172A] mb-1.5"
                    >
                      اسم المحل أو النشاط (اختياري)
                    </label>
                    <input
                      id="business-name"
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="مثال: محل النور للكمبيوتر"
                      className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] placeholder:text-[#64748B]/70 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                    />
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] mt-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-base font-semibold px-6 py-3 flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {isSetup ? (
                <>
                  <UserPlus className="w-5 h-5" aria-hidden="true" />
                  <span>{submitting ? 'جاري الإنشاء...' : 'إنشاء الحساب والدخول'}</span>
                </>
              ) : (
                <>
                  <LogIn className="w-5 h-5" aria-hidden="true" />
                  <span>{submitting ? 'جاري الدخول...' : 'دخول'}</span>
                </>
              )}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-[#E5E7EB] text-center">
            {isSetup ? (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="min-h-[44px] text-base font-medium text-[#2563EB] hover:text-[#1D4ED8] underline-offset-4 hover:underline"
              >
                عندك حساب بالفعل؟ سجل الدخول
              </button>
            ) : (
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className="min-h-[44px] text-base font-medium text-[#2563EB] hover:text-[#1D4ED8] underline-offset-4 hover:underline"
              >
                مفيش حساب؟ أنشئ حساب جديد
              </button>
            )}
          </div>
        </section>

        <p className="mt-5 text-center text-sm text-[#64748B] flex items-center justify-center gap-1.5">
          <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>بياناتك خاصة بحسابك ومحمية بكلمة المرور</span>
        </p>
      </main>
    </div>
  );
}

import { useEffect, useState, type FormEvent } from 'react';
import {
  Phone,
  KeyRound,
  LogIn,
  UserPlus,
  AlertCircle,
  Info,
  CheckCircle2,
} from 'lucide-react';
import type { OwnerProfile } from '../types';
import { sendPhoneOtp, verifyPhoneOtp } from '../auth/supabaseAuth';

interface AuthScreenProps {
  storageError: string | null;
  onAuthenticated: (owner: OwnerProfile) => void;
}

const RESEND_SECONDS = 60;

export function AuthScreen({ storageError, onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const isSetup = mode === 'signup';

  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [sentPhone, setSentPhone] = useState('');
  const [code, setCode] = useState('');
  const [showExtra, setShowExtra] = useState(false);
  const [error, setError] = useState<string | null>(storageError);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((v) => (v <= 1 ? 0 : v - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  function resetMessages() {
    setError(null);
    setInfo(null);
  }

  function switchMode(next: 'login' | 'signup') {
    setMode(next);
    setStep('phone');
    resetMessages();
    setCode('');
    setSentPhone('');
    setCooldown(0);
  }

  function backToPhone() {
    setStep('phone');
    resetMessages();
    setCode('');
    setSentPhone('');
  }

  async function requestOtp(): Promise<boolean> {
    resetMessages();
    if (isSetup && !name.trim()) {
      setError('اكتب اسمك الأول عشان نعمل حسابك.');
      return false;
    }
    setSubmitting(true);
    try {
      const res = await sendPhoneOtp({
        phone: phoneInput,
        name: isSetup ? name : undefined,
        businessName: isSetup ? businessName : undefined,
      });
      if (!res.ok) {
        setError(res.error ?? 'مقدرناش نبعت الكود. جرب تاني.');
        return false;
      }
      const phone = phoneInput.trim();
      setSentPhone(phone);
      setCode('');
      setStep('otp');
      setCooldown(RESEND_SECONDS);
      setInfo(`بعتنالك كود تأكيد في رسالة SMS على الرقم ${phone}. اكتب الكود هنا عشان نأكد الرقم.`);
      return true;
    } catch {
      setError('حصلت مشكلة غير متوقعة. حدث الصفحة وجرب تاني.');
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePhoneSubmit(e: FormEvent) {
    e.preventDefault();
    await requestOtp();
  }

  async function handleResend() {
    if (cooldown > 0 || submitting) return;
    await requestOtp();
  }

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    resetMessages();
    if (!code.trim()) {
      setError('اكتب الكود اللي وصلك في الرسالة.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await verifyPhoneOtp({ phone: sentPhone || phoneInput, code });
      if (!res.ok || !res.data) {
        setError(res.error ?? 'مقدرناش نأكد الكود. جرب تاني.');
        return;
      }
      onAuthenticated(res.data);
    } catch {
      setError('حصلت مشكلة غير متوقعة. حدث الصفحة وجرب تاني.');
    } finally {
      setSubmitting(false);
    }
  }

  const heading = step === 'otp' ? 'تأكيد رقم التليفون' : isSetup ? 'إنشاء حساب جديد' : 'تسجيل الدخول';
  const subtitle =
    step === 'otp'
      ? 'اكتب الكود المكون من 6 أرقام اللي وصلك في الرسالة.'
      : isSetup
        ? 'اعمل حسابك برقم تليفونك، وهنبعتلك كود تأكيد. وتقدر تفتح دفترك من أي جهاز.'
        : 'ادخل برقم تليفونك، وهنبعتلك كود تأكيد.';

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
            <h2 className="text-xl font-semibold text-[#0F172A]">{heading}</h2>
            <p className="mt-1 text-base text-[#64748B]">{subtitle}</p>
          </div>

          <div className="mb-5 rounded-xl bg-[#EAF2FF] px-4 py-3 text-[#1D4ED8] flex items-start gap-3">
            <Info className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-sm leading-relaxed">
              بياناتك بتتحفظ على حسابك في السحابة، فتقدر تدخل عليها من أي جهاز برقم تليفونك وكود التأكيد.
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

          {step === 'phone' ? (
            <form onSubmit={handlePhoneSubmit} className="space-y-4" noValidate>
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
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="01012345678"
                    className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] ps-10 pe-4 text-base text-[#0F172A] placeholder:text-[#64748B]/70 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 text-left"
                  />
                  <Phone
                    className="w-5 h-5 text-[#64748B] absolute inset-y-0 start-3 my-auto"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-1.5 text-sm text-[#64748B]">
                  رقم موبايل مصري: 010 أو 011 أو 012 أو 015، هيوصلك عليه كود التأكيد.
                </p>
              </div>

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
                    <span>{submitting ? 'جاري إرسال الكود...' : 'إنشاء الحساب وإرسال الكود'}</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-5 h-5" aria-hidden="true" />
                    <span>{submitting ? 'جاري إرسال الكود...' : 'إرسال كود التأكيد'}</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerify} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="owner-otp"
                  className="block text-base font-medium text-[#0F172A] mb-1.5"
                >
                  كود التأكيد
                </label>
                <div className="relative">
                  <input
                    id="owner-otp"
                    type="text"
                    dir="ltr"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] ps-10 pe-4 text-lg font-semibold tracking-[0.3em] text-[#0F172A] placeholder:text-[#64748B]/50 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 text-left"
                  />
                  <KeyRound
                    className="w-5 h-5 text-[#64748B] absolute inset-y-0 start-3 my-auto"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-1.5 text-sm text-[#64748B]">
                  الكود بيبقى صالح لمدة قصيرة. لو ماجالكش، استنى وجرب تبعته تاني.
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] mt-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-base font-semibold px-6 py-3 flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogIn className="w-5 h-5" aria-hidden="true" />
                <span>{submitting ? 'جاري التأكيد...' : 'تأكيد الكود والدخول'}</span>
              </button>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={backToPhone}
                  className="min-h-[44px] text-base font-medium text-[#2563EB] hover:text-[#1D4ED8] underline-offset-4 hover:underline"
                >
                  تغيير الرقم
                </button>
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={cooldown > 0 || submitting}
                  className="min-h-[44px] text-base font-medium text-[#2563EB] hover:text-[#1D4ED8] disabled:text-[#64748B] disabled:no-underline underline-offset-4 hover:underline"
                >
                  {cooldown > 0 ? `إعادة إرسال الكود بعد ${cooldown} ثانية` : 'إعادة إرسال الكود'}
                </button>
              </div>
            </form>
          )}

          {step === 'phone' && (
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
          )}
        </section>

        <p className="mt-5 text-center text-sm text-[#64748B] flex items-center justify-center gap-1.5">
          <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>بياناتك خاصة بحسابك ومحمية بكود التأكيد</span>
        </p>
      </main>
    </div>
  );
}

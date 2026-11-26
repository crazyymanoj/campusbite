import React, { useEffect, useRef, useState } from 'react';
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  type ConfirmationResult,
} from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  Phone,
  ShieldCheck,
  Store,
  User,
} from 'lucide-react';
import { useCampusBite } from '../../context/CampusBiteContext';
import { auth } from '../../firebase';
import { BrandLogo } from '../common/BrandLogo';
import { LoginBackdrop } from './LoginBackdrop';

const DEMO_OTP_CODE = '123456';

function formatPhoneToE164(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-()]/g, '');
  if (!cleaned) return null;
  if (cleaned.startsWith('+')) {
    return /^\+[1-9]\d{7,14}$/.test(cleaned) ? cleaned : null;
  }
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  if (digits.length >= 11 && digits.length <= 15) {
    return `+${digits}`;
  }
  return null;
}

export function LoginScreen() {
  const {
    pendingVerification,
    signInWithGoogle,
    signInWithApple,
    setPhoneVerifiedPending,
    cancelPendingVerification,
    completeVerifiedLogin,
    switchDemoAccount,
    markAwaitingRoleSelection,
    authBusy,
    authError,
  } = useCampusBite();

  const [phoneInput, setPhoneInput] = useState('');
  const [formattedPhone, setFormattedPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpMode, setOtpMode] = useState<'none' | 'firebase' | 'demo'>('none');
  const [confirmationResult, setConfirmationResult] =
    useState<ConfirmationResult | null>(null);
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [phoneNotice, setPhoneNotice] = useState('');
  const [showDemoFallback, setShowDemoFallback] = useState(false);

  // Step 2: Role Selection + Student Registration OR Vendor Application
  const [selectedRole, setSelectedRole] = useState<'student' | 'vendor'>('student');
  const [studentName, setStudentName] = useState('');
  const [studentPhone, setStudentPhone] = useState('');
  const [studentRegNo, setStudentRegNo] = useState('');

  const [applicantName, setApplicantName] = useState('');
  const [vendorPhone, setVendorPhone] = useState('');
  const [outletName, setOutletName] = useState('');
  const [outletLocation, setOutletLocation] = useState('');
  const [businessDetails, setBusinessDetails] = useState('');

  const [step2Error, setStep2Error] = useState('');
  const [completingRole, setCompletingRole] = useState(false);

  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const otpAttemptRef = useRef(0);

  // Pre-fill verified contact info when Step 2 opens
  useEffect(() => {
    if (!pendingVerification) return;
    setStep2Error('');
    if (pendingVerification.displayName) {
      setStudentName((prev) => prev || pendingVerification.displayName);
      setApplicantName((prev) => prev || pendingVerification.displayName);
    }
    if (pendingVerification.phoneNumber) {
      setStudentPhone(pendingVerification.phoneNumber);
      setVendorPhone(pendingVerification.phoneNumber);
    }
  }, [pendingVerification]);

  const cleanupRecaptcha = () => {
    if (recaptchaRef.current) {
      try {
        recaptchaRef.current.clear();
      } catch {
        // Ignore cleanup errors
      }
      recaptchaRef.current = null;
    }
    if (recaptchaContainerRef.current) {
      recaptchaContainerRef.current.innerHTML = '';
    }
    if (typeof document !== 'undefined') {
      document.querySelectorAll('body > div').forEach((node) => {
        if (
          node.querySelector('iframe[src*="recaptcha"]') ||
          node.querySelector('.g-recaptcha-bubble-arrow')
        ) {
          node.remove();
        }
      });
    }
  };

  useEffect(() => {
    return () => {
      cleanupRecaptcha();
    };
  }, []);

  const handleSendPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneError('');
    setPhoneNotice('');
    setShowDemoFallback(false);

    const e164 = formatPhoneToE164(phoneInput);
    if (!e164) {
      setPhoneError('Enter a valid 10-digit mobile number or +country code.');
      return;
    }

    const attemptId = ++otpAttemptRef.current;
    setPhoneBusy(true);
    setFormattedPhone(e164);

    try {
      if (!recaptchaContainerRef.current) {
        throw new Error('Verification container unavailable.');
      }

      cleanupRecaptcha();

      const verifier = new RecaptchaVerifier(auth, recaptchaContainerRef.current, {
        size: 'invisible',
      });
      recaptchaRef.current = verifier;

      markAwaitingRoleSelection(true);
      const result = await signInWithPhoneNumber(auth, e164, verifier);
      if (attemptId !== otpAttemptRef.current) return;

      setConfirmationResult(result);
      setOtpMode('firebase');
      setOtpCode('');
      setPhoneNotice(`Verification code sent via SMS to ${e164}.`);
    } catch (err) {
      if (attemptId !== otpAttemptRef.current) return;
      markAwaitingRoleSelection(false);
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';

      if (
        code === 'auth/operation-not-allowed' ||
        code === 'auth/captcha-check-failed' ||
        code === 'auth/invalid-app-credential' ||
        code === 'auth/unauthorized-domain' ||
        code === 'auth/missing-client-identifier' ||
        code === 'auth/internal-error'
      ) {
        setPhoneError(
          'Live SMS requires enabling Phone sign-in in Firebase Console (Authentication → Sign-in method).'
        );
        setShowDemoFallback(true);
      } else {
        setPhoneError(
          err instanceof Error
            ? err.message
            : 'Unable to send verification code. Please check your number.'
        );
        setShowDemoFallback(true);
      }
    } finally {
      if (attemptId === otpAttemptRef.current) {
        setPhoneBusy(false);
      }
    }
  };

  const handleStartDemoOtp = () => {
    const e164 = formatPhoneToE164(phoneInput);
    if (!e164) {
      setPhoneError('Enter a valid 10-digit mobile number first.');
      return;
    }
    otpAttemptRef.current += 1;
    markAwaitingRoleSelection(false);
    cleanupRecaptcha();
    setPhoneBusy(false);
    setFormattedPhone(e164);
    setPhoneError('');
    setShowDemoFallback(false);
    setOtpMode('demo');
    setOtpCode('');
    setPhoneNotice(`Demo verification code for ${e164}: ${DEMO_OTP_CODE}`);
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneError('');
    const code = otpCode.trim();
    if (!/^\d{6}$/.test(code)) {
      setPhoneError('Enter the 6-digit verification code.');
      return;
    }

    if (otpMode === 'demo') {
      if (code !== DEMO_OTP_CODE) {
        setPhoneError(`Invalid code. Use demo code ${DEMO_OTP_CODE}.`);
        return;
      }
      setPhoneVerifiedPending(formattedPhone, true);
      return;
    }

    if (!confirmationResult) {
      setPhoneError('Verification session expired. Request a new code.');
      return;
    }

    setPhoneBusy(true);
    try {
      markAwaitingRoleSelection(true);
      const cred = await confirmationResult.confirm(code);
      const verifiedPhone = cred.user.phoneNumber || formattedPhone;
      setPhoneVerifiedPending(verifiedPhone, false);
    } catch (err) {
      markAwaitingRoleSelection(false);
      setPhoneError(
        err instanceof Error
          ? err.message
          : 'Invalid or expired OTP code. Please try again.'
      );
    } finally {
      setPhoneBusy(false);
    }
  };

  const handleResetPhoneStep = () => {
    otpAttemptRef.current += 1;
    markAwaitingRoleSelection(false);
    cleanupRecaptcha();
    setPhoneBusy(false);
    setOtpMode('none');
    setOtpCode('');
    setPhoneError('');
    setPhoneNotice('');
    setShowDemoFallback(false);
    setConfirmationResult(null);
  };

  const handleFinishRoleSelection = async (e: React.FormEvent) => {
    e.preventDefault();
    setStep2Error('');
    setCompletingRole(true);
    try {
      if (selectedRole === 'student') {
        const res = await completeVerifiedLogin({
          role: 'student',
          name: studentName,
          phone: studentPhone,
          studentRegNo,
        });
        if (!res.ok) {
          setStep2Error(res.error || 'Enter student name and contact phone.');
        }
      } else {
        const res = await completeVerifiedLogin({
          role: 'vendor',
          applicantName,
          contactNumber: vendorPhone,
          outletName,
          outletLocation,
          businessDetails,
        });
        if (!res.ok) {
          setStep2Error(res.error || 'Complete all vendor application fields.');
        }
      }
    } finally {
      setCompletingRole(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden flex flex-col justify-center py-8 px-4 sm:px-6">
      <LoginBackdrop />

      <div className="relative z-10 max-w-[480px] w-full mx-auto bg-white/95 backdrop-blur-md border border-emerald-950/10 rounded-2xl shadow-2xl p-6 sm:p-7">
        {/* Brand header */}
        <div className="flex items-center gap-3">
          <BrandLogo size="lg" />
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              CampusBite
            </h1>
            <p className="text-xs font-medium text-slate-500">
              {pendingVerification
                ? 'Verification complete — complete registration'
                : 'Sign in with Phone, Google, Apple, or Admin'}
            </p>
          </div>
        </div>

        {/* Invisible Firebase reCAPTCHA anchor */}
        <div ref={recaptchaContainerRef} />

        {pendingVerification ? (
          /* STEP 2: Role Selection + Student Contact Registration OR Vendor Application */
          <form onSubmit={handleFinishRoleSelection} className="mt-5 space-y-4">
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <CheckCircle2
                  className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-emerald-950">
                    {pendingVerification.method === 'google'
                      ? 'Google Account Verified'
                      : pendingVerification.method === 'apple'
                        ? 'Apple ID Verified'
                        : pendingVerification.isDemoPhone
                          ? 'Phone Verified (Demo OTP)'
                          : 'Phone Number Verified'}
                  </p>
                  <p className="text-xs text-emerald-800 truncate">
                    {pendingVerification.identifier}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  handleResetPhoneStep();
                  cancelPendingVerification();
                }}
                className="text-xs font-semibold text-emerald-800 hover:underline shrink-0 cursor-pointer"
              >
                Change
              </button>
            </div>

            <div>
              <span className="block text-sm font-semibold text-slate-900 mb-2">
                Choose your account type
              </span>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRole('student');
                    setStep2Error('');
                  }}
                  aria-pressed={selectedRole === 'student'}
                  className={`flex flex-col items-start gap-1 p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    selectedRole === 'student'
                      ? 'border-emerald-600 bg-emerald-50/70 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <User
                    className={`w-4 h-4 ${
                      selectedRole === 'student' ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="text-sm font-bold">Student</span>
                  <span className="text-[11px] text-slate-500">
                    Order food for your break
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedRole('vendor');
                    setStep2Error('');
                  }}
                  aria-pressed={selectedRole === 'vendor'}
                  className={`flex flex-col items-start gap-1 p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    selectedRole === 'vendor'
                      ? 'border-emerald-600 bg-emerald-50/70 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <Store
                    className={`w-4 h-4 ${
                      selectedRole === 'vendor' ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="text-sm font-bold">Apply as Vendor</span>
                  <span className="text-[11px] text-slate-500">
                    Submit outlet for admin review
                  </span>
                </button>
              </div>
            </div>

            {selectedRole === 'student' ? (
              <div className="space-y-3 pt-1">
                <div>
                  <label
                    htmlFor="student-reg-name"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    Student Full Name
                  </label>
                  <input
                    id="student-reg-name"
                    type="text"
                    required
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="student-reg-phone"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    Contact Phone Number (for pickup/delay calls)
                  </label>
                  <input
                    id="student-reg-phone"
                    type="tel"
                    inputMode="tel"
                    required
                    value={studentPhone}
                    onChange={(e) => setStudentPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="student-reg-no"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    Registration No. / Hostel or Block (optional)
                  </label>
                  <input
                    id="student-reg-no"
                    type="text"
                    value={studentRegNo}
                    onChange={(e) => setStudentRegNo(e.target.value)}
                    placeholder="e.g. Reg. 12204518 · Hostel BH-1"
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3 pt-1">
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
                  New vendor applications start as{' '}
                  <strong>Pending Verification</strong>. An administrator must
                  approve your application and assign a unique outlet ID before
                  counter controls unlock.
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="vendor-app-name"
                      className="block text-xs font-semibold text-slate-800 mb-1"
                    >
                      Your Name
                    </label>
                    <input
                      id="vendor-app-name"
                      type="text"
                      required
                      value={applicantName}
                      onChange={(e) => setApplicantName(e.target.value)}
                      placeholder="Owner / Manager name"
                      className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="vendor-app-phone"
                      className="block text-xs font-semibold text-slate-800 mb-1"
                    >
                      Contact Number
                    </label>
                    <input
                      id="vendor-app-phone"
                      type="tel"
                      inputMode="tel"
                      required
                      value={vendorPhone}
                      onChange={(e) => setVendorPhone(e.target.value)}
                      placeholder="+91 98140 00000"
                      className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="vendor-app-outlet"
                      className="block text-xs font-semibold text-slate-800 mb-1"
                    >
                      Outlet Name
                    </label>
                    <input
                      id="vendor-app-outlet"
                      type="text"
                      required
                      value={outletName}
                      onChange={(e) => setOutletName(e.target.value)}
                      placeholder="e.g. UniMall Paratha Express"
                      className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="vendor-app-location"
                      className="block text-xs font-semibold text-slate-800 mb-1"
                    >
                      Outlet Location
                    </label>
                    <input
                      id="vendor-app-location"
                      type="text"
                      required
                      value={outletLocation}
                      onChange={(e) => setOutletLocation(e.target.value)}
                      placeholder="e.g. Block 34 · Stall 09"
                      className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="vendor-app-details"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    Business Details
                  </label>
                  <textarea
                    id="vendor-app-details"
                    rows={2}
                    required
                    value={businessDetails}
                    onChange={(e) => setBusinessDetails(e.target.value)}
                    placeholder="Cuisine type, kitchen capacity (orders/hr), FSSAI or campus permit info"
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
            )}

            {step2Error && (
              <p role="alert" className="text-xs font-medium text-red-600">
                {step2Error}
              </p>
            )}

            <button
              type="submit"
              disabled={completingRole}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <span>
                {completingRole
                  ? 'Saving...'
                  : selectedRole === 'student'
                    ? 'Register & Continue as Student'
                    : 'Submit Vendor Application (Pending Review)'}
              </span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        ) : (
          /* STEP 1: Phone Number or Google Account Verification + Demo Accounts */
          <div className="mt-5 space-y-5">
            {otpMode === 'none' ? (
              <form onSubmit={handleSendPhoneOtp} className="space-y-3" noValidate>
                <label
                  htmlFor="login-phone"
                  className="block text-sm font-semibold text-slate-800"
                >
                  Phone Number
                </label>
                <div className="flex items-center rounded-lg border border-slate-300 bg-white focus-within:ring-2 focus-within:ring-emerald-600 focus-within:border-emerald-600 overflow-hidden">
                  <span className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-slate-600 bg-slate-50 border-r border-slate-200 shrink-0">
                    <Phone className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                    <span>+91</span>
                  </span>
                  <input
                    id="login-phone"
                    type="tel"
                    inputMode="tel"
                    value={phoneInput}
                    onChange={(e) => {
                      setPhoneInput(e.target.value);
                      if (phoneError) setPhoneError('');
                    }}
                    placeholder="98765 43210"
                    className="w-full px-3 py-2.5 text-sm text-slate-900 bg-transparent focus:outline-none"
                  />
                </div>

                {phoneError && (
                  <p role="alert" className="text-xs font-medium text-red-600 leading-relaxed">
                    {phoneError}
                  </p>
                )}

                {(showDemoFallback || phoneBusy) && (
                  <button
                    type="button"
                    onClick={handleStartDemoOtp}
                    className="w-full px-4 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors cursor-pointer"
                  >
                    Use Demo OTP Instead ({DEMO_OTP_CODE})
                  </button>
                )}

                <button
                  type="submit"
                  disabled={phoneBusy || authBusy}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <span>{phoneBusy ? 'Sending OTP...' : 'Continue with Phone'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-3" noValidate>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="login-otp"
                    className="block text-sm font-semibold text-slate-800"
                  >
                    Enter 6-Digit OTP
                  </label>
                  <button
                    type="button"
                    onClick={handleResetPhoneStep}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    Change number
                  </button>
                </div>

                {phoneNotice && (
                  <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                    {phoneNotice}
                  </p>
                )}

                <div className="relative">
                  <ShieldCheck
                    className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="login-otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => {
                      setOtpCode(e.target.value.replace(/\D/g, ''));
                      if (phoneError) setPhoneError('');
                    }}
                    placeholder="123456"
                    className="w-full pl-9 pr-3.5 py-2.5 text-sm font-mono tracking-widest text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                  />
                </div>

                {phoneError && (
                  <p role="alert" className="text-xs font-medium text-red-600">
                    {phoneError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={phoneBusy}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <span>{phoneBusy ? 'Verifying...' : 'Verify OTP'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            )}

            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200" aria-hidden="true" />
              <span className="text-xs font-medium text-slate-400">or</span>
              <div className="h-px flex-1 bg-slate-200" aria-hidden="true" />
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={authBusy || phoneBusy}
                onClick={() => void signInWithGoogle()}
                className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-2.5 text-sm font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>
                  {authBusy ? 'Connecting...' : 'Continue with Google'}
                </span>
              </button>

              <button
                type="button"
                disabled={authBusy || phoneBusy}
                onClick={() => void signInWithApple()}
                className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-2.5 text-sm font-semibold text-white bg-black rounded-lg hover:bg-neutral-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
                </svg>
                <span>Continue with Apple</span>
              </button>

              {authError && (
                <p role="alert" className="pt-1 text-xs font-medium text-red-600">
                  {authError}
                </p>
              )}
            </div>

            {/* Admin Login */}
            <div className="pt-4 border-t border-slate-200 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Admin Login
              </p>
              <button
                type="button"
                onClick={() => switchDemoAccount('demo-admin')}
                className="w-full px-4 py-2.5 text-left rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 hover:border-slate-300 transition-colors flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-slate-800 shrink-0" aria-hidden="true" />
                  <span className="text-xs font-semibold text-slate-900">
                    Demo Administrator
                  </span>
                </div>
                <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-slate-900 text-white shrink-0">
                  Admin
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

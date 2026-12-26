
import {
  Building2,
  LogOut,
  ShieldCheck,
  Mail,
  LockKeyhole,
} from 'lucide-react';

import { useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';

import {
  primaryBtnClass,
  secondaryBtnClass,
} from '../components/ui/Primitives';

import loginImage from '../assets/images/login_distribution_hub_1798207514144.jpg';

export function LoginPage() {
  const {
    login,
    loginWithEmail,
    resetPassword,
    sendVerificationEmail,
    authError,
    firebaseUser,
    profile,
    logout,
    refreshProfile,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [resetMessage, setResetMessage] = useState('');

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    setResetMessage('');

    try {
      await login();
    } finally {
      setSigningIn(false);
    }
  };

  const handleEmailLogin = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setSigningIn(true);
    setResetMessage('');

    try {
      await loginWithEmail(email, password);
    } finally {
      setSigningIn(false);
    }
  };

  const handlePasswordReset = async () => {
    setResetMessage('');

    const success = await resetPassword(email);

    if (success) {
      setResetMessage(
        'Password reset link sent. Please check your email.'
      );
    }
  };

  const handleSendVerification = async () => {
    setResetMessage('');

    const success = await sendVerificationEmail();

    if (success) {
      setResetMessage(
        'Verification email sent. Check your inbox and spam folder.'
      );
    }
  };

  const handleRefreshProfile = async () => {
    try {
      setResetMessage('');
      await refreshProfile();

      setResetMessage('Profile refreshed successfully.');
    } catch (error) {
      console.error('Profile refresh failed:', error);
      setResetMessage(
        'Profile refresh failed. Check email verification and Firestore permissions.'
      );
    }
  };

  // Signed in, but account is pending activation by Super Admin.
  if (firebaseUser && profile && profile.status !== 'active') {
    return (
      <div className="min-h-screen bg-[#F6F8FC] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-[14px] border border-[#E5EAF1] bg-white p-8">
          <div className="w-10 h-10 rounded-[10px] bg-[#172554] text-white flex items-center justify-center mb-5">
            <ShieldCheck className="w-5 h-5" />
          </div>

          <h1 className="text-[20px] font-semibold text-[#111827] tracking-tight">
            Account awaiting activation
          </h1>

          <p className="text-[13.5px] text-[#64748B] mt-2 leading-relaxed">
            You are signed in as{' '}
            <span className="font-medium text-[#111827]">
              {profile.email}
            </span>
            . Your Super Admin must assign your employee slot and activate
            your permissions before you can access the ERP workspace.
          </p>

          <div className="flex items-center gap-2.5 mt-6">
            <button
              type="button"
              onClick={handleRefreshProfile}
              className={primaryBtnClass}
            >
              Check status again
            </button>

            <button
              type="button"
              onClick={logout}
              className={secondaryBtnClass}
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F8FC] grid lg:grid-cols-2 items-stretch">
      {/* Left authentication panel */}
      <div className="flex flex-col justify-between p-8 sm:p-14 lg:p-16 bg-white border-r border-[#E5EAF1]">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-[10px] bg-[#172554] flex items-center justify-center">
            <span className="text-white font-semibold text-[15px]">
              V
            </span>
          </div>

          <span className="text-[17px] font-semibold tracking-tight text-[#172554]">
            Vantara ERP
          </span>
        </div>

        <div className="max-w-md w-full my-12">
          <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-tight text-[#111827] leading-[1.2] text-balance">
            Wholesale &amp; distribution operations, unified.
          </h1>

          <p className="text-[14.5px] text-[#64748B] mt-3 leading-relaxed">
            Sign in to manage GST and Non-GST billing, purchase registers,
            money receipts, delivery challans, Super Admin approvals,
            Tally.ERP 9 voucher mapping, and offline-capable counter POS.
          </p>

          {authError && (
            <div
              role="alert"
              className="mt-5 rounded-[10px] border border-[#DC2626]/25 bg-[#DC2626]/5 px-4 py-3 text-[13px] text-[#991B1B]"
            >
              {authError}
            </div>
          )}

          {resetMessage && (
            <div
              role="status"
              className="mt-5 rounded-[10px] border border-green-200 bg-green-50 px-4 py-3 text-[13px] text-green-800"
            >
              {resetMessage}
            </div>
          )}

          {/* Email and password login */}
          <form onSubmit={handleEmailLogin} className="mt-7 space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-[13px] font-medium text-[#334155] mb-2"
              >
                Email address
              </label>

              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8]" />

                <input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="Enter your email"
                  className="w-full h-11 rounded-[10px] border border-[#DCE3ED] bg-white pl-10 pr-4 text-[14px] text-[#111827] outline-none focus:border-[#172554] focus:ring-2 focus:ring-[#172554]/10"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-[13px] font-medium text-[#334155] mb-2"
              >
                Password
              </label>

              <div className="relative">
                <LockKeyhole className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8]" />

                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  className="w-full h-11 rounded-[10px] border border-[#DCE3ED] bg-white pl-10 pr-4 text-[14px] text-[#111827] outline-none focus:border-[#172554] focus:ring-2 focus:ring-[#172554]/10"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handlePasswordReset}
                disabled={signingIn}
                className="text-[12.5px] font-medium text-[#172554] hover:underline disabled:opacity-50"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={signingIn}
              className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#172554] hover:bg-[#1e3168] text-white text-[14px] font-medium transition-colors disabled:opacity-60"
            >
              {signingIn ? 'Signing in...' : 'Sign in with Email'}
            </button>
          </form>

          {/* Separator */}
          <div className="flex items-center gap-4 my-6">
            <div className="h-px flex-1 bg-[#E5EAF1]" />

            <span className="text-[11px] uppercase tracking-wider text-[#94A3B8]">
              Or continue with
            </span>

            <div className="h-px flex-1 bg-[#E5EAF1]" />
          </div>

          {/* Google login */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={signingIn}
            className="w-full h-11 inline-flex items-center justify-center gap-3 rounded-[10px] border border-[#DCE3ED] bg-white hover:bg-[#F8FAFC] text-[#334155] text-[14px] font-medium transition-colors disabled:opacity-60"
          >
            <svg
              className="w-4 h-4 shrink-0"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                fill="#4285F4"
                d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.28-.96 2.36-2.05 3.09v2.56h3.31c1.94-1.78 3.06-4.4 3.06-7.53 0-.62-.06-1.22-.16-1.85z"
              />
              <path
                fill="#34A853"
                d="M12.17 22c2.77 0 5.1-.92 6.8-2.48l-3.31-2.56c-.92.62-2.1.98-3.49.98-2.68 0-4.96-1.81-5.77-4.24H2.98v2.66C4.67 19.72 8.15 22 12.17 22z"
              />
              <path
                fill="#FBBC05"
                d="M6.4 13.7c-.21-.62-.33-1.28-.33-1.96s.12-1.34.33-1.96V7.12H2.98A9.82 9.82 0 0 0 2 11.74c0 1.58.38 3.07 1.05 4.39l3.35-2.43z"
              />
              <path
                fill="#EA4335"
                d="M12.17 5.54c1.51 0 2.86.52 3.93 1.53l2.94-2.94C17.27 2.48 14.94 1.5 12.17 1.5 8.15 1.5 4.67 3.78 2.98 7.12l3.42 2.66c.81-2.43 3.09-4.24 5.77-4.24z"
              />
            </svg>

            {signingIn ? 'Signing in...' : 'Continue with Google'}
          </button>

          {/* Email verification */}
          {firebaseUser && !firebaseUser.emailVerified && (
            <div className="mt-5 rounded-[10px] border border-amber-200 bg-amber-50 p-4">
              <p className="text-[13px] font-medium text-amber-900">
                Email verification required
              </p>

              <p className="text-[12px] text-amber-800 mt-1">
                Verify your email address to access your ERP workspace.
              </p>

              <button
                type="button"
                onClick={handleSendVerification}
                className="w-full mt-3 h-10 rounded-[8px] bg-amber-700 hover:bg-amber-800 text-white text-[13px] font-medium"
              >
                Send Verification Email
              </button>

              <button
                type="button"
                onClick={handleRefreshProfile}
                className="w-full mt-2 h-10 rounded-[8px] border border-amber-300 bg-white text-amber-900 text-[13px] font-medium"
              >
                I have verified — Refresh profile
              </button>
            </div>
          )}

          <p className="mt-4 text-center text-[11.5px] text-[#94A3B8]">
            Access is restricted to authorized Vantara ERP accounts.
          </p>

          <div className="mt-8 pt-6 border-t border-[#E5EAF1] grid grid-cols-3 gap-4 text-[12px]">
            <div>
              <p className="font-semibold text-[#111827] tabular-nums">
                1 Admin
              </p>
              <p className="text-[#64748B] mt-0.5">
                Approval control
              </p>
            </div>

            <div>
              <p className="font-semibold text-[#111827] tabular-nums">
                5 Staff Slots
              </p>
              <p className="text-[#64748B] mt-0.5">
                Role-based access
              </p>
            </div>

            <div>
              <p className="font-semibold text-[#111827]">
                Offline POS
              </p>
              <p className="text-[#64748B] mt-0.5">
                Sync queue ready
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[12px] text-[#64748B]">
          <Building2 className="w-3.5 h-3.5" />
          <span>Vantara Wholesale &amp; Distribution Platform</span>
        </div>
      </div>

      {/* Right architectural photography panel */}
      <div className="hidden lg:block relative overflow-hidden bg-[#172554]">
        <img
          src={loginImage}
          alt="Modern wholesale distribution warehouse"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-90"
        />

        <div className="absolute inset-0 bg-gradient-to-t from-[#172554]/90 via-[#172554]/25 to-transparent" />

        <div className="absolute bottom-0 left-0 right-0 p-12 text-white">
          <p className="text-[22px] font-semibold tracking-tight leading-snug max-w-md">
            Structured financial governance from counter billing to
            Tally.ERP 9 voucher export.
          </p>

          <p className="text-[13.5px] text-white/75 mt-3 max-w-md">
            Draft, submit, review, and approve every sales invoice,
            purchase bill, money receipt, and delivery challan with an
            immutable audit trail.
          </p>
        </div>
      </div>
    </div>
  );
}

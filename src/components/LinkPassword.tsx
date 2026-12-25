

import { useState, type FormEvent } from 'react';
import { KeyRound, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function LinkPassword() {
  const {
    firebaseUser,
    profile,
    isSuperAdmin,
    linkEmailPassword,
    authError,
  } = useAuth();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [localError, setLocalError] = useState('');

  if (!firebaseUser || !isSuperAdmin || !profile) {
    return null;
  }

  const hasPasswordProvider = firebaseUser.providerData.some(
    (provider) => provider.providerId === 'password'
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setLocalError('');
    setSuccess(false);

    if (password.length < 8) {
      setLocalError('Password must contain at least 8 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }

    setLoading(true);

    try {
      const result = await linkEmailPassword(password);

      if (result) {
        setSuccess(true);
        setPassword('');
        setConfirmPassword('');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="w-full max-w-xl rounded-2xl border border-[#E5EAF1] bg-white p-6 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#172554] text-white">
          <KeyRound className="h-5 w-5" />
        </div>

        <div>
          <h2 className="text-lg font-semibold text-[#111827]">
            Login & Security
          </h2>
          <p className="text-sm text-[#64748B]">
            Manage your Super Admin login methods.
          </p>
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[#172554]" />
          <span className="text-sm font-semibold text-[#172554]">
            Super Admin Account
          </span>
        </div>

        <p className="mt-2 text-sm text-[#64748B]">
          {firebaseUser.email}
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          {firebaseUser.providerData.map((provider) => (
            <span
              key={provider.providerId}
              className="rounded-full bg-white px-3 py-1 text-xs font-medium text-[#334155] border border-[#E5EAF1]"
            >
              {provider.providerId === 'google.com'
                ? 'Google login'
                : provider.providerId === 'password'
                  ? 'Email & Password'
                  : provider.providerId}
            </span>
          ))}
        </div>
      </div>

      {hasPasswordProvider ? (
        <div className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4">
          <div className="flex items-center gap-2 text-green-800">
            <CheckCircle2 className="h-5 w-5" />
            <span className="text-sm font-semibold">
              Email and password login is already enabled.
            </span>
          </div>
          <p className="mt-2 text-sm text-green-700">
            You can sign in using either Google or your email and password.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[#111827]">
              Create your password
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
              This adds password login to your existing Google account.
              Your Firebase account and Super Admin permissions remain the same.
            </p>
          </div>

          <div>
            <label
              htmlFor="admin-new-password"
              className="mb-2 block text-sm font-medium text-[#334155]"
            >
              New password
            </label>

            <input
              id="admin-new-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter a strong password"
              className="h-11 w-full rounded-lg border border-[#DCE3ED] px-4 text-sm outline-none focus:border-[#172554] focus:ring-2 focus:ring-[#172554]/10"
            />
          </div>

          <div>
            <label
              htmlFor="admin-confirm-password"
              className="mb-2 block text-sm font-medium text-[#334155]"
            >
              Confirm password
            </label>

            <input
              id="admin-confirm-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Enter the password again"
              className="h-11 w-full rounded-lg border border-[#DCE3ED] px-4 text-sm outline-none focus:border-[#172554] focus:ring-2 focus:ring-[#172554]/10"
            />
          </div>

          {(localError || authError) && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {localError || authError}
            </div>
          )}

          {success && (
            <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
              Password successfully added. Google login will continue working.
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#172554] px-4 text-sm font-medium text-white transition-colors hover:bg-[#1e3168] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <KeyRound className="h-4 w-4" />
            {loading ? 'Creating password...' : 'Create password'}
          </button>
        </form>
      )}
    </section>
  );
}

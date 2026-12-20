import { useState, type FormEvent } from 'react';
import { LogOut, ShieldCheck } from 'lucide-react';
import type { UserProfile } from '../lib/domain';
import { api, setAuthToken } from '../lib/api';

interface AuthPanelProps {
  user: UserProfile | null;
  needsAdminSetup: boolean;
  onAuthenticated: (user: UserProfile, token: string, adminJustClaimed?: boolean) => void;
  onProfileUpdated: (user: UserProfile) => void;
  onSignOut: () => void;
  onOpenConsole: () => void;
  headingOverride?: string;
}

export function AuthPanel({
  user,
  needsAdminSetup,
  onAuthenticated,
  onProfileUpdated,
  onSignOut,
  onOpenConsole,
  headingOverride,
}: AuthPanelProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'setup'>(
    needsAdminSetup ? 'setup' : 'login',
  );
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Profile editor state
  const [editName, setEditName] = useState(user?.fullName || '');
  const [editPhone, setEditPhone] = useState(user?.phone || '');

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (mode === 'setup') {
        const res = await api.setupAdmin({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
        });
        setAuthToken(res.token);
        onAuthenticated(res.user, res.token, true);
      } else if (mode === 'register') {
        const res = await api.register({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
        });
        setAuthToken(res.token);
        onAuthenticated(res.user, res.token, false);
      } else {
        const res = await api.login({ email: email.trim(), password });
        setAuthToken(res.token);
        onAuthenticated(res.user, res.token, false);
      }
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleProfileUpdate = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await api.updateMe({
        fullName: editName.trim(),
        phone: editPhone.trim(),
      });
      onProfileUpdated(res.user);
      setNotice('Profile saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setBusy(false);
    }
  };

  if (user) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <p className="text-xs font-medium tracking-wide text-[#C86026]">Account Profile</p>
        <h1 className="font-display mt-2 text-3xl font-semibold text-[#2C1E16]">
          {user.fullName}
        </h1>
        <p className="mt-1 text-sm text-[#6E5A4C]">
          {user.email} · Role: <span className="font-medium text-[#2C1E16] capitalize">{user.role}</span>
        </p>

        {(user.role === 'admin' || user.role === 'staff') && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#E6DDD0] bg-[#FBF0E8] p-5">
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-5 w-5 text-[#C86026]" />
              <div>
                <p className="text-sm font-semibold text-[#2C1E16]">
                  {user.role === 'admin' ? 'Administrator workspace ready' : 'Staff kitchen workspace ready'}
                </p>
                <p className="text-xs text-[#6E5A4C]">
                  Manage incoming orders, reservations, menu items, and reports.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenConsole}
              className="cursor-pointer rounded-md bg-[#2C1E16] px-4 py-2 text-xs font-medium text-[#FAF8F4] hover:bg-[#4A372B]"
            >
              Open Console
            </button>
          </div>
        )}

        <form
          onSubmit={handleProfileUpdate}
          className="mt-8 space-y-4 rounded-lg border border-[#E6DDD0] bg-white p-6"
        >
          <h2 className="font-display text-xl font-semibold text-[#2C1E16]">Personal details</h2>
          <div>
            <label htmlFor="profile-name" className="mb-1 block text-xs font-medium text-[#6E5A4C]">
              Full name
            </label>
            <input
              id="profile-name"
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2.5 text-sm text-[#2C1E16] focus:border-[#C86026] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="profile-phone" className="mb-1 block text-xs font-medium text-[#6E5A4C]">
              Phone number
            </label>
            <input
              id="profile-phone"
              type="tel"
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
              className="w-full rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2.5 text-sm text-[#2C1E16] focus:border-[#C86026] focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-md bg-[#FBEAEA] px-3 py-2 text-xs text-[#9E2A2B]">
              {error}
            </p>
          )}
          {notice && (
            <p className="rounded-md bg-[#F3F8F3] px-3 py-2 text-xs text-[#2D6A4F]">{notice}</p>
          )}

          <div className="flex items-center justify-between pt-2">
            <button
              type="submit"
              disabled={busy}
              className="cursor-pointer rounded-md bg-[#C86026] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#AD4F1C] disabled:opacity-60"
            >
              {busy ? 'Saving…' : 'Save Changes'}
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#E6DDD0] px-4 py-2.5 text-sm font-medium text-[#6E5A4C] hover:bg-[#F2ECE2] hover:text-[#2C1E16]"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </form>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-lg px-4 py-12 sm:px-6">
      <div className="mb-8">
        <p className="text-xs font-medium tracking-wide text-[#C86026]">DineEase Account</p>
        <h1 className="font-display mt-2 text-3xl font-semibold text-[#2C1E16]">
          {headingOverride ||
            (mode === 'setup'
              ? 'Create the administrator account'
              : mode === 'register'
                ? 'Create a customer account'
                : 'Sign in to DineEase')}
        </h1>
        <p className="mt-2 text-sm text-[#6E5A4C]">
          {mode === 'setup'
            ? 'First-run setup: claim the administrator login to unlock restaurant operations, staff creation, reports, and notification logs. This locks automatically once completed.'
            : mode === 'register'
              ? 'Register to track your orders, manage table reservations, and save your contact details.'
              : 'Use your registered customer, staff, or administrator credentials.'}
        </p>
      </div>

      {/* Interactive mode switcher */}
      <div
        className={`mb-6 grid gap-1 rounded-lg bg-[#F2ECE2] p-1 ${
          needsAdminSetup ? 'grid-cols-3' : 'grid-cols-2'
        }`}
      >
        {needsAdminSetup && (
          <button
            type="button"
            onClick={() => {
              setMode('setup');
              setError('');
            }}
            className={`cursor-pointer rounded-md py-2 text-xs font-medium transition-colors ${
              mode === 'setup' ? 'bg-white text-[#2C1E16] shadow-xs' : 'text-[#6E5A4C]'
            }`}
          >
            Admin Setup
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setError('');
          }}
          className={`cursor-pointer rounded-md py-2 text-xs font-medium transition-colors ${
            mode === 'login' ? 'bg-white text-[#2C1E16] shadow-xs' : 'text-[#6E5A4C]'
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('register');
            setError('');
          }}
          className={`cursor-pointer rounded-md py-2 text-xs font-medium transition-colors ${
            mode === 'register' ? 'bg-white text-[#2C1E16] shadow-xs' : 'text-[#6E5A4C]'
          }`}
        >
          Register
        </button>
      </div>

      <form
        onSubmit={handleAuthSubmit}
        className="space-y-4 rounded-lg border border-[#E6DDD0] bg-white p-6"
      >
        {(mode === 'register' || mode === 'setup') && (
          <>
            <div>
              <label htmlFor="auth-name" className="mb-1 block text-xs font-medium text-[#6E5A4C]">
                Full name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={mode === 'setup' ? 'Restaurant Administrator' : 'Juan Dela Cruz'}
                className="w-full rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2.5 text-sm text-[#2C1E16] focus:border-[#C86026] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="auth-phone" className="mb-1 block text-xs font-medium text-[#6E5A4C]">
                Phone number (optional)
              </label>
              <input
                id="auth-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0917-555-0199"
                className="w-full rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2.5 text-sm text-[#2C1E16] focus:border-[#C86026] focus:bg-white focus:outline-none"
              />
            </div>
          </>
        )}

        <div>
          <label htmlFor="auth-email" className="mb-1 block text-xs font-medium text-[#6E5A4C]">
            Email address
          </label>
          <input
            id="auth-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2.5 text-sm text-[#2C1E16] focus:border-[#C86026] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="auth-password" className="mb-1 block text-xs font-medium text-[#6E5A4C]">
            Password
          </label>
          <input
            id="auth-password"
            type="password"
            required
            minLength={mode === 'login' ? 1 : 6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === 'login' ? 'Enter your password' : 'At least 6 characters'}
            className="w-full rounded-md border border-[#E6DDD0] bg-[#FAF8F4] px-3 py-2.5 text-sm text-[#2C1E16] focus:border-[#C86026] focus:bg-white focus:outline-none"
          />
        </div>

        {error && (
          <p role="alert" className="rounded-md bg-[#FBEAEA] px-3 py-2 text-xs text-[#9E2A2B]">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full cursor-pointer rounded-md bg-[#C86026] px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-[#AD4F1C] disabled:opacity-60"
        >
          {busy
            ? 'Please wait…'
            : mode === 'setup'
              ? 'Claim Admin Account'
              : mode === 'register'
                ? 'Create Account'
                : 'Sign In'}
        </button>
      </form>
    </section>
  );
}

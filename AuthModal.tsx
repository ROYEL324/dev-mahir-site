import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { Lock, Mail, User, X } from 'lucide-react';
import { auth } from '../firebase';
import { useToast } from './Toast';

interface AuthModalProps {
  open: boolean;
  initialReferralCode?: string;
  onClose: () => void;
  onSuccess: (referralCode?: string) => void;
}

type AuthTab = 'login' | 'register' | 'forgot';

export function AuthModal({ open, initialReferralCode = '', onClose, onSuccess }: AuthModalProps) {
  const { pushToast } = useToast();
  const [tab, setTab] = useState<AuthTab>(initialReferralCode ? 'register' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState(initialReferralCode);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!open) return null;

  async function handleGoogleLogin() {
    setLoading(true);
    setErrorMsg('');
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      pushToast('Signed in successfully', 'success', 'Your account and wallet are ready.');
      onSuccess(referralCode.trim() || undefined);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setErrorMsg(msg);
      pushToast('Sign-in interrupted', 'error', msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    try {
      if (tab === 'forgot') {
        await sendPasswordResetEmail(auth, email.trim());
        pushToast('Password reset sent', 'success', 'Check your inbox for the reset link.');
        setTab('login');
      } else if (tab === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim() });
        }
        await sendEmailVerification(cred.user).catch(() => undefined);
        pushToast(
          'Account created',
          'success',
          'We sent a verification email. Please verify your email to unlock wallet & purchase actions.'
        );
        onSuccess(referralCode.trim() || undefined);
        onClose();
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        pushToast('Welcome back', 'success');
        onSuccess(referralCode.trim() || undefined);
        onClose();
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'Email/Password sign-in is not yet enabled in the Firebase Console for this project. Use Google Sign-In below, or enable Email/Password under Firebase Console -> Authentication -> Sign-in method.'
        );
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Account authentication"
    >
      <div className="glass-panel-elevated w-full max-w-md rounded-2xl p-6 space-y-5 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close authentication modal"
          className="absolute top-4 right-4 p-2 rounded-xl opacity-75 hover:opacity-100"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-1">
          <h2 className="font-display text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
            {tab === 'login' ? 'Sign In' : tab === 'register' ? 'Create Account' : 'Reset Password'}
          </h2>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Access your DEVELOPER MAHIR wallet, purchases, and referral rewards.
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleGoogleLogin}
          className="btn-interactive w-full py-3 px-4 rounded-xl text-sm font-semibold border flex items-center justify-center gap-2.5 min-h-[44px]"
          style={{
            borderColor: 'var(--border-strong)',
            backgroundColor: 'var(--bg-surface-solid)',
            color: 'var(--text-primary)',
          }}
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
            />
          </svg>
          Continue with Google
        </button>

        <div className="flex items-center gap-3 text-xs" style={{ color: 'var(--text-muted)' }}>
          <div className="h-px flex-1" style={{ backgroundColor: 'var(--border-hairline)' }} />
          <span>or with email</span>
          <div className="h-px flex-1" style={{ backgroundColor: 'var(--border-hairline)' }} />
        </div>

        <div className="flex gap-1 p-1 rounded-xl" style={{ backgroundColor: 'var(--accent-soft)' }}>
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setErrorMsg('');
            }}
            className="flex-1 py-2 text-xs font-semibold rounded-lg transition-colors"
            style={{
              backgroundColor: tab === 'login' ? 'var(--bg-surface-solid)' : 'transparent',
              color: tab === 'login' ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setErrorMsg('');
            }}
            className="flex-1 py-2 text-xs font-semibold rounded-lg transition-colors"
            style={{
              backgroundColor: tab === 'register' ? 'var(--bg-surface-solid)' : 'transparent',
              color: tab === 'register' ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            Register
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl text-xs bg-rose-500/10 border border-rose-500/30 text-rose-300 leading-relaxed">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleEmailSubmit} className="space-y-3.5">
          {tab === 'register' && (
            <label className="block space-y-1">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Full Name
              </span>
              <div className="relative">
                <User className="w-4 h-4 absolute left-3 top-3 opacity-50" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Mahir Rahman"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl text-sm border bg-transparent focus:outline-none"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                />
              </div>
            </label>
          )}

          <label className="block space-y-1">
            <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Email Address
            </span>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3 top-3 opacity-50" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl text-sm border bg-transparent focus:outline-none"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
              />
            </div>
          </label>

          {tab !== 'forgot' && (
            <label className="block space-y-1">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Password
              </span>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3 top-3 opacity-50" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl text-sm border bg-transparent focus:outline-none"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                />
              </div>
            </label>
          )}

          {tab === 'register' && (
            <label className="block space-y-1">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Referral Code (Optional)
              </span>
              <input
                type="text"
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                placeholder="e.g. MAHIR7F2A1B"
                className="w-full px-3 py-2.5 rounded-xl text-sm border bg-transparent font-mono-tabular focus:outline-none"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
              />
            </label>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-interactive w-full py-3 rounded-xl text-sm font-semibold min-h-[44px] disabled:opacity-60"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-foreground)',
            }}
          >
            {loading
              ? 'Please wait...'
              : tab === 'login'
                ? 'Sign In'
                : tab === 'register'
                  ? 'Create Account'
                  : 'Send Reset Email'}
          </button>
        </form>

        <div className="flex items-center justify-between text-xs pt-1" style={{ color: 'var(--text-muted)' }}>
          {tab !== 'forgot' ? (
            <button type="button" onClick={() => setTab('forgot')} className="hover:underline">
              Forgot password?
            </button>
          ) : (
            <button type="button" onClick={() => setTab('login')} className="hover:underline">
              Back to Login
            </button>
          )}
          <span>Protected by Firebase Auth</span>
        </div>
      </div>
    </div>
  );
}

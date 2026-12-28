import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import type { AuthUser } from '../types/store';

interface LoginPageProps {
  pendingCheckout: boolean;
  cartCount: number;
  onSuccess: (token: string, user: AuthUser) => void;
  onContinueExploring: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  pendingCheckout,
  cartCount,
  onSuccess,
  onContinueExploring,
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      if (mode === 'forgot') {
        const res = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });
        const data = await res.json();
        setInfo(data.message || data.error || 'Request processed.');
        setLoading(false);
        return;
      }

      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const body = mode === 'register' ? { fullName, phone, email, password } : { email, password };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Authentication failed.');
        setLoading(false);
        return;
      }
      onSuccess(data.token, data.user);
    } catch {
      setError('Unable to reach the server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Google sign-in could not be verified.');
        return;
      }
      onSuccess(data.token, data.user);
    } catch (err) {
      const code = err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('');
      } else {
        setError('Google sign-in was unavailable. Please continue with email and password.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <section className="flex min-h-[calc(100vh-120px)] items-center justify-center bg-[var(--bg-primary)] px-5 py-14">
      <div className="w-full max-w-md border border-[var(--border-subtle)] bg-[var(--bg-card)] p-8 sm:p-10">
        <button
          type="button"
          onClick={onContinueExploring}
          className="mb-6 inline-flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.2em] text-[var(--text-secondary)] hover:text-[var(--accent-gold)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Continue Exploring
        </button>

        <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[var(--accent-gold)]">
          Client Access
        </p>
        <h1 className="mt-2 font-display text-3xl font-normal text-[var(--text-primary)]">
          {mode === 'login' ? 'Sign In to AUVERINE' : mode === 'register' ? 'Create Your Account' : 'Reset Password'}
        </h1>
        {pendingCheckout && (
          <p className="mt-3 border border-[#B49A6A]/40 bg-[#183F32]/25 px-3 py-2 text-xs text-[#F4F0E8]">
            Sign in to complete checkout for your {cartCount} {cartCount === 1 ? 'item' : 'items'}.
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.18em] text-[var(--text-secondary)]">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.18em] text-[var(--text-secondary)]">Phone (optional)</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-[10px] uppercase tracking-[0.18em] text-[var(--text-secondary)]">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
            />
          </div>

          {mode !== 'forgot' && (
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-[10px] uppercase tracking-[0.18em] text-[var(--text-secondary)]">Password</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => { setMode('forgot'); setError(''); setInfo(''); }}
                    className="text-[10px] text-[var(--accent-gold)] hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3.5 py-2.5 pr-10 text-sm text-[var(--text-primary)] focus:border-[var(--accent-gold)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          {error && <p className="text-xs text-red-400">{error}</p>}
          {info && <p className="text-xs text-[#B49A6A]">{info}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full border border-[#183F32] bg-[#183F32] py-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F4F0E8] transition-colors hover:bg-[#B49A6A] hover:border-[#B49A6A] hover:text-[#101110] disabled:opacity-60"
          >
            {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : mode === 'register' ? 'Create Account' : 'Request Reset'}
          </button>
        </form>

        {mode !== 'forgot' && (
          <>
            <div className="my-5 flex items-center gap-3 text-[10px] uppercase tracking-[0.2em] text-[var(--text-secondary)]">
              <div className="h-px flex-1 bg-[var(--border-subtle)]" />
              or
              <div className="h-px flex-1 bg-[var(--border-subtle)]" />
            </div>

            <button
              type="button"
              disabled={googleLoading}
              onClick={handleGoogleSignIn}
              className="flex w-full items-center justify-center gap-2.5 border border-[var(--border-subtle)] bg-[var(--bg-primary)] py-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[#B49A6A] disabled:opacity-60"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              {googleLoading ? 'Connecting...' : 'Sign in with Google'}
            </button>
          </>
        )}

        <p className="mt-6 text-center text-xs text-[var(--text-secondary)]">
          {mode === 'login' ? (
            <>New to AUVERINE? <button type="button" onClick={() => { setMode('register'); setError(''); setInfo(''); }} className="text-[var(--accent-gold)] hover:underline">Create an account</button></>
          ) : (
            <>Already have an account? <button type="button" onClick={() => { setMode('login'); setError(''); setInfo(''); }} className="text-[var(--accent-gold)] hover:underline">Sign in</button></>
          )}
        </p>
      </div>
    </section>
  );
};

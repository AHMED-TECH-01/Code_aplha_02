'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Lock, Mail } from 'lucide-react';
import { apiFetch } from '@/lib/api/client';
import { useUiStore } from '@/store/ui-store';

const EVAL_ACCOUNTS = [
  { label: 'User A · Owner', email: 'alex.mercer@meridian.dev', role: 'OWNER' },
  { label: 'User B · Admin', email: 'priya.nair@meridian.dev', role: 'ADMIN' },
  { label: 'User C · Member', email: 'marcus.chen@meridian.dev', role: 'MEMBER' },
];

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const submitLogin = async (loginEmail: string, loginPass: string) => {
    setErrorMsg('');
    setLoading(true);
    try {
      const data = await apiFetch<{ user: { onboardingCompleted: boolean } }>(
        '/api/v1/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ email: loginEmail, password: loginPass }),
        }
      );
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      await queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      pushToast({ variant: 'success', title: 'Signed in to Meridian' });
      router.push(data.user.onboardingCompleted ? '/workspace' : '/onboarding');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#f8f8f7] px-4 py-12 sm:px-6">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-900 text-xs font-bold text-white">
              M
            </div>
            <span className="font-display text-base font-bold text-zinc-900">Meridian</span>
          </Link>
          <Link href="/register" className="text-xs font-medium text-blue-600 hover:underline">
            Need an account?
          </Link>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
          <h1 className="font-display text-xl font-bold text-zinc-900">Sign in to workspace</h1>
          <p className="mt-1 text-xs text-zinc-500">
            Access your projects, Kanban boards, and real-time team discussions.
          </p>

          {errorMsg && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitLogin(email, password);
            }}
            className="mt-5 space-y-4"
          >
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-zinc-700">
                Work Email
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full rounded-lg border border-zinc-300 bg-white pl-9 pr-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="block text-xs font-medium text-zinc-700">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-[11px] font-medium text-blue-600 hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-zinc-300 bg-white pl-9 pr-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <span>{loading ? 'Signing in...' : 'Sign In'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Quick Evaluation Account Fillers */}
          <div className="mt-6 border-t border-zinc-100 pt-4">
            <p className="text-[11px] font-semibold text-zinc-500">
              Quick Sign-In (Seeded Evaluation Team · Password: MeridianPass123!)
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-2">
              {EVAL_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword('MeridianPass123!');
                    submitLogin(acc.email, 'MeridianPass123!');
                  }}
                  className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-left text-xs hover:border-blue-300 hover:bg-blue-50/40"
                >
                  <span className="font-medium text-zinc-800">{acc.label}</span>
                  <span className="font-mono-tabular text-[11px] text-zinc-500">{acc.email}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

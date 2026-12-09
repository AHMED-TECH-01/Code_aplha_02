'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiFetch } from '@/lib/api/client';
import { useUiStore } from '@/store/ui-store';

function ResetPasswordForm() {
  const params = useSearchParams();
  const router = useRouter();
  const pushToast = useUiStore((s) => s.pushToast);

  const [token, setToken] = useState(params.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    try {
      await apiFetch('/api/v1/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      });
      pushToast({ variant: 'success', title: 'Password updated. Please sign in.' });
      router.push('/login');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
      <h1 className="font-display text-xl font-bold text-zinc-900">Choose a new password</h1>
      <p className="mt-1 text-xs text-zinc-500">
        Enter your reset token and a new password of at least 8 characters.
      </p>

      {errorMsg && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="reset-token" className="block text-xs font-medium text-zinc-700">
            Reset Token
          </label>
          <input
            id="reset-token"
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className="font-mono-tabular mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="reset-pass" className="block text-xs font-medium text-zinc-700">
            New Password
          </label>
          <input
            id="reset-pass"
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? 'Updating password...' : 'Update Password'}
        </button>
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#f8f8f7] px-4 py-12 sm:px-6">
      <div className="mx-auto w-full max-w-md">
        <Link href="/login" className="mb-6 inline-block text-xs font-medium text-blue-600 hover:underline">
          Back to sign in
        </Link>
        <Suspense fallback={<div className="rounded-xl border border-zinc-200 bg-white p-6 text-xs text-zinc-500">Loading reset form...</div>}>
          <ResetPasswordForm />
        </Suspense>
      </div>
    </div>
  );
}

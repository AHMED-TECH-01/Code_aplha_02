'use client';

import Link from 'next/link';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f8f8f7] px-4">
      <div className="max-w-md rounded-xl border border-zinc-200 bg-white p-6 text-center shadow-sm">
        <h1 className="font-display text-lg font-bold text-zinc-900">Something went wrong</h1>
        <p className="mt-2 text-xs text-zinc-600">
          {error.message || 'An unexpected error interrupted this view.'}
        </p>
        <div className="mt-5 flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            Try Again
          </button>
          <Link
            href="/workspace"
            className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            Workspace Home
          </Link>
        </div>
      </div>
    </div>
  );
}

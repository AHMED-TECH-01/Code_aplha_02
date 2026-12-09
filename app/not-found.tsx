import Link from 'next/link';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f8f8f7] px-4">
      <div className="max-w-md rounded-xl border border-zinc-200 bg-white p-6 text-center shadow-sm">
        <p className="font-mono-tabular text-xs font-semibold text-blue-700">404</p>
        <h1 className="font-display mt-1 text-lg font-bold text-zinc-900">Page not found</h1>
        <p className="mt-2 text-xs text-zinc-600">
          The workspace route or resource you requested does not exist.
        </p>
        <div className="mt-5 flex items-center justify-center gap-2.5">
          <Link
            href="/workspace"
            className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
          >
            Go to Workspace
          </Link>
          <Link
            href="/"
            className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}

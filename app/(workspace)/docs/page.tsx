'use client';

import { useQuery } from '@tanstack/react-query';
import { BookOpen, Lock, ShieldCheck } from 'lucide-react';
import { apiFetch } from '@/lib/api/client';

interface OpenApiSpec {
  openapi: string;
  info: { title: string; version: string; description: string };
  paths: Record<string, Record<string, { summary?: string; tags?: string[] }>>;
}

const RBAC_MATRIX = [
  { capability: 'Create / Edit Tasks, Comments, Attachments', owner: 'Yes', admin: 'Yes', member: 'Yes', viewer: 'No (403)' },
  { capability: 'Drag & Drop Tasks Across Columns', owner: 'Yes', admin: 'Yes', member: 'Yes', viewer: 'No (403)' },
  { capability: 'Create / Archive Projects & Columns', owner: 'Yes', admin: 'Yes', member: 'No (403)', viewer: 'No (403)' },
  { capability: 'Invite, Role-Update, or Remove Members', owner: 'Yes', admin: 'Yes', member: 'No (403)', viewer: 'No (403)' },
  { capability: 'Update Workspace Settings', owner: 'Yes', admin: 'Yes', member: 'No (403)', viewer: 'No (403)' },
  { capability: 'Delete Workspace', owner: 'Yes', admin: 'No (403)', member: 'No (403)', viewer: 'No (403)' },
  { capability: 'Access Another Workspace Without Membership', owner: 'No (403)', admin: 'No (403)', member: 'No (403)', viewer: 'No (403)' },
];

export default function DocsPage() {
  const { data: spec, isLoading } = useQuery({
    queryKey: ['openapi-spec'],
    queryFn: () => apiFetch<OpenApiSpec>('/api/v1/openapi'),
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="border-b border-zinc-200 pb-4">
        <div className="flex items-center gap-2 text-blue-700">
          <BookOpen className="h-4 w-4" />
          <span className="font-mono-tabular text-xs font-semibold">OpenAPI 3.1 & RBAC Reference</span>
        </div>
        <h1 className="font-display mt-1 text-2xl font-bold text-zinc-900">
          Platform API & Security Architecture
        </h1>
        <p className="mt-1 text-xs text-zinc-600">
          Live contract generated from server routes alongside workspace role enforcement rules.
        </p>
      </div>

      {/* RBAC Permission Matrix */}
      <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <div className="flex items-center gap-2 border-b border-zinc-100 px-5 py-3.5">
          <ShieldCheck className="h-4 w-4 text-emerald-700" />
          <h2 className="text-sm font-semibold text-zinc-900">Workspace Authorization Matrix</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold text-zinc-500">
                <th className="px-4 py-2.5">Capability</th>
                <th className="px-4 py-2.5">OWNER</th>
                <th className="px-4 py-2.5">ADMIN</th>
                <th className="px-4 py-2.5">MEMBER</th>
                <th className="px-4 py-2.5">VIEWER</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {RBAC_MATRIX.map((row) => (
                <tr key={row.capability}>
                  <td className="px-4 py-2.5 font-medium text-zinc-900">{row.capability}</td>
                  <td className="font-mono-tabular px-4 py-2.5 text-zinc-700">{row.owner}</td>
                  <td className="font-mono-tabular px-4 py-2.5 text-zinc-700">{row.admin}</td>
                  <td className="font-mono-tabular px-4 py-2.5 text-zinc-700">{row.member}</td>
                  <td className="font-mono-tabular px-4 py-2.5 text-zinc-700">{row.viewer}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Live OpenAPI Endpoints */}
      <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-zinc-900">REST API Endpoints (/api/v1)</h2>
          </div>
          {spec && (
            <a
              href="/api/v1/openapi"
              target="_blank"
              rel="noreferrer"
              className="font-mono-tabular text-[11px] font-medium text-blue-600 hover:underline"
            >
              Download OpenAPI JSON ({spec.info.version})
            </a>
          )}
        </div>

        {isLoading ? (
          <p className="p-5 text-xs text-zinc-500">Loading OpenAPI specification...</p>
        ) : spec ? (
          <div className="divide-y divide-zinc-100">
            {Object.entries(spec.paths).map(([path, methods]) =>
              Object.entries(methods).map(([method, op]) => (
                <div
                  key={`${method}:${path}`}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono-tabular w-14 font-bold uppercase text-blue-700">
                      {method}
                    </span>
                    <span className="font-mono-tabular font-medium text-zinc-900">{path}</span>
                  </div>
                  <span className="text-zinc-500">{op.summary || op.tags?.join(', ')}</span>
                </div>
              ))
            )}
          </div>
        ) : (
          <p className="p-5 text-xs text-zinc-500">Unable to load API specification.</p>
        )}
      </section>
    </div>
  );
}

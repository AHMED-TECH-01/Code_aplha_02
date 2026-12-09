'use client';

import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  Box,
  CheckCircle2,
  FolderKanban,
  Lock,
  Radio,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useCurrentUser } from '@/features/auth/queries';

export default function HomePage() {
  const { data: user } = useCurrentUser();

  return (
    <div className="min-h-screen bg-[#f8f8f7] text-zinc-900">
      {/* Top Navigation — 3-Zone Contract */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-900 text-xs font-bold text-white">
              M
            </div>
            <span className="font-display text-base font-bold tracking-tight text-zinc-900 whitespace-nowrap">
              Meridian
            </span>
          </div>

          <nav className="hidden items-center gap-6 text-xs font-medium text-zinc-600 md:flex">
            <a href="#capabilities" className="hover:text-zinc-900 whitespace-nowrap">
              Capabilities
            </a>
            <a href="#architecture" className="hover:text-zinc-900 whitespace-nowrap">
              Security & RBAC
            </a>
            <Link href="/login" className="hover:text-zinc-900 whitespace-nowrap">
              Workspace Demo
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            {user ? (
              <Link
                href="/workspace"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
              >
                <span>Open Workspace</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap shrink-0"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
                >
                  <span>Create Account</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main>
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 lg:pt-20">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12"
          >
            <div className="lg:col-span-7">
              <p className="font-mono-tabular text-xs font-medium text-blue-700">
                CodeAlpha Project 02 · Multi-User Engineering Collaboration
              </p>
              <h1 className="font-display mt-3 text-3xl font-bold tracking-tight text-zinc-950 sm:text-5xl sm:leading-[1.08]">
                Precision project execution across isolated workspaces and live boards.
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-zinc-600">
                Meridian unifies role-governed workspaces, ACID-backed Kanban drag-and-drop boards,
                task discussions with @mentions, signed file attachments, real-time SSE workspace
                synchronization, and an interactive 3D sprint topology inspection view.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href={user ? '/workspace' : '/login'}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-blue-700"
                >
                  <span>{user ? 'Enter Active Workspace' : 'Launch Workspace'}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-5 py-2.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
                >
                  <span>Register New Team</span>
                </Link>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-zinc-200 pt-6 text-xs text-zinc-600">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                  <span>Workspace RBAC (Owner · Admin · Member · Viewer)</span>
                </span>
                <span className="text-zinc-300" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Radio className="h-3.5 w-3.5 text-blue-600" />
                  <span>Live SSE Presence & Cache Sync</span>
                </span>
                <span className="text-zinc-300" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Box className="h-3.5 w-3.5 text-zinc-700" />
                  <span>Three.js 3D Sprint Topology</span>
                </span>
              </div>
            </div>

            {/* Structured Operational Spec Preview Card */}
            <div className="lg:col-span-5">
              <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
                  <div>
                    <p className="text-xs font-semibold text-zinc-900">
                      Meridian Core Engineering
                    </p>
                    <p className="font-mono-tabular text-[11px] text-zinc-500">
                      Seeded multi-user evaluation environment
                    </p>
                  </div>
                  <span className="font-mono-tabular text-[11px] font-medium text-blue-700">
                    MRD · SPV
                  </span>
                </div>

                <div className="mt-4 space-y-3 text-xs">
                  <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tabular font-semibold text-zinc-500">MRD-3</span>
                      <span className="font-medium text-amber-700">High · In Progress</span>
                    </div>
                    <p className="mt-1 font-medium text-zinc-900">
                      Implement fractional position rebalancing for Kanban moves
                    </p>
                    <p className="mt-1 text-[11px] text-zinc-500">
                      Assigned to Alex Mercer · Priya Nair · 2 subtasks · @mention alerts
                    </p>
                  </div>

                  <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tabular font-semibold text-zinc-500">SPV-1</span>
                      <span className="font-medium text-red-700">Urgent · In Review</span>
                    </div>
                    <p className="mt-1 font-medium text-zinc-900">
                      Harden signed attachment download tokens and path traversal guard
                    </p>
                    <p className="mt-1 text-[11px] text-zinc-500">
                      Assigned to Marcus Chen · HMAC SHA-256 · 10 MB allowlist
                    </p>
                  </div>
                </div>

                <div className="mt-4 border-t border-zinc-100 pt-3">
                  <p className="text-[11px] font-medium text-zinc-500">
                    Pre-seeded Evaluation Accounts (Sign in via /login):
                  </p>
                  <div className="font-mono-tabular mt-1.5 space-y-1 text-[11px] text-zinc-700">
                    <p>OWNER: alex.mercer@meridian.dev</p>
                    <p>ADMIN: priya.nair@meridian.dev</p>
                    <p>MEMBER: marcus.chen@meridian.dev</p>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </section>

        {/* Capabilities Grid */}
        <section id="capabilities" className="border-t border-zinc-200 bg-white py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-900">
                Engineered end-to-end for collaborative teams
              </h2>
              <p className="mt-2 text-sm text-zinc-600">
                Every workflow persists to relational storage, broadcasts workspace-scoped real-time
                events, and enforces strict server-side authorization.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  icon: FolderKanban,
                  title: 'Kanban, List, Calendar & 3D Views',
                  desc: 'Drag tasks across columns with transactional fractional ordering, switch to high-density list or monthly calendar, or inspect sprint topology in 3D.',
                },
                {
                  icon: Users,
                  title: 'Workspace Invitations & Roles',
                  desc: 'Invite teammates by email with single-use hashed tokens, role assignment, duplicate checks, and explicit accept/reject/revoke lifecycle.',
                },
                {
                  icon: Bell,
                  title: 'Deduplicated Alerts & @Mentions',
                  desc: 'Receive real-time notifications for task assignments, comment @mentions, due-soon reminders, and overdue escalations with direct deep links.',
                },
                {
                  icon: Lock,
                  title: 'Tenant & Role Isolation',
                  desc: 'Every workspace, project, board, task, comment, and attachment endpoint verifies session identity and membership permissions on the server.',
                },
                {
                  icon: Radio,
                  title: 'Workspace-Scoped SSE Stream',
                  desc: 'Live updates automatically refresh boards, task drawers, notifications, and active member presence across simultaneous browser sessions.',
                },
                {
                  icon: CheckCircle2,
                  title: 'Subtasks, Signed Files & Audit Logs',
                  desc: 'Track checklists, upload validated attachments retrieved via HMAC-signed URLs, and inspect immutable project and workspace activity logs.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-xl border border-zinc-200 bg-[#f8f8f7] p-5"
                  >
                    <Icon className="h-5 w-5 text-blue-600" />
                    <h3 className="mt-3 text-sm font-semibold text-zinc-900">{item.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">{item.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Architecture & RBAC Highlight */}
        <section id="architecture" className="border-t border-zinc-200 bg-[#f8f8f7] py-14">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6">
            <div>
              <h2 className="font-display text-lg font-bold text-zinc-900">
                Ready to test multi-user collaboration?
              </h2>
              <p className="mt-1 text-xs text-zinc-600">
                Sign in with one of the seeded workspace accounts or register two fresh users to
                verify invitations, permissions, and live board sync.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Link
                href="/login"
                className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
              >
                Sign In Now
              </Link>
              <Link
                href="/register"
                className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
              >
                Create Account
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

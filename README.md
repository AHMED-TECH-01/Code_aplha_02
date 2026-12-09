# Meridian — CodeAlpha Project Management

A full-stack, multi-user collaborative project management platform built with Next.js App Router (TypeScript), relational SQLite persistence (`node:sqlite`), role-based access control (RBAC), interactive Kanban boards, real-time SSE workspace synchronization, and an interactive Three.js 3D Sprint Topology view.

## Core Capabilities

- **Authentication & Onboarding**: Email/password registration, `scrypt` password hashing, HTTP-only session cookies, single-use password reset tokens, and guided workspace/project onboarding.
- **Multi-Tenant Workspaces & RBAC**: Workspace isolation with `OWNER`, `ADMIN`, `MEMBER`, and `VIEWER` roles enforced on every REST endpoint and SSE stream.
- **Team Invitations**: Email-bound invitations stored as SHA-256 token hashes with duplicate prevention, expiry checks, accept/reject/revoke states, and workspace notifications.
- **Projects & Multi-View Execution**:
  - **Kanban Board** (`@dnd-kit`) with transactional fractional task ordering and automatic precision rebalancing.
  - **List View** for tabular triage across stage, priority, assignees, due dates, and subtask completion.
  - **Calendar View** for monthly due-date scheduling.
  - **3D Spatial Topology** (`three`) rendering stage pylons, task chassis modules, assignee pins, and a live milestone core hub with click-to-open inspection.
  - **Project Overview & Activity Log**.
- **Task Collaboration**: Subtask checklists, validated attachments with HMAC-signed download URLs, comments with `@mentions`, deduplicated notifications, and due-soon/overdue reminder scans.
- **Real-Time Synchronization**: Workspace-scoped Server-Sent Events (`/api/v1/realtime/stream`) syncing live board updates, task edits, notifications, and active member presence.

## Seeded Evaluation Accounts

On first startup against an empty database, Meridian seeds a multi-user workspace (`Meridian Core Engineering`) with two active projects (`MRD` and `SPV`), 10 tasks, subtasks, comments, and activity logs.

| Role | Name | Email | Password |
| :--- | :--- | :--- | :--- |
| `OWNER` | Alex Mercer | `alex.mercer@meridian.dev` | `MeridianPass123!` |
| `ADMIN` | Priya Nair | `priya.nair@meridian.dev` | `MeridianPass123!` |
| `MEMBER` | Marcus Chen | `marcus.chen@meridian.dev` | `MeridianPass123!` |

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Scripts

- `npm run dev` — Run Next.js development server on port 3000
- `npm run build` — Production Next.js build
- `npm run lint` — ESLint validation
- `npx vitest run` — Run backend, RBAC, workspace isolation, and persistence integration tests

## Documentation Index

- [Architecture Overview](docs/architecture.md)
- [Database Design](docs/database-design.md)
- [API Documentation](docs/api-documentation.md)
- [Authorization Matrix](docs/authorization-matrix.md)
- [Real-Time Architecture](docs/realtime-architecture.md)
- [Security Architecture](docs/security.md)
- [Testing Guide](docs/testing-guide.md)

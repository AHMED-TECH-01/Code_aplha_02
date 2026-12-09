# Architecture Overview

Meridian uses a unified full-stack Next.js 15+ App Router architecture in TypeScript:

1. **Presentation Layer (`/app`, `/components`, `/features`, `/store`)**:
   - Server/Client App Router routes under `/app/(workspace)` wrapped in `AppShell`.
   - TanStack Query manages server-state caching, optimistic Kanban updates, and cache invalidation.
   - Zustand (`store/ui-store.ts`) manages ephemeral UI state (active workspace selection, global task drawer, search dialog, mobile navigation, and toast alerts).
   - Three.js (`components/projects/SpatialProject3D.tsx`) renders interactive 3D project topology over an isolated WebGL mount with clean GPU resource disposal.

2. **Application & API Layer (`/app/api/v1/**`)**:
   - Versioned REST Route Handlers validate request payloads with Zod (`lib/validation/schemas.ts`).
   - Centralized authorization guards (`lib/server/rbac.ts`) enforce authenticated session identity, workspace membership, private project membership, and role hierarchy (`VIEWER < MEMBER < ADMIN < OWNER`).

3. **Persistence & File Storage (`/lib/server/db.ts`, `/lib/server/queries.ts`)**:
   - Relational SQLite database via Node 22 built-in `node:sqlite` (`DatabaseSync`) configured with `PRAGMA foreign_keys = ON` and `PRAGMA journal_mode = WAL`.
   - Transactional updates (`withTransaction`) guarantee atomic project/board initialization, sequential task key increments, and conflict-safe Kanban fractional ordering.
   - Attachments are validated by MIME allowlist and byte cap, persisted under `.data/uploads/<workspaceId>/<taskId>/`, and served only via short-lived HMAC-signed download tokens.

4. **Real-Time Event Bus (`/lib/server/realtime.ts`, `/api/v1/realtime/stream`)**:
   - Workspace-scoped `EventEmitter` broadcasts mutations (`TASK_CREATED`, `TASK_MOVED`, `TASK_UPDATED`, `COMMENT_CREATED`, `NOTIFICATION_CREATED`, `MEMBER_JOINED`, `PRESENCE_SYNC`) to connected SSE clients authorized for that workspace.

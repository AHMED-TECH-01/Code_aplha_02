# Real-Time Architecture

Meridian provides live multi-user synchronization across browser sessions without relying on browser-local storage hacks.

## Transport & Authorization

- Endpoint: `GET /api/v1/realtime/stream?workspaceId=<id>&path=<currentPath>`
- On connection, the server validates the user's session (`requireSessionUser`) and verifies membership (`requireWorkspaceRole(workspaceId, user.id, 'VIEWER')`). Unauthorized requests return `401`/`403`.
- A workspace-scoped emitter (`globalThis.__meridianRealtimeBus` in `lib/server/realtime.ts`) guarantees events emitted in `workspace A` never cross into `workspace B`.

## Presence & Keepalive

- Active presence entries are tracked per workspace and cleaned up when the SSE request aborts (`req.signal`) or expires past the 90-second staleness window.
- A 20-second `: heartbeat` keeps reverse proxies and browser `EventSource` connections alive.

## Client Synchronization (`hooks/use-workspace-realtime.ts`)

- Receiving `TASK_CREATED`, `TASK_UPDATED`, `TASK_MOVED`, `TASK_DELETED`, `COLUMN_UPDATED`, `COMMENT_CREATED`, `PROJECT_UPDATED`, or `MEMBER_JOINED` selectively invalidates TanStack Query caches (`tasks`, `project`, `projects`, `task`, `activity`, `members`).
- Receiving `NOTIFICATION_CREATED` addressed to the signed-in user refreshes `/api/v1/notifications` and triggers an immediate toast notice.

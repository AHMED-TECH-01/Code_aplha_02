# REST API Documentation (`/api/v1`)

Machine-readable OpenAPI 3.1 JSON is served dynamically at `GET /api/v1/openapi` and rendered inside the in-app `/docs` route.

## Authentication & Profile
- `POST /api/v1/auth/register` — Register a user account and establish a session cookie.
- `POST /api/v1/auth/login` — Authenticate with email/password (rate-limited).
- `POST /api/v1/auth/logout` — Revoke current session.
- `POST /api/v1/auth/forgot-password` — Issue single-use password reset token.
- `POST /api/v1/auth/reset-password` — Consume reset token and update password.
- `GET / PATCH /api/v1/users/me` — Fetch or update authenticated user profile.

## Workspaces, Members & Invitations
- `GET / POST /api/v1/workspaces` — List or create workspaces.
- `GET / PATCH / DELETE /api/v1/workspaces/:workspaceId` — Read, update (`ADMIN+`), or delete (`OWNER`) workspace.
- `GET /api/v1/workspaces/:workspaceId/members` — List workspace members.
- `PATCH / DELETE /api/v1/workspaces/:workspaceId/members/:memberId` — Update member role or remove member (`ADMIN+`).
- `GET / POST /api/v1/workspaces/:workspaceId/invitations` — List or issue invitations (`ADMIN+`).
- `DELETE /api/v1/workspaces/:workspaceId/invitations/:invitationId` — Revoke pending invitation (`ADMIN+`).
- `GET /api/v1/invitations` — List pending invitations for authenticated user email.
- `POST /api/v1/invitations/:token/accept` — Accept invitation and join workspace.
- `POST /api/v1/invitations/:token/reject` — Decline invitation.

## Projects, Boards & Columns
- `GET / POST /api/v1/projects` — List accessible projects or create project with default board/columns (`ADMIN+`).
- `GET / PATCH / DELETE /api/v1/projects/:projectId` — Inspect, update, or archive project.
- `GET / POST /api/v1/projects/:projectId/boards` — List or add boards.
- `POST /api/v1/boards/:boardId/columns` — Add Kanban column.
- `PATCH /api/v1/boards/:boardId/columns/reorder` — Reorder columns.
- `PATCH / DELETE /api/v1/columns/:columnId` — Rename or archive empty column.

## Tasks, Subtasks, Comments & Attachments
- `GET / POST /api/v1/tasks` — Query tasks with filters or create task (`MEMBER+`).
- `GET / PATCH / DELETE /api/v1/tasks/:taskId` — Read full task details, update properties, or delete task.
- `PATCH /api/v1/tasks/:taskId/move` — Transactional Kanban column/position move with optimistic version check & rebalancing.
- `PATCH /api/v1/tasks/:taskId/assignees` — Replace assignees and notify newly assigned members.
- `POST /api/v1/tasks/:taskId/subtasks` & `PATCH / DELETE /api/v1/subtasks/:subtaskId` — Manage subtasks.
- `GET / POST /api/v1/tasks/:taskId/comments` & `PATCH / DELETE /api/v1/comments/:commentId` — Comments with `@mention` notifications.
- `POST /api/v1/tasks/:taskId/attachments`, `DELETE /api/v1/attachments/:attachmentId`, `GET /api/v1/attachments/:attachmentId/download?token=...` — File uploads and signed downloads.

## Notifications, Search & Real-Time
- `GET /api/v1/notifications`, `PATCH /api/v1/notifications/:id/read`, `PATCH /api/v1/notifications/read-all`, `POST /api/v1/notifications/check-due`
- `GET /api/v1/workspaces/:workspaceId/activity` & `GET /api/v1/workspaces/:workspaceId/search?q=...`
- `GET /api/v1/realtime/stream?workspaceId=...` — Server-Sent Events stream.

# Database Design

Meridian persists all collaborative entities in a normalized relational schema (`lib/server/db.ts`) with foreign keys and cascading/restrictive referential constraints enabled.

## Core Tables

- `users`: User accounts, `scrypt` password hashes, job titles, timezones, verification & onboarding flags.
- `sessions`: SHA-256 hashed session tokens with expiry timestamps (`meridian_session` HTTP-only cookie).
- `password_resets`: Single-use hashed reset tokens with expiry and `used_at` audit timestamp.
- `workspaces`: Tenant root containers with unique slug and `owner_id`.
- `workspace_members`: Composite unique `(workspace_id, user_id)` with `role` (`OWNER`, `ADMIN`, `MEMBER`, `VIEWER`).
- `workspace_invitations`: Email-bound invitations with SHA-256 `token_hash`, `status` (`PENDING`, `ACCEPTED`, `REJECTED`, `REVOKED`, `EXPIRED`), and `expires_at`.
- `projects`: Workspace-scoped projects with unique `(workspace_id, project_key)`, `visibility` (`WORKSPACE`, `PRIVATE`), `status`, and atomic `next_task_number`.
- `project_members`: Explicit access list for `PRIVATE` projects and contributor tracking.
- `boards` & `board_columns`: Default and custom Kanban boards and ordered columns (`BACKLOG`, `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`, `CUSTOM`).
- `tasks`: Workspace/project/board/column-linked tasks with `REAL` fractional `position`, optimistic locking `version`, `priority`, `status`, and `due_date`.
- `task_assignees`, `labels`, `task_labels`, `subtasks`: Normalized relationships for multi-assignee collaboration, labels, and ordered checklists.
- `task_comments`: Persisted comments with JSON `mentions`, edit state, and `client_request_id` idempotency.
- `task_attachments`: File metadata (`mime_type`, `file_size`, `storage_path`) paired with server disk storage.
- `activity_logs`: Immutable audit stream for workspace, project, and task mutations.
- `notifications`: User notifications with `dedupe_key` uniqueness index to prevent duplicate reminders or mention alerts.

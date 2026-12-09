# Authorization Matrix (RBAC)

Meridian enforces server-side Role-Based Access Control on every API route and SSE subscription via `requireSessionUser`, `requireWorkspaceRole`, `requireProjectAccess`, and `requireTaskAccess` (`lib/server/rbac.ts`).

Role hierarchy: `VIEWER (1) < MEMBER (2) < ADMIN (3) < OWNER (4)`.

| Action / Resource | OWNER | ADMIN | MEMBER | VIEWER | Non-Member |
| :--- | :---: | :---: | :---: | :---: | :---: |
| View workspace, projects, boards, tasks | Allow | Allow | Allow | Allow | **403** |
| View `PRIVATE` project without project membership | Allow | Allow | Only if in `project_members` | Only if in `project_members` | **403** |
| Create / edit / move / delete tasks | Allow | Allow | Allow | **403** | **403** |
| Manage subtasks, comments, attachments | Allow | Allow | Allow | **403** | **403** |
| Edit or delete another user's comment | Allow | Allow | **403** (own only) | **403** | **403** |
| Create / archive / configure projects & columns | Allow | Allow | **403** | **403** | **403** |
| Invite members, revoke invites, change roles | Allow | Allow | **403** | **403** | **403** |
| Update workspace name/description | Allow | Allow | **403** | **403** | **403** |
| Delete workspace | Allow | **403** | **403** | **403** | **403** |
| Subscribe to workspace SSE stream | Allow | Allow | Allow | Allow | **403** |

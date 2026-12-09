import { NextResponse } from 'next/server';

const OPENAPI_SPEC = {
  openapi: '3.1.0',
  info: {
    title: 'Meridian — CodeAlpha Project Management API',
    version: '1.0.0',
    description:
      'REST API contract for multi-user workspaces, RBAC, projects, Kanban boards, fractional task ordering, comments, attachments, notifications, and SSE real-time collaboration.',
  },
  servers: [{ url: '/api/v1', description: 'Primary API v1' }],
  paths: {
    '/health': { get: { summary: 'Health check', tags: ['System'] } },
    '/auth/register': { post: { summary: 'Register user account', tags: ['Auth'] } },
    '/auth/login': { post: { summary: 'Authenticate with email and password', tags: ['Auth'] } },
    '/auth/logout': { post: { summary: 'Revoke active session', tags: ['Auth'] } },
    '/auth/forgot-password': { post: { summary: 'Request password reset link', tags: ['Auth'] } },
    '/auth/reset-password': { post: { summary: 'Reset password using token', tags: ['Auth'] } },
    '/users/me': {
      get: { summary: 'Get authenticated profile', tags: ['Users'] },
      patch: { summary: 'Update authenticated profile', tags: ['Users'] },
    },
    '/workspaces': {
      get: { summary: 'List workspaces for current user', tags: ['Workspaces'] },
      post: { summary: 'Create a new workspace', tags: ['Workspaces'] },
    },
    '/workspaces/{workspaceId}': {
      get: { summary: 'Get workspace details', tags: ['Workspaces'] },
      patch: { summary: 'Update workspace settings (ADMIN+)', tags: ['Workspaces'] },
      delete: { summary: 'Delete workspace (OWNER)', tags: ['Workspaces'] },
    },
    '/workspaces/{workspaceId}/members': {
      get: { summary: 'List workspace members', tags: ['Members'] },
    },
    '/workspaces/{workspaceId}/members/{memberId}': {
      patch: { summary: 'Update member role (ADMIN+)', tags: ['Members'] },
      delete: { summary: 'Remove workspace member (ADMIN+)', tags: ['Members'] },
    },
    '/workspaces/{workspaceId}/invitations': {
      get: { summary: 'List workspace invitations (ADMIN+)', tags: ['Invitations'] },
      post: { summary: 'Create SHA-256 hashed invitation (ADMIN+)', tags: ['Invitations'] },
    },
    '/invitations': { get: { summary: 'List pending invitations for current user', tags: ['Invitations'] } },
    '/invitations/{token}/accept': { post: { summary: 'Accept workspace invitation', tags: ['Invitations'] } },
    '/invitations/{token}/reject': { post: { summary: 'Reject workspace invitation', tags: ['Invitations'] } },
    '/projects': {
      get: { summary: 'List authorized projects in workspace', tags: ['Projects'] },
      post: { summary: 'Create project with default board & columns', tags: ['Projects'] },
    },
    '/projects/{projectId}': {
      get: { summary: 'Get project overview, boards, and members', tags: ['Projects'] },
      patch: { summary: 'Update or archive project', tags: ['Projects'] },
      delete: { summary: 'Delete project (ADMIN+)', tags: ['Projects'] },
    },
    '/projects/{projectId}/boards': {
      get: { summary: 'List project boards & columns', tags: ['Boards'] },
      post: { summary: 'Create board in project', tags: ['Boards'] },
    },
    '/boards/{boardId}/columns': { post: { summary: 'Create column', tags: ['Columns'] } },
    '/boards/{boardId}/columns/reorder': { patch: { summary: 'Reorder board columns', tags: ['Columns'] } },
    '/columns/{columnId}': {
      patch: { summary: 'Rename or archive column', tags: ['Columns'] },
      delete: { summary: 'Archive empty column', tags: ['Columns'] },
    },
    '/tasks': {
      get: { summary: 'Query workspace/project tasks with filters', tags: ['Tasks'] },
      post: { summary: 'Create task with sequential key and notifications', tags: ['Tasks'] },
    },
    '/tasks/{taskId}': {
      get: { summary: 'Get full task details, subtasks, comments, attachments, activity', tags: ['Tasks'] },
      patch: { summary: 'Update task properties with optimistic version check', tags: ['Tasks'] },
      delete: { summary: 'Delete task', tags: ['Tasks'] },
    },
    '/tasks/{taskId}/move': {
      patch: { summary: 'Transactional fractional Kanban column/position move', tags: ['Tasks'] },
    },
    '/tasks/{taskId}/assignees': {
      patch: { summary: 'Assign workspace members and notify new assignees', tags: ['Tasks'] },
    },
    '/tasks/{taskId}/subtasks': { post: { summary: 'Add subtask checklist item', tags: ['Subtasks'] } },
    '/subtasks/{subtaskId}': {
      patch: { summary: 'Toggle or rename subtask', tags: ['Subtasks'] },
      delete: { summary: 'Delete subtask', tags: ['Subtasks'] },
    },
    '/tasks/{taskId}/comments': {
      get: { summary: 'List task comments', tags: ['Comments'] },
      post: { summary: 'Create comment with validated @mentions', tags: ['Comments'] },
    },
    '/comments/{commentId}': {
      patch: { summary: 'Edit own comment', tags: ['Comments'] },
      delete: { summary: 'Delete own comment or as ADMIN+', tags: ['Comments'] },
    },
    '/tasks/{taskId}/attachments': {
      post: { summary: 'Upload validated attachment to task', tags: ['Attachments'] },
    },
    '/attachments/{attachmentId}/download': {
      get: { summary: 'Download attachment via short-lived HMAC signed URL', tags: ['Attachments'] },
    },
    '/notifications': { get: { summary: 'List user notifications & unread count', tags: ['Notifications'] } },
    '/notifications/{notificationId}/read': { patch: { summary: 'Mark notification read', tags: ['Notifications'] } },
    '/notifications/read-all': { patch: { summary: 'Mark all notifications read', tags: ['Notifications'] } },
    '/notifications/check-due': { post: { summary: 'Run idempotent due-soon & overdue reminder scan', tags: ['Notifications'] } },
    '/realtime/stream': { get: { summary: 'Subscribe to workspace-scoped SSE realtime events', tags: ['Realtime'] } },
  },
};

export async function GET() {
  return NextResponse.json(OPENAPI_SPEC);
}

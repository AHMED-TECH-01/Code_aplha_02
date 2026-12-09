import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().trim().email('Valid email required').max(254),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128),
  fullName: z.string().trim().min(2, 'Full name required').max(100),
  jobTitle: z.string().trim().max(100).optional(),
  timezone: z.string().trim().max(64).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email required'),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Valid email required'),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(16, 'Valid reset token required'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  jobTitle: z.string().trim().max(100).nullable().optional(),
  timezone: z.string().trim().min(2).max(64).optional(),
  avatarUrl: z.string().trim().max(500).nullable().optional(),
  onboardingCompleted: z.boolean().optional(),
});

export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2, 'Workspace name must be at least 2 characters').max(80),
  description: z.string().trim().max(500).optional(),
});

export const updateWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(500).nullable().optional(),
});

export const inviteMemberSchema = z.object({
  email: z.string().trim().email('Valid email required').max(254),
  role: z.enum(['ADMIN', 'MEMBER', 'VIEWER']).default('MEMBER'),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(['ADMIN', 'MEMBER', 'VIEWER']),
});

export const createProjectSchema = z.object({
  workspaceId: z.string().uuid(),
  name: z.string().trim().min(2, 'Project name required').max(100),
  projectKey: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9]{1,7}$/, 'Project key must be 2–8 uppercase letters/numbers'),
  description: z.string().trim().max(2000).optional(),
  status: z.enum(['ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED']).default('ACTIVE'),
  visibility: z.enum(['WORKSPACE', 'PRIVATE']).default('WORKSPACE'),
  startDate: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  memberIds: z.array(z.string().uuid()).optional(),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  status: z.enum(['ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED']).optional(),
  visibility: z.enum(['WORKSPACE', 'PRIVATE']).optional(),
  startDate: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
});

export const createColumnSchema = z.object({
  name: z.string().trim().min(1, 'Column name required').max(60),
  statusKey: z
    .enum(['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'CUSTOM'])
    .default('CUSTOM'),
});

export const updateColumnSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  statusKey: z.enum(['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'CUSTOM']).optional(),
  isArchived: z.boolean().optional(),
});

export const reorderColumnsSchema = z.object({
  columnIds: z.array(z.string().uuid()).min(1),
});

export const createTaskSchema = z.object({
  workspaceId: z.string().uuid(),
  projectId: z.string().uuid(),
  boardId: z.string().uuid(),
  columnId: z.string().uuid(),
  title: z.string().trim().min(1, 'Task title required').max(200),
  description: z.string().trim().max(10000).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
  startDate: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  assigneeIds: z.array(z.string().uuid()).max(20).optional(),
  labelIds: z.array(z.string().uuid()).max(15).optional(),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(10000).nullable().optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  status: z.enum(['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE']).optional(),
  columnId: z.string().uuid().optional(),
  startDate: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  isArchived: z.boolean().optional(),
  labelIds: z.array(z.string().uuid()).max(15).optional(),
  version: z.number().int().positive().optional(),
});

export const moveTaskSchema = z.object({
  targetColumnId: z.string().uuid(),
  prevPosition: z.number().finite().nullable().optional(),
  nextPosition: z.number().finite().nullable().optional(),
  expectedVersion: z.number().int().positive().optional(),
});

export const updateTaskAssigneesSchema = z.object({
  assigneeIds: z.array(z.string().uuid()).max(20),
});

export const createSubtaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
});

export const updateSubtaskSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  isCompleted: z.boolean().optional(),
});

export const createCommentSchema = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(4000),
  mentionUserIds: z.array(z.string().uuid()).max(20).optional(),
  clientRequestId: z.string().max(100).optional(),
});

export const updateCommentSchema = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(4000),
});

export const createLabelSchema = z.object({
  workspaceId: z.string().uuid(),
  name: z.string().trim().min(1).max(40),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Hex color required'),
});

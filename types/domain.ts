export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';
export type ProjectStatus = 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'ARCHIVED';
export type ProjectVisibility = 'WORKSPACE' | 'PRIVATE';
export type ProjectMemberRole = 'LEAD' | 'MEMBER' | 'VIEWER';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type TaskStatus = 'BACKLOG' | 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE';
export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'REVOKED' | 'EXPIRED';

export type NotificationType =
  | 'TASK_ASSIGNED'
  | 'TASK_UPDATED'
  | 'TASK_DUE_SOON'
  | 'TASK_OVERDUE'
  | 'COMMENT_MENTION'
  | 'PROJECT_INVITATION'
  | 'WORKSPACE_INVITATION'
  | 'PROJECT_ACTIVITY';

export type RealtimeEventType =
  | 'TASK_CREATED'
  | 'TASK_UPDATED'
  | 'TASK_MOVED'
  | 'TASK_DELETED'
  | 'COLUMN_UPDATED'
  | 'COMMENT_CREATED'
  | 'COMMENT_UPDATED'
  | 'COMMENT_DELETED'
  | 'PROJECT_UPDATED'
  | 'MEMBER_JOINED'
  | 'MEMBER_REMOVED'
  | 'NOTIFICATION_CREATED'
  | 'PRESENCE_SYNC';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  jobTitle: string | null;
  timezone: string;
  emailVerified: boolean;
  onboardingCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  avatarUrl: string | null;
  ownerId: string;
  role: WorkspaceRole;
  memberCount: number;
  projectCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMemberItem {
  id: string;
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
  joinedAt: string;
  user: {
    id: string;
    email: string;
    fullName: string;
    avatarUrl: string | null;
    jobTitle: string | null;
    timezone: string;
  };
}

export interface WorkspaceInvitationItem {
  id: string;
  workspaceId: string;
  workspaceName?: string;
  email: string;
  role: WorkspaceRole;
  status: InvitationStatus;
  invitedBy: string;
  inviterName?: string;
  expiresAt: string;
  createdAt: string;
  respondedAt: string | null;
}

export interface ProjectSummary {
  id: string;
  workspaceId: string;
  name: string;
  projectKey: string;
  description: string | null;
  status: ProjectStatus;
  visibility: ProjectVisibility;
  startDate: string | null;
  dueDate: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  taskCounts: {
    total: number;
    backlog: number;
    todo: number;
    inProgress: number;
    inReview: number;
    done: number;
    overdue: number;
  };
  memberCount: number;
  defaultBoardId: string | null;
}

export interface BoardSummary {
  id: string;
  projectId: string;
  workspaceId: string;
  name: string;
  description: string | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BoardColumnItem {
  id: string;
  boardId: string;
  workspaceId: string;
  name: string;
  statusKey: TaskStatus | 'CUSTOM';
  position: number;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LabelItem {
  id: string;
  workspaceId: string;
  name: string;
  color: string;
}

export interface SubtaskItem {
  id: string;
  taskId: string;
  title: string;
  isCompleted: boolean;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskAssigneeUser {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  jobTitle: string | null;
}

export interface TaskItem {
  id: string;
  workspaceId: string;
  projectId: string;
  projectKey?: string;
  projectName?: string;
  boardId: string;
  columnId: string;
  taskNumber: number;
  taskKey: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  position: number;
  reporterId: string;
  reporterName?: string;
  startDate: string | null;
  dueDate: string | null;
  isArchived: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
  assignees: TaskAssigneeUser[];
  labels: LabelItem[];
  subtaskCount: number;
  completedSubtaskCount: number;
  commentCount: number;
  attachmentCount: number;
}

export interface TaskCommentItem {
  id: string;
  taskId: string;
  workspaceId: string;
  authorId: string;
  author: {
    id: string;
    fullName: string;
    email: string;
    avatarUrl: string | null;
    jobTitle: string | null;
  };
  body: string;
  mentions: string[];
  isEdited: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TaskAttachmentItem {
  id: string;
  taskId: string;
  workspaceId: string;
  uploadedBy: string;
  uploaderName: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  downloadUrl: string;
  createdAt: string;
}

export interface ActivityLogItem {
  id: string;
  workspaceId: string;
  projectId: string | null;
  projectName?: string | null;
  taskId: string | null;
  taskKey?: string | null;
  actorId: string;
  actorName: string;
  actorAvatarUrl: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  workspaceId: string;
  recipientId: string;
  actorId: string | null;
  actorName: string | null;
  type: NotificationType;
  title: string;
  message: string;
  deepLink: string;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface PresenceMember {
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  activePath: string;
  lastSeen: string;
}

export interface RealtimeEventEnvelope {
  eventId: string;
  type: RealtimeEventType;
  workspaceId: string;
  projectId?: string;
  taskId?: string;
  actorId?: string;
  payload: Record<string, unknown>;
  occurredAt: string;
}

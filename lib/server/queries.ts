import type {
  ActivityLogItem,
  BoardColumnItem,
  BoardSummary,
  LabelItem,
  NotificationItem,
  ProjectSummary,
  SubtaskItem,
  TaskAttachmentItem,
  TaskCommentItem,
  TaskItem,
  TaskPriority,
  TaskStatus,
  WorkspaceMemberItem,
  WorkspaceRole,
  WorkspaceSummary,
} from '@/types/domain';
import { getDb } from './db';
import { signDownloadToken } from './security';

export function listWorkspacesForUser(userId: string): WorkspaceSummary[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT w.id, w.name, w.slug, w.description, w.avatar_url, w.owner_id,
              wm.role, w.created_at, w.updated_at,
              (SELECT COUNT(*) FROM workspace_members m WHERE m.workspace_id = w.id) AS member_count,
              (SELECT COUNT(*) FROM projects p WHERE p.workspace_id = w.id AND p.status != 'ARCHIVED') AS project_count
       FROM workspaces w
       JOIN workspace_members wm ON wm.workspace_id = w.id
       WHERE wm.user_id = ?
       ORDER BY w.created_at ASC`
    )
    .all(userId) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    slug: String(r.slug),
    description: r.description ? String(r.description) : null,
    avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
    ownerId: String(r.owner_id),
    role: String(r.role) as WorkspaceRole,
    memberCount: Number(r.member_count || 0),
    projectCount: Number(r.project_count || 0),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

export function listWorkspaceMembers(workspaceId: string): WorkspaceMemberItem[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT wm.id, wm.workspace_id, wm.user_id, wm.role, wm.joined_at,
              u.email, u.full_name, u.avatar_url, u.job_title, u.timezone
       FROM workspace_members wm
       JOIN users u ON u.id = wm.user_id
       WHERE wm.workspace_id = ?
       ORDER BY CASE wm.role WHEN 'OWNER' THEN 1 WHEN 'ADMIN' THEN 2 WHEN 'MEMBER' THEN 3 ELSE 4 END, u.full_name ASC`
    )
    .all(workspaceId) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    workspaceId: String(r.workspace_id),
    userId: String(r.user_id),
    role: String(r.role) as WorkspaceRole,
    joinedAt: String(r.joined_at),
    user: {
      id: String(r.user_id),
      email: String(r.email),
      fullName: String(r.full_name),
      avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
      jobTitle: r.job_title ? String(r.job_title) : null,
      timezone: String(r.timezone),
    },
  }));
}

export function listProjectsInWorkspace(
  workspaceId: string,
  userId: string,
  wsRole: WorkspaceRole,
  includeArchived = false
): ProjectSummary[] {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const rows = db
    .prepare(
      `SELECT p.*,
        (SELECT b.id FROM boards b WHERE b.project_id = p.id ORDER BY b.is_default DESC, b.created_at ASC LIMIT 1) AS default_board_id,
        (SELECT COUNT(*) FROM project_members pm WHERE pm.project_id = p.id) AS member_count,
        (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.is_archived = 0) AS total_tasks,
        (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.is_archived = 0 AND t.status = 'BACKLOG') AS backlog_count,
        (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.is_archived = 0 AND t.status = 'TODO') AS todo_count,
        (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.is_archived = 0 AND t.status = 'IN_PROGRESS') AS in_progress_count,
        (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.is_archived = 0 AND t.status = 'IN_REVIEW') AS in_review_count,
        (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.is_archived = 0 AND t.status = 'DONE') AS done_count,
        (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.is_archived = 0 AND t.status != 'DONE' AND t.due_date IS NOT NULL AND t.due_date < ?) AS overdue_count
       FROM projects p
       WHERE p.workspace_id = ?
         ${includeArchived ? '' : "AND p.status != 'ARCHIVED'"}
         AND (
           p.visibility = 'WORKSPACE'
           OR ? IN ('OWNER', 'ADMIN')
           OR EXISTS (SELECT 1 FROM project_members pm2 WHERE pm2.project_id = p.id AND pm2.user_id = ?)
         )
       ORDER BY p.created_at DESC`
    )
    .all(today, workspaceId, wsRole, userId) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    workspaceId: String(r.workspace_id),
    name: String(r.name),
    projectKey: String(r.project_key),
    description: r.description ? String(r.description) : null,
    status: String(r.status) as ProjectSummary['status'],
    visibility: String(r.visibility) as ProjectSummary['visibility'],
    startDate: r.start_date ? String(r.start_date) : null,
    dueDate: r.due_date ? String(r.due_date) : null,
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    defaultBoardId: r.default_board_id ? String(r.default_board_id) : null,
    memberCount: Number(r.member_count || 0),
    taskCounts: {
      total: Number(r.total_tasks || 0),
      backlog: Number(r.backlog_count || 0),
      todo: Number(r.todo_count || 0),
      inProgress: Number(r.in_progress_count || 0),
      inReview: Number(r.in_review_count || 0),
      done: Number(r.done_count || 0),
      overdue: Number(r.overdue_count || 0),
    },
  }));
}

export function getBoardsWithColumns(projectId: string): Array<BoardSummary & { columns: BoardColumnItem[] }> {
  const db = getDb();
  const boards = db
    .prepare(`SELECT * FROM boards WHERE project_id = ? ORDER BY is_default DESC, created_at ASC`)
    .all(projectId) as Record<string, unknown>[];

  return boards.map((b) => {
    const cols = db
      .prepare(
        `SELECT * FROM board_columns WHERE board_id = ? AND is_archived = 0 ORDER BY position ASC`
      )
      .all(String(b.id)) as Record<string, unknown>[];

    return {
      id: String(b.id),
      projectId: String(b.project_id),
      workspaceId: String(b.workspace_id),
      name: String(b.name),
      description: b.description ? String(b.description) : null,
      isDefault: Boolean(b.is_default),
      createdAt: String(b.created_at),
      updatedAt: String(b.updated_at),
      columns: cols.map((c) => ({
        id: String(c.id),
        boardId: String(c.board_id),
        workspaceId: String(c.workspace_id),
        name: String(c.name),
        statusKey: String(c.status_key) as BoardColumnItem['statusKey'],
        position: Number(c.position),
        isArchived: Boolean(c.is_archived),
        createdAt: String(c.created_at),
        updatedAt: String(c.updated_at),
      })),
    };
  });
}

export function hydrateTasks(taskRows: Record<string, unknown>[]): TaskItem[] {
  if (taskRows.length === 0) return [];
  const db = getDb();
  const ids = taskRows.map((t) => String(t.id));
  const placeholders = ids.map(() => '?').join(',');

  const assigneeRows = db
    .prepare(
      `SELECT ta.task_id, u.id, u.full_name, u.email, u.avatar_url, u.job_title
       FROM task_assignees ta
       JOIN users u ON u.id = ta.user_id
       WHERE ta.task_id IN (${placeholders})`
    )
    .all(...ids) as Record<string, unknown>[];

  const labelRows = db
    .prepare(
      `SELECT tl.task_id, l.id, l.workspace_id, l.name, l.color
       FROM task_labels tl
       JOIN labels l ON l.id = tl.label_id
       WHERE tl.task_id IN (${placeholders})`
    )
    .all(...ids) as Record<string, unknown>[];

  const assigneeMap = new Map<string, TaskItem['assignees']>();
  for (const r of assigneeRows) {
    const tid = String(r.task_id);
    const list = assigneeMap.get(tid) || [];
    list.push({
      id: String(r.id),
      fullName: String(r.full_name),
      email: String(r.email),
      avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
      jobTitle: r.job_title ? String(r.job_title) : null,
    });
    assigneeMap.set(tid, list);
  }

  const labelMap = new Map<string, LabelItem[]>();
  for (const r of labelRows) {
    const tid = String(r.task_id);
    const list = labelMap.get(tid) || [];
    list.push({
      id: String(r.id),
      workspaceId: String(r.workspace_id),
      name: String(r.name),
      color: String(r.color),
    });
    labelMap.set(tid, list);
  }

  return taskRows.map((r) => {
    const id = String(r.id);
    return {
      id,
      workspaceId: String(r.workspace_id),
      projectId: String(r.project_id),
      projectKey: r.project_key ? String(r.project_key) : undefined,
      projectName: r.project_name ? String(r.project_name) : undefined,
      boardId: String(r.board_id),
      columnId: String(r.column_id),
      taskNumber: Number(r.task_number),
      taskKey: String(r.task_key),
      title: String(r.title),
      description: r.description ? String(r.description) : null,
      priority: String(r.priority) as TaskPriority,
      status: String(r.status) as TaskStatus,
      position: Number(r.position),
      reporterId: String(r.reporter_id),
      reporterName: r.reporter_name ? String(r.reporter_name) : undefined,
      startDate: r.start_date ? String(r.start_date) : null,
      dueDate: r.due_date ? String(r.due_date) : null,
      isArchived: Boolean(r.is_archived),
      version: Number(r.version),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
      assignees: assigneeMap.get(id) || [],
      labels: labelMap.get(id) || [],
      subtaskCount: Number(r.subtask_count || 0),
      completedSubtaskCount: Number(r.completed_subtask_count || 0),
      commentCount: Number(r.comment_count || 0),
      attachmentCount: Number(r.attachment_count || 0),
    };
  });
}

export function listTasksQuery(params: {
  workspaceId: string;
  projectId?: string;
  boardId?: string;
  assigneeId?: string;
  priority?: string;
  status?: string;
  search?: string;
  includeArchived?: boolean;
}): TaskItem[] {
  const db = getDb();
  const clauses: string[] = ['t.workspace_id = ?'];
  const values: unknown[] = [params.workspaceId];

  if (!params.includeArchived) {
    clauses.push('t.is_archived = 0');
  }
  if (params.projectId) {
    clauses.push('t.project_id = ?');
    values.push(params.projectId);
  }
  if (params.boardId) {
    clauses.push('t.board_id = ?');
    values.push(params.boardId);
  }
  if (params.priority) {
    clauses.push('t.priority = ?');
    values.push(params.priority);
  }
  if (params.status) {
    clauses.push('t.status = ?');
    values.push(params.status);
  }
  if (params.assigneeId) {
    clauses.push('EXISTS (SELECT 1 FROM task_assignees ta2 WHERE ta2.task_id = t.id AND ta2.user_id = ?)');
    values.push(params.assigneeId);
  }
  if (params.search && params.search.trim().length > 0) {
    const q = `%${params.search.trim().toLowerCase()}%`;
    clauses.push('(LOWER(t.title) LIKE ? OR LOWER(t.task_key) LIKE ? OR LOWER(COALESCE(t.description, "")) LIKE ?)');
    values.push(q, q, q);
  }

  const rows = db
    .prepare(
      `SELECT t.*, p.project_key, p.name AS project_name, u.full_name AS reporter_name,
              (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id) AS subtask_count,
              (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id AND s.is_completed = 1) AS completed_subtask_count,
              (SELECT COUNT(*) FROM task_comments c WHERE c.task_id = t.id) AS comment_count,
              (SELECT COUNT(*) FROM task_attachments a WHERE a.task_id = t.id) AS attachment_count
       FROM tasks t
       JOIN projects p ON p.id = t.project_id
       JOIN users u ON u.id = t.reporter_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY t.position ASC, t.created_at ASC`
    )
    .all(...values) as Record<string, unknown>[];

  return hydrateTasks(rows);
}

export function getTaskDetails(taskId: string, viewerUserId: string) {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT t.*, p.project_key, p.name AS project_name, u.full_name AS reporter_name,
              (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id) AS subtask_count,
              (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id AND s.is_completed = 1) AS completed_subtask_count,
              (SELECT COUNT(*) FROM task_comments c WHERE c.task_id = t.id) AS comment_count,
              (SELECT COUNT(*) FROM task_attachments a WHERE a.task_id = t.id) AS attachment_count
       FROM tasks t
       JOIN projects p ON p.id = t.project_id
       JOIN users u ON u.id = t.reporter_id
       WHERE t.id = ?`
    )
    .get(taskId) as Record<string, unknown> | undefined;

  if (!row) return null;
  const [task] = hydrateTasks([row]);

  const subtasks = (
    db
      .prepare(`SELECT * FROM subtasks WHERE task_id = ? ORDER BY position ASC, created_at ASC`)
      .all(taskId) as Record<string, unknown>[]
  ).map(
    (s): SubtaskItem => ({
      id: String(s.id),
      taskId: String(s.task_id),
      title: String(s.title),
      isCompleted: Boolean(s.is_completed),
      position: Number(s.position),
      createdAt: String(s.created_at),
      updatedAt: String(s.updated_at),
    })
  );

  const comments = listTaskComments(taskId);
  const attachments = listTaskAttachments(taskId, viewerUserId);
  const activity = listActivityLogs({ workspaceId: task.workspaceId, taskId, limit: 30 });

  return { task, subtasks, comments, attachments, activity };
}

export function listTaskComments(taskId: string): TaskCommentItem[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT c.*, u.full_name, u.email, u.avatar_url, u.job_title
       FROM task_comments c
       JOIN users u ON u.id = c.author_id
       WHERE c.task_id = ?
       ORDER BY c.created_at ASC`
    )
    .all(taskId) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    taskId: String(r.task_id),
    workspaceId: String(r.workspace_id),
    authorId: String(r.author_id),
    author: {
      id: String(r.author_id),
      fullName: String(r.full_name),
      email: String(r.email),
      avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
      jobTitle: r.job_title ? String(r.job_title) : null,
    },
    body: String(r.body),
    mentions: JSON.parse(String(r.mentions_json || '[]')),
    isEdited: Boolean(r.is_edited),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

export function listTaskAttachments(taskId: string, viewerUserId: string): TaskAttachmentItem[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT a.*, u.full_name AS uploader_name
       FROM task_attachments a
       JOIN users u ON u.id = a.uploaded_by
       WHERE a.task_id = ?
       ORDER BY a.created_at DESC`
    )
    .all(taskId) as Record<string, unknown>[];

  const exp = Date.now() + 1000 * 60 * 15; // 15-minute signed URL
  return rows.map((r) => {
    const id = String(r.id);
    const sig = signDownloadToken(id, viewerUserId, exp);
    return {
      id,
      taskId: String(r.task_id),
      workspaceId: String(r.workspace_id),
      uploadedBy: String(r.uploaded_by),
      uploaderName: String(r.uploader_name),
      fileName: String(r.file_name),
      mimeType: String(r.mime_type),
      fileSize: Number(r.file_size),
      downloadUrl: `/api/v1/attachments/${id}/download?token=${encodeURIComponent(sig)}`,
      createdAt: String(r.created_at),
    };
  });
}

export function listActivityLogs(params: {
  workspaceId: string;
  projectId?: string;
  taskId?: string;
  limit?: number;
}): ActivityLogItem[] {
  const db = getDb();
  const clauses = ['a.workspace_id = ?'];
  const values: unknown[] = [params.workspaceId];

  if (params.projectId) {
    clauses.push('a.project_id = ?');
    values.push(params.projectId);
  }
  if (params.taskId) {
    clauses.push('a.task_id = ?');
    values.push(params.taskId);
  }

  const limit = Math.min(Math.max(params.limit || 40, 1), 100);
  values.push(limit);

  const rows = db
    .prepare(
      `SELECT a.*, u.full_name AS actor_name, u.avatar_url AS actor_avatar_url,
              p.name AS project_name, t.task_key
       FROM activity_logs a
       JOIN users u ON u.id = a.actor_id
       LEFT JOIN projects p ON p.id = a.project_id
       LEFT JOIN tasks t ON t.id = a.task_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY a.created_at DESC
       LIMIT ?`
    )
    .all(...values) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    workspaceId: String(r.workspace_id),
    projectId: r.project_id ? String(r.project_id) : null,
    projectName: r.project_name ? String(r.project_name) : null,
    taskId: r.task_id ? String(r.task_id) : null,
    taskKey: r.task_key ? String(r.task_key) : null,
    actorId: String(r.actor_id),
    actorName: String(r.actor_name),
    actorAvatarUrl: r.actor_avatar_url ? String(r.actor_avatar_url) : null,
    action: String(r.action),
    entityType: String(r.entity_type),
    entityId: String(r.entity_id),
    metadata: JSON.parse(String(r.metadata_json || '{}')),
    createdAt: String(r.created_at),
  }));
}

export function listUserNotifications(userId: string, limit = 50): {
  items: NotificationItem[];
  unreadCount: number;
} {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT n.*, u.full_name AS actor_name
       FROM notifications n
       LEFT JOIN users u ON u.id = n.actor_id
       WHERE n.recipient_id = ?
       ORDER BY n.created_at DESC
       LIMIT ?`
    )
    .all(userId, limit) as Record<string, unknown>[];

  const unreadRow = db
    .prepare(`SELECT COUNT(*) AS cnt FROM notifications WHERE recipient_id = ? AND is_read = 0`)
    .get(userId) as { cnt: number };

  return {
    items: rows.map((r) => ({
      id: String(r.id),
      workspaceId: String(r.workspace_id),
      recipientId: String(r.recipient_id),
      actorId: r.actor_id ? String(r.actor_id) : null,
      actorName: r.actor_name ? String(r.actor_name) : null,
      type: String(r.type) as NotificationItem['type'],
      title: String(r.title),
      message: String(r.message),
      deepLink: String(r.deep_link),
      isRead: Boolean(r.is_read),
      readAt: r.read_at ? String(r.read_at) : null,
      createdAt: String(r.created_at),
    })),
    unreadCount: Number(unreadRow?.cnt || 0),
  };
}

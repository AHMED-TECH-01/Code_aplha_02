import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './security';

declare global {
  var __meridianDb: DatabaseSync | undefined;
  var __meridianDbPath: string | undefined;
}

const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  avatar_url TEXT,
  job_title TEXT,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  email_verified INTEGER NOT NULL DEFAULT 1,
  onboarding_completed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS password_resets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  avatar_url TEXT,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS workspace_members (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('OWNER','ADMIN','MEMBER','VIEWER')),
  joined_at TEXT NOT NULL,
  UNIQUE(workspace_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_ws_members_user ON workspace_members(user_id);

CREATE TABLE IF NOT EXISTS workspace_invitations (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('ADMIN','MEMBER','VIEWER')),
  token_hash TEXT NOT NULL UNIQUE,
  invited_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK(status IN ('PENDING','ACCEPTED','REJECTED','REVOKED','EXPIRED')),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  responded_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_ws_invitations_email ON workspace_invitations(email);
CREATE INDEX IF NOT EXISTS idx_ws_invitations_ws ON workspace_invitations(workspace_id);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  project_key TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL CHECK(status IN ('ACTIVE','ON_HOLD','COMPLETED','ARCHIVED')) DEFAULT 'ACTIVE',
  visibility TEXT NOT NULL CHECK(visibility IN ('WORKSPACE','PRIVATE')) DEFAULT 'WORKSPACE',
  start_date TEXT,
  due_date TEXT,
  next_task_number INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(workspace_id, project_key)
);
CREATE INDEX IF NOT EXISTS idx_projects_ws ON projects(workspace_id);

CREATE TABLE IF NOT EXISTS project_members (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('LEAD','MEMBER','VIEWER')),
  added_at TEXT NOT NULL,
  UNIQUE(project_id, user_id)
);

CREATE TABLE IF NOT EXISTS boards (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  is_default INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_boards_project ON boards(project_id);

CREATE TABLE IF NOT EXISTS board_columns (
  id TEXT PRIMARY KEY,
  board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  status_key TEXT NOT NULL CHECK(status_key IN ('BACKLOG','TODO','IN_PROGRESS','IN_REVIEW','DONE','CUSTOM')),
  position REAL NOT NULL,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_columns_board ON board_columns(board_id, position);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  column_id TEXT NOT NULL REFERENCES board_columns(id) ON DELETE RESTRICT,
  task_number INTEGER NOT NULL,
  task_key TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  priority TEXT NOT NULL CHECK(priority IN ('LOW','MEDIUM','HIGH','URGENT')) DEFAULT 'MEDIUM',
  status TEXT NOT NULL CHECK(status IN ('BACKLOG','TODO','IN_PROGRESS','IN_REVIEW','DONE')) DEFAULT 'TODO',
  position REAL NOT NULL,
  reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  start_date TEXT,
  due_date TEXT,
  is_archived INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(project_id, task_number)
);
CREATE INDEX IF NOT EXISTS idx_tasks_ws ON tasks(workspace_id);
CREATE INDEX IF NOT EXISTS idx_tasks_col_pos ON tasks(column_id, position);
CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id);

CREATE TABLE IF NOT EXISTS task_assignees (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_at TEXT NOT NULL,
  UNIQUE(task_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_task_assignees_user ON task_assignees(user_id);

CREATE TABLE IF NOT EXISTS labels (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(workspace_id, name)
);

CREATE TABLE IF NOT EXISTS task_labels (
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  label_id TEXT NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
  PRIMARY KEY(task_id, label_id)
);

CREATE TABLE IF NOT EXISTS subtasks (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  is_completed INTEGER NOT NULL DEFAULT 0,
  position REAL NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_subtasks_task ON subtasks(task_id, position);

CREATE TABLE IF NOT EXISTS task_comments (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  mentions_json TEXT NOT NULL DEFAULT '[]',
  is_edited INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_comments_task ON task_comments(task_id, created_at);

CREATE TABLE IF NOT EXISTS task_attachments (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  storage_path TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attachments_task ON task_attachments(task_id);

CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
  task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activity_ws ON activity_logs(workspace_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_project ON activity_logs(project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  deep_link TEXT NOT NULL,
  dedupe_key TEXT UNIQUE,
  is_read INTEGER NOT NULL DEFAULT 0,
  read_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notif_recipient ON notifications(recipient_id, is_read, created_at DESC);
`;

function getDbLocation(): string {
  if (process.env.DATABASE_PATH) {
    return path.resolve(process.cwd(), process.env.DATABASE_PATH);
  }
  return path.resolve(process.cwd(), '.data', 'meridian.sqlite');
}

export function getDb(): DatabaseSync {
  const dbPath = getDbLocation();
  if (globalThis.__meridianDb && globalThis.__meridianDbPath === dbPath) {
    return globalThis.__meridianDb;
  }

  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA_SQL);
  seedIfEmpty(db);

  globalThis.__meridianDb = db;
  globalThis.__meridianDbPath = dbPath;
  return db;
}

export function withTransaction<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn(db);
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback errors
    }
    throw err;
  }
}

function seedIfEmpty(db: DatabaseSync) {
  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
  if (existing && existing.cnt > 0) return;

  const now = new Date();
  const iso = (offsetDays: number) =>
    new Date(now.getTime() + offsetDays * 86_400_000).toISOString();
  const dateOnly = (offsetDays: number) => iso(offsetDays).slice(0, 10);

  const userAId = crypto.randomUUID();
  const userBId = crypto.randomUUID();
  const userCId = crypto.randomUUID();

  const passHash = hashPassword('MeridianPass123!');

  db.prepare(
    `INSERT INTO users (id, email, password_hash, full_name, job_title, timezone, email_verified, onboarding_completed, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?, ?)`
  ).run(
    userAId,
    'alex.mercer@meridian.dev',
    passHash,
    'Alex Mercer',
    'Principal Systems Architect',
    'America/Los_Angeles',
    iso(-14),
    iso(-1)
  );

  db.prepare(
    `INSERT INTO users (id, email, password_hash, full_name, job_title, timezone, email_verified, onboarding_completed, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?, ?)`
  ).run(
    userBId,
    'priya.nair@meridian.dev',
    passHash,
    'Priya Nair',
    'Senior Full-Stack Engineer',
    'Asia/Kolkata',
    iso(-12),
    iso(-1)
  );

  db.prepare(
    `INSERT INTO users (id, email, password_hash, full_name, job_title, timezone, email_verified, onboarding_completed, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?, ?)`
  ).run(
    userCId,
    'marcus.chen@meridian.dev',
    passHash,
    'Marcus Chen',
    'Product Designer',
    'America/New_York',
    iso(-10),
    iso(-1)
  );

  const wsId = crypto.randomUUID();
  db.prepare(
    `INSERT INTO workspaces (id, name, slug, description, owner_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    wsId,
    'Meridian Core Engineering',
    'meridian-core-engineering',
    'Primary product delivery workspace for CodeAlpha platform architecture, API gateways, and spatial telemetry.',
    userAId,
    iso(-14),
    iso(-1)
  );

  db.prepare(
    `INSERT INTO workspace_members (id, workspace_id, user_id, role, joined_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), wsId, userAId, 'OWNER', iso(-14));

  db.prepare(
    `INSERT INTO workspace_members (id, workspace_id, user_id, role, joined_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), wsId, userBId, 'ADMIN', iso(-12));

  db.prepare(
    `INSERT INTO workspace_members (id, workspace_id, user_id, role, joined_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), wsId, userCId, 'MEMBER', iso(-10));

  // Labels
  const lblBackend = crypto.randomUUID();
  const lblSecurity = crypto.randomUUID();
  const lblSpatial = crypto.randomUUID();
  const lblFrontend = crypto.randomUUID();

  const insertLabel = db.prepare(
    `INSERT INTO labels (id, workspace_id, name, color, created_at) VALUES (?, ?, ?, ?, ?)`
  );
  insertLabel.run(lblBackend, wsId, 'Backend API', '#2563eb', iso(-14));
  insertLabel.run(lblSecurity, wsId, 'Security', '#dc2626', iso(-14));
  insertLabel.run(lblSpatial, wsId, '3D Topology', '#0f766e', iso(-14));
  insertLabel.run(lblFrontend, wsId, 'UI Architecture', '#d97706', iso(-14));

  // Project 1
  const proj1Id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO projects (id, workspace_id, name, project_key, description, status, visibility, start_date, due_date, next_task_number, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'ACTIVE', 'WORKSPACE', ?, ?, 8, ?, ?, ?)`
  ).run(
    proj1Id,
    wsId,
    'API Gateway & Realtime Sync',
    'MRD',
    'Transactional REST APIs, role-based workspace isolation, SSE event streaming, and signed attachment delivery.',
    dateOnly(-14),
    dateOnly(18),
    userAId,
    iso(-14),
    iso(-1)
  );

  // Project 2
  const proj2Id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO projects (id, workspace_id, name, project_key, description, status, visibility, start_date, due_date, next_task_number, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'ACTIVE', 'WORKSPACE', ?, ?, 5, ?, ?, ?)`
  ).run(
    proj2Id,
    wsId,
    'Spatial Sprint Viewport',
    'SPV',
    'Interactive 3D project topology, Kanban drag-and-drop synchronization, and due-date calendar operations.',
    dateOnly(-7),
    dateOnly(25),
    userBId,
    iso(-7),
    iso(-1)
  );

  for (const pid of [proj1Id, proj2Id]) {
    db.prepare(
      `INSERT INTO project_members (id, project_id, user_id, role, added_at) VALUES (?, ?, ?, 'LEAD', ?)`
    ).run(crypto.randomUUID(), pid, userAId, iso(-14));
    db.prepare(
      `INSERT INTO project_members (id, project_id, user_id, role, added_at) VALUES (?, ?, ?, 'MEMBER', ?)`
    ).run(crypto.randomUUID(), pid, userBId, iso(-12));
    db.prepare(
      `INSERT INTO project_members (id, project_id, user_id, role, added_at) VALUES (?, ?, ?, 'MEMBER', ?)`
    ).run(crypto.randomUUID(), pid, userCId, iso(-10));
  }

  const createBoardWithColumns = (projectId: string, boardName: string) => {
    const boardId = crypto.randomUUID();
    db.prepare(
      `INSERT INTO boards (id, project_id, workspace_id, name, description, is_default, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
    ).run(boardId, projectId, wsId, boardName, 'Primary delivery board', iso(-14), iso(-1));

    const defs: Array<{ name: string; statusKey: string; pos: number }> = [
      { name: 'Backlog', statusKey: 'BACKLOG', pos: 1024 },
      { name: 'To Do', statusKey: 'TODO', pos: 2048 },
      { name: 'In Progress', statusKey: 'IN_PROGRESS', pos: 3072 },
      { name: 'In Review', statusKey: 'IN_REVIEW', pos: 4096 },
      { name: 'Done', statusKey: 'DONE', pos: 5120 },
    ];
    const colIds: Record<string, string> = {};
    for (const d of defs) {
      const cid = crypto.randomUUID();
      colIds[d.statusKey] = cid;
      db.prepare(
        `INSERT INTO board_columns (id, board_id, workspace_id, name, status_key, position, is_archived, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
      ).run(cid, boardId, wsId, d.name, d.statusKey, d.pos, iso(-14), iso(-1));
    }
    return { boardId, colIds };
  };

  const b1 = createBoardWithColumns(proj1Id, 'Core Architecture Board');
  const b2 = createBoardWithColumns(proj2Id, 'Spatial & UI Board');

  const insertTask = (params: {
    projectId: string;
    boardId: string;
    columnId: string;
    num: number;
    key: string;
    title: string;
    description: string;
    priority: string;
    status: string;
    pos: number;
    reporterId: string;
    dueOffset: number | null;
    assignees: string[];
    labels: string[];
    subtasks?: Array<{ title: string; done: boolean }>;
  }) => {
    const taskId = crypto.randomUUID();
    db.prepare(
      `INSERT INTO tasks (id, workspace_id, project_id, board_id, column_id, task_number, task_key, title, description, priority, status, position, reporter_id, start_date, due_date, is_archived, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)`
    ).run(
      taskId,
      wsId,
      params.projectId,
      params.boardId,
      params.columnId,
      params.num,
      params.key,
      params.title,
      params.description,
      params.priority,
      params.status,
      params.pos,
      params.reporterId,
      dateOnly(-5),
      params.dueOffset !== null ? dateOnly(params.dueOffset) : null,
      iso(-6),
      iso(-1)
    );

    for (const uid of params.assignees) {
      db.prepare(
        `INSERT INTO task_assignees (id, task_id, user_id, assigned_at) VALUES (?, ?, ?, ?)`
      ).run(crypto.randomUUID(), taskId, uid, iso(-5));
    }
    for (const lid of params.labels) {
      db.prepare(`INSERT INTO task_labels (task_id, label_id) VALUES (?, ?)`).run(taskId, lid);
    }
    (params.subtasks || []).forEach((st, idx) => {
      db.prepare(
        `INSERT INTO subtasks (id, task_id, title, is_completed, position, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(crypto.randomUUID(), taskId, st.title, st.done ? 1 : 0, (idx + 1) * 1024, iso(-5), iso(-1));
    });
    return taskId;
  };

  const t1 = insertTask({
    projectId: proj1Id,
    boardId: b1.boardId,
    columnId: b1.colIds.DONE,
    num: 1,
    key: 'MRD-1',
    title: 'Implement workspace isolation & RBAC matrix',
    description:
      'Enforce OWNER, ADMIN, MEMBER, and VIEWER permissions across every REST endpoint and SSE stream without trusting client claims.',
    priority: 'URGENT',
    status: 'DONE',
    pos: 1024,
    reporterId: userAId,
    dueOffset: -2,
    assignees: [userAId, userBId],
    labels: [lblSecurity, lblBackend],
    subtasks: [
      { title: 'Add role enforcement middleware', done: true },
      { title: 'Verify cross-workspace 403 boundary', done: true },
    ],
  });

  const t2 = insertTask({
    projectId: proj1Id,
    boardId: b1.boardId,
    columnId: b1.colIds.IN_PROGRESS,
    num: 2,
    key: 'MRD-2',
    title: 'Transactional fractional Kanban task ordering',
    description:
      'Use SQLite BEGIN IMMEDIATE transactions and fractional float indexing so drag-and-drop moves remain O(1) and concurrency-safe.',
    priority: 'HIGH',
    status: 'IN_PROGRESS',
    pos: 1024,
    reporterId: userAId,
    dueOffset: 2,
    assignees: [userBId],
    labels: [lblBackend],
    subtasks: [
      { title: 'Implement midpoint calculation', done: true },
      { title: 'Add automatic rebalance on precision collapse', done: false },
    ],
  });

  const t3 = insertTask({
    projectId: proj1Id,
    boardId: b1.boardId,
    columnId: b1.colIds.IN_REVIEW,
    num: 3,
    key: 'MRD-3',
    title: 'Short-lived HMAC signed attachment download URLs',
    description:
      'Validate MIME allowlist, file size bounds, and workspace membership before issuing time-limited download signatures.',
    priority: 'HIGH',
    status: 'IN_REVIEW',
    pos: 1024,
    reporterId: userBId,
    dueOffset: 1,
    assignees: [userAId],
    labels: [lblSecurity],
    subtasks: [
      { title: 'Verify path traversal protection', done: true },
      { title: 'Test expiry rejection', done: true },
    ],
  });

  const t4 = insertTask({
    projectId: proj1Id,
    boardId: b1.boardId,
    columnId: b1.colIds.TODO,
    num: 4,
    key: 'MRD-4',
    title: 'Idempotent due-date reminder & overdue scanner',
    description:
      'Generate deduplicated TASK_DUE_SOON and TASK_OVERDUE notifications while skipping archived or completed tasks.',
    priority: 'MEDIUM',
    status: 'TODO',
    pos: 1024,
    reporterId: userAId,
    dueOffset: -1, // intentionally overdue to showcase real overdue tracking
    assignees: [userBId],
    labels: [lblBackend],
  });

  insertTask({
    projectId: proj1Id,
    boardId: b1.boardId,
    columnId: b1.colIds.TODO,
    num: 5,
    key: 'MRD-5',
    title: 'SHA-256 hashed workspace invitation token flow',
    description:
      'Support invite creation, 7-day expiry, accept/reject/revoke lifecycle, and duplicate pending invite prevention.',
    priority: 'MEDIUM',
    status: 'TODO',
    pos: 2048,
    reporterId: userAId,
    dueOffset: 5,
    assignees: [userAId, userCId],
    labels: [lblSecurity, lblBackend],
  });

  insertTask({
    projectId: proj1Id,
    boardId: b1.boardId,
    columnId: b1.colIds.BACKLOG,
    num: 6,
    key: 'MRD-6',
    title: 'OpenAPI 3.1 contract & Swagger reference page',
    description:
      'Maintain machine-readable OpenAPI specification synchronized with every /api/v1 route handler.',
    priority: 'LOW',
    status: 'BACKLOG',
    pos: 1024,
    reporterId: userCId,
    dueOffset: 12,
    assignees: [userCId],
    labels: [lblBackend],
  });

  // Project 2 tasks
  insertTask({
    projectId: proj2Id,
    boardId: b2.boardId,
    columnId: b2.colIds.IN_PROGRESS,
    num: 1,
    key: 'SPV-1',
    title: 'Three.js procedural column pylons & task modules',
    description:
      'Assemble multi-part PBR task modules and studio RoomEnvironment lighting with raycast click inspection.',
    priority: 'URGENT',
    status: 'IN_PROGRESS',
    pos: 1024,
    reporterId: userBId,
    dueOffset: 3,
    assignees: [userBId, userCId],
    labels: [lblSpatial, lblFrontend],
    subtasks: [
      { title: 'Configure ACESFilmicToneMapping + RoomEnvironment', done: true },
      { title: 'Wire raycast click to Task Details Drawer', done: false },
    ],
  });

  insertTask({
    projectId: proj2Id,
    boardId: b2.boardId,
    columnId: b2.colIds.DONE,
    num: 2,
    key: 'SPV-2',
    title: 'Zero-pill SaaS design tokens & tabular typography',
    description:
      'Configure Plus Jakarta Sans, DM Sans, and JetBrains Mono with hairline borders and WCAG AA contrast.',
    priority: 'HIGH',
    status: 'DONE',
    pos: 1024,
    reporterId: userCId,
    dueOffset: -1,
    assignees: [userCId],
    labels: [lblFrontend],
  });

  insertTask({
    projectId: proj2Id,
    boardId: b2.boardId,
    columnId: b2.colIds.TODO,
    num: 3,
    key: 'SPV-3',
    title: 'Keyboard-accessible Kanban drag-and-drop sensors',
    description:
      'Support pointer and keyboard reordering with TanStack Query optimistic rollback on server conflicts.',
    priority: 'MEDIUM',
    status: 'TODO',
    pos: 1024,
    reporterId: userAId,
    dueOffset: 6,
    assignees: [userAId],
    labels: [lblFrontend],
  });

  insertTask({
    projectId: proj2Id,
    boardId: b2.boardId,
    columnId: b2.colIds.BACKLOG,
    num: 4,
    key: 'SPV-4',
    title: 'Sprint milestone due-date calendar grid',
    description:
      'Monthly schedule view showing task deadlines with direct task inspection links.',
    priority: 'LOW',
    status: 'BACKLOG',
    pos: 1024,
    reporterId: userCId,
    dueOffset: 10,
    assignees: [userBId],
    labels: [lblFrontend],
  });

  // Comments with real mentions
  db.prepare(
    `INSERT INTO task_comments (id, task_id, workspace_id, author_id, body, mentions_json, is_edited, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
  ).run(
    crypto.randomUUID(),
    t2,
    wsId,
    userAId,
    'Hey @Priya Nair, please ensure the midpoint precision rebalance runs inside the same BEGIN IMMEDIATE transaction so concurrent moves never collide.',
    JSON.stringify([userBId]),
    iso(-2),
    iso(-2)
  );

  db.prepare(
    `INSERT INTO task_comments (id, task_id, workspace_id, author_id, body, mentions_json, is_edited, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
  ).run(
    crypto.randomUUID(),
    t3,
    wsId,
    userBId,
    '@Alex Mercer Signed HMAC download tokens are verified against both attachmentId and authenticated userId.',
    JSON.stringify([userAId]),
    iso(-1),
    iso(-1)
  );

  // Activity logs
  const insertActivity = db.prepare(
    `INSERT INTO activity_logs (id, workspace_id, project_id, task_id, actor_id, action, entity_type, entity_id, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertActivity.run(
    crypto.randomUUID(),
    wsId,
    proj1Id,
    null,
    userAId,
    'PROJECT_CREATED',
    'PROJECT',
    proj1Id,
    JSON.stringify({ name: 'API Gateway & Realtime Sync', key: 'MRD' }),
    iso(-14)
  );
  insertActivity.run(
    crypto.randomUUID(),
    wsId,
    proj1Id,
    t1,
    userAId,
    'TASK_MOVED',
    'TASK',
    t1,
    JSON.stringify({ taskKey: 'MRD-1', from: 'In Review', to: 'Done' }),
    iso(-3)
  );
  insertActivity.run(
    crypto.randomUUID(),
    wsId,
    proj1Id,
    t2,
    userAId,
    'COMMENT_ADDED',
    'TASK',
    t2,
    JSON.stringify({ taskKey: 'MRD-2' }),
    iso(-2)
  );
  insertActivity.run(
    crypto.randomUUID(),
    wsId,
    proj2Id,
    null,
    userBId,
    'PROJECT_CREATED',
    'PROJECT',
    proj2Id,
    JSON.stringify({ name: 'Spatial Sprint Viewport', key: 'SPV' }),
    iso(-7)
  );

  // Notifications
  db.prepare(
    `INSERT INTO notifications (id, workspace_id, recipient_id, actor_id, type, title, message, deep_link, dedupe_key, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(
    crypto.randomUUID(),
    wsId,
    userBId,
    userAId,
    'COMMENT_MENTION',
    'Mentioned in MRD-2',
    'Alex Mercer mentioned you on "Transactional fractional Kanban task ordering".',
    `/projects/${proj1Id}?task=${t2}`,
    `seed:mention:${t2}:${userBId}`,
    iso(-2)
  );

  db.prepare(
    `INSERT INTO notifications (id, workspace_id, recipient_id, actor_id, type, title, message, deep_link, dedupe_key, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(
    crypto.randomUUID(),
    wsId,
    userAId,
    userBId,
    'COMMENT_MENTION',
    'Mentioned in MRD-3',
    'Priya Nair mentioned you on "Short-lived HMAC signed attachment download URLs".',
    `/projects/${proj1Id}?task=${t3}`,
    `seed:mention:${t3}:${userAId}`,
    iso(-1)
  );

  db.prepare(
    `INSERT INTO notifications (id, workspace_id, recipient_id, actor_id, type, title, message, deep_link, dedupe_key, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(
    crypto.randomUUID(),
    wsId,
    userBId,
    userAId,
    'TASK_ASSIGNED',
    'Assigned to MRD-4',
    'Alex Mercer assigned you "Idempotent due-date reminder & overdue scanner".',
    `/projects/${proj1Id}?task=${t4}`,
    `seed:assign:${t4}:${userBId}`,
    iso(-1)
  );
}

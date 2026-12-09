import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-test-'));
const tempDbPath = path.join(tempDir, 'test.sqlite');
process.env.DATABASE_PATH = tempDbPath;

// Route handler imports after setting DATABASE_PATH
import { POST as registerPost } from '@/app/api/v1/auth/register/route';
import { POST as loginPost } from '@/app/api/v1/auth/login/route';
import { POST as createWorkspacePost } from '@/app/api/v1/workspaces/route';
import { GET as listMembersGet } from '@/app/api/v1/workspaces/[workspaceId]/members/route';
import { PATCH as updateMemberPatch } from '@/app/api/v1/workspaces/[workspaceId]/members/[memberId]/route';
import { POST as createInvitePost } from '@/app/api/v1/workspaces/[workspaceId]/invitations/route';
import { POST as acceptInvitePost } from '@/app/api/v1/invitations/[token]/accept/route';
import { GET as listProjectsGet, POST as createProjectPost } from '@/app/api/v1/projects/route';
import { GET as getProjectGet } from '@/app/api/v1/projects/[projectId]/route';
import { POST as createTaskPost } from '@/app/api/v1/tasks/route';
import { PATCH as moveTaskPatch } from '@/app/api/v1/tasks/[taskId]/move/route';
import { POST as createCommentPost } from '@/app/api/v1/tasks/[taskId]/comments/route';
import { POST as uploadAttachmentPost } from '@/app/api/v1/tasks/[taskId]/attachments/route';
import { GET as downloadAttachmentGet } from '@/app/api/v1/attachments/[attachmentId]/download/route';
import { GET as listNotificationsGet } from '@/app/api/v1/notifications/route';
import { POST as checkDuePost } from '@/app/api/v1/notifications/check-due/route';
import { publishRealtimeEvent, subscribeWorkspaceRealtime } from '@/lib/server/realtime';

function extractSessionCookie(res: Response): string {
  const setCookie = res.headers.get('set-cookie') || '';
  const match = setCookie.match(/meridian_session=([^;]+)/);
  if (!match) {
    throw new Error(`Missing meridian_session cookie in response: ${setCookie}`);
  }
  return match[1];
}

function makeJsonReq(url: string, method: string, body?: unknown, sessionCookie?: string): NextRequest {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
  };
  if (sessionCookie) {
    headers.cookie = `meridian_session=${sessionCookie}`;
  }
  return new NextRequest(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe('Meridian API Security, RBAC, Isolation & Collaboration Suite', () => {
  let userACookie = '';
  let userBCookie = '';
  let userAId = '';
  let userBId = '';
  let workspaceAId = '';
  let projectAId = '';
  let boardAId = '';
  let colTodoId = '';
  let colInProgressId = '';
  let task1Id = '';

  beforeAll(async () => {
    const resA = await registerPost(
      makeJsonReq('http://localhost:3000/api/v1/auth/register', 'POST', {
        fullName: 'Owner Alpha',
        email: 'owner.alpha@example.com',
        password: 'StrongPassword123!',
        jobTitle: 'Engineering Lead',
      })
    );
    expect(resA.status).toBe(201);
    userACookie = extractSessionCookie(resA);
    const jsonA = await resA.json();
    userAId = jsonA.user.id;

    const resB = await registerPost(
      makeJsonReq('http://localhost:3000/api/v1/auth/register', 'POST', {
        fullName: 'Collaborator Beta',
        email: 'collab.beta@example.com',
        password: 'StrongPassword123!',
        jobTitle: 'Backend Engineer',
      })
    );
    expect(resB.status).toBe(201);
    userBCookie = extractSessionCookie(resB);
    const jsonB = await resB.json();
    userBId = jsonB.user.id;
  });

  afterAll(() => {
    try {
      globalThis.__meridianDb?.close();
      globalThis.__meridianDb = undefined;
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
  });

  it('authenticates existing users via login and rejects bad passwords', async () => {
    const badRes = await loginPost(
      makeJsonReq('http://localhost:3000/api/v1/auth/login', 'POST', {
        email: 'owner.alpha@example.com',
        password: 'WrongPassword!',
      })
    );
    expect(badRes.status).toBe(401);

    const okRes = await loginPost(
      makeJsonReq('http://localhost:3000/api/v1/auth/login', 'POST', {
        email: 'owner.alpha@example.com',
        password: 'StrongPassword123!',
      })
    );
    expect(okRes.status).toBe(200);
    userACookie = extractSessionCookie(okRes);
  });

  it('creates workspace & project with default Kanban board and enforces cross-workspace isolation', async () => {
    const wsRes = await createWorkspacePost(
      makeJsonReq(
        'http://localhost:3000/api/v1/workspaces',
        'POST',
        { name: 'Alpha Engineering', description: 'Isolated tenant workspace' },
        userACookie
      )
    );
    expect(wsRes.status).toBe(201);
    const wsJson = await wsRes.json();
    workspaceAId = wsJson.workspace.id;

    const projRes = await createProjectPost(
      makeJsonReq(
        'http://localhost:3000/api/v1/projects',
        'POST',
        {
          workspaceId: workspaceAId,
          name: 'Core Gateway',
          projectKey: 'CGW',
          visibility: 'WORKSPACE',
        },
        userACookie
      )
    );
    expect(projRes.status).toBe(201);
    const projJson = await projRes.json();
    projectAId = projJson.project.id;

    const detailRes = await getProjectGet(
      makeJsonReq(`http://localhost:3000/api/v1/projects/${projectAId}`, 'GET', undefined, userACookie),
      { params: Promise.resolve({ projectId: projectAId }) }
    );
    expect(detailRes.status).toBe(200);
    const detailJson = await detailRes.json();
    boardAId = detailJson.boards[0].id;
    colTodoId = detailJson.boards[0].columns.find((c: { statusKey: string }) => c.statusKey === 'TODO').id;
    colInProgressId = detailJson.boards[0].columns.find(
      (c: { statusKey: string }) => c.statusKey === 'IN_PROGRESS'
    ).id;
    expect(detailJson.boards[0].columns).toHaveLength(5);

    // User B is NOT a member of Workspace A -> must be blocked with 403
    const forbiddenProjects = await listProjectsGet(
      makeJsonReq(
        `http://localhost:3000/api/v1/projects?workspaceId=${workspaceAId}`,
        'GET',
        undefined,
        userBCookie
      )
    );
    expect(forbiddenProjects.status).toBe(403);
  });

  it('enforces invitation lifecycle, duplicate prevention, and VIEWER vs MEMBER RBAC', async () => {
    const invRes = await createInvitePost(
      makeJsonReq(
        `http://localhost:3000/api/v1/workspaces/${workspaceAId}/invitations`,
        'POST',
        { email: 'collab.beta@example.com', role: 'VIEWER' },
        userACookie
      ),
      { params: Promise.resolve({ workspaceId: workspaceAId }) }
    );
    expect(invRes.status).toBe(201);
    const invJson = await invRes.json();
    const inviteToken = invJson.token;

    // Duplicate pending invitation rejected
    const dupInvRes = await createInvitePost(
      makeJsonReq(
        `http://localhost:3000/api/v1/workspaces/${workspaceAId}/invitations`,
        'POST',
        { email: 'collab.beta@example.com', role: 'MEMBER' },
        userACookie
      ),
      { params: Promise.resolve({ workspaceId: workspaceAId }) }
    );
    expect(dupInvRes.status).toBe(409);

    // User A cannot accept User B's invitation
    const wrongUserAccept = await acceptInvitePost(
      makeJsonReq(`http://localhost:3000/api/v1/invitations/${inviteToken}/accept`, 'POST', {}, userACookie),
      { params: Promise.resolve({ token: inviteToken }) }
    );
    expect(wrongUserAccept.status).toBe(403);

    // User B accepts invitation as VIEWER
    const acceptRes = await acceptInvitePost(
      makeJsonReq(`http://localhost:3000/api/v1/invitations/${inviteToken}/accept`, 'POST', {}, userBCookie),
      { params: Promise.resolve({ token: inviteToken }) }
    );
    expect(acceptRes.status).toBe(200);

    // VIEWER can read projects but cannot create tasks
    const viewerRead = await listProjectsGet(
      makeJsonReq(
        `http://localhost:3000/api/v1/projects?workspaceId=${workspaceAId}`,
        'GET',
        undefined,
        userBCookie
      )
    );
    expect(viewerRead.status).toBe(200);

    const viewerCreateTask = await createTaskPost(
      makeJsonReq(
        'http://localhost:3000/api/v1/tasks',
        'POST',
        {
          workspaceId: workspaceAId,
          projectId: projectAId,
          boardId: boardAId,
          columnId: colTodoId,
          title: 'Unauthorized Viewer Task',
          priority: 'MEDIUM',
        },
        userBCookie
      )
    );
    expect(viewerCreateTask.status).toBe(403);

    // Owner promotes User B to MEMBER
    const membersRes = await listMembersGet(
      makeJsonReq(`http://localhost:3000/api/v1/workspaces/${workspaceAId}/members`, 'GET', undefined, userACookie),
      { params: Promise.resolve({ workspaceId: workspaceAId }) }
    );
    const membersJson = await membersRes.json();
    const memberB = membersJson.members.find((m: { userId: string }) => m.userId === userBId);
    expect(memberB).toBeDefined();

    const promoteRes = await updateMemberPatch(
      makeJsonReq(
        `http://localhost:3000/api/v1/workspaces/${workspaceAId}/members/${memberB.id}`,
        'PATCH',
        { role: 'MEMBER' },
        userACookie
      ),
      { params: Promise.resolve({ workspaceId: workspaceAId, memberId: memberB.id }) }
    );
    expect(promoteRes.status).toBe(200);

    // Promoted MEMBER can now create tasks
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const memberTaskRes = await createTaskPost(
      makeJsonReq(
        'http://localhost:3000/api/v1/tasks',
        'POST',
        {
          workspaceId: workspaceAId,
          projectId: projectAId,
          boardId: boardAId,
          columnId: colTodoId,
          title: 'Implement rate limit middleware',
          priority: 'HIGH',
          dueDate: yesterday,
          assigneeIds: [userBId],
        },
        userBCookie
      )
    );
    expect(memberTaskRes.status).toBe(201);
    const taskJson = await memberTaskRes.json();
    task1Id = taskJson.task.id;
    expect(taskJson.task.taskKey).toBe('CGW-1');
  });

  it('persists Kanban fractional moves with optimistic version conflict detection', async () => {
    const moveOk = await moveTaskPatch(
      makeJsonReq(
        `http://localhost:3000/api/v1/tasks/${task1Id}/move`,
        'PATCH',
        {
          targetColumnId: colInProgressId,
          prevPosition: null,
          nextPosition: null,
          expectedVersion: 1,
        },
        userACookie
      ),
      { params: Promise.resolve({ taskId: task1Id }) }
    );
    expect(moveOk.status).toBe(200);
    const movedJson = await moveOk.json();
    expect(movedJson.task.columnId).toBe(colInProgressId);
    expect(movedJson.task.status).toBe('IN_PROGRESS');
    expect(movedJson.task.version).toBe(2);

    // Stale expectedVersion fails with 409
    const moveConflict = await moveTaskPatch(
      makeJsonReq(
        `http://localhost:3000/api/v1/tasks/${task1Id}/move`,
        'PATCH',
        {
          targetColumnId: colTodoId,
          prevPosition: null,
          nextPosition: null,
          expectedVersion: 1,
        },
        userBCookie
      ),
      { params: Promise.resolve({ taskId: task1Id }) }
    );
    expect(moveConflict.status).toBe(409);
  });

  it('creates @mention notifications, scans due reminders idempotently, and signs attachment downloads', async () => {
    const commentRes = await createCommentPost(
      makeJsonReq(
        `http://localhost:3000/api/v1/tasks/${task1Id}/comments`,
        'POST',
        {
          body: 'Please verify token expiry @Collaborator Beta',
          mentionUserIds: [userBId],
          clientRequestId: 'test-mention-1',
        },
        userACookie
      ),
      { params: Promise.resolve({ taskId: task1Id }) }
    );
    expect(commentRes.status).toBe(201);

    // Run due-date reminder scan twice for User B -> second run creates 0 duplicate notifications
    const scan1 = await checkDuePost(
      makeJsonReq('http://localhost:3000/api/v1/notifications/check-due', 'POST', {}, userBCookie)
    );
    expect(scan1.status).toBe(200);
    const scan1Json = await scan1.json();
    expect(scan1Json.createdCount).toBe(1);

    const scan2 = await checkDuePost(
      makeJsonReq('http://localhost:3000/api/v1/notifications/check-due', 'POST', {}, userBCookie)
    );
    const scan2Json = await scan2.json();
    expect(scan2Json.createdCount).toBe(0);

    const notifRes = await listNotificationsGet(
      makeJsonReq('http://localhost:3000/api/v1/notifications', 'GET', undefined, userBCookie)
    );
    const notifJson = await notifRes.json();
    expect(notifJson.unreadCount).toBeGreaterThanOrEqual(2);

    // Attachment upload + signed URL download + tampered token check
    const fd = new FormData();
    fd.append('file', new File(['hello meridian'], 'spec.txt', { type: 'text/plain' }));
    const uploadReq = new NextRequest(
      `http://localhost:3000/api/v1/tasks/${task1Id}/attachments`,
      {
        method: 'POST',
        headers: { cookie: `meridian_session=${userACookie}` },
        body: fd,
      }
    );
    const uploadRes = await uploadAttachmentPost(uploadReq, {
      params: Promise.resolve({ taskId: task1Id }),
    });
    expect(uploadRes.status).toBe(201);
    const uploadJson = await uploadRes.json();
    const attId = uploadJson.attachment.id;
    const downloadPath = uploadJson.attachment.downloadUrl as string;

    const dlRes = await downloadAttachmentGet(
      makeJsonReq(`http://localhost:3000${downloadPath}`, 'GET', undefined, userACookie),
      { params: Promise.resolve({ attachmentId: attId }) }
    );
    expect(dlRes.status).toBe(200);
    expect(await dlRes.text()).toBe('hello meridian');

    // User B using User A's user-scoped download signature must be rejected
    const stolenDlRes = await downloadAttachmentGet(
      makeJsonReq(`http://localhost:3000${downloadPath}`, 'GET', undefined, userBCookie),
      { params: Promise.resolve({ attachmentId: attId }) }
    );
    expect(stolenDlRes.status).toBe(403);
  });

  it('scopes realtime pub/sub events strictly to the target workspace', () => {
    const receivedA: string[] = [];
    const receivedOther: string[] = [];
    const unsubA = subscribeWorkspaceRealtime(workspaceAId, (ev) => receivedA.push(ev.type));
    const unsubOther = subscribeWorkspaceRealtime('other-ws-id', (ev) => receivedOther.push(ev.type));

    publishRealtimeEvent({
      type: 'TASK_UPDATED',
      workspaceId: workspaceAId,
      actorId: userAId,
      payload: { taskId: task1Id },
    });

    unsubA();
    unsubOther();

    expect(receivedA).toContain('TASK_UPDATED');
    expect(receivedOther).toHaveLength(0);
  });
});

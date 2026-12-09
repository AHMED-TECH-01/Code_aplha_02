import { NextRequest } from 'next/server';
import {
  getWorkspacePresence,
  removeWorkspacePresence,
  subscribeWorkspaceRealtime,
  updateWorkspacePresence,
} from '@/lib/server/realtime';
import { requireSessionUser, requireWorkspaceRole } from '@/lib/server/rbac';
import { ApiError, handleApiError } from '@/lib/server/security';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const user = await requireSessionUser(req);
    const workspaceId = req.nextUrl.searchParams.get('workspaceId');
    if (!workspaceId) {
      throw new ApiError(400, 'MISSING_WORKSPACE_ID', 'workspaceId query parameter is required.');
    }

    requireWorkspaceRole(workspaceId, user.id, 'VIEWER');
    const activePath = req.nextUrl.searchParams.get('path') || '/workspace';

    const encoder = new TextEncoder();
    let cleanup: (() => void) | null = null;

    const stream = new ReadableStream({
      start(controller) {
        const send = (eventName: string, data: unknown) => {
          try {
            controller.enqueue(
              encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`)
            );
          } catch {
            // stream closed
          }
        };

        updateWorkspacePresence(workspaceId, {
          userId: user.id,
          fullName: user.fullName,
          avatarUrl: user.avatarUrl,
          activePath,
        });

        send('connected', {
          workspaceId,
          userId: user.id,
          presence: getWorkspacePresence(workspaceId),
          connectedAt: new Date().toISOString(),
        });

        const unsubscribe = subscribeWorkspaceRealtime(workspaceId, (envelope) => {
          send('realtime', envelope);
        });

        const heartbeat = setInterval(() => {
          updateWorkspacePresence(workspaceId, {
            userId: user.id,
            fullName: user.fullName,
            avatarUrl: user.avatarUrl,
            activePath,
          });
          send('ping', { ts: Date.now() });
        }, 25_000);

        cleanup = () => {
          clearInterval(heartbeat);
          unsubscribe();
          removeWorkspacePresence(workspaceId, user.id);
        };

        req.signal.addEventListener('abort', () => {
          cleanup?.();
          try {
            controller.close();
          } catch {
            // already closed
          }
        });
      },
      cancel() {
        cleanup?.();
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

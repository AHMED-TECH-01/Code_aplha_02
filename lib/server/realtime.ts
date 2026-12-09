import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import type { PresenceMember, RealtimeEventEnvelope, RealtimeEventType } from '@/types/domain';

interface RealtimeBusState {
  emitter: EventEmitter;
  presence: Map<string, Map<string, PresenceMember>>;
}

declare global {
  var __meridianRealtimeBus: RealtimeBusState | undefined;
}

function getBus(): RealtimeBusState {
  if (!globalThis.__meridianRealtimeBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(200);
    globalThis.__meridianRealtimeBus = {
      emitter,
      presence: new Map(),
    };
  }
  return globalThis.__meridianRealtimeBus;
}

export function publishRealtimeEvent(params: {
  type: RealtimeEventType;
  workspaceId: string;
  projectId?: string;
  taskId?: string;
  actorId?: string;
  payload?: Record<string, unknown>;
}) {
  const bus = getBus();
  const envelope: RealtimeEventEnvelope = {
    eventId: crypto.randomUUID(),
    type: params.type,
    workspaceId: params.workspaceId,
    projectId: params.projectId,
    taskId: params.taskId,
    actorId: params.actorId,
    payload: params.payload || {},
    occurredAt: new Date().toISOString(),
  };
  bus.emitter.emit(`workspace:${params.workspaceId}`, envelope);
  return envelope;
}

export function subscribeWorkspaceRealtime(
  workspaceId: string,
  listener: (event: RealtimeEventEnvelope) => void
): () => void {
  const bus = getBus();
  const channel = `workspace:${workspaceId}`;
  bus.emitter.on(channel, listener);
  return () => {
    bus.emitter.off(channel, listener);
  };
}

export function updateWorkspacePresence(
  workspaceId: string,
  member: Omit<PresenceMember, 'lastSeen'>
) {
  const bus = getBus();
  let wsMap = bus.presence.get(workspaceId);
  if (!wsMap) {
    wsMap = new Map();
    bus.presence.set(workspaceId, wsMap);
  }
  wsMap.set(member.userId, {
    ...member,
    lastSeen: new Date().toISOString(),
  });
  publishRealtimeEvent({
    type: 'PRESENCE_SYNC',
    workspaceId,
    actorId: member.userId,
    payload: {
      members: getWorkspacePresence(workspaceId),
    },
  });
}

export function removeWorkspacePresence(workspaceId: string, userId: string) {
  const bus = getBus();
  const wsMap = bus.presence.get(workspaceId);
  if (wsMap) {
    wsMap.delete(userId);
    publishRealtimeEvent({
      type: 'PRESENCE_SYNC',
      workspaceId,
      actorId: userId,
      payload: {
        members: getWorkspacePresence(workspaceId),
      },
    });
  }
}

export function getWorkspacePresence(workspaceId: string): PresenceMember[] {
  const bus = getBus();
  const wsMap = bus.presence.get(workspaceId);
  if (!wsMap) return [];
  const cutoff = Date.now() - 90_000;
  const active: PresenceMember[] = [];
  for (const [uid, entry] of wsMap.entries()) {
    if (new Date(entry.lastSeen).getTime() < cutoff) {
      wsMap.delete(uid);
    } else {
      active.push(entry);
    }
  }
  return active;
}

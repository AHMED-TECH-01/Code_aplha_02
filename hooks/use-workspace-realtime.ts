'use client';

import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import type { PresenceMember, RealtimeEventEnvelope } from '@/types/domain';

export type RealtimeStatus = 'connecting' | 'connected' | 'disconnected';

export function useWorkspaceRealtime(workspaceId: string | null) {
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const [status, setStatus] = useState<RealtimeStatus>('disconnected');
  const [presence, setPresence] = useState<PresenceMember[]>([]);
  const seenEventsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!workspaceId) {
      return;
    }

    const url = `/api/v1/realtime/stream?workspaceId=${encodeURIComponent(workspaceId)}&path=${encodeURIComponent(pathname || '/workspace')}`;
    const es = new EventSource(url, { withCredentials: true });

    es.addEventListener('connected', (ev) => {
      setStatus('connected');
      try {
        const data = JSON.parse((ev as MessageEvent).data) as {
          presence?: PresenceMember[];
        };
        if (data.presence) {
          setPresence(data.presence);
        }
      } catch {
        // ignore parse errors
      }
    });

    es.addEventListener('realtime', (ev) => {
      try {
        const envelope = JSON.parse((ev as MessageEvent).data) as RealtimeEventEnvelope;
        if (seenEventsRef.current.has(envelope.eventId)) return;
        seenEventsRef.current.add(envelope.eventId);
        if (seenEventsRef.current.size > 300) {
          const first = seenEventsRef.current.values().next().value;
          if (first) seenEventsRef.current.delete(first);
        }

        switch (envelope.type) {
          case 'PRESENCE_SYNC': {
            const members = (envelope.payload?.members as PresenceMember[]) || [];
            setPresence(members);
            break;
          }
          case 'TASK_CREATED':
          case 'TASK_UPDATED':
          case 'TASK_MOVED':
          case 'TASK_DELETED': {
            queryClient.invalidateQueries({ queryKey: ['tasks', workspaceId] });
            if (envelope.projectId) {
              queryClient.invalidateQueries({ queryKey: ['project', envelope.projectId] });
            }
            if (envelope.taskId) {
              queryClient.invalidateQueries({ queryKey: ['task', envelope.taskId] });
            }
            queryClient.invalidateQueries({ queryKey: ['projects', workspaceId] });
            queryClient.invalidateQueries({ queryKey: ['activity', workspaceId] });
            break;
          }
          case 'COLUMN_UPDATED':
          case 'PROJECT_UPDATED': {
            queryClient.invalidateQueries({ queryKey: ['projects', workspaceId] });
            if (envelope.projectId) {
              queryClient.invalidateQueries({ queryKey: ['project', envelope.projectId] });
            }
            queryClient.invalidateQueries({ queryKey: ['activity', workspaceId] });
            break;
          }
          case 'COMMENT_CREATED':
          case 'COMMENT_UPDATED':
          case 'COMMENT_DELETED': {
            if (envelope.taskId) {
              queryClient.invalidateQueries({ queryKey: ['task', envelope.taskId] });
            }
            queryClient.invalidateQueries({ queryKey: ['tasks', workspaceId] });
            queryClient.invalidateQueries({ queryKey: ['activity', workspaceId] });
            break;
          }
          case 'MEMBER_JOINED':
          case 'MEMBER_REMOVED': {
            queryClient.invalidateQueries({ queryKey: ['members', workspaceId] });
            queryClient.invalidateQueries({ queryKey: ['workspaces'] });
            queryClient.invalidateQueries({ queryKey: ['activity', workspaceId] });
            break;
          }
          case 'NOTIFICATION_CREATED': {
            queryClient.invalidateQueries({ queryKey: ['notifications'] });
            break;
          }
        }
      } catch {
        // ignore malformed event
      }
    });

    es.onerror = () => {
      setStatus('connecting');
    };

    return () => {
      es.close();
      setStatus('disconnected');
    };
  }, [workspaceId, pathname, queryClient]);

  return {
    status: workspaceId ? status : ('disconnected' as RealtimeStatus),
    presence: workspaceId ? presence : [],
  };
}

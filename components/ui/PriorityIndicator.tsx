'use client';

import { AlertOctagon, ArrowDown, ArrowRight, ArrowUp } from 'lucide-react';
import type { TaskPriority } from '@/types/domain';

const PRIORITY_META: Record<
  TaskPriority,
  { label: string; textClass: string; icon: typeof ArrowUp }
> = {
  URGENT: {
    label: 'Urgent',
    textClass: 'text-red-700',
    icon: AlertOctagon,
  },
  HIGH: {
    label: 'High',
    textClass: 'text-amber-700',
    icon: ArrowUp,
  },
  MEDIUM: {
    label: 'Medium',
    textClass: 'text-blue-700',
    icon: ArrowRight,
  },
  LOW: {
    label: 'Low',
    textClass: 'text-zinc-600',
    icon: ArrowDown,
  },
};

export function PriorityIndicator({
  priority,
  compact = false,
}: {
  priority: TaskPriority;
  compact?: boolean;
}) {
  const meta = PRIORITY_META[priority] || PRIORITY_META.MEDIUM;
  const Icon = meta.icon;
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap shrink-0 ${meta.textClass}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{compact ? meta.label : meta.label}</span>
    </span>
  );
}

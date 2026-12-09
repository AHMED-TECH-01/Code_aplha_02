'use client';

import { use } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { TaskDetailsDrawer } from '@/components/tasks/TaskDetailsDrawer';

export default function StandaloneTaskPage({
  params,
}: {
  params: Promise<{ taskId: string }>;
}) {
  const { taskId } = use(params);
  const router = useRouter();

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <button
        type="button"
        onClick={() => router.back()}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back</span>
      </button>
      <TaskDetailsDrawer taskId={taskId} inline onClose={() => router.push('/my-tasks')} />
    </div>
  );
}

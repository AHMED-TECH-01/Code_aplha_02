'use client';

import { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  CheckSquare,
  GripVertical,
  MessageSquare,
  MoreHorizontal,
  Paperclip,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useMoveTaskMutation } from '@/features/tasks/queries';
import { apiFetch } from '@/lib/api/client';
import { useUiStore } from '@/store/ui-store';
import type {
  BoardColumnItem,
  LabelItem,
  TaskItem,
  TaskPriority,
  WorkspaceMemberItem,
} from '@/types/domain';
import { PriorityIndicator } from '@/components/ui/PriorityIndicator';
import { UserAvatar } from '@/components/ui/UserAvatar';

function TaskCardContent({
  task,
  onClick,
  isDragging = false,
}: {
  task: TaskItem;
  onClick?: () => void;
  isDragging?: boolean;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const isOverdue = Boolean(task.dueDate && task.dueDate < today && task.status !== 'DONE');

  return (
    <div
      onClick={onClick}
      className={`group rounded-lg border bg-white p-3 transition-colors ${
        isDragging
          ? 'border-blue-500 shadow-lg'
          : 'border-zinc-200 hover:border-zinc-300 cursor-pointer'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono-tabular text-[11px] font-medium text-zinc-500">
          {task.taskKey}
        </span>
        <PriorityIndicator priority={task.priority} compact />
      </div>

      <p className="mt-1.5 text-[13px] font-medium leading-snug text-zinc-900 line-clamp-2">
        {task.title}
      </p>

      {task.labels.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-zinc-600">
          {task.labels.map((lbl, idx) => (
            <span key={lbl.id} className="inline-flex items-center gap-1">
              <span
                className="h-1.5 w-1.5 rounded-xs"
                style={{ backgroundColor: lbl.color }}
                aria-hidden="true"
              />
              <span>{lbl.name}</span>
              {idx < task.labels.length - 1 && (
                <span className="text-zinc-300" aria-hidden="true">
                  ·
                </span>
              )}
            </span>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-zinc-100">
        <div className="flex items-center gap-2 text-[11px] text-zinc-500 font-mono-tabular">
          {task.dueDate && (
            <span
              className={`inline-flex items-center gap-1 ${
                isOverdue ? 'font-semibold text-red-700' : ''
              }`}
            >
              <Calendar className="h-3 w-3" />
              {task.dueDate.slice(5)}
            </span>
          )}
          {task.subtaskCount > 0 && (
            <span className="inline-flex items-center gap-1">
              <CheckSquare className="h-3 w-3" />
              {task.completedSubtaskCount}/{task.subtaskCount}
            </span>
          )}
          {task.commentCount > 0 && (
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="h-3 w-3" />
              {task.commentCount}
            </span>
          )}
          {task.attachmentCount > 0 && (
            <span className="inline-flex items-center gap-1">
              <Paperclip className="h-3 w-3" />
              {task.attachmentCount}
            </span>
          )}
        </div>

        <div className="flex items-center -space-x-1">
          {task.assignees.slice(0, 3).map((a) => (
            <UserAvatar key={a.id} name={a.fullName} size="xs" />
          ))}
        </div>
      </div>
    </div>
  );
}

function SortableTaskCard({
  task,
  disabled,
  onOpen,
}: {
  task: TaskItem;
  disabled: boolean;
  onOpen: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({
      id: task.id,
      data: { type: 'task', task },
      disabled,
    });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="relative">
      <div className="flex items-stretch gap-1">
        {!disabled && (
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Drag ${task.taskKey}`}
            className="flex items-center px-0.5 text-zinc-300 hover:text-zinc-500 cursor-grab active:cursor-grabbing"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <TaskCardContent task={task} onClick={() => onOpen(task.id)} />
        </div>
      </div>
    </div>
  );
}

function KanbanColumn({
  column,
  tasks,
  canEdit,
  onAddTask,
  onOpenTask,
  onRenameColumn,
  onArchiveColumn,
}: {
  column: BoardColumnItem;
  tasks: TaskItem[];
  canEdit: boolean;
  onAddTask: (colId: string) => void;
  onOpenTask: (taskId: string) => void;
  onRenameColumn: (colId: string, name: string) => void;
  onArchiveColumn: (colId: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `col:${column.id}`,
    data: { type: 'column', columnId: column.id },
  });

  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState(column.name);

  return (
    <div
      className={`flex w-[290px] shrink-0 flex-col rounded-xl border bg-[#f3f3f1] transition-colors ${
        isOver ? 'border-blue-500 bg-blue-50/40' : 'border-zinc-200/80'
      }`}
    >
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-zinc-200/70">
        {renaming ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (nameDraft.trim()) onRenameColumn(column.id, nameDraft.trim());
              setRenaming(false);
            }}
            className="flex flex-1 items-center gap-1"
          >
            <input
              autoFocus
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={() => {
                if (nameDraft.trim() && nameDraft !== column.name) {
                  onRenameColumn(column.id, nameDraft.trim());
                }
                setRenaming(false);
              }}
              className="w-full rounded border border-blue-500 bg-white px-2 py-0.5 text-xs font-semibold text-zinc-900 focus:outline-none"
            />
          </form>
        ) : (
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="truncate text-xs font-semibold text-zinc-800">{column.name}</h3>
            <span className="font-mono-tabular text-xs text-zinc-500">{tasks.length}</span>
          </div>
        )}

        {canEdit && (
          <div className="relative flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => onAddTask(column.id)}
              aria-label={`Add task to ${column.name}`}
              className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={`Column options for ${column.name}`}
              className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900"
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-7 z-20 w-36 rounded-lg border border-zinc-200 bg-white py-1 shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setNameDraft(column.name);
                    setRenaming(true);
                  }}
                  className="block w-full px-3 py-1.5 text-left text-xs text-zinc-700 hover:bg-zinc-50"
                >
                  Rename column
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onArchiveColumn(column.id);
                  }}
                  className="block w-full px-3 py-1.5 text-left text-xs text-red-600 hover:bg-red-50"
                >
                  Archive column
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div
        ref={setNodeRef}
        className="board-scroll flex-1 space-y-2 overflow-y-auto p-2.5 min-h-[220px]"
      >
        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {tasks.map((task) => (
            <SortableTaskCard
              key={task.id}
              task={task}
              disabled={!canEdit}
              onOpen={onOpenTask}
            />
          ))}
        </SortableContext>

        {tasks.length === 0 && (
          <div className="flex h-24 items-center justify-center rounded-lg border border-dashed border-zinc-300/80 text-xs text-zinc-400">
            Drop task here
          </div>
        )}
      </div>
    </div>
  );
}

export function KanbanBoard({
  workspaceId,
  projectId,
  boardId,
  columns,
  tasks,
  members,
  labels,
  canEdit,
  onOpenCreateTask,
}: {
  workspaceId: string;
  projectId: string;
  boardId: string;
  columns: BoardColumnItem[];
  tasks: TaskItem[];
  members: WorkspaceMemberItem[];
  labels: LabelItem[];
  canEdit: boolean;
  onOpenCreateTask: (columnId?: string) => void;
}) {
  const openTaskDrawer = useUiStore((s) => s.openTaskDrawer);
  const pushToast = useUiStore((s) => s.pushToast);
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('ALL');
  const [labelFilter, setLabelFilter] = useState<string>('ALL');
  const [activeDragTask, setActiveDragTask] = useState<TaskItem | null>(null);
  const [addingColumn, setAddingColumn] = useState(false);
  const [newColName, setNewColName] = useState('');

  const moveMutation = useMoveTaskMutation(workspaceId, projectId);

  const createColMutation = useMutation({
    mutationFn: async (name: string) => {
      return apiFetch(`/api/v1/boards/${boardId}/columns`, {
        method: 'POST',
        body: JSON.stringify({ name, statusKey: 'CUSTOM' }),
      });
    },
    onSuccess: () => {
      setNewColName('');
      setAddingColumn(false);
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      pushToast({ variant: 'success', title: 'Column added' });
    },
  });

  const renameColMutation = useMutation({
    mutationFn: async (vars: { colId: string; name: string }) => {
      return apiFetch(`/api/v1/columns/${vars.colId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: vars.name }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
    },
  });

  const archiveColMutation = useMutation({
    mutationFn: async (colId: string) => {
      return apiFetch(`/api/v1/columns/${colId}`, { method: 'DELETE' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      pushToast({ variant: 'success', title: 'Column archived' });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: 'Cannot archive column',
        description: err instanceof Error ? err.message : 'Column must be empty.',
      });
    },
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (q && !t.title.toLowerCase().includes(q) && !t.taskKey.toLowerCase().includes(q)) {
        return false;
      }
      if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false;
      if (assigneeFilter !== 'ALL' && !t.assignees.some((a) => a.id === assigneeFilter)) {
        return false;
      }
      if (labelFilter !== 'ALL' && !t.labels.some((l) => l.id === labelFilter)) {
        return false;
      }
      return true;
    });
  }, [tasks, search, priorityFilter, assigneeFilter, labelFilter]);

  const tasksByCol = useMemo(() => {
    const map = new Map<string, TaskItem[]>();
    for (const c of columns) map.set(c.id, []);
    for (const t of filteredTasks) {
      const list = map.get(t.columnId);
      if (list) list.push(t);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.position - b.position);
    }
    return map;
  }, [columns, filteredTasks]);

  const handleDragStart = (event: DragStartEvent) => {
    const task = event.active.data.current?.task as TaskItem | undefined;
    if (task) setActiveDragTask(task);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragTask(null);
    const { active, over } = event;
    if (!over || !canEdit) return;

    const draggedTask = tasks.find((t) => t.id === String(active.id));
    if (!draggedTask) return;

    const overId = String(over.id);
    let targetColId: string;
    let overTaskId: string | null = null;

    if (overId.startsWith('col:')) {
      targetColId = overId.slice(4);
    } else {
      const overTask = tasks.find((t) => t.id === overId);
      if (!overTask) return;
      targetColId = overTask.columnId;
      overTaskId = overTask.id;
    }

    if (draggedTask.id === overTaskId) return;

    const colTasks = (tasksByCol.get(targetColId) || []).filter(
      (t) => t.id !== draggedTask.id
    );

    let insertIndex = colTasks.length;
    if (overTaskId) {
      const idx = colTasks.findIndex((t) => t.id === overTaskId);
      if (idx >= 0) insertIndex = idx;
    }

    const prevPos = insertIndex > 0 ? colTasks[insertIndex - 1].position : null;
    const nextPos = insertIndex < colTasks.length ? colTasks[insertIndex].position : null;
    const targetCol = columns.find((c) => c.id === targetColId);
    const targetStatus =
      targetCol && targetCol.statusKey !== 'CUSTOM' ? targetCol.statusKey : draggedTask.status;

    moveMutation.mutate({
      taskId: draggedTask.id,
      targetColumnId: targetColId,
      targetStatus: targetStatus as TaskItem['status'],
      prevPosition: prevPos,
      nextPosition: nextPos,
      expectedVersion: draggedTask.version,
    });
  };

  const hasFilters =
    Boolean(search) ||
    priorityFilter !== 'ALL' ||
    assigneeFilter !== 'ALL' ||
    labelFilter !== 'ALL';

  return (
    <div className="flex h-full flex-col gap-4">
      {/* Board Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter board tasks..."
              className="w-48 rounded-md border border-zinc-200 bg-zinc-50 pl-8 pr-3 py-1 text-xs text-zinc-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs text-zinc-700"
          >
            <option value="ALL">All priorities</option>
            <option value="URGENT">Urgent</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          <select
            aria-label="Filter by assignee"
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs text-zinc-700"
          >
            <option value="ALL">All assignees</option>
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.user.fullName}
              </option>
            ))}
          </select>

          {labels.length > 0 && (
            <select
              aria-label="Filter by label"
              value={labelFilter}
              onChange={(e) => setLabelFilter(e.target.value)}
              className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs text-zinc-700"
            >
              <option value="ALL">All labels</option>
              {labels.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          )}

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setPriorityFilter('ALL');
                setAssigneeFilter('ALL');
                setLabelFilter('ALL');
              }}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
            >
              <X className="h-3 w-3" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => onOpenCreateTask()}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Task</span>
          </button>
        )}
      </div>

      {/* Horizontally Scrollable Columns */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="board-scroll flex flex-1 items-start gap-3 overflow-x-auto pb-4">
          {columns.map((col) => (
            <KanbanColumn
              key={col.id}
              column={col}
              tasks={tasksByCol.get(col.id) || []}
              canEdit={canEdit}
              onAddTask={(cid) => onOpenCreateTask(cid)}
              onOpenTask={openTaskDrawer}
              onRenameColumn={(colId, name) => renameColMutation.mutate({ colId, name })}
              onArchiveColumn={(colId) => archiveColMutation.mutate(colId)}
            />
          ))}

          {canEdit && (
            <div className="w-[260px] shrink-0">
              {addingColumn ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (newColName.trim()) createColMutation.mutate(newColName.trim());
                  }}
                  className="rounded-xl border border-zinc-200 bg-white p-3 space-y-2"
                >
                  <input
                    autoFocus
                    value={newColName}
                    onChange={(e) => setNewColName(e.target.value)}
                    placeholder="Column title..."
                    className="w-full rounded-md border border-zinc-300 px-2.5 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={!newColName.trim() || createColMutation.isPending}
                      className="rounded-md bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700"
                    >
                      Add Column
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingColumn(false)}
                      className="rounded-md px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-100"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setAddingColumn(true)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-zinc-300 bg-white/60 py-3 text-xs font-medium text-zinc-600 hover:border-zinc-400 hover:bg-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Column</span>
                </button>
              )}
            </div>
          )}
        </div>

        <DragOverlay>
          {activeDragTask ? (
            <div className="w-[270px]">
              <TaskCardContent task={activeDragTask} isDragging />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

import { useState, type ReactNode } from 'react';
import {
  Check,
  Crosshair,
  GripVertical,
  Inbox,
  ListTree,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { Task, TaskTier } from '@/types/domain';
import { formatHM } from '@/utils/date';
import { DurationPicker } from '@/components/shared/DurationPicker';

interface TaskRowProps {
  task: Task;
  isFocused?: boolean;
  showFocusAction?: boolean;
  onToggleDone: (taskId: string) => void;
  onFocus?: (taskId: string) => void;
  onToggleTier?: (task: Task) => void;
  onUpdateDuration: (taskId: string, minutes: number) => void;
  onUpdateTitle: (taskId: string, title: string) => void;
  onAddSubtask: (taskId: string, title: string) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
  onDeleteSubtask: (taskId: string, subtaskId: string) => void;
  onMoveToInbox?: (taskId: string) => void;
  onDelete: (taskId: string) => void;
  onReorder?: (sourceId: string, targetId: string, targetTier: TaskTier) => void;
}

export function TaskRow({
  task,
  isFocused = false,
  showFocusAction = false,
  onToggleDone,
  onFocus,
  onToggleTier,
  onUpdateDuration,
  onUpdateTitle,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
  onMoveToInbox,
  onDelete,
  onReorder,
}: TaskRowProps) {
  const [expanded, setExpanded] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(task.title);
  const [newSubtask, setNewSubtask] = useState('');
  const [editingDuration, setEditingDuration] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const isDone = task.status === 'done';
  const subDone = task.subtasks.filter((s) => s.done).length;
  const subTotal = task.subtasks.length;

  const commitTitle = () => {
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== task.title) {
      onUpdateTitle(task.id, trimmed);
    } else {
      setDraftTitle(task.title);
    }
    setEditingTitle(false);
  };

  const handleAddSubtask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubtask.trim()) return;
    onAddSubtask(task.id, newSubtask.trim());
    setNewSubtask('');
  };

  const metaItems: ReactNode[] = [];
  if (subTotal > 0) {
    metaItems.push(
      <button
        key="sub"
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="num hover:text-ink-2 cursor-pointer"
      >
        {subDone}/{subTotal} 步骤
      </button>
    );
  }
  if (task.actualMinutes > 0) {
    metaItems.push(
      <span key="actual" className="num">
        已投入 {formatHM(task.actualMinutes)}
      </span>
    );
  }
  if (task.postponedCount > 0) {
    metaItems.push(
      <span
        key="postponed"
        className={task.postponedCount >= 2 ? 'text-ink-2 font-medium' : undefined}
      >
        顺延 {task.postponedCount} 次
      </span>
    );
  }

  return (
    <div
      draggable={Boolean(onReorder) && !editingTitle}
      onDragStart={(e) => {
        if (!onReorder) return;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', task.id);
      }}
      onDragOver={(e) => {
        if (!onReorder) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (!dragOver) setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        if (!onReorder) return;
        e.preventDefault();
        setDragOver(false);
        const sourceId = e.dataTransfer.getData('text/plain');
        if (sourceId && sourceId !== task.id) {
          onReorder(sourceId, task.id, task.tier);
        }
      }}
      onDragEnd={() => setDragOver(false)}
      className={`group relative flex items-start gap-3 border-b border-rule py-3 transition-colors ${
        dragOver ? 'border-t-2 border-t-accent bg-sunken/50' : ''
      } ${
        isFocused
          ? 'before:absolute before:-left-4 before:top-3.5 before:bottom-3.5 before:w-0.5 before:rounded before:bg-accent'
          : ''
      }`}
    >
      {/* Subtle Hover Drag Grip */}
      {onReorder && (
        <span
          aria-hidden
          title="拖拽排序"
          className="hidden sm:flex absolute -left-6 top-3.5 text-ink-3/60 opacity-0 group-hover:opacity-100 transition-opacity cursor-grab active:cursor-grabbing"
        >
          <GripVertical className="h-3.5 w-3.5" />
        </span>
      )}

      {/* Square Checkbox */}
      <button
        type="button"
        onClick={() => onToggleDone(task.id)}
        aria-label={isDone ? '标为未完成' : '标为已完成'}
        className={`mt-[3px] flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border-[1.5px] transition-colors cursor-pointer ${
          isDone
            ? 'bg-accent border-accent text-on-accent'
            : task.tier === 'core'
              ? 'border-accent/65 bg-transparent hover:border-accent'
              : 'border-rule-strong bg-transparent hover:border-accent'
        }`}
      >
        {isDone && <Check className="h-3 w-3 stroke-[2.5]" />}
      </button>

      {/* Main Column */}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline min-w-0">
          {editingTitle ? (
            <input
              type="text"
              autoFocus
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitTitle();
                if (e.key === 'Escape') {
                  setDraftTitle(task.title);
                  setEditingTitle(false);
                }
              }}
              className="flex-1 bg-transparent border-b border-accent text-[15px] text-ink outline-none pb-0.5 mr-3"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setDraftTitle(task.title);
                setEditingTitle(true);
              }}
              className={`truncate text-[15px] text-left cursor-text ${
                isDone
                  ? 'line-through text-ink-3'
                  : isFocused
                    ? 'font-semibold text-ink'
                    : 'text-ink'
              }`}
            >
              {task.title}
            </button>
          )}

          {/* Dotted Leader */}
          {!editingTitle && (
            <span
              aria-hidden
              className="mx-3 flex-1 min-w-6 border-b border-dotted border-rule-strong translate-y-[-3px]"
            />
          )}

          {/* Hover / Focus / Touch Actions */}
          <div className="flex items-center gap-0.5 mr-2 shrink-0 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity">
            {showFocusAction && !isDone && onFocus && (
              <button
                type="button"
                onClick={() => onFocus(task.id)}
                title={isFocused ? '当前专注中' : '设为此刻专注'}
                aria-label={isFocused ? '当前专注中' : '设为此刻专注'}
                className={`btn-icon ${isFocused ? 'text-accent' : ''}`}
              >
                <Crosshair className="h-3.5 w-3.5" />
              </button>
            )}

            {onToggleTier && !isDone && (
              <button
                type="button"
                onClick={() => onToggleTier(task)}
                title={task.tier === 'core' ? '降为备选' : '设为核心'}
                aria-label={task.tier === 'core' ? '降为备选' : '设为核心'}
                className={`btn-icon ${task.tier === 'core' ? 'text-accent' : ''}`}
              >
                <Star
                  className={`h-3.5 w-3.5 ${task.tier === 'core' ? 'fill-current' : ''}`}
                />
              </button>
            )}

            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              title={expanded ? '收起子步骤' : '展开子步骤'}
              aria-label={expanded ? '收起子步骤' : '展开子步骤'}
              className={`btn-icon ${expanded ? 'text-ink' : ''}`}
            >
              <ListTree className="h-3.5 w-3.5" />
            </button>

            {onMoveToInbox && !isDone && (
              <button
                type="button"
                onClick={() => onMoveToInbox(task.id)}
                title="退回收集箱"
                aria-label="退回收集箱"
                className="btn-icon"
              >
                <Inbox className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => onDelete(task.id)}
              title="删除任务"
              aria-label="删除任务"
              className="btn-icon hover:text-danger"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Right-aligned Tabular Duration */}
          <button
            type="button"
            onClick={() => setEditingDuration((prev) => !prev)}
            title="点击调整预估耗时"
            className="num shrink-0 text-[13px] text-ink-2 hover:text-accent transition-colors cursor-pointer"
          >
            {formatHM(task.estimatedMinutes)}
          </button>
        </div>

        {/* Optional Meta Line */}
        {metaItems.length > 0 && (
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-ink-3">
            {metaItems.map((item, index) => (
              <span key={index} className="inline-flex items-center gap-1.5">
                {index > 0 && <span aria-hidden>·</span>}
                {item}
              </span>
            ))}
          </div>
        )}

        {/* Inline Duration Picker */}
        {editingDuration && (
          <div className="mt-2">
            <DurationPicker
              value={task.estimatedMinutes}
              onChange={(mins) => {
                onUpdateDuration(task.id, mins);
                setEditingDuration(false);
              }}
            />
          </div>
        )}

        {/* Inline Subtasks */}
        {expanded && (
          <div className="mt-2 space-y-1 pl-0.5">
            {task.subtasks.map((sub) => (
              <div
                key={sub.id}
                className="group/sub flex items-center gap-2 py-0.5 text-[13px]"
              >
                <button
                  type="button"
                  onClick={() => onToggleSubtask(task.id, sub.id)}
                  aria-label={sub.done ? '取消完成步骤' : '完成步骤'}
                  className={`flex h-3 w-3 shrink-0 items-center justify-center rounded-[3px] border transition-colors cursor-pointer ${
                    sub.done
                      ? 'bg-accent border-accent text-on-accent'
                      : 'border-rule-strong bg-transparent hover:border-accent'
                  }`}
                >
                  {sub.done && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                </button>
                <span
                  className={`flex-1 ${
                    sub.done ? 'line-through text-ink-3' : 'text-ink-2'
                  }`}
                >
                  {sub.title}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteSubtask(task.id, sub.id)}
                  aria-label="删除子步骤"
                  className="opacity-0 group-hover/sub:opacity-100 [@media(hover:none)]:opacity-100 text-ink-3 hover:text-danger transition-opacity cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}

            <form onSubmit={handleAddSubtask} className="pt-1">
              <input
                type="text"
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                placeholder="添加步骤，回车确认"
                className="w-full bg-transparent border-b border-rule py-1 text-[13px] text-ink placeholder:text-ink-3 outline-none focus:border-accent"
              />
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

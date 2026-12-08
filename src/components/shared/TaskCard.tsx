import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Crosshair,
  Inbox,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Task } from '@/types/domain';
import { formatMinutes } from '@/utils/date';
import { DurationPicker } from '@/components/shared/DurationPicker';

interface TaskCardProps {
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
}

export function TaskCard({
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
}: TaskCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(task.title);
  const [newSubtask, setNewSubtask] = useState('');
  const [editingDuration, setEditingDuration] = useState(false);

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

  return (
    <div
      className="paper-card rounded-2xl transition-all"
      style={{
        borderColor: isFocused
          ? 'var(--accent-primary)'
          : 'var(--border-hairline)',
        opacity: isDone ? 0.68 : 1,
      }}
    >
      <div className="flex items-start gap-3 px-4 py-3.5">
        {/* Completion Checkbox */}
        <button
          type="button"
          onClick={() => onToggleDone(task.id)}
          aria-label={isDone ? '标为未完成' : '标为已完成'}
          className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors cursor-pointer"
          style={{
            backgroundColor: isDone ? 'var(--accent-primary)' : 'transparent',
            borderColor: isDone
              ? 'var(--accent-primary)'
              : task.tier === 'core'
                ? 'var(--accent-primary)'
                : 'var(--border-strong)',
            color: 'var(--accent-ink)',
          }}
        >
          {isDone && <Check className="h-3 w-3 stroke-[2.5]" />}
        </button>

        {/* Main Content */}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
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
                className="w-full rounded-lg border px-2 py-0.5 text-sm font-medium"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--accent-primary)',
                  color: 'var(--ink-primary)',
                }}
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDraftTitle(task.title);
                  setEditingTitle(true);
                }}
                className={`text-left text-[15px] font-medium leading-snug cursor-text ${
                  isDone ? 'line-through' : ''
                }`}
                style={{ color: isDone ? 'var(--ink-muted)' : 'var(--ink-primary)' }}
              >
                {task.title}
              </button>
            )}

            {/* Right Quick Meta & Actions */}
            <div className="flex shrink-0 items-center gap-1">
              {showFocusAction && !isDone && onFocus && (
                <button
                  type="button"
                  onClick={() => onFocus(task.id)}
                  title={isFocused ? '当前专注中' : '设为此刻专注'}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer"
                  style={{
                    backgroundColor: isFocused
                      ? 'var(--accent-primary)'
                      : 'var(--bg-surface-subtle)',
                    color: isFocused ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                  }}
                >
                  <Crosshair className="h-3 w-3" />
                  <span className="hidden sm:inline">{isFocused ? '专注中' : '专注'}</span>
                </button>
              )}

              {onToggleTier && !isDone && (
                <button
                  type="button"
                  onClick={() => onToggleTier(task)}
                  title={task.tier === 'core' ? '降为备选' : '升为核心必做'}
                  className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs transition-colors cursor-pointer"
                  style={{
                    backgroundColor:
                      task.tier === 'core'
                        ? 'var(--accent-soft)'
                        : 'var(--bg-surface-subtle)',
                    color:
                      task.tier === 'core'
                        ? 'var(--accent-primary)'
                        : 'var(--ink-muted)',
                  }}
                >
                  <Sparkles className="h-3 w-3" />
                  <span className="hidden sm:inline">
                    {task.tier === 'core' ? '核心' : '设为核心'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Meta Row */}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setEditingDuration((prev) => !prev)}
              className="font-numeric inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 transition-colors cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface-subtle)',
                color: 'var(--ink-secondary)',
              }}
              title="点击调整预估耗时"
            >
              <Clock className="h-3 w-3" style={{ color: 'var(--ink-muted)' }} />
              {formatMinutes(task.estimatedMinutes)}
            </button>

            {task.actualMinutes > 0 && (
              <span
                className="font-numeric rounded-md px-1.5 py-0.5"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent-primary)',
                }}
              >
                已投入 {formatMinutes(task.actualMinutes)}
              </span>
            )}

            {task.postponedCount > 0 && (
              <span
                className="rounded-md px-1.5 py-0.5 font-medium"
                style={{
                  backgroundColor: 'var(--signal-warn-soft)',
                  color: 'var(--signal-warn)',
                }}
              >
                顺延 {task.postponedCount} 次
              </span>
            )}

            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 transition-colors cursor-pointer"
              style={{ color: 'var(--ink-muted)' }}
            >
              {expanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              <span>
                {subTotal > 0 ? `步骤 ${subDone}/${subTotal}` : '拆分子步骤'}
              </span>
            </button>

            <div className="ml-auto flex items-center gap-1">
              {onMoveToInbox && !isDone && (
                <button
                  type="button"
                  onClick={() => onMoveToInbox(task.id)}
                  title="退回收集箱"
                  className="rounded-md p-1 transition-colors cursor-pointer hover:opacity-80"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <Inbox className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onDelete(task.id)}
                title="删除任务"
                aria-label="删除任务"
                className="rounded-md p-1 transition-colors cursor-pointer hover:opacity-80"
                style={{ color: 'var(--ink-muted)' }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {editingDuration && (
            <div
              className="mt-2.5 rounded-xl border p-2.5"
              style={{
                backgroundColor: 'var(--bg-surface-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <DurationPicker
                compact
                value={task.estimatedMinutes}
                onChange={(mins) => {
                  onUpdateDuration(task.id, mins);
                  setEditingDuration(false);
                }}
              />
            </div>
          )}

          {/* Expandable Subtasks */}
          {expanded && (
            <div
              className="mt-3 border-t pt-3"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              {task.subtasks.length > 0 && (
                <ul className="mb-2.5 space-y-1.5">
                  {task.subtasks.map((sub) => (
                    <li key={sub.id} className="group flex items-center gap-2 text-sm">
                      <button
                        type="button"
                        onClick={() => onToggleSubtask(task.id, sub.id)}
                        className="flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer"
                        style={{
                          backgroundColor: sub.done
                            ? 'var(--accent-primary)'
                            : 'transparent',
                          borderColor: sub.done
                            ? 'var(--accent-primary)'
                            : 'var(--border-strong)',
                          color: 'var(--accent-ink)',
                        }}
                      >
                        {sub.done && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                      </button>
                      <span
                        className={`flex-1 text-xs ${sub.done ? 'line-through' : ''}`}
                        style={{
                          color: sub.done ? 'var(--ink-muted)' : 'var(--ink-secondary)',
                        }}
                      >
                        {sub.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteSubtask(task.id, sub.id)}
                        aria-label="删除子步骤"
                        className="opacity-0 transition-opacity group-hover:opacity-100 cursor-pointer"
                        style={{ color: 'var(--ink-muted)' }}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <form onSubmit={handleAddSubtask} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newSubtask}
                  onChange={(e) => setNewSubtask(e.target.value)}
                  placeholder="拆出下一步可执行小动作，回车添加..."
                  className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-surface-subtle)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-primary)',
                  }}
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  <Plus className="h-3 w-3" />
                  添加
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

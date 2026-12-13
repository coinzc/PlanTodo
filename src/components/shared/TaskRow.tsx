import { useState, type ReactNode } from 'react';
import {
  Check,
  Clock,
  Crosshair,
  GripVertical,
  Inbox,
  ListTree,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { Task, TaskTier } from '@/types/domain';
import { usePlanStore } from '@/store/usePlanStore';
import { formatHM, formatMinutes } from '@/utils/date';
import { ActualTimePrompt } from '@/components/shared/ActualTimePrompt';
import { DurationPicker } from '@/components/shared/DurationPicker';
import { PostponeAdvice } from '@/components/shared/PostponeAdvice';
import { StatusChip } from '@/components/shared/StatusChip';

const CIRCLED_NUMS = ['①', '②', '③'];

interface TaskRowProps {
  task: Task;
  coreIndex?: number;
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
  onScheduleTask?: (taskId: string, scheduledStart: string | null) => void;
  onDelete: (taskId: string) => void;
  onReorder?: (sourceId: string, targetId: string, targetTier: TaskTier) => void;
}

const QUICK_SCHEDULE_SLOTS = ['09:30', '11:00', '14:00', '16:00', '19:30'];

export function TaskRow({
  task,
  coreIndex,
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
  onScheduleTask,
  onDelete,
  onReorder,
}: TaskRowProps) {
  const [expanded, setExpanded] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(task.title);
  const [newSubtask, setNewSubtask] = useState('');
  const [editingDuration, setEditingDuration] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState(false);
  const [editingActual, setEditingActual] = useState(false);
  const [showPostponeAdvice, setShowPostponeAdvice] = useState(false);
  const [draftTime, setDraftTime] = useState(task.scheduledStart ?? '14:00');
  const [dragOver, setDragOver] = useState(false);

  const pendingActualPromptTaskId = usePlanStore((s) => s.pendingActualPromptTaskId);
  const setActualMinutes = usePlanStore((s) => s.setActualMinutes);
  const dismissActualPrompt = usePlanStore((s) => s.dismissActualPrompt);

  const isDone = task.status === 'done';
  const showActualPrompt =
    isDone && (pendingActualPromptTaskId === task.id || editingActual);
  const isCore = task.tier === 'core';
  const subDone = task.subtasks.filter((s) => s.done).length;
  const subTotal = task.subtasks.length;
  const coreSymbol =
    isCore && coreIndex !== undefined && coreIndex >= 1 && coreIndex <= 3
      ? CIRCLED_NUMS[coreIndex - 1]
      : null;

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
  if (isDone && task.actualMinutes > 0) {
    const isOverrun30 =
      task.estimatedMinutes > 0 &&
      (task.actualMinutes - task.estimatedMinutes) / task.estimatedMinutes > 0.3;
    metaItems.push(
      <button
        key="actual-compare"
        type="button"
        data-testid="actual-vs-est"
        onClick={() => setEditingActual((prev) => !prev)}
        title="点击修正实际耗时"
        className="num hover:underline cursor-pointer"
      >
        预 {formatMinutes(task.estimatedMinutes)} ·{' '}
        <span className={isOverrun30 ? 'text-amber font-medium' : 'text-ink-2'}>
          实 {formatMinutes(task.actualMinutes)}
        </span>
      </button>
    );
  } else if (!isDone && task.actualMinutes > 0) {
    metaItems.push(
      <span key="actual" className="num">
        已投入 {formatHM(task.actualMinutes)}
      </span>
    );
  } else if (isDone && task.actualMinutes === 0 && !showActualPrompt) {
    metaItems.push(
      <button
        key="record-actual"
        type="button"
        onClick={() => setEditingActual(true)}
        className="hover:text-accent cursor-pointer"
      >
        补录实际耗时
      </button>
    );
  }
  if (task.postponedCount === 1) {
    metaItems.push(<span key="postponed-1">顺延 1 次</span>);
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
      className={`group relative flex items-start gap-3 min-h-[44px] py-2.5 px-2.5 -mx-2.5 rounded-[var(--radius-ctl)] border-b border-rule/50 hover:bg-sunken/70 transition-colors ${
        dragOver ? 'border-t-2 border-t-accent bg-sunken' : ''
      } ${isFocused && !isDone ? 'bg-accent-tint/45 hover:bg-accent-tint/65' : ''}`}
    >
      {/* Subtle Hover Drag Grip */}
      {onReorder && (
        <span
          aria-hidden
          title="拖拽排序"
          className="hidden sm:flex absolute -left-5 top-3.5 text-ink-3/60 opacity-0 group-hover:opacity-100 transition-opacity cursor-grab active:cursor-grabbing"
        >
          <GripVertical className="h-3.5 w-3.5" />
        </span>
      )}

      {/* Square Checkbox */}
      <button
        type="button"
        onClick={() => onToggleDone(task.id)}
        aria-label={isDone ? '标为未完成' : '标为已完成'}
        className={`mt-[2px] flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border-[1.5px] transition-colors cursor-pointer ${
          isDone
            ? 'bg-accent border-accent text-on-accent animate-check-pop'
            : isCore
              ? 'border-accent/70 bg-transparent hover:border-accent'
              : 'border-rule-strong bg-transparent hover:border-accent'
        }`}
      >
        {isDone && <Check className="h-3 w-3 stroke-[2.5]" />}
      </button>

      {/* Main Column */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 min-w-0">
          {coreSymbol && (
            <span
              aria-hidden
              className={`num shrink-0 text-body-sm leading-none ${
                isDone ? 'text-ink-3' : 'text-accent font-medium'
              }`}
            >
              {coreSymbol}
            </span>
          )}

          {task.scheduledStart && (
            <button
              type="button"
              data-testid="task-scheduled-badge"
              onClick={() => {
                if (!onScheduleTask) return;
                setDraftTime(task.scheduledStart ?? '14:00');
                setEditingSchedule((prev) => !prev);
              }}
              title="点击调整或清除固定时段"
              className={`num shrink-0 rounded-[4px] px-1.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                isDone
                  ? 'bg-sunken text-ink-3'
                  : 'bg-accent-tint text-accent hover:bg-accent hover:text-on-accent'
              }`}
            >
              {task.scheduledStart}
            </button>
          )}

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
              className="flex-1 bg-transparent border-b border-accent text-body text-ink outline-none pb-0.5 mr-2"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setDraftTitle(task.title);
                setEditingTitle(true);
              }}
              className={`min-w-0 flex-1 truncate text-body text-left cursor-text ${
                isDone
                  ? 'line-through decoration-rule-strong text-ink-3'
                  : isFocused
                    ? 'font-semibold text-ink'
                    : isCore
                      ? 'font-medium text-ink'
                      : 'font-normal text-ink-2'
              }`}
            >
              {task.title}
            </button>
          )}

          {/* Hover / Focus / Touch Actions */}
          <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity">
            {showFocusAction && !isDone && onFocus && (
              <button
                type="button"
                onClick={() => onFocus(task.id)}
                title={isFocused ? '当前专注中' : '设为此刻专注'}
                aria-label={isFocused ? '当前专注中' : '设为此刻专注'}
                className={`btn-icon h-7 w-7 ${isFocused ? 'text-accent' : ''}`}
              >
                <Crosshair className="h-3.5 w-3.5" />
              </button>
            )}

            {onScheduleTask && !isDone && (
              <button
                type="button"
                onClick={() => {
                  setDraftTime(task.scheduledStart ?? '14:00');
                  setEditingSchedule((prev) => !prev);
                }}
                title={task.scheduledStart ? `已排 ${task.scheduledStart}（点击修改）` : '安排时段'}
                aria-label="安排时段"
                className={`btn-icon h-7 w-7 ${
                  task.scheduledStart || editingSchedule ? 'text-accent' : ''
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
              </button>
            )}

            {onToggleTier && !isDone && (
              <button
                type="button"
                onClick={() => onToggleTier(task)}
                title={isCore ? '降为备选' : '设为核心'}
                aria-label={isCore ? '降为备选' : '设为核心'}
                className={`btn-icon h-7 w-7 ${isCore ? 'text-accent' : ''}`}
              >
                <Star
                  className={`h-3.5 w-3.5 ${isCore ? 'fill-current' : ''}`}
                />
              </button>
            )}

            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              title={expanded ? '收起子步骤' : '展开子步骤'}
              aria-label={expanded ? '收起子步骤' : '展开子步骤'}
              className={`btn-icon h-7 w-7 ${expanded ? 'text-ink' : ''}`}
            >
              <ListTree className="h-3.5 w-3.5" />
            </button>

            {onMoveToInbox && !isDone && (
              <button
                type="button"
                onClick={() => onMoveToInbox(task.id)}
                title="退回收集箱"
                aria-label="退回收集箱"
                className="btn-icon h-7 w-7"
              >
                <Inbox className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => onDelete(task.id)}
              title="删除任务"
              aria-label="删除任务"
              className="btn-icon h-7 w-7 hover:text-danger"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Right-aligned Fixed-Width Tabular Duration Column */}
          <button
            type="button"
            onClick={() => setEditingDuration((prev) => !prev)}
            title="点击调整预估耗时"
            className={`num w-14 shrink-0 text-right text-body-sm transition-colors cursor-pointer ${
              isDone ? 'text-ink-3' : 'text-ink-2 hover:text-accent'
            }`}
          >
            {formatHM(task.estimatedMinutes)}
          </button>
        </div>

        {/* Optional Meta Line + Amber Postpone Chip */}
        {(metaItems.length > 0 || task.postponedCount >= 2) && (
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-ink-3">
            {metaItems.map((item, index) => (
              <span key={index} className="inline-flex items-center gap-2">
                {index > 0 && <span aria-hidden>·</span>}
                {item}
              </span>
            ))}
            {task.postponedCount === 2 && (
              <StatusChip tone="amber">顺延 2 次</StatusChip>
            )}
            {task.postponedCount >= 3 &&
              (!isDone ? (
                <button
                  type="button"
                  data-testid="postpone-chip-trigger"
                  onClick={() => setShowPostponeAdvice((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-tint text-amber hover:bg-amber-bar hover:text-white px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer"
                >
                  已顺延 {task.postponedCount} 次 · 建议处理
                </button>
              ) : (
                <StatusChip tone="amber">顺延 {task.postponedCount} 次</StatusChip>
              ))}
          </div>
        )}

        {/* Smart Postpone Advice (for tasks postponed >= 3 times) */}
        {showPostponeAdvice && !isDone && task.postponedCount >= 3 && (
          <PostponeAdvice
            task={task}
            onClose={() => setShowPostponeAdvice(false)}
          />
        )}

        {/* Inline Actual Time Prompt (on unchecked->done with 0 timer minutes, or manual edit) */}
        {showActualPrompt && (
          <ActualTimePrompt
            estimatedMinutes={task.estimatedMinutes}
            initialActualMinutes={task.actualMinutes}
            onSelectMinutes={(mins) => {
              setActualMinutes(task.id, mins, 'manual');
              setEditingActual(false);
            }}
            onSkip={() => {
              if (pendingActualPromptTaskId === task.id) {
                dismissActualPrompt();
              }
              setEditingActual(false);
            }}
          />
        )}

        {/* Inline Schedule Picker */}
        {editingSchedule && onScheduleTask && (
          <div
            data-testid="schedule-picker"
            className="mt-2 flex flex-wrap items-center gap-1.5 rounded-[var(--radius-ctl)] bg-sunken border border-rule/70 px-2.5 py-2 text-caption"
          >
            <span className="text-ink-3 mr-1">时段</span>
            {QUICK_SCHEDULE_SLOTS.map((slot) => (
              <button
                key={slot}
                type="button"
                onClick={() => {
                  onScheduleTask(task.id, slot);
                  setEditingSchedule(false);
                }}
                className={`num rounded-[4px] px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                  task.scheduledStart === slot
                    ? 'bg-accent text-on-accent'
                    : 'bg-surface text-ink-2 hover:text-accent border border-rule/60'
                }`}
              >
                {slot}
              </button>
            ))}
            <input
              type="time"
              aria-label="自定义开始时间"
              value={draftTime}
              onChange={(e) => setDraftTime(e.target.value)}
              className="field num h-7 py-0 px-2 text-caption w-auto"
            />
            <button
              type="button"
              onClick={() => {
                if (draftTime) {
                  onScheduleTask(task.id, draftTime);
                  setEditingSchedule(false);
                }
              }}
              className="btn btn-primary h-7 px-2.5 text-caption"
            >
              确定
            </button>
            {task.scheduledStart && (
              <button
                type="button"
                onClick={() => {
                  onScheduleTask(task.id, null);
                  setEditingSchedule(false);
                }}
                className="btn btn-ghost h-7 px-2 text-caption text-ink-3 hover:text-danger"
              >
                清除
              </button>
            )}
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
          <div className="mt-2.5 space-y-1.5 pl-0.5">
            {task.subtasks.map((sub) => (
              <div
                key={sub.id}
                className="group/sub flex items-center gap-2 py-0.5 text-body-sm"
              >
                <button
                  type="button"
                  onClick={() => onToggleSubtask(task.id, sub.id)}
                  aria-label={sub.done ? '取消完成步骤' : '完成步骤'}
                  className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border transition-colors cursor-pointer ${
                    sub.done
                      ? 'bg-accent border-accent text-on-accent'
                      : 'border-rule-strong bg-transparent hover:border-accent'
                  }`}
                >
                  {sub.done && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                </button>
                <span
                  className={`flex-1 ${
                    sub.done
                      ? 'line-through decoration-rule-strong text-ink-3'
                      : 'text-ink-2'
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
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}

            <form onSubmit={handleAddSubtask} className="pt-1">
              <input
                type="text"
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                placeholder="添加步骤，回车确认"
                className="w-full bg-transparent border-b border-rule py-1 text-body-sm text-ink placeholder:text-ink-3 outline-none focus:border-accent"
              />
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

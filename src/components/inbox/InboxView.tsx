import { useState } from 'react';
import { Check, ListTree, Plus, Trash2, X } from 'lucide-react';
import type { Task } from '@/types/domain';
import { sortTasksByOrder, usePlanStore } from '@/store/usePlanStore';
import {
  formatHM,
  getLocalDateKey,
  getTomorrowDateKey,
} from '@/utils/date';
import { PageLayout } from '@/components/layout/PageLayout';
import { PageHeader } from '@/components/shared/PageHeader';
import { DurationPicker } from '@/components/shared/DurationPicker';

interface InboxViewProps {
  now: Date;
}

function InboxRow({
  task,
  todayKey,
  tomorrowKey,
}: {
  task: Task;
  todayKey: string;
  tomorrowKey: string;
}) {
  const updateTask = usePlanStore((s) => s.updateTask);
  const moveTaskToDate = usePlanStore((s) => s.moveTaskToDate);
  const deleteTask = usePlanStore((s) => s.deleteTask);
  const addSubtask = usePlanStore((s) => s.addSubtask);
  const toggleSubtask = usePlanStore((s) => s.toggleSubtask);
  const deleteSubtask = usePlanStore((s) => s.deleteSubtask);
  const pushToast = usePlanStore((s) => s.pushToast);

  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(task.title);
  const [editingDuration, setEditingDuration] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [newSubtask, setNewSubtask] = useState('');

  const commitTitle = () => {
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== task.title) {
      updateTask(task.id, { title: trimmed });
    } else {
      setDraftTitle(task.title);
    }
    setEditingTitle(false);
  };

  const handleAddSubtask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubtask.trim()) return;
    addSubtask(task.id, newSubtask.trim());
    setNewSubtask('');
  };

  const subDone = task.subtasks.filter((s) => s.done).length;
  const subTotal = task.subtasks.length;

  return (
    <div className="group min-h-[44px] py-2.5 px-2.5 -mx-2.5 rounded-[var(--radius-ctl)] border-b border-rule/50 hover:bg-sunken/70 transition-colors">
      <div className="flex items-center gap-3 text-body">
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
            className="flex-1 bg-transparent border-b border-accent text-body text-ink outline-none pb-0.5"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraftTitle(task.title);
              setEditingTitle(true);
            }}
            className="min-w-0 flex-1 truncate text-left text-ink font-medium cursor-text"
          >
            {task.title}
          </button>
        )}

        <div className="flex shrink-0 items-center gap-2 text-caption">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            title={expanded ? '收起子步骤' : '预先拆分子步骤'}
            aria-label={expanded ? '收起子步骤' : '预先拆分子步骤'}
            className={`btn-icon h-7 w-7 ${expanded ? 'text-ink' : ''}`}
          >
            <ListTree className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              moveTaskToDate(task.id, todayKey, 'optional');
              pushToast(`已将「${task.title}」排入今日备选`, 'info');
            }}
            className="px-1.5 py-0.5 rounded-[4px] text-ink-2 hover:bg-surface hover:text-ink transition-colors cursor-pointer"
          >
            今天
          </button>
          <button
            type="button"
            onClick={() => {
              moveTaskToDate(task.id, tomorrowKey, 'optional');
              pushToast(`已将「${task.title}」排入明日计划`, 'success');
            }}
            className="px-1.5 py-0.5 rounded-[4px] text-accent font-medium hover:bg-accent-tint transition-colors cursor-pointer"
          >
            明天
          </button>
          <button
            type="button"
            onClick={() => deleteTask(task.id)}
            aria-label="删除收集箱任务"
            className="btn-icon h-7 w-7 hover:text-danger"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setEditingDuration((prev) => !prev)}
          title="点击调整预估耗时"
          className="num w-14 text-right shrink-0 text-body-sm text-ink-2 hover:text-accent transition-colors cursor-pointer"
        >
          {formatHM(task.estimatedMinutes)}
        </button>
      </div>

      {subTotal > 0 && !expanded && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="num mt-1 text-caption text-ink-3 hover:text-ink-2 cursor-pointer"
        >
          {subDone}/{subTotal} 步骤
        </button>
      )}

      {editingDuration && (
        <div className="mt-2">
          <DurationPicker
            value={task.estimatedMinutes}
            onChange={(mins) => {
              updateTask(task.id, { estimatedMinutes: mins });
              setEditingDuration(false);
            }}
          />
        </div>
      )}

      {expanded && (
        <div className="mt-2.5 space-y-1.5 pl-0.5">
          {task.subtasks.map((sub) => (
            <div
              key={sub.id}
              className="group/sub flex items-center gap-2 py-0.5 text-body-sm"
            >
              <button
                type="button"
                onClick={() => toggleSubtask(task.id, sub.id)}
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
                onClick={() => deleteSubtask(task.id, sub.id)}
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
              placeholder="预先拆出小步骤，回车确认"
              className="w-full bg-transparent border-b border-rule py-1 text-body-sm text-ink placeholder:text-ink-3 outline-none focus:border-accent"
            />
          </form>
        </div>
      )}
    </div>
  );
}

export function InboxView({ now }: InboxViewProps) {
  const todayKey = getLocalDateKey(now);
  const tomorrowKey = getTomorrowDateKey(now);

  const tasks = usePlanStore((s) => s.tasks);
  const addTask = usePlanStore((s) => s.addTask);

  const [title, setTitle] = useState('');
  const [minutes, setMinutes] = useState(30);

  const inboxTasks = sortTasksByOrder(
    tasks.filter((t) => t.bucket === 'inbox' && t.status === 'todo')
  );

  const handleCapture = () => {
    const trimmed = title.trim();
    if (!trimmed) return;
    addTask({
      title: trimmed,
      bucket: 'inbox',
      estimatedMinutes: minutes,
    });
    setTitle('');
  };

  return (
    <PageLayout>
      <PageHeader title="收集箱" subtitle="想到就记，支持点击编辑与预先拆解。" />

      {/* Elevated Quick Capture Card */}
      <div className="card px-4 py-3 mb-6">
        <div className="flex items-center gap-3">
          <Plus className="h-4 w-4 shrink-0 text-accent" />
          <input
            type="text"
            data-composer-input="true"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleCapture();
              } else if (e.key === 'Escape') {
                setTitle('');
              }
            }}
            placeholder="记下闪过的念头或待办，回车存入..."
            className="flex-1 bg-transparent outline-none text-body text-ink placeholder:text-ink-3"
          />
        </div>

        {title.trim().length > 0 && (
          <div className="mt-3 pt-2.5 border-t border-rule/60 flex flex-wrap items-center gap-4 pl-7">
            <DurationPicker value={minutes} onChange={setMinutes} />
            <button
              type="button"
              onClick={handleCapture}
              className="ml-auto text-caption font-medium text-accent hover:text-accent-hover cursor-pointer"
            >
              ↵ 添加
            </button>
          </div>
        )}
      </div>

      {/* Inbox List */}
      {inboxTasks.length === 0 ? (
        <p className="py-10 text-center text-body-sm text-ink-3">收集箱是空的</p>
      ) : (
        <div>
          {inboxTasks.map((task) => (
            <InboxRow
              key={task.id}
              task={task}
              todayKey={todayKey}
              tomorrowKey={tomorrowKey}
            />
          ))}
        </div>
      )}
    </PageLayout>
  );
}

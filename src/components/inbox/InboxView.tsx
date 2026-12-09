import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { usePlanStore } from '@/store/usePlanStore';
import {
  formatHM,
  getLocalDateKey,
  getTomorrowDateKey,
} from '@/utils/date';
import { PageHeader } from '@/components/shared/PageHeader';
import { DurationPicker } from '@/components/shared/DurationPicker';

interface InboxViewProps {
  now: Date;
}

export function InboxView({ now }: InboxViewProps) {
  const todayKey = getLocalDateKey(now);
  const tomorrowKey = getTomorrowDateKey(now);

  const tasks = usePlanStore((s) => s.tasks);
  const addTask = usePlanStore((s) => s.addTask);
  const moveTaskToDate = usePlanStore((s) => s.moveTaskToDate);
  const deleteTask = usePlanStore((s) => s.deleteTask);
  const pushToast = usePlanStore((s) => s.pushToast);

  const [title, setTitle] = useState('');
  const [minutes, setMinutes] = useState(30);

  const inboxTasks = tasks.filter(
    (t) => t.bucket === 'inbox' && t.status === 'todo'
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
    <div>
      <PageHeader title="收集箱" subtitle="想到就记，规划明天时再挑。" />

      {/* Inline Capture Row */}
      <div className="mt-4 border-b border-rule">
        <div className="flex items-center gap-3 py-2.5">
          <Plus className="h-4 w-4 shrink-0 text-ink-3" />
          <input
            type="text"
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
            className="flex-1 bg-transparent outline-none text-[15px] text-ink placeholder:text-ink-3"
          />
        </div>

        {title.trim().length > 0 && (
          <div className="flex flex-wrap items-center gap-4 pl-7 pb-2.5">
            <DurationPicker value={minutes} onChange={setMinutes} />
            <button
              type="button"
              onClick={handleCapture}
              className="ml-auto text-xs text-ink-3 hover:text-ink cursor-pointer"
            >
              ↵ 添加
            </button>
          </div>
        )}
      </div>

      {/* Inbox Ledger Rows */}
      {inboxTasks.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-ink-3">收集箱是空的</p>
      ) : (
        <div>
          {inboxTasks.map((task) => (
            <div
              key={task.id}
              className="group flex items-baseline gap-3 py-3 border-b border-rule text-[15px]"
            >
              <span className="truncate text-ink">{task.title}</span>
              <span
                aria-hidden
                className="flex-1 min-w-6 border-b border-dotted border-rule-strong translate-y-[-3px]"
              />
              <div className="flex shrink-0 items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    moveTaskToDate(task.id, todayKey, 'optional');
                    pushToast(`已将「${task.title}」排入今日备选`, 'info');
                  }}
                  className="text-ink-2 hover:text-ink cursor-pointer"
                >
                  今天
                </button>
                <button
                  type="button"
                  onClick={() => {
                    moveTaskToDate(task.id, tomorrowKey, 'optional');
                    pushToast(`已将「${task.title}」排入明日计划`, 'success');
                  }}
                  className="text-accent hover:underline cursor-pointer"
                >
                  明天
                </button>
                <button
                  type="button"
                  onClick={() => deleteTask(task.id)}
                  aria-label="删除收集箱任务"
                  className="btn-icon hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <span className="num shrink-0 text-[13px] text-ink-3">
                {formatHM(task.estimatedMinutes)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

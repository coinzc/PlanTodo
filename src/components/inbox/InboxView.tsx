import { useState } from 'react';
import { CalendarClock, Clock, Plus, SunMedium, Trash2 } from 'lucide-react';
import { usePlanStore } from '@/store/usePlanStore';
import {
  formatMinutes,
  getLocalDateKey,
  getTomorrowDateKey,
} from '@/utils/date';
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

  const handleCapture = (e: React.FormEvent) => {
    e.preventDefault();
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
    <div className="space-y-6">
      <header>
        <p className="text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
          脑内收集箱
        </p>
        <h1
          className="font-editorial mt-1 text-2xl sm:text-3xl font-semibold"
          style={{ color: 'var(--ink-primary)' }}
        >
          先把念头倒出来，不打断今天
        </h1>
        <p className="mt-1.5 text-sm" style={{ color: 'var(--ink-muted)' }}>
          白天突然想起的事全部丢到这里，等晚上规划明天时再冷静决定要不要排进预算。
        </p>
      </header>

      {/* Zero-friction Capture Box */}
      <form onSubmit={handleCapture} className="paper-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="脑子里闪过的待办、灵感或杂事，回车立刻存入..."
            className="flex-1 rounded-xl border px-3.5 py-2.5 text-sm"
            style={{
              backgroundColor: 'var(--bg-surface-subtle)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)',
            }}
          />
          <button
            type="submit"
            disabled={!title.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-medium transition-opacity cursor-pointer disabled:opacity-40"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-ink)',
            }}
          >
            <Plus className="h-4 w-4" />
            存入收集箱
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            粗略耗时：
          </span>
          <DurationPicker value={minutes} onChange={setMinutes} compact />
        </div>
      </form>

      {/* Inbox List */}
      {inboxTasks.length === 0 ? (
        <div className="paper-card rounded-2xl p-10 text-center">
          <p className="font-editorial text-lg font-medium" style={{ color: 'var(--ink-primary)' }}>
            收集箱一片清净
          </p>
          <p className="mt-1.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
            想到任何以后要做的事都可以随手丢进来，让大脑保持空杯状态。
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {inboxTasks.map((task) => (
            <div
              key={task.id}
              className="paper-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3.5"
            >
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-medium" style={{ color: 'var(--ink-primary)' }}>
                  {task.title}
                </p>
                <span
                  className="font-numeric mt-1 inline-flex items-center gap-1 text-xs"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <Clock className="h-3 w-3" />
                  预估 {formatMinutes(task.estimatedMinutes)}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    moveTaskToDate(task.id, todayKey, 'optional');
                    pushToast(`已将「${task.title}」排入今日备选`, 'info');
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface-subtle)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  <SunMedium className="h-3.5 w-3.5" />
                  排进今天
                </button>
                <button
                  type="button"
                  onClick={() => {
                    moveTaskToDate(task.id, tomorrowKey, 'optional');
                    pushToast(`已将「${task.title}」排入明日计划`, 'success');
                  }}
                  className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  排进明天
                </button>
                <button
                  type="button"
                  onClick={() => deleteTask(task.id)}
                  aria-label="删除收集箱任务"
                  className="rounded-lg p-1.5 cursor-pointer"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

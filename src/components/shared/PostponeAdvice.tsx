import { useState } from 'react';
import { ArrowDownCircle, Inbox, Plus, Scissors, Trash2, X } from 'lucide-react';
import type { Task } from '@/types/domain';
import { usePlanStore } from '@/store/usePlanStore';

interface PostponeAdviceProps {
  task: Task;
  /** Optional overrides when rendered inside ShutdownModal triage */
  onChooseInbox?: () => void;
  onChooseDrop?: () => void;
  onClose?: () => void;
}

export function PostponeAdvice({
  task,
  onChooseInbox,
  onChooseDrop,
  onClose,
}: PostponeAdviceProps) {
  const splitTask = usePlanStore((s) => s.splitTask);
  const updateTask = usePlanStore((s) => s.updateTask);
  const moveTaskToInbox = usePlanStore((s) => s.moveTaskToInbox);
  const dropTask = usePlanStore((s) => s.dropTask);
  const pushToast = usePlanStore((s) => s.pushToast);

  const [splitting, setSplitting] = useState(false);
  const [drafts, setDrafts] = useState<string[]>(['', '']);

  const handleSplitSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const valid = drafts.map((d) => d.trim()).filter(Boolean);
    if (valid.length < 2) {
      pushToast('请至少填写 2 个拆分后的小任务标题', 'warn');
      return;
    }
    const res = splitTask(task.id, valid);
    if (res.ok) {
      pushToast(`已拆分为 ${res.data.length} 个小任务（原任务已归档，可撤销）`, 'success');
      onClose?.();
    }
  };

  return (
    <div
      data-testid="postpone-advice"
      className="mt-2.5 rounded-[var(--radius-ctl)] bg-amber-tint/85 border border-amber-bar/35 px-3.5 py-3 text-caption"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-amber font-medium leading-relaxed">
          这项任务已顺延 <span className="num font-semibold">{task.postponedCount}</span>{' '}
          次——通常意味着颗粒度太大或优先级已变，建议主动减负：
        </p>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="收起顺延建议"
            className="text-amber/70 hover:text-amber p-0.5 cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* 4 Action Pills */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSplitting((prev) => !prev)}
          className={`inline-flex items-center gap-1 rounded-[5px] px-2.5 py-1 font-medium transition-colors cursor-pointer ${
            splitting
              ? 'bg-amber-bar text-white'
              : 'bg-surface text-amber hover:bg-canvas shadow-xs'
          }`}
        >
          <Scissors className="h-3 w-3" />
          拆成 2–3 小步
        </button>

        {task.tier === 'core' && (
          <button
            type="button"
            onClick={() => {
              updateTask(task.id, { tier: 'optional' });
              pushToast('已降为备选任务，减轻核心压力', 'info');
              onClose?.();
            }}
            className="inline-flex items-center gap-1 rounded-[5px] bg-surface text-ink-2 hover:text-ink px-2.5 py-1 font-medium shadow-xs transition-colors cursor-pointer"
          >
            <ArrowDownCircle className="h-3 w-3" />
            降为备选
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            if (onChooseInbox) {
              onChooseInbox();
            } else {
              moveTaskToInbox(task.id);
              pushToast('已退回收集箱，轻装上阵', 'info');
              onClose?.();
            }
          }}
          className="inline-flex items-center gap-1 rounded-[5px] bg-surface text-ink-2 hover:text-ink px-2.5 py-1 font-medium shadow-xs transition-colors cursor-pointer"
        >
          <Inbox className="h-3 w-3" />
          放回收集箱
        </button>

        <button
          type="button"
          onClick={() => {
            if (onChooseDrop) {
              onChooseDrop();
            } else {
              dropTask(task.id);
              onClose?.();
            }
          }}
          className="inline-flex items-center gap-1 rounded-[5px] bg-surface text-danger hover:bg-danger hover:text-white px-2.5 py-1 font-medium shadow-xs transition-colors cursor-pointer"
        >
          <Trash2 className="h-3 w-3" />
          果断放弃
        </button>
      </div>

      {/* Inline Split Form */}
      {splitting && (
        <form
          onSubmit={handleSplitSubmit}
          data-testid="postpone-split-form"
          className="mt-3 space-y-2 border-t border-amber-bar/25 pt-2.5"
        >
          {drafts.map((val, idx) => (
            <input
              key={idx}
              type="text"
              autoFocus={idx === 0}
              value={val}
              onChange={(e) => {
                const next = [...drafts];
                next[idx] = e.target.value;
                setDrafts(next);
              }}
              placeholder={`第 ${idx + 1} 小步（例如：15 分钟能启动的具体动作）`}
              className="w-full rounded-[5px] bg-surface border border-amber-bar/35 px-2.5 py-1.5 text-caption text-ink placeholder:text-ink-3 outline-none focus:border-amber-bar"
            />
          ))}

          <div className="flex items-center justify-between gap-2 pt-0.5">
            {drafts.length < 3 ? (
              <button
                type="button"
                onClick={() => setDrafts((prev) => [...prev, ''])}
                className="inline-flex items-center gap-1 text-amber hover:underline cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                再加第 3 步
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSplitting(false)}
                className="btn btn-ghost h-7 px-2.5 text-caption"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={drafts.filter((d) => d.trim()).length < 2}
                className="btn h-7 px-3 text-caption bg-amber-bar text-white hover:opacity-90 disabled:opacity-40"
              >
                确认拆分
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}

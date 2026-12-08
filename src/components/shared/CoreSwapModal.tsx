import { X, ArrowLeftRight } from 'lucide-react';
import type { Task } from '@/types/domain';
import { formatMinutes } from '@/utils/date';

interface CoreSwapModalProps {
  open: boolean;
  incomingTitle: string;
  coreTasks: Task[];
  onSelectReplace: (outgoingCoreTaskId: string) => void;
  onAddAsOptional?: () => void;
  onClose: () => void;
}

export function CoreSwapModal({
  open,
  incomingTitle,
  coreTasks,
  onSelectReplace,
  onAddAsOptional,
  onClose,
}: CoreSwapModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(18, 22, 19, 0.45)', backdropFilter: 'blur(3px)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="core-swap-title"
    >
      <div className="paper-card-lift w-full max-w-md rounded-2xl p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p
              className="text-xs font-medium uppercase tracking-wider"
              style={{ color: 'var(--signal-warn)' }}
            >
              核心必做上限（3 / 3）
            </p>
            <h3
              id="core-swap-title"
              className="font-editorial mt-1 text-lg font-semibold"
              style={{ color: 'var(--ink-primary)' }}
            >
              每天最多保留 3 件核心任务
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="rounded-lg p-1.5 transition-colors cursor-pointer hover:opacity-80"
            style={{ color: 'var(--ink-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
          要将「<span className="font-medium">{incomingTitle}</span>」设为核心必做，请先选择一项降为“备选”，以保持当天的专注边界：
        </p>

        <div className="mt-4 space-y-2">
          {coreTasks.map((task) => (
            <button
              key={task.id}
              type="button"
              onClick={() => onSelectReplace(task.id)}
              className="flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="min-w-0">
                <p
                  className="truncate text-sm font-medium"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  {task.title}
                </p>
                <p className="font-numeric mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
                  预估 {formatMinutes(task.estimatedMinutes)}
                </p>
              </div>
              <span
                className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent-primary)',
                }}
              >
                <ArrowLeftRight className="h-3 w-3" />
                替换它
              </span>
            </button>
          ))}
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          {onAddAsOptional && (
            <button
              type="button"
              onClick={onAddAsOptional}
              className="rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer"
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-secondary)',
              }}
            >
              改放进备选清单
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface-subtle)',
              color: 'var(--ink-secondary)',
            }}
          >
            取消
          </button>
        </div>
      </div>
    </div>
  );
}

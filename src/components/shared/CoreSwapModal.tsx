import { X } from 'lucide-react';
import type { Task } from '@/types/domain';
import { formatHM } from '@/utils/date';
import { Dialog } from '@/components/shared/Dialog';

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
  return (
    <Dialog open={open} onClose={onClose} labelledBy="core-swap-title" width={440}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="num text-xs text-ink-3">核心已满 3/3</p>
          <h3
            id="core-swap-title"
            className="mt-1 text-[16px] font-semibold text-ink"
          >
            替换一项核心条目
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭弹窗"
          className="btn-icon"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-2 text-[13px] text-ink-2 leading-relaxed">
        要将「<span className="font-medium text-ink">{incomingTitle}</span>」设为核心，请选一项降为备选：
      </p>

      <div className="mt-4 border-t border-rule">
        {coreTasks.map((task) => (
          <div
            key={task.id}
            className="flex items-baseline gap-3 py-2.5 border-b border-rule text-[14px]"
          >
            <span className="truncate text-ink">{task.title}</span>
            <span
              aria-hidden
              className="flex-1 min-w-6 border-b border-dotted border-rule-strong translate-y-[-3px]"
            />
            <span className="num shrink-0 text-[13px] text-ink-3">
              {formatHM(task.estimatedMinutes)}
            </span>
            <button
              type="button"
              onClick={() => onSelectReplace(task.id)}
              className="shrink-0 text-xs text-accent hover:underline cursor-pointer"
            >
              替换
            </button>
          </div>
        ))}
      </div>

      <div className="mt-5 flex items-center justify-end gap-2">
        {onAddAsOptional && (
          <button
            type="button"
            onClick={onAddAsOptional}
            className="btn btn-ghost"
          >
            改为备选
          </button>
        )}
        <button type="button" onClick={onClose} className="btn btn-ghost">
          取消
        </button>
      </div>
    </Dialog>
  );
}

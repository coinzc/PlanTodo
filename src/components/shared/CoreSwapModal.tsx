import { X } from 'lucide-react';
import type { Task } from '@/types/domain';
import { formatHM } from '@/utils/date';
import { Dialog } from '@/components/shared/Dialog';
import { StatusChip } from '@/components/shared/StatusChip';

const CIRCLED_NUMS = ['①', '②', '③'];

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
    <Dialog open={open} onClose={onClose} labelledBy="core-swap-title" width={460}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <StatusChip tone="amber">核心已满 3/3</StatusChip>
          <h3
            id="core-swap-title"
            className="mt-2 text-title font-semibold text-ink"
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

      <p className="mt-2 text-body-sm text-ink-2 leading-relaxed">
        要将「<span className="font-medium text-ink">{incomingTitle}</span>」设为核心，请选一项降为备选：
      </p>

      <div className="mt-4 divide-y divide-rule/60">
        {coreTasks.map((task, idx) => (
          <div
            key={task.id}
            className="flex items-center gap-2.5 py-3 text-body"
          >
            <span className="num text-body-sm text-accent font-medium shrink-0">
              {CIRCLED_NUMS[idx] ?? `${idx + 1}.`}
            </span>
            <span className="min-w-0 flex-1 truncate text-ink">{task.title}</span>
            <span className="num w-12 text-right shrink-0 text-body-sm text-ink-3">
              {formatHM(task.estimatedMinutes)}
            </span>
            <button
              type="button"
              onClick={() => onSelectReplace(task.id)}
              className="btn btn-ghost h-7 px-2.5 text-caption text-accent shrink-0"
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

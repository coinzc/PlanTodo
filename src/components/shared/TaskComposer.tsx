import { useEffect, useState } from 'react';
import { Plus, Star } from 'lucide-react';
import { MAX_CORE_TASKS } from '@/types/domain';
import { usePlanStore } from '@/store/usePlanStore';
import { DurationPicker } from '@/components/shared/DurationPicker';

interface TaskComposerProps {
  dateKey: string;
  coreCount: number;
  defaultMinutes: number;
  placeholder: string;
  onCoreLimit: (title: string, minutes: number) => void;
}

export function TaskComposer({
  dateKey,
  coreCount,
  defaultMinutes,
  placeholder,
  onCoreLimit,
}: TaskComposerProps) {
  const [title, setTitle] = useState('');
  const [minutes, setMinutes] = useState(defaultMinutes);
  const [asCore, setAsCore] = useState(coreCount < MAX_CORE_TASKS);

  useEffect(() => {
    if (coreCount >= MAX_CORE_TASKS && asCore) {
      setAsCore(false);
    }
  }, [coreCount, asCore]);

  const handleSubmit = () => {
    const trimmed = title.trim();
    if (!trimmed) return;

    const res = usePlanStore.getState().addTask({
      title: trimmed,
      bucket: 'planned',
      plannedDate: dateKey,
      tier: asCore ? 'core' : 'optional',
      estimatedMinutes: minutes,
    });

    if (!res.ok && res.reason === 'CORE_LIMIT_REACHED') {
      onCoreLimit(trimmed, minutes);
      return;
    }

    setTitle('');
    if (asCore && coreCount + 1 >= MAX_CORE_TASKS) {
      setAsCore(false);
    }
  };

  const coreFullAndOff = coreCount >= MAX_CORE_TASKS && !asCore;

  return (
    <div className="border-b border-rule">
      <div className="flex items-center gap-3 py-2.5">
        <Plus className="h-4 w-4 shrink-0 text-ink-3" />
        <input
          type="text"
          data-composer-input="true"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSubmit();
            } else if (e.key === 'Escape') {
              setTitle('');
            }
          }}
          placeholder={placeholder}
          className="flex-1 bg-transparent outline-none text-[15px] text-ink placeholder:text-ink-3"
        />
      </div>

      {title.trim().length > 0 && (
        <div className="flex flex-wrap items-center gap-4 pl-7 pb-2.5">
          <DurationPicker value={minutes} onChange={setMinutes} />
          <button
            type="button"
            disabled={coreFullAndOff}
            title={coreFullAndOff ? '核心已满 3 项' : undefined}
            onClick={() => setAsCore((prev) => !prev)}
            className={`inline-flex items-center gap-1 text-xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              asCore ? 'text-accent font-medium' : 'text-ink-3 hover:text-ink-2'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${asCore ? 'fill-current' : ''}`} />
            记为核心
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="ml-auto text-xs text-ink-3 hover:text-ink cursor-pointer"
          >
            ↵ 添加
          </button>
        </div>
      )}
    </div>
  );
}

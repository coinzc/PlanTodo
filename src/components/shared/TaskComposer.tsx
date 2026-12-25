import { useEffect, useMemo, useState } from 'react';
import { Calendar, Clock, Plus, Star, Timer, X } from 'lucide-react';
import { MAX_CORE_TASKS } from '@/types/domain';
import { usePlanStore } from '@/store/usePlanStore';
import { formatHM } from '@/utils/date';
import {
  parseQuickTaskInput,
  type QuickParseTokenKind,
} from '@/utils/quickParse';
import { DurationPicker } from '@/components/shared/DurationPicker';

interface TaskComposerProps {
  dateKey: string;
  coreCount: number;
  defaultMinutes: number;
  placeholder: string;
  onCoreLimit: (title: string, minutes: number, scheduledStart?: string | null) => void;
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
  const [ignoredTokens, setIgnoredTokens] = useState<
    Partial<Record<QuickParseTokenKind, boolean>>
  >({});

  useEffect(() => {
    if (coreCount >= MAX_CORE_TASKS && asCore) {
      setAsCore(false);
    }
  }, [coreCount, asCore]);

  const parsed = useMemo(
    () =>
      parseQuickTaskInput(title, {
        ignore: { ...ignoredTokens, target: true },
      }),
    [title, ignoredTokens]
  );

  const effectiveMinutes = parsed.estimatedMinutes ?? minutes;
  const effectiveAsCore = !parsed.isEvent && (parsed.asCore || asCore);
  const hasParsedPreview =
    parsed.estimatedMinutes !== null ||
    parsed.scheduledStart !== null ||
    parsed.asCore ||
    parsed.isEvent;

  const dismissToken = (kind: QuickParseTokenKind) => {
    setIgnoredTokens((prev) => ({ ...prev, [kind]: true }));
  };

  const handleSubmit = () => {
    const cleanTitle = parsed.title.trim();
    if (!cleanTitle) return;

    const res = usePlanStore.getState().addTask({
      title: cleanTitle,
      bucket: 'planned',
      plannedDate: dateKey,
      tier: effectiveAsCore ? 'core' : 'optional',
      estimatedMinutes: effectiveMinutes,
      scheduledStart: parsed.scheduledStart,
      ...(parsed.isEvent ? { kind: 'event' as const } : {}),
    });

    if (!res.ok && res.reason === 'CORE_LIMIT_REACHED') {
      onCoreLimit(cleanTitle, effectiveMinutes, parsed.scheduledStart);
      return;
    }

    setTitle('');
    setIgnoredTokens({});
    if (effectiveAsCore && coreCount + 1 >= MAX_CORE_TASKS) {
      setAsCore(false);
    }
  };

  const coreFullAndOff = coreCount >= MAX_CORE_TASKS && !effectiveAsCore;

  return (
    <div className="mt-2 rounded-[var(--radius-ctl)] px-2.5 -mx-2.5 focus-within:bg-sunken/70 transition-colors">
      <div className="flex items-center gap-3 min-h-[44px] py-2">
        <Plus className="h-4 w-4 shrink-0 text-ink-3" />
        <input
          type="text"
          data-composer-input="true"
          value={title}
          onChange={(e) => {
            const next = e.target.value;
            setTitle(next);
            if (!next.trim()) setIgnoredTokens({});
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSubmit();
            } else if (e.key === 'Escape') {
              setTitle('');
              setIgnoredTokens({});
            }
          }}
          placeholder={placeholder}
          className="flex-1 bg-transparent outline-none text-body text-ink placeholder:text-ink-3"
        />
        <button
          type="button"
          disabled={coreFullAndOff}
          title={
            coreFullAndOff
              ? '核心已满 3 项，新条目将加入备选'
              : effectiveAsCore
                ? '当前将加入「核心」，点击切换为备选'
                : '当前将加入「备选」，点击切换为核心'
          }
          onClick={() => {
            if (parsed.asCore) {
              dismissToken('core');
              setAsCore(false);
            } else {
              setAsCore((prev) => !prev);
            }
          }}
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
            effectiveAsCore
              ? 'bg-accent-tint text-accent'
              : 'bg-sunken text-ink-3 hover:text-ink-2'
          }`}
        >
          <Star className={`h-3 w-3 ${effectiveAsCore ? 'fill-current' : ''}`} />
          {effectiveAsCore ? '加入核心' : '加入备选'}
        </button>
      </div>

      {title.trim().length > 0 && (
        <div className="pl-7 pb-3 space-y-2">
          {hasParsedPreview && (
            <div
              data-testid="quick-parse-chips"
              className="flex flex-wrap items-center gap-1.5 text-[11px]"
            >
              <span className="text-ink-3">已识别：</span>
              {parsed.estimatedMinutes !== null && (
                <span className="inline-flex items-center gap-1 rounded-full bg-accent-tint text-accent px-2 py-0.5 font-medium num">
                  <Timer className="h-3 w-3" />
                  {formatHM(parsed.estimatedMinutes)}
                  <button
                    type="button"
                    onClick={() => dismissToken('duration')}
                    aria-label="取消识别时长"
                    className="hover:opacity-70 cursor-pointer"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              )}
              {parsed.scheduledStart !== null && (
                <span className="inline-flex items-center gap-1 rounded-full bg-accent-tint text-accent px-2 py-0.5 font-medium num">
                  <Clock className="h-3 w-3" />
                  {parsed.scheduledStart}
                  <button
                    type="button"
                    onClick={() => dismissToken('schedule')}
                    aria-label="取消识别时段"
                    className="hover:opacity-70 cursor-pointer"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              )}
              {parsed.isEvent && (
                <span className="inline-flex items-center gap-1 rounded-full bg-sunken border border-rule-strong/60 text-ink-2 px-2 py-0.5 font-medium">
                  <Calendar className="h-3 w-3" />
                  固定日程
                  <button
                    type="button"
                    onClick={() => dismissToken('event')}
                    aria-label="取消识别固定日程"
                    className="hover:opacity-70 cursor-pointer"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              )}
              {parsed.asCore && (
                <span className="inline-flex items-center gap-1 rounded-full bg-accent-tint text-accent px-2 py-0.5 font-medium">
                  <Star className="h-3 w-3 fill-current" />
                  核心
                  <button
                    type="button"
                    onClick={() => dismissToken('core')}
                    aria-label="取消识别核心"
                    className="hover:opacity-70 cursor-pointer"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4">
            <DurationPicker
              value={effectiveMinutes}
              onChange={(val) => {
                if (parsed.estimatedMinutes !== null) {
                  dismissToken('duration');
                }
                setMinutes(val);
              }}
            />
            <button
              type="button"
              disabled={coreFullAndOff}
              title={coreFullAndOff ? '核心已满 3 项' : undefined}
              onClick={() => {
                if (parsed.asCore) {
                  dismissToken('core');
                  setAsCore(false);
                } else {
                  setAsCore((prev) => !prev);
                }
              }}
              className={`inline-flex items-center gap-1 text-caption transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                effectiveAsCore ? 'text-accent font-medium' : 'text-ink-3 hover:text-ink-2'
              }`}
            >
              <Star className={`h-3.5 w-3.5 ${effectiveAsCore ? 'fill-current' : ''}`} />
              记为核心
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              className="ml-auto text-caption font-medium text-accent hover:text-accent-hover cursor-pointer"
            >
              ↵ 添加
            </button>
          </div>
          <p className="text-[11px] text-ink-3/85">
            速记提示：输入 <span className="num">45m</span> / <span className="num">1.5h</span> 设耗时，<span className="num">@14:00</span> 排时段，<span className="num">!core</span> 设核心，<span className="num">#会议</span> 记为固定日程
          </p>
        </div>
      )}
    </div>
  );
}

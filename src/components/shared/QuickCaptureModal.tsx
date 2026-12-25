import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Clock, Sparkles, Star, Timer, X } from 'lucide-react';
import { usePlanStore } from '@/store/usePlanStore';
import { formatHM, getLocalDateKey, getTomorrowDateKey } from '@/utils/date';
import {
  parseQuickTaskInput,
  type QuickParseTokenKind,
  type QuickTargetHint,
} from '@/utils/quickParse';
import { Dialog } from '@/components/shared/Dialog';
import { DurationPicker } from '@/components/shared/DurationPicker';

interface QuickCaptureModalProps {
  open: boolean;
  defaultTarget?: QuickTargetHint;
  onClose: (submitted?: boolean) => void;
}

const TARGET_OPTIONS: Array<{ value: QuickTargetHint; label: string }> = [
  { value: 'inbox', label: '收集箱' },
  { value: 'today', label: '今天' },
  { value: 'tomorrow', label: '明天' },
];

export function QuickCaptureModal({
  open,
  defaultTarget = 'inbox',
  onClose,
}: QuickCaptureModalProps) {
  const addTask = usePlanStore((s) => s.addTask);
  const pushToast = usePlanStore((s) => s.pushToast);

  const [raw, setRaw] = useState('');
  const [target, setTarget] = useState<QuickTargetHint>(defaultTarget);
  const [minutes, setMinutes] = useState(30);
  const [asCore, setAsCore] = useState(false);
  const [ignoredTokens, setIgnoredTokens] = useState<
    Partial<Record<QuickParseTokenKind, boolean>>
  >({});

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setRaw('');
    setTarget(defaultTarget);
    setMinutes(30);
    setAsCore(false);
    setIgnoredTokens({});
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open, defaultTarget]);

  const parsed = useMemo(
    () => parseQuickTaskInput(raw, { ignore: ignoredTokens }),
    [raw, ignoredTokens]
  );

  const effectiveTarget = parsed.targetHint ?? target;
  const effectiveMinutes = parsed.estimatedMinutes ?? minutes;
  const effectiveAsCore =
    effectiveTarget !== 'inbox' && !parsed.isEvent && (parsed.asCore || asCore);
  const hasParsedPreview =
    parsed.estimatedMinutes !== null ||
    parsed.scheduledStart !== null ||
    parsed.asCore ||
    parsed.isEvent ||
    parsed.targetHint !== null;

  const dismissToken = (kind: QuickParseTokenKind) => {
    setIgnoredTokens((prev) => ({ ...prev, [kind]: true }));
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanTitle = parsed.title.trim();
    if (!cleanTitle) return;

    const todayKey = getLocalDateKey();
    const tomorrowKey = getTomorrowDateKey();

    if (effectiveTarget === 'inbox') {
      addTask({
        title: cleanTitle,
        bucket: 'inbox',
        estimatedMinutes: effectiveMinutes,
      });
      pushToast(`已存入收集箱「${cleanTitle}」`, 'success');
    } else {
      const plannedDate = effectiveTarget === 'today' ? todayKey : tomorrowKey;
      const label = effectiveTarget === 'today' ? '今天' : '明天';
      const preferredTier = effectiveAsCore ? 'core' : 'optional';

      const res = addTask({
        title: cleanTitle,
        bucket: 'planned',
        plannedDate,
        tier: preferredTier,
        estimatedMinutes: effectiveMinutes,
        scheduledStart: parsed.scheduledStart,
        ...(parsed.isEvent ? { kind: 'event' as const } : {}),
      });

      if (!res.ok && res.reason === 'CORE_LIMIT_REACHED') {
        addTask({
          title: cleanTitle,
          bucket: 'planned',
          plannedDate,
          tier: 'optional',
          estimatedMinutes: effectiveMinutes,
          scheduledStart: parsed.scheduledStart,
        });
        pushToast(`${label}核心已满 3 件，已将「${cleanTitle}」加入${label}备选`, 'warn');
      } else {
        const slot = parsed.scheduledStart ? ` · ${parsed.scheduledStart}` : '';
        pushToast(
          `已加入${label}${preferredTier === 'core' ? '核心' : '备选'}${slot}`,
          'success'
        );
      }
    }

    onClose(true);
  };

  return (
    <Dialog
      open={open}
      onClose={() => onClose(false)}
      labelledBy="quick-capture-title"
      width={520}
    >
      <div className="flex items-center justify-between gap-3 mb-3.5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-accent" />
          <h2 id="quick-capture-title" className="text-title font-semibold text-ink">
            闪念速记
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <div
            role="radiogroup"
            aria-label="存入去向"
            className="inline-flex rounded-[var(--radius-ctl)] bg-sunken p-0.5 border border-rule/70"
          >
            {TARGET_OPTIONS.map((opt) => {
              const active = effectiveTarget === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    if (parsed.targetHint) dismissToken('target');
                    setTarget(opt.value);
                  }}
                  className={`h-6 px-2.5 text-caption font-medium rounded-[5px] transition-all cursor-pointer ${
                    active
                      ? 'bg-surface text-ink shadow-card'
                      : 'text-ink-3 hover:text-ink-2'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => onClose(false)}
            aria-label="关闭速记窗"
            className="btn-icon h-7 w-7"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5" data-testid="quick-capture-form">
        <input
          ref={inputRef}
          type="text"
          data-testid="quick-capture-input"
          value={raw}
          onChange={(e) => {
            const next = e.target.value;
            setRaw(next);
            if (!next.trim()) setIgnoredTokens({});
          }}
          placeholder="记下任务或念头… 支持 30m @14:00 !core #今天"
          className="field h-11 text-body px-3.5"
        />

        {hasParsedPreview && (
          <div
            data-testid="quick-capture-chips"
            className="flex flex-wrap items-center gap-1.5 text-[11px]"
          >
            <span className="text-ink-3">已识别：</span>
            {parsed.targetHint && (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent-tint text-accent px-2 py-0.5 font-medium">
                <Calendar className="h-3 w-3" />
                {parsed.targetHint === 'today'
                  ? '今天'
                  : parsed.targetHint === 'tomorrow'
                    ? '明天'
                    : '收集箱'}
                <button
                  type="button"
                  onClick={() => dismissToken('target')}
                  aria-label="取消识别去向"
                  className="hover:opacity-70 cursor-pointer"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            )}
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

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-3">
            <DurationPicker
              value={effectiveMinutes}
              onChange={(val) => {
                if (parsed.estimatedMinutes !== null) dismissToken('duration');
                setMinutes(val);
              }}
            />

            {effectiveTarget !== 'inbox' && (
              <button
                type="button"
                onClick={() => {
                  if (parsed.asCore) {
                    dismissToken('core');
                    setAsCore(false);
                  } else {
                    setAsCore((prev) => !prev);
                  }
                }}
                className={`inline-flex items-center gap-1 text-caption transition-colors cursor-pointer ${
                  effectiveAsCore ? 'text-accent font-medium' : 'text-ink-3 hover:text-ink-2'
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${effectiveAsCore ? 'fill-current' : ''}`} />
                核心
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={!parsed.title.trim()}
            className="btn btn-primary shrink-0"
          >
            回车存入
          </button>
        </div>

        <p className="text-[11px] text-ink-3/85 border-t border-rule/60 pt-2.5">
          提示：支持行内语法 <span className="num">45m / 1.5h</span>（耗时）、<span className="num">@14:30</span>（时段）、<span className="num">!core</span>（核心）、<span className="num">#今天 / #明天</span>（直排）。按 <kbd className="num">Esc</kbd> 取消。
        </p>
      </form>
    </Dialog>
  );
}

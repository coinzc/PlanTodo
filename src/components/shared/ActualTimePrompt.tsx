import { useEffect, useRef, useState } from 'react';
import { formatMinutes } from '@/utils/date';

interface ActualTimePromptProps {
  estimatedMinutes: number;
  initialActualMinutes?: number;
  onSelectMinutes: (minutes: number) => void;
  onSkip: () => void;
}

export function ActualTimePrompt({
  estimatedMinutes,
  initialActualMinutes = 0,
  onSelectMinutes,
  onSkip,
}: ActualTimePromptProps) {
  const sameMin = Math.max(5, Math.round(estimatedMinutes));
  const plus50Min = Math.max(5, Math.round(estimatedMinutes * 1.5));

  const [customOpen, setCustomOpen] = useState(false);
  const [customDraft, setCustomDraft] = useState(
    String(initialActualMinutes > 0 ? initialActualMinutes : sameMin)
  );
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-dismiss after 8 seconds of inactivity unless user opened custom input
  useEffect(() => {
    if (customOpen) return;
    const timer = window.setTimeout(() => {
      onSkip();
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [customOpen, onSkip]);

  // Quick numeric keys 1-4 & Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        e.preventDefault();
        onSkip();
        return;
      }

      if (isTyping || customOpen) return;

      if (e.key === '1') {
        e.preventDefault();
        onSelectMinutes(sameMin);
      } else if (e.key === '2') {
        e.preventDefault();
        onSelectMinutes(plus50Min);
      } else if (e.key === '3') {
        e.preventDefault();
        setCustomOpen(true);
        window.setTimeout(() => inputRef.current?.focus(), 0);
      } else if (e.key === '4') {
        e.preventDefault();
        onSkip();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [customOpen, onSelectMinutes, onSkip, plus50Min, sameMin]);

  const submitCustom = () => {
    const parsed = Number.parseInt(customDraft, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      onSelectMinutes(Math.max(1, Math.min(720, parsed)));
    } else {
      onSkip();
    }
  };

  return (
    <div
      data-testid="actual-time-prompt"
      role="region"
      aria-label="记录实际耗时"
      className="mt-2 flex flex-wrap items-center gap-1.5 rounded-[var(--radius-ctl)] bg-surface border border-accent/35 shadow-card px-3 py-2 text-caption"
    >
      <span className="font-medium text-ink mr-1">实际用了多久？</span>

      <button
        type="button"
        onClick={() => onSelectMinutes(sameMin)}
        className="num rounded-[4px] bg-accent-tint text-accent hover:bg-accent hover:text-on-accent px-2 py-0.5 font-medium transition-colors cursor-pointer"
      >
        <span className="opacity-65 mr-1">1</span>
        同预估 {formatMinutes(sameMin)}
      </button>

      <button
        type="button"
        onClick={() => onSelectMinutes(plus50Min)}
        className="num rounded-[4px] bg-amber-tint text-amber hover:bg-amber-bar hover:text-white px-2 py-0.5 font-medium transition-colors cursor-pointer"
      >
        <span className="opacity-65 mr-1">2</span>
        +50% {formatMinutes(plus50Min)}
      </button>

      {!customOpen ? (
        <button
          type="button"
          onClick={() => {
            setCustomOpen(true);
            window.setTimeout(() => inputRef.current?.focus(), 0);
          }}
          className="num rounded-[4px] bg-sunken text-ink-2 hover:text-ink border border-rule/70 px-2 py-0.5 font-medium transition-colors cursor-pointer"
        >
          <span className="opacity-65 mr-1">3</span>
          自定义
        </button>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitCustom();
          }}
          className="inline-flex items-center gap-1"
        >
          <input
            ref={inputRef}
            type="number"
            min={1}
            max={720}
            aria-label="自定义实际分钟数"
            value={customDraft}
            onChange={(e) => setCustomDraft(e.target.value)}
            className="field num h-6 w-16 py-0 px-1.5 text-caption"
          />
          <span className="text-ink-3">分钟</span>
          <button
            type="submit"
            className="btn btn-primary h-6 px-2 text-caption"
          >
            保存
          </button>
        </form>
      )}

      <button
        type="button"
        onClick={onSkip}
        className="num ml-auto text-ink-3 hover:text-ink px-1.5 py-0.5 cursor-pointer"
      >
        <span className="opacity-65 mr-1">4</span>
        跳过
      </button>
    </div>
  );
}

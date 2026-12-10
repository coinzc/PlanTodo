import { useEffect, useRef, useState } from 'react';

interface FlipDigitCardProps {
  value: string;
  compact?: boolean;
  cornerBadge?: string;
  cardBg: string;
  fg: string;
  border: string;
  muted: string;
}

export function FlipDigitCard({
  value,
  compact = false,
  cornerBadge,
  cardBg,
  fg,
  border,
  muted,
}: FlipDigitCardProps) {
  const prevRef = useRef(value);
  const [flipState, setFlipState] = useState<{
    prev: string;
    curr: string;
    key: number;
    flipping: boolean;
  }>({
    prev: value,
    curr: value,
    key: 0,
    flipping: false,
  });

  useEffect(() => {
    if (value === prevRef.current) return;
    const oldVal = prevRef.current;
    prevRef.current = value;

    setFlipState((s) => ({
      prev: oldVal,
      curr: value,
      key: s.key + 1,
      flipping: true,
    }));

    const timer = window.setTimeout(() => {
      setFlipState((s) => ({ ...s, prev: value, flipping: false }));
    }, 440);
    return () => window.clearTimeout(timer);
  }, [value]);

  const sizeClass = compact
    ? 'w-[clamp(96px,25vw,270px)] h-[clamp(108px,28vw,300px)] text-[clamp(56px,15vw,184px)]'
    : 'w-[clamp(132px,34vw,340px)] h-[clamp(146px,38vw,376px)] text-[clamp(76px,21vw,230px)]';

  return (
    <div
      className={`relative select-none rounded-[20px] sm:rounded-[28px] overflow-hidden ${sizeClass}`}
      style={{
        backgroundColor: cardBg,
        color: fg,
        perspective: '1200px',
        boxShadow: '0 14px 36px -16px rgba(0, 0, 0, 0.32)',
      }}
    >
      {/* Optional AM / PM corner badge */}
      {cornerBadge && (
        <span
          className="num pointer-events-none absolute left-3.5 top-3 z-30 text-[11px] sm:text-sm font-semibold tracking-wider"
          style={{ color: muted }}
        >
          {cornerBadge}
        </span>
      )}

      {/* Top Static Half (shows current/new value) */}
      <div
        className="absolute inset-x-0 top-0 h-1/2 overflow-hidden"
        style={{ backgroundColor: cardBg }}
      >
        <div className="num flex h-[200%] w-full items-center justify-center font-semibold leading-none tracking-[-0.03em]">
          {flipState.curr}
        </div>
      </div>

      {/* Bottom Static Half (shows old value until flip completes) */}
      <div
        className="absolute inset-x-0 bottom-0 h-1/2 overflow-hidden"
        style={{ backgroundColor: cardBg }}
      >
        <div className="num flex h-[200%] -translate-y-1/2 w-full items-center justify-center font-semibold leading-none tracking-[-0.03em]">
          {flipState.flipping ? flipState.prev : flipState.curr}
        </div>
      </div>

      {/* Animated Flaps */}
      {flipState.flipping && (
        <>
          <div
            key={`top-${flipState.key}`}
            className="flip-top-anim absolute inset-x-0 top-0 z-10 h-1/2 overflow-hidden"
            style={{ backgroundColor: cardBg }}
          >
            <div className="num flex h-[200%] w-full items-center justify-center font-semibold leading-none tracking-[-0.03em]">
              {flipState.prev}
            </div>
          </div>

          <div
            key={`bot-${flipState.key}`}
            className="flip-bottom-anim absolute inset-x-0 bottom-0 z-20 h-1/2 overflow-hidden"
            style={{ backgroundColor: cardBg }}
          >
            <div className="num flex h-[200%] -translate-y-1/2 w-full items-center justify-center font-semibold leading-none tracking-[-0.03em]">
              {flipState.curr}
            </div>
          </div>
        </>
      )}

      {/* Horizontal Center Seam */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-1/2 z-30 h-[2px] -translate-y-1/2"
        style={{ backgroundColor: border, opacity: 0.9 }}
      />
    </div>
  );
}

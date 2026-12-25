import { useMemo, useState } from 'react';
import type { HeatmapCell } from '@/utils/metrics';
import { formatFriendlyDate } from '@/utils/date';

interface CompletionHeatmapProps {
  cells: HeatmapCell[];
  onSelectDate?: (dateKey: string) => void;
}

const CELL = 14;
const GAP = 4;
const STEP = CELL + GAP;
const LEFT_PAD = 26;
const TOP_PAD = 22;
const WEEKDAY_LABELS: Array<{ row: number; text: string }> = [
  { row: 0, text: '一' },
  { row: 2, text: '三' },
  { row: 4, text: '五' },
  { row: 6, text: '日' },
];

function levelFill(level: HeatmapCell['level']): { fill: string; opacity?: number } {
  switch (level) {
    case 4:
      return { fill: 'var(--c-accent)', opacity: 1 };
    case 3:
      return { fill: 'var(--c-accent)', opacity: 0.72 };
    case 2:
      return { fill: 'var(--c-accent)', opacity: 0.45 };
    case 1:
      return { fill: 'var(--c-accent)', opacity: 0.22 };
    default:
      return { fill: 'var(--c-sunken)', opacity: 1 };
  }
}

export function CompletionHeatmap({
  cells,
  onSelectDate,
}: CompletionHeatmapProps) {
  const [hovered, setHovered] = useState<HeatmapCell | null>(null);

  const weeksCount = useMemo(
    () => (cells.length > 0 ? Math.max(...cells.map((c) => c.weekIndex)) + 1 : 26),
    [cells]
  );

  // Month labels placed above the first Monday of each month; drop partial leading stub if next month starts within 3 weeks
  const monthLabels = useMemo(() => {
    const raw: Array<{ weekIndex: number; text: string }> = [];
    let lastMonth = '';
    for (const c of cells) {
      if (c.weekdayIndex !== 0) continue;
      const month = c.date.slice(0, 7);
      if (month !== lastMonth) {
        const mNum = Number(c.date.slice(5, 7));
        raw.push({ weekIndex: c.weekIndex, text: `${mNum}月` });
        lastMonth = month;
      }
    }
    // If week 0 is a tiny leading stub (< 3 cols before next month), drop it so January / next full month is never swallowed
    if (raw.length >= 2 && raw[1].weekIndex - raw[0].weekIndex < 3) {
      raw.shift();
    }
    const labels: Array<{ weekIndex: number; text: string }> = [];
    for (const item of raw) {
      if (labels.length === 0 || item.weekIndex - labels[labels.length - 1].weekIndex >= 3) {
        labels.push(item);
      }
    }
    return labels;
  }, [cells]);

  const svgWidth = LEFT_PAD + weeksCount * STEP + 4;
  const svgHeight = TOP_PAD + 7 * STEP + 2;

  const activeDaysCount = cells.filter((c) => !c.isFuture && c.level > 0).length;
  const fullCoreDaysCount = cells.filter((c) => !c.isFuture && c.level === 4).length;

  return (
    <section
      className="card p-6"
      aria-label="完成热力图"
      data-testid="completion-heatmap"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-title font-semibold text-ink">年度完成热力图</h2>
          <p className="num text-caption text-ink-3 mt-0.5">
            近 52 周活跃 {activeDaysCount} 天 · 核心全清 {fullCoreDaysCount} 天
          </p>
        </div>

        {/* 0-4 Legend */}
        <div className="flex items-center gap-1.5 text-caption text-ink-3">
          <span>少</span>
          {([0, 1, 2, 3, 4] as const).map((lvl) => {
            const style = levelFill(lvl);
            return (
              <span
                key={lvl}
                className="inline-block h-3 w-3 rounded-[3px] border border-rule/70"
                style={{
                  backgroundColor: style.fill,
                  opacity: style.opacity,
                }}
              />
            );
          })}
          <span>核心全清</span>
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <svg
          width={svgWidth}
          height={svgHeight}
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          role="img"
          aria-label="52 周每日计划完成热力图"
          className="w-full min-w-[740px] h-auto block"
        >
          {/* Month Header Labels */}
          {monthLabels.map((m) => (
            <text
              key={m.weekIndex}
              x={LEFT_PAD + m.weekIndex * STEP}
              y={12}
              fill="var(--c-ink-3)"
              fontSize="11"
            >
              {m.text}
            </text>
          ))}

          {/* Weekday Labels */}
          {WEEKDAY_LABELS.map((w) => (
            <text
              key={w.row}
              x={0}
              y={TOP_PAD + w.row * STEP + 10}
              fill="var(--c-ink-3)"
              fontSize="11"
            >
              {w.text}
            </text>
          ))}

          {/* Day Cells */}
          {cells.map((cell) => {
            if (cell.isFuture) return null;
            const style = levelFill(cell.level);
            const x = LEFT_PAD + cell.weekIndex * STEP;
            const y = TOP_PAD + cell.weekdayIndex * STEP;
            const isSelected = hovered?.date === cell.date;

            return (
              <rect
                key={cell.date}
                data-testid={`heatmap-cell-${cell.level}`}
                x={x}
                y={y}
                width={CELL}
                height={CELL}
                rx={3}
                ry={3}
                fill={style.fill}
                fillOpacity={style.opacity}
                stroke={isSelected ? 'var(--c-ink)' : 'var(--c-rule)'}
                strokeWidth={isSelected ? 1.2 : 0.7}
                className="cursor-pointer transition-opacity"
                onMouseEnter={() => setHovered(cell)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => {
                  setHovered(cell);
                  onSelectDate?.(cell.date);
                }}
              >
                <title>
                  {`${cell.date}：完成 ${cell.completedCount}/${cell.plannedCount} · 核心 ${cell.coreDone}/${cell.corePlanned}${cell.closedOut ? ' · 已收尾' : ''}`}
                </title>
              </rect>
            );
          })}
        </svg>
      </div>

      {/* Live Hover / Click Detail Footer */}
      <div className="mt-2.5 h-5 text-caption text-ink-3 flex items-center">
        {hovered ? (
          <span className="num text-ink-2">
            <strong className="font-medium text-ink">
              {formatFriendlyDate(hovered.date)}
            </strong>
            {' · '}
            {hovered.plannedCount === 0 && !hovered.closedOut
              ? '无计划记录'
              : `完成 ${hovered.completedCount}/${hovered.plannedCount} 项 · 核心 ${hovered.coreDone}/${hovered.corePlanned}${
                  hovered.closedOut ? ' · 已晚间收尾' : ' · 进行中'
                }`}
          </span>
        ) : (
          <span>悬浮或点击方格可查看当日收尾详情</span>
        )}
      </div>
    </section>
  );
}

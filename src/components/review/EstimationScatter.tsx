import { useMemo, useState } from 'react';
import type { EstimationPoint } from '@/utils/metrics';
import { formatMinutes } from '@/utils/date';
import { StatusChip } from '@/components/shared/StatusChip';

interface EstimationScatterProps {
  points: EstimationPoint[];
  bias: number;
  biasSamples: number;
  onSelectTaskDate?: (dateKey: string) => void;
}

const W = 420;
const H = 240;
const PAD_L = 50;
const PAD_R = 18;
const PAD_T = 16;
const PAD_B = 34;

export function EstimationScatter({
  points,
  bias,
  biasSamples,
  onSelectTaskDate,
}: EstimationScatterProps) {
  const [selected, setSelected] = useState<EstimationPoint | null>(null);

  const maxAxis = useMemo(() => {
    if (points.length === 0) return 120;
    const rawMax = Math.max(
      90,
      ...points.map((p) => Math.max(p.estimated, p.actual))
    );
    return Math.ceil((rawMax * 1.1) / 30) * 30;
  }, [points]);

  const ticks = useMemo(() => {
    const step = maxAxis <= 120 ? 30 : maxAxis <= 240 ? 60 : 90;
    const list: number[] = [];
    for (let v = 0; v <= maxAxis; v += step) {
      list.push(v);
    }
    return list;
  }, [maxAxis]);

  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;
  const toX = (val: number) => PAD_L + Math.min(1, Math.max(0, val / maxAxis)) * plotW;
  const toY = (val: number) =>
    PAD_T + plotH - Math.min(1, Math.max(0, val / maxAxis)) * plotH;

  // Bias line endpoint (y = bias * x clipped to box [0..maxAxis, 0..maxAxis])
  const biasEndX = bias > 1 ? maxAxis / bias : maxAxis;
  const biasEndY = bias > 1 ? maxAxis : maxAxis * bias;

  // Deterministic micro-offset for points sharing identical (estimated, actual) coordinates
  const positionedPoints = useMemo(() => {
    const groups = new Map<string, EstimationPoint[]>();
    for (const pt of points) {
      const key = `${pt.estimated}:${pt.actual}`;
      const list = groups.get(key) ?? [];
      list.push(pt);
      groups.set(key, list);
    }
    return points.map((pt) => {
      const key = `${pt.estimated}:${pt.actual}`;
      const siblings = groups.get(key) ?? [pt];
      const idx = siblings.indexOf(pt);
      const count = siblings.length;
      if (count <= 1) {
        return { pt, dx: 0, dy: 0, count };
      }
      const angle = (idx / count) * Math.PI * 2;
      const spread = Math.min(6, 2.8 + count * 0.6);
      return {
        pt,
        dx: Math.cos(angle) * spread,
        dy: Math.sin(angle) * spread,
        count,
      };
    });
  }, [points]);

  const activePoint = selected ?? points[points.length - 1] ?? null;

  return (
    <section
      className="card p-6"
      aria-label="估时准确度散点图"
      data-testid="estimation-scatter"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
        <div>
          <h2 className="text-title font-semibold text-ink">估时准确度</h2>
          <p className="text-caption text-ink-3 mt-0.5">
            预估 vs 实际耗时 · 对角线下方代表高估，上方代表低估超时
          </p>
        </div>

        {biasSamples >= 5 ? (
          <StatusChip tone={bias > 1.15 ? 'amber' : 'accent'} className="num">
            近14天系数 {bias.toFixed(2)}×
          </StatusChip>
        ) : (
          <StatusChip tone="neutral" className="num">
            样本 {biasSamples}/5
          </StatusChip>
        )}
      </div>

      {points.length === 0 ? (
        <div className="rounded-[var(--radius-ctl)] bg-sunken py-12 px-4 text-center text-caption text-ink-3">
          本周期还没有记录了实际耗时的已完成任务。开启专注计时或完成时点选耗时即可自动绘制。
        </div>
      ) : (
        <>
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full max-w-[460px] h-auto block mx-auto"
              role="img"
              aria-label="预估时长与实际耗时散点图"
            >
              {/* Grid Lines & Axis Ticks */}
              {ticks.map((t) => {
                const x = toX(t);
                const y = toY(t);
                return (
                  <g key={t}>
                    <line
                      x1={PAD_L}
                      y1={y}
                      x2={W - PAD_R}
                      y2={y}
                      stroke="var(--c-rule)"
                      strokeWidth={1}
                    />
                    <line
                      x1={x}
                      y1={PAD_T}
                      x2={x}
                      y2={H - PAD_B}
                      stroke="var(--c-rule)"
                      strokeWidth={0.6}
                    />
                    <text
                      x={PAD_L - 6}
                      y={y + 3.5}
                      textAnchor="end"
                      fontSize="10"
                      fill="var(--c-ink-3)"
                    >
                      {t}m
                    </text>
                    <text
                      x={x}
                      y={H - PAD_B + 14}
                      textAnchor="middle"
                      fontSize="10"
                      fill="var(--c-ink-3)"
                    >
                      {t}m
                    </text>
                  </g>
                );
              })}

              {/* Axis Labels */}
              <text
                x={PAD_L + plotW / 2}
                y={H - 4}
                textAnchor="middle"
                fontSize="10"
                fill="var(--c-ink-3)"
              >
                预估时长 →
              </text>
              <text
                x={12}
                y={PAD_T + plotH / 2}
                textAnchor="middle"
                fontSize="10"
                fill="var(--c-ink-3)"
                transform={`rotate(-90 12 ${PAD_T + plotH / 2})`}
              >
                实际耗时 →
              </text>

              {/* Ideal y = x diagonal reference */}
              <line
                x1={toX(0)}
                y1={toY(0)}
                x2={toX(maxAxis)}
                y2={toY(maxAxis)}
                stroke="var(--c-rule-strong)"
                strokeWidth={1.2}
                strokeDasharray="4 4"
              />

              {/* Personal bias slope y = bias * x */}
              {biasSamples >= 5 && Math.abs(bias - 1) >= 0.06 && (
                <line
                  x1={toX(0)}
                  y1={toY(0)}
                  x2={toX(biasEndX)}
                  y2={toY(biasEndY)}
                  stroke="var(--c-amber-bar)"
                  strokeWidth={1.2}
                  strokeDasharray="3 3"
                  opacity={0.75}
                />
              )}

              {/* Task Scatter Dots (with overlap micro-jitter so stacked tasks stay clickable) */}
              {positionedPoints.map(({ pt, dx, dy }) => {
                const cx = Math.max(PAD_L + 4, Math.min(W - PAD_R - 4, toX(pt.estimated) + dx));
                const cy = Math.max(PAD_T + 4, Math.min(H - PAD_B - 4, toY(pt.actual) + dy));
                const isOverrun = pt.ratio > 1.3;
                const isActive = activePoint?.taskId === pt.taskId;

                return (
                  <circle
                    key={pt.taskId}
                    data-testid="scatter-point"
                    cx={cx}
                    cy={cy}
                    r={isActive ? 6 : 4.5}
                    fill={isOverrun ? 'var(--c-amber-bar)' : 'var(--c-accent)'}
                    fillOpacity={isActive ? 1 : 0.78}
                    stroke="var(--c-surface)"
                    strokeWidth={1.5}
                    className="cursor-pointer transition-all"
                    onMouseEnter={() => setSelected(pt)}
                    onClick={() => {
                      setSelected(pt);
                      onSelectTaskDate?.(pt.date);
                    }}
                  >
                    <title>
                      {`${pt.title} (${pt.date})：预估 ${pt.estimated}m → 实际 ${pt.actual}m`}
                    </title>
                  </circle>
                );
              })}
            </svg>
          </div>

          {/* Reference Line Legend */}
          <div className="mt-2 flex flex-wrap items-center justify-center gap-4 text-[11px] text-ink-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-4 border-t border-dashed border-rule-strong" />
              理想线 (1:1)
            </span>
            {biasSamples >= 5 && Math.abs(bias - 1) >= 0.06 && (
              <span className="inline-flex items-center gap-1.5 text-amber">
                <span className="inline-block w-4 border-t border-dashed border-amber-bar" />
                个人偏差 ({bias.toFixed(2)}×)
              </span>
            )}
          </div>

          {/* Active Point Inspector Bar */}
          {activePoint && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-ctl)] bg-sunken px-3 py-2 text-caption">
              <span className="truncate text-ink font-medium max-w-[240px]">
                {activePoint.title}
              </span>
              <span className="num text-ink-2 shrink-0">
                {activePoint.date.slice(5).replace('-', '.')} · 预{' '}
                {formatMinutes(activePoint.estimated)} →{' '}
                <strong
                  className={
                    activePoint.ratio > 1.3
                      ? 'text-amber font-semibold'
                      : 'text-accent font-semibold'
                  }
                >
                  实 {formatMinutes(activePoint.actual)} ({activePoint.ratio}×)
                </strong>
              </span>
            </div>
          )}
        </>
      )}
    </section>
  );
}

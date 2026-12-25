import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, CheckCircle2, Lock, Pin, X } from 'lucide-react';
import type { Task } from '@/types/domain';
import { formatHM, formatMinutes, formatTimeHHMM } from '@/utils/date';
import {
  formatMinutesToHHMM,
  formatProjectedClock,
  projectDay,
  snapMinutesToGrid,
  type TimelineBlock,
} from '@/utils/schedule';

const HOUR_PX = 48;
const TOP_INSET = 10;

interface TodayTimelineProps {
  tasks: Task[];
  now: Date;
  dayStartHour: number;
  dayEndHour: number;
  bias: number;
  useBias: boolean;
  onScheduleTask: (taskId: string, scheduledStart: string | null) => void;
  onUpdateDuration?: (taskId: string, minutes: number) => void;
  onFocusTask?: (taskId: string) => void;
}

interface PositionedBlock extends TimelineBlock {
  col: number;
  totalCols: number;
}

function assignOverlapColumns(blocks: TimelineBlock[]): PositionedBlock[] {
  if (blocks.length === 0) return [];
  const sorted = [...blocks].sort((a, b) =>
    a.start !== b.start ? a.start - b.start : b.end - a.end
  );

  const result: PositionedBlock[] = [];
  let cluster: TimelineBlock[] = [];
  let clusterMaxEnd = -1;

  const flushCluster = (items: TimelineBlock[]) => {
    const colEnds: number[] = [];
    const assigned: Array<{ block: TimelineBlock; col: number }> = [];
    for (const item of items) {
      let col = colEnds.findIndex((end) => end <= item.start);
      if (col === -1) {
        col = colEnds.length;
        colEnds.push(item.end);
      } else {
        colEnds[col] = item.end;
      }
      assigned.push({ block: item, col });
    }
    const totalCols = Math.max(1, colEnds.length);
    for (const a of assigned) {
      result.push({ ...a.block, col: a.col, totalCols });
    }
  };

  for (const b of sorted) {
    if (cluster.length === 0 || b.start < clusterMaxEnd) {
      cluster.push(b);
      clusterMaxEnd = Math.max(clusterMaxEnd, b.end);
    } else {
      flushCluster(cluster);
      cluster = [b];
      clusterMaxEnd = b.end;
    }
  }
  if (cluster.length > 0) flushCluster(cluster);
  return result;
}

export function TodayTimeline({
  tasks,
  now,
  dayStartHour,
  dayEndHour,
  bias,
  useBias,
  onScheduleTask,
  onUpdateDuration,
  onFocusTask,
}: TodayTimelineProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [hoverSnapMin, setHoverSnapMin] = useState<number | null>(null);
  const [resizing, setResizing] = useState<{
    taskId: string;
    startY: number;
    initialEstMinutes: number;
    previewMinutes: number;
  } | null>(null);

  useEffect(() => {
    if (!resizing) return;
    const onMove = (e: PointerEvent) => {
      const deltaY = e.clientY - resizing.startY;
      const rawDeltaMin = (deltaY / HOUR_PX) * 60;
      const snappedDelta = Math.round(rawDeltaMin / 15) * 15;
      const nextMinutes = Math.max(
        15,
        Math.min(480, resizing.initialEstMinutes + snappedDelta)
      );
      setResizing((prev) =>
        prev ? { ...prev, previewMinutes: nextMinutes } : null
      );
    };
    const onUp = () => {
      if (resizing.previewMinutes !== resizing.initialEstMinutes) {
        onUpdateDuration?.(resizing.taskId, resizing.previewMinutes);
      }
      setResizing(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [resizing, onUpdateDuration]);

  const effectiveTasks = useMemo(() => {
    if (!resizing) return tasks;
    return tasks.map((t) =>
      t.id === resizing.taskId
        ? { ...t, estimatedMinutes: resizing.previewMinutes }
        : t
    );
  }, [tasks, resizing]);

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const effectiveBias = useBias ? bias : 1;

  const dayStartMin = dayStartHour * 60;
  const dayEndMin = dayEndHour * 60;

  const projection = useMemo(
    () => projectDay(effectiveTasks, nowMin, dayStartMin, dayEndMin, effectiveBias),
    [effectiveTasks, nowMin, dayStartMin, dayEndMin, effectiveBias]
  );

  // Expand ruler range if blocks start earlier than dayStartHour or extend past dayEndHour (up to 24:00)
  const earliestBlockHour =
    projection.blocks.length > 0
      ? Math.floor(Math.min(...projection.blocks.map((b) => b.start)) / 60)
      : dayStartHour;
  const displayStartHour = Math.max(0, Math.min(dayStartHour, earliestBlockHour));
  const latestBlockHour =
    projection.projectedFinish !== null
      ? Math.ceil(Math.min(1440, projection.projectedFinish) / 60)
      : dayEndHour;
  const displayEndHour = Math.min(24, Math.max(dayEndHour, latestBlockHour));

  const rulerStartMin = displayStartHour * 60;
  const rulerEndMin = displayEndHour * 60;
  const totalHours = Math.max(1, displayEndHour - displayStartHour);
  const trackHeight = totalHours * HOUR_PX + TOP_INSET * 2;

  const hours = useMemo(
    () => Array.from({ length: totalHours + 1 }, (_, i) => displayStartHour + i),
    [displayStartHour, totalHours]
  );

  const positionedBlocks = useMemo(
    () => assignOverlapColumns(projection.blocks),
    [projection.blocks]
  );

  const computeSnappedMinutes = (clientY: number): number => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return dayStartMin;
    const relY = Math.max(0, Math.min(totalHours * HOUR_PX, clientY - rect.top - TOP_INSET));
    const rawMin = rulerStartMin + (relY / HOUR_PX) * 60;
    return snapMinutesToGrid(rawMin, 15, rulerStartMin, Math.min(23 * 60 + 45, rulerEndMin - 15));
  };

  const nowOffsetPx =
    nowMin >= rulerStartMin && nowMin <= rulerEndMin
      ? TOP_INSET + ((nowMin - rulerStartMin) / 60) * HOUR_PX
      : null;

  const dayEndOffsetPx =
    displayEndHour > dayEndHour
      ? TOP_INSET + ((dayEndMin - rulerStartMin) / 60) * HOUR_PX
      : null;

  // Auto-scroll timeline near current time on initial open
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || nowOffsetPx === null) return;
    el.scrollTop = Math.max(0, nowOffsetPx - 120);
  }, [displayStartHour]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeCount = tasks.filter((t) => t.status !== 'dropped').length;
  const hasScheduled = tasks.some(
    (t) => t.status !== 'dropped' && Boolean(t.scheduledStart)
  );

  return (
    <div data-testid="today-timeline">
      {/* Projected Finish Summary */}
      <div
        className={`rounded-[var(--radius-ctl)] px-3.5 py-2.5 text-caption ${
          projection.overflowMinutes > 0
            ? 'bg-amber-tint text-amber'
            : projection.projectedFinish === null && activeCount > 0
              ? 'bg-accent-tint text-accent'
              : 'bg-sunken text-ink-2'
        }`}
      >
        {activeCount === 0 ? (
          <p className="text-ink-3">添加今日任务后，自动推算预计做完时间。</p>
        ) : projection.projectedFinish === null ? (
          <p className="flex items-center gap-1.5 font-medium">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            今日任务已全部推进完成
          </p>
        ) : projection.overflowMinutes > 0 ? (
          <div>
            <p className="font-medium">
              预计{' '}
              <span className="num font-semibold" data-testid="projected-finish-time">
                {formatProjectedClock(projection.projectedFinish)}
              </span>{' '}
              做完 · 会超出{' '}
              <span className="num font-semibold">
                {formatMinutes(projection.overflowMinutes)}
              </span>
            </p>
            {useBias && Math.abs(bias - 1) >= 0.05 && (
              <p className="num mt-0.5 opacity-80">
                已按近 14 天 {bias.toFixed(2)}× 估时系数推算
              </p>
            )}
          </div>
        ) : (
          <div>
            <p>
              按当前节奏，预计{' '}
              <span
                className="num font-semibold text-ink"
                data-testid="projected-finish-time"
              >
                {formatProjectedClock(projection.projectedFinish)}
              </span>{' '}
              做完
            </p>
            {useBias && Math.abs(bias - 1) >= 0.05 && (
              <p className="num mt-0.5 text-ink-3">
                含 {bias.toFixed(2)}× 历史估时系数
              </p>
            )}
          </div>
        )}
      </div>

      {/* Hint bar */}
      <div className="mt-2.5 mb-2 flex items-center justify-between text-[11px] text-ink-3 px-0.5">
        <span>拖入定时段 · 拖底边调时长</span>
        {hasScheduled && (
          <span className="inline-flex items-center gap-1 text-accent">
            <Lock className="h-2.5 w-2.5" />
            含固定块
          </span>
        )}
      </div>

      {/* Vertical Timeline Track */}
      <div ref={scrollRef} className="max-h-[460px] overflow-y-auto pr-1 -mr-1">
        <div
          ref={trackRef}
          data-testid="timeline-track"
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            setHoverSnapMin(computeSnappedMinutes(e.clientY));
          }}
          onDragLeave={() => setHoverSnapMin(null)}
          onDrop={(e) => {
            e.preventDefault();
            const taskId = e.dataTransfer.getData('text/plain');
            const snapped = computeSnappedMinutes(e.clientY);
            setHoverSnapMin(null);
            if (taskId) {
              onScheduleTask(taskId, formatMinutesToHHMM(snapped));
            }
          }}
          className="relative select-none"
          style={{ height: `${trackHeight}px` }}
        >
          {/* Hour Grid Lines */}
          {hours.map((h) => {
            const top = TOP_INSET + (h - displayStartHour) * HOUR_PX;
            return (
              <div
                key={h}
                className="pointer-events-none absolute inset-x-0 flex items-start"
                style={{ top: `${top}px` }}
              >
                <span className="num -mt-2 w-10 shrink-0 text-[11px] text-ink-3">
                  {String(h).padStart(2, '0')}:00
                </span>
                <div className="flex-1 border-t border-rule/70" />
              </div>
            );
          })}

          {/* Daytime End Boundary Line (when overflow expands ruler) */}
          {dayEndOffsetPx !== null && (
            <div
              className="pointer-events-none absolute left-10 right-0 z-10 border-t border-dashed border-amber-bar"
              style={{ top: `${dayEndOffsetPx}px` }}
            >
              <span className="num absolute -top-4 right-1 rounded bg-surface/95 px-1.5 py-0.2 text-[10px] font-medium text-amber border border-amber-bar/30">
                白昼结束 {String(dayEndHour).padStart(2, '0')}:00
              </span>
            </div>
          )}

          {/* Current Time ("Now") Hairline — badge sits in left gutter so it never covers task titles */}
          {nowOffsetPx !== null && (
            <div
              className="pointer-events-none absolute inset-x-0 z-20 flex items-center -translate-y-1/2"
              style={{ top: `${nowOffsetPx}px` }}
            >
              <span className="num w-10 shrink-0 pr-1 text-left">
                <span className="inline-block rounded bg-accent px-1 py-0.5 text-[10px] leading-none font-semibold text-on-accent shadow-xs">
                  {formatTimeHHMM(now)}
                </span>
              </span>
              <span className="-ml-1 h-2 w-2 rounded-full bg-accent ring-2 ring-surface shrink-0" />
              <div className="flex-1 border-t-[1.5px] border-accent/85" />
            </div>
          )}

          {/* Drag Snap Preview Hairline */}
          {hoverSnapMin !== null && (
            <div
              className="pointer-events-none absolute left-10 right-0 z-30 border-t-2 border-accent"
              style={{
                top: `${TOP_INSET + ((hoverSnapMin - rulerStartMin) / 60) * HOUR_PX}px`,
              }}
            >
              <span className="num -mt-5 inline-block rounded bg-accent px-1.5 py-0.5 text-[11px] font-medium text-on-accent shadow-card">
                排入 {formatMinutesToHHMM(hoverSnapMin)}
              </span>
            </div>
          )}

          {/* Positioned Task Blocks */}
          <div className="absolute top-0 bottom-0 left-11 right-0">
            {positionedBlocks.map((block) => {
              const clampedStart = Math.max(rulerStartMin, Math.min(rulerEndMin - 10, block.start));
              const clampedEnd = Math.max(clampedStart + 10, Math.min(rulerEndMin, block.end));
              const top = TOP_INSET + ((clampedStart - rulerStartMin) / 60) * HOUR_PX + 1;
              const height = Math.max(22, ((clampedEnd - clampedStart) / 60) * HOUR_PX - 2);
              const widthPct = 100 / block.totalCols;
              const leftPct = block.col * widthPct;

              const isEvent = block.kind === 'event';
              const isScheduled = block.kind === 'scheduled';
              const isProjected = block.kind === 'projected';
              const isDone = block.kind === 'done';
              const isResizingThis = resizing?.taskId === block.taskId;
              const sourceTask = tasks.find((t) => t.id === block.taskId);

              const cardClasses = isEvent
                ? 'hatch bg-sunken/85 border border-rule-strong/80 border-l-[3px] border-l-ink-3/70 text-ink-2'
                : isDone
                  ? 'bg-sunken/60 border border-rule/70 text-ink-3 opacity-60'
                  : isScheduled
                    ? block.overflow
                      ? 'bg-amber-tint border border-amber-bar/60 border-l-[3px] border-l-amber-bar text-amber shadow-xs'
                      : 'bg-surface border border-rule border-l-[3px] border-l-accent text-ink shadow-xs'
                    : block.overflow
                      ? 'bg-amber-tint/45 border border-dashed border-amber-bar/60 text-amber'
                      : 'bg-sunken/55 border border-dashed border-rule-strong text-ink-2 hover:border-accent/60 hover:bg-accent-tint/30';

              return (
                <div
                  key={`${block.taskId}-${block.kind}`}
                  data-testid={`timeline-block-${block.kind}`}
                  draggable={!isDone && !isEvent && !isResizingThis}
                  onDragStart={(e) => {
                    if (isResizingThis || isEvent) {
                      e.preventDefault();
                      return;
                    }
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', block.taskId);
                  }}
                  onClick={() => {
                    if (resizing || isEvent) return;
                    if (isProjected) {
                      const snapped = snapMinutesToGrid(block.start, 15, rulerStartMin, 23 * 60 + 45);
                      onScheduleTask(block.taskId, formatMinutesToHHMM(snapped));
                    } else if (onFocusTask && !isDone) {
                      onFocusTask(block.taskId);
                    }
                  }}
                  title={
                    isEvent
                      ? `固定日程/会议 ${formatMinutesToHHMM(block.start)}–${formatProjectedClock(block.end)} · ${block.title}`
                      : isProjected
                        ? `预计 ${formatMinutesToHHMM(block.start)}–${formatProjectedClock(block.end)} · 点击固定此时段`
                        : `${formatMinutesToHHMM(block.start)}–${formatProjectedClock(block.end)} · ${block.title}`
                  }
                  className={`group/blk absolute overflow-hidden rounded-[6px] px-2 py-1 text-[11px] leading-tight transition-colors ${
                    !isDone && !isEvent ? 'cursor-pointer' : ''
                  } ${isResizingThis ? 'ring-1 ring-accent z-30' : ''} ${cardClasses}`}
                  style={{
                    top: `${top}px`,
                    height: `${height}px`,
                    left: `calc(${leftPct}% + 1px)`,
                    width: `calc(${widthPct}% - 2px)`,
                  }}
                >
                  <div className="flex items-center justify-between gap-1 min-w-0">
                    <span className="truncate font-medium inline-flex items-center gap-1 min-w-0">
                      {isEvent && <Calendar className="h-2.5 w-2.5 shrink-0 opacity-75" />}
                      <span className="num opacity-75">
                        {isProjected ? `~${formatMinutesToHHMM(block.start)}` : formatMinutesToHHMM(block.start)}
                      </span>
                      <span className={`truncate ${isDone ? 'line-through' : ''}`}>{block.title}</span>
                    </span>

                    {isResizingThis && resizing ? (
                      <span className="num rounded bg-accent px-1 py-0.2 text-[10px] font-semibold text-on-accent shrink-0">
                        {formatHM(resizing.previewMinutes)}
                      </span>
                    ) : (
                      <>
                        {isScheduled && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onScheduleTask(block.taskId, null);
                            }}
                            aria-label={`清除 ${block.title} 时段`}
                            title="清除固定时段"
                            className="opacity-0 group-hover/blk:opacity-100 rounded p-0.5 hover:bg-sunken text-ink-3 hover:text-ink transition-opacity shrink-0 cursor-pointer"
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        )}

                        {isProjected && (
                          <Pin className="h-2.5 w-2.5 shrink-0 opacity-0 group-hover/blk:opacity-70 transition-opacity" />
                        )}
                      </>
                    )}
                  </div>

                  {/* Bottom-edge 15m duration resize handle */}
                  {!isDone && !isEvent && onUpdateDuration && sourceTask && (
                    <div
                      data-testid="timeline-resize-handle"
                      title="上下拖动以 15 分钟步进调整预估时长"
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        setResizing({
                          taskId: block.taskId,
                          startY: e.clientY,
                          initialEstMinutes: sourceTask.estimatedMinutes,
                          previewMinutes: sourceTask.estimatedMinutes,
                        });
                      }}
                      className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize flex items-center justify-center opacity-0 group-hover/blk:opacity-100 transition-opacity"
                    >
                      <span className="h-[2px] w-6 rounded-full bg-current opacity-40" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

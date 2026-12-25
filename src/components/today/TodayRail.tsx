import { useState } from 'react';
import { Bell, CalendarClock, Clock, Inbox, Plus, Repeat, Sunset } from 'lucide-react';
import type { RoutineTemplate, Task } from '@/types/domain';
import { calculateDayElapsedPercent, formatHM, getLocalDateKey } from '@/utils/date';
import { getPacingStatus } from '@/utils/metrics';
import {
  doesRoutineMatchDate,
  formatRoutineCadence,
  getPendingMatchingRoutines,
} from '@/utils/routines';
import { ProgressRing } from '@/components/shared/ProgressRing';
import { StatusChip } from '@/components/shared/StatusChip';
import { TodayTimeline } from '@/components/today/TodayTimeline';

interface TodayRailProps {
  now: Date;
  todayTasks: Task[];
  dayStartHour: number;
  dayEndHour: number;
  checkinTimes: string[];
  shutdownReminderTime: string;
  completedMinutes: number;
  plannedMinutes: number;
  budgetMinutes: number;
  coreDone: number;
  coreTotal: number;
  bias: number;
  useBias: boolean;
  inboxPreview: Task[];
  inboxTotalCount: number;
  routines?: RoutineTemplate[];
  onScheduleTask: (taskId: string, scheduledStart: string | null) => void;
  onUpdateDuration?: (taskId: string, minutes: number) => void;
  onFocusTask: (taskId: string) => void;
  onQuickAddInboxToToday: (taskId: string) => void;
  onApplyRoutineToToday?: (routine: RoutineTemplate, asCore: boolean) => void;
  onBatchApplyRoutinesToToday?: () => void;
  onOpenClockFocus: () => void;
  onOpenShutdown: () => void;
}

interface NextCheckpoint {
  time: string;
  label: string;
  remainingMinutes: number;
}

function getNextCheckpoint(
  now: Date,
  checkinTimes: string[],
  shutdownReminderTime: string
): NextCheckpoint | null {
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const candidates: Array<{ time: string; label: string; mins: number }> = [];

  checkinTimes.forEach((time, idx) => {
    const [h, m] = time.split(':').map(Number);
    if (!Number.isNaN(h) && !Number.isNaN(m)) {
      candidates.push({
        time,
        label: idx === 0 ? '午间核对' : idx === 1 ? '下午核对' : '进度核对',
        mins: h * 60 + m,
      });
    }
  });

  const [sh, sm] = shutdownReminderTime.split(':').map(Number);
  if (!Number.isNaN(sh) && !Number.isNaN(sm)) {
    candidates.push({
      time: shutdownReminderTime,
      label: '晚间收尾',
      mins: sh * 60 + sm,
    });
  }

  candidates.sort((a, b) => a.mins - b.mins);
  const next = candidates.find((c) => c.mins > currentMinutes);
  if (!next) return null;

  return {
    time: next.time,
    label: next.label,
    remainingMinutes: next.mins - currentMinutes,
  };
}

export function TodayRail({
  now,
  todayTasks,
  dayStartHour,
  dayEndHour,
  checkinTimes,
  shutdownReminderTime,
  completedMinutes,
  plannedMinutes,
  budgetMinutes,
  coreDone,
  coreTotal,
  bias,
  useBias,
  inboxPreview,
  inboxTotalCount,
  routines = [],
  onScheduleTask,
  onUpdateDuration,
  onFocusTask,
  onQuickAddInboxToToday,
  onApplyRoutineToToday,
  onBatchApplyRoutinesToToday,
  onOpenClockFocus,
  onOpenShutdown,
}: TodayRailProps) {
  const [railTab, setRailTab] = useState<'timeline' | 'overview'>('timeline');
  const [poolTab, setPoolTab] = useState<'inbox' | 'routines'>('inbox');

  const todayKey = getLocalDateKey(now);
  const pendingTodayRoutines = getPendingMatchingRoutines(
    routines,
    todayTasks,
    todayKey
  );
  const elapsedPercent = calculateDayElapsedPercent(now, dayStartHour, dayEndHour);
  const pacing = getPacingStatus(elapsedPercent, completedMinutes, plannedMinutes);
  const nextCheckpoint = getNextCheckpoint(now, checkinTimes, shutdownReminderTime);

  const ringTone =
    pacing.level === 'lagging'
      ? 'amber'
      : plannedMinutes > budgetMinutes
        ? 'danger'
        : 'accent';

  return (
    <>
      {/* Primary Card with Timeline / Overview Tabs */}
      <section className="card p-5" aria-label="今日时间轴与概览">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div
            role="tablist"
            aria-label="右栏视图"
            className="inline-flex rounded-[var(--radius-ctl)] bg-sunken p-1 border border-rule/70"
          >
            <button
              type="button"
              role="tab"
              aria-selected={railTab === 'timeline'}
              onClick={() => setRailTab('timeline')}
              className={`inline-flex items-center gap-1 h-7 px-2.5 text-caption font-medium rounded-[5px] transition-all cursor-pointer ${
                railTab === 'timeline'
                  ? 'bg-surface text-ink shadow-card'
                  : 'text-ink-3 hover:text-ink-2'
              }`}
            >
              <CalendarClock className="h-3.5 w-3.5" />
              时间轴
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={railTab === 'overview'}
              onClick={() => setRailTab('overview')}
              className={`h-7 px-2.5 text-caption font-medium rounded-[5px] transition-all cursor-pointer ${
                railTab === 'overview'
                  ? 'bg-surface text-ink shadow-card'
                  : 'text-ink-3 hover:text-ink-2'
              }`}
            >
              概览
            </button>
          </div>

          {pacing.level === 'lagging' ? (
            <StatusChip tone="amber" className="num">
              落后 {pacing.lagPercent}%
            </StatusChip>
          ) : pacing.level === 'ahead' || pacing.level === 'completed' ? (
            <StatusChip tone="accent">
              {pacing.level === 'completed' ? '全部完成' : '节奏领先'}
            </StatusChip>
          ) : (
            <StatusChip tone="neutral">
              {pacing.level === 'empty' ? '待规划' : '节奏同步'}
            </StatusChip>
          )}
        </div>

        {railTab === 'timeline' ? (
          <TodayTimeline
            tasks={todayTasks}
            now={now}
            dayStartHour={dayStartHour}
            dayEndHour={dayEndHour}
            bias={bias}
            useBias={useBias}
            onScheduleTask={onScheduleTask}
            onUpdateDuration={onUpdateDuration}
            onFocusTask={onFocusTask}
          />
        ) : (
          <div className="flex items-center gap-4">
            <ProgressRing
              percent={pacing.completionPercent}
              size={68}
              strokeWidth={5}
              tone={ringTone}
              label={`今日完成 ${pacing.completionPercent}%`}
            />
            <div className="min-w-0 flex-1 space-y-1.5 text-body-sm">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-ink-3 text-caption">有效推进</span>
                <span className="num font-medium text-ink">
                  {formatHM(completedMinutes)}
                  <span className="text-ink-3 font-normal">
                    {' '}
                    / {formatHM(plannedMinutes || budgetMinutes)}
                  </span>
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-ink-3 text-caption">核心完成</span>
                <span className="num font-medium text-ink">
                  {coreDone}/{coreTotal}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-ink-3 text-caption">今日预算</span>
                <span className="num text-ink-2">{formatHM(budgetMinutes)}</span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Card 2: Next Checkpoint + Quick Actions */}
      <section className="card p-5" aria-label="下一节点与快捷入口">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-caption font-medium text-ink-3">
            <Bell className="h-3.5 w-3.5" />
            下一节点
          </span>
          {nextCheckpoint ? (
            <span className="num text-caption text-ink-3">
              还有 {formatHM(nextCheckpoint.remainingMinutes)}
            </span>
          ) : (
            <span className="text-caption text-ink-3">今日已过</span>
          )}
        </div>

        {nextCheckpoint ? (
          <div className="mt-2 flex items-baseline gap-2">
            <span className="num text-display font-medium text-ink">
              {nextCheckpoint.time}
            </span>
            <span className="text-body-sm text-ink-2">{nextCheckpoint.label}</span>
          </div>
        ) : (
          <p className="mt-2 text-body-sm text-ink-2">
            今日定时节点已结束，适合收尾与规划明天。
          </p>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onOpenClockFocus}
            className="btn bg-sunken text-ink-2 hover:bg-accent-tint hover:text-accent"
          >
            <Clock className="h-3.5 w-3.5" />
            全屏时钟
          </button>
          <button
            type="button"
            onClick={onOpenShutdown}
            className="btn bg-sunken text-ink-2 hover:bg-accent-tint hover:text-accent"
          >
            <Sunset className="h-3.5 w-3.5" />
            晚间收尾
          </button>
        </div>
      </section>

      {/* Card 3: Inbox & Routine Quick Glance */}
      {(railTab === 'overview' || inboxPreview.length > 0 || routines.length > 0) && (
        <section className="card p-5" aria-label="收集箱与例行速览">
          <div className="flex items-center justify-between gap-2 mb-3">
            {routines.length > 0 && onApplyRoutineToToday ? (
              <div
                role="tablist"
                aria-label="今日候选池"
                className="inline-flex rounded-[var(--radius-ctl)] bg-sunken p-0.5 border border-rule/70"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={poolTab === 'inbox'}
                  onClick={() => setPoolTab('inbox')}
                  className={`inline-flex items-center gap-1 h-6 px-2 text-caption font-medium rounded-[4px] transition-all cursor-pointer ${
                    poolTab === 'inbox'
                      ? 'bg-surface text-ink shadow-card'
                      : 'text-ink-3 hover:text-ink-2'
                  }`}
                >
                  <Inbox className="h-3 w-3" />
                  收集箱 <span className="num">{inboxTotalCount}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={poolTab === 'routines'}
                  onClick={() => setPoolTab('routines')}
                  className={`inline-flex items-center gap-1 h-6 px-2 text-caption font-medium rounded-[4px] transition-all cursor-pointer ${
                    poolTab === 'routines'
                      ? 'bg-surface text-ink shadow-card'
                      : 'text-ink-3 hover:text-ink-2'
                  }`}
                >
                  <Repeat className="h-3 w-3" />
                  例行 <span className="num">{routines.length}</span>
                </button>
              </div>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 text-body-sm font-semibold text-ink">
                  <Inbox className="h-3.5 w-3.5 text-ink-3" />
                  收集箱速览
                </span>
                <span className="num text-caption text-ink-3">
                  {inboxTotalCount} 条
                </span>
              </>
            )}
          </div>

          {poolTab === 'routines' && routines.length > 0 && onApplyRoutineToToday ? (
            <div className="space-y-2.5">
              {pendingTodayRoutines.length > 0 && onBatchApplyRoutinesToToday && (
                <button
                  type="button"
                  onClick={onBatchApplyRoutinesToToday}
                  className="w-full rounded-[var(--radius-ctl)] bg-accent-tint/75 hover:bg-accent-tint text-accent px-2.5 py-1.5 text-caption font-medium transition-colors cursor-pointer num"
                >
                  一键注入今日匹配 ({pendingTodayRoutines.length} 项)
                </button>
              )}
              <div className="divide-y divide-rule/50">
                {routines.slice(0, 5).map((rtn) => {
                  const matches = doesRoutineMatchDate(rtn, todayKey);
                  return (
                    <div
                      key={rtn.id}
                      className={`group flex items-center gap-2 py-2 first:pt-0 last:pb-0 ${
                        matches ? '' : 'opacity-60'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-body-sm text-ink-2">
                          {rtn.title}
                        </p>
                        <p className="text-[11px] text-ink-3 flex items-center gap-1.5">
                          <span>{formatRoutineCadence(rtn.daysOfWeek)}</span>
                          {rtn.defaultScheduledStart && (
                            <span className="num text-accent">
                              @{rtn.defaultScheduledStart}
                            </span>
                          )}
                        </p>
                      </div>
                      <span className="num text-caption text-ink-3 shrink-0">
                        {formatHM(rtn.estimatedMinutes)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onApplyRoutineToToday(rtn, false)}
                        title="注入今日备选"
                        aria-label={`注入今日：${rtn.title}`}
                        className="btn-icon h-7 w-7 text-accent hover:bg-accent-tint shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : inboxPreview.length === 0 ? (
            <p className="text-caption text-ink-3">收集箱已清空。</p>
          ) : (
            <div className="divide-y divide-rule/50">
              {inboxPreview.map((item) => (
                <div
                  key={item.id}
                  className="group flex items-center gap-2 py-2 first:pt-0 last:pb-0"
                >
                  <span className="min-w-0 flex-1 truncate text-body-sm text-ink-2">
                    {item.title}
                  </span>
                  <span className="num text-caption text-ink-3 shrink-0">
                    {formatHM(item.estimatedMinutes)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onQuickAddInboxToToday(item.id)}
                    title="排入今日备选"
                    aria-label={`排入今日：${item.title}`}
                    className="btn-icon h-7 w-7 text-accent hover:bg-accent-tint shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </>
  );
}

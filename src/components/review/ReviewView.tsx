import { useState } from 'react';
import { UNFINISHED_REASON_LABELS } from '@/types/domain';
import { usePlanStore } from '@/store/usePlanStore';
import {
  formatHM,
  formatMinutes,
  formatShortDate,
  getLocalDateKey,
} from '@/utils/date';
import { computeReviewInsights } from '@/utils/metrics';
import { PageHeader } from '@/components/shared/PageHeader';
import { SectionHeader } from '@/components/shared/SectionHeader';

interface ReviewViewProps {
  now: Date;
}

export function ReviewView({ now }: ReviewViewProps) {
  const todayKey = getLocalDateKey(now);
  const [windowDays, setWindowDays] = useState<7 | 30>(7);

  const reviews = usePlanStore((s) => s.reviews);
  const settings = usePlanStore((s) => s.settings);
  const updateSettings = usePlanStore((s) => s.updateSettings);
  const loadDemoData = usePlanStore((s) => s.loadDemoData);
  const pushToast = usePlanStore((s) => s.pushToast);

  const insights = computeReviewInsights(reviews, windowDays, todayKey);
  const recentReviews = [...reviews]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 10);

  const maxReasonCount = insights.topReasons[0]?.count ?? 1;

  return (
    <div>
      <PageHeader
        title="复盘"
        subtitle={`近 ${windowDays} 天 · ${insights.recordedDays} 天有记录`}
        actions={
          <div className="inline-flex rounded-md border border-rule p-0.5">
            {([7, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setWindowDays(days)}
                className={`num h-7 px-3 text-xs rounded transition-colors cursor-pointer ${
                  windowDays === days
                    ? 'bg-ink text-canvas'
                    : 'text-ink-2 hover:text-ink'
                }`}
              >
                {days} 天
              </button>
            ))}
          </div>
        }
      />

      {insights.recordedDays === 0 ? (
        <div className="py-12 text-center">
          <p className="text-[15px] font-semibold text-ink">还没有收尾记录</p>
          <p className="mt-1 text-[13px] text-ink-3">
            完成第一次晚间收尾后，这里会统计完成率与估算偏差。
          </p>
          <button
            type="button"
            onClick={() => {
              loadDemoData();
              pushToast('已载入近 5 天示例复盘记录', 'success');
            }}
            className="btn btn-primary mt-4"
          >
            载入示例数据
          </button>
        </div>
      ) : (
        <>
          {/* KPI 3-Column Strip */}
          <div className="grid grid-cols-3 divide-x divide-rule border-y border-rule py-4 mt-6">
            <div className="pr-4">
              <p className="text-xs text-ink-3">完成率</p>
              <p className="num mt-1 text-[26px] font-light leading-none text-ink">
                {insights.averageCompletionRate}%
              </p>
              <p className="num mt-1.5 text-xs text-ink-3">
                日均 {formatHM(insights.avgCompletedMinutes)} /{' '}
                {formatHM(insights.avgPlannedMinutes)}
              </p>
            </div>

            <div className="px-4">
              <p className="text-xs text-ink-3">核心达成</p>
              <p className="num mt-1 text-[26px] font-light leading-none text-ink">
                {insights.averageCoreRate}%
              </p>
              <p className="mt-1.5 text-xs text-ink-3">每日核心 3 项</p>
            </div>

            <div className="pl-4">
              <p className="text-xs text-ink-3">规划偏差</p>
              <p
                className={`num mt-1 text-[26px] leading-none text-ink ${
                  insights.estimationBiasPercent >= 25
                    ? 'font-medium'
                    : 'font-light'
                }`}
              >
                {insights.estimationBiasPercent > 0
                  ? `+${insights.estimationBiasPercent}%`
                  : `${insights.estimationBiasPercent}%`}
              </p>
              <p className="num mt-1.5 text-xs text-ink-3">
                {insights.effortAccuracyBiasPercent !== null
                  ? `单任务实投 ${
                      insights.effortAccuracyBiasPercent > 0
                        ? `+${insights.effortAccuracyBiasPercent}%`
                        : `${insights.effortAccuracyBiasPercent}%`
                    }`
                  : insights.estimationBiasPercent >= 25
                    ? '规划偏乐观'
                    : '估算较贴合'}
              </p>
            </div>
          </div>

          {/* Realistic Budget Suggestion Row */}
          {insights.recommendedBudgetMinutes !== null && (
            <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-rule text-[13px]">
              <span className="text-ink-2">
                建议默认预算{' '}
                <span className="num font-medium text-ink">
                  {formatHM(insights.recommendedBudgetMinutes)}
                </span>
                （近 {windowDays} 天
                {insights.avgActualMinutes !== null ? (
                  <>
                    日均实投{' '}
                    <span className="num">
                      {formatHM(insights.avgActualMinutes)}
                    </span>
                  </>
                ) : (
                  <>
                    日均完成{' '}
                    <span className="num">
                      {formatHM(insights.avgCompletedMinutes)}
                    </span>
                  </>
                )}
                ）
              </span>

              {settings.defaultBudgetMinutes !==
                insights.recommendedBudgetMinutes && (
                <button
                  type="button"
                  onClick={() => {
                    updateSettings({
                      defaultBudgetMinutes: insights.recommendedBudgetMinutes!,
                    });
                    pushToast(
                      `默认每日预算已更新为 ${formatMinutes(insights.recommendedBudgetMinutes!)}`,
                      'success'
                    );
                  }}
                  className="btn btn-ghost text-accent shrink-0"
                >
                  采纳
                </button>
              )}
            </div>
          )}

          {/* Daily Completion Rate Bar Chart */}
          <SectionHeader label="每日完成率" />
          <div className="mt-4 overflow-x-auto">
            <div
              className="flex items-end gap-1.5 border-b border-rule pb-2"
              style={{
                minHeight: '148px',
                minWidth: windowDays === 30 ? '520px' : 'auto',
              }}
            >
              {insights.dailySeries.map((point) => {
                const rate = point.completionRate;
                const barWidthClass = windowDays === 30 ? 'w-1.5' : 'w-2.5';
                const barColorClass =
                  rate === null
                    ? 'bg-rule'
                    : rate >= 80
                      ? 'bg-accent'
                      : 'bg-ink-3/50';
                return (
                  <div
                    key={point.date}
                    className="flex flex-1 flex-col items-center gap-1.5"
                    title={
                      rate === null
                        ? `${point.date}：无记录`
                        : `${point.date}：${rate}%（${formatHM(point.completedMinutes)} / ${formatHM(point.plannedMinutes)}）`
                    }
                  >
                    <span className="num text-[10px] text-ink-3 h-3">
                      {rate !== null && windowDays === 7 ? `${rate}%` : ''}
                    </span>
                    <div className="flex h-24 w-full items-end justify-center">
                      <div
                        className={`${barWidthClass} ${barColorClass} rounded-sm transition-all`}
                        style={{
                          height:
                            rate === null ? '4px' : `${Math.max(6, rate)}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* X-Axis Dates */}
            <div
              className="flex items-center gap-1.5 pt-1.5"
              style={{ minWidth: windowDays === 30 ? '520px' : 'auto' }}
            >
              {insights.dailySeries.map((point, idx) => (
                <span
                  key={point.date}
                  className="num flex-1 text-center text-[10px] text-ink-3"
                >
                  {windowDays === 7 || idx % 5 === 0 || idx === windowDays - 1
                    ? formatShortDate(point.date)
                    : ''}
                </span>
              ))}
            </div>
          </div>

          {/* Unfinished Reasons */}
          <SectionHeader label="未完成原因" />
          {insights.topReasons.length === 0 ? (
            <p className="py-3 text-xs text-ink-3">暂无未完成原因记录</p>
          ) : (
            <div className="mt-2 space-y-3">
              {insights.topReasons.map((item) => (
                <div key={item.reason}>
                  <div className="flex items-baseline gap-3 text-[13px]">
                    <span className="text-ink-2">
                      {UNFINISHED_REASON_LABELS[item.reason]}
                    </span>
                    <span
                      aria-hidden
                      className="flex-1 border-b border-dotted border-rule-strong translate-y-[-3px]"
                    />
                    <span className="num text-xs text-ink-3">
                      {item.count} 次
                    </span>
                  </div>
                  <div className="mt-1.5 h-[2px] w-full bg-rule overflow-hidden">
                    <div
                      className="h-full bg-ink-3/40"
                      style={{
                        width: `${Math.round((item.count / maxReasonCount) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Shutdown Log */}
          <SectionHeader label="收尾日志" />
          <div className="mt-1">
            {recentReviews.map((rev) => {
              const pct =
                rev.plannedMinutes > 0
                  ? Math.min(
                      100,
                      Math.round((rev.completedMinutes / rev.plannedMinutes) * 100)
                    )
                  : 0;
              const mmdd = rev.date.slice(5).replace('-', '.');
              return (
                <div
                  key={rev.date}
                  className="flex items-baseline gap-3 py-2.5 border-b border-rule"
                >
                  <span className="num text-xs text-ink-3 w-12 shrink-0">
                    {mmdd}
                  </span>
                  <span
                    className={`flex-1 truncate text-[13px] ${
                      rev.note ? 'text-ink-2' : 'text-ink-3'
                    }`}
                  >
                    {rev.note || '无备注'}
                  </span>
                  <span className="num text-xs text-ink-3 shrink-0">
                    {pct}% · 核心 {rev.coreCompletedCount}/{rev.corePlannedCount}
                    {typeof rev.actualCompletedMinutes === 'number' &&
                      rev.actualCompletedMinutes > 0 &&
                      ` · 实投 ${formatHM(rev.actualCompletedMinutes)}`}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

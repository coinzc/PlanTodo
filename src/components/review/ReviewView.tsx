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
import { PageLayout } from '@/components/layout/PageLayout';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusChip } from '@/components/shared/StatusChip';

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
    <PageLayout width="wide">
      <PageHeader
        title="复盘统计"
        subtitle={`近 ${windowDays} 天 · ${insights.recordedDays} 天有记录`}
        actions={
          <div className="inline-flex rounded-[var(--radius-ctl)] bg-sunken p-1 border border-rule/70">
            {([7, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setWindowDays(days)}
                className={`num h-7 px-3 text-caption font-medium rounded-[5px] transition-all cursor-pointer ${
                  windowDays === days
                    ? 'bg-surface text-ink shadow-card'
                    : 'text-ink-3 hover:text-ink-2'
                }`}
              >
                {days} 天
              </button>
            ))}
          </div>
        }
      />

      {insights.recordedDays === 0 ? (
        <div className="card py-14 px-6 text-center">
          <p className="text-title font-semibold text-ink">还没有收尾记录</p>
          <p className="mt-1.5 text-body-sm text-ink-3">
            完成第一次晚间收尾后，这里会统计完成率、估算偏差与现实预算建议。
          </p>
          <button
            type="button"
            onClick={() => {
              loadDemoData();
              pushToast('已载入近 5 天示例复盘记录', 'success');
            }}
            className="btn btn-primary mt-5"
          >
            载入示例数据
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Row 1: 4 KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="card p-5">
              <p className="text-caption font-medium text-ink-3">平均完成率</p>
              <p className="num mt-2 text-display font-medium text-ink">
                {insights.averageCompletionRate}%
              </p>
              <p className="num mt-2 text-caption text-ink-3">
                日均 {formatHM(insights.avgCompletedMinutes)} /{' '}
                {formatHM(insights.avgPlannedMinutes)}
              </p>
            </div>

            <div className="card p-5">
              <p className="text-caption font-medium text-ink-3">核心达成率</p>
              <p className="num mt-2 text-display font-medium text-ink">
                {insights.averageCoreRate}%
              </p>
              <p className="mt-2 text-caption text-ink-3">每日核心 3 项</p>
            </div>

            <div className="card p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-caption font-medium text-ink-3">规划偏差</p>
                {insights.estimationBiasPercent >= 25 && (
                  <StatusChip tone="amber">偏乐观</StatusChip>
                )}
              </div>
              <p
                className={`num mt-2 text-display font-medium ${
                  insights.estimationBiasPercent >= 25
                    ? 'text-amber'
                    : 'text-ink'
                }`}
              >
                {insights.estimationBiasPercent > 0
                  ? `+${insights.estimationBiasPercent}%`
                  : `${insights.estimationBiasPercent}%`}
              </p>
              <p className="num mt-2 text-caption text-ink-3">
                {insights.effortAccuracyBiasPercent !== null
                  ? `单任务实投 ${
                      insights.effortAccuracyBiasPercent > 0
                        ? `+${insights.effortAccuracyBiasPercent}%`
                        : `${insights.effortAccuracyBiasPercent}%`
                    }`
                  : insights.estimationBiasPercent >= 25
                    ? '建议收紧规划'
                    : '估算较贴合'}
              </p>
            </div>

            <div className="card p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-caption font-medium text-ink-3">建议预算</p>
                {insights.recommendedBudgetMinutes !== null &&
                  (settings.defaultBudgetMinutes ===
                  insights.recommendedBudgetMinutes ? (
                    <StatusChip tone="accent">已采用</StatusChip>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        updateSettings({
                          defaultBudgetMinutes:
                            insights.recommendedBudgetMinutes!,
                        });
                        pushToast(
                          `默认每日预算已更新为 ${formatMinutes(insights.recommendedBudgetMinutes!)}`,
                          'success'
                        );
                      }}
                      className="text-caption font-medium text-accent hover:underline cursor-pointer"
                    >
                      采纳
                    </button>
                  ))}
              </div>
              <p className="num mt-2 text-display font-medium text-ink">
                {insights.recommendedBudgetMinutes !== null
                  ? formatHM(insights.recommendedBudgetMinutes)
                  : formatHM(settings.defaultBudgetMinutes)}
              </p>
              <p className="num mt-2 text-caption text-ink-3">
                {insights.avgActualMinutes !== null
                  ? `近 ${windowDays} 天日均实投 ${formatHM(insights.avgActualMinutes)}`
                  : `近 ${windowDays} 天日均完成 ${formatHM(insights.avgCompletedMinutes)}`}
              </p>
            </div>
          </div>

          {/* Row 2: Full-Width Daily Completion Rate Chart Card */}
          <section className="card p-6" aria-label="每日完成率">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <h2 className="text-title font-semibold text-ink">每日完成率</h2>
              <div className="flex flex-wrap items-center gap-3.5 text-caption text-ink-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-accent" />
                  ≥80%
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-accent/55" />
                  60–79%
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-bar" />
                  &lt;60%
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-rule-strong" />
                  无记录
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <div
                className="flex items-end gap-2 border-b border-rule pb-3"
                style={{
                  minHeight: '168px',
                  minWidth: windowDays === 30 ? '600px' : 'auto',
                }}
              >
                {insights.dailySeries.map((point) => {
                  const rate = point.completionRate;
                  const barWidthClass =
                    windowDays === 30 ? 'w-2' : 'w-4 sm:w-5';
                  const barColorClass =
                    rate === null
                      ? 'bg-rule-strong'
                      : rate >= 80
                        ? 'bg-accent'
                        : rate >= 60
                          ? 'bg-accent/55'
                          : 'bg-amber-bar';

                  return (
                    <div
                      key={point.date}
                      className="flex flex-1 flex-col items-center gap-2"
                      title={
                        rate === null
                          ? `${point.date}：无记录`
                          : `${point.date}：${rate}%（${formatHM(point.completedMinutes)} / ${formatHM(point.plannedMinutes)}）`
                      }
                    >
                      <span className="num text-caption text-ink-3 h-4">
                        {rate !== null && windowDays === 7 ? `${rate}%` : ''}
                      </span>
                      <div className="flex h-28 w-full items-end justify-center">
                        {rate === null ? (
                          <div className="h-2 w-2 rounded-full bg-rule-strong/80" />
                        ) : (
                          <div
                            className={`${barWidthClass} ${barColorClass} rounded-t-[4px] transition-all duration-300`}
                            style={{
                              height: `${Math.max(8, rate)}%`,
                            }}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* X-Axis Dates */}
              <div
                className="flex items-center gap-2 pt-2.5"
                style={{ minWidth: windowDays === 30 ? '600px' : 'auto' }}
              >
                {insights.dailySeries.map((point, idx) => (
                  <span
                    key={point.date}
                    className="num flex-1 text-center text-caption text-ink-3"
                  >
                    {windowDays === 7 || idx % 5 === 0 || idx === windowDays - 1
                      ? formatShortDate(point.date)
                      : ''}
                  </span>
                ))}
              </div>
            </div>
          </section>

          {/* Row 3: Two-Column Grid (Unfinished Reasons + Shutdown Log) */}
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,360px)_1fr] gap-5 items-start">
            {/* Unfinished Reasons Card */}
            <section className="card p-5" aria-label="未完成原因">
              <h2 className="text-title font-semibold text-ink mb-4">
                未完成原因
              </h2>
              {insights.topReasons.length === 0 ? (
                <p className="py-2 text-body-sm text-ink-3">
                  暂无未完成原因记录。
                </p>
              ) : (
                <div className="space-y-4">
                  {insights.topReasons.map((item) => (
                    <div key={item.reason}>
                      <div className="flex items-baseline justify-between gap-3 text-body-sm">
                        <span className="text-ink font-medium">
                          {UNFINISHED_REASON_LABELS[item.reason]}
                        </span>
                        <span className="num text-caption text-ink-3 shrink-0">
                          {item.count} 次
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full rounded-full bg-rule overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-bar/80 transition-all duration-300"
                          style={{
                            width: `${Math.round((item.count / maxReasonCount) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Shutdown Log Card */}
            <section className="card p-5" aria-label="收尾日志">
              <h2 className="text-title font-semibold text-ink mb-3">
                收尾日志
              </h2>
              <div className="divide-y divide-rule/50">
                {recentReviews.map((rev) => {
                  const pct =
                    rev.plannedMinutes > 0
                      ? Math.min(
                          100,
                          Math.round(
                            (rev.completedMinutes / rev.plannedMinutes) * 100
                          )
                        )
                      : 0;
                  const mmdd = rev.date.slice(5).replace('-', '.');
                  const tone =
                    pct >= 80 ? 'accent' : pct >= 60 ? 'neutral' : 'amber';

                  return (
                    <div
                      key={rev.date}
                      className="flex flex-wrap sm:flex-nowrap items-center gap-3 py-3 first:pt-1 last:pb-0"
                    >
                      <span className="num text-body-sm font-medium text-ink-3 w-12 shrink-0">
                        {mmdd}
                      </span>
                      <span
                        className={`min-w-0 flex-1 truncate text-body-sm ${
                          rev.note ? 'text-ink' : 'text-ink-3'
                        }`}
                      >
                        {rev.note || '无备注'}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="num text-caption text-ink-3">
                          核心 {rev.coreCompletedCount}/{rev.corePlannedCount}
                          {typeof rev.actualCompletedMinutes === 'number' &&
                            rev.actualCompletedMinutes > 0 &&
                            ` · 实投 ${formatHM(rev.actualCompletedMinutes)}`}
                        </span>
                        <StatusChip tone={tone} className="num">
                          {pct}%
                        </StatusChip>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}
    </PageLayout>
  );
}

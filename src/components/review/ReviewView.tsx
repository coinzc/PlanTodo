import { useMemo, useState } from 'react';
import { UNFINISHED_REASON_LABELS } from '@/types/domain';
import { usePlanStore } from '@/store/usePlanStore';
import {
  formatHM,
  formatMinutes,
  formatShortDate,
  getLocalDateKey,
} from '@/utils/date';
import {
  buildHeatmap,
  computePeriodReport,
  getEstimationBias,
  getEstimationPoints,
  type ReviewRange,
} from '@/utils/metrics';
import { PageLayout } from '@/components/layout/PageLayout';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusChip } from '@/components/shared/StatusChip';
import { CompletionHeatmap } from '@/components/review/CompletionHeatmap';
import { EstimationScatter } from '@/components/review/EstimationScatter';
import { PeriodReportCard } from '@/components/review/PeriodReportCard';

interface ReviewViewProps {
  now: Date;
}

const RANGE_OPTIONS: Array<{ value: ReviewRange; label: string }> = [
  { value: '7d', label: '近 7 天' },
  { value: 'week', label: '本周' },
  { value: 'month', label: '本月' },
];

export function ReviewView({ now }: ReviewViewProps) {
  const todayKey = getLocalDateKey(now);
  const [range, setRange] = useState<ReviewRange>('7d');
  const [highlightedDate, setHighlightedDate] = useState<string | null>(null);

  const tasks = usePlanStore((s) => s.tasks);
  const reviews = usePlanStore((s) => s.reviews);
  const settings = usePlanStore((s) => s.settings);
  const updateSettings = usePlanStore((s) => s.updateSettings);
  const loadDemoData = usePlanStore((s) => s.loadDemoData);
  const pushToast = usePlanStore((s) => s.pushToast);

  const report = useMemo(
    () => computePeriodReport(reviews, tasks, range, todayKey),
    [reviews, tasks, range, todayKey]
  );

  const heatmapCells = useMemo(
    () => buildHeatmap(reviews, tasks, todayKey, 52),
    [reviews, tasks, todayKey]
  );

  const scatterPoints = useMemo(
    () => getEstimationPoints(tasks, range, todayKey),
    [tasks, range, todayKey]
  );

  const biasInfo = useMemo(
    () => getEstimationBias(tasks, todayKey, 14),
    [tasks, todayKey]
  );

  const recentReviews = useMemo(
    () => [...reviews].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14),
    [reviews]
  );

  const maxReasonCount = report.reasonDistribution[0]?.count ?? 1;
  const hasAnyHistory =
    reviews.length > 0 || tasks.some((t) => t.status === 'done');

  return (
    <PageLayout width="wide">
      <PageHeader
        title="复盘洞察"
        subtitle={`${report.bounds.label} · ${report.recordedDays} 天有收尾归档`}
        actions={
          <div
            role="tablist"
            aria-label="复盘统计周期"
            className="inline-flex rounded-[var(--radius-ctl)] bg-sunken p-1 border border-rule/70"
          >
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={range === opt.value}
                onClick={() => setRange(opt.value)}
                className={`h-7 px-3 text-caption font-medium rounded-[5px] transition-all cursor-pointer ${
                  range === opt.value
                    ? 'bg-surface text-ink shadow-card'
                    : 'text-ink-3 hover:text-ink-2'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        }
      />

      {!hasAnyHistory ? (
        <div className="card py-14 px-6 text-center">
          <p className="text-title font-semibold text-ink">还没有收尾记录</p>
          <p className="mt-1.5 text-body-sm text-ink-3">
            完成第一次晚间收尾后，这里会生成周期对比报告、半年完成热力图与估时偏差散点图。
          </p>
          <button
            type="button"
            onClick={() => {
              loadDemoData();
              pushToast('已载入示例计划与历史复盘记录', 'success');
            }}
            className="btn btn-primary mt-5"
          >
            载入示例数据
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Row 1: 4 Period KPI Cards with Period-over-Period Comparison */}
          <PeriodReportCard
            report={report}
            defaultBudgetMinutes={settings.defaultBudgetMinutes}
            onAdoptBudget={(budgetMinutes) => {
              updateSettings({ defaultBudgetMinutes: budgetMinutes });
              pushToast(
                `默认每日预算已更新为 ${formatMinutes(budgetMinutes)}`,
                'success'
              );
            }}
          />

          {/* Row 2: 26-Week Completion Contribution Heatmap */}
          <CompletionHeatmap
            cells={heatmapCells}
            onSelectDate={(dateKey) => setHighlightedDate(dateKey)}
          />

          {/* Row 3: Estimation Scatter Plot + Daily Completion Bars */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            <EstimationScatter
              points={scatterPoints}
              bias={biasInfo.bias}
              biasSamples={biasInfo.samples}
              onSelectTaskDate={(dateKey) => setHighlightedDate(dateKey)}
            />

            {/* Daily Completion Rate Chart Card */}
            <section className="card p-6" aria-label="每日完成率">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <h2 className="text-title font-semibold text-ink">每日完成率</h2>
                <div className="flex flex-wrap items-center gap-3 text-caption text-ink-3">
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
                </div>
              </div>

              <div className="overflow-x-auto">
                <div
                  className="flex items-end gap-1.5 border-b border-rule pb-3"
                  style={{
                    minHeight: '176px',
                    minWidth: report.dailySeries.length > 12 ? '480px' : 'auto',
                  }}
                >
                  {report.dailySeries.map((point) => {
                    const rate = point.completionRate;
                    const compact = report.dailySeries.length > 12;
                    const barWidthClass = compact ? 'w-2.5' : 'w-4 sm:w-5';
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
                          {rate !== null && !compact ? `${rate}%` : ''}
                        </span>
                        <div className="flex h-32 w-full items-end justify-center">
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
                  className="flex items-center gap-1.5 pt-2.5"
                  style={{
                    minWidth: report.dailySeries.length > 12 ? '480px' : 'auto',
                  }}
                >
                  {report.dailySeries.map((point, idx) => {
                    const len = report.dailySeries.length;
                    const showLabel =
                      len <= 10 || idx % 5 === 0 || idx === len - 1;
                    return (
                      <span
                        key={point.date}
                        className="num flex-1 text-center text-caption text-ink-3"
                      >
                        {showLabel ? formatShortDate(point.date) : ''}
                      </span>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>

          {/* Row 4: Unfinished Reasons + Shutdown Log */}
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,360px)_1fr] gap-5 items-start">
            {/* Unfinished Reasons Card */}
            <section className="card p-5" aria-label="未完成原因分布">
              <h2 className="text-title font-semibold text-ink mb-4">
                未完成原因分布
              </h2>
              {report.reasonDistribution.length === 0 ? (
                <p className="py-2 text-body-sm text-ink-3">
                  本周期暂无未完成原因记录。
                </p>
              ) : (
                <div className="space-y-4">
                  {report.reasonDistribution.map((item) => (
                    <div key={item.reason}>
                      <div className="flex items-baseline justify-between gap-3 text-body-sm">
                        <span className="text-ink font-medium">
                          {UNFINISHED_REASON_LABELS[item.reason]}
                        </span>
                        <span className="num text-caption text-ink-3 shrink-0">
                          {item.count} 次 ({item.percent}%)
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
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-title font-semibold text-ink">收尾日志</h2>
                {highlightedDate && (
                  <button
                    type="button"
                    onClick={() => setHighlightedDate(null)}
                    className="num text-caption text-accent hover:underline cursor-pointer"
                  >
                    定位 {highlightedDate.slice(5).replace('-', '.')} · 清除
                  </button>
                )}
              </div>
              {recentReviews.length === 0 ? (
                <p className="py-2 text-body-sm text-ink-3">暂无收尾日志。</p>
              ) : (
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
                    const isHighlighted = highlightedDate === rev.date;

                    return (
                      <div
                        key={rev.date}
                        className={`flex flex-wrap sm:flex-nowrap items-center gap-3 py-3 first:pt-1 last:pb-0 rounded-[5px] transition-colors ${
                          isHighlighted ? 'bg-accent-tint/60 px-2 -mx-2' : ''
                        }`}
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
              )}
            </section>
          </div>
        </div>
      )}
    </PageLayout>
  );
}

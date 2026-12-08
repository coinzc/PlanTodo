import { useState } from 'react';
import { Check, Lightbulb, Sparkles } from 'lucide-react';
import { UNFINISHED_REASON_LABELS } from '@/types/domain';
import { usePlanStore } from '@/store/usePlanStore';
import {
  formatFriendlyDate,
  formatMinutes,
  formatShortDate,
  getLocalDateKey,
} from '@/utils/date';
import { computeReviewInsights } from '@/utils/metrics';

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
  const recentReviews = [...reviews].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);

  const maxReasonCount = insights.topReasons[0]?.count ?? 1;

  return (
    <div className="space-y-6">
      {/* Header & Window Toggle */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
            复盘统计
          </p>
          <h1
            className="font-editorial mt-1 text-2xl sm:text-3xl font-semibold"
            style={{ color: 'var(--ink-primary)' }}
          >
            看见估算偏差，越规划越准
          </h1>
        </div>

        <div
          className="inline-flex rounded-xl border p-1 text-xs"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          {([7, 30] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setWindowDays(days)}
              className="rounded-lg px-3.5 py-1.5 font-medium transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  windowDays === days ? 'var(--accent-primary)' : 'transparent',
                color:
                  windowDays === days ? 'var(--accent-ink)' : 'var(--ink-secondary)',
              }}
            >
              近 {days} 天
            </button>
          ))}
        </div>
      </header>

      {insights.recordedDays === 0 ? (
        <div className="paper-card rounded-2xl p-10 text-center">
          <h2 className="font-editorial text-xl font-semibold" style={{ color: 'var(--ink-primary)' }}>
            还没有晚间收尾记录
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
            完成第一次「晚间收尾」后，这里会自动统计你的计划完成率、每日估算偏差以及高频阻碍原因。
          </p>
          <button
            type="button"
            onClick={() => {
              loadDemoData();
              pushToast('已载入近 5 天示例复盘记录', 'success');
            }}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-ink)',
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            载入示例复盘看看效果
          </button>
        </div>
      ) : (
        <>
          {/* KPI Summary Row */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="paper-card rounded-2xl p-5">
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                平均时长完成率（{insights.recordedDays} 天记录）
              </p>
              <p
                className="font-numeric mt-2 text-3xl font-semibold"
                style={{ color: 'var(--accent-primary)' }}
              >
                {insights.averageCompletionRate}%
              </p>
              <p className="mt-1.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
                日均完成 {formatMinutes(insights.avgCompletedMinutes)} / 规划{' '}
                {formatMinutes(insights.avgPlannedMinutes)}
              </p>
            </div>

            <div className="paper-card rounded-2xl p-5">
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                核心必做达成率
              </p>
              <p
                className="font-numeric mt-2 text-3xl font-semibold"
                style={{ color: 'var(--ink-primary)' }}
              >
                {insights.averageCoreRate}%
              </p>
              <p className="mt-1.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
                盯紧每天最重要的 3 件事
              </p>
            </div>

            <div className="paper-card rounded-2xl p-5">
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                规划估算偏差
              </p>
              <p
                className="font-numeric mt-2 text-3xl font-semibold"
                style={{
                  color:
                    insights.estimationBiasPercent >= 25
                      ? 'var(--signal-warn)'
                      : 'var(--signal-ok)',
                }}
              >
                {insights.estimationBiasPercent > 0
                  ? `+${insights.estimationBiasPercent}%`
                  : `${insights.estimationBiasPercent}%`}
              </p>
              <p className="mt-1.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
                {insights.estimationBiasPercent >= 25
                  ? '规划时长明显偏乐观'
                  : '估算与实际完成较贴合'}
              </p>
            </div>
          </div>

          {/* Recommended Realistic Budget Callout */}
          {insights.recommendedBudgetMinutes !== null && (
            <div
              className="paper-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5"
              style={{
                borderLeft: '3px solid var(--accent-primary)',
              }}
            >
              <div className="flex items-start gap-3">
                <Lightbulb
                  className="mt-0.5 h-5 w-5 shrink-0"
                  style={{ color: 'var(--accent-primary)' }}
                />
                <div className="text-sm leading-relaxed">
                  <p className="font-medium" style={{ color: 'var(--ink-primary)' }}>
                    现实预算建议：参考设为{' '}
                    <span className="font-numeric" style={{ color: 'var(--accent-primary)' }}>
                      {formatMinutes(insights.recommendedBudgetMinutes)}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
                    近 {windowDays} 天你平均每天实际完成{' '}
                    {formatMinutes(insights.avgCompletedMinutes)}，当前默认预算为{' '}
                    {formatMinutes(settings.defaultBudgetMinutes)}。
                  </p>
                </div>
              </div>

              {settings.defaultBudgetMinutes !== insights.recommendedBudgetMinutes && (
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
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  <Check className="h-3.5 w-3.5" />
                  采纳为默认预算
                </button>
              )}
            </div>
          )}

          {/* Completion Trend Bar Chart (Pure SVG) */}
          <section className="paper-card rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                每日计划完成率趋势
              </h2>
              <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                按计划耗时加权
              </span>
            </div>

            <div className="mt-5 overflow-x-auto">
              <div
                className="flex items-end gap-2"
                style={{ minHeight: '160px', minWidth: windowDays === 30 ? '540px' : 'auto' }}
              >
                {insights.dailySeries.map((point) => {
                  const rate = point.completionRate;
                  const heightPct = rate === null ? 8 : Math.max(10, rate);
                  return (
                    <div
                      key={point.date}
                      className="flex flex-1 flex-col items-center gap-2"
                      title={
                        rate === null
                          ? `${point.date}：无收尾记录`
                          : `${point.date}：完成 ${rate}%（${formatMinutes(point.completedMinutes)} / ${formatMinutes(point.plannedMinutes)}）`
                      }
                    >
                      <span
                        className="font-numeric text-[10px]"
                        style={{ color: 'var(--ink-muted)' }}
                      >
                        {rate !== null ? `${rate}%` : ''}
                      </span>
                      <div className="flex h-28 w-full items-end justify-center">
                        <div
                          className="w-full max-w-[32px] rounded-t-lg transition-all"
                          style={{
                            height: `${heightPct}%`,
                            backgroundColor:
                              rate === null
                                ? 'var(--bg-surface-subtle)'
                                : rate >= 80
                                  ? 'var(--accent-primary)'
                                  : rate >= 55
                                    ? 'rgba(47, 93, 80, 0.55)'
                                    : 'var(--signal-warn)',
                          }}
                        />
                      </div>
                      <span
                        className="font-numeric text-[10px]"
                        style={{ color: 'var(--ink-muted)' }}
                      >
                        {windowDays === 7 || Number(point.date.slice(-2)) % 3 === 1
                          ? formatShortDate(point.date)
                          : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Bottom 2-Column: Unfinished Reasons + Recent Logs */}
          <div className="grid gap-6 md:grid-cols-2">
            {/* Reasons Breakdown */}
            <section className="paper-card rounded-2xl p-5">
              <h2 className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                高频未完成原因
              </h2>
              {insights.topReasons.length === 0 ? (
                <p className="mt-4 text-xs" style={{ color: 'var(--ink-muted)' }}>
                  近期复盘中暂无未完成原因标记。
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {insights.topReasons.map((item) => (
                    <div key={item.reason}>
                      <div className="flex items-center justify-between text-xs">
                        <span style={{ color: 'var(--ink-secondary)' }}>
                          {UNFINISHED_REASON_LABELS[item.reason]}
                        </span>
                        <span className="font-numeric" style={{ color: 'var(--ink-muted)' }}>
                          {item.count} 次
                        </span>
                      </div>
                      <div
                        className="mt-1.5 h-2 w-full overflow-hidden rounded-full"
                        style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
                      >
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.round((item.count / maxReasonCount) * 100)}%`,
                            backgroundColor: 'var(--signal-warn)',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Recent Daily Notes */}
            <section className="paper-card rounded-2xl p-5">
              <h2 className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                近期收尾日志
              </h2>
              <div className="mt-4 space-y-3">
                {recentReviews.map((rev) => {
                  const pct =
                    rev.plannedMinutes > 0
                      ? Math.min(
                          100,
                          Math.round((rev.completedMinutes / rev.plannedMinutes) * 100)
                        )
                      : 0;
                  return (
                    <div
                      key={rev.date}
                      className="rounded-xl border p-3"
                      style={{
                        backgroundColor: 'var(--bg-surface-subtle)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium" style={{ color: 'var(--ink-primary)' }}>
                          {formatFriendlyDate(rev.date)}
                        </span>
                        <span className="font-numeric" style={{ color: 'var(--accent-primary)' }}>
                          {pct}% · 核心 {rev.coreCompletedCount}/{rev.corePlannedCount}
                        </span>
                      </div>
                      {rev.note && (
                        <p
                          className="mt-1.5 text-xs leading-relaxed"
                          style={{ color: 'var(--ink-secondary)' }}
                        >
                          “{rev.note}”
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

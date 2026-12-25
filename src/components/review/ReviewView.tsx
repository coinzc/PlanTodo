import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Copy,
  FileDown,
  XCircle,
} from 'lucide-react';
import { UNFINISHED_REASON_LABELS, type Task } from '@/types/domain';
import { sortTasksByOrder, usePlanStore } from '@/store/usePlanStore';
import {
  formatFriendlyDate,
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
import { buildMarkdownPeriodReport } from '@/utils/reportExport';
import { PageLayout } from '@/components/layout/PageLayout';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusChip } from '@/components/shared/StatusChip';
import { CompletionHeatmap } from '@/components/review/CompletionHeatmap';
import { EstimationScatter } from '@/components/review/EstimationScatter';
import { PeriodReportCard } from '@/components/review/PeriodReportCard';

interface ReviewViewProps {
  now: Date;
  initialDateKey?: string | null;
}

const RANGE_OPTIONS: Array<{ value: ReviewRange; label: string }> = [
  { value: '7d', label: '近 7 天' },
  { value: 'week', label: '本周' },
  { value: 'month', label: '本月' },
];

export function ReviewView({ now, initialDateKey }: ReviewViewProps) {
  const todayKey = getLocalDateKey(now);
  const [range, setRange] = useState<ReviewRange>('7d');
  const [highlightedDate, setHighlightedDate] = useState<string | null>(
    initialDateKey ?? null
  );
  const [expandedDates, setExpandedDates] = useState<Record<string, boolean>>(() =>
    initialDateKey ? { [initialDateKey]: true } : {}
  );
  const [showAllLogs, setShowAllLogs] = useState(false);
  const [editingNoteDate, setEditingNoteDate] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState('');
  const logRowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (!initialDateKey) return;
    setHighlightedDate(initialDateKey);
    setExpandedDates((prev) => ({ ...prev, [initialDateKey]: true }));
  }, [initialDateKey]);

  const tasks = usePlanStore((s) => s.tasks);
  const reviews = usePlanStore((s) => s.reviews);
  const settings = usePlanStore((s) => s.settings);
  const updateSettings = usePlanStore((s) => s.updateSettings);
  const updateReviewNote = usePlanStore((s) => s.updateReviewNote);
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

  const allSortedReviews = useMemo(
    () => [...reviews].sort((a, b) => b.date.localeCompare(a.date)),
    [reviews]
  );

  const recentReviews = useMemo(() => {
    if (showAllLogs) return allSortedReviews;
    const base = allSortedReviews.slice(0, 14);
    if (highlightedDate && !base.some((r) => r.date === highlightedDate)) {
      const target = allSortedReviews.find((r) => r.date === highlightedDate);
      if (target) return [...base, target];
    }
    return base;
  }, [allSortedReviews, showAllLogs, highlightedDate]);

  useEffect(() => {
    if (!highlightedDate) return;
    const el = logRowRefs.current[highlightedDate];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [highlightedDate]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks) {
      if (t.bucket !== 'planned' || !t.plannedDate) continue;
      const list = map.get(t.plannedDate) ?? [];
      list.push(t);
      map.set(t.plannedDate, list);
    }
    for (const [k, list] of map.entries()) {
      map.set(
        k,
        sortTasksByOrder(list).sort((a, b) => {
          if (a.tier !== b.tier) return a.tier === 'core' ? -1 : 1;
          return 0;
        })
      );
    }
    return map;
  }, [tasks]);

  const handleSelectDateFromChart = (dateKey: string) => {
    setHighlightedDate(dateKey);
    setExpandedDates((prev) => ({ ...prev, [dateKey]: true }));
  };

  const toggleDateExpanded = (dateKey: string) => {
    setExpandedDates((prev) => ({ ...prev, [dateKey]: !prev[dateKey] }));
  };

  const downloadMarkdownReport = (markdown: string) => {
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `plantodo-review-${report.bounds.startKey}_${report.bounds.endKey}.md`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('已下载 Markdown 复盘报告', 'success');
  };

  const handleExportMarkdown = async () => {
    const md = buildMarkdownPeriodReport(report, tasks, reviews);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(md);
        pushToast('已复制 Markdown 复盘小结到剪贴板', 'success', {
          label: '下载 .md',
          onClick: () => downloadMarkdownReport(md),
        });
        return;
      }
    } catch {
      // Fallback to direct file download if clipboard permission denied
    }
    downloadMarkdownReport(md);
  };

  const highlightedUnreviewedTasks =
    highlightedDate && !reviews.some((r) => r.date === highlightedDate)
      ? (tasksByDate.get(highlightedDate) ?? [])
      : [];

  const maxReasonCount = report.reasonDistribution[0]?.count ?? 1;
  const hasAnyHistory =
    reviews.length > 0 || tasks.some((t) => t.status === 'done');

  return (
    <PageLayout width="wide">
      <PageHeader
        title="复盘统计"
        subtitle={`${report.bounds.label} · ${report.recordedDays} 天有收尾归档`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {hasAnyHistory && (
              <button
                type="button"
                data-testid="export-markdown-report-btn"
                onClick={() => void handleExportMarkdown()}
                title="复制当前周期 Markdown 复盘小结（支持下载 .md）"
                className="btn border border-rule bg-surface text-ink-2 hover:bg-sunken hover:text-ink h-8 px-2.5 text-caption"
              >
                <Copy className="h-3.5 w-3.5 text-accent" />
                <span>导出 Markdown</span>
              </button>
            )}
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
          </div>
        }
      />

      {!hasAnyHistory ? (
        <div className="card py-14 px-6 text-center">
          <p className="text-title font-semibold text-ink">还没有收尾记录</p>
          <p className="mt-1.5 text-body-sm text-ink-3">
            完成第一次晚间收尾后，这里会生成周期对比报告、年度完成热力图与估时偏差散点图。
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

          {/* Row 2: 52-Week Completion Contribution Heatmap */}
          <CompletionHeatmap
            cells={heatmapCells}
            onSelectDate={handleSelectDateFromChart}
          />

          {/* Row 3: Estimation Scatter Plot + Daily Completion Bars */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            <EstimationScatter
              points={scatterPoints}
              bias={biasInfo.bias}
              biasSamples={biasInfo.samples}
              onSelectTaskDate={handleSelectDateFromChart}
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
                <div className="flex items-center gap-2">
                  <h2 className="text-title font-semibold text-ink">收尾日志</h2>
                  <span className="text-caption text-ink-3">点击日期可展开当日任务明细</span>
                </div>
                <div className="flex items-center gap-2">
                  {highlightedDate && (
                    <button
                      type="button"
                      onClick={() => setHighlightedDate(null)}
                      className="num text-caption text-accent hover:underline cursor-pointer"
                    >
                      定位 {highlightedDate.slice(5).replace('-', '.')} · 清除
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      downloadMarkdownReport(
                        buildMarkdownPeriodReport(report, tasks, reviews)
                      )
                    }
                    title="直接下载 .md 周期报告"
                    aria-label="下载 Markdown 文件"
                    className="btn-icon h-7 w-7 text-ink-3 hover:text-accent"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Unclosed / Unreviewed Date Drilldown (e.g. clicking Today or active date on Heatmap) */}
              {highlightedDate && highlightedUnreviewedTasks.length > 0 && (
                <div
                  data-testid="review-unreviewed-ledger"
                  className="mb-3 rounded-[var(--radius-ctl)] bg-accent-tint/55 border border-accent/25 px-3.5 py-2.5"
                >
                  <p className="text-caption font-semibold text-accent mb-1.5">
                    {formatFriendlyDate(highlightedDate)} · 尚未收尾（
                    {highlightedUnreviewedTasks.length} 项任务）
                  </p>
                  <div className="space-y-1">
                    {highlightedUnreviewedTasks.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center gap-2 text-caption text-ink-2"
                      >
                        {t.status === 'done' ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-accent" />
                        ) : t.status === 'dropped' ? (
                          <XCircle className="h-3.5 w-3.5 shrink-0 text-ink-3" />
                        ) : (
                          <Circle className="h-3.5 w-3.5 shrink-0 text-ink-3" />
                        )}
                        <span className="min-w-0 flex-1 truncate">{t.title}</span>
                        <span className="num text-ink-3 shrink-0">
                          预 {formatMinutes(t.estimatedMinutes)}
                          {t.actualMinutes > 0
                            ? ` · 实 ${formatMinutes(t.actualMinutes)}`
                            : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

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
                    const isEditingNote = editingNoteDate === rev.date;
                    const isExpanded = Boolean(expandedDates[rev.date]);
                    const dayTasks = tasksByDate.get(rev.date) ?? [];

                    return (
                      <div
                        key={rev.date}
                        ref={(el) => {
                          logRowRefs.current[rev.date] = el;
                        }}
                        className={`py-3 first:pt-1 last:pb-0 rounded-[5px] transition-colors ${
                          isHighlighted ? 'bg-accent-tint/60 px-2 -mx-2' : ''
                        }`}
                      >
                        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                          <button
                            type="button"
                            data-testid={`review-expand-${rev.date}`}
                            onClick={() => toggleDateExpanded(rev.date)}
                            aria-expanded={isExpanded}
                            title={
                              isExpanded
                                ? '收起当日任务明细'
                                : '展开当日任务明细'
                            }
                            className="inline-flex items-center gap-1 num text-body-sm font-medium text-ink-3 hover:text-accent transition-colors shrink-0 cursor-pointer"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5" />
                            )}
                            <span className="w-11 text-left">{mmdd}</span>
                          </button>
                          {isEditingNote ? (
                            <input
                              type="text"
                              autoFocus
                              value={draftNote}
                              onChange={(e) => setDraftNote(e.target.value)}
                              onBlur={() => {
                                updateReviewNote(rev.date, draftNote);
                                setEditingNoteDate(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  updateReviewNote(rev.date, draftNote);
                                  setEditingNoteDate(null);
                                } else if (e.key === 'Escape') {
                                  setEditingNoteDate(null);
                                }
                              }}
                              placeholder="补写一句话复盘..."
                              className="min-w-0 flex-1 bg-transparent border-b border-accent text-body-sm text-ink outline-none py-0.5"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteDate(rev.date);
                                setDraftNote(rev.note);
                              }}
                              title="点击修改复盘备注"
                              className={`min-w-0 flex-1 truncate text-left text-body-sm hover:text-accent transition-colors cursor-text ${
                                rev.note ? 'text-ink' : 'text-ink-3'
                              }`}
                            >
                              {rev.note || '无备注（点击补写）'}
                            </button>
                          )}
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

                        {/* Expandable Historical Day Task Ledger */}
                        {isExpanded && (
                          <div
                            data-testid={`review-day-ledger-${rev.date}`}
                            className="mt-2.5 ml-5 pl-3 border-l-2 border-rule space-y-1.5"
                          >
                            {dayTasks.length === 0 ? (
                              <p className="text-caption text-ink-3">
                                当日未保留逐条任务快照（仅存汇总统计：完成{' '}
                                <span className="num">
                                  {rev.completedCount}/{rev.plannedCount}
                                </span>{' '}
                                项）。
                              </p>
                            ) : (
                              dayTasks.map((t) => (
                                <div
                                  key={t.id}
                                  className="text-caption space-y-0.5"
                                >
                                  <div className="flex items-center gap-2">
                                    {t.status === 'done' ? (
                                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-accent" />
                                    ) : t.status === 'dropped' ? (
                                      <XCircle className="h-3.5 w-3.5 shrink-0 text-ink-3" />
                                    ) : (
                                      <Circle className="h-3.5 w-3.5 shrink-0 text-ink-3" />
                                    )}
                                    <span
                                      className={`min-w-0 flex-1 truncate ${
                                        t.status === 'dropped'
                                          ? 'line-through text-ink-3'
                                          : 'text-ink'
                                      }`}
                                    >
                                      {t.title}
                                    </span>
                                    {t.tier === 'core' && (
                                      <span className="rounded-[3px] bg-accent-tint text-accent px-1 py-0.5 text-[10px] font-medium shrink-0">
                                        核心
                                      </span>
                                    )}
                                    <span className="num text-ink-3 shrink-0">
                                      预 {formatMinutes(t.estimatedMinutes)}
                                      {t.actualMinutes > 0
                                        ? ` · 实 ${formatMinutes(t.actualMinutes)}`
                                        : ''}
                                    </span>
                                  </div>
                                  {t.notes?.trim() && (
                                    <p className="pl-5 text-[11px] text-ink-3 leading-relaxed">
                                      {t.notes.trim()}
                                    </p>
                                  )}
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {allSortedReviews.length > 14 && (
                <div className="mt-3 pt-2.5 border-t border-rule/50 text-center">
                  <button
                    type="button"
                    onClick={() => setShowAllLogs((prev) => !prev)}
                    className="text-caption font-medium text-accent hover:underline cursor-pointer"
                  >
                    {showAllLogs
                      ? '收起至最近 14 条'
                      : `展开全部 ${allSortedReviews.length} 条历史日志`}
                  </button>
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </PageLayout>
  );
}

import {
  UNFINISHED_REASON_LABELS,
  type DayReview,
  type Task,
} from '@/types/domain';
import { formatHM, formatMinutes, getLocalDateKey } from '@/utils/date';
import type { PeriodReport } from '@/utils/metrics';

function resolveTaskDateKey(task: Task): string | null {
  if (task.plannedDate) return task.plannedDate;
  if (task.completedAt) {
    const parsed = new Date(task.completedAt);
    if (!Number.isNaN(parsed.getTime())) {
      return getLocalDateKey(parsed);
    }
  }
  return null;
}

/**
 * Generates a clean, ready-to-share Markdown summary for the selected review period.
 */
export function buildMarkdownPeriodReport(
  report: PeriodReport,
  tasks: Task[],
  reviews: DayReview[]
): string {
  const { bounds } = report;
  const lines: string[] = [];

  lines.push(`# PlanTodo 复盘小结 · ${bounds.label}`);
  lines.push(`> 统计区间：${bounds.startKey} 至 ${bounds.endKey}`);
  lines.push('');

  // Section 1: KPIs
  lines.push('## 核心指标');
  const compDelta =
    report.completionRateDelta !== null
      ? `（较上期 ${report.completionRateDelta >= 0 ? '+' : ''}${report.completionRateDelta}%）`
      : '';
  const coreDelta =
    report.coreRateDelta !== null
      ? `（较上期 ${report.coreRateDelta >= 0 ? '+' : ''}${report.coreRateDelta}%）`
      : '';
  lines.push(`- **计划完成率**：${report.completionRate}%${compDelta}`);
  lines.push(`- **核心达成率**：${report.coreCompletionRate}%${coreDelta}`);
  lines.push(`- **已收尾归档**：${report.recordedDays} 天`);
  lines.push(
    `- **完成工作量**：预估 ${formatHM(report.totalCompletedMinutes)}${
      report.totalActualMinutes > 0
        ? ` / 实投 ${formatHM(report.totalActualMinutes)}`
        : ''
    }`
  );
  lines.push(
    `- **核心连续达成**：当前 ${report.currentStreakDays} 天 · 历史最佳 ${report.bestStreakDays} 天`
  );
  lines.push('');

  // Section 2: Completed tasks within period
  const doneInPeriod = tasks
    .filter((t) => {
      if (t.status !== 'done') return false;
      const d = resolveTaskDateKey(t);
      return Boolean(d && d >= bounds.startKey && d <= bounds.endKey);
    })
    .sort((a, b) => {
      const da = resolveTaskDateKey(a) ?? '';
      const db = resolveTaskDateKey(b) ?? '';
      if (da !== db) return db.localeCompare(da);
      if (a.tier !== b.tier) return a.tier === 'core' ? -1 : 1;
      return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    });

  const coreDoneTasks = doneInPeriod.filter((t) => t.tier === 'core');
  const optionalDoneTasks = doneInPeriod.filter((t) => t.tier !== 'core');

  lines.push('## 已完成核心事项');
  if (coreDoneTasks.length === 0) {
    lines.push('- 本周期暂无已完成的核心任务记录。');
  } else {
    for (const t of coreDoneTasks) {
      const d = resolveTaskDateKey(t)?.slice(5).replace('-', '.') ?? '';
      const timeStr =
        t.actualMinutes > 0
          ? `预 ${formatMinutes(t.estimatedMinutes)} / 实 ${formatMinutes(t.actualMinutes)}`
          : `预 ${formatMinutes(t.estimatedMinutes)}`;
      lines.push(`- [${d}] **${t.title}**（${timeStr}）`);
      if (t.notes?.trim()) {
        lines.push(`  - 备注：${t.notes.trim().replace(/\s+/g, ' ')}`);
      }
    }
  }
  if (optionalDoneTasks.length > 0) {
    lines.push('');
    lines.push(
      `> 另完成 ${optionalDoneTasks.length} 项备选任务：${optionalDoneTasks
        .slice(0, 8)
        .map((t) => t.title)
        .join('、')}${optionalDoneTasks.length > 8 ? ' 等' : ''}`
    );
  }
  lines.push('');

  // Section 3: Daily Shutdown Notes
  const periodReviews = reviews
    .filter((r) => r.date >= bounds.startKey && r.date <= bounds.endKey)
    .sort((a, b) => b.date.localeCompare(a.date));

  if (periodReviews.length > 0) {
    lines.push('## 每日收尾日志');
    for (const rev of periodReviews) {
      const pct =
        rev.plannedMinutes > 0
          ? Math.min(100, Math.round((rev.completedMinutes / rev.plannedMinutes) * 100))
          : 0;
      const noteText = rev.note.trim() || '（无复盘备注）';
      lines.push(
        `- **${rev.date}** · 完成 ${pct}% · 核心 ${rev.coreCompletedCount}/${rev.corePlannedCount} — ${noteText}`
      );
    }
    lines.push('');
  }

  // Section 4: Unfinished reasons
  if (report.reasonDistribution.length > 0) {
    lines.push('## 未完成归因分布');
    for (const item of report.reasonDistribution) {
      lines.push(
        `- ${UNFINISHED_REASON_LABELS[item.reason]}：${item.count} 次（${item.percent}%）`
      );
    }
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

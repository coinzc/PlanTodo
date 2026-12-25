import { useEffect, useMemo, useState } from 'react';
import { Check, CornerDownRight, X } from 'lucide-react';
import {
  UNFINISHED_REASON_LABELS,
  type ShutdownDecision,
  type UnfinishedReason,
} from '@/types/domain';
import { usePlanStore } from '@/store/usePlanStore';
import {
  addDays,
  formatFriendlyDate,
  formatHM,
  getLocalDateKey,
} from '@/utils/date';
import { Dialog } from '@/components/shared/Dialog';
import { PostponeAdvice } from '@/components/shared/PostponeAdvice';
import { StatusChip } from '@/components/shared/StatusChip';

interface ShutdownModalProps {
  open: boolean;
  dates: string[];
  onClose: () => void;
  onFinished: (wentToToday: boolean) => void;
}

const ALL_REASONS: UnfinishedReason[] = [
  'overestimated',
  'interrupted',
  'too_big',
  'priority_shift',
];

export function ShutdownModal({
  open,
  dates,
  onClose,
  onFinished,
}: ShutdownModalProps) {
  const tasks = usePlanStore((s) => s.tasks);
  const settings = usePlanStore((s) => s.settings);
  const addSubtask = usePlanStore((s) => s.addSubtask);
  const completeMultiDayShutdown = usePlanStore((s) => s.completeMultiDayShutdown);
  const updateSettings = usePlanStore((s) => s.updateSettings);
  const exportJson = usePlanStore((s) => s.exportJson);
  const pushToast = usePlanStore((s) => s.pushToast);

  const todayKey = getLocalDateKey();
  const sortedDates = useMemo(() => [...new Set(dates)].sort(), [dates]);
  const isCatchupPast =
    sortedDates.length > 0 && sortedDates[sortedDates.length - 1] < todayKey;
  const targetDate = isCatchupPast
    ? todayKey
    : addDays(sortedDates[sortedDates.length - 1] ?? todayKey, 1);
  const moveLabel = isCatchupPast ? '今天' : '明天';

  const [step, setStep] = useState<1 | 2>(1);
  const [decisions, setDecisions] = useState<Record<string, ShutdownDecision>>({});
  const [reasons, setReasons] = useState<UnfinishedReason[]>([]);
  const [note, setNote] = useState('');
  const [breakdownDrafts, setBreakdownDrafts] = useState<Record<string, string>>({});

  const dateSet = useMemo(() => new Set(sortedDates), [sortedDates]);

  const dayTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.bucket === 'planned' &&
          t.plannedDate &&
          dateSet.has(t.plannedDate) &&
          t.kind !== 'event' &&
          t.status !== 'dropped'
      ),
    [tasks, dateSet]
  );

  const completedTasks = dayTasks.filter((t) => t.status === 'done');
  const unfinishedTasks = dayTasks.filter((t) => t.status === 'todo');
  const coreTasks = dayTasks.filter((t) => t.tier === 'core');
  const coreCompleted = coreTasks.filter((t) => t.status === 'done');

  const plannedMinutes = dayTasks.reduce((s, t) => s + t.estimatedMinutes, 0);
  const completedMinutes = completedTasks.reduce(
    (s, t) => s + t.estimatedMinutes,
    0
  );
  const totalActualLoggedMinutes = dayTasks.reduce(
    (s, t) => s + Math.max(0, t.actualMinutes),
    0
  );
  const inProgressActualMinutes = unfinishedTasks.reduce(
    (s, t) => s + Math.max(0, t.actualMinutes),
    0
  );

  useEffect(() => {
    if (open) {
      setStep(1);
      setDecisions({});
      setReasons([]);
      setNote('');
      setBreakdownDrafts({});
    }
  }, [open, sortedDates]);

  const allDecided = unfinishedTasks.every((t) => Boolean(decisions[t.id]));

  const toggleReason = (reason: UnfinishedReason) => {
    setReasons((prev) =>
      prev.includes(reason)
        ? prev.filter((r) => r !== reason)
        : [...prev, reason]
    );
  };

  const handleSetDecision = (taskId: string, decision: ShutdownDecision) => {
    setDecisions((prev) => ({ ...prev, [taskId]: decision }));
  };

  const handleQuickBreakdown = (taskId: string) => {
    const text = (breakdownDrafts[taskId] ?? '').trim();
    if (!text) return;
    addSubtask(taskId, text);
    setBreakdownDrafts((prev) => ({ ...prev, [taskId]: '' }));
    pushToast('已拆出第一步子任务', 'info');
  };

  const handleSubmit = async () => {
    completeMultiDayShutdown({
      dates: sortedDates,
      targetDate,
      decisions,
      reasons,
      note,
    });

    // Silent local-folder auto-backup in Electron desktop mode if configured
    if (settings.autoBackupDir && window.planDesktop?.writeAutoBackup) {
      const json = exportJson();
      const backupRes = await window.planDesktop.writeAutoBackup(
        settings.autoBackupDir,
        json,
        sortedDates[sortedDates.length - 1] ?? todayKey
      );
      if (backupRes.ok) {
        try {
          const parsed = JSON.parse(json) as { exportedAt?: string };
          if (parsed.exportedAt) {
            updateSettings({ lastSyncExportedAt: parsed.exportedAt });
          }
        } catch {
          // ignore
        }
      } else {
        pushToast(`自动备份失败：${backupRes.error ?? '请检查目录权限'}`, 'warn');
      }
    }

    const movedCount = Object.values(decisions).filter(
      (d) => d === 'move_tomorrow'
    ).length;
    pushToast(
      movedCount > 0
        ? `收尾完成，${movedCount} 项已移入${moveLabel}并计入预算。`
        : `收尾完成，轻装进入${moveLabel}！`,
      'success'
    );
    onFinished(isCatchupPast);
  };

  const primaryDate = sortedDates[sortedDates.length - 1] ?? todayKey;
  const dateShort = primaryDate.slice(5).replace('-', '.');
  const weekday = formatFriendlyDate(primaryDate).split(' · ')[1] ?? '';

  const decisionOptions: Array<{ value: ShutdownDecision; label: string }> = [
    { value: 'move_tomorrow', label: moveLabel },
    { value: 'to_inbox', label: '收集箱' },
    { value: 'drop', label: '放弃' },
  ];

  return (
    <Dialog open={open} onClose={onClose} labelledBy="shutdown-title" width={560}>
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="num text-caption text-ink-3">
            {sortedDates.length > 1
              ? `合并收尾（${sortedDates.length} 天）· ${step}/2`
              : `晚间收尾 · ${step}/2`}
          </p>
          <h2 id="shutdown-title" className="mt-1 flex items-baseline gap-2.5">
            <span className="num text-display font-medium text-ink">
              {sortedDates.length > 1
                ? `${sortedDates[0].slice(5).replace('-', '.')} – ${dateShort}`
                : dateShort}
            </span>
            {sortedDates.length === 1 && (
              <span className="text-body-sm text-ink-2">{weekday}</span>
            )}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="关闭收尾弹窗"
          className="btn-icon"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Empty Day Guard (0 tasks planned) */}
      {dayTasks.length === 0 ? (
        <div className="mt-5">
          <div className="rounded-[var(--radius-card)] bg-sunken px-5 py-6 text-center">
            <p className="text-body font-medium text-ink">
              这一天还没有排入任何计划条目
            </p>
            <p className="mt-1.5 text-caption text-ink-3 leading-relaxed">
              无需空日收尾。你可以先记录今天的 1–3 件核心事，或者直接去规划明天。
            </p>
          </div>
          <div className="mt-5 flex items-center justify-end gap-2">
            <button type="button" onClick={onClose} className="btn btn-ghost">
              回到当前页
            </button>
            <button
              type="button"
              onClick={() => onFinished(false)}
              className="btn btn-primary"
            >
              去规划明天 →
            </button>
          </div>
        </div>
      ) : (
        <>
      {/* Step 1: Daily Recap */}
      {step === 1 && (
        <div>
          <div className="grid grid-cols-3 gap-3 rounded-[var(--radius-card)] bg-sunken p-4 mt-5">
            <div>
              <p className="text-caption text-ink-3">完成</p>
              <p className="num mt-1.5 text-display font-medium text-ink">
                {completedTasks.length}
                <span className="text-body-sm font-normal text-ink-3">
                  /{dayTasks.length}
                </span>
              </p>
            </div>
            <div>
              <p className="text-caption text-ink-3">核心</p>
              <p className="num mt-1.5 text-display font-medium text-ink">
                {coreCompleted.length}
                <span className="text-body-sm font-normal text-ink-3">
                  /{coreTasks.length}
                </span>
              </p>
            </div>
            <div>
              <p className="text-caption text-ink-3">已完成预估</p>
              <p className="num mt-1.5 text-display font-medium text-ink">
                {formatHM(completedMinutes)}
                <span className="text-body-sm font-normal text-ink-3">
                  /{formatHM(plannedMinutes)}
                </span>
              </p>
              {totalActualLoggedMinutes > 0 && (
                <p className="num mt-1 text-[11px] text-ink-3">
                  实投 {formatHM(totalActualLoggedMinutes)}
                  {inProgressActualMinutes > 0 && `（含进行中 ${formatHM(inProgressActualMinutes)}）`}
                </p>
              )}
            </div>
          </div>

          {completedTasks.length > 0 && (
            <div className="mt-5">
              <p className="mb-2 text-caption font-medium text-ink-3">已完成</p>
              <ul className="divide-y divide-rule/50">
                {completedTasks.map((t) => (
                  <li
                    key={t.id}
                    className="flex items-center gap-2.5 py-2.5 text-body"
                  >
                    <Check className="h-4 w-4 shrink-0 text-accent" />
                    <span className="flex-1 truncate text-ink-2">{t.title}</span>
                    <span className="num text-caption text-ink-3 shrink-0">
                      {formatHM(t.estimatedMinutes)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-6 flex items-center justify-between gap-3">
            <p className="text-caption text-ink-3">
              {unfinishedTasks.length > 0
                ? `还有 ${unfinishedTasks.length} 项未完成，下一步请逐条表决去向。`
                : '所有条目都已完成。'}
            </p>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="btn btn-primary shrink-0"
            >
              {unfinishedTasks.length > 0 ? '处理未完成 →' : '写一句复盘 →'}
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Deliberate Triage + Anti-Procrastination 3x Breakdown Nudge */}
      {step === 2 && (
        <div className="mt-5 space-y-5">
          {unfinishedTasks.length > 0 ? (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <p className="text-caption text-ink-3">
                  为每条未完成项选择去向（不自动顺延）：
                </p>
                {unfinishedTasks.length >= 2 && (
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setDecisions((prev) => {
                          const next = { ...prev };
                          for (const t of unfinishedTasks) {
                            if (!next[t.id]) next[t.id] = 'to_inbox';
                          }
                          return next;
                        });
                      }}
                      className="rounded px-2 py-0.5 bg-sunken text-ink-2 hover:text-ink cursor-pointer"
                    >
                      未表决 → 收集箱
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDecisions((prev) => {
                          const next = { ...prev };
                          for (const t of unfinishedTasks) {
                            if (!next[t.id]) next[t.id] = 'move_tomorrow';
                          }
                          return next;
                        });
                      }}
                      className="rounded px-2 py-0.5 bg-accent-tint text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
                    >
                      未表决 → {moveLabel}
                    </button>
                  </div>
                )}
              </div>
              <div className="divide-y divide-rule/60">
                {unfinishedTasks.map((task) => {
                  const selected = decisions[task.id];
                  const willBeThirdOrMore =
                    selected === 'move_tomorrow' && task.postponedCount >= 2;

                  return (
                    <div key={task.id} className="py-3.5 first:pt-1">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-body font-medium text-ink truncate">
                          {task.title}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          {task.postponedCount >= 2 && (
                            <StatusChip tone="amber">
                              已顺延 {task.postponedCount} 次
                            </StatusChip>
                          )}
                          <span className="num text-caption text-ink-3">
                            {sortedDates.length > 1 && task.plannedDate
                              ? `${task.plannedDate.slice(5).replace('-', '.')} · `
                              : ''}
                            {formatHM(task.estimatedMinutes)}
                            {task.postponedCount === 1 && ' · 顺延 1 次'}
                          </span>
                        </div>
                      </div>

                      <div className="mt-2.5 inline-flex rounded-[var(--radius-ctl)] bg-sunken p-1 border border-rule/70">
                        {decisionOptions.map((opt) => {
                          const active = selected === opt.value;
                          const activeClass =
                            opt.value === 'move_tomorrow'
                              ? 'bg-accent text-on-accent shadow-card'
                              : opt.value === 'drop'
                                ? 'bg-danger text-white shadow-card'
                                : 'bg-ink text-canvas shadow-card';
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => handleSetDecision(task.id, opt.value)}
                              className={`h-7 px-3 text-caption font-medium rounded-[5px] transition-all cursor-pointer ${
                                active
                                  ? activeClass
                                  : 'text-ink-2 hover:text-ink'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>

                      {/* Smart Postpone Advice for tasks already postponed >= 3 times */}
                      {task.postponedCount >= 3 && (
                        <PostponeAdvice
                          task={task}
                          onChooseInbox={() => handleSetDecision(task.id, 'to_inbox')}
                          onChooseDrop={() => handleSetDecision(task.id, 'drop')}
                        />
                      )}

                      {/* Anti-procrastination nudge when rolling over for the 3rd time (postponedCount === 2) */}
                      {willBeThirdOrMore && task.postponedCount === 2 && (
                        <div className="mt-3 rounded-[var(--radius-ctl)] bg-amber-tint px-3.5 py-3">
                          <p className="text-caption text-amber leading-relaxed">
                            这将是第{' '}
                            <span className="num font-semibold">
                              {task.postponedCount + 1}
                            </span>{' '}
                            次顺延 — 拆出一个 0:15 就能启动的第一小步，或干脆点「放弃」？
                          </p>
                          <div className="mt-2 flex items-center gap-2">
                            <CornerDownRight className="h-3.5 w-3.5 text-amber shrink-0" />
                            <input
                              type="text"
                              value={breakdownDrafts[task.id] ?? ''}
                              onChange={(e) =>
                                setBreakdownDrafts((prev) => ({
                                  ...prev,
                                  [task.id]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleQuickBreakdown(task.id);
                                }
                              }}
                              placeholder="写下最小第一步（回车存入子步骤）"
                              className="flex-1 bg-transparent border-b border-amber/40 py-0.5 text-caption text-ink placeholder:text-ink-3 outline-none focus:border-amber"
                            />
                            <button
                              type="button"
                              onClick={() => handleQuickBreakdown(task.id)}
                              disabled={!(breakdownDrafts[task.id] ?? '').trim()}
                              className="text-caption font-medium text-amber hover:underline cursor-pointer disabled:opacity-40"
                            >
                              拆入步骤
                            </button>
                          </div>
                          {task.subtasks.length > 0 && (
                            <p className="num mt-1.5 text-caption text-ink-3">
                              当前已有 {task.subtasks.length} 个子步骤
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="rounded-[var(--radius-ctl)] bg-accent-tint px-4 py-3 text-body-sm text-accent font-medium">
              没有未完成遗留项，已全部清零。
            </div>
          )}

          {unfinishedTasks.length > 0 && (
            <div>
              <p className="text-caption text-ink-3 mb-2">未完成原因（可选）</p>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {ALL_REASONS.map((reason) => {
                  const active = reasons.includes(reason);
                  return (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => toggleReason(reason)}
                      className="inline-flex items-center gap-2 text-body-sm text-ink-2 hover:text-ink cursor-pointer"
                    >
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded-[4px] border transition-colors ${
                          active
                            ? 'bg-accent border-accent text-on-accent'
                            : 'border-rule-strong bg-transparent'
                        }`}
                      >
                        {active && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                      </span>
                      <span>{UNFINISHED_REASON_LABELS[reason]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="shutdown-note"
              className="block text-caption text-ink-3 mb-1.5"
            >
              一句话复盘（可选）
            </label>
            <input
              id="shutdown-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例如：下午临时开了会，明天留出 1 小时缓冲。"
              className="field"
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="btn btn-ghost"
            >
              上一步
            </button>

            <button
              type="button"
              disabled={!allDecided}
              onClick={() => void handleSubmit()}
              className="btn btn-primary"
            >
              {isCatchupPast ? '保存并回到今天 →' : '保存并规划明天 →'}
            </button>
          </div>
        </div>
      )}
        </>
      )}
    </Dialog>
  );
}

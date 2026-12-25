import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  FileText,
  History,
  Inbox,
  Moon,
  Search,
  Settings,
  Sparkles,
  Sun,
  SunMedium,
  Sunset,
  X,
  XCircle,
} from 'lucide-react';
import type { DayReview, NavTab, Task } from '@/types/domain';
import { usePlanStore } from '@/store/usePlanStore';
import {
  formatMinutes,
  getLocalDateKey,
  getTomorrowDateKey,
} from '@/utils/date';
import { Dialog } from '@/components/shared/Dialog';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigateTab: (tab: NavTab) => void;
  onJumpToFutureDate: (dateKey: string) => void;
  onJumpToReviewDate: (dateKey: string) => void;
  onOpenQuickCapture: () => void;
  onOpenShutdown: () => void;
  onOpenClock: () => void;
}

type PaletteEntry =
  | {
      kind: 'task';
      id: string;
      task: Task;
      matchSnippet?: string;
    }
  | {
      kind: 'review';
      id: string;
      review: DayReview;
    }
  | {
      kind: 'command';
      id: string;
      label: string;
      hint?: string;
      shortcut?: string;
      keywords: string;
      icon: typeof Sparkles;
      run: () => void;
    };

export function CommandPalette({
  open,
  onClose,
  onNavigateTab,
  onJumpToFutureDate,
  onJumpToReviewDate,
  onOpenQuickCapture,
  onOpenShutdown,
  onOpenClock,
}: CommandPaletteProps) {
  const tasks = usePlanStore((s) => s.tasks);
  const reviews = usePlanStore((s) => s.reviews);
  const theme = usePlanStore((s) => s.settings.theme);
  const updateSettings = usePlanStore((s) => s.updateSettings);
  const setActiveTask = usePlanStore((s) => s.setActiveTask);
  const createManualSnapshot = usePlanStore((s) => s.createManualSnapshot);
  const pushToast = usePlanStore((s) => s.pushToast);

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const todayKey = getLocalDateKey();
  const tomorrowKey = getTomorrowDateKey();

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const commands = useMemo<Extract<PaletteEntry, { kind: 'command' }>[]>(() => {
    const isDark = theme === 'dark';
    return [
      {
        kind: 'command',
        id: 'cmd-quick-capture',
        label: '闪念速记',
        hint: '支持 45m @14:00 !core 语法',
        shortcut: 'Q',
        keywords: '闪念 速记 添加 新建 quick capture add',
        icon: Sparkles,
        run: () => {
          onClose();
          onOpenQuickCapture();
        },
      },
      {
        kind: 'command',
        id: 'cmd-shutdown',
        label: '开始晚间收尾',
        hint: '盘点今日完成情况并归档',
        keywords: '晚间 收尾 总结 shutdown closeout',
        icon: Sunset,
        run: () => {
          onClose();
          onOpenShutdown();
        },
      },
      {
        kind: 'command',
        id: 'cmd-clock',
        label: '打开全屏专注时钟',
        hint: '数字 / 翻页 / 番茄 / 秒表',
        shortcut: 'C',
        keywords: '时钟 专注 番茄 clock timer focus',
        icon: Clock,
        run: () => {
          onClose();
          onOpenClock();
        },
      },
      {
        kind: 'command',
        id: 'cmd-tab-today',
        label: '前往「今日执行」',
        shortcut: '1',
        keywords: '今日 执行 今天 today',
        icon: SunMedium,
        run: () => {
          onClose();
          onNavigateTab('today');
        },
      },
      {
        kind: 'command',
        id: 'cmd-tab-tomorrow',
        label: '前往「规划明天 · 近 7 日」',
        shortcut: '2',
        keywords: '规划 明天 未来 7日 tomorrow plan',
        icon: CalendarClock,
        run: () => {
          onClose();
          onNavigateTab('tomorrow');
        },
      },
      {
        kind: 'command',
        id: 'cmd-tab-inbox',
        label: '前往「收集箱」',
        shortcut: '3',
        keywords: '收集箱 待整理 inbox',
        icon: Inbox,
        run: () => {
          onClose();
          onNavigateTab('inbox');
        },
      },
      {
        kind: 'command',
        id: 'cmd-tab-review',
        label: '前往「复盘统计」',
        shortcut: '4',
        keywords: '复盘 统计 热力图 周报 review report',
        icon: BarChart3,
        run: () => {
          onClose();
          onNavigateTab('review');
        },
      },
      {
        kind: 'command',
        id: 'cmd-tab-settings',
        label: '前往「设置」',
        shortcut: '5',
        keywords: '设置 偏好 备份 settings',
        icon: Settings,
        run: () => {
          onClose();
          onNavigateTab('settings');
        },
      },
      {
        kind: 'command',
        id: 'cmd-toggle-theme',
        label: isDark ? '切换至宣纸浅色主题' : '切换至松烟深色主题',
        keywords: '深色 浅色 主题 夜间 theme dark light',
        icon: isDark ? Sun : Moon,
        run: () => {
          updateSettings({ theme: isDark ? 'light' : 'dark' });
          onClose();
        },
      },
      {
        kind: 'command',
        id: 'cmd-snapshot',
        label: '立即保存本地数据快照',
        hint: '保存至本地安全回滚环',
        keywords: '快照 备份 保存 snapshot backup',
        icon: History,
        run: () => {
          void createManualSnapshot().then(() => {
            pushToast('已保存当前计划快照', 'success');
          });
          onClose();
        },
      },
    ];
  }, [
    theme,
    onClose,
    onOpenQuickCapture,
    onOpenShutdown,
    onOpenClock,
    onNavigateTab,
    updateSettings,
    createManualSnapshot,
    pushToast,
  ]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const recentDone = tasks
        .filter((t) => t.status === 'done')
        .sort((a, b) =>
          (b.plannedDate ?? b.completedAt ?? '').localeCompare(
            a.plannedDate ?? a.completedAt ?? ''
          )
        )
        .slice(0, 4)
        .map<PaletteEntry>((task) => ({
          kind: 'task',
          id: `task-${task.id}`,
          task,
        }));
      return [...commands.slice(0, 6), ...recentDone];
    }

    const matchedTasks: Array<{ score: number; entry: PaletteEntry }> = [];
    for (const task of tasks) {
      const titleLower = task.title.toLowerCase();
      const notesLower = (task.notes ?? '').toLowerCase();
      const matchedSub = task.subtasks.find((s) =>
        s.title.toLowerCase().includes(q)
      );
      const dateMatch = (task.plannedDate ?? '').includes(q);

      if (
        titleLower.includes(q) ||
        notesLower.includes(q) ||
        matchedSub ||
        dateMatch
      ) {
        let score = 0;
        if (titleLower.startsWith(q)) score += 40;
        else if (titleLower.includes(q)) score += 25;
        if (notesLower.includes(q)) score += 15;
        if (matchedSub) score += 12;
        if (task.tier === 'core') score += 4;
        if (task.plannedDate === todayKey) score += 6;

        let matchSnippet: string | undefined;
        if (notesLower.includes(q) && task.notes) {
          matchSnippet = `备注：${task.notes.trim()}`;
        } else if (matchedSub) {
          matchSnippet = `步骤：${matchedSub.title}`;
        }

        matchedTasks.push({
          score,
          entry: {
            kind: 'task',
            id: `task-${task.id}`,
            task,
            matchSnippet,
          },
        });
      }
    }

    matchedTasks.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const da =
        a.entry.kind === 'task'
          ? (a.entry.task.plannedDate ?? a.entry.task.createdAt)
          : '';
      const db =
        b.entry.kind === 'task'
          ? (b.entry.task.plannedDate ?? b.entry.task.createdAt)
          : '';
      return db.localeCompare(da);
    });

    const matchedReviews: PaletteEntry[] = reviews
      .filter(
        (r) =>
          r.note.toLowerCase().includes(q) ||
          r.date.includes(q) ||
          r.date.slice(5).replace('-', '.').includes(q)
      )
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 6)
      .map((review) => ({
        kind: 'review',
        id: `review-${review.date}`,
        review,
      }));

    const matchedCommands: PaletteEntry[] = commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        (c.hint?.toLowerCase().includes(q) ?? false) ||
        c.keywords.toLowerCase().includes(q)
    );

    return [
      ...matchedTasks.slice(0, 12).map((m) => m.entry),
      ...matchedReviews,
      ...matchedCommands,
    ];
  }, [query, tasks, reviews, commands, todayKey]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const activateEntry = (entry: PaletteEntry) => {
    if (entry.kind === 'command') {
      entry.run();
      return;
    }
    if (entry.kind === 'review') {
      onClose();
      onJumpToReviewDate(entry.review.date);
      return;
    }
    const { task } = entry;
    onClose();
    if (task.bucket === 'inbox') {
      onNavigateTab('inbox');
      return;
    }
    if (task.plannedDate === todayKey) {
      if (task.status === 'todo') {
        setActiveTask(todayKey, task.id);
      }
      onNavigateTab('today');
      return;
    }
    if (task.plannedDate && task.plannedDate > todayKey) {
      onJumpToFutureDate(task.plannedDate);
      return;
    }
    if (task.plannedDate && task.plannedDate < todayKey) {
      onJumpToReviewDate(task.plannedDate);
      return;
    }
    onNavigateTab('today');
  };

  const selectedEntry = entries[selectedIndex] ?? null;

  const formatTaskDateBadge = (task: Task): string => {
    if (task.bucket === 'inbox') return '收集箱';
    if (task.plannedDate === todayKey) return '今天';
    if (task.plannedDate === tomorrowKey) return '明天';
    return task.plannedDate ?? '未排期';
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      labelledBy="command-palette-title"
      width={580}
    >
      <div data-testid="command-palette" className="-m-1">
        <h2 id="command-palette-title" className="sr-only">
          全局搜索与快捷指令
        </h2>

        {/* Search Input Header */}
        <div className="flex items-center gap-2.5 pb-3 border-b border-rule/80">
          <Search className="h-4 w-4 text-accent shrink-0" />
          <input
            ref={inputRef}
            type="text"
            data-testid="command-palette-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((prev) =>
                  entries.length === 0 ? 0 : (prev + 1) % entries.length
                );
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((prev) =>
                  entries.length === 0
                    ? 0
                    : (prev - 1 + entries.length) % entries.length
                );
              } else if (e.key === 'Enter' && selectedEntry) {
                e.preventDefault();
                activateEntry(selectedEntry);
              }
            }}
            placeholder="搜索历史任务、备注、复盘日志，或输入指令..."
            className="flex-1 bg-transparent text-body text-ink placeholder:text-ink-3 outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="清空搜索词"
              className="btn-icon h-6 w-6 text-ink-3"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <kbd className="num hidden sm:inline-block rounded-[4px] bg-sunken border border-rule px-1.5 py-0.5 text-[11px] text-ink-3">
            Esc
          </kbd>
        </div>

        {/* Results List */}
        <div className="mt-2 max-h-[340px] overflow-y-auto space-y-0.5 pr-0.5">
          {entries.length === 0 ? (
            <div className="py-10 text-center text-body-sm text-ink-3">
              没有找到与「{query}」相关的任务、复盘或指令
            </div>
          ) : (
            entries.map((entry, idx) => {
              const isSelected = idx === selectedIndex;
              if (entry.kind === 'command') {
                const Icon = entry.icon;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => activateEntry(entry)}
                    className={`w-full flex items-center gap-2.5 rounded-[var(--radius-ctl)] px-3 py-2 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-accent-tint/70 text-ink'
                        : 'text-ink-2 hover:bg-sunken'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isSelected ? 'text-accent' : 'text-ink-3'
                      }`}
                    />
                    <span className="min-w-0 flex-1 truncate text-body-sm font-medium">
                      {entry.label}
                    </span>
                    {entry.hint && (
                      <span className="hidden sm:inline text-caption text-ink-3 truncate max-w-[200px]">
                        {entry.hint}
                      </span>
                    )}
                    {entry.shortcut && (
                      <kbd className="num rounded-[4px] bg-surface border border-rule/80 px-1.5 py-0.5 text-[11px] text-ink-3 shrink-0">
                        {entry.shortcut}
                      </kbd>
                    )}
                  </button>
                );
              }

              if (entry.kind === 'review') {
                const rev = entry.review;
                const pct =
                  rev.plannedMinutes > 0
                    ? Math.min(
                        100,
                        Math.round(
                          (rev.completedMinutes / rev.plannedMinutes) * 100
                        )
                      )
                    : 0;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    data-testid="palette-review-item"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => activateEntry(entry)}
                    className={`w-full flex items-start gap-2.5 rounded-[var(--radius-ctl)] px-3 py-2 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-accent-tint/70 text-ink'
                        : 'text-ink-2 hover:bg-sunken'
                    }`}
                  >
                    <FileText className="h-4 w-4 mt-0.5 shrink-0 text-accent" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="num text-caption font-semibold text-ink">
                          复盘 {rev.date}
                        </span>
                        <span className="num text-[11px] text-ink-3">
                          完成 {pct}% · 核心 {rev.coreCompletedCount}/
                          {rev.corePlannedCount}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-body-sm text-ink-2">
                        {rev.note || '无复盘备注'}
                      </p>
                    </div>
                  </button>
                );
              }

              const { task, matchSnippet } = entry;
              return (
                <button
                  key={entry.id}
                  type="button"
                  data-testid="palette-task-item"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => activateEntry(entry)}
                  className={`w-full flex items-start gap-2.5 rounded-[var(--radius-ctl)] px-3 py-2 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-accent-tint/70 text-ink'
                      : 'text-ink-2 hover:bg-sunken'
                  }`}
                >
                  {task.status === 'done' ? (
                    <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-accent" />
                  ) : task.status === 'dropped' ? (
                    <XCircle className="h-4 w-4 mt-0.5 shrink-0 text-ink-3" />
                  ) : (
                    <Circle className="h-4 w-4 mt-0.5 shrink-0 text-ink-3" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`min-w-0 flex-1 truncate text-body-sm font-medium ${
                          task.status === 'dropped'
                            ? 'line-through text-ink-3'
                            : 'text-ink'
                        }`}
                      >
                        {task.title}
                      </span>
                      <span className="num shrink-0 rounded-[4px] bg-sunken px-1.5 py-0.5 text-[11px] text-ink-3">
                        {formatTaskDateBadge(task)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-3">
                      <span className="num">
                        预 {formatMinutes(task.estimatedMinutes)}
                        {task.actualMinutes > 0
                          ? ` · 实 ${formatMinutes(task.actualMinutes)}`
                          : ''}
                      </span>
                      {task.tier === 'core' && (
                        <span className="text-accent font-medium">核心</span>
                      )}
                      {matchSnippet && (
                        <span className="truncate max-w-[300px] text-ink-2">
                          {matchSnippet}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Selected Task Rich Preview (Notes & Subtasks) */}
        {selectedEntry?.kind === 'task' &&
          (selectedEntry.task.notes?.trim() ||
            selectedEntry.task.subtasks.length > 0) && (
            <div
              data-testid="palette-task-preview"
              className="mt-2.5 rounded-[var(--radius-ctl)] bg-sunken/80 border border-rule/70 px-3 py-2 text-caption text-ink-2 space-y-1"
            >
              {selectedEntry.task.notes?.trim() && (
                <p className="whitespace-pre-wrap leading-relaxed">
                  <span className="text-ink-3 font-medium">备注：</span>
                  {selectedEntry.task.notes.trim()}
                </p>
              )}
              {selectedEntry.task.subtasks.length > 0 && (
                <p className="text-ink-3">
                  步骤：
                  {selectedEntry.task.subtasks
                    .map((s) => `${s.done ? '✓' : '○'} ${s.title}`)
                    .join(' · ')}
                </p>
              )}
            </div>
          )}

        {/* Footer Hints */}
        <div className="mt-3 pt-2.5 border-t border-rule/60 flex items-center justify-between text-[11px] text-ink-3">
          <span>↑↓ 选择 · Enter 跳转查看详情</span>
          <span className="num">
            共索引 {tasks.length} 条任务 · {reviews.length} 条复盘
          </span>
        </div>
      </div>
    </Dialog>
  );
}

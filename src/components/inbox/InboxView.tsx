import { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarDays,
  Check,
  Clock,
  GripVertical,
  ListTree,
  Pencil,
  Plus,
  Search,
  Star,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import type { Task } from '@/types/domain';
import { sortTasksByOrder, usePlanStore } from '@/store/usePlanStore';
import {
  addDays,
  formatFriendlyDate,
  formatHM,
  getLocalDateKey,
  getTomorrowDateKey,
} from '@/utils/date';
import {
  parseQuickTaskInput,
  type QuickParseTokenKind,
} from '@/utils/quickParse';
import { PageLayout } from '@/components/layout/PageLayout';
import { PageHeader } from '@/components/shared/PageHeader';
import { DurationPicker } from '@/components/shared/DurationPicker';

interface InboxViewProps {
  now: Date;
}

function formatAgeLabel(createdAt: string, now: Date): string | null {
  const created = new Date(createdAt);
  if (Number.isNaN(created.getTime())) return null;
  const diffDays = Math.floor((now.getTime() - created.getTime()) / (24 * 3600 * 1000));
  if (diffDays <= 0) return null;
  if (diffDays === 1) return '昨天';
  return `${diffDays} 天前`;
}

function InboxRow({
  task,
  todayKey,
  tomorrowKey,
  now,
}: {
  task: Task;
  todayKey: string;
  tomorrowKey: string;
  now: Date;
}) {
  const updateTask = usePlanStore((s) => s.updateTask);
  const moveTaskToDate = usePlanStore((s) => s.moveTaskToDate);
  const reorderTask = usePlanStore((s) => s.reorderTask);
  const toggleTaskDone = usePlanStore((s) => s.toggleTaskDone);
  const deleteTask = usePlanStore((s) => s.deleteTask);
  const addSubtask = usePlanStore((s) => s.addSubtask);
  const toggleSubtask = usePlanStore((s) => s.toggleSubtask);
  const deleteSubtask = usePlanStore((s) => s.deleteSubtask);
  const pushToast = usePlanStore((s) => s.pushToast);

  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(task.title);
  const [editingDuration, setEditingDuration] = useState(false);
  const [pickingFutureDate, setPickingFutureDate] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [newSubtask, setNewSubtask] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const commitTitle = () => {
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== task.title) {
      updateTask(task.id, { title: trimmed });
    } else {
      setDraftTitle(task.title);
    }
    setEditingTitle(false);
  };

  const handleAddSubtask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubtask.trim()) return;
    addSubtask(task.id, newSubtask.trim());
    setNewSubtask('');
  };

  const handleScheduleTomorrowCore = () => {
    const res = moveTaskToDate(task.id, tomorrowKey, 'core');
    if (!res.ok && res.reason === 'CORE_LIMIT_REACHED') {
      moveTaskToDate(task.id, tomorrowKey, 'optional');
      pushToast(`明日核心已满 3 件，已将「${task.title}」排入明日备选`, 'warn');
    } else {
      pushToast(`已将「${task.title}」排入明日核心`, 'success');
    }
  };

  const subDone = task.subtasks.filter((s) => s.done).length;
  const subTotal = task.subtasks.length;
  const ageLabel = formatAgeLabel(task.createdAt, now);

  return (
    <div
      draggable={!editingTitle}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', task.id);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (!dragOver) setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const sourceId = e.dataTransfer.getData('text/plain');
        if (sourceId && sourceId !== task.id) {
          reorderTask(sourceId, task.id, 'optional');
        }
      }}
      onDragEnd={() => setDragOver(false)}
      className={`group relative min-h-[44px] py-2.5 px-2.5 -mx-2.5 rounded-[var(--radius-ctl)] border-b border-rule/50 hover:bg-sunken/70 transition-colors ${
        dragOver ? 'border-t-2 border-t-accent bg-sunken' : ''
      }`}
    >
      {/* Drag Handle */}
      <span
        aria-hidden
        title="拖拽排序"
        className="hidden sm:flex absolute -left-5 top-3.5 text-ink-3/60 opacity-0 group-hover:opacity-100 transition-opacity cursor-grab active:cursor-grabbing"
      >
        <GripVertical className="h-3.5 w-3.5" />
      </span>

      <div className="flex items-center gap-3 text-body">
        <button
          type="button"
          onClick={() => toggleTaskDone(task.id)}
          title="直接标为已完成"
          aria-label="直接标为已完成"
          className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border-[1.5px] border-rule-strong bg-transparent hover:border-accent transition-colors cursor-pointer"
        />

        {editingTitle ? (
          <input
            type="text"
            autoFocus
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitTitle();
              if (e.key === 'Escape') {
                setDraftTitle(task.title);
                setEditingTitle(false);
              }
            }}
            className="flex-1 bg-transparent border-b border-accent text-body text-ink outline-none pb-0.5"
          />
        ) : (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            onDoubleClick={() => {
              setDraftTitle(task.title);
              setEditingTitle(true);
            }}
            title={`${task.title}（单击展开步骤 · 双击改名）`}
            className="min-w-0 flex-1 truncate text-left text-ink font-medium cursor-pointer"
          >
            {task.title}
          </button>
        )}

        <div className="flex shrink-0 items-center gap-1.5 text-caption">
          <button
            type="button"
            onClick={() => {
              setDraftTitle(task.title);
              setEditingTitle(true);
            }}
            title="编辑标题"
            aria-label="编辑标题"
            className="btn-icon h-7 w-7 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            title={expanded ? '收起子步骤' : '预先拆分子步骤'}
            aria-label={expanded ? '收起子步骤' : '预先拆分子步骤'}
            className={`btn-icon h-7 w-7 ${
              expanded
                ? 'text-ink opacity-100'
                : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100'
            } transition-opacity`}
          >
            <ListTree className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              moveTaskToDate(task.id, todayKey, 'optional');
              pushToast(`已将「${task.title}」排入今日备选`, 'info');
            }}
            className="px-1.5 py-0.5 rounded-[4px] text-ink-2 hover:bg-surface hover:text-ink transition-colors cursor-pointer"
          >
            今天
          </button>
          <button
            type="button"
            onClick={() => {
              moveTaskToDate(task.id, tomorrowKey, 'optional');
              pushToast(`已将「${task.title}」排入明日计划`, 'success');
            }}
            className="px-1.5 py-0.5 rounded-[4px] text-accent font-medium hover:bg-accent-tint transition-colors cursor-pointer"
          >
            明天
          </button>
          <button
            type="button"
            onClick={() => setPickingFutureDate((prev) => !prev)}
            title="排入未来 7 天指定日期"
            aria-label="选择未来日期"
            data-testid="inbox-date-picker-btn"
            className={`btn-icon h-7 w-7 ${
              pickingFutureDate
                ? 'text-accent bg-accent-tint opacity-100'
                : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100'
            } transition-opacity`}
          >
            <CalendarDays className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleScheduleTomorrowCore}
            title="直接排入明日核心"
            aria-label="排入明日核心"
            className="btn-icon h-7 w-7 text-accent/80 hover:text-accent hover:bg-accent-tint opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity"
          >
            <Star className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => deleteTask(task.id)}
            aria-label="删除收集箱任务"
            className="btn-icon h-7 w-7 hover:text-danger opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setEditingDuration((prev) => !prev)}
          title="点击调整预估耗时"
          className="num w-14 text-right shrink-0 text-body-sm text-ink-2 hover:text-accent transition-colors cursor-pointer"
        >
          {formatHM(task.estimatedMinutes)}
        </button>
      </div>

      {(subTotal > 0 && !expanded) || ageLabel ? (
        <div className="mt-1 pl-[30px] flex items-center gap-2 text-caption text-ink-3">
          {subTotal > 0 && !expanded && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="num hover:text-ink-2 cursor-pointer"
            >
              {subDone}/{subTotal} 步骤
            </button>
          )}
          {subTotal > 0 && !expanded && ageLabel && <span aria-hidden>·</span>}
          {ageLabel && <span>记于 {ageLabel}</span>}
        </div>
      ) : null}

      {pickingFutureDate && (
        <div
          data-testid="inbox-future-date-picker"
          className="mt-2 ml-[30px] flex flex-wrap items-center gap-1.5 rounded-[var(--radius-ctl)] bg-sunken border border-rule/70 px-2.5 py-2 text-caption"
        >
          <span className="text-ink-3 mr-0.5">排入</span>
          {[2, 3, 4, 5, 6, 7].map((offset) => {
            const dateKey = addDays(todayKey, offset);
            const weekday = formatFriendlyDate(dateKey).split(' · ')[1] ?? '';
            const label =
              offset === 2
                ? `后天 ${dateKey.slice(5).replace('-', '.')}`
                : `${weekday} ${dateKey.slice(5).replace('-', '.')}`;
            return (
              <button
                key={dateKey}
                type="button"
                data-testid={`inbox-pick-day-${offset}`}
                onClick={() => {
                  moveTaskToDate(task.id, dateKey, 'optional');
                  setPickingFutureDate(false);
                  pushToast(
                    `已将「${task.title}」排入 ${formatFriendlyDate(dateKey)}`,
                    'success'
                  );
                }}
                className="num rounded-[4px] bg-surface border border-rule/60 px-2 py-0.5 font-medium text-ink-2 hover:text-accent hover:border-accent/40 transition-colors cursor-pointer"
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {editingDuration && (
        <div className="mt-2">
          <DurationPicker
            value={task.estimatedMinutes}
            onChange={(mins) => {
              updateTask(task.id, { estimatedMinutes: mins });
              setEditingDuration(false);
            }}
          />
        </div>
      )}

      {expanded && (
        <div className="mt-2.5 space-y-1.5 pl-0.5">
          {task.subtasks.map((sub) => (
            <div
              key={sub.id}
              className="group/sub flex items-center gap-2 py-0.5 text-body-sm"
            >
              <button
                type="button"
                onClick={() => toggleSubtask(task.id, sub.id)}
                className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border transition-colors cursor-pointer ${
                  sub.done
                    ? 'bg-accent border-accent text-on-accent'
                    : 'border-rule-strong bg-transparent hover:border-accent'
                }`}
              >
                {sub.done && <Check className="h-2.5 w-2.5 stroke-[3]" />}
              </button>
              <span
                className={`flex-1 ${
                  sub.done
                    ? 'line-through decoration-rule-strong text-ink-3'
                    : 'text-ink-2'
                }`}
              >
                {sub.title}
              </span>
              <button
                type="button"
                onClick={() => deleteSubtask(task.id, sub.id)}
                aria-label="删除子步骤"
                className="opacity-0 group-hover/sub:opacity-100 [@media(hover:none)]:opacity-100 text-ink-3 hover:text-danger transition-opacity cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <form onSubmit={handleAddSubtask} className="pt-1">
            <input
              type="text"
              value={newSubtask}
              onChange={(e) => setNewSubtask(e.target.value)}
              placeholder="预先拆出小步骤，回车确认"
              className="w-full bg-transparent border-b border-rule py-1 text-body-sm text-ink placeholder:text-ink-3 outline-none focus:border-accent"
            />
          </form>
        </div>
      )}
    </div>
  );
}

export function InboxView({ now }: InboxViewProps) {
  const todayKey = getLocalDateKey(now);
  const tomorrowKey = getTomorrowDateKey(now);

  const tasks = usePlanStore((s) => s.tasks);
  const addTask = usePlanStore((s) => s.addTask);
  const pushToast = usePlanStore((s) => s.pushToast);

  const [title, setTitle] = useState('');
  const [minutes, setMinutes] = useState(30);
  const [searchQuery, setSearchQuery] = useState('');
  const [ignoredTokens, setIgnoredTokens] = useState<
    Partial<Record<QuickParseTokenKind, boolean>>
  >({});

  const parsed = useMemo(
    () => parseQuickTaskInput(title, { ignore: ignoredTokens }),
    [title, ignoredTokens]
  );

  const effectiveMinutes = parsed.estimatedMinutes ?? minutes;
  const hasParsedPreview =
    parsed.estimatedMinutes !== null ||
    parsed.scheduledStart !== null ||
    parsed.asCore ||
    parsed.targetHint !== null;

  const dismissToken = (kind: QuickParseTokenKind) => {
    setIgnoredTokens((prev) => ({ ...prev, [kind]: true }));
  };

  const inboxTasks = useMemo(
    () =>
      sortTasksByOrder(
        tasks.filter((t) => t.bucket === 'inbox' && t.status === 'todo')
      ),
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return inboxTasks;
    return inboxTasks.filter((t) => t.title.toLowerCase().includes(q));
  }, [inboxTasks, searchQuery]);

  const totalMinutes = useMemo(
    () => inboxTasks.reduce((s, t) => s + t.estimatedMinutes, 0),
    [inboxTasks]
  );

  const handleCapture = () => {
    const cleanTitle = parsed.title.trim();
    if (!cleanTitle) return;

    if (parsed.targetHint === 'today' || parsed.targetHint === 'tomorrow') {
      const targetDate = parsed.targetHint === 'today' ? todayKey : tomorrowKey;
      const targetLabel = parsed.targetHint === 'today' ? '今天' : '明天';
      const preferredTier = parsed.asCore ? 'core' : 'optional';
      let res = addTask({
        title: cleanTitle,
        bucket: 'planned',
        plannedDate: targetDate,
        tier: preferredTier,
        estimatedMinutes: effectiveMinutes,
        scheduledStart: parsed.scheduledStart,
      });
      if (!res.ok && res.reason === 'CORE_LIMIT_REACHED') {
        res = addTask({
          title: cleanTitle,
          bucket: 'planned',
          plannedDate: targetDate,
          tier: 'optional',
          estimatedMinutes: effectiveMinutes,
          scheduledStart: parsed.scheduledStart,
        });
        pushToast(`${targetLabel}核心已满 3 件，已将「${cleanTitle}」加入${targetLabel}备选`, 'warn');
      } else if (res.ok) {
        const slotText = parsed.scheduledStart ? ` · ${parsed.scheduledStart}` : '';
        pushToast(
          `已直达${targetLabel}${preferredTier === 'core' ? '核心' : '备选'}${slotText}`,
          'success'
        );
      }
    } else {
      addTask({
        title: cleanTitle,
        bucket: 'inbox',
        estimatedMinutes: effectiveMinutes,
      });
    }

    setTitle('');
    setIgnoredTokens({});
  };

  return (
    <PageLayout>
      <PageHeader
        title="收集箱"
        subtitle={
          inboxTasks.length > 0
            ? `共 ${inboxTasks.length} 条待整理 · 累计预估 ${formatHM(totalMinutes)}（支持拖拽排序与直接完成）`
            : '想到就记，支持拖拽排序、预先拆解与一键排入明天核心。'
        }
      />

      {/* Elevated Quick Capture Card */}
      <div className="card px-4 py-3 mb-5">
        <div className="flex items-center gap-3">
          <Plus className="h-4 w-4 shrink-0 text-accent" />
          <input
            type="text"
            data-composer-input="true"
            value={title}
            onChange={(e) => {
              const next = e.target.value;
              setTitle(next);
              if (!next.trim()) setIgnoredTokens({});
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleCapture();
              } else if (e.key === 'Escape') {
                setTitle('');
                setIgnoredTokens({});
              }
            }}
            placeholder="记下闪过的念头或待办，回车存入..."
            className="flex-1 bg-transparent outline-none text-body text-ink placeholder:text-ink-3"
          />
        </div>

        {title.trim().length > 0 && (
          <div className="mt-3 pt-2.5 border-t border-rule/60 pl-7 space-y-2">
            {hasParsedPreview && (
              <div
                data-testid="inbox-quick-parse-chips"
                className="flex flex-wrap items-center gap-1.5 text-[11px]"
              >
                <span className="text-ink-3">已识别：</span>
                {parsed.targetHint && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent-tint text-accent px-2 py-0.5 font-medium">
                    <Calendar className="h-3 w-3" />
                    {parsed.targetHint === 'today'
                      ? '排入今天'
                      : parsed.targetHint === 'tomorrow'
                        ? '排入明天'
                        : '留在收集箱'}
                    <button
                      type="button"
                      onClick={() => dismissToken('target')}
                      aria-label="取消识别目标日期"
                      className="hover:opacity-70 cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                )}
                {parsed.estimatedMinutes !== null && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent-tint text-accent px-2 py-0.5 font-medium num">
                    <Timer className="h-3 w-3" />
                    {formatHM(parsed.estimatedMinutes)}
                    <button
                      type="button"
                      onClick={() => dismissToken('duration')}
                      aria-label="取消识别时长"
                      className="hover:opacity-70 cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                )}
                {parsed.scheduledStart !== null && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent-tint text-accent px-2 py-0.5 font-medium num">
                    <Clock className="h-3 w-3" />
                    {parsed.scheduledStart}
                    <button
                      type="button"
                      onClick={() => dismissToken('schedule')}
                      aria-label="取消识别时段"
                      className="hover:opacity-70 cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                )}
                {parsed.asCore && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent-tint text-accent px-2 py-0.5 font-medium">
                    <Star className="h-3 w-3 fill-current" />
                    核心
                    <button
                      type="button"
                      onClick={() => dismissToken('core')}
                      aria-label="取消识别核心"
                      className="hover:opacity-70 cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4">
              <DurationPicker
                value={effectiveMinutes}
                onChange={(val) => {
                  if (parsed.estimatedMinutes !== null) dismissToken('duration');
                  setMinutes(val);
                }}
              />
              <button
                type="button"
                onClick={handleCapture}
                className="ml-auto text-caption font-medium text-accent hover:text-accent-hover cursor-pointer"
              >
                ↵ 添加
              </button>
            </div>
            <p className="text-[11px] text-ink-3/85">
              支持速记：<span className="num">45m</span> 设耗时 · <span className="num">#今天/#明天</span> 直排日程 · <span className="num">@14:00</span> 定时段 · <span className="num">!core</span> 设核心
            </p>
          </div>
        )}
      </div>

      {/* Filter Bar when inbox accumulates >= 5 items */}
      {inboxTasks.length >= 5 && (
        <div className="mb-3 flex items-center gap-2 rounded-[var(--radius-ctl)] bg-sunken px-3 h-8">
          <Search className="h-3.5 w-3.5 text-ink-3 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="筛选收集箱条目..."
            className="flex-1 bg-transparent text-caption text-ink placeholder:text-ink-3 outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="清空筛选"
              className="text-ink-3 hover:text-ink cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Inbox List */}
      {inboxTasks.length === 0 ? (
        <p className="py-10 text-center text-body-sm text-ink-3">收集箱是空的</p>
      ) : filteredTasks.length === 0 ? (
        <p className="py-8 text-center text-body-sm text-ink-3">
          没有匹配「{searchQuery}」的条目
        </p>
      ) : (
        <div>
          {filteredTasks.map((task) => (
            <InboxRow
              key={task.id}
              task={task}
              todayKey={todayKey}
              tomorrowKey={tomorrowKey}
              now={now}
            />
          ))}
        </div>
      )}
    </PageLayout>
  );
}

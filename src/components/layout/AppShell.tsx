import { useEffect, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  BarChart3,
  CalendarClock,
  Check,
  Clock,
  Inbox,
  Info,
  Minimize2,
  Moon,
  Pin,
  PinOff,
  Settings,
  Sun,
  SunMedium,
  Sunset,
  X,
} from 'lucide-react';
import type { NavTab } from '@/types/domain';
import { usePlanStore, type ToastTone } from '@/store/usePlanStore';

interface AppShellProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  onOpenShutdown: () => void;
  onOpenClock: () => void;
  todayProgressPercent: number;
  todayTotalCount: number;
  counts: {
    todayTodo: number;
    tomorrowTotal: number;
    inboxTodo: number;
  };
  children: ReactNode;
}

const MOBILE_NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: typeof SunMedium;
}> = [
  { id: 'today', label: '今日执行', icon: SunMedium },
  { id: 'tomorrow', label: '规划明天', icon: CalendarClock },
  { id: 'inbox', label: '收集箱', icon: Inbox },
  { id: 'review', label: '复盘统计', icon: BarChart3 },
  { id: 'settings', label: '设置', icon: Settings },
];

function ToastIcon({ tone }: { tone: ToastTone }) {
  if (tone === 'success') return <Check className="h-3.5 w-3.5 shrink-0" />;
  if (tone === 'warn') return <AlertCircle className="h-3.5 w-3.5 shrink-0" />;
  return <Info className="h-3.5 w-3.5 shrink-0" />;
}

export function AppShell({
  activeTab,
  onChangeTab,
  onOpenShutdown,
  onOpenClock,
  todayProgressPercent,
  todayTotalCount,
  counts,
  children,
}: AppShellProps) {
  const theme = usePlanStore((s) => s.settings.theme);
  const updateSettings = usePlanStore((s) => s.updateSettings);
  const toasts = usePlanStore((s) => s.toasts);
  const dismissToast = usePlanStore((s) => s.dismissToast);

  const isDark = theme === 'dark';
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const bridge = window.planDesktop;
    if (!bridge) return;
    setIsDesktop(true);
    void bridge.getState().then((s) => setAlwaysOnTop(s.alwaysOnTop));
    return bridge.onStateChanged((s) => setAlwaysOnTop(s.alwaysOnTop));
  }, []);

  const handleTogglePin = async () => {
    const bridge = window.planDesktop;
    if (!bridge) return;
    const next = await bridge.toggleAlwaysOnTop();
    setAlwaysOnTop(next.alwaysOnTop);
  };

  const handleToggleMini = () => {
    void window.planDesktop?.toggleMiniMode();
  };

  const toggleTheme = () => {
    updateSettings({ theme: isDark ? 'light' : 'dark' });
  };

  const getBadge = (id: NavTab): number | null => {
    if (id === 'today' && counts.todayTodo > 0) return counts.todayTodo;
    if (id === 'tomorrow' && counts.tomorrowTotal > 0) return counts.tomorrowTotal;
    if (id === 'inbox' && counts.inboxTodo > 0) return counts.inboxTodo;
    return null;
  };

  const renderTabButton = (
    id: NavTab,
    label: string,
    Icon: typeof SunMedium
  ) => {
    const active = activeTab === id;
    const badge = getBadge(id);
    return (
      <button
        key={id}
        type="button"
        onClick={() => onChangeTab(id)}
        className={`w-full h-9 px-2.5 rounded-[var(--radius-ctl)] flex items-center gap-2.5 text-body-sm transition-all cursor-pointer ${
          active
            ? 'bg-nav-active text-ink font-medium shadow-card border border-rule/70'
            : 'text-ink-2 hover:text-ink hover:bg-nav-active/55 border border-transparent'
        }`}
      >
        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-accent' : 'text-ink-3'}`} />
        <span className="truncate">{label}</span>
        {badge !== null && (
          <span
            className={`num ml-auto text-caption ${
              active ? 'text-ink-2 font-medium' : 'text-ink-3'
            }`}
          >
            {badge}
          </span>
        )}
      </button>
    );
  };

  const renderActionButton = (
    label: string,
    Icon: typeof SunMedium,
    onClick: () => void,
    shortcut?: string
  ) => (
    <button
      type="button"
      onClick={onClick}
      className="w-full h-9 px-2.5 rounded-[var(--radius-ctl)] flex items-center gap-2.5 text-body-sm text-ink-2 hover:text-ink hover:bg-nav-active/55 border border-transparent transition-colors cursor-pointer"
    >
      <Icon className="h-4 w-4 shrink-0 text-ink-3" />
      <span className="truncate">{label}</span>
      {shortcut && (
        <span className="num ml-auto text-caption text-ink-3/80">{shortcut}</span>
      )}
    </button>
  );

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-canvas text-ink">
      {/* Desktop Top Immersive Drag Region (Electron titleBarOverlay) */}
      {isDesktop && (
        <div
          aria-hidden
          className="drag-region hidden md:block fixed top-0 left-[216px] right-0 h-[34px] z-20"
        />
      )}

      {/* Desktop Warm Sidebar (216px) */}
      <aside className="hidden md:flex md:w-[216px] md:fixed md:inset-y-0 bg-sunken border-r border-rule/80 flex-col px-3.5 py-5">
        {/* Brand (draggable in Electron) */}
        <div
          className={`flex items-center gap-2.5 px-2 mb-6 ${
            isDesktop ? 'drag-region pt-1' : ''
          }`}
        >
          <img
            src="./icon.png"
            alt="PlanTodo"
            className="h-6 w-6 rounded-[6px] object-cover shadow-card"
          />
          <div className="leading-none">
            <span className="text-body font-semibold text-ink tracking-tight">
              PlanTodo
            </span>
          </div>
        </div>

        {/* Grouped Navigation */}
        <nav className="space-y-5 flex-1 overflow-y-auto" aria-label="主导航">
          <div>
            <div className="px-2.5 mb-1.5 text-caption font-medium text-ink-3">
              每日闭环
            </div>
            <div className="space-y-0.5">
              {renderTabButton('today', '今日执行', SunMedium)}
              {renderTabButton('tomorrow', '规划明天', CalendarClock)}
              {renderActionButton('晚间收尾', Sunset, onOpenShutdown)}
            </div>
          </div>

          <div>
            <div className="px-2.5 mb-1.5 text-caption font-medium text-ink-3">
              整理
            </div>
            <div className="space-y-0.5">
              {renderTabButton('inbox', '收集箱', Inbox)}
              {renderTabButton('review', '复盘统计', BarChart3)}
            </div>
          </div>

          <div>
            <div className="px-2.5 mb-1.5 text-caption font-medium text-ink-3">
              工具
            </div>
            <div className="space-y-0.5">
              {renderActionButton('全屏时钟', Clock, onOpenClock, 'C')}
              {renderTabButton('settings', '设置', Settings)}
            </div>
          </div>
        </nav>

        {/* Bottom Mini Daily Progress + Utility Icons */}
        <div className="mt-auto pt-4 border-t border-rule/80 space-y-3">
          <button
            type="button"
            onClick={() => onChangeTab('today')}
            className="w-full px-2 py-1.5 rounded-[var(--radius-ctl)] text-left hover:bg-nav-active/55 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-caption">
              <span className="text-ink-2 font-medium">
                今日 <span className="num text-ink">{todayProgressPercent}%</span>
              </span>
              <span className="num text-ink-3">
                {todayTotalCount === 0
                  ? '待规划'
                  : counts.todayTodo === 0
                    ? '已清零'
                    : `剩 ${counts.todayTodo} 项`}
              </span>
            </div>
            <div className="mt-1.5 h-1 w-full rounded-full bg-rule overflow-hidden">
              <div
                className="h-full rounded-full bg-accent transition-all duration-300"
                style={{ width: `${todayProgressPercent}%` }}
              />
            </div>
          </button>

          <div className="flex items-center gap-1 px-1">
            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? '切换浅色模式' : '切换深色模式'}
              aria-label="切换浅色或深色主题"
              className="btn-icon"
            >
              {isDark ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {isDesktop && (
              <>
                <button
                  type="button"
                  onClick={handleTogglePin}
                  title={alwaysOnTop ? '取消窗口置顶' : '窗口置顶'}
                  aria-label={alwaysOnTop ? '取消窗口置顶' : '窗口置顶'}
                  className={`btn-icon ${
                    alwaysOnTop ? 'text-accent bg-accent-tint' : ''
                  }`}
                >
                  {alwaysOnTop ? (
                    <PinOff className="h-4 w-4" />
                  ) : (
                    <Pin className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleToggleMini}
                  title="迷你专注悬浮条"
                  aria-label="切换迷你专注悬浮条"
                  className="btn-icon"
                >
                  <Minimize2 className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile / Narrow Window Top Header */}
      <header
        className={`sticky top-0 z-30 flex items-center justify-between bg-canvas/95 backdrop-blur-xs border-b border-rule h-12 px-4 md:hidden ${
          isDesktop ? 'drag-region pr-36' : ''
        }`}
      >
        <div className="flex items-center gap-2">
          <img
            src="./icon.png"
            alt="PlanTodo"
            className="h-5 w-5 rounded-[5px] object-cover"
          />
          <span className="text-body font-semibold text-ink">PlanTodo</span>
        </div>

        <div className="no-drag flex items-center gap-1">
          {isDesktop && (
            <>
              <button
                type="button"
                onClick={handleToggleMini}
                title="迷你专注悬浮条"
                aria-label="切换迷你专注悬浮条"
                className="btn-icon"
              >
                <Minimize2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleTogglePin}
                title={alwaysOnTop ? '取消窗口置顶' : '窗口置顶'}
                aria-label={alwaysOnTop ? '取消窗口置顶' : '窗口置顶'}
                className={`btn-icon ${
                  alwaysOnTop ? 'text-accent bg-accent-tint' : ''
                }`}
              >
                {alwaysOnTop ? (
                  <PinOff className="h-4 w-4" />
                ) : (
                  <Pin className="h-4 w-4" />
                )}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="切换浅色或深色主题"
            className="btn-icon"
          >
            {isDark ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={onOpenClock}
            title="全屏时钟"
            aria-label="全屏时钟"
            className="btn-icon text-ink-2"
          >
            <Clock className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onOpenShutdown}
            title="晚间收尾"
            aria-label="晚间收尾"
            className="btn-icon text-ink-2"
          >
            <Sunset className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area (Width & Rail handled per view by PageLayout) */}
      <main className="flex-1 md:pl-[216px] pb-24 md:pb-12">{children}</main>

      {/* Mobile Bottom Nav */}
      <nav
        className="fixed bottom-0 inset-x-0 z-30 flex items-center justify-around bg-surface/95 backdrop-blur-xs border-t border-rule py-1.5 md:hidden"
        aria-label="移动端导航"
      >
        {MOBILE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeTab(item.id)}
              className={`flex flex-col items-center gap-0.5 px-2.5 py-1 text-caption font-medium cursor-pointer ${
                active ? 'text-accent' : 'text-ink-3'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label.slice(0, 2)}</span>
            </button>
          );
        })}
      </nav>

      {/* Minimal Bottom-Centered Toast Stack (with optional Undo action) */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 max-w-[90vw]"
          aria-live="polite"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="flex items-center gap-2.5 rounded-[var(--radius-ctl)] bg-ink text-canvas px-3.5 py-2 text-body-sm shadow-popover"
            >
              <ToastIcon tone={toast.tone} />
              <span>{toast.message}</span>
              {toast.action && (
                <button
                  type="button"
                  onClick={() => {
                    toast.action?.onClick();
                    dismissToast(toast.id);
                  }}
                  className="ml-1 font-semibold underline underline-offset-2 opacity-90 hover:opacity-100 cursor-pointer"
                >
                  {toast.action.label}
                </button>
              )}
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="关闭提示"
                className="ml-0.5 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

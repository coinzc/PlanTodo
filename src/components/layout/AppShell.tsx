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
  counts: {
    todayTodo: number;
    tomorrowTotal: number;
    inboxTodo: number;
  };
  children: ReactNode;
}

const NAV_ITEMS: Array<{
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

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-canvas text-ink">
      {/* Desktop Top Immersive Drag Region (Electron titleBarOverlay) */}
      {isDesktop && (
        <div
          aria-hidden
          className="drag-region hidden md:block fixed top-0 left-[200px] right-0 h-[34px] z-20"
        />
      )}

      {/* Desktop Narrow Sidebar (200px) */}
      <aside className="hidden md:flex md:w-[200px] md:fixed md:inset-y-0 bg-sunken border-r border-rule flex-col px-3 py-5">
        {/* Brand (draggable in Electron) */}
        <div
          className={`flex items-center gap-2 px-2 mb-6 ${
            isDesktop ? 'drag-region pt-1' : ''
          }`}
        >
          <img
            src="./icon.png"
            alt="PlanTodo"
            className="h-[22px] w-[22px] rounded-[5px] object-cover"
          />
          <span className="text-[14px] font-semibold text-ink tracking-tight">
            PlanTodo
          </span>
        </div>

        {/* Navigation */}
        <nav className="space-y-0.5" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badge = getBadge(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`relative w-full h-9 px-2.5 rounded-md flex items-center gap-2.5 text-[13px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-nav-active text-ink font-semibold before:absolute before:left-0 before:top-2 before:bottom-2 before:w-0.5 before:rounded-r before:bg-accent'
                    : 'text-ink-2 hover:text-ink'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-accent' : ''}`} />
                <span className="truncate">{item.label}</span>
                {badge !== null && (
                  <span className="num ml-auto text-xs text-ink-3">{badge}</span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Actions */}
        <div className="mt-auto space-y-0.5">
          <button
            type="button"
            onClick={onOpenClock}
            className="w-full h-9 px-2.5 rounded-md flex items-center gap-2.5 text-[13px] text-ink-2 hover:text-ink hover:bg-nav-active/70 transition-colors cursor-pointer"
          >
            <Clock className="h-4 w-4 shrink-0" />
            <span>全屏时钟</span>
          </button>

          <button
            type="button"
            onClick={onOpenShutdown}
            className="w-full h-9 px-2.5 rounded-md flex items-center gap-2.5 text-[13px] text-ink-2 hover:text-ink hover:bg-nav-active/70 transition-colors cursor-pointer"
          >
            <Sunset className="h-4 w-4 shrink-0" />
            <span>晚间收尾</span>
          </button>

          <div className="flex items-center gap-1 px-1 pt-3 mt-3 border-t border-rule">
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
        className={`sticky top-0 z-30 flex items-center justify-between bg-canvas border-b border-rule h-12 px-4 md:hidden ${
          isDesktop ? 'drag-region pr-36' : ''
        }`}
      >
        <div className="flex items-center gap-2">
          <img
            src="./icon.png"
            alt="PlanTodo"
            className="h-5 w-5 rounded-[4px] object-cover"
          />
          <span className="text-[14px] font-semibold text-ink">PlanTodo</span>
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

      {/* Main Content Area (Single Column Centered 720px) */}
      <main className="flex-1 md:pl-[200px] pb-24 md:pb-12">
        <div className="mx-auto max-w-[720px] px-5 py-8 md:px-10 md:py-12">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav
        className="fixed bottom-0 inset-x-0 z-30 flex items-center justify-around bg-canvas border-t border-rule py-1.5 md:hidden"
        aria-label="移动端导航"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeTab(item.id)}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium cursor-pointer ${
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
              className="flex items-center gap-2.5 rounded-md bg-ink text-canvas px-3.5 py-2 text-[13px] shadow-lg"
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
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

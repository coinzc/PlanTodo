import { useEffect, useState, type ReactNode } from 'react';
import {
  BarChart3,
  CalendarClock,
  Inbox,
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
import { usePlanStore } from '@/store/usePlanStore';

interface AppShellProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  onOpenShutdown: () => void;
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

export function AppShell({
  activeTab,
  onChangeTab,
  onOpenShutdown,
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
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside
        className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r px-4 py-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        {/* Brand */}
        <div className="flex items-center justify-between px-2">
          <div>
            <div className="flex items-center gap-2">
              <img
                src="./icon.png"
                alt="PlanTodo"
                className="h-7 w-7 rounded-lg object-cover"
              />
              <span
                className="font-editorial text-lg font-semibold"
                style={{ color: 'var(--ink-primary)' }}
              >
                PlanTodo
              </span>
            </div>
            <p className="mt-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
              现实预算 · 白昼节拍 · 晚间收尾
            </p>
          </div>
          <div className="flex items-center gap-1">
            {isDesktop && (
              <button
                type="button"
                onClick={handleTogglePin}
                title={alwaysOnTop ? '取消窗口置顶' : '窗口置顶'}
                aria-label={alwaysOnTop ? '取消窗口置顶' : '窗口置顶'}
                className="rounded-lg p-2 transition-colors cursor-pointer"
                style={{
                  backgroundColor: alwaysOnTop
                    ? 'var(--accent-primary)'
                    : 'var(--bg-surface-subtle)',
                  color: alwaysOnTop
                    ? 'var(--accent-ink)'
                    : 'var(--ink-secondary)',
                }}
              >
                {alwaysOnTop ? (
                  <PinOff className="h-4 w-4" />
                ) : (
                  <Pin className="h-4 w-4" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="切换浅色或深色主题"
              className="rounded-lg p-2 transition-colors cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface-subtle)',
                color: 'var(--ink-secondary)',
              }}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Navigation */}
        <nav className="mt-8 flex-1 space-y-1" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badge = getBadge(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent-primary)' : 'var(--ink-secondary)',
                }}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {badge !== null && (
                  <span
                    className="font-numeric rounded-full px-2 py-0.5 text-[11px]"
                    style={{
                      backgroundColor: active
                        ? 'var(--accent-primary)'
                        : 'var(--bg-surface-subtle)',
                      color: active ? 'var(--accent-ink)' : 'var(--ink-muted)',
                    }}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Evening Shutdown Ritual CTA */}
        <div
          className="mt-4 rounded-2xl border p-3.5"
          style={{
            backgroundColor: 'var(--bg-surface-subtle)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            结束今天前花 30 秒核对未完成项，并把明天装进现实预算里。
          </p>
          <button
            type="button"
            onClick={onOpenShutdown}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium transition-opacity cursor-pointer hover:opacity-92"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-ink)',
            }}
          >
            <Sunset className="h-3.5 w-3.5" />
            晚间收尾 & 规划明天
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header
        className="sticky top-0 z-30 flex items-center justify-between border-b px-4 py-3 md:hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center gap-2">
          <img
            src="./icon.png"
            alt="PlanTodo"
            className="h-6 w-6 rounded-md object-cover"
          />
          <span className="font-editorial text-base font-semibold">PlanTodo</span>
        </div>
        <div className="flex items-center gap-1.5">
          {isDesktop && (
            <button
              type="button"
              onClick={handleTogglePin}
              title={alwaysOnTop ? '取消窗口置顶' : '窗口置顶'}
              aria-label={alwaysOnTop ? '取消窗口置顶' : '窗口置顶'}
              className="rounded-lg p-1.5 cursor-pointer"
              style={{
                backgroundColor: alwaysOnTop
                  ? 'var(--accent-primary)'
                  : 'var(--bg-surface-subtle)',
                color: alwaysOnTop ? 'var(--accent-ink)' : 'var(--ink-secondary)',
              }}
            >
              {alwaysOnTop ? (
                <PinOff className="h-4 w-4" />
              ) : (
                <Pin className="h-4 w-4" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenShutdown}
            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-ink)',
            }}
          >
            <Sunset className="h-3.5 w-3.5" />
            晚间收尾
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="切换浅色或深色主题"
            className="rounded-lg p-1.5 cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface-subtle)',
              color: 'var(--ink-secondary)',
            }}
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 md:pl-64 pb-24 md:pb-12">
        <div className="mx-auto max-w-4xl px-4 py-6 sm:px-8 sm:py-9">{children}</div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav
        className="fixed bottom-0 inset-x-0 z-30 flex items-center justify-around border-t py-2 md:hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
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
              className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium cursor-pointer"
              style={{
                color: active ? 'var(--accent-primary)' : 'var(--ink-muted)',
              }}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label.slice(0, 2)}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div
          className="fixed right-4 bottom-20 md:bottom-6 z-50 flex flex-col gap-2 max-w-sm"
          aria-live="polite"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="paper-card-lift flex items-start gap-2.5 rounded-xl px-4 py-3 text-xs leading-relaxed"
              style={{
                borderLeft: `3px solid ${
                  toast.tone === 'warn'
                    ? 'var(--signal-warn)'
                    : toast.tone === 'success'
                      ? 'var(--signal-ok)'
                      : 'var(--accent-primary)'
                }`,
              }}
            >
              <span className="flex-1" style={{ color: 'var(--ink-primary)' }}>
                {toast.message}
              </span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="关闭提示"
                className="shrink-0 cursor-pointer"
                style={{ color: 'var(--ink-muted)' }}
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

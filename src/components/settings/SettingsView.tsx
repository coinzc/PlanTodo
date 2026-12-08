import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Download,
  Monitor,
  Pin,
  Power,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { DesktopBridgeState } from '@/types/desktop';
import type { ThemeMode } from '@/types/domain';
import { usePlanStore } from '@/store/usePlanStore';
import { formatMinutes, getLocalDateKey } from '@/utils/date';

export function SettingsView() {
  const settings = usePlanStore((s) => s.settings);
  const updateSettings = usePlanStore((s) => s.updateSettings);
  const exportJson = usePlanStore((s) => s.exportJson);
  const importJson = usePlanStore((s) => s.importJson);
  const loadDemoData = usePlanStore((s) => s.loadDemoData);
  const clearAllData = usePlanStore((s) => s.clearAllData);
  const pushToast = usePlanStore((s) => s.pushToast);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [desktopState, setDesktopState] = useState<DesktopBridgeState | null>(null);

  useEffect(() => {
    const bridge = window.planDesktop;
    if (!bridge) return;
    void bridge.getState().then(setDesktopState);
    return bridge.onStateChanged(setDesktopState);
  }, []);

  const handleToggleNotifications = async () => {
    if (settings.notificationsEnabled) {
      updateSettings({ notificationsEnabled: false });
      pushToast('已关闭浏览器桌面通知（仍保留页面内提醒）', 'info');
      return;
    }

    if (typeof window === 'undefined' || !('Notification' in window)) {
      pushToast('当前浏览器不支持桌面通知 API', 'warn');
      return;
    }

    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      updateSettings({ notificationsEnabled: true });
      pushToast('已开启午间、下午及晚间桌面通知提醒', 'success');
    } else {
      pushToast('未获得浏览器通知权限，请检查地址栏权限设置', 'warn');
    }
  };

  const handleExport = () => {
    const json = exportJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `plantodo-backup-${getLocalDateKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('已导出本地 JSON 完整备份', 'success');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importJson(text);
      pushToast('备份恢复成功！', 'success');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : '导入失败，请检查文件格式',
        'warn'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleCheckinChange = (index: 0 | 1, value: string) => {
    const next = [...settings.checkinTimes];
    next[index] = value;
    updateSettings({ checkinTimes: next });
  };

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
          偏好设置与本地备份
        </p>
        <h1
          className="font-editorial mt-1 text-2xl sm:text-3xl font-semibold"
          style={{ color: 'var(--ink-primary)' }}
        >
          校准你的日常节奏
        </h1>
      </header>

      {/* Planning & Daytime Rhythm */}
      <section className="paper-card rounded-2xl p-5 space-y-5">
        <h2 className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
          预算与白昼窗口
        </h2>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium">每日默认专注时长预算</p>
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              规划新一天时的默认时间上限，超过会触发软预警
            </p>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={120}
              max={600}
              step={30}
              value={settings.defaultBudgetMinutes}
              onChange={(e) =>
                updateSettings({ defaultBudgetMinutes: Number(e.target.value) })
              }
              className="w-32 accent-[#2F5D50] cursor-pointer"
            />
            <span className="font-numeric w-12 text-right text-sm font-semibold">
              {formatMinutes(settings.defaultBudgetMinutes)}
            </span>
          </div>
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div>
            <p className="text-sm font-medium">白昼节拍尺活跃时段</p>
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              决定“今日时间已流逝 %”的起止点
            </p>
          </div>
          <div className="font-numeric flex items-center gap-2 text-sm">
            <select
              aria-label="开始小时"
              value={settings.dayStartHour}
              onChange={(e) => {
                const start = Number(e.target.value);
                updateSettings({
                  dayStartHour: start,
                  dayEndHour: Math.max(start + 4, settings.dayEndHour),
                });
              }}
              className="rounded-xl border px-3 py-1.5"
              style={{
                backgroundColor: 'var(--bg-surface-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              {Array.from({ length: 12 }, (_, i) => i + 5).map((h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, '0')}:00
                </option>
              ))}
            </select>
            <span style={{ color: 'var(--ink-muted)' }}>至</span>
            <select
              aria-label="结束小时"
              value={settings.dayEndHour}
              onChange={(e) =>
                updateSettings({ dayEndHour: Number(e.target.value) })
              }
              className="rounded-xl border px-3 py-1.5"
              style={{
                backgroundColor: 'var(--bg-surface-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              {Array.from({ length: 10 }, (_, i) => i + 15).map((h) => (
                <option key={h} value={h} disabled={h <= settings.dayStartHour}>
                  {String(h).padStart(2, '0')}:00
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Reminders & Theme */}
      <section className="paper-card rounded-2xl p-5 space-y-5">
        <h2 className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
          节点提醒与外观
        </h2>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium">浏览器桌面通知</p>
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              在午间核对、下午冲刺与晚间收尾节点发送系统提醒
            </p>
          </div>
          <button
            type="button"
            onClick={handleToggleNotifications}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: settings.notificationsEnabled
                ? 'var(--accent-primary)'
                : 'var(--bg-surface-subtle)',
              color: settings.notificationsEnabled
                ? 'var(--accent-ink)'
                : 'var(--ink-secondary)',
            }}
          >
            <Bell className="h-3.5 w-3.5" />
            {settings.notificationsEnabled ? '已开启通知' : '开启桌面通知'}
          </button>
        </div>

        <div
          className="grid gap-3 border-t pt-4 sm:grid-cols-3"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <label className="text-xs">
            <span style={{ color: 'var(--ink-muted)' }}>午间进度核对</span>
            <input
              type="time"
              value={settings.checkinTimes[0] ?? '13:00'}
              onChange={(e) => handleCheckinChange(0, e.target.value)}
              className="font-numeric mt-1.5 block w-full rounded-xl border px-3 py-2 text-sm"
              style={{
                backgroundColor: 'var(--bg-surface-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            />
          </label>
          <label className="text-xs">
            <span style={{ color: 'var(--ink-muted)' }}>下午冲刺提醒</span>
            <input
              type="time"
              value={settings.checkinTimes[1] ?? '17:00'}
              onChange={(e) => handleCheckinChange(1, e.target.value)}
              className="font-numeric mt-1.5 block w-full rounded-xl border px-3 py-2 text-sm"
              style={{
                backgroundColor: 'var(--bg-surface-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            />
          </label>
          <label className="text-xs">
            <span style={{ color: 'var(--ink-muted)' }}>晚间收尾提醒</span>
            <input
              type="time"
              value={settings.shutdownReminderTime}
              onChange={(e) =>
                updateSettings({ shutdownReminderTime: e.target.value })
              }
              className="font-numeric mt-1.5 block w-full rounded-xl border px-3 py-2 text-sm"
              style={{
                backgroundColor: 'var(--bg-surface-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            />
          </label>
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <p className="text-sm font-medium">界面主题</p>
          <div className="flex items-center gap-1.5">
            {(
              [
                ['light', '松烟浅色'],
                ['dark', '夜灯深色'],
                ['system', '跟随系统'],
              ] as Array<[ThemeMode, string]>
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => updateSettings({ theme: mode })}
                className="rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor:
                    settings.theme === mode
                      ? 'var(--accent-soft)'
                      : 'var(--bg-surface-subtle)',
                  borderColor:
                    settings.theme === mode
                      ? 'var(--accent-primary)'
                      : 'var(--border-hairline)',
                  color:
                    settings.theme === mode
                      ? 'var(--accent-primary)'
                      : 'var(--ink-secondary)',
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Desktop Client Controls (only visible in Electron) */}
      {desktopState && (
        <section className="paper-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Monitor className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <h2 className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                桌面客户端状态
              </h2>
            </div>
            <span className="font-numeric text-xs" style={{ color: 'var(--ink-muted)' }}>
              v{desktopState.version}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            <div
              className="rounded-xl border p-3"
              style={{
                backgroundColor: 'var(--bg-surface-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <p style={{ color: 'var(--ink-muted)' }}>全局一键唤起 / 隐藏</p>
              <p className="font-numeric mt-1 text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
                {desktopState.shortcut}
              </p>
            </div>
            <div
              className="rounded-xl border p-3"
              style={{
                backgroundColor: 'var(--bg-surface-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <p style={{ color: 'var(--ink-muted)' }}>系统托盘常驻</p>
              <p className="mt-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
                点击右上角关闭会最小化到托盘，悬停可看实时进度
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={async () => {
                const next = await window.planDesktop?.toggleAlwaysOnTop();
                if (next) {
                  setDesktopState(next);
                  pushToast(next.alwaysOnTop ? '已开启窗口置顶' : '已取消窗口置顶', 'info');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: desktopState.alwaysOnTop
                  ? 'var(--accent-primary)'
                  : 'var(--bg-surface-subtle)',
                color: desktopState.alwaysOnTop
                  ? 'var(--accent-ink)'
                  : 'var(--ink-primary)',
              }}
            >
              <Pin className="h-3.5 w-3.5" />
              {desktopState.alwaysOnTop ? '已置顶（点击取消）' : '开启窗口置顶'}
            </button>

            <button
              type="button"
              onClick={() => window.planDesktop?.quit()}
              className="ml-auto inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--signal-danger-soft)',
                color: 'var(--signal-danger)',
              }}
            >
              <Power className="h-3.5 w-3.5" />
              彻底退出客户端
            </button>
          </div>
        </section>
      )}

      {/* Local-First Data Backup */}
      <section className="paper-card rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--ink-primary)' }}>
            本地数据与离线备份
          </h2>
          <p className="mt-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
            所有任务与复盘记录均保存在本机浏览器的 IndexedDB 中，不会上传第三方服务器。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-ink)',
            }}
          >
            <Download className="h-3.5 w-3.5" />
            导出 JSON 备份
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface-subtle)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)',
            }}
          >
            <Upload className="h-3.5 w-3.5" />
            从 JSON 恢复
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => {
              loadDemoData();
              pushToast('已载入示例计划与复盘数据', 'success');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium cursor-pointer"
            style={{
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-secondary)',
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            载入示例数据
          </button>

          {confirmClear ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await clearAllData();
                  setConfirmClear(false);
                  pushToast('已清空所有本地数据', 'info');
                }}
                className="rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--signal-danger)',
                  color: '#ffffff',
                }}
              >
                确认清空
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded-xl px-3 py-2 text-xs cursor-pointer"
                style={{ color: 'var(--ink-muted)' }}
              >
                取消
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="ml-auto inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--signal-danger-soft)',
                color: 'var(--signal-danger)',
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              清空数据
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

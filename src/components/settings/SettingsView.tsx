import { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  Cloud,
  Download,
  History,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Upload,
} from 'lucide-react';
import type { DesktopBridgeState, DesktopUpdateStatus } from '@/types/desktop';
import {
  SNAPSHOT_REASON_LABELS,
  type ThemeMode,
  type WebDavSyncConfig,
} from '@/types/domain';
import { usePlanStore } from '@/store/usePlanStore';
import {
  fetchIcsFeedText,
  inspectBackupEnvelope,
  pullBackupFromWebDav,
  pushBackupToWebDav,
  testWebDavConnection,
} from '@/storage/syncAdapter';
import { addDays, formatHM, getLocalDateKey } from '@/utils/date';
import { parseIcsEvents } from '@/utils/icsParser';
import {
  promptPwaInstall,
  subscribePwaInstallable,
} from '@/utils/registerPwa';
import { PageLayout } from '@/components/layout/PageLayout';
import { PageHeader } from '@/components/shared/PageHeader';

const MIN_BUDGET = 120;
const MAX_BUDGET = 600;
const BUDGET_STEP = 30;

function ToggleSwitch({
  checked,
  onChange,
  ariaLabel,
}: {
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onChange}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer ${
        checked ? 'bg-accent' : 'bg-rule-strong'
      }`}
    >
      <span
        className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export function SettingsView() {
  const tasks = usePlanStore((s) => s.tasks);
  const reviews = usePlanStore((s) => s.reviews);
  const isDemoMode = usePlanStore((s) => s.isDemoMode);
  const settings = usePlanStore((s) => s.settings);
  const updateSettings = usePlanStore((s) => s.updateSettings);
  const exportJson = usePlanStore((s) => s.exportJson);
  const importJson = usePlanStore((s) => s.importJson);
  const importCalendarEvents = usePlanStore((s) => s.importCalendarEvents);
  const loadDemoData = usePlanStore((s) => s.loadDemoData);
  const clearAllData = usePlanStore((s) => s.clearAllData);
  const snapshots = usePlanStore((s) => s.snapshots);
  const refreshSnapshots = usePlanStore((s) => s.refreshSnapshots);
  const createManualSnapshot = usePlanStore((s) => s.createManualSnapshot);
  const restoreFromSnapshot = usePlanStore((s) => s.restoreFromSnapshot);
  const pushToast = usePlanStore((s) => s.pushToast);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const icsInputRef = useRef<HTMLInputElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmLoadDemo, setConfirmLoadDemo] = useState(false);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [desktopState, setDesktopState] = useState<DesktopBridgeState | null>(null);
  const [updateStatus, setUpdateStatus] = useState<DesktopUpdateStatus | null>(null);
  const [syncHubOpen, setSyncHubOpen] = useState(false);
  const [icsUrlDraft, setIcsUrlDraft] = useState(settings.icsFeedUrl ?? '');
  const [icsBusy, setIcsBusy] = useState(false);
  const [webdavUrl, setWebdavUrl] = useState(settings.webdavSync?.url ?? '');
  const [webdavUser, setWebdavUser] = useState(settings.webdavSync?.username ?? '');
  const [webdavPass, setWebdavPass] = useState(settings.webdavSync?.password ?? '');
  const [webdavBusy, setWebdavBusy] = useState(false);
  const [pwaInstallable, setPwaInstallable] = useState(false);

  useEffect(() => {
    return subscribePwaInstallable(setPwaInstallable);
  }, []);

  const hasUserData = !isDemoMode && (tasks.length > 0 || reviews.length > 0);
  const isTimeInDayRange = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return true;
    const mins = h * 60 + m;
    return mins >= settings.dayStartHour * 60 && mins <= settings.dayEndHour * 60;
  };
  const hasOutOfRangeCheckin = settings.checkinTimes.some((t) => !isTimeInDayRange(t));

  useEffect(() => {
    void refreshSnapshots();
  }, [refreshSnapshots]);

  useEffect(() => {
    const bridge = window.planDesktop;
    if (!bridge) return;
    void bridge.getState().then(setDesktopState);
    if (bridge.getUpdateStatus) {
      void bridge.getUpdateStatus().then(setUpdateStatus);
    }
    const unsubState = bridge.onStateChanged(setDesktopState);
    const unsubUpdate = bridge.onUpdateStatus?.(setUpdateStatus);
    return () => {
      unsubState();
      unsubUpdate?.();
    };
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

  const handleChooseAutoBackupDir = async () => {
    const dir = await window.planDesktop?.chooseBackupDir();
    if (!dir) return;
    updateSettings({ autoBackupDir: dir });
    const json = exportJson();
    const res = await window.planDesktop?.writeAutoBackup(
      dir,
      json,
      getLocalDateKey()
    );
    if (res?.ok) {
      try {
        const parsed = JSON.parse(json) as { exportedAt?: string };
        if (parsed.exportedAt) {
          updateSettings({ lastSyncExportedAt: parsed.exportedAt });
        }
      } catch {
        // ignore
      }
      pushToast('已设置双向同步目录并写入最新备份', 'success');
    } else {
      pushToast(`目录已保存，但测试写入失败：${res?.error ?? ''}`, 'warn');
    }
  };

  const handleRunAutoBackupNow = async () => {
    if (!settings.autoBackupDir) return;
    const json = exportJson();
    const res = await window.planDesktop?.writeAutoBackup(
      settings.autoBackupDir,
      json,
      getLocalDateKey()
    );
    if (res?.ok) {
      try {
        const parsed = JSON.parse(json) as { exportedAt?: string };
        if (parsed.exportedAt) {
          updateSettings({ lastSyncExportedAt: parsed.exportedAt });
        }
      } catch {
        // ignore
      }
      pushToast('已写入最新备份至同步目录', 'success');
    } else {
      pushToast(`备份失败：${res?.error ?? '请检查目录权限'}`, 'warn');
    }
  };

  const handleCheckAutoBackupPull = async () => {
    if (!settings.autoBackupDir || !window.planDesktop?.readAutoBackup) return;
    const res = await window.planDesktop.readAutoBackup(settings.autoBackupDir);
    if (!res.ok) {
      pushToast(res.error ?? '读取同步目录失败', 'warn');
      return;
    }
    if (!res.exists || !res.content) {
      pushToast('目录中暂无 plantodo-latest.json，可先点击「立即写入」', 'info');
      return;
    }
    try {
      const inspected = inspectBackupEnvelope(res.content);
      importJson(res.content);
      if (inspected.exportedAt) {
        updateSettings({ lastSyncExportedAt: inspected.exportedAt });
      }
      pushToast(
        `已保存本地快照并从同步目录导入（${inspected.taskCount} 项任务）`,
        'success'
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '目录备份校验失败', 'warn');
    }
  };

  const importIcsTextForNext7Days = (icsText: string) => {
    const today = getLocalDateKey();
    const endKey = addDays(today, 7);
    const parsed = parseIcsEvents(icsText, today, endKey);
    if (parsed.length === 0) {
      pushToast('近 7 天内未在日历中发现带具体时段的日程事件', 'info');
      return;
    }
    const { addedCount, skippedCount } = importCalendarEvents(parsed);
    if (addedCount > 0) {
      pushToast(
        `已导入近 7 天共 ${addedCount} 项固定日程/会议${skippedCount > 0 ? `（跳过 ${skippedCount} 项重复）` : ''}`,
        'success'
      );
    } else {
      pushToast(`这 ${skippedCount} 项日历事件已全部在日程中`, 'info');
    }
  };

  const handleImportIcsFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importIcsTextForNext7Days(text);
    } catch {
      pushToast('无法读取该 .ics 文件', 'warn');
    } finally {
      e.target.value = '';
    }
  };

  const handleSyncIcsFeedUrl = async () => {
    const trimmed = icsUrlDraft.trim();
    if (!trimmed) {
      pushToast('请先输入 .ics 日历订阅链接', 'warn');
      return;
    }
    setIcsBusy(true);
    updateSettings({ icsFeedUrl: trimmed });
    const res = await fetchIcsFeedText(trimmed);
    setIcsBusy(false);
    if (!res.ok || !res.text) {
      pushToast(res.error ?? '拉取日历订阅失败', 'warn');
      return;
    }
    importIcsTextForNext7Days(res.text);
  };

  const buildCurrentWebDavConfig = (): WebDavSyncConfig => ({
    enabled: Boolean(webdavUrl.trim()),
    url: webdavUrl.trim(),
    username: webdavUser.trim(),
    password: webdavPass,
    lastSyncedAt: settings.webdavSync?.lastSyncedAt ?? null,
  });

  const saveWebDavDraft = () => {
    const cfg = buildCurrentWebDavConfig();
    updateSettings({ webdavSync: cfg.url ? cfg : null });
    return cfg;
  };

  const handleTestWebDav = async () => {
    const cfg = saveWebDavDraft();
    setWebdavBusy(true);
    const res = await testWebDavConnection(cfg);
    setWebdavBusy(false);
    pushToast(res.message, res.ok ? 'success' : 'warn');
  };

  const handlePushWebDav = async () => {
    const cfg = saveWebDavDraft();
    setWebdavBusy(true);
    const json = exportJson();
    const res = await pushBackupToWebDav(cfg, json);
    setWebdavBusy(false);
    if (res.ok) {
      const nowIso = new Date().toISOString();
      updateSettings({
        webdavSync: { ...cfg, lastSyncedAt: nowIso },
        ...(res.exportedAt ? { lastSyncExportedAt: res.exportedAt } : {}),
      });
    }
    pushToast(res.message, res.ok ? 'success' : 'warn');
  };

  const handlePullWebDav = async () => {
    const cfg = saveWebDavDraft();
    setWebdavBusy(true);
    const res = await pullBackupFromWebDav(cfg);
    setWebdavBusy(false);
    if (!res.ok || !res.rawJson) {
      pushToast(res.message, 'warn');
      return;
    }
    try {
      importJson(res.rawJson);
      updateSettings({
        webdavSync: { ...cfg, lastSyncedAt: new Date().toISOString() },
        ...(res.exportedAt ? { lastSyncExportedAt: res.exportedAt } : {}),
      });
      pushToast(`已保存本地快照并同步：${res.message}`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '导入云端备份失败', 'warn');
    }
  };

  const shortcutItems = [
    { key: '1 – 5', desc: '切换左侧 5 个视图' },
    { key: 'Ctrl + K', desc: '全局搜索历史任务、备注、复盘日志与快捷指令' },
    { key: 'Q', desc: '随时唤起闪念速记窗（支持 45m @14:00 !core 语法）' },
    { key: 'C', desc: '打开全屏时钟（支持数字 / 翻页 / 专注 / 秒表）' },
    { key: 'Space', desc: '在今日页开始 / 暂停此刻专注或休息' },
    { key: '/ 或 N', desc: '快速聚焦当前页添加框' },
    { key: 'Ctrl + Z', desc: '撤销上一步删除或完成' },
    ...(desktopState
      ? [
          { key: desktopState.shortcut, desc: '全局一键唤起 / 隐藏客户端' },
          ...(desktopState.quickCaptureShortcut
            ? [
                {
                  key: desktopState.quickCaptureShortcut,
                  desc: '跨应用全局闪念速记（回车存入自动回到原窗口）',
                },
              ]
            : []),
        ]
      : []),
  ];

  return (
    <PageLayout>
      <PageHeader title="设置" subtitle="节奏、提醒、外观与本地数据" />

      <div className="space-y-6">
        {/* Card 1: Budget & Time */}
        <section aria-label="预算与时间">
          <h2 className="text-caption font-medium text-ink-3 mb-2.5 px-1">
            预算与时间
          </h2>
          <div className="card divide-y divide-rule/60 px-5">
            <div className="flex items-center justify-between gap-4 py-4">
              <div>
                <p className="text-body font-medium text-ink">每日默认预算</p>
                <p className="text-caption text-ink-3 mt-0.5">
                  规划新一天时的默认专注时长上限
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={settings.defaultBudgetMinutes <= MIN_BUDGET}
                  onClick={() =>
                    updateSettings({
                      defaultBudgetMinutes: Math.max(
                        MIN_BUDGET,
                        settings.defaultBudgetMinutes - BUDGET_STEP
                      ),
                    })
                  }
                  aria-label="减少默认预算"
                  className="btn-icon disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="num w-11 text-center text-body-sm font-medium text-ink">
                  {formatHM(settings.defaultBudgetMinutes)}
                </span>
                <button
                  type="button"
                  disabled={settings.defaultBudgetMinutes >= MAX_BUDGET}
                  onClick={() =>
                    updateSettings({
                      defaultBudgetMinutes: Math.min(
                        MAX_BUDGET,
                        settings.defaultBudgetMinutes + BUDGET_STEP
                      ),
                    })
                  }
                  aria-label="增加默认预算"
                  className="btn-icon disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 py-4">
              <div>
                <p className="text-body font-medium text-ink">白昼活跃时段</p>
                <p className="text-caption text-ink-3 mt-0.5">
                  节拍尺计算时间流逝的起止点
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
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
                  className="field num w-auto"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 5).map((h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, '0')}:00
                    </option>
                  ))}
                </select>
                <span className="text-caption text-ink-3">至</span>
                <select
                  aria-label="结束小时"
                  value={settings.dayEndHour}
                  onChange={(e) =>
                    updateSettings({ dayEndHour: Number(e.target.value) })
                  }
                  className="field num w-auto"
                >
                  {Array.from({ length: 10 }, (_, i) => i + 15).map((h) => (
                    <option key={h} value={h} disabled={h <= settings.dayStartHour}>
                      {String(h).padStart(2, '0')}:00
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 py-4">
              <div>
                <p className="text-body font-medium text-ink">完成时询问实际耗时</p>
                <p className="text-caption text-ink-3 mt-0.5">
                  未开启专注计时而直接勾选完成时，快捷记录真实用时
                </p>
              </div>
              <ToggleSwitch
                checked={settings.askActualOnComplete}
                onChange={() =>
                  updateSettings({
                    askActualOnComplete: !settings.askActualOnComplete,
                  })
                }
                ariaLabel="切换完成时询问实际耗时"
              />
            </div>

            <div className="flex items-center justify-between gap-4 py-4">
              <div>
                <p className="text-body font-medium text-ink">历史估时偏差修正</p>
                <p className="text-caption text-ink-3 mt-0.5">
                  基于近 14 天真实耗时系数，修正明日容量条与今日预计完工时间
                </p>
              </div>
              <ToggleSwitch
                checked={settings.useEstimationBias}
                onChange={() =>
                  updateSettings({
                    useEstimationBias: !settings.useEstimationBias,
                  })
                }
                ariaLabel="切换历史估时偏差修正"
              />
            </div>
          </div>
        </section>

        {/* Card 2: Alerts & Appearance */}
        <section aria-label="提醒与外观">
          <h2 className="text-caption font-medium text-ink-3 mb-2.5 px-1">
            提醒与外观
          </h2>
          <div className="card divide-y divide-rule/60 px-5">
            <div className="flex items-center justify-between gap-4 py-4">
              <div>
                <p className="text-body font-medium text-ink">桌面通知</p>
                <p className="text-caption text-ink-3 mt-0.5">
                  在核对与收尾节点发送系统提醒
                </p>
              </div>
              <ToggleSwitch
                checked={settings.notificationsEnabled}
                onChange={handleToggleNotifications}
                ariaLabel="切换桌面通知"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 py-4">
              <div>
                <p className="text-body font-medium text-ink">核对与收尾节点</p>
                <p className="text-caption text-ink-3 mt-0.5">
                  午间 · 下午 · 晚间收尾
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="time"
                  aria-label="午间进度核对"
                  value={settings.checkinTimes[0] ?? '13:00'}
                  onChange={(e) => handleCheckinChange(0, e.target.value)}
                  className="field num w-auto"
                />
                <input
                  type="time"
                  aria-label="下午冲刺提醒"
                  value={settings.checkinTimes[1] ?? '17:00'}
                  onChange={(e) => handleCheckinChange(1, e.target.value)}
                  className="field num w-auto"
                />
                <input
                  type="time"
                  aria-label="晚间收尾提醒"
                  value={settings.shutdownReminderTime}
                  onChange={(e) =>
                    updateSettings({ shutdownReminderTime: e.target.value })
                  }
                  className="field num w-auto"
                />
              </div>
              {hasOutOfRangeCheckin && (
                <p className="w-full text-caption text-amber">
                  提示：部分核对节点超出当前白昼活跃时段（
                  {String(settings.dayStartHour).padStart(2, '0')}:00–
                  {String(settings.dayEndHour).padStart(2, '0')}:00），将不会在节拍尺上显示刻度。
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 py-4">
              <div>
                <p className="text-body font-medium text-ink">界面主题</p>
                <p className="text-caption text-ink-3 mt-0.5">
                  宣纸浅色、松烟深色或跟随系统
                </p>
              </div>
              <div className="inline-flex rounded-[var(--radius-ctl)] bg-sunken p-1 border border-rule/70">
                {(
                  [
                    ['light', '浅色'],
                    ['dark', '深色'],
                    ['system', '系统'],
                  ] as Array<[ThemeMode, string]>
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => updateSettings({ theme: mode })}
                    className={`h-7 px-3 text-caption font-medium rounded-[5px] transition-all cursor-pointer ${
                      settings.theme === mode
                        ? 'bg-surface text-ink shadow-card'
                        : 'text-ink-3 hover:text-ink-2'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Card 3: Desktop Client (Electron only) */}
        {desktopState && (
          <section aria-label="桌面客户端">
            <h2 className="text-caption font-medium text-ink-3 mb-2.5 px-1">
              桌面客户端
            </h2>
            <div className="card divide-y divide-rule/60 px-5">
              <div className="flex items-center justify-between gap-4 py-4">
                <div>
                  <p className="text-body font-medium text-ink">迷你专注悬浮条</p>
                  <p className="text-caption text-ink-3 mt-0.5">
                    收缩为屏幕角落小条，仅保留当前任务与倒计时
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void window.planDesktop?.toggleMiniMode()}
                  className="btn btn-ghost text-accent shrink-0"
                >
                  进入迷你模式
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 py-4">
                <div>
                  <p className="text-body font-medium text-ink">窗口置顶</p>
                  <p className="text-caption text-ink-3 mt-0.5">
                    常驻屏幕最前，关闭窗口最小化到托盘
                  </p>
                </div>
                <ToggleSwitch
                  checked={desktopState.alwaysOnTop}
                  onChange={async () => {
                    const next = await window.planDesktop?.toggleAlwaysOnTop();
                    if (next) {
                      setDesktopState(next);
                      pushToast(
                        next.alwaysOnTop ? '已开启窗口置顶' : '已取消窗口置顶',
                        'info'
                      );
                    }
                  }}
                  ariaLabel="切换窗口置顶"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 py-4">
                <div className="min-w-0 flex-1">
                  <p className="text-body font-medium text-ink">
                    同步目录双向守护
                  </p>
                  <p className="text-caption text-ink-3 mt-0.5 truncate">
                    {settings.autoBackupDir
                      ? `目录：${settings.autoBackupDir}`
                      : '可选 OneDrive / 坚果云目录，收尾自动写出、启动自动感知另一台电脑的新备份'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleChooseAutoBackupDir()}
                    className="btn btn-ghost text-accent"
                  >
                    {settings.autoBackupDir ? '更换目录' : '选择目录'}
                  </button>
                  {settings.autoBackupDir && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleRunAutoBackupNow()}
                        className="btn btn-ghost"
                      >
                        立即写入
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCheckAutoBackupPull()}
                        className="btn btn-ghost text-accent"
                      >
                        检查并拉取
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateSettings({ autoBackupDir: null });
                          pushToast('已关闭自动目录同步', 'info');
                        }}
                        className="btn btn-danger"
                      >
                        取消
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 py-4">
                <div>
                  <p className="text-body font-medium text-ink">退出客户端</p>
                  <p className="num text-caption text-ink-3 mt-0.5">
                    v{desktopState.version}
                    {desktopState.buildCommit ? ` (${desktopState.buildCommit})` : ''}
                    {desktopState.isPortable ? ' · 便携版' : ' · 安装版'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => window.planDesktop?.quit()}
                  className="btn btn-danger"
                >
                  彻底退出
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Card 3.5: BYOS Sync (WebDAV), Calendar ICS Feed & PWA Install */}
        <section aria-label="跨端同步与日历连接">
          <h2 className="text-caption font-medium text-ink-3 mb-2.5 px-1">
            跨端同步与日历连接
          </h2>
          <div className="card divide-y divide-rule/60 px-5">
            <div className="py-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-body font-medium text-ink inline-flex items-center gap-1.5">
                    <Cloud className="h-3.5 w-3.5 text-accent" />
                    WebDAV 无账号同步 &amp; 只读日历（.ics）
                  </p>
                  <p className="text-caption text-ink-3 mt-0.5">
                    零账号、纯本地优先：接入坚果云/Nextcloud WebDAV 或导入会议日历自动扣减净专注预算
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="toggle-sync-hub-btn"
                  onClick={() => setSyncHubOpen((prev) => !prev)}
                  className="btn border border-rule bg-surface text-ink-2 hover:bg-sunken hover:text-ink shrink-0"
                >
                  {syncHubOpen ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" />
                      收起配置
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      展开配置
                    </>
                  )}
                </button>
              </div>

              {syncHubOpen && (
                <div
                  data-testid="sync-hub-panel"
                  className="mt-4 pt-4 border-t border-rule/60 space-y-5"
                >
                  {/* Read-only Calendar ICS Import / Subscription */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-body-sm font-semibold text-ink">
                        <Calendar className="h-3.5 w-3.5 text-accent" />
                        只读日历导入 / 订阅（.ics）
                      </span>
                      <button
                        type="button"
                        data-testid="ics-import-btn"
                        onClick={() => icsInputRef.current?.click()}
                        className="btn border border-rule bg-surface h-7 px-2.5 text-caption text-accent hover:bg-accent-tint"
                      >
                        <Upload className="h-3 w-3" />
                        导入 .ics 文件
                      </button>
                      <input
                        ref={icsInputRef}
                        type="file"
                        data-testid="ics-file-input"
                        accept=".ics,text/calendar"
                        onChange={handleImportIcsFile}
                        className="hidden"
                      />
                    </div>
                    <p className="text-caption text-ink-3">
                      导入近 7 天的固定会议/日程作为时间轴斜纹占位块，不占用专注产出，并支持一键扣减净专注预算。
                    </p>
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <input
                        type="url"
                        value={icsUrlDraft}
                        onChange={(e) => setIcsUrlDraft(e.target.value)}
                        placeholder="粘贴只读 .ics 订阅链接（https:// 或 webcal://）..."
                        className="field flex-1 text-body-sm"
                      />
                      <button
                        type="button"
                        disabled={icsBusy || !icsUrlDraft.trim()}
                        onClick={() => void handleSyncIcsFeedUrl()}
                        className="btn btn-primary shrink-0"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${icsBusy ? 'animate-spin' : ''}`}
                        />
                        {icsBusy ? '拉取中...' : '拉取近 7 天'}
                      </button>
                    </div>
                  </div>

                  {/* WebDAV BYOS Sync */}
                  <div className="pt-4 border-t border-rule/60 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-body-sm font-semibold text-ink">
                        <Cloud className="h-3.5 w-3.5 text-accent" />
                        WebDAV 自托管同步（坚果云 / Nextcloud / Alist）
                      </span>
                      {settings.webdavSync?.lastSyncedAt && (
                        <span className="num text-[11px] text-ink-3">
                          上次同步：
                          {new Date(settings.webdavSync.lastSyncedAt).toLocaleString(
                            'zh-CN',
                            {
                              month: '2-digit',
                              day: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            }
                          )}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="url"
                        value={webdavUrl}
                        onChange={(e) => setWebdavUrl(e.target.value)}
                        placeholder="WebDAV 目录 URL（如 https://dav.jianguoyun.com/dav/PlanTodo/）"
                        className="field sm:col-span-2 text-body-sm"
                      />
                      <input
                        type="text"
                        value={webdavUser}
                        onChange={(e) => setWebdavUser(e.target.value)}
                        placeholder="用户名 / 邮箱"
                        className="field text-body-sm"
                      />
                      <input
                        type="password"
                        value={webdavPass}
                        onChange={(e) => setWebdavPass(e.target.value)}
                        placeholder="应用专用密码（仅存于本机）"
                        className="field text-body-sm"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={webdavBusy || !webdavUrl.trim()}
                        onClick={() => void handleTestWebDav()}
                        className="btn border border-rule bg-surface text-ink-2 hover:bg-sunken hover:text-ink"
                      >
                        测试连接
                      </button>
                      <button
                        type="button"
                        disabled={webdavBusy || !webdavUrl.trim()}
                        onClick={() => void handlePushWebDav()}
                        className="btn btn-primary"
                      >
                        推送至云端
                      </button>
                      <button
                        type="button"
                        disabled={webdavBusy || !webdavUrl.trim()}
                        onClick={() => void handlePullWebDav()}
                        className="btn border border-rule bg-surface text-accent hover:bg-accent-tint"
                      >
                        拉取云端备份
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {pwaInstallable && !desktopState && (
              <div className="flex items-center justify-between gap-4 py-4">
                <div>
                  <p className="text-body font-medium text-ink inline-flex items-center gap-1.5">
                    <Smartphone className="h-3.5 w-3.5 text-accent" />
                    安装为离线 PWA 应用
                  </p>
                  <p className="text-caption text-ink-3 mt-0.5">
                    添加到手机/电脑主屏幕，支持断网打开与长按图标 3 秒闪念速记
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const outcome = await promptPwaInstall();
                    if (outcome === 'accepted') {
                      pushToast('已发起 PWA 应用安装', 'success');
                    }
                  }}
                  className="btn btn-primary shrink-0"
                >
                  立即安装
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Card 4: Local Data */}
        <section aria-label="本地数据">
          <h2 className="text-caption font-medium text-ink-3 mb-2.5 px-1">
            本地数据
          </h2>
          <div className="card divide-y divide-rule/60 px-5">
            <div className="flex flex-wrap items-center justify-between gap-4 py-4">
              <div>
                <p className="text-body font-medium text-ink">备份与示例</p>
                <p className="text-caption text-ink-3 mt-0.5">
                  数据仅保存在本机 IndexedDB
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExport}
                  className="btn btn-primary"
                >
                  导出 JSON
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn border border-rule bg-surface text-ink-2 hover:bg-sunken hover:text-ink"
                >
                  恢复备份
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportFile}
                  className="hidden"
                />
                {confirmLoadDemo ? (
                  <div className="inline-flex items-center gap-1.5 rounded-[var(--radius-ctl)] bg-amber-tint px-2 py-1">
                    <span className="text-caption text-amber">覆盖当前数据？</span>
                    <button
                      type="button"
                      onClick={() => {
                        loadDemoData();
                        setConfirmLoadDemo(false);
                        pushToast('已自动保存原数据快照并载入示例计划', 'success');
                      }}
                      className="btn h-6 px-2 text-caption bg-amber-bar text-white hover:opacity-90"
                    >
                      确认覆盖
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmLoadDemo(false)}
                      className="btn btn-ghost h-6 px-2 text-caption"
                    >
                      取消
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (hasUserData) {
                        setConfirmLoadDemo(true);
                      } else {
                        loadDemoData();
                        pushToast('已载入示例计划与近 10 天复盘记录', 'success');
                      }
                    }}
                    className="btn border border-rule bg-surface text-ink-2 hover:bg-sunken hover:text-ink"
                  >
                    载入示例
                  </button>
                )}
              </div>
            </div>

            <div className="py-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-body font-medium text-ink inline-flex items-center gap-1.5">
                    <History className="h-3.5 w-3.5 text-ink-3" />
                    本地快照
                  </p>
                  <p className="text-caption text-ink-3 mt-0.5">
                    升级、导入或清空前自动保留最近 5 份快照，可一键回滚
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await createManualSnapshot();
                    pushToast('已保存当前计划快照', 'success');
                  }}
                  className="btn btn-ghost text-accent shrink-0"
                >
                  保存快照
                </button>
              </div>

              {snapshots.length > 0 && (
                <div className="mt-3 divide-y divide-rule/50 rounded-[var(--radius-ctl)] bg-sunken/70 border border-rule/70 px-3.5">
                  {snapshots.map((snap) => (
                    <div
                      key={snap.id}
                      data-testid="snapshot-row"
                      className="flex items-center justify-between gap-3 py-2.5 text-caption"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-ink">
                          <span className="font-medium">
                            {SNAPSHOT_REASON_LABELS[snap.reason]}
                          </span>
                          <span className="num text-ink-3">
                            {new Date(snap.createdAt).toLocaleString('zh-CN', {
                              month: '2-digit',
                              day: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="num text-ink-3 mt-0.5">
                          {snap.taskCount} 项任务 · {snap.reviewCount} 条复盘 · Schema v
                          {snap.schemaVersion}
                        </p>
                      </div>
                      {confirmRestoreId === snap.id ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await restoreFromSnapshot(snap.id);
                              setConfirmRestoreId(null);
                              if (ok) {
                                pushToast('已回滚至所选快照', 'success');
                              }
                            }}
                            className="btn btn-primary h-7 px-2.5 text-caption"
                          >
                            确认回滚
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRestoreId(null)}
                            className="btn btn-ghost h-7 px-2 text-caption"
                          >
                            取消
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRestoreId(snap.id)}
                          className="btn border border-rule bg-surface h-7 px-2.5 text-caption text-accent hover:bg-accent-tint shrink-0"
                        >
                          <RotateCcw className="h-3 w-3" />
                          回滚
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-4 py-4">
              <div>
                <p className="text-body font-medium text-ink">清空本地数据</p>
                <p className="text-caption text-ink-3 mt-0.5">
                  删除所有任务与历史复盘记录
                </p>
              </div>
              {confirmClear ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      await clearAllData();
                      setConfirmClear(false);
                      pushToast('已清空所有本地数据', 'info');
                    }}
                    className="btn btn-danger"
                  >
                    确认清空
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="btn btn-ghost"
                  >
                    取消
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="btn btn-danger"
                >
                  清空数据
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Card 5: Keyboard Shortcuts Reference */}
        <section aria-label="快捷键">
          <h2 className="text-caption font-medium text-ink-3 mb-2.5 px-1">
            快捷键
          </h2>
          <div className="card divide-y divide-rule/50 px-5">
            {shortcutItems.map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 py-3 text-body-sm"
              >
                <span className="text-ink-2">{item.desc}</span>
                <kbd className="num rounded-[5px] bg-sunken border border-rule px-2 py-0.5 text-caption font-medium text-ink shrink-0">
                  {item.key}
                </kbd>
              </div>
            ))}
          </div>
        </section>

        {/* Card 6: About & Build Info */}
        <section aria-label="关于">
          <h2 className="text-caption font-medium text-ink-3 mb-2.5 px-1">
            关于
          </h2>
          <div className="card divide-y divide-rule/60 px-5">
            <div className="flex items-center justify-between gap-4 py-4">
              <div>
                <p className="text-body font-medium text-ink">PlanTodo · 日计</p>
                <p className="text-caption text-ink-3 mt-0.5">
                  本地优先 · 现实预算 · 白昼节拍 · 晚间收尾
                </p>
              </div>
              <span
                data-testid="about-version"
                className="num text-caption text-ink-2 bg-sunken border border-rule/70 rounded-[5px] px-2.5 py-1"
              >
                v{desktopState?.version ?? __APP_VERSION__} (
                {desktopState?.buildCommit ?? __BUILD_COMMIT__})
              </span>
            </div>

            {desktopState && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-4 py-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-body font-medium text-ink">版本更新</p>
                    <p className="text-caption text-ink-3 mt-0.5">
                      {updateStatus?.message ??
                        (desktopState.isPortable
                          ? '便携版支持检查新版并一键跳转 GitHub 下载页'
                          : '从 GitHub Release 检查并后台下载新版安装包')}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {(updateStatus?.phase === 'downloaded' ||
                      updateStatus?.phase === 'available') && (
                      <button
                        type="button"
                        onClick={() => void window.planDesktop?.installUpdate?.()}
                        className="btn btn-primary"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {updateStatus.phase === 'downloaded'
                          ? `重启更新 v${updateStatus.latestVersion}`
                          : `前往下载 v${updateStatus.latestVersion}`}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={
                        updateStatus?.phase === 'checking' ||
                        updateStatus?.phase === 'downloading'
                      }
                      onClick={async () => {
                        const res = await window.planDesktop?.checkForUpdates?.();
                        if (res) {
                          setUpdateStatus(res);
                          if (res.phase === 'up_to_date') {
                            pushToast('当前已是最新版本', 'info');
                          } else if (res.phase === 'error' && res.message) {
                            pushToast(res.message, 'warn');
                          }
                        }
                      }}
                      className="btn btn-ghost"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${
                          updateStatus?.phase === 'checking' ||
                          updateStatus?.phase === 'downloading'
                            ? 'animate-spin'
                            : ''
                        }`}
                      />
                      {updateStatus?.phase === 'downloading'
                        ? `下载中 ${updateStatus.percent ?? 0}%`
                        : updateStatus?.phase === 'checking'
                          ? '检查中...'
                          : '检查更新'}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 py-4">
                  <div>
                    <p className="text-body font-medium text-ink">自动检查新版本</p>
                    <p className="text-caption text-ink-3 mt-0.5">
                      启动后静默检查 GitHub Release，绝不未经同意自动重启
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={settings.autoCheckUpdates ?? true}
                    onChange={() =>
                      updateSettings({
                        autoCheckUpdates: !(settings.autoCheckUpdates ?? true),
                      })
                    }
                    ariaLabel="切换自动检查新版本"
                  />
                </div>
              </>
            )}
          </div>
        </section>
      </div>
    </PageLayout>
  );
}

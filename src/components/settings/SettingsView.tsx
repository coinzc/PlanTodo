import { useEffect, useRef, useState } from 'react';
import { Download, History, Minus, Plus, RefreshCw, RotateCcw } from 'lucide-react';
import type { DesktopBridgeState, DesktopUpdateStatus } from '@/types/desktop';
import { SNAPSHOT_REASON_LABELS, type ThemeMode } from '@/types/domain';
import { usePlanStore } from '@/store/usePlanStore';
import { formatHM, getLocalDateKey } from '@/utils/date';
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
  const settings = usePlanStore((s) => s.settings);
  const updateSettings = usePlanStore((s) => s.updateSettings);
  const exportJson = usePlanStore((s) => s.exportJson);
  const importJson = usePlanStore((s) => s.importJson);
  const loadDemoData = usePlanStore((s) => s.loadDemoData);
  const clearAllData = usePlanStore((s) => s.clearAllData);
  const snapshots = usePlanStore((s) => s.snapshots);
  const refreshSnapshots = usePlanStore((s) => s.refreshSnapshots);
  const createManualSnapshot = usePlanStore((s) => s.createManualSnapshot);
  const restoreFromSnapshot = usePlanStore((s) => s.restoreFromSnapshot);
  const pushToast = usePlanStore((s) => s.pushToast);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [desktopState, setDesktopState] = useState<DesktopBridgeState | null>(null);
  const [updateStatus, setUpdateStatus] = useState<DesktopUpdateStatus | null>(null);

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
    const res = await window.planDesktop?.writeAutoBackup(
      dir,
      exportJson(),
      getLocalDateKey()
    );
    if (res?.ok) {
      pushToast('已设置自动备份目录并写入最新备份', 'success');
    } else {
      pushToast(`目录已保存，但测试写入失败：${res?.error ?? ''}`, 'warn');
    }
  };

  const handleRunAutoBackupNow = async () => {
    if (!settings.autoBackupDir) return;
    const res = await window.planDesktop?.writeAutoBackup(
      settings.autoBackupDir,
      exportJson(),
      getLocalDateKey()
    );
    if (res?.ok) {
      pushToast('已写入最新备份至同步目录', 'success');
    } else {
      pushToast(`备份失败：${res?.error ?? '请检查目录权限'}`, 'warn');
    }
  };

  const shortcutItems = [
    { key: '1 – 5', desc: '切换左侧 5 个视图' },
    { key: 'C', desc: '打开全屏时钟（支持数字 / 翻页 / 专注 / 秒表）' },
    { key: 'Space', desc: '在今日页开始 / 暂停此刻专注' },
    { key: '/ 或 N', desc: '快速聚焦当前页添加框' },
    { key: 'Ctrl + Z', desc: '撤销上一步删除或完成' },
    ...(desktopState
      ? [{ key: desktopState.shortcut, desc: '全局一键唤起 / 隐藏客户端' }]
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
                    收尾自动静默备份
                  </p>
                  <p className="text-caption text-ink-3 mt-0.5 truncate">
                    {settings.autoBackupDir
                      ? `目录：${settings.autoBackupDir}`
                      : '可选 OneDrive / 坚果云目录，每次晚间收尾后自动写入 JSON'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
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
                        立即备份
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateSettings({ autoBackupDir: null });
                          pushToast('已关闭自动目录备份', 'info');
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
              <div className="flex flex-wrap items-center gap-1.5">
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
                  className="btn btn-ghost"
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
                <button
                  type="button"
                  onClick={() => {
                    loadDemoData();
                    pushToast('已载入示例计划与复盘数据', 'success');
                  }}
                  className="btn btn-ghost"
                >
                  载入示例
                </button>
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
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await restoreFromSnapshot(snap.id);
                          if (ok) {
                            pushToast('已回滚至所选快照', 'success');
                          }
                        }}
                        className="btn btn-ghost h-7 px-2.5 text-caption text-accent shrink-0"
                      >
                        <RotateCcw className="h-3 w-3" />
                        回滚
                      </button>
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

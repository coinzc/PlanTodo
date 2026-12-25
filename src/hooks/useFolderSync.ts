import { useCallback, useEffect, useRef, useState } from 'react';
import { usePlanStore } from '@/store/usePlanStore';
import {
  inspectBackupEnvelope,
  isRemoteBackupNewer,
} from '@/storage/syncAdapter';

export interface PendingFolderSync {
  exportedAt: string;
  taskCount: number;
  reviewCount: number;
  rawJson: string;
}

/**
 * Watches the configured Electron autoBackupDir (e.g. OneDrive / Nutstore / iCloud)
 * on startup and window focus. When a newer `plantodo-latest.json` from another device
 * is detected, surfaces a non-intrusive confirmation prompt instead of overwriting silently.
 */
export function useFolderSync() {
  const hydrated = usePlanStore((s) => s.hydrated);
  const autoBackupDir = usePlanStore((s) => s.settings.autoBackupDir);
  const lastSyncExportedAt = usePlanStore((s) => s.settings.lastSyncExportedAt);
  const importJson = usePlanStore((s) => s.importJson);
  const updateSettings = usePlanStore((s) => s.updateSettings);
  const pushToast = usePlanStore((s) => s.pushToast);

  const [pendingSync, setPendingSync] = useState<PendingFolderSync | null>(null);
  const dismissedTimestampRef = useRef<string | null>(null);
  const lastCheckMsRef = useRef<number>(0);

  const checkNow = useCallback(
    async (force = false) => {
      const bridge = window.planDesktop;
      if (!hydrated || !autoBackupDir || !bridge?.readAutoBackup) return false;
      const nowMs = Date.now();
      if (!force && nowMs - lastCheckMsRef.current < 25_000) return false;
      lastCheckMsRef.current = nowMs;

      const res = await bridge.readAutoBackup(autoBackupDir);
      if (!res.ok || !res.exists || !res.content) return false;

      const remoteTs =
        res.exportedAt ??
        (typeof res.mtimeMs === 'number'
          ? new Date(res.mtimeMs).toISOString()
          : null);
      if (!remoteTs) return false;
      if (dismissedTimestampRef.current === remoteTs) return false;
      if (!isRemoteBackupNewer(remoteTs, lastSyncExportedAt)) return false;

      try {
        const inspected = inspectBackupEnvelope(res.content);
        setPendingSync({
          exportedAt: inspected.exportedAt ?? remoteTs,
          taskCount: inspected.taskCount,
          reviewCount: inspected.reviewCount,
          rawJson: res.content,
        });
        return true;
      } catch {
        return false;
      }
    },
    [hydrated, autoBackupDir, lastSyncExportedAt]
  );

  useEffect(() => {
    if (!hydrated || !autoBackupDir) {
      setPendingSync(null);
      return;
    }
    void checkNow(true);

    const onFocus = () => {
      void checkNow(false);
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [hydrated, autoBackupDir, checkNow]);

  const applyPendingSync = useCallback(() => {
    if (!pendingSync) return;
    try {
      importJson(pendingSync.rawJson);
      updateSettings({ lastSyncExportedAt: pendingSync.exportedAt });
      setPendingSync(null);
      pushToast('已先保存本地快照，并完成同步目录最新数据导入', 'success');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : '导入同步目录数据失败',
        'warn'
      );
    }
  }, [pendingSync, importJson, updateSettings, pushToast]);

  const dismissPendingSync = useCallback(() => {
    if (pendingSync) {
      dismissedTimestampRef.current = pendingSync.exportedAt;
    }
    setPendingSync(null);
  }, [pendingSync]);

  return {
    pendingSync,
    checkNow,
    applyPendingSync,
    dismissPendingSync,
  };
}

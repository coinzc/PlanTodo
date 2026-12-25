import type { PlanData, WebDavSyncConfig } from '@/types/domain';
import { parseBackup } from '@/storage/repository';

export interface InspectedBackup {
  exportedAt: string | null;
  taskCount: number;
  reviewCount: number;
  data: PlanData;
}

export interface SyncActionResult {
  ok: boolean;
  message: string;
  inspected?: InspectedBackup;
  rawJson?: string;
  exportedAt?: string;
}

/**
 * Validates raw backup JSON and extracts metadata without mutating store state.
 */
export function inspectBackupEnvelope(rawJson: string): InspectedBackup {
  const data = parseBackup(rawJson);
  let exportedAt: string | null = null;
  try {
    const parsed = JSON.parse(rawJson) as { exportedAt?: unknown };
    if (typeof parsed.exportedAt === 'string' && parsed.exportedAt) {
      exportedAt = parsed.exportedAt;
    }
  } catch {
    // parseBackup already threw if invalid JSON
  }
  return {
    exportedAt,
    taskCount: data.tasks.length,
    reviewCount: data.reviews.length,
    data,
  };
}

/**
 * Returns true if remote backup timestamp is meaningfully newer (> 2s) than local sync watermark.
 */
export function isRemoteBackupNewer(
  remoteExportedAt: string | null | undefined,
  localWatermark: string | null | undefined
): boolean {
  if (!remoteExportedAt) return false;
  const remoteMs = Date.parse(remoteExportedAt);
  if (Number.isNaN(remoteMs)) return false;
  if (!localWatermark) return true;
  const localMs = Date.parse(localWatermark);
  if (Number.isNaN(localMs)) return true;
  return remoteMs - localMs > 2000;
}

/**
 * Normalizes a WebDAV base URL to the target `plantodo-latest.json` endpoint.
 */
export function resolveWebDavBackupUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/\.json$/i.test(trimmed)) return trimmed;
  return `${trimmed.replace(/\/+$/, '')}/plantodo-latest.json`;
}

function encodeBasicAuth(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  let bin = '';
  for (const b of bytes) {
    bin += String.fromCharCode(b);
  }
  return `Basic ${btoa(bin)}`;
}

async function performRemoteFetch(req: {
  url: string;
  method?: 'GET' | 'PUT' | 'HEAD' | 'OPTIONS' | 'PROPFIND';
  headers?: Record<string, string>;
  body?: string;
}): Promise<{ ok: boolean; status: number; text: string; error?: string }> {
  if (window.planDesktop?.fetchRemote) {
    return window.planDesktop.fetchRemote(req);
  }
  try {
    const res = await fetch(req.url, {
      method: req.method ?? 'GET',
      headers: req.headers,
      body: req.method === 'PUT' ? req.body : undefined,
    });
    const text = req.method === 'HEAD' ? '' : await res.text();
    return { ok: res.ok, status: res.status, text };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      text: '',
      error:
        err instanceof Error
          ? `${err.message}（若 Web 端遇到跨域限制，建议使用桌面客户端）`
          : '网络请求失败',
    };
  }
}

export async function testWebDavConnection(
  config: WebDavSyncConfig
): Promise<SyncActionResult> {
  const targetUrl = resolveWebDavBackupUrl(config.url);
  if (!targetUrl) {
    return { ok: false, message: '请先填写 WebDAV 目录地址' };
  }
  const headers: Record<string, string> = {};
  if (config.username || config.password) {
    headers.Authorization = encodeBasicAuth(config.username, config.password);
  }
  // Check base URL or target file with OPTIONS/HEAD/GET
  const baseUrl = targetUrl.replace(/\/plantodo-latest\.json$/i, '/');
  const res = await performRemoteFetch({
    url: baseUrl,
    method: 'OPTIONS',
    headers,
  });
  if (res.ok || res.status === 200 || res.status === 204 || res.status === 207) {
    return { ok: true, message: 'WebDAV 连接正常，可随时推送或拉取备份' };
  }
  if (res.status === 401 || res.status === 403) {
    return { ok: false, message: `鉴权失败（HTTP ${res.status}），请检查用户名或应用专用密码` };
  }
  return {
    ok: false,
    message: res.error
      ? `连接失败：${res.error}`
      : `服务器返回 HTTP ${res.status}`,
  };
}

export async function pushBackupToWebDav(
  config: WebDavSyncConfig,
  jsonContent: string
): Promise<SyncActionResult> {
  const targetUrl = resolveWebDavBackupUrl(config.url);
  if (!targetUrl) {
    return { ok: false, message: '请先填写 WebDAV 目录地址' };
  }
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
  };
  if (config.username || config.password) {
    headers.Authorization = encodeBasicAuth(config.username, config.password);
  }
  const res = await performRemoteFetch({
    url: targetUrl,
    method: 'PUT',
    headers,
    body: jsonContent,
  });
  if (res.ok || res.status === 200 || res.status === 201 || res.status === 204) {
    let exportedAt: string | undefined;
    try {
      const parsed = JSON.parse(jsonContent) as { exportedAt?: string };
      exportedAt = parsed.exportedAt;
    } catch {
      // ignore
    }
    return {
      ok: true,
      message: '已推送最新本地备份至 WebDAV',
      exportedAt,
    };
  }
  return {
    ok: false,
    message: res.error
      ? `推送失败：${res.error}`
      : `推送失败（HTTP ${res.status}）`,
  };
}

export async function pullBackupFromWebDav(
  config: WebDavSyncConfig
): Promise<SyncActionResult> {
  const targetUrl = resolveWebDavBackupUrl(config.url);
  if (!targetUrl) {
    return { ok: false, message: '请先填写 WebDAV 目录地址' };
  }
  const headers: Record<string, string> = {};
  if (config.username || config.password) {
    headers.Authorization = encodeBasicAuth(config.username, config.password);
  }
  const res = await performRemoteFetch({
    url: targetUrl,
    method: 'GET',
    headers,
  });
  if (!res.ok) {
    return {
      ok: false,
      message:
        res.status === 404
          ? '云端尚未找到 plantodo-latest.json，请先从另一端推送一次备份'
          : res.error
            ? `拉取失败：${res.error}`
            : `拉取失败（HTTP ${res.status}）`,
    };
  }
  try {
    const inspected = inspectBackupEnvelope(res.text);
    return {
      ok: true,
      message: `已获取云端备份（${inspected.taskCount} 项任务 · ${inspected.reviewCount} 条复盘）`,
      inspected,
      rawJson: res.text,
      exportedAt: inspected.exportedAt ?? undefined,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : '云端备份文件校验失败',
    };
  }
}

export async function fetchIcsFeedText(
  url: string
): Promise<{ ok: boolean; text?: string; error?: string }> {
  const cleanUrl = url.trim().replace(/^webcal:\/\//i, 'https://');
  if (!cleanUrl) {
    return { ok: false, error: '请输入有效的 .ics 日历订阅链接' };
  }
  const res = await performRemoteFetch({
    url: cleanUrl,
    method: 'GET',
  });
  if (!res.ok) {
    return {
      ok: false,
      error: res.error ?? `日历订阅返回 HTTP ${res.status}`,
    };
  }
  if (!res.text.includes('BEGIN:VCALENDAR')) {
    return { ok: false, error: '返回内容不是有效的 iCalendar (.ics) 格式' };
  }
  return { ok: true, text: res.text };
}

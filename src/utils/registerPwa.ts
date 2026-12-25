interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type InstallListener = (installable: boolean) => void;

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<InstallListener>();

function notifyListeners(): void {
  const available = deferredPrompt !== null;
  for (const fn of listeners) {
    fn(available);
  }
}

export function isPwaInstallAvailable(): boolean {
  return deferredPrompt !== null;
}

export function subscribePwaInstallable(listener: InstallListener): () => void {
  listeners.add(listener);
  listener(deferredPrompt !== null);
  return () => listeners.delete(listener);
}

export async function promptPwaInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) return 'unavailable';
  const evt = deferredPrompt;
  deferredPrompt = null;
  notifyListeners();
  await evt.prompt();
  const choice = await evt.userChoice;
  return choice.outcome;
}

/**
 * Registers the offline Service Worker and listens for PWA install prompts.
 * Intentionally skipped inside Electron desktop (`window.planDesktop`) and non-secure non-localhost origins.
 */
export function registerPwa(): void {
  if (typeof window === 'undefined') return;
  if (window.planDesktop) return;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notifyListeners();
  });

  if (!('serviceWorker' in navigator)) return;
  const isSecureContext =
    window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';
  if (!isSecureContext) return;

  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js').catch(() => {
      // Non-fatal in dev or restricted WebViews
    });
  });
}

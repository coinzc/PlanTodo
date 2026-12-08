import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rcedit } from 'rcedit';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

/**
 * electron-builder afterPack hook:
 * Embeds build/icon.ico and Windows executable metadata using Electron's rcedit
 * without requiring elevated symlink privileges for winCodeSign's macOS dylibs.
 */
export default async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;

  const exeName = `${context.packager.appInfo.productFilename}.exe`;
  const exePath = path.join(context.appOutDir, exeName);
  const iconPath = path.join(rootDir, 'build', 'icon.ico');
  const version = context.packager.appInfo.version;

  await rcedit(exePath, {
    icon: iconPath,
    'file-version': version,
    'product-version': version,
    'version-string': {
      ProductName: 'PlanTodo',
      FileDescription: 'PlanTodo · 日计',
      CompanyName: 'coinzc',
      InternalName: 'PlanTodo',
      OriginalFilename: exeName,
    },
  });

  console.log(`Embedded Google Flow icon & metadata into ${exePath}`);
}

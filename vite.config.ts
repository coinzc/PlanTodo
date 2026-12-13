import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function resolveBuildMeta(): { version: string; commit: string } {
  let version = '0.4.0-beta.1';
  try {
    const pkgRaw = fs.readFileSync(
      fileURLToPath(new URL('./package.json', import.meta.url)),
      'utf-8'
    );
    const pkg = JSON.parse(pkgRaw) as { version?: string };
    if (pkg.version) version = pkg.version;
  } catch {
    // Fallback to default version
  }

  let commit = process.env.PLANTODO_BUILD_COMMIT ?? '';
  if (!commit) {
    try {
      commit = execSync('git rev-parse --short HEAD', {
        stdio: ['ignore', 'pipe', 'ignore'],
      })
        .toString()
        .trim();
    } catch {
      commit = 'dev';
    }
  }
  return { version, commit: commit || 'dev' };
}

const buildMeta = resolveBuildMeta();

function emitBuildInfoPlugin(): Plugin {
  return {
    name: 'plantodo-build-info',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'build-info.json',
        source: JSON.stringify(
          {
            version: buildMeta.version,
            buildCommit: buildMeta.commit,
            builtAt: new Date().toISOString(),
          },
          null,
          2
        ),
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), emitBuildInfoPlugin()],
  define: {
    __APP_VERSION__: JSON.stringify(buildMeta.version),
    __BUILD_COMMIT__: JSON.stringify(buildMeta.commit),
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    exclude: ['e2e/**', 'node_modules/**', 'dist/**', 'release/**'],
  },
});

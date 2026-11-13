import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { execSync } from 'child_process';
import { readFileSync } from 'fs';

function resolveVersionInfo() {
  let pkgVersion = '0.1.0';
  try {
    const pkg = JSON.parse(
      readFileSync(new URL('./package.json', import.meta.url), 'utf-8')
    );
    if (pkg?.version) pkgVersion = pkg.version;
  } catch {
    // Non-fatal
  }

  let commitCount = 0;
  try {
    commitCount = parseInt(
      execSync('git rev-list --count HEAD', {
        stdio: ['ignore', 'pipe', 'ignore'],
      })
        .toString()
        .trim(),
      10
    );
  } catch {
    commitCount = 0;
  }

  let commitIso = process.env.VERCEL_GIT_COMMIT_DATE || '';
  if (!commitIso) {
    try {
      commitIso = execSync('git log -1 --format=%cI', {
        stdio: ['ignore', 'pipe', 'ignore'],
      })
        .toString()
        .trim();
    } catch {
      commitIso = new Date().toISOString();
    }
  }

  const [major = '0', minor = '1'] = pkgVersion.split('.');
  const patch = commitCount > 0 ? commitCount : pkgVersion.split('.')[2] || '0';
  const appVersion = `${major}.${minor}.${patch}`;

  let pushDateTime = '';
  try {
    const d = new Date(commitIso);
    pushDateTime = d
      .toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      })
      .replace(/([ap]m)$/i, (m) => m.toUpperCase());
  } catch {
    pushDateTime = new Date().toLocaleDateString('en-IN');
  }

  return { appVersion, pushDateTime };
}

const { appVersion, pushDateTime } = resolveVersionInfo();

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __PUSH_DATE_TIME__: JSON.stringify(pushDateTime),
  },
});

import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

function waitForServer(url, timeoutMs = 30000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      http
        .get(url, (res) => {
          res.resume();
          resolve();
        })
        .on('error', () => {
          if (Date.now() - start > timeoutMs) {
            reject(new Error(`Timed out waiting for ${url}`));
          } else {
            setTimeout(check, 300);
          }
        });
    };
    check();
  });
}

async function main() {
  console.log('[dev] Building Electron main/preload...');
  await new Promise((resolve, reject) => {
    const build = spawn(process.execPath, ['scripts/build-electron.mjs'], {
      cwd: rootDir,
      stdio: 'inherit',
    });
    build.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`build-electron failed: ${code}`))));
  });

  console.log('[dev] Starting Vite renderer dev server...');
  const vite = spawn(npmCmd, ['run', 'build:renderer', '--', '--watch'], {
    cwd: rootDir,
    stdio: 'ignore',
    shell: true,
  });
  vite.kill();

  const viteServer = spawn(isWin ? 'npx.cmd' : 'npx', ['vite', '--port', '5178'], {
    cwd: rootDir,
    stdio: 'inherit',
    shell: true,
  });

  await waitForServer('http://localhost:5178');
  console.log('[dev] Vite ready at http://localhost:5178. Launching Electron...');

  const electronBin = path.join(
    rootDir,
    'node_modules',
    '.bin',
    isWin ? 'electron.cmd' : 'electron'
  );

  const electron = spawn(electronBin, ['.'], {
    cwd: rootDir,
    stdio: 'inherit',
    shell: isWin,
    env: {
      ...process.env,
      VITE_DEV_SERVER_URL: 'http://localhost:5178',
    },
  });

  const cleanup = () => {
    try {
      viteServer.kill();
    } catch {}
    try {
      electron.kill();
    } catch {}
  };

  electron.on('exit', () => {
    cleanup();
    process.exit(0);
  });

  process.on('SIGINT', () => {
    cleanup();
    process.exit(0);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

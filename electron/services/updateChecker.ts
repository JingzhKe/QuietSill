import https from 'node:https';
import type { UpdateCheckResult } from '../../src/types/workbench';

const GITHUB_REPO = 'JingzhKe/QuietSill';

export function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => Number.parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

function fetchJson(url: string, timeoutMs = 8000): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': 'QuietSill-Desktop-Updater',
          Accept: 'application/vnd.github+json',
        },
        timeout: timeoutMs,
      },
      (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          void fetchJson(res.headers.location, timeoutMs).then(resolve, reject);
          return;
        }
        let body = '';
        res.setEncoding('utf-8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => {
          if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
            reject(new Error(`GitHub API HTTP ${res.statusCode ?? 'unknown'}`));
            return;
          }
          try {
            resolve(JSON.parse(body) as Record<string, unknown>);
          } catch {
            reject(new Error('无法解析 GitHub Release 响应数据'));
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('连接 GitHub 超时，请检查网络或代理设置'));
    });
    req.on('error', (err) => reject(err));
  });
}

export async function checkGithubUpdate(currentVersion: string): Promise<UpdateCheckResult> {
  const releasesPage = `https://github.com/${GITHUB_REPO}/releases`;
  try {
    const data = await fetchJson(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`);
    const tagName = String(data.tag_name ?? '').trim();
    const latestVersion = tagName.replace(/^v/i, '') || currentVersion;
    const hasUpdate = compareSemver(latestVersion, currentVersion) > 0;
    const rawAssets = Array.isArray(data.assets) ? data.assets : [];
    const assets = rawAssets
      .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
      .map((a) => ({
        name: String(a.name ?? ''),
        downloadUrl: String(a.browser_download_url ?? ''),
        size: Number(a.size ?? 0),
      }))
      .filter((a) => a.name.endsWith('.exe'));

    return {
      currentVersion,
      latestVersion,
      hasUpdate,
      releaseName: String(data.name || tagName || `v${latestVersion}`),
      releaseUrl: String(data.html_url || releasesPage),
      publishedAt: String(data.published_at || ''),
      notes: String(data.body || '').trim(),
      assets,
    };
  } catch (err) {
    return {
      currentVersion,
      latestVersion: currentVersion,
      hasUpdate: false,
      releaseName: '',
      releaseUrl: releasesPage,
      publishedAt: '',
      notes: '',
      assets: [],
      error: err instanceof Error ? err.message : '检查更新失败，请稍后重试',
    };
  }
}

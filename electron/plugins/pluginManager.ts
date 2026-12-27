import fs from 'node:fs';
import path from 'node:path';
import type { InstalledPlugin, PluginManifest } from '../../src/types/workbench';
import type { WorkbenchDatabase } from '../db/database';
import { getWorkspacePaths } from '../workspace';
import { BUILTIN_PLUGINS } from './builtinExamples';

interface PluginRegistryMeta {
  enabledMap: Record<string, boolean>;
  installedAtMap: Record<string, string>;
}

const VALID_ID = /^[a-z0-9][a-z0-9-_]{1,48}$/;

export class PluginManager {
  private registryFile: string;
  private pluginsDir: string;

  constructor() {
    const paths = getWorkspacePaths();
    this.pluginsDir = paths.pluginsDir;
    this.registryFile = path.join(paths.workbenchDir, 'plugins-meta.json');
  }

  private loadMeta(): PluginRegistryMeta {
    try {
      if (fs.existsSync(this.registryFile)) {
        return JSON.parse(fs.readFileSync(this.registryFile, 'utf-8')) as PluginRegistryMeta;
      }
    } catch {
      // ignore
    }
    return { enabledMap: {}, installedAtMap: {} };
  }

  private saveMeta(meta: PluginRegistryMeta): void {
    fs.writeFileSync(this.registryFile, JSON.stringify(meta, null, 2), 'utf-8');
  }

  ensureBuiltinPlugins(): void {
    const meta = this.loadMeta();
    let changed = false;
    for (const bundle of BUILTIN_PLUGINS) {
      const dir = path.join(this.pluginsDir, bundle.manifest.id);
      fs.mkdirSync(dir, { recursive: true });
      // Always sync built-in plugin manifest & html so upgrades take effect immediately
      // (User plugin state is safely stored in SQLite plugin_kv)
      fs.writeFileSync(
        path.join(dir, 'manifest.json'),
        JSON.stringify(bundle.manifest, null, 2),
        'utf-8'
      );
      fs.writeFileSync(path.join(dir, 'index.html'), bundle.html, 'utf-8');
      if (meta.enabledMap[bundle.manifest.id] === undefined) {
        meta.enabledMap[bundle.manifest.id] = true;
        changed = true;
      }
      if (!meta.installedAtMap[bundle.manifest.id]) {
        meta.installedAtMap[bundle.manifest.id] = new Date().toISOString();
        changed = true;
      }
    }
    if (changed) this.saveMeta(meta);
  }

  list(): InstalledPlugin[] {
    this.ensureBuiltinPlugins();
    const meta = this.loadMeta();
    if (!fs.existsSync(this.pluginsDir)) return [];

    const result: InstalledPlugin[] = [];
    for (const entry of fs.readdirSync(this.pluginsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const dir = path.join(this.pluginsDir, entry.name);
      const manifestPath = path.join(dir, 'manifest.json');
      const indexPath = path.join(dir, 'index.html');
      if (!fs.existsSync(manifestPath) || !fs.existsSync(indexPath)) continue;
      try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as PluginManifest;
        result.push({
          manifest,
          enabled: meta.enabledMap[manifest.id] ?? true,
          installedAt: meta.installedAtMap[manifest.id] ?? new Date().toISOString(),
          dirPath: dir,
        });
      } catch {
        // skip invalid plugin
      }
    }
    return result;
  }

  installFromJson(rawJson: string): InstalledPlugin {
    const trimmed = rawJson
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    let payload: { manifest?: Partial<PluginManifest>; html?: string };
    try {
      payload = JSON.parse(trimmed);
    } catch {
      throw new Error('JSON 格式解析失败，请确认粘贴了完整的 AI 生成 JSON（含 manifest 与 html 字段）。');
    }

    if (!payload.manifest || typeof payload.html !== 'string' || !payload.html.trim()) {
      throw new Error('插件包缺少 manifest 或 html 字段。');
    }

    const id = String(payload.manifest.id ?? '').trim().toLowerCase();
    if (!VALID_ID.test(id)) {
      throw new Error('插件 id 需为 2-49 位小写字母、数字、连字符或下划线，例如 my-countdown。');
    }

    const manifest: PluginManifest = {
      id,
      name: String(payload.manifest.name ?? id).trim(),
      version: String(payload.manifest.version ?? '1.0.0'),
      icon: String(payload.manifest.icon ?? '🧩'),
      description: String(payload.manifest.description ?? '由 AI Agent 插件工坊生成'),
      author: String(payload.manifest.author ?? 'AI Agent'),
      permissions: Array.isArray(payload.manifest.permissions)
        ? payload.manifest.permissions
        : ['storage', 'toast'],
      builtin: false,
    };

    const dir = path.join(this.pluginsDir, id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf-8');
    fs.writeFileSync(path.join(dir, 'index.html'), payload.html, 'utf-8');

    const meta = this.loadMeta();
    meta.enabledMap[id] = true;
    meta.installedAtMap[id] = new Date().toISOString();
    this.saveMeta(meta);

    return {
      manifest,
      enabled: true,
      installedAt: meta.installedAtMap[id],
      dirPath: dir,
    };
  }

  setEnabled(id: string, enabled: boolean): InstalledPlugin[] {
    const meta = this.loadMeta();
    meta.enabledMap[id] = enabled;
    this.saveMeta(meta);
    return this.list();
  }

  remove(id: string): InstalledPlugin[] {
    const dir = path.join(this.pluginsDir, id);
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    const meta = this.loadMeta();
    delete meta.enabledMap[id];
    delete meta.installedAtMap[id];
    this.saveMeta(meta);
    return this.list();
  }

  getEntryHtml(id: string, themeVars: Record<string, string>): string {
    const htmlPath = path.join(this.pluginsDir, id, 'index.html');
    if (!fs.existsSync(htmlPath)) {
      throw new Error(`插件 ${id} 的入口文件不存在`);
    }
    const rawHtml = fs.readFileSync(htmlPath, 'utf-8');
    const cssLines = Object.entries(themeVars)
      .map(([k, v]) => `  ${k}: ${v};`)
      .join('\n');

    const bridgeScript = `
<style id="quietsill-theme-vars">
:root {
${cssLines}
}
html, body { background: rgb(var(--surface-rgb)); color: rgb(var(--ink-rgb)); }
</style>
<script>
(function(){
  const pending = new Map();
  let seq = 0;
  function callHost(method, args) {
    return new Promise((resolve, reject) => {
      const reqId = 'qs_' + (++seq);
      const timer = setTimeout(() => {
        if (pending.has(reqId)) {
          pending.delete(reqId);
          reject(new Error('QuietSillSDK timeout: ' + method));
        }
      }, 8000);
      pending.set(reqId, { resolve, reject, timer });
      window.parent.postMessage({ __quietsill: true, type: 'sdk-call', reqId, pluginId: ${JSON.stringify(id)}, method, args }, '*');
    });
  }
  window.addEventListener('message', (ev) => {
    const d = ev.data;
    if (!d || !d.__quietsill) return;
    if (d.type === 'sdk-res' && pending.has(d.reqId)) {
      const p = pending.get(d.reqId);
      clearTimeout(p.timer);
      pending.delete(d.reqId);
      if (d.error) p.reject(new Error(d.error));
      else p.resolve(d.result);
    } else if (d.type === 'theme-sync' && d.vars) {
      const root = document.documentElement;
      Object.entries(d.vars).forEach(([k, v]) => root.style.setProperty(k, v));
    }
  });
  window.QuietSillSDK = {
    storage: {
      get: (key) => callHost('storage.get', [key]),
      set: (key, val) => callHost('storage.set', [key, val]),
      remove: (key) => callHost('storage.remove', [key]),
    },
    todos: {
      list: () => callHost('todos.list', []),
      create: (title, quadrant) => callHost('todos.create', [title, quadrant]),
    },
    notes: {
      list: () => callHost('notes.list', []),
    },
    checkin: {
      stats: () => callHost('checkin.stats', []),
    },
    pomodoro: {
      todaySummary: () => callHost('pomodoro.todaySummary', []),
    },
    zotero: {
      status: () => callHost('zotero.status', []),
      search: (q, limit) => callHost('zotero.search', [q, limit]),
    },
    toast: (msg) => callHost('toast', [msg]),
  };
  window.addEventListener('DOMContentLoaded', () => {
    window.parent.postMessage({ __quietsill: true, type: 'plugin-ready', pluginId: ${JSON.stringify(id)} }, '*');
  });
})();
</script>`;

    if (rawHtml.includes('</head>')) {
      return rawHtml.replace('</head>', `${bridgeScript}\n</head>`);
    }
    return `${bridgeScript}\n${rawHtml}`;
  }

  invokeSdk(db: WorkbenchDatabase, pluginId: string, method: string, args: unknown[]): unknown {
    const now = new Date().toISOString();
    switch (method) {
      case 'storage.get': {
        const key = String(args[0] ?? '');
        const row = db.get<{ value_json: string }>(
          'SELECT value_json FROM plugin_kv WHERE plugin_id = ? AND key = ?',
          [pluginId, key]
        );
        return row ? JSON.parse(row.value_json) : null;
      }
      case 'storage.set': {
        const key = String(args[0] ?? '');
        const val = JSON.stringify(args[1] ?? null);
        db.run(
          `INSERT INTO plugin_kv (plugin_id, key, value_json, updated_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(plugin_id, key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
          [pluginId, key, val, now]
        );
        return true;
      }
      case 'storage.remove': {
        const key = String(args[0] ?? '');
        db.run('DELETE FROM plugin_kv WHERE plugin_id = ? AND key = ?', [pluginId, key]);
        return true;
      }
      default:
        throw new Error(`Unsupported plugin SDK method in storage layer: ${method}`);
    }
  }
}

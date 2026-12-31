import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import JSZip from 'jszip';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  flowchartToMermaid,
  mermaidToFlowchart,
} from '../../src/modules/flowchart/flowchartMermaid';
import type {
  AppConfig,
  CheckinRecord,
  CheckinStats,
  CustomSoundTrack,
  FlowchartDoc,
  MindMapDoc,
  MilestoneItem,
  MoodType,
  NoteDoc,
  NoteMeta,
  PdfDocEntry,
  PomodoroSession,
  QuickMemo,
  SearchHit,
  SnippetItem,
  TimeBlockItem,
  TodoItem,
  TodoQuadrant,
  TodoRecurrence,
  TodoSubtask,
  TrashedNoteItem,
  TrashSnapshot,
  WallpaperItem,
  WeeklyReviewSummary,
} from '../../src/types/workbench';
import { loadConfig, reloadConfig, updateConfig } from '../config';
import type { WorkbenchDatabase } from '../db/database';
import { PluginManager } from '../plugins/pluginManager';
import { dndManager } from '../services/dndManager';
import { checkGithubUpdate } from '../services/updateChecker';
import { zoteroReader } from '../services/zoteroReader';
import {
  buildStandaloneNoteHtml,
  serializeMindMapToFreeMindXml,
  serializeMindMapToMarkdown,
} from '../utils/mindmapExporter';
import {
  parseFreeMindXml,
  parseJsonToMindMapTree,
  parseMarkdownToMindMapTree,
  parseXMindBufferToMindMap,
} from '../utils/mindmapImporter';
import { computeNextDueDate } from '../utils/recurrence';
import {
  createAutoSnapshot,
  createWorkspaceBackupZip,
  getDefaultWorkspaceRoot,
  getWorkspaceDirStatus,
  getWorkspacePaths,
  hasExistingQuietSillData,
  listAutoSnapshots,
  migrateWorkspaceData,
  restoreWorkspaceFromZip,
  writeCustomWorkspaceRoot,
} from '../workspace';

function uid(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

function todayStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function extractWikiLinks(content: string): string[] {
  const matches = content.match(/\[\[([^\]|#]+)(?:[|#][^\]]+)?\]\]/g) ?? [];
  const names = new Set<string>();
  for (const m of matches) {
    const inner = m.slice(2, -2).split(/[|#]/)[0].trim();
    if (inner) names.add(inner);
  }
  return Array.from(names);
}

function parseNoteFile(filePath: string): NoteDoc | null {
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const fallbackId = path.basename(filePath, '.md');
    let id = fallbackId;
    let title = fallbackId;
    let folder = '默认笔记本';
    let tags: string[] = [];
    let pinned = false;
    let createdAt = fs.statSync(filePath).birthtime.toISOString();
    let updatedAt = fs.statSync(filePath).mtime.toISOString();
    let body = raw;

    const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    if (fmMatch) {
      const fm = fmMatch[1];
      body = fmMatch[2];
      for (const line of fm.split(/\r?\n/)) {
        const idx = line.indexOf(':');
        if (idx === -1) continue;
        const k = line.slice(0, idx).trim();
        const v = line.slice(idx + 1).trim();
        if (k === 'id' && v) id = v;
        if (k === 'title' && v) title = v.replace(/^["']|["']$/g, '');
        if (k === 'folder' && v) folder = v.replace(/^["']|["']$/g, '');
        if (k === 'pinned') pinned = v === 'true';
        if (k === 'createdAt' && v) createdAt = v;
        if (k === 'updatedAt' && v) updatedAt = v;
        if (k === 'tags') {
          const inner = v.replace(/^\[|\]$/g, '');
          tags = inner
            .split(',')
            .map((s) => s.trim().replace(/^["']|["']$/g, ''))
            .filter(Boolean);
        }
      }
    }

    const excerpt = body
      .replace(/^#+\s+/gm, '')
      .replace(/```[\s\S]*?```/g, '[代码]')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);

    return {
      id,
      title,
      folder,
      tags,
      pinned,
      excerpt,
      links: extractWikiLinks(body),
      createdAt,
      updatedAt,
      content: body,
    };
  } catch {
    return null;
  }
}

function serializeNoteFile(doc: NoteDoc): string {
  const tagsStr = `[${doc.tags.join(', ')}]`;
  return `---
id: ${doc.id}
title: ${doc.title}
folder: ${doc.folder}
tags: ${tagsStr}
pinned: ${doc.pinned ? 'true' : 'false'}
createdAt: ${doc.createdAt}
updatedAt: ${doc.updatedAt}
---

${doc.content}`;
}

export function registerIpcHandlers(
  db: WorkbenchDatabase,
  pluginManager: PluginManager,
  opts: {
    getMainWindow: () => BrowserWindow | null;
    toggleFloatingTimer: (show?: boolean) => boolean;
    toggleQuickCapture: (show?: boolean) => boolean;
    setQuickCaptureShortcut: (
      accelerator: string
    ) => { ok: boolean; activeShortcut: string; error?: string };
    setAutoLaunch: (enabled: boolean) => { enabled: boolean; supported: boolean };
    notify: (title: string, body: string) => boolean;
  }
): void {
  // Dynamic proxy so switching workspace directory at runtime immediately takes effect everywhere
  const paths = new Proxy({} as ReturnType<typeof getWorkspacePaths>, {
    get(_target, prop: keyof ReturnType<typeof getWorkspacePaths>) {
      return getWorkspacePaths()[prop];
    },
  });

  // Seed default snippets if table is empty (works for both new & existing users)
  const snippetCount = db.get<{ c: number }>('SELECT COUNT(*) as c FROM snippets');
  if (!snippetCount || Number(snippetCount.c) === 0) {
    const now = new Date().toISOString();
    const defaults = [
      {
        id: 'sn-meeting',
        title: '会议纪要标准骨架',
        category: '办公模板',
        content: `## 会议纪要\n- **时间**：${todayStr()}\n- **参会人**：\n- **核心议题**：\n\n### 关键结论\n1. \n2. \n\n### 行动项（Action Items）\n- [ ] 负责人｜任务内容｜截止日期\n`,
      },
      {
        id: 'sn-paper-card',
        title: '文献精读笔记卡片',
        category: '学术写作',
        content: `## 文献精读卡片\n- **作者与年份**：\n- **期刊 / 出处**：\n- **核心研究问题**：\n- **理论框架与方法**：\n- **主要实证发现**：\n- **对本研究的启发与可批评点**：\n- **关联笔记**：[[文献综述]]\n`,
      },
      {
        id: 'sn-three-line-table',
        title: '学术三线表骨架',
        category: '学术写作',
        content: `| 变量名 | 样本量 N | 均值 M | 标准差 SD | 显著性 p |\n| :--- | :---: | :---: | :---: | :---: |\n| 自变量 X | 320 | 3.68 | 0.74 | <0.001 |\n| 因变量 Y | 320 | 4.12 | 0.65 | — |\n`,
      },
      {
        id: 'sn-latex-reg',
        title: 'LaTeX 多元回归方程',
        category: '学术写作',
        content: `$$\nY_i = \\beta_0 + \\beta_1 X_{1i} + \\beta_2 X_{2i} + \\gamma \\mathbf{Z}_i + \\varepsilon_i\n$$\n`,
      },
      {
        id: 'sn-daily-review',
        title: '每日三问复盘模板',
        category: '个人复盘',
        content: `### 今日三问复盘（${todayStr()}）\n1. **今日最有价值的一件推进是什么？**\n   - \n2. **今日在哪个环节浪费了时间或被打断？**\n   - \n3. **明日最重要、必须先做完的 1 件事是什么？**\n   - [ ] \n`,
      },
    ];
    for (const d of defaults) {
      db.run(
        'INSERT OR IGNORE INTO snippets (id, title, category, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        [d.id, d.title, d.category, d.content, now, now]
      );
    }
  }

  // ---- HELPERS ----
  const TRASH_RETENTION_MS = 30 * 86400000;
  const getTrashNotesIndexPath = () => path.join(paths.trashDir, 'notes-index.json');

  const readTrashNotesIndex = (): Record<string, TrashedNoteItem> => {
    try {
      const idxPath = getTrashNotesIndexPath();
      if (fs.existsSync(idxPath)) {
        return JSON.parse(fs.readFileSync(idxPath, 'utf-8')) as Record<
          string,
          TrashedNoteItem
        >;
      }
    } catch {}
    return {};
  };

  const writeTrashNotesIndex = (idx: Record<string, TrashedNoteItem>) => {
    fs.mkdirSync(paths.trashDir, { recursive: true });
    fs.writeFileSync(getTrashNotesIndexPath(), JSON.stringify(idx, null, 2), 'utf-8');
  };

  const purgeExpiredTrash = () => {
    const cutoffIso = new Date(Date.now() - TRASH_RETENTION_MS).toISOString();
    const expiredTodos = db.all<{ id: string }>(
      'SELECT id FROM todos WHERE deleted_at IS NOT NULL AND deleted_at < ?',
      [cutoffIso]
    );
    for (const r of expiredTodos) {
      db.run('DELETE FROM todo_subtasks WHERE todo_id = ?', [r.id]);
      db.run('DELETE FROM todos WHERE id = ?', [r.id]);
    }

    const idx = readTrashNotesIndex();
    let changed = false;
    for (const [id, item] of Object.entries(idx)) {
      if (item.deletedAt < cutoffIso) {
        const fp = path.join(paths.trashNotesDir, `${id}.md`);
        if (fs.existsSync(fp)) fs.unlinkSync(fp);
        delete idx[id];
        changed = true;
      }
    }
    if (changed) writeTrashNotesIndex(idx);
  };

  const mapTodoRows = (
    todoRows: Array<{
      id: string;
      title: string;
      description: string;
      quadrant: number;
      completed: number;
      due_date: string | null;
      recurrence?: string | null;
      deleted_at?: string | null;
      tags_json: string;
      focus_minutes: number;
      created_at: string;
      updated_at: string;
    }>
  ): TodoItem[] => {
    const subRows = db.all<{
      id: string;
      todo_id: string;
      title: string;
      completed: number;
      sort_order: number;
    }>('SELECT * FROM todo_subtasks ORDER BY sort_order ASC');

    const subMap = new Map<string, TodoSubtask[]>();
    for (const r of subRows) {
      const list = subMap.get(r.todo_id) ?? [];
      list.push({
        id: r.id,
        todoId: r.todo_id,
        title: r.title,
        completed: Boolean(r.completed),
        sortOrder: r.sort_order,
      });
      subMap.set(r.todo_id, list);
    }

    return todoRows.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      quadrant: (r.quadrant as TodoQuadrant) || 2,
      completed: Boolean(r.completed),
      dueDate: r.due_date,
      recurrence: ((r.recurrence as TodoRecurrence) || 'none') as TodoRecurrence,
      deletedAt: r.deleted_at ?? null,
      tags: JSON.parse(r.tags_json || '[]'),
      focusMinutes: r.focus_minutes || 0,
      subtasks: subMap.get(r.id) ?? [],
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  };

  const listTodos = (): TodoItem[] => {
    const todoRows = db.all<{
      id: string;
      title: string;
      description: string;
      quadrant: number;
      completed: number;
      due_date: string | null;
      recurrence?: string | null;
      deleted_at?: string | null;
      tags_json: string;
      focus_minutes: number;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM todos WHERE deleted_at IS NULL ORDER BY completed ASC, quadrant ASC, updated_at DESC');
    return mapTodoRows(todoRows);
  };

  const getCheckinStats = (): CheckinStats => {
    const rows = db.all<{ date: string; focus_minutes: number }>(
      'SELECT date, focus_minutes FROM checkins ORDER BY date ASC'
    );
    const dateSet = new Set(rows.map((r) => r.date));
    const totalDays = rows.length;
    const totalFocusFromCheckins = rows.reduce((acc, r) => acc + (r.focus_minutes || 0), 0);
    const pomoRow = db.get<{ total: number }>(
      "SELECT COALESCE(SUM(duration_minutes), 0) as total FROM pomodoro_sessions WHERE phase = 'work'"
    );
    const totalFocusMinutes = Math.max(totalFocusFromCheckins, Number(pomoRow?.total ?? 0));

    const today = todayStr();
    const todayCheckedIn = dateSet.has(today);

    // Current streak
    let currentStreak = 0;
    const cursor = new Date();
    if (!todayCheckedIn) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (true) {
      const ds = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(
        cursor.getDate()
      ).padStart(2, '0')}`;
      if (dateSet.has(ds)) {
        currentStreak++;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }

    // Longest streak
    let longestStreak = 0;
    let run = 0;
    let prevTime: number | null = null;
    for (const r of rows) {
      const t = new Date(`${r.date}T00:00:00`).getTime();
      if (prevTime !== null && Math.round((t - prevTime) / 86400000) === 1) {
        run++;
      } else {
        run = 1;
      }
      if (run > longestStreak) longestStreak = run;
      prevTime = t;
    }

    return {
      totalDays,
      currentStreak,
      longestStreak,
      todayCheckedIn,
      totalFocusMinutes,
    };
  };

  const listNotesMeta = (): NoteMeta[] => {
    if (!fs.existsSync(paths.notesDir)) return [];
    const files = fs.readdirSync(paths.notesDir).filter((f) => f.endsWith('.md'));
    const metas: NoteMeta[] = [];
    for (const f of files) {
      const doc = parseNoteFile(path.join(paths.notesDir, f));
      if (!doc) continue;
      const { content: _, ...meta } = doc;
      metas.push(meta);
    }
    return metas.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  };

  const getTodayPomodoroSummary = () => {
    const prefix = todayStr();
    const row = db.get<{ minutes: number; count: number }>(
      "SELECT COALESCE(SUM(duration_minutes), 0) as minutes, COUNT(*) as count FROM pomodoro_sessions WHERE phase = 'work' AND started_at LIKE ?",
      [`${prefix}%`]
    );
    return {
      minutes: Number(row?.minutes ?? 0),
      count: Number(row?.count ?? 0),
    };
  };

  // ---- SYSTEM ----
  const resolveAppVersion = () => {
    try {
      const v = app.getVersion();
      if (v && v !== '0.0.0') return v;
    } catch {}
    return '1.0.6';
  };

  ipcMain.handle('system:getInfo', () => {
    const ws = getWorkspaceDirStatus();
    return {
      version: resolveAppVersion(),
      platform: process.platform,
      dataDir: ws.dataDir,
      defaultDataDir: ws.defaultDataDir,
      isCustomDataDir: ws.isCustom,
    };
  });
  ipcMain.handle('system:getConfig', () => loadConfig());
  ipcMain.handle('system:updateConfig', (_e, patch: Partial<AppConfig>) => updateConfig(patch));
  ipcMain.handle('system:openDataDir', async () => {
    await shell.openPath(paths.root);
  });
  ipcMain.handle('system:pickWorkspaceDir', async () => {
    const win = opts.getMainWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: '选择 QuietSill 本地数据 / 云盘同步目录（如 OneDrive、坚果云文件夹）',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return { canceled: true };
    const dirPath = res.filePaths[0];
    return {
      canceled: false,
      dirPath,
      hasExistingData: hasExistingQuietSillData(dirPath),
    };
  });
  ipcMain.handle(
    'system:switchWorkspaceDir',
    async (
      _e,
      input: { targetDir: string; mode: 'migrate' | 'use-existing' }
    ) => {
      try {
        const currentRoot = getWorkspacePaths().root;
        const targetDir = path.resolve(input.targetDir);
        db.flush();
        let copiedFiles = 0;
        if (input.mode === 'migrate') {
          const res = await migrateWorkspaceData(currentRoot, targetDir);
          copiedFiles = res.copiedFiles;
        }
        writeCustomWorkspaceRoot(targetDir);
        const nextPaths = getWorkspacePaths();
        await db.switchPath(nextPaths.dbFile);
        reloadConfig();
        pluginManager.ensureBuiltinPlugins();
        return {
          ok: true,
          dataDir: nextPaths.root,
          isCustom: true,
          copiedFiles,
        };
      } catch (err) {
        return {
          ok: false,
          dataDir: getWorkspacePaths().root,
          isCustom: getWorkspaceDirStatus().isCustom,
          error: err instanceof Error ? err.message : '切换数据目录失败',
        };
      }
    }
  );
  ipcMain.handle(
    'system:resetWorkspaceDir',
    async (_e, mode: 'migrate' | 'use-existing') => {
      try {
        const currentRoot = getWorkspacePaths().root;
        const defaultRoot = path.resolve(getDefaultWorkspaceRoot());
        db.flush();
        let copiedFiles = 0;
        if (mode === 'migrate' && path.resolve(currentRoot).toLowerCase() !== defaultRoot.toLowerCase()) {
          const res = await migrateWorkspaceData(currentRoot, defaultRoot);
          copiedFiles = res.copiedFiles;
        }
        writeCustomWorkspaceRoot(null);
        const nextPaths = getWorkspacePaths();
        await db.switchPath(nextPaths.dbFile);
        reloadConfig();
        pluginManager.ensureBuiltinPlugins();
        return {
          ok: true,
          dataDir: nextPaths.root,
          isCustom: false,
          copiedFiles,
        };
      } catch (err) {
        return {
          ok: false,
          dataDir: getWorkspacePaths().root,
          isCustom: getWorkspaceDirStatus().isCustom,
          error: err instanceof Error ? err.message : '恢复默认目录失败',
        };
      }
    }
  );
  ipcMain.handle('system:exportBackupZip', async () => {
    const win = opts.getMainWindow();
    const res = await dialog.showSaveDialog(win ?? undefined!, {
      title: '导出 QuietSill 整库备份 (.zip)',
      defaultPath: `QuietSill-Backup-${todayStr()}.zip`,
      filters: [{ name: 'ZIP Archive', extensions: ['zip'] }],
    });
    if (res.canceled || !res.filePath) return { canceled: true };
    db.flush();
    await createWorkspaceBackupZip(res.filePath);
    return { filePath: res.filePath };
  });
  ipcMain.handle('system:importBackupZip', async () => {
    const win = opts.getMainWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: '选择 QuietSill 整库备份 (.zip) 还原工作区',
      properties: ['openFile'],
      filters: [{ name: 'ZIP Archive', extensions: ['zip'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return { canceled: true };
    try {
      db.flush();
      const restored = await restoreWorkspaceFromZip(res.filePaths[0]);
      await db.reload();
      reloadConfig();
      return { restored: true, safetySnapshotPath: restored.safetySnapshotPath };
    } catch (err) {
      return {
        restored: false,
        error: err instanceof Error ? err.message : '还原失败',
      };
    }
  });
  ipcMain.handle('system:listAutoSnapshots', () => listAutoSnapshots());
  ipcMain.handle('system:createSnapshotNow', async () => {
    db.flush();
    const snap = await createAutoSnapshot(7, true);
    if (!snap) throw new Error('创建本地快照失败');
    return snap;
  });
  ipcMain.handle('system:restoreAutoSnapshot', async (_e, fileName: string) => {
    const safeName = path.basename(fileName);
    const full = path.join(paths.snapshotsDir, safeName);
    if (!fs.existsSync(full)) throw new Error('指定快照文件不存在');
    db.flush();
    const restored = await restoreWorkspaceFromZip(full);
    await db.reload();
    reloadConfig();
    return { restored: true, safetySnapshotPath: restored.safetySnapshotPath };
  });
  ipcMain.handle('system:setFullscreen', (_e, flag: boolean) => {
    const win = opts.getMainWindow();
    if (!win) return false;
    win.setFullScreen(Boolean(flag));
    return win.isFullScreen();
  });
  ipcMain.handle('system:toggleFloatingTimer', (_e, show?: boolean) =>
    opts.toggleFloatingTimer(show)
  );
  ipcMain.handle('system:getDndStatus', () => dndManager.getStatus());
  ipcMain.handle('system:setDndActive', (_e, active: boolean) => dndManager.setActive(active));
  ipcMain.handle('system:toggleQuickCapture', (_e, show?: boolean) =>
    opts.toggleQuickCapture(show)
  );
  ipcMain.handle('system:setAutoLaunch', (_e, enabled: boolean) => {
    const res = opts.setAutoLaunch(Boolean(enabled));
    updateConfig({ autoLaunch: res.enabled });
    return res;
  });
  ipcMain.handle('system:setQuickCaptureShortcut', (_e, accelerator: string) => {
    const res = opts.setQuickCaptureShortcut(accelerator);
    if (res.ok) {
      updateConfig({ quickCaptureShortcut: res.activeShortcut });
    }
    return res;
  });
  ipcMain.handle('system:notify', (_e, title: string, body: string) => opts.notify(title, body));
  ipcMain.handle('system:checkForUpdates', () => checkGithubUpdate(resolveAppVersion()));
  ipcMain.handle('system:openExternalUrl', async (_e, url: string) => {
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
    }
  });

  // ---- CHECKIN ----
  ipcMain.handle('checkin:list', (): CheckinRecord[] => {
    const rows = db.all<{
      date: string;
      mood: MoodType;
      note: string;
      focus_minutes: number;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM checkins ORDER BY date DESC');
    return rows.map((r) => ({
      date: r.date,
      mood: r.mood,
      note: r.note,
      focusMinutes: r.focus_minutes || 0,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  });

  ipcMain.handle(
    'checkin:upsert',
    (_e, input: { date?: string; mood: MoodType; note: string }): CheckinRecord => {
      const date = input.date || todayStr();
      const now = new Date().toISOString();
      const existing = db.get<{ focus_minutes: number; created_at: string }>(
        'SELECT focus_minutes, created_at FROM checkins WHERE date = ?',
        [date]
      );
      const pomoToday =
        date === todayStr() ? getTodayPomodoroSummary().minutes : existing?.focus_minutes ?? 0;
      const focusMinutes = Math.max(existing?.focus_minutes ?? 0, pomoToday);
      const createdAt = existing?.created_at ?? now;
      db.run(
        `INSERT INTO checkins (date, mood, note, focus_minutes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(date) DO UPDATE SET mood = excluded.mood, note = excluded.note, focus_minutes = excluded.focus_minutes, updated_at = excluded.updated_at`,
        [date, input.mood, input.note, focusMinutes, createdAt, now]
      );
      return {
        date,
        mood: input.mood,
        note: input.note,
        focusMinutes,
        createdAt,
        updatedAt: now,
      };
    }
  );

  ipcMain.handle('checkin:stats', () => getCheckinStats());

  // ---- TODOS ----
  ipcMain.handle('todos:list', () => listTodos());

  ipcMain.handle(
    'todos:create',
    (
      _e,
      input: {
        title: string;
        description?: string;
        quadrant?: TodoQuadrant;
        dueDate?: string | null;
        recurrence?: TodoRecurrence;
        tags?: string[];
      }
    ): TodoItem => {
      const id = uid('todo');
      const now = new Date().toISOString();
      const quadrant = input.quadrant ?? 2;
      const recurrence: TodoRecurrence = input.recurrence ?? 'none';
      const tags = input.tags ?? [];
      db.run(
        `INSERT INTO todos (id, title, description, quadrant, completed, due_date, recurrence, tags_json, focus_minutes, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, ?, ?, ?, 0, ?, ?)`,
        [
          id,
          input.title.trim(),
          input.description ?? '',
          quadrant,
          input.dueDate ?? null,
          recurrence,
          JSON.stringify(tags),
          now,
          now,
        ]
      );
      return {
        id,
        title: input.title.trim(),
        description: input.description ?? '',
        quadrant,
        completed: false,
        dueDate: input.dueDate ?? null,
        recurrence,
        deletedAt: null,
        tags,
        focusMinutes: 0,
        subtasks: [],
        createdAt: now,
        updatedAt: now,
      };
    }
  );

  ipcMain.handle(
    'todos:update',
    (_e, id: string, patch: Partial<Omit<TodoItem, 'id' | 'subtasks'>>): TodoItem => {
      const all = listTodos();
      const target = all.find((t) => t.id === id);
      if (!target) throw new Error('Todo not found');
      const now = new Date().toISOString();
      const next: TodoItem = {
        ...target,
        ...patch,
        recurrence: patch.recurrence ?? target.recurrence ?? 'none',
        updatedAt: now,
      };
      db.run(
        `UPDATE todos SET title=?, description=?, quadrant=?, completed=?, due_date=?, recurrence=?, tags_json=?, focus_minutes=?, updated_at=? WHERE id=?`,
        [
          next.title,
          next.description,
          next.quadrant,
          next.completed ? 1 : 0,
          next.dueDate,
          next.recurrence ?? 'none',
          JSON.stringify(next.tags),
          next.focusMinutes,
          now,
          id,
        ]
      );

      // Auto-spawn next occurrence when a recurring todo transitions from incomplete -> completed
      if (!target.completed && next.completed && next.recurrence && next.recurrence !== 'none') {
        const nextDue = computeNextDueDate(next.dueDate, next.recurrence, todayStr());
        const spawnedId = uid('todo');
        db.run(
          `INSERT INTO todos (id, title, description, quadrant, completed, due_date, recurrence, tags_json, focus_minutes, created_at, updated_at)
           VALUES (?, ?, ?, ?, 0, ?, ?, ?, 0, ?, ?)`,
          [
            spawnedId,
            next.title,
            next.description,
            next.quadrant,
            nextDue,
            next.recurrence,
            JSON.stringify(next.tags),
            now,
            now,
          ]
        );
        // Clone subtasks reset to incomplete
        target.subtasks.forEach((st, idx) => {
          db.run(
            'INSERT INTO todo_subtasks (id, todo_id, title, completed, sort_order) VALUES (?, ?, ?, 0, ?)',
            [uid('sub'), spawnedId, st.title, idx]
          );
        });
      }

      return next;
    }
  );

  ipcMain.handle('todos:remove', (_e, id: string) => {
    const now = new Date().toISOString();
    db.run('UPDATE todos SET deleted_at = ?, updated_at = ? WHERE id = ?', [now, now, id]);
  });

  ipcMain.handle('todos:addSubtask', (_e, todoId: string, title: string): TodoSubtask => {
    const id = uid('sub');
    const row = db.get<{ m: number }>(
      'SELECT COALESCE(MAX(sort_order), -1) as m FROM todo_subtasks WHERE todo_id = ?',
      [todoId]
    );
    const sortOrder = Number(row?.m ?? -1) + 1;
    db.run(
      'INSERT INTO todo_subtasks (id, todo_id, title, completed, sort_order) VALUES (?, ?, ?, 0, ?)',
      [id, todoId, title.trim(), sortOrder]
    );
    return { id, todoId, title: title.trim(), completed: false, sortOrder };
  });

  ipcMain.handle('todos:toggleSubtask', (_e, subtaskId: string): TodoSubtask => {
    const row = db.get<{
      id: string;
      todo_id: string;
      title: string;
      completed: number;
      sort_order: number;
    }>('SELECT * FROM todo_subtasks WHERE id = ?', [subtaskId]);
    if (!row) throw new Error('Subtask not found');
    const next = row.completed ? 0 : 1;
    db.run('UPDATE todo_subtasks SET completed = ? WHERE id = ?', [next, subtaskId]);
    return {
      id: row.id,
      todoId: row.todo_id,
      title: row.title,
      completed: Boolean(next),
      sortOrder: row.sort_order,
    };
  });

  ipcMain.handle('todos:removeSubtask', (_e, subtaskId: string) => {
    db.run('DELETE FROM todo_subtasks WHERE id = ?', [subtaskId]);
  });

  // ---- POMODORO ----
  ipcMain.handle('pomodoro:listSessions', (_e, days = 30): PomodoroSession[] => {
    const since = new Date(Date.now() - days * 86400000).toISOString();
    const rows = db.all<{
      id: string;
      mode: 'countdown' | 'stopwatch';
      phase: 'work' | 'shortBreak' | 'longBreak';
      duration_minutes: number;
      todo_id: string | null;
      todo_title: string | null;
      completed: number;
      started_at: string;
      ended_at: string;
    }>('SELECT * FROM pomodoro_sessions WHERE started_at >= ? ORDER BY started_at DESC', [since]);

    return rows.map((r) => ({
      id: r.id,
      mode: r.mode,
      phase: r.phase,
      durationMinutes: r.duration_minutes,
      todoId: r.todo_id,
      todoTitle: r.todo_title,
      completed: Boolean(r.completed),
      startedAt: r.started_at,
      endedAt: r.ended_at,
    }));
  });

  ipcMain.handle(
    'pomodoro:recordSession',
    (_e, input: Omit<PomodoroSession, 'id'>): PomodoroSession => {
      const id = uid('pomo');
      db.run(
        `INSERT INTO pomodoro_sessions (id, mode, phase, duration_minutes, todo_id, todo_title, completed, started_at, ended_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          input.mode,
          input.phase,
          input.durationMinutes,
          input.todoId,
          input.todoTitle,
          input.completed ? 1 : 0,
          input.startedAt,
          input.endedAt,
        ]
      );

      if (input.phase === 'work' && input.durationMinutes > 0) {
        if (input.todoId) {
          db.run(
            'UPDATE todos SET focus_minutes = focus_minutes + ?, updated_at = ? WHERE id = ?',
            [input.durationMinutes, new Date().toISOString(), input.todoId]
          );
        }
        // Also accumulate into today's check-in row if it exists
        const date = todayStr();
        const existingCheckin = db.get<{ date: string }>(
          'SELECT date FROM checkins WHERE date = ?',
          [date]
        );
        if (existingCheckin) {
          db.run(
            'UPDATE checkins SET focus_minutes = focus_minutes + ?, updated_at = ? WHERE date = ?',
            [input.durationMinutes, new Date().toISOString(), date]
          );
        }
      }

      return { id, ...input };
    }
  );

  ipcMain.handle('pomodoro:todaySummary', () => getTodayPomodoroSummary());

  // ---- NOTES ----
  ipcMain.handle('notes:list', () => listNotesMeta());

  ipcMain.handle('notes:get', (_e, id: string): NoteDoc | null => {
    const filePath = path.join(paths.notesDir, `${id}.md`);
    if (!fs.existsSync(filePath)) return null;
    return parseNoteFile(filePath);
  });

  ipcMain.handle(
    'notes:save',
    (_e, input: Partial<NoteDoc> & { title: string; content: string }): NoteDoc => {
      const id = input.id || uid('note');
      const now = new Date().toISOString();
      const existing = parseNoteFile(path.join(paths.notesDir, `${id}.md`));
      const doc: NoteDoc = {
        id,
        title: input.title.trim() || '未命名笔记',
        folder: input.folder ?? existing?.folder ?? '默认笔记本',
        tags: input.tags ?? existing?.tags ?? [],
        pinned: input.pinned ?? existing?.pinned ?? false,
        excerpt: input.content.replace(/^#+\s+/gm, '').replace(/\s+/g, ' ').trim().slice(0, 120),
        links: extractWikiLinks(input.content),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        content: input.content,
      };
      fs.writeFileSync(path.join(paths.notesDir, `${id}.md`), serializeNoteFile(doc), 'utf-8');
      return doc;
    }
  );

  ipcMain.handle('notes:remove', (_e, id: string) => {
    const filePath = path.join(paths.notesDir, `${id}.md`);
    if (!fs.existsSync(filePath)) return;
    const parsed = parseNoteFile(filePath);
    fs.mkdirSync(paths.trashNotesDir, { recursive: true });
    const destPath = path.join(paths.trashNotesDir, `${id}.md`);
    fs.renameSync(filePath, destPath);
    const idx = readTrashNotesIndex();
    idx[id] = {
      id,
      title: parsed?.title || id,
      folder: parsed?.folder || '默认笔记本',
      excerpt: parsed?.excerpt || '',
      deletedAt: new Date().toISOString(),
    };
    writeTrashNotesIndex(idx);
  });

  ipcMain.handle(
    'notes:pushToFlashcards',
    (
      _e,
      cards: Array<{ front: string; back: string }>
    ): { added: number; total: number } => {
      const pluginId = 'ebbinghaus-flashcards';
      const key = 'cards';
      const row = db.get<{ value_json: string }>(
        'SELECT value_json FROM plugin_kv WHERE plugin_id = ? AND key = ?',
        [pluginId, key]
      );
      let existing: Array<{
        id: string;
        front: string;
        back: string;
        level: number;
        nextReview: number;
      }> = [];
      if (row) {
        try {
          const parsed = JSON.parse(row.value_json);
          if (Array.isArray(parsed)) existing = parsed;
        } catch {}
      }

      const existingFronts = new Set(existing.map((c) => c.front.trim().toLowerCase()));
      let added = 0;
      const nowMs = Date.now();
      for (const c of cards) {
        const front = c.front.trim();
        const back = c.back.trim();
        if (!front || !back) continue;
        if (existingFronts.has(front.toLowerCase())) continue;
        existingFronts.add(front.toLowerCase());
        existing.unshift({
          id: uid('fc_card'),
          front,
          back,
          level: 0,
          nextReview: nowMs,
        });
        added++;
      }

      db.run(
        `INSERT INTO plugin_kv (plugin_id, key, value_json, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(plugin_id, key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
        [pluginId, key, JSON.stringify(existing), new Date().toISOString()]
      );
      return { added, total: existing.length };
    }
  );

  ipcMain.handle('notes:saveImage', (_e, dataUrl: string, ext = 'png'): string => {
    const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, '');
    const filename = `img_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.${ext}`;
    const fullPath = path.join(paths.assetsDir, filename);
    fs.writeFileSync(fullPath, Buffer.from(base64, 'base64'));
    return `quietsill-media://assets/${encodeURIComponent(filename)}`;
  });

  ipcMain.handle('notes:importFiles', async (): Promise<NoteDoc[]> => {
    const win = opts.getMainWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: '从外部导入双链笔记（支持多选 .md / .markdown / .txt）',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Markdown / 文本笔记', extensions: ['md', 'markdown', 'txt'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return [];

    const imported: NoteDoc[] = [];
    const now = new Date().toISOString();

    for (const srcPath of res.filePaths) {
      const ext = path.extname(srcPath);
      const baseName = path.basename(srcPath, ext).trim() || '导入笔记';
      const parsed = parseNoteFile(srcPath);
      const id = uid('note');
      const content = parsed ? parsed.content : fs.readFileSync(srcPath, 'utf-8');
      const title = parsed && parsed.title && parsed.title !== path.basename(srcPath, '.md')
        ? parsed.title
        : baseName;
      const folder = parsed && parsed.folder && parsed.folder !== '默认笔记本'
        ? parsed.folder
        : '外部导入';
      const tags = parsed?.tags?.length ? parsed.tags : ['导入'];

      const doc: NoteDoc = {
        id,
        title,
        folder,
        tags,
        pinned: false,
        excerpt: content.replace(/^#+\s+/gm, '').replace(/\s+/g, ' ').trim().slice(0, 120),
        links: extractWikiLinks(content),
        createdAt: now,
        updatedAt: now,
        content,
      };
      fs.writeFileSync(path.join(paths.notesDir, `${id}.md`), serializeNoteFile(doc), 'utf-8');
      imported.push(doc);
    }

    return imported;
  });

  ipcMain.handle(
    'notes:exportFile',
    async (
      _e,
      input: { title: string; content: string; html: string; format: 'md' | 'html' | 'pdf' }
    ): Promise<{ canceled?: boolean; filePath?: string }> => {
      const win = opts.getMainWindow();
      const safeName = (input.title || '未命名笔记').replace(/[\\/:*?"<>|]/g, '_');
      const filterMap = {
        md: { name: 'Markdown 文档', extensions: ['md'] },
        html: { name: '独立排版网页', extensions: ['html'] },
        pdf: { name: 'PDF 文档', extensions: ['pdf'] },
      };
      const res = await dialog.showSaveDialog(win ?? undefined!, {
        title: `导出笔记为 ${input.format.toUpperCase()}`,
        defaultPath: `${safeName}.${input.format}`,
        filters: [filterMap[input.format]],
      });
      if (res.canceled || !res.filePath) return { canceled: true };

      if (input.format === 'md') {
        fs.writeFileSync(res.filePath, input.content, 'utf-8');
        return { filePath: res.filePath };
      }

      const fullHtml = buildStandaloneNoteHtml(input.title, input.html);
      if (input.format === 'html') {
        fs.writeFileSync(res.filePath, fullHtml, 'utf-8');
        return { filePath: res.filePath };
      }

      // Native Electron offscreen printToPDF
      const pdfWin = new BrowserWindow({
        show: false,
        width: 900,
        height: 1200,
        webPreferences: { sandbox: true },
      });
      try {
        await pdfWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(fullHtml)}`);
        const pdfBuf = await pdfWin.webContents.printToPDF({
          printBackground: true,
          pageSize: 'A4',
        });
        fs.writeFileSync(res.filePath, pdfBuf);
        return { filePath: res.filePath };
      } finally {
        if (!pdfWin.isDestroyed()) pdfWin.close();
      }
    }
  );

  ipcMain.handle('notes:exportAllZip', async (): Promise<{ canceled?: boolean; filePath?: string }> => {
    const win = opts.getMainWindow();
    const res = await dialog.showSaveDialog(win ?? undefined!, {
      title: '打包导出全部双链笔记 (.zip)',
      defaultPath: `QuietSill-Notes-${todayStr()}.zip`,
      filters: [{ name: 'ZIP Archive', extensions: ['zip'] }],
    });
    if (res.canceled || !res.filePath) return { canceled: true };

    const zip = new JSZip();
    if (fs.existsSync(paths.notesDir)) {
      for (const f of fs.readdirSync(paths.notesDir).filter((x) => x.endsWith('.md'))) {
        const doc = parseNoteFile(path.join(paths.notesDir, f));
        if (!doc) continue;
        const folderSafe = doc.folder.replace(/[\\/:*?"<>|]/g, '_') || '默认笔记本';
        const titleSafe = doc.title.replace(/[\\/:*?"<>|]/g, '_') || doc.id;
        zip.file(`${folderSafe}/${titleSafe}.md`, doc.content);
      }
    }
    const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    fs.writeFileSync(res.filePath, buf);
    return { filePath: res.filePath };
  });

  // ---- DIAGRAMS ----
  ipcMain.handle('diagrams:listMindMaps', (): MindMapDoc[] => {
    if (!fs.existsSync(paths.mindmapsDir)) return [];
    return fs
      .readdirSync(paths.mindmapsDir)
      .filter((f) => f.endsWith('.mindmap.json'))
      .map((f) => {
        try {
          return JSON.parse(fs.readFileSync(path.join(paths.mindmapsDir, f), 'utf-8')) as MindMapDoc;
        } catch {
          return null;
        }
      })
      .filter((x): x is MindMapDoc => Boolean(x))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  });

  ipcMain.handle(
    'diagrams:saveMindMap',
    (_e, doc: Partial<MindMapDoc> & { title: string; root: MindMapDoc['root'] }): MindMapDoc => {
      const id = doc.id || uid('mm');
      const now = new Date().toISOString();
      const saved: MindMapDoc = {
        id,
        title: doc.title.trim() || '未命名思维导图',
        root: doc.root,
        createdAt: doc.createdAt || now,
        updatedAt: now,
      };
      fs.writeFileSync(
        path.join(paths.mindmapsDir, `${id}.mindmap.json`),
        JSON.stringify(saved, null, 2),
        'utf-8'
      );
      return saved;
    }
  );

  ipcMain.handle('diagrams:removeMindMap', (_e, id: string) => {
    const fp = path.join(paths.mindmapsDir, `${id}.mindmap.json`);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
  });

  ipcMain.handle('diagrams:importMindMaps', async (): Promise<MindMapDoc[]> => {
    const win = opts.getMainWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: '从外部导入思维导图（支持 .xmind / .md / .mm / .json / .txt）',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: '思维导图文件', extensions: ['xmind', 'md', 'markdown', 'mm', 'json', 'txt'] },
      ],
    });
    if (res.canceled || res.filePaths.length === 0) return [];

    const imported: MindMapDoc[] = [];
    const now = new Date().toISOString();

    for (const srcPath of res.filePaths) {
      const ext = path.extname(srcPath).toLowerCase();
      const baseName = path.basename(srcPath, ext).replace(/\.mindmap$/i, '').trim() || '导入思维导图';
      let title = baseName;
      let root: MindMapDoc['root'];

      if (ext === '.xmind') {
        const buf = fs.readFileSync(srcPath);
        const parsed = await parseXMindBufferToMindMap(buf, baseName);
        title = parsed.title;
        root = parsed.root;
      } else if (ext === '.json') {
        const raw = fs.readFileSync(srcPath, 'utf-8');
        const parsed = parseJsonToMindMapTree(raw, baseName);
        title = parsed.title;
        root = parsed.root;
      } else if (ext === '.mm') {
        const raw = fs.readFileSync(srcPath, 'utf-8');
        const parsed = parseFreeMindXml(raw, baseName);
        title = parsed.title;
        root = parsed.root;
      } else {
        const raw = fs.readFileSync(srcPath, 'utf-8');
        root = parseMarkdownToMindMapTree(raw, baseName);
        title = root.text || baseName;
      }

      const id = uid('mm');
      const saved: MindMapDoc = {
        id,
        title,
        root,
        createdAt: now,
        updatedAt: now,
      };
      fs.writeFileSync(
        path.join(paths.mindmapsDir, `${id}.mindmap.json`),
        JSON.stringify(saved, null, 2),
        'utf-8'
      );
      imported.push(saved);
    }

    return imported;
  });

  ipcMain.handle(
    'diagrams:exportMindMap',
    async (
      _e,
      input: { doc: MindMapDoc; format: 'md' | 'mm' | 'json' }
    ): Promise<{ canceled?: boolean; filePath?: string }> => {
      const win = opts.getMainWindow();
      const safeName = (input.doc.title || '思维导图').replace(/[\\/:*?"<>|]/g, '_');
      const cfg =
        input.format === 'md'
          ? { ext: 'md', defaultName: `${safeName}.md`, label: 'Markdown 大纲' }
          : input.format === 'mm'
          ? { ext: 'mm', defaultName: `${safeName}.mm`, label: 'FreeMind / XMind 通用导图 (.mm)' }
          : { ext: 'json', defaultName: `${safeName}.mindmap.json`, label: 'QuietSill 导图 JSON' };

      const res = await dialog.showSaveDialog(win ?? undefined!, {
        title: `导出思维导图 (${cfg.label})`,
        defaultPath: cfg.defaultName,
        filters: [{ name: cfg.label, extensions: [cfg.ext] }],
      });
      if (res.canceled || !res.filePath) return { canceled: true };

      if (input.format === 'md') {
        fs.writeFileSync(res.filePath, serializeMindMapToMarkdown(input.doc.root), 'utf-8');
      } else if (input.format === 'mm') {
        fs.writeFileSync(res.filePath, serializeMindMapToFreeMindXml(input.doc.root), 'utf-8');
      } else {
        fs.writeFileSync(res.filePath, JSON.stringify(input.doc, null, 2), 'utf-8');
      }
      return { filePath: res.filePath };
    }
  );

  ipcMain.handle('diagrams:listFlowcharts', (): FlowchartDoc[] => {
    if (!fs.existsSync(paths.flowchartsDir)) return [];
    return fs
      .readdirSync(paths.flowchartsDir)
      .filter((f) => f.endsWith('.flowchart.json'))
      .map((f) => {
        try {
          return JSON.parse(
            fs.readFileSync(path.join(paths.flowchartsDir, f), 'utf-8')
          ) as FlowchartDoc;
        } catch {
          return null;
        }
      })
      .filter((x): x is FlowchartDoc => Boolean(x))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  });

  ipcMain.handle(
    'diagrams:saveFlowchart',
    (
      _e,
      doc: Partial<FlowchartDoc> & {
        title: string;
        nodes: FlowchartDoc['nodes'];
        edges: FlowchartDoc['edges'];
      }
    ): FlowchartDoc => {
      const id = doc.id || uid('fc');
      const now = new Date().toISOString();
      const saved: FlowchartDoc = {
        id,
        title: doc.title.trim() || '未命名流程图',
        nodes: doc.nodes,
        edges: doc.edges,
        createdAt: doc.createdAt || now,
        updatedAt: now,
      };
      fs.writeFileSync(
        path.join(paths.flowchartsDir, `${id}.flowchart.json`),
        JSON.stringify(saved, null, 2),
        'utf-8'
      );
      return saved;
    }
  );

  ipcMain.handle('diagrams:removeFlowchart', (_e, id: string) => {
    const fp = path.join(paths.flowchartsDir, `${id}.flowchart.json`);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
  });

  ipcMain.handle('diagrams:importFlowcharts', async (): Promise<FlowchartDoc[]> => {
    const win = opts.getMainWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: '导入流程图（支持 .json / .mmd / .mermaid / .md / .txt）',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: '流程图 / Mermaid 文件', extensions: ['json', 'mmd', 'mermaid', 'md', 'txt'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return [];

    const imported: FlowchartDoc[] = [];
    const now = new Date().toISOString();

    for (const srcPath of res.filePaths) {
      const ext = path.extname(srcPath).toLowerCase();
      const baseName =
        path.basename(srcPath, ext).replace(/\.flowchart$/i, '').trim() || '导入流程图';
      const raw = fs.readFileSync(srcPath, 'utf-8');
      let title = baseName;
      let nodes: FlowchartDoc['nodes'] = [];
      let edges: FlowchartDoc['edges'] = [];

      if (ext === '.json') {
        const parsed = JSON.parse(raw) as Partial<FlowchartDoc>;
        if (!Array.isArray(parsed.nodes)) {
          throw new Error(`文件 ${path.basename(srcPath)} 缺少有效的 nodes 数组`);
        }
        title = parsed.title?.trim() || baseName;
        nodes = parsed.nodes;
        edges = Array.isArray(parsed.edges) ? parsed.edges : [];
      } else {
        const parsed = mermaidToFlowchart(raw);
        if (parsed.nodes.length === 0) {
          throw new Error(`未能从 ${path.basename(srcPath)} 中解析到 Mermaid 流程图节点`);
        }
        nodes = parsed.nodes;
        edges = parsed.edges;
      }

      const id = uid('fc');
      const saved: FlowchartDoc = {
        id,
        title,
        nodes,
        edges,
        createdAt: now,
        updatedAt: now,
      };
      fs.writeFileSync(
        path.join(paths.flowchartsDir, `${id}.flowchart.json`),
        JSON.stringify(saved, null, 2),
        'utf-8'
      );
      imported.push(saved);
    }

    return imported;
  });

  ipcMain.handle(
    'diagrams:exportFlowchart',
    async (
      _e,
      input: { doc: FlowchartDoc; format: 'json' | 'mmd'; mermaidText?: string }
    ): Promise<{ canceled?: boolean; filePath?: string }> => {
      const win = opts.getMainWindow();
      const safeName = (input.doc.title || '流程图').replace(/[\\/:*?"<>|]/g, '_');
      const isMmd = input.format === 'mmd';
      const res = await dialog.showSaveDialog(win ?? undefined!, {
        title: isMmd ? '导出 Mermaid 流程图 (.mmd)' : '导出流程图 JSON (.flowchart.json)',
        defaultPath: isMmd ? `${safeName}.mmd` : `${safeName}.flowchart.json`,
        filters: [
          isMmd
            ? { name: 'Mermaid Flowchart', extensions: ['mmd', 'md'] }
            : { name: 'QuietSill Flowchart JSON', extensions: ['json'] },
        ],
      });
      if (res.canceled || !res.filePath) return { canceled: true };

      if (isMmd) {
        const text = input.mermaidText ?? flowchartToMermaid(input.doc.nodes, input.doc.edges, 'TD');
        fs.writeFileSync(res.filePath, text, 'utf-8');
      } else {
        fs.writeFileSync(res.filePath, JSON.stringify(input.doc, null, 2), 'utf-8');
      }
      return { filePath: res.filePath };
    }
  );

  // ---- MEDIA (WALLPAPERS & MUSIC) ----
  ipcMain.handle('media:importWallpaper', async (): Promise<WallpaperItem | null> => {
    const win = opts.getMainWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: '导入本地壁纸（支持视频 / 动图 / 图片）',
      properties: ['openFile'],
      filters: [
        {
          name: '壁纸媒体',
          extensions: ['mp4', 'webm', 'jpg', 'jpeg', 'png', 'webp', 'gif'],
        },
      ],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const srcPath = res.filePaths[0];
    const ext = path.extname(srcPath).toLowerCase();
    const baseName = path.basename(srcPath, ext);
    const id = uid('wp');
    const destName = `${id}${ext}`;
    const destPath = path.join(paths.wallpapersDir, destName);
    fs.copyFileSync(srcPath, destPath);

    const item: WallpaperItem = {
      id,
      name: baseName.slice(0, 24),
      subtitle: ext === '.mp4' || ext === '.webm' ? '本地动态视频' : '本地自定义壁纸',
      kind: ext === '.mp4' || ext === '.webm' ? 'video' : 'image',
      src: `quietsill-media://wallpapers/${encodeURIComponent(destName)}`,
      particle: 'none',
      isCustom: true,
      filePath: destPath,
    };

    const cfg = loadConfig();
    updateConfig({ customWallpapers: [...cfg.customWallpapers, item] });
    return item;
  });

  ipcMain.handle('media:scanWallpaperEngine', async (): Promise<WallpaperItem[]> => {
    const candidates = [
      'C:\\Program Files (x86)\\Steam\\steamapps\\workshop\\content\\431960',
      'D:\\Steam\\steamapps\\workshop\\content\\431960',
      'D:\\SteamLibrary\\steamapps\\workshop\\content\\431960',
      'E:\\SteamLibrary\\steamapps\\workshop\\content\\431960',
    ];
    const foundDir = candidates.find((d) => fs.existsSync(d));
    if (!foundDir) return [];

    const imported: WallpaperItem[] = [];
    const cfg = loadConfig();
    const existingIds = new Set(cfg.customWallpapers.map((w) => w.id));

    for (const sub of fs.readdirSync(foundDir, { withFileTypes: true }).slice(0, 12)) {
      if (!sub.isDirectory()) continue;
      const pDir = path.join(foundDir, sub.name);
      const projPath = path.join(pDir, 'project.json');
      if (!fs.existsSync(projPath)) continue;
      try {
        const proj = JSON.parse(fs.readFileSync(projPath, 'utf-8')) as {
          title?: string;
          file?: string;
        };
        if (!proj.file) continue;
        const ext = path.extname(proj.file).toLowerCase();
        if (!['.mp4', '.webm', '.jpg', '.png', '.gif'].includes(ext)) continue;
        const mediaPath = path.join(pDir, proj.file);
        if (!fs.existsSync(mediaPath)) continue;

        const id = `we_${sub.name}`;
        if (existingIds.has(id)) continue;
        const destName = `${id}${ext}`;
        const destPath = path.join(paths.wallpapersDir, destName);
        fs.copyFileSync(mediaPath, destPath);

        const item: WallpaperItem = {
          id,
          name: (proj.title || `WE #${sub.name}`).slice(0, 24),
          subtitle: 'Wallpaper Engine 导入',
          kind: ext === '.mp4' || ext === '.webm' ? 'video' : 'image',
          src: `quietsill-media://wallpapers/${encodeURIComponent(destName)}`,
          particle: 'none',
          isCustom: true,
          filePath: destPath,
        };
        imported.push(item);
      } catch {
        // skip
      }
    }

    if (imported.length > 0) {
      updateConfig({ customWallpapers: [...cfg.customWallpapers, ...imported] });
    }
    return imported;
  });

  ipcMain.handle('media:removeWallpaper', (_e, id: string) => {
    const cfg = loadConfig();
    const target = cfg.customWallpapers.find((w) => w.id === id);
    if (target?.filePath && fs.existsSync(target.filePath)) {
      fs.unlinkSync(target.filePath);
    }
    updateConfig({
      customWallpapers: cfg.customWallpapers.filter((w) => w.id !== id),
      activeWallpaperId: cfg.activeWallpaperId === id ? 'study-snow' : cfg.activeWallpaperId,
    });
  });

  ipcMain.handle('media:importMusic', async (): Promise<CustomSoundTrack[]> => {
    const win = opts.getMainWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: '导入本地纯音乐 / 音频（支持多选）',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: '音频文件', extensions: ['mp3', 'wav', 'ogg', 'm4a', 'flac'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return [];
    const added: CustomSoundTrack[] = [];
    for (const srcPath of res.filePaths) {
      const ext = path.extname(srcPath).toLowerCase();
      const baseName = path.basename(srcPath, ext);
      const id = uid('track');
      const destName = `${id}${ext}`;
      fs.copyFileSync(srcPath, path.join(paths.soundsDir, destName));
      added.push({
        id,
        name: baseName,
        artist: '本地音频',
        src: `quietsill-media://sounds/${encodeURIComponent(destName)}`,
        isBuiltin: false,
      });
    }
    const cfg = loadConfig();
    updateConfig({ customMusic: [...cfg.customMusic, ...added] });
    return added;
  });

  ipcMain.handle('media:removeMusic', (_e, id: string) => {
    const cfg = loadConfig();
    const target = cfg.customMusic.find((t) => t.id === id);
    if (target) {
      const files = fs.readdirSync(paths.soundsDir).filter((f) => f.startsWith(id));
      for (const f of files) {
        fs.unlinkSync(path.join(paths.soundsDir, f));
      }
    }
    updateConfig({ customMusic: cfg.customMusic.filter((t) => t.id !== id) });
  });

  // ---- PLUGINS ----
  ipcMain.handle('plugins:list', () => pluginManager.list());
  ipcMain.handle('plugins:installFromJson', (_e, rawJson: string) =>
    pluginManager.installFromJson(rawJson)
  );
  ipcMain.handle('plugins:setEnabled', (_e, id: string, enabled: boolean) =>
    pluginManager.setEnabled(id, enabled)
  );
  ipcMain.handle('plugins:remove', (_e, id: string) => pluginManager.remove(id));
  ipcMain.handle('plugins:getEntryHtml', (_e, id: string, themeVars: Record<string, string>) =>
    pluginManager.getEntryHtml(id, themeVars)
  );
  ipcMain.handle(
    'plugins:invokeSdk',
    (_e, pluginId: string, method: string, args: unknown[]): unknown => {
      if (method.startsWith('storage.')) {
        return pluginManager.invokeSdk(db, pluginId, method, args);
      }
      if (method === 'todos.list') return listTodos();
      if (method === 'todos.create') {
        const title = String(args[0] ?? '').trim();
        const quadrant = (Number(args[1]) || 2) as TodoQuadrant;
        if (!title) return null;
        const id = uid('todo');
        const now = new Date().toISOString();
        db.run(
          `INSERT INTO todos (id, title, description, quadrant, completed, due_date, tags_json, focus_minutes, created_at, updated_at)
           VALUES (?, ?, '', ?, 0, NULL, '["插件"]', 0, ?, ?)`,
          [id, title, quadrant, now, now]
        );
        return { id, title, quadrant };
      }
      if (method === 'notes.list') return listNotesMeta();
      if (method === 'checkin.stats') return getCheckinStats();
      if (method === 'pomodoro.todaySummary') return getTodayPomodoroSummary();
      if (method === 'zotero.status') return zoteroReader.getStatus(loadConfig().zoteroDbPath);
      if (method === 'zotero.search') {
        const q = String(args[0] ?? '');
        const limit = Number(args[1]) || 30;
        return zoteroReader.search(q, limit, loadConfig().zoteroDbPath);
      }
      return null;
    }
  );

  // ---- GLOBAL SEARCH ----
  ipcMain.handle('search:query', (_e, q: string): SearchHit[] => {
    const term = q.trim().toLowerCase();
    const hits: SearchHit[] = [];

    for (const n of listNotesMeta()) {
      if (!term || n.title.toLowerCase().includes(term) || n.excerpt.toLowerCase().includes(term)) {
        hits.push({
          id: `note:${n.id}`,
          kind: 'note',
          title: n.title,
          subtitle: `${n.folder} · ${n.excerpt.slice(0, 48)}`,
          targetView: 'notes',
          entityId: n.id,
        });
      }
    }

    for (const t of listTodos()) {
      if (!term || t.title.toLowerCase().includes(term) || t.description.toLowerCase().includes(term)) {
        hits.push({
          id: `todo:${t.id}`,
          kind: 'todo',
          title: t.title,
          subtitle: t.completed ? '已完成待办' : `第 ${t.quadrant} 象限待办`,
          targetView: 'todos',
          entityId: t.id,
        });
      }
    }

    if (fs.existsSync(paths.mindmapsDir)) {
      for (const f of fs.readdirSync(paths.mindmapsDir).filter((x) => x.endsWith('.mindmap.json'))) {
        try {
          const mm = JSON.parse(fs.readFileSync(path.join(paths.mindmapsDir, f), 'utf-8')) as MindMapDoc;
          if (!term || mm.title.toLowerCase().includes(term)) {
            hits.push({
              id: `mm:${mm.id}`,
              kind: 'mindmap',
              title: mm.title,
              subtitle: '思维导图',
              targetView: 'mindmap',
              entityId: mm.id,
            });
          }
        } catch {}
      }
    }

    if (fs.existsSync(paths.flowchartsDir)) {
      for (const f of fs.readdirSync(paths.flowchartsDir).filter((x) => x.endsWith('.flowchart.json'))) {
        try {
          const fc = JSON.parse(
            fs.readFileSync(path.join(paths.flowchartsDir, f), 'utf-8')
          ) as FlowchartDoc;
          if (!term || fc.title.toLowerCase().includes(term)) {
            hits.push({
              id: `fc:${fc.id}`,
              kind: 'flowchart',
              title: fc.title,
              subtitle: '流程图',
              targetView: 'flowchart',
              entityId: fc.id,
            });
          }
        } catch {}
      }
    }

    for (const p of pluginManager.list().filter((x) => x.enabled)) {
      if (
        !term ||
        p.manifest.name.toLowerCase().includes(term) ||
        p.manifest.description.toLowerCase().includes(term)
      ) {
        hits.push({
          id: `plugin:${p.manifest.id}`,
          kind: 'plugin',
          title: `${p.manifest.icon} ${p.manifest.name}`,
          subtitle: p.manifest.description.slice(0, 48),
          targetView: `plugin:${p.manifest.id}`,
        });
      }
    }

    // Search Snippets
    const snippetRows = db.all<{ id: string; title: string; category: string; content: string }>(
      'SELECT id, title, category, content FROM snippets ORDER BY updated_at DESC'
    );
    for (const sn of snippetRows) {
      if (
        !term ||
        sn.title.toLowerCase().includes(term) ||
        sn.category.toLowerCase().includes(term) ||
        sn.content.toLowerCase().includes(term)
      ) {
        hits.push({
          id: `snippet:${sn.id}`,
          kind: 'snippet',
          title: sn.title,
          subtitle: `模板片段 · ${sn.category}（回车直接复制）`,
          targetView: 'notes',
          entityId: sn.id,
          snippetContent: sn.content,
        });
      }
    }

    return hits.slice(0, 35);
  });

  // ---- QUICK MEMOS ----
  ipcMain.handle('memos:list', (_e, includeArchived = false): QuickMemo[] => {
    const sql = includeArchived
      ? 'SELECT * FROM quick_memos ORDER BY created_at DESC'
      : 'SELECT * FROM quick_memos WHERE archived = 0 ORDER BY created_at DESC';
    const rows = db.all<{ id: string; content: string; archived: number; created_at: string }>(sql);
    return rows.map((r) => ({
      id: r.id,
      content: r.content,
      archived: Boolean(r.archived),
      createdAt: r.created_at,
    }));
  });

  ipcMain.handle('memos:create', (_e, content: string): QuickMemo => {
    const id = uid('memo');
    const now = new Date().toISOString();
    db.run('INSERT INTO quick_memos (id, content, archived, created_at) VALUES (?, ?, 0, ?)', [
      id,
      content.trim(),
      now,
    ]);
    const mainWin = opts.getMainWindow();
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.webContents.send('quick-capture:saved', 'memo');
    }
    return { id, content: content.trim(), archived: false, createdAt: now };
  });

  ipcMain.handle('memos:archive', (_e, id: string, archived: boolean) => {
    db.run('UPDATE quick_memos SET archived = ? WHERE id = ?', [archived ? 1 : 0, id]);
  });

  ipcMain.handle('memos:remove', (_e, id: string) => {
    db.run('DELETE FROM quick_memos WHERE id = ?', [id]);
  });

  ipcMain.handle('memos:convertToTodo', (_e, id: string): TodoItem => {
    const row = db.get<{ content: string }>('SELECT content FROM quick_memos WHERE id = ?', [id]);
    if (!row) throw new Error('Memo not found');
    const todoId = uid('todo');
    const now = new Date().toISOString();
    db.run(
      `INSERT INTO todos (id, title, description, quadrant, completed, due_date, tags_json, focus_minutes, created_at, updated_at)
       VALUES (?, ?, '', 2, 0, ?, '["闪念转化"]', 0, ?, ?)`,
      [todoId, row.content, todayStr(), now, now]
    );
    db.run('UPDATE quick_memos SET archived = 1 WHERE id = ?', [id]);
    return {
      id: todoId,
      title: row.content,
      description: '',
      quadrant: 2,
      completed: false,
      dueDate: todayStr(),
      tags: ['闪念转化'],
      focusMinutes: 0,
      subtasks: [],
      createdAt: now,
      updatedAt: now,
    };
  });

  // ---- TIME BLOCKS ----
  ipcMain.handle('timeblocks:listByDate', (_e, date: string): TimeBlockItem[] => {
    const rows = db.all<{
      id: string;
      date: string;
      title: string;
      start_minute: number;
      duration_minutes: number;
      color: string;
      todo_id: string | null;
      completed: number;
      created_at: string;
    }>('SELECT * FROM time_blocks WHERE date = ? ORDER BY start_minute ASC', [date]);
    return rows.map((r) => ({
      id: r.id,
      date: r.date,
      title: r.title,
      startMinute: r.start_minute,
      durationMinutes: r.duration_minutes,
      color: r.color,
      todoId: r.todo_id,
      completed: Boolean(r.completed),
      createdAt: r.created_at,
    }));
  });

  ipcMain.handle(
    'timeblocks:create',
    (
      _e,
      input: {
        date: string;
        title: string;
        startMinute: number;
        durationMinutes: number;
        color?: string;
        todoId?: string | null;
      }
    ): TimeBlockItem => {
      const id = uid('tb');
      const now = new Date().toISOString();
      const color = input.color || '#0ea5e9';
      db.run(
        `INSERT INTO time_blocks (id, date, title, start_minute, duration_minutes, color, todo_id, completed, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
        [id, input.date, input.title.trim(), input.startMinute, input.durationMinutes, color, input.todoId ?? null, now]
      );
      return {
        id,
        date: input.date,
        title: input.title.trim(),
        startMinute: input.startMinute,
        durationMinutes: input.durationMinutes,
        color,
        todoId: input.todoId ?? null,
        completed: false,
        createdAt: now,
      };
    }
  );

  ipcMain.handle(
    'timeblocks:update',
    (_e, id: string, patch: Partial<Omit<TimeBlockItem, 'id' | 'createdAt'>>): TimeBlockItem => {
      const row = db.get<{
        id: string;
        date: string;
        title: string;
        start_minute: number;
        duration_minutes: number;
        color: string;
        todo_id: string | null;
        completed: number;
        created_at: string;
      }>('SELECT * FROM time_blocks WHERE id = ?', [id]);
      if (!row) throw new Error('TimeBlock not found');
      const next: TimeBlockItem = {
        id: row.id,
        date: patch.date ?? row.date,
        title: patch.title ?? row.title,
        startMinute: patch.startMinute ?? row.start_minute,
        durationMinutes: patch.durationMinutes ?? row.duration_minutes,
        color: patch.color ?? row.color,
        todoId: patch.todoId !== undefined ? patch.todoId : row.todo_id,
        completed: patch.completed !== undefined ? patch.completed : Boolean(row.completed),
        createdAt: row.created_at,
      };
      db.run(
        `UPDATE time_blocks SET date=?, title=?, start_minute=?, duration_minutes=?, color=?, todo_id=?, completed=? WHERE id=?`,
        [next.date, next.title, next.startMinute, next.durationMinutes, next.color, next.todoId, next.completed ? 1 : 0, id]
      );
      return next;
    }
  );

  ipcMain.handle('timeblocks:remove', (_e, id: string) => {
    db.run('DELETE FROM time_blocks WHERE id = ?', [id]);
  });

  // ---- MILESTONES ----
  ipcMain.handle('milestones:list', (): MilestoneItem[] => {
    const rows = db.all<{
      id: string;
      title: string;
      target_date: string;
      progress: number;
      color: string;
      note: string;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM milestones ORDER BY target_date ASC');
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      targetDate: r.target_date,
      progress: r.progress,
      color: r.color,
      note: r.note,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  });

  ipcMain.handle(
    'milestones:create',
    (
      _e,
      input: { title: string; targetDate: string; progress?: number; color?: string; note?: string }
    ): MilestoneItem => {
      const id = uid('ms');
      const now = new Date().toISOString();
      const progress = Math.max(0, Math.min(100, Number(input.progress ?? 0)));
      const color = input.color || '#0ea5e9';
      db.run(
        `INSERT INTO milestones (id, title, target_date, progress, color, note, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, input.title.trim(), input.targetDate, progress, color, input.note ?? '', now, now]
      );
      return {
        id,
        title: input.title.trim(),
        targetDate: input.targetDate,
        progress,
        color,
        note: input.note ?? '',
        createdAt: now,
        updatedAt: now,
      };
    }
  );

  ipcMain.handle(
    'milestones:update',
    (_e, id: string, patch: Partial<Omit<MilestoneItem, 'id' | 'createdAt'>>): MilestoneItem => {
      const row = db.get<{
        id: string;
        title: string;
        target_date: string;
        progress: number;
        color: string;
        note: string;
        created_at: string;
      }>('SELECT * FROM milestones WHERE id = ?', [id]);
      if (!row) throw new Error('Milestone not found');
      const now = new Date().toISOString();
      const next: MilestoneItem = {
        id: row.id,
        title: patch.title ?? row.title,
        targetDate: patch.targetDate ?? row.target_date,
        progress:
          patch.progress !== undefined
            ? Math.max(0, Math.min(100, patch.progress))
            : row.progress,
        color: patch.color ?? row.color,
        note: patch.note ?? row.note,
        createdAt: row.created_at,
        updatedAt: now,
      };
      db.run(
        'UPDATE milestones SET title=?, target_date=?, progress=?, color=?, note=?, updated_at=? WHERE id=?',
        [next.title, next.targetDate, next.progress, next.color, next.note, now, id]
      );
      return next;
    }
  );

  ipcMain.handle('milestones:remove', (_e, id: string) => {
    db.run('DELETE FROM milestones WHERE id = ?', [id]);
  });

  // ---- SNIPPETS ----
  ipcMain.handle('snippets:list', (): SnippetItem[] => {
    const rows = db.all<{
      id: string;
      title: string;
      category: string;
      content: string;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM snippets ORDER BY category ASC, updated_at DESC');
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      category: r.category,
      content: r.content,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  });

  ipcMain.handle(
    'snippets:save',
    (
      _e,
      input: Partial<SnippetItem> & { title: string; category: string; content: string }
    ): SnippetItem => {
      const id = input.id || uid('sn');
      const now = new Date().toISOString();
      const existing = db.get<{ created_at: string }>('SELECT created_at FROM snippets WHERE id = ?', [
        id,
      ]);
      const createdAt = existing?.created_at ?? now;
      db.run(
        `INSERT INTO snippets (id, title, category, content, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET title=excluded.title, category=excluded.category, content=excluded.content, updated_at=excluded.updated_at`,
        [id, input.title.trim(), input.category.trim() || '通用模板', input.content, createdAt, now]
      );
      return {
        id,
        title: input.title.trim(),
        category: input.category.trim() || '通用模板',
        content: input.content,
        createdAt,
        updatedAt: now,
      };
    }
  );

  ipcMain.handle('snippets:remove', (_e, id: string) => {
    db.run('DELETE FROM snippets WHERE id = ?', [id]);
  });

  // ---- WEEKLY REVIEW AUTO-GENERATOR ----
  const buildWeeklyReview = (days = 7): WeeklyReviewSummary => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - (days - 1));
    const fmt = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
    const startDate = fmt(start);
    const endDate = fmt(end);
    const sinceIso = `${startDate}T00:00:00.000Z`;

    const pomoRows = db.all<{ duration_minutes: number; started_at: string; todo_title: string | null }>(
      "SELECT duration_minutes, started_at, todo_title FROM pomodoro_sessions WHERE phase = 'work' AND started_at >= ? ORDER BY started_at ASC",
      [sinceIso]
    );
    const totalFocusMinutes = pomoRows.reduce((a, b) => a + (b.duration_minutes || 0), 0);

    const checkinRows = db.all<{ date: string; mood: string; note: string; focus_minutes: number }>(
      'SELECT date, mood, note, focus_minutes FROM checkins WHERE date >= ? ORDER BY date ASC',
      [startDate]
    );

    const completedTodos = listTodos().filter(
      (t) => t.completed && t.updatedAt >= sinceIso
    );

    const updatedNotes = listNotesMeta().filter((n) => n.updatedAt >= sinceIso);

    const memos = db.all<{ content: string; created_at: string }>(
      'SELECT content, created_at FROM quick_memos WHERE created_at >= ? ORDER BY created_at DESC LIMIT 10',
      [sinceIso]
    );

    const mdLines: string[] = [
      `# 学习与办公复盘周报（${startDate} ~ ${endDate}）`,
      '',
      '## 一、核心投入概览',
      `- **累计深度专注**：${totalFocusMinutes} 分钟（约 ${(totalFocusMinutes / 60).toFixed(1)} 小时，共 ${pomoRows.length} 个专注周期）`,
      `- **每日签到天数**：${checkinRows.length} / ${days} 天`,
      `- **完成待办任务**：${completedTodos.length} 项`,
      `- **新建/更新笔记**：${updatedNotes.length} 篇`,
      '',
      '## 二、已完成的关键推进',
      ...(completedTodos.length > 0
        ? completedTodos.map(
            (t) => `- [x] **${t.title}**（Q${t.quadrant}${t.focusMinutes > 0 ? ` · 专注 ${t.focusMinutes} 分钟` : ''}）`
          )
        : ['- 本周期暂无勾选完成的待办事项']),
      '',
      '## 三、每日签到与心得摘录',
      ...(checkinRows.length > 0
        ? checkinRows.map(
            (c) => `- **${c.date}**（${c.mood}）：${c.note || '已完成打卡，保持平稳推进。'}`
          )
        : ['- 本周期暂无签到文字记录']),
      '',
      '## 四、知识库更新与双向链接',
      ...(updatedNotes.length > 0
        ? updatedNotes.map((n) => `- [[${n.title}]]（${n.folder}）`)
        : ['- 本周期暂无新增或编辑的笔记']),
      '',
      ...(memos.length > 0
        ? ['## 五、本周闪念精选', ...memos.map((m) => `- ${m.content}`), '']
        : []),
      '## 下周核心目标（计划）',
      '- [ ] ',
      '- [ ] ',
      '',
    ];

    return {
      startDate,
      endDate,
      totalFocusMinutes,
      pomodoroCount: pomoRows.length,
      checkinDays: checkinRows.length,
      completedTodosCount: completedTodos.length,
      updatedNotesCount: updatedNotes.length,
      markdown: mdLines.join('\n'),
    };
  };

  ipcMain.handle('review:generateWeekly', (_e, days = 7) => buildWeeklyReview(days));
  ipcMain.handle('review:saveWeeklyAsNote', (_e, days = 7): NoteDoc => {
    const summary = buildWeeklyReview(days);
    const id = `weekly-review-${summary.endDate}`;
    const now = new Date().toISOString();
    const doc: NoteDoc = {
      id,
      title: `复盘周报 ${summary.startDate} ~ ${summary.endDate}`,
      folder: '周报复盘',
      tags: ['周报', '复盘'],
      pinned: false,
      excerpt: `累计专注 ${summary.totalFocusMinutes} 分钟，完成 ${summary.completedTodosCount} 项待办`,
      links: extractWikiLinks(summary.markdown),
      createdAt: now,
      updatedAt: now,
      content: summary.markdown,
    };
    fs.writeFileSync(path.join(paths.notesDir, `${id}.md`), serializeNoteFile(doc), 'utf-8');
    return doc;
  });

  // ---- ZOTERO READ-ONLY ----
  ipcMain.handle('zotero:status', () => zoteroReader.getStatus(loadConfig().zoteroDbPath));
  ipcMain.handle('zotero:search', (_e, query: string, limit = 30) =>
    zoteroReader.search(query, limit, loadConfig().zoteroDbPath)
  );

  // ---- RECYCLE BIN (30-DAY RETENTION) ----
  ipcMain.handle('trash:list', (): TrashSnapshot => {
    purgeExpiredTrash();
    const idx = readTrashNotesIndex();
    const notes = Object.values(idx)
      .filter((item) => fs.existsSync(path.join(paths.trashNotesDir, `${item.id}.md`)))
      .sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));

    const deletedTodoRows = db.all<{
      id: string;
      title: string;
      description: string;
      quadrant: number;
      completed: number;
      due_date: string | null;
      recurrence?: string | null;
      deleted_at?: string | null;
      tags_json: string;
      focus_minutes: number;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM todos WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC');

    return {
      notes,
      todos: mapTodoRows(deletedTodoRows),
    };
  });

  ipcMain.handle('trash:restore', (_e, kind: 'note' | 'todo', id: string) => {
    if (kind === 'todo') {
      db.run('UPDATE todos SET deleted_at = NULL, updated_at = ? WHERE id = ?', [
        new Date().toISOString(),
        id,
      ]);
      return;
    }
    const src = path.join(paths.trashNotesDir, `${id}.md`);
    const dest = path.join(paths.notesDir, `${id}.md`);
    if (fs.existsSync(src)) {
      fs.renameSync(src, dest);
    }
    const idx = readTrashNotesIndex();
    delete idx[id];
    writeTrashNotesIndex(idx);
  });

  ipcMain.handle('trash:purge', (_e, kind: 'note' | 'todo', id: string) => {
    if (kind === 'todo') {
      db.run('DELETE FROM todo_subtasks WHERE todo_id = ?', [id]);
      db.run('DELETE FROM todos WHERE id = ?', [id]);
      return;
    }
    const src = path.join(paths.trashNotesDir, `${id}.md`);
    if (fs.existsSync(src)) fs.unlinkSync(src);
    const idx = readTrashNotesIndex();
    delete idx[id];
    writeTrashNotesIndex(idx);
  });

  ipcMain.handle('trash:empty', () => {
    const deletedTodos = db.all<{ id: string }>(
      'SELECT id FROM todos WHERE deleted_at IS NOT NULL'
    );
    for (const r of deletedTodos) {
      db.run('DELETE FROM todo_subtasks WHERE todo_id = ?', [r.id]);
      db.run('DELETE FROM todos WHERE id = ?', [r.id]);
    }
    if (fs.existsSync(paths.trashNotesDir)) {
      for (const f of fs.readdirSync(paths.trashNotesDir)) {
        fs.unlinkSync(path.join(paths.trashNotesDir, f));
      }
    }
    writeTrashNotesIndex({});
  });

  // ---- OFFLINE PDF READER LIBRARY ----
  const readPdfLibrary = (): PdfDocEntry[] => {
    try {
      if (fs.existsSync(paths.pdfLibraryFile)) {
        const parsed = JSON.parse(fs.readFileSync(paths.pdfLibraryFile, 'utf-8'));
        if (Array.isArray(parsed)) return parsed as PdfDocEntry[];
      }
    } catch {}
    return [];
  };

  const writePdfLibrary = (list: PdfDocEntry[]) => {
    fs.mkdirSync(path.dirname(paths.pdfLibraryFile), { recursive: true });
    fs.writeFileSync(paths.pdfLibraryFile, JSON.stringify(list, null, 2), 'utf-8');
  };

  ipcMain.handle('pdf:list', (): PdfDocEntry[] => {
    return readPdfLibrary().sort((a, b) => b.lastOpenedAt.localeCompare(a.lastOpenedAt));
  });

  ipcMain.handle('pdf:openDialog', async (): Promise<PdfDocEntry | null> => {
    const win = opts.getMainWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: '打开本地 PDF 文献或教材',
      properties: ['openFile'],
      filters: [{ name: 'PDF 文档', extensions: ['pdf'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const filePath = res.filePaths[0];
    const now = new Date().toISOString();
    const list = readPdfLibrary();
    const existing = list.find((p) => p.filePath.toLowerCase() === filePath.toLowerCase());
    if (existing) {
      existing.lastOpenedAt = now;
      writePdfLibrary(list);
      return existing;
    }
    const entry: PdfDocEntry = {
      id: uid('pdf'),
      title: path.basename(filePath, path.extname(filePath)),
      filePath,
      lastPage: 1,
      linkedNoteId: null,
      addedAt: now,
      lastOpenedAt: now,
    };
    list.unshift(entry);
    writePdfLibrary(list);
    return entry;
  });

  ipcMain.handle(
    'pdf:updateMeta',
    (
      _e,
      id: string,
      patch: Partial<Pick<PdfDocEntry, 'title' | 'lastPage' | 'linkedNoteId'>>
    ): PdfDocEntry => {
      const list = readPdfLibrary();
      const idx = list.findIndex((p) => p.id === id);
      if (idx < 0) throw new Error('PDF record not found');
      const next: PdfDocEntry = {
        ...list[idx],
        ...patch,
        lastOpenedAt: new Date().toISOString(),
      };
      list[idx] = next;
      writePdfLibrary(list);
      return next;
    }
  );

  ipcMain.handle('pdf:remove', (_e, id: string) => {
    const list = readPdfLibrary().filter((p) => p.id !== id);
    writePdfLibrary(list);
  });

  ipcMain.handle(
    'pdf:appendExcerptToNote',
    (
      _e,
      input: {
        noteId?: string | null;
        newNoteTitle?: string;
        pdfTitle: string;
        page: number;
        excerpt: string;
        comment?: string;
      }
    ): NoteDoc => {
      const now = new Date().toISOString();
      const cleanExcerpt = input.excerpt
        .trim()
        .split(/\r?\n/)
        .map((l) => `> ${l}`)
        .join('\n');
      const pageNum = Math.max(1, Math.round(input.page || 1));
      const commentLine = input.comment?.trim() ? `\n- **批注**：${input.comment.trim()}` : '';
      const block = `\n\n${cleanExcerpt}\n> —— 《${input.pdfTitle}》，p. ${pageNum}${commentLine}\n`;

      if (input.noteId) {
        const fp = path.join(paths.notesDir, `${input.noteId}.md`);
        const existing = fs.existsSync(fp) ? parseNoteFile(fp) : null;
        if (existing) {
          const nextContent = `${existing.content.trimEnd()}${block}`;
          const updated: NoteDoc = {
            ...existing,
            content: nextContent,
            excerpt: nextContent.replace(/^#+\s+/gm, '').replace(/\s+/g, ' ').trim().slice(0, 120),
            links: extractWikiLinks(nextContent),
            updatedAt: now,
          };
          fs.writeFileSync(fp, serializeNoteFile(updated), 'utf-8');
          return updated;
        }
      }

      const id = uid('note');
      const title = input.newNoteTitle?.trim() || `${input.pdfTitle} · 精读摘录`;
      const content = `# ${title}\n\n来源 PDF：《${input.pdfTitle}》${block}`;
      const created: NoteDoc = {
        id,
        title,
        folder: '文献精读',
        tags: ['PDF摘录'],
        pinned: false,
        excerpt: content.replace(/^#+\s+/gm, '').replace(/\s+/g, ' ').trim().slice(0, 120),
        links: extractWikiLinks(content),
        createdAt: now,
        updatedAt: now,
        content,
      };
      fs.writeFileSync(path.join(paths.notesDir, `${id}.md`), serializeNoteFile(created), 'utf-8');
      return created;
    }
  );
}

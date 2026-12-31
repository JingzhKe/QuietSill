import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import type { AutoSnapshotInfo } from '../src/types/workbench';

export interface WorkspacePaths {
  root: string;
  workbenchDir: string;
  dbFile: string;
  configFile: string;
  dndStateFile: string;
  pdfLibraryFile: string;
  notesDir: string;
  mindmapsDir: string;
  flowchartsDir: string;
  assetsDir: string;
  pluginsDir: string;
  wallpapersDir: string;
  soundsDir: string;
  trashDir: string;
  trashNotesDir: string;
  snapshotsDir: string;
}

let cachedPaths: WorkspacePaths | null = null;

export function getDefaultWorkspaceRoot(): string {
  if (process.env.PORTABLE_EXECUTABLE_DIR) {
    return path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'QuietSillData');
  }
  return path.join(app.getPath('userData'), 'QuietSillData');
}

function getWorkspaceLocationFile(): string {
  return path.join(app.getPath('userData'), 'workspace-location.json');
}

export function readCustomWorkspaceRoot(): string | null {
  try {
    const locFile = getWorkspaceLocationFile();
    if (!fs.existsSync(locFile)) return null;
    const parsed = JSON.parse(fs.readFileSync(locFile, 'utf-8')) as {
      customDataDir?: string;
    };
    const dir = typeof parsed.customDataDir === 'string' ? parsed.customDataDir.trim() : '';
    return dir.length > 0 ? path.resolve(dir) : null;
  } catch {
    return null;
  }
}

export function writeCustomWorkspaceRoot(dirPath: string | null): void {
  const locFile = getWorkspaceLocationFile();
  fs.mkdirSync(path.dirname(locFile), { recursive: true });
  if (!dirPath || !dirPath.trim()) {
    if (fs.existsSync(locFile)) fs.unlinkSync(locFile);
  } else {
    fs.writeFileSync(
      locFile,
      JSON.stringify({ customDataDir: path.resolve(dirPath.trim()) }, null, 2),
      'utf-8'
    );
  }
  cachedPaths = null;
}

export function resetWorkspacePathsCache(): void {
  cachedPaths = null;
}

export function getWorkspaceDirStatus(): {
  dataDir: string;
  defaultDataDir: string;
  isCustom: boolean;
} {
  const defaultDataDir = path.resolve(getDefaultWorkspaceRoot());
  const custom = readCustomWorkspaceRoot();
  const dataDir = custom ?? defaultDataDir;
  return {
    dataDir,
    defaultDataDir,
    isCustom: Boolean(custom && path.resolve(custom) !== defaultDataDir),
  };
}

export function getWorkspacePaths(customRoot?: string): WorkspacePaths {
  if (cachedPaths && !customRoot) return cachedPaths;

  const root = customRoot
    ? path.resolve(customRoot)
    : readCustomWorkspaceRoot() ?? getDefaultWorkspaceRoot();

  const paths: WorkspacePaths = {
    root,
    workbenchDir: path.join(root, '.workbench'),
    dbFile: path.join(root, '.workbench', 'workbench.sqlite'),
    configFile: path.join(root, '.workbench', 'config.json'),
    dndStateFile: path.join(root, '.workbench', 'dnd-state.json'),
    pdfLibraryFile: path.join(root, '.workbench', 'pdf-library.json'),
    notesDir: path.join(root, 'notes'),
    mindmapsDir: path.join(root, 'mindmaps'),
    flowchartsDir: path.join(root, 'flowcharts'),
    assetsDir: path.join(root, 'assets'),
    pluginsDir: path.join(root, 'plugins'),
    wallpapersDir: path.join(root, 'wallpapers'),
    soundsDir: path.join(root, 'sounds'),
    trashDir: path.join(root, '.trash'),
    trashNotesDir: path.join(root, '.trash', 'notes'),
    snapshotsDir: path.join(root, '.snapshots'),
  };

  for (const dir of [
    paths.root,
    paths.workbenchDir,
    paths.notesDir,
    paths.mindmapsDir,
    paths.flowchartsDir,
    paths.assetsDir,
    paths.pluginsDir,
    paths.wallpapersDir,
    paths.soundsDir,
    paths.trashDir,
    paths.trashNotesDir,
    paths.snapshotsDir,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  if (!customRoot) cachedPaths = paths;
  return paths;
}

function addFolderToZip(zip: JSZip, absDir: string, relPrefix: string) {
  if (!fs.existsSync(absDir)) return;
  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  for (const entry of entries) {
    // Never recursively include .snapshots inside backup archives
    if (entry.name === '.snapshots') continue;
    const full = path.join(absDir, entry.name);
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      addFolderToZip(zip, full, rel);
    } else if (entry.isFile()) {
      zip.file(rel, fs.readFileSync(full));
    }
  }
}

export async function createWorkspaceBackupZip(
  targetFilePath: string,
  customRoot?: string
): Promise<string> {
  const paths = getWorkspacePaths(customRoot);
  const zip = new JSZip();
  addFolderToZip(zip, paths.root, 'QuietSillData');
  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  fs.mkdirSync(path.dirname(targetFilePath), { recursive: true });
  fs.writeFileSync(targetFilePath, buf);
  return targetFilePath;
}

function todayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function listAutoSnapshots(customRoot?: string): AutoSnapshotInfo[] {
  const paths = getWorkspacePaths(customRoot);
  if (!fs.existsSync(paths.snapshotsDir)) return [];
  return fs
    .readdirSync(paths.snapshotsDir)
    .filter((f) => f.endsWith('.zip'))
    .map((fileName) => {
      const filePath = path.join(paths.snapshotsDir, fileName);
      const stat = fs.statSync(filePath);
      const dm = fileName.match(/(\d{4}-\d{2}-\d{2})/);
      return {
        fileName,
        filePath,
        date: dm ? dm[1] : stat.mtime.toISOString().slice(0, 10),
        sizeBytes: stat.size,
      };
    })
    .sort((a, b) => b.fileName.localeCompare(a.fileName));
}

export async function createAutoSnapshot(
  maxKeep = 7,
  force = false,
  customRoot?: string
): Promise<AutoSnapshotInfo | null> {
  const paths = getWorkspacePaths(customRoot);
  const dateStr = todayYmd();
  const fileName = force
    ? `QuietSill-Snapshot-${dateStr}-${Date.now().toString(36)}.zip`
    : `QuietSill-Auto-${dateStr}.zip`;
  const target = path.join(paths.snapshotsDir, fileName);

  if (!force && fs.existsSync(target)) {
    const stat = fs.statSync(target);
    return { fileName, filePath: target, date: dateStr, sizeBytes: stat.size };
  }

  await createWorkspaceBackupZip(target, customRoot);

  // Prune old daily auto snapshots beyond maxKeep
  const allAuto = listAutoSnapshots(customRoot).filter((s) =>
    s.fileName.startsWith('QuietSill-Auto-')
  );
  if (allAuto.length > maxKeep) {
    for (const old of allAuto.slice(maxKeep)) {
      try {
        fs.unlinkSync(old.filePath);
      } catch {}
    }
  }

  const stat = fs.statSync(target);
  return { fileName, filePath: target, date: dateStr, sizeBytes: stat.size };
}

export async function restoreWorkspaceFromZip(
  zipFilePath: string,
  customRoot?: string
): Promise<{ restoredFiles: number; safetySnapshotPath: string }> {
  const paths = getWorkspacePaths(customRoot);
  const raw = fs.readFileSync(zipFilePath);
  const zip = await JSZip.loadAsync(raw);

  const fileEntries = Object.values(zip.files).filter((f) => !f.dir);
  if (fileEntries.length === 0) {
    throw new Error('压缩包为空，无法恢复');
  }

  // Detect optional top-level "QuietSillData/" prefix
  const hasTopPrefix = fileEntries.every((f) => f.name.startsWith('QuietSillData/'));
  const stripPrefix = (name: string) =>
    hasTopPrefix ? name.slice('QuietSillData/'.length) : name;

  const isQuietSillArchive = fileEntries.some((f) => {
    const rel = stripPrefix(f.name);
    return (
      rel.startsWith('.workbench/') ||
      rel.startsWith('notes/') ||
      rel.startsWith('mindmaps/') ||
      rel.startsWith('flowcharts/')
    );
  });
  if (!isQuietSillArchive) {
    throw new Error('所选 .zip 不是有效的 QuietSill 工作区备份包');
  }

  // Always save a pre-restore safety snapshot first
  const safetyName = `QuietSill-PreRestore-${todayYmd()}-${Date.now().toString(36)}.zip`;
  const safetySnapshotPath = path.join(paths.snapshotsDir, safetyName);
  await createWorkspaceBackupZip(safetySnapshotPath, customRoot);

  const rootResolved = path.resolve(paths.root);
  let restoredFiles = 0;

  for (const entry of fileEntries) {
    const rel = stripPrefix(entry.name).replace(/^\/+/, '');
    if (!rel || rel.startsWith('.snapshots/')) continue;
    const dest = path.resolve(paths.root, rel);
    // Zip Slip protection
    if (!dest.startsWith(rootResolved + path.sep) && dest !== rootResolved) {
      continue;
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const content = await entry.async('nodebuffer');
    fs.writeFileSync(dest, content);
    restoredFiles++;
  }

  return { restoredFiles, safetySnapshotPath };
}

export function isNestedPath(parentDir: string, childDir: string): boolean {
  const p = path.resolve(parentDir).toLowerCase();
  const c = path.resolve(childDir).toLowerCase();
  if (p === c) return true;
  const rel = path.relative(p, c);
  return Boolean(rel && !rel.startsWith('..') && !path.isAbsolute(rel));
}

export function hasExistingQuietSillData(dirPath: string): boolean {
  const resolved = path.resolve(dirPath);
  return (
    fs.existsSync(path.join(resolved, '.workbench', 'workbench.sqlite')) ||
    fs.existsSync(path.join(resolved, '.workbench', 'config.json')) ||
    fs.existsSync(path.join(resolved, 'notes'))
  );
}

function copyDirRecursive(
  srcDir: string,
  destDir: string,
  skipNames = new Set(['.snapshots'])
): number {
  if (!fs.existsSync(srcDir)) return 0;
  fs.mkdirSync(destDir, { recursive: true });
  let count = 0;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (skipNames.has(entry.name)) continue;
    const src = path.join(srcDir, entry.name);
    const dest = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      count += copyDirRecursive(src, dest, skipNames);
    } else if (entry.isFile()) {
      fs.copyFileSync(src, dest);
      count++;
    }
  }
  return count;
}

export async function migrateWorkspaceData(
  sourceRoot: string,
  targetRoot: string
): Promise<{ copiedFiles: number; safetySnapshotPath: string }> {
  const src = path.resolve(sourceRoot);
  const dest = path.resolve(targetRoot);
  if (isNestedPath(src, dest) || isNestedPath(dest, src)) {
    throw new Error('目标目录不能与当前数据目录相同或互为父子文件夹，请选择独立目录');
  }

  const srcPaths = getWorkspacePaths(src);
  const safetyName = `QuietSill-PreMigrate-${todayYmd()}-${Date.now().toString(36)}.zip`;
  const safetySnapshotPath = path.join(srcPaths.snapshotsDir, safetyName);
  await createWorkspaceBackupZip(safetySnapshotPath, src);

  const copiedFiles = copyDirRecursive(src, dest, new Set(['.snapshots']));
  return { copiedFiles, safetySnapshotPath };
}

import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';

export interface WorkspacePaths {
  root: string;
  workbenchDir: string;
  dbFile: string;
  configFile: string;
  dndStateFile: string;
  notesDir: string;
  mindmapsDir: string;
  flowchartsDir: string;
  assetsDir: string;
  pluginsDir: string;
  wallpapersDir: string;
  soundsDir: string;
  trashDir: string;
  trashNotesDir: string;
}

let cachedPaths: WorkspacePaths | null = null;

export function getWorkspacePaths(customRoot?: string): WorkspacePaths {
  if (cachedPaths && !customRoot) return cachedPaths;

  let root: string;
  if (customRoot) {
    root = customRoot;
  } else if (process.env.PORTABLE_EXECUTABLE_DIR) {
    root = path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'QuietSillData');
  } else {
    root = path.join(app.getPath('userData'), 'QuietSillData');
  }

  const paths: WorkspacePaths = {
    root,
    workbenchDir: path.join(root, '.workbench'),
    dbFile: path.join(root, '.workbench', 'workbench.sqlite'),
    configFile: path.join(root, '.workbench', 'config.json'),
    dndStateFile: path.join(root, '.workbench', 'dnd-state.json'),
    notesDir: path.join(root, 'notes'),
    mindmapsDir: path.join(root, 'mindmaps'),
    flowchartsDir: path.join(root, 'flowcharts'),
    assetsDir: path.join(root, 'assets'),
    pluginsDir: path.join(root, 'plugins'),
    wallpapersDir: path.join(root, 'wallpapers'),
    soundsDir: path.join(root, 'sounds'),
    trashDir: path.join(root, '.trash'),
    trashNotesDir: path.join(root, '.trash', 'notes'),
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
    const full = path.join(absDir, entry.name);
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      addFolderToZip(zip, full, rel);
    } else if (entry.isFile()) {
      zip.file(rel, fs.readFileSync(full));
    }
  }
}

export async function createWorkspaceBackupZip(targetFilePath: string): Promise<string> {
  const paths = getWorkspacePaths();
  const zip = new JSZip();
  addFolderToZip(zip, paths.root, 'QuietSillData');
  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  fs.writeFileSync(targetFilePath, buf);
  return targetFilePath;
}

import JSZip from 'jszip';
import type { MindMapNodeData } from '../../src/types/workbench';

const BRANCH_COLORS = ['#0284c7', '#10b981', '#8b5cf6', '#f59e0b', '#f43f5e', '#06b6d4'];

function genId(prefix = 'imp'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function parseMarkdownToMindMapTree(md: string, fallbackTitle = '导入思维导图'): MindMapNodeData {
  const rawLines = md
    .replace(/^---[\s\S]*?---\r?\n?/, '')
    .split(/\r?\n/)
    .map((l) => l.replace(/\t/g, '  '))
    .filter((l) => l.trim().length > 0);

  const root: MindMapNodeData = {
    id: 'root',
    text: fallbackTitle,
    color: '#0284c7',
    children: [],
  };
  const stack: Array<{ level: number; node: MindMapNodeData }> = [{ level: 0, node: root }];
  let colorIdx = 0;
  let rootAssigned = false;

  for (const line of rawLines) {
    const hMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (hMatch) {
      const lvl = hMatch[1].length;
      const text = hMatch[2].trim();
      if (lvl === 1 && !rootAssigned && root.children.length === 0) {
        root.text = text;
        rootAssigned = true;
        continue;
      }
      const node: MindMapNodeData = {
        id: genId('n'),
        text,
        color: lvl === 2 ? BRANCH_COLORS[colorIdx++ % BRANCH_COLORS.length] : undefined,
        children: [],
      };
      while (stack.length > 1 && stack[stack.length - 1].level >= lvl) stack.pop();
      stack[stack.length - 1].node.children.push(node);
      stack.push({ level: lvl, node });
      continue;
    }

    const bMatch = line.match(/^(\s*)(?:[-*+]|\d+\.)\s+(.+)$/);
    if (bMatch) {
      const indent = bMatch[1].length;
      const lvl = 3 + Math.floor(indent / 2);
      const text = bMatch[2].trim();
      const node: MindMapNodeData = {
        id: genId('n'),
        text,
        color: stack.length === 1 ? BRANCH_COLORS[colorIdx++ % BRANCH_COLORS.length] : undefined,
        children: [],
      };
      while (stack.length > 1 && stack[stack.length - 1].level >= lvl) stack.pop();
      stack[stack.length - 1].node.children.push(node);
      stack.push({ level: lvl, node });
      continue;
    }

    // Plain indented line fallback
    const plainMatch = line.match(/^(\s*)(.+)$/);
    if (plainMatch) {
      const indent = plainMatch[1].length;
      const text = plainMatch[2].trim();
      if (!rootAssigned && indent === 0 && root.children.length === 0) {
        root.text = text;
        rootAssigned = true;
        continue;
      }
      const lvl = 2 + Math.floor(indent / 2);
      const node: MindMapNodeData = {
        id: genId('n'),
        text,
        color: lvl === 2 ? BRANCH_COLORS[colorIdx++ % BRANCH_COLORS.length] : undefined,
        children: [],
      };
      while (stack.length > 1 && stack[stack.length - 1].level >= lvl) stack.pop();
      stack[stack.length - 1].node.children.push(node);
      stack.push({ level: lvl, node });
    }
  }

  return root;
}

function normalizeNode(raw: unknown, depth = 0, branchIdx = 0): MindMapNodeData {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const text = String(obj.text ?? obj.title ?? obj.label ?? obj.name ?? '未命名节点').trim() || '未命名节点';
  const rawChildren = Array.isArray(obj.children)
    ? obj.children
    : Array.isArray((obj.children as Record<string, unknown> | undefined)?.attached)
    ? ((obj.children as Record<string, unknown>).attached as unknown[])
    : [];

  return {
    id: depth === 0 ? 'root' : String(obj.id || genId('n')),
    text,
    color:
      typeof obj.color === 'string'
        ? obj.color
        : depth === 0
        ? '#0284c7'
        : depth === 1
        ? BRANCH_COLORS[branchIdx % BRANCH_COLORS.length]
        : undefined,
    collapsed: Boolean(obj.collapsed),
    children: rawChildren.map((c, idx) => normalizeNode(c, depth + 1, depth === 0 ? idx : branchIdx)),
  };
}

export function parseJsonToMindMapTree(rawText: string, fallbackTitle: string): { title: string; root: MindMapNodeData } {
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  if (parsed && typeof parsed === 'object' && parsed.root && typeof parsed.root === 'object') {
    const root = normalizeNode(parsed.root, 0, 0);
    return {
      title: String(parsed.title || root.text || fallbackTitle),
      root,
    };
  }
  const root = normalizeNode(parsed, 0, 0);
  return { title: root.text || fallbackTitle, root };
}

export async function parseXMindBufferToMindMap(
  buffer: Buffer,
  fallbackTitle: string
): Promise<{ title: string; root: MindMapNodeData }> {
  const zip = await JSZip.loadAsync(buffer);
  const contentJson = zip.file('content.json');
  if (contentJson) {
    const raw = await contentJson.async('string');
    const sheets = JSON.parse(raw) as Array<{ title?: string; rootTopic?: Record<string, unknown> }>;
    const first = Array.isArray(sheets) ? sheets[0] : null;
    if (first?.rootTopic) {
      const root = normalizeNode(first.rootTopic, 0, 0);
      return {
        title: String(first.title || root.text || fallbackTitle),
        root,
      };
    }
  }

  // Fallback for legacy XMind XML (content.xml)
  const contentXml = zip.file('content.xml');
  if (contentXml) {
    const xml = await contentXml.async('string');
    const titles = Array.from(xml.matchAll(/<title[^>]*>([\s\S]*?)<\/title>/gi)).map((m) =>
      m[1].replace(/<[^>]+>/g, '').trim()
    );
    if (titles.length > 0) {
      return {
        title: titles[0] || fallbackTitle,
        root: {
          id: 'root',
          text: titles[0] || fallbackTitle,
          color: '#0284c7',
          children: titles.slice(1).map((t, idx) => ({
            id: genId('xm'),
            text: t,
            color: BRANCH_COLORS[idx % BRANCH_COLORS.length],
            children: [],
          })),
        },
      };
    }
  }

  throw new Error('未能识别该 .xmind 文件的内容结构');
}

export function parseFreeMindXml(xml: string, fallbackTitle: string): { title: string; root: MindMapNodeData } {
  const tokenRegex = /<(\/?)node\b([^>]*?)(\/?)>/gi;
  const stack: MindMapNodeData[] = [];
  let root: MindMapNodeData | null = null;
  let branchIdx = 0;

  let m: RegExpExecArray | null;
  while ((m = tokenRegex.exec(xml)) !== null) {
    const isClose = m[1] === '/';
    const attrs = m[2];
    const isSelfClose = m[3] === '/';

    if (isClose) {
      stack.pop();
      continue;
    }

    const textMatch = attrs.match(/\bTEXT="([^"]*)"/i);
    const text = (textMatch ? textMatch[1] : '未命名节点')
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .trim() || '未命名节点';

    const depth = stack.length;
    const node: MindMapNodeData = {
      id: depth === 0 ? 'root' : genId('mm'),
      text,
      color:
        depth === 0
          ? '#0284c7'
          : depth === 1
          ? BRANCH_COLORS[branchIdx++ % BRANCH_COLORS.length]
          : undefined,
      children: [],
    };

    if (depth === 0) {
      root = node;
    } else {
      stack[stack.length - 1].children.push(node);
    }

    if (!isSelfClose) {
      stack.push(node);
    }
  }

  if (!root) {
    root = { id: 'root', text: fallbackTitle, color: '#0284c7', children: [] };
  }
  return { title: root.text || fallbackTitle, root };
}

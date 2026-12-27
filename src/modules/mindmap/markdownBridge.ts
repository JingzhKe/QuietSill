import type { MindMapNodeData } from '@/types/workbench';

const BRANCH_COLORS = ['#0284c7', '#10b981', '#8b5cf6', '#f59e0b', '#f43f5e', '#06b6d4'];

export function newNodeId(): string {
  return `n_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function mindMapToMarkdown(root: MindMapNodeData): string {
  const lines: string[] = [`# ${root.text}`];
  const walk = (node: MindMapNodeData, depth: number) => {
    for (const child of node.children) {
      if (depth === 1) {
        lines.push(`\n## ${child.text}`);
      } else {
        const indent = '  '.repeat(Math.max(0, depth - 2));
        lines.push(`${indent}- ${child.text}`);
      }
      walk(child, depth + 1);
    }
  };
  walk(root, 1);
  return lines.join('\n');
}

export function markdownToMindMap(md: string): MindMapNodeData {
  const rawLines = md
    .split(/\r?\n/)
    .map((l) => l.replace(/\t/g, '  '))
    .filter((l) => l.trim().length > 0);

  let rootTitle = '中心主题';
  const stack: Array<{ level: number; node: MindMapNodeData }> = [];

  const root: MindMapNodeData = {
    id: 'root',
    text: rootTitle,
    color: '#0284c7',
    children: [],
  };
  stack.push({ level: 0, node: root });

  let colorIdx = 0;

  for (const line of rawLines) {
    const hMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (hMatch) {
      const lvl = hMatch[1].length;
      const text = hMatch[2].trim();
      if (lvl === 1 && root.children.length === 0 && root.text === '中心主题') {
        root.text = text;
        continue;
      }
      const node: MindMapNodeData = {
        id: newNodeId(),
        text,
        color: lvl === 2 ? BRANCH_COLORS[colorIdx++ % BRANCH_COLORS.length] : undefined,
        children: [],
      };
      while (stack.length > 1 && stack[stack.length - 1].level >= lvl) {
        stack.pop();
      }
      stack[stack.length - 1].node.children.push(node);
      stack.push({ level: lvl, node });
      continue;
    }

    const bMatch = line.match(/^(\s*)[-*+]\s+(.+)$/);
    if (bMatch) {
      const indent = bMatch[1].length;
      const lvl = 3 + Math.floor(indent / 2);
      const text = bMatch[2].trim();
      const node: MindMapNodeData = {
        id: newNodeId(),
        text,
        children: [],
      };
      while (stack.length > 1 && stack[stack.length - 1].level >= lvl) {
        stack.pop();
      }
      stack[stack.length - 1].node.children.push(node);
      stack.push({ level: lvl, node });
    }
  }

  return root;
}

export function updateTreeNode(
  node: MindMapNodeData,
  targetId: string,
  updater: (n: MindMapNodeData) => MindMapNodeData
): MindMapNodeData {
  if (node.id === targetId) return updater(node);
  return {
    ...node,
    children: node.children.map((c) => updateTreeNode(c, targetId, updater)),
  };
}

export function addChildNode(
  root: MindMapNodeData,
  parentId: string,
  text = '新分支节点'
): { root: MindMapNodeData; createdId: string } {
  const createdId = newNodeId();
  const next = updateTreeNode(root, parentId, (n) => {
    const color =
      n.id === root.id
        ? BRANCH_COLORS[n.children.length % BRANCH_COLORS.length]
        : n.color;
    return {
      ...n,
      collapsed: false,
      children: [...n.children, { id: createdId, text, color, children: [] }],
    };
  });
  return { root: next, createdId };
}

export function addSiblingNode(
  root: MindMapNodeData,
  siblingId: string,
  text = '同级节点'
): { root: MindMapNodeData; createdId: string | null } {
  if (root.id === siblingId) {
    const res = addChildNode(root, root.id, text);
    return { root: res.root, createdId: res.createdId };
  }
  let createdId: string | null = null;
  const walk = (node: MindMapNodeData): MindMapNodeData => {
    const idx = node.children.findIndex((c) => c.id === siblingId);
    if (idx >= 0) {
      createdId = newNodeId();
      const sib = node.children[idx];
      const inserted: MindMapNodeData = {
        id: createdId,
        text,
        color:
          node.id === root.id
            ? BRANCH_COLORS[node.children.length % BRANCH_COLORS.length]
            : sib.color,
        children: [],
      };
      const nextChildren = [...node.children];
      nextChildren.splice(idx + 1, 0, inserted);
      return { ...node, children: nextChildren };
    }
    return { ...node, children: node.children.map(walk) };
  };
  return { root: walk(root), createdId };
}

export function deleteTreeNode(root: MindMapNodeData, targetId: string): MindMapNodeData {
  if (root.id === targetId) return root;
  const walk = (node: MindMapNodeData): MindMapNodeData => ({
    ...node,
    children: node.children.filter((c) => c.id !== targetId).map(walk),
  });
  return walk(root);
}

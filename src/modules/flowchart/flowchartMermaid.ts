import type { FlowchartDoc } from '../../types/workbench';

type FlowNode = FlowchartDoc['nodes'][number];
type FlowEdge = FlowchartDoc['edges'][number];

function sanitizeMermaidId(raw: string, fallbackIndex: number): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_]/g, '_');
  if (!cleaned || /^[0-9]/.test(cleaned)) {
    return `N_${cleaned || fallbackIndex}`;
  }
  return cleaned;
}

function escapeMermaidLabel(label: string): string {
  return (label || '节点').replace(/"/g, "'").replace(/\r?\n/g, ' ').trim() || '节点';
}

export function flowchartToMermaid(
  nodes: FlowNode[],
  edges: FlowEdge[],
  direction: 'TD' | 'LR' = 'TD'
): string {
  const lines: string[] = [`flowchart ${direction}`];
  const idMap = new Map<string, string>();
  const usedIds = new Set<string>();

  nodes.forEach((n, idx) => {
    let mid = sanitizeMermaidId(n.id, idx + 1);
    while (usedIds.has(mid)) {
      mid = `${mid}_${idx + 1}`;
    }
    usedIds.add(mid);
    idMap.set(n.id, mid);

    const lbl = escapeMermaidLabel(n.data?.label ?? n.id);
    if (n.type === 'pill') {
      lines.push(`  ${mid}(["${lbl}"])`);
    } else if (n.type === 'decision') {
      lines.push(`  ${mid}{"${lbl}"}`);
    } else {
      lines.push(`  ${mid}["${lbl}"]`);
    }
  });

  edges.forEach((e) => {
    const src = idMap.get(e.source) ?? sanitizeMermaidId(e.source, 0);
    const tgt = idMap.get(e.target) ?? sanitizeMermaidId(e.target, 0);
    const arrow = e.animated ? '-.->' : '-->';
    const label = e.label ? escapeMermaidLabel(String(e.label)) : '';
    if (label) {
      lines.push(`  ${src} ${arrow}|"${label}"| ${tgt}`);
    } else {
      lines.push(`  ${src} ${arrow} ${tgt}`);
    }
  });

  return lines.join('\n');
}

interface ParsedNodeToken {
  id: string;
  label?: string;
  type?: 'pill' | 'process' | 'decision';
}

function parseNodeToken(rawToken: string): ParsedNodeToken | null {
  const token = rawToken.trim().replace(/;$/, '').trim();
  if (!token) return null;

  // Match shapes: id(["label"]), id((label)), id([label]), id{label}, id[label], id(label), or plain id
  const patterns: Array<{
    re: RegExp;
    type: 'pill' | 'process' | 'decision';
  }> = [
    { re: /^([A-Za-z0-9_\u4e00-\u9fa5-]+)\s*\(\[([\s\S]+?)\]\)$/, type: 'pill' },
    { re: /^([A-Za-z0-9_\u4e00-\u9fa5-]+)\s*\(\(([\s\S]+?)\)\)$/, type: 'pill' },
    { re: /^([A-Za-z0-9_\u4e00-\u9fa5-]+)\s*\(([\s\S]+?)\)$/, type: 'pill' },
    { re: /^([A-Za-z0-9_\u4e00-\u9fa5-]+)\s*\{\{?([\s\S]+?)\}?\}(?:)?$/, type: 'decision' },
    { re: /^([A-Za-z0-9_\u4e00-\u9fa5-]+)\s*\[([\s\S]+?)\]$/, type: 'process' },
  ];

  for (const p of patterns) {
    const m = token.match(p.re);
    if (m) {
      const id = m[1].trim();
      const label = m[2].trim().replace(/^["']|["']$/g, '');
      return { id, label: label || id, type: p.type };
    }
  }

  const plain = token.match(/^([A-Za-z0-9_\u4e00-\u9fa5-]+)$/);
  if (plain) {
    return { id: plain[1].trim() };
  }
  return null;
}

export function extractMermaidBlock(raw: string): string {
  const fenced = raw.match(/```(?:mermaid)?\s*\r?\n([\s\S]*?)```/i);
  return fenced ? fenced[1].trim() : raw.trim();
}

export function mermaidToFlowchart(rawInput: string): {
  nodes: FlowNode[];
  edges: FlowEdge[];
  direction: 'TB' | 'LR';
} {
  const text = extractMermaidBlock(rawInput);
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('%%'));

  let direction: 'TB' | 'LR' = 'TB';
  const nodeMap = new Map<string, FlowNode>();
  const edges: FlowEdge[] = [];

  const colorFor = (type: string) =>
    type === 'pill' ? '#0284c7' : type === 'decision' ? '#f59e0b' : '#0ea5e9';

  const ensureNode = (tok: ParsedNodeToken) => {
    const existing = nodeMap.get(tok.id);
    if (existing) {
      if (tok.label && existing.data.label === existing.id) {
        existing.data.label = tok.label;
      }
      if (tok.type && existing.type === 'process' && tok.type !== 'process') {
        existing.type = tok.type;
        existing.data.color = colorFor(tok.type);
      }
      return existing;
    }
    const idx = nodeMap.size;
    const type = tok.type ?? 'process';
    const node: FlowNode = {
      id: tok.id,
      type,
      position: {
        x: 120 + (idx % 3) * 230,
        y: 60 + Math.floor(idx / 3) * 120,
      },
      data: {
        label: tok.label || tok.id,
        color: colorFor(type),
      },
    };
    nodeMap.set(tok.id, node);
    return node;
  };

  for (const rawLine of lines) {
    const headerMatch = rawLine.match(/^(?:flowchart|graph)\s+(TD|TB|LR|RL|BT)\b/i);
    if (headerMatch) {
      const dir = headerMatch[1].toUpperCase();
      direction = dir === 'LR' || dir === 'RL' ? 'LR' : 'TB';
      continue;
    }

    if (/^(subgraph|end|classDef|class|style|linkStyle|click)\b/i.test(rawLine)) {
      continue;
    }

    // Match edge statements: A -->|label| B, A -- label --> B, A -.-> B, A ==> B
    const edgeRe =
      /^(.+?)\s*(-->|-\.->|==>|---|--\s+([^->]+?)\s+-->)\s*(?:\|([^|]+)\|)?\s*(.+?);?$/;
    const em = rawLine.match(edgeRe);
    if (em) {
      const leftTok = parseNodeToken(em[1]);
      const rightTok = parseNodeToken(em[5]);
      if (leftTok && rightTok) {
        ensureNode(leftTok);
        ensureNode(rightTok);
        const rawLabel = (em[4] ?? em[3] ?? '').trim().replace(/^["']|["']$/g, '');
        const animated = em[2].startsWith('-.');
        edges.push({
          id: `e_${edges.length + 1}_${leftTok.id}_${rightTok.id}`,
          source: leftTok.id,
          target: rightTok.id,
          label: rawLabel || undefined,
          animated,
        });
        continue;
      }
    }

    // Standalone node declaration
    const single = parseNodeToken(rawLine);
    if (single) {
      ensureNode(single);
    }
  }

  return {
    nodes: Array.from(nodeMap.values()),
    edges,
    direction,
  };
}

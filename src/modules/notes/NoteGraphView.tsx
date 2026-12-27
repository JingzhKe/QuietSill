import React, { useMemo, useState } from 'react';
import type { NoteMeta } from '@/types/workbench';

interface NoteGraphViewProps {
  notes: NoteMeta[];
  activeNoteId?: string | null;
  onOpenNote: (id: string) => void;
}

const FOLDER_PALETTE = ['#0ea5e9', '#10b981', '#8b5cf6', '#f59e0b', '#f43f5e', '#06b6d4'];

export const NoteGraphView: React.FC<NoteGraphViewProps> = ({
  notes,
  activeNoteId,
  onOpenNote,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [dragOverrides, setDragOverrides] = useState<Record<string, { x: number; y: number }>>({});
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const width = 880;
  const height = 540;

  const { nodes, edges, folderColors } = useMemo(() => {
    const titleToId = new Map<string, string>();
    const folderColorsMap = new Map<string, string>();
    let cIdx = 0;

    for (const n of notes) {
      titleToId.set(n.title.toLowerCase(), n.id);
      if (!folderColorsMap.has(n.folder)) {
        folderColorsMap.set(n.folder, FOLDER_PALETTE[cIdx++ % FOLDER_PALETTE.length]);
      }
    }

    const edgeList: Array<{ source: string; target: string }> = [];
    const degree = new Map<string, number>();

    for (const n of notes) {
      for (const linkTitle of n.links) {
        const targetId = titleToId.get(linkTitle.toLowerCase());
        if (targetId && targetId !== n.id) {
          edgeList.push({ source: n.id, target: targetId });
          degree.set(n.id, (degree.get(n.id) ?? 0) + 1);
          degree.set(targetId, (degree.get(targetId) ?? 0) + 1);
        }
      }
    }

    // Simple deterministic force-relaxed layout
    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(width, height) * 0.34;
    const pos = notes.map((n, i) => {
      const angle = (i / Math.max(1, notes.length)) * Math.PI * 2 - Math.PI / 2;
      return {
        id: n.id,
        title: n.title,
        folder: n.folder,
        deg: degree.get(n.id) ?? 0,
        x: cx + Math.cos(angle) * (notes.length === 1 ? 0 : radius),
        y: cy + Math.sin(angle) * (notes.length === 1 ? 0 : radius),
        vx: 0,
        vy: 0,
      };
    });

    const idIndex = new Map(pos.map((p, idx) => [p.id, idx]));
    for (let iter = 0; iter < 90; iter++) {
      // Repulsion
      for (let i = 0; i < pos.length; i++) {
        for (let j = i + 1; j < pos.length; j++) {
          const dx = pos[j].x - pos[i].x || 0.5;
          const dy = pos[j].y - pos[i].y || 0.5;
          const dist2 = dx * dx + dy * dy + 80;
          const force = 5200 / dist2;
          const dist = Math.sqrt(dist2);
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          pos[i].vx -= fx;
          pos[i].vy -= fy;
          pos[j].vx += fx;
          pos[j].vy += fy;
        }
      }
      // Spring attraction along edges
      for (const e of edgeList) {
        const a = idIndex.get(e.source);
        const b = idIndex.get(e.target);
        if (a === undefined || b === undefined) continue;
        const dx = pos[b].x - pos[a].x;
        const dy = pos[b].y - pos[a].y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const targetDist = 145;
        const f = (dist - targetDist) * 0.03;
        pos[a].vx += (dx / dist) * f;
        pos[a].vy += (dy / dist) * f;
        pos[b].vx -= (dx / dist) * f;
        pos[b].vy -= (dy / dist) * f;
      }
      // Center gravity & integrate
      for (const p of pos) {
        p.vx += (cx - p.x) * 0.008;
        p.vy += (cy - p.y) * 0.008;
        p.x = Math.max(70, Math.min(width - 70, p.x + p.vx * 0.6));
        p.y = Math.max(55, Math.min(height - 55, p.y + p.vy * 0.6));
        p.vx *= 0.65;
        p.vy *= 0.65;
      }
    }

    return { nodes: pos, edges: edgeList, folderColors: folderColorsMap };
  }, [notes]);

  const posMap = useMemo(() => {
    const m = new Map<string, { x: number; y: number }>();
    for (const n of nodes) {
      m.set(n.id, dragOverrides[n.id] ?? { x: n.x, y: n.y });
    }
    return m;
  }, [nodes, dragOverrides]);

  const neighbors = useMemo(() => {
    if (!hoveredId) return new Set<string>();
    const set = new Set<string>([hoveredId]);
    for (const e of edges) {
      if (e.source === hoveredId) set.add(e.target);
      if (e.target === hoveredId) set.add(e.source);
    }
    return set;
  }, [edges, hoveredId]);

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!draggingId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * width;
    const y = ((e.clientY - rect.top) / rect.height) * height;
    setDragOverrides((prev) => ({ ...prev, [draggingId]: { x, y } }));
  };

  return (
    <div className="flex h-full flex-col bg-surface p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold">双链知识关系图谱</h2>
          <p className="text-xs text-ink-muted">
            共 {nodes.length} 篇笔记 · {edges.length} 条双向链接（拖拽调整节点，点击节点直接打开笔记）
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {Array.from(folderColors.entries()).map(([folder, col]) => (
            <span
              key={folder}
              className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-elevated px-2.5 py-0.5 text-ink-muted"
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: col }} />
              {folder}
            </span>
          ))}
        </div>
      </div>

      <div className="relative flex-1 overflow-hidden rounded-2xl border border-line bg-surface-elevated">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-full w-full select-none"
          onMouseMove={handleSvgMouseMove}
          onMouseUp={() => setDraggingId(null)}
          onMouseLeave={() => setDraggingId(null)}
        >
          <defs>
            <marker
              id="qs-arrow"
              viewBox="0 0 10 10"
              refX="20"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="rgb(var(--accent-rgb))" fillOpacity="0.6" />
            </marker>
          </defs>

          {/* Edges */}
          {edges.map((e, i) => {
            const p1 = posMap.get(e.source);
            const p2 = posMap.get(e.target);
            if (!p1 || !p2) return null;
            const dimmed = hoveredId && !(e.source === hoveredId || e.target === hoveredId);
            return (
              <line
                key={i}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke="rgb(var(--accent-rgb))"
                strokeWidth={dimmed ? 1 : 2}
                strokeOpacity={dimmed ? 0.14 : 0.55}
                markerEnd="url(#qs-arrow)"
              />
            );
          })}

          {/* Nodes */}
          {nodes.map((n) => {
            const pt = posMap.get(n.id) ?? { x: n.x, y: n.y };
            const r = 10 + Math.min(12, n.deg * 3);
            const col = folderColors.get(n.folder) ?? '#0ea5e9';
            const isActive = n.id === activeNoteId;
            const dimmed = hoveredId && !neighbors.has(n.id);
            return (
              <g
                key={n.id}
                transform={`translate(${pt.x}, ${pt.y})`}
                onMouseEnter={() => setHoveredId(n.id)}
                onMouseLeave={() => setHoveredId(null)}
                onMouseDown={() => setDraggingId(n.id)}
                onClick={() => onOpenNote(n.id)}
                className="cursor-pointer"
                style={{ opacity: dimmed ? 0.28 : 1, transition: 'opacity 0.15s' }}
              >
                <circle
                  r={r + (isActive ? 4 : 0)}
                  fill={col}
                  fillOpacity={isActive ? 0.25 : 0.14}
                />
                <circle
                  r={r}
                  fill={col}
                  stroke={isActive ? 'rgb(var(--ink-rgb))' : '#ffffff'}
                  strokeWidth={isActive ? 2.5 : 1.8}
                />
                <text
                  y={r + 16}
                  textAnchor="middle"
                  fill="rgb(var(--ink-rgb))"
                  fontSize="12"
                  fontWeight={isActive || hoveredId === n.id ? '700' : '500'}
                >
                  {n.title.length > 16 ? `${n.title.slice(0, 16)}…` : n.title}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

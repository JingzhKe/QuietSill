import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toPng, toSvg } from 'html-to-image';
import {
  Download,
  FileCode2,
  Maximize2,
  PanelLeft,
  Plus,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getApi } from '@/core/api';
import { useAppStore } from '@/store/useAppStore';
import type { MindMapDoc, MindMapNodeData } from '@/types/workbench';
import {
  addChildNode,
  addSiblingNode,
  deleteTreeNode,
  markdownToMindMap,
  mindMapToMarkdown,
  updateTreeNode,
} from './markdownBridge';

interface LaidOutNode {
  data: MindMapNodeData;
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
  color: string;
  parent?: { x: number; y: number; w: number; h: number };
}

function layoutMindMap(root: MindMapNodeData): { nodes: LaidOutNode[]; width: number; height: number } {
  const nodes: LaidOutNode[] = [];
  const gapX = 56;
  const gapY = 18;
  const nodeH = 38;

  const measureWidth = (text: string, depth: number) =>
    Math.max(depth === 0 ? 150 : 108, Math.min(240, text.length * 13 + 36));

  const subtreeHeight = (n: MindMapNodeData): number => {
    if (n.collapsed || n.children.length === 0) return nodeH;
    const sum = n.children.reduce((acc, c) => acc + subtreeHeight(c), 0);
    return Math.max(nodeH, sum + gapY * (n.children.length - 1));
  };

  let maxX = 400;
  let maxY = 300;

  const place = (
    n: MindMapNodeData,
    x: number,
    topY: number,
    depth: number,
    inheritedColor: string,
    parent?: { x: number; y: number; w: number; h: number }
  ) => {
    const h = subtreeHeight(n);
    const w = measureWidth(n.text, depth);
    const y = topY + h / 2 - nodeH / 2;
    const color = n.color ?? inheritedColor;
    nodes.push({ data: n, x, y, w, h: nodeH, depth, color, parent });
    maxX = Math.max(maxX, x + w + 80);
    maxY = Math.max(maxY, y + nodeH + 80);

    if (!n.collapsed && n.children.length > 0) {
      let cursorY = topY;
      for (const child of n.children) {
        const ch = subtreeHeight(child);
        place(child, x + w + gapX, cursorY, depth + 1, color, { x, y, w, h: nodeH });
        cursorY += ch + gapY;
      }
    }
  };

  place(root, 48, 48, 0, root.color ?? '#0284c7');
  return { nodes, width: maxX, height: maxY };
}

export const MindMapView: React.FC = () => {
  const focusEntityId = useAppStore((s) => s.focusEntityId);
  const pushToast = useAppStore((s) => s.pushToast);
  const isSplitMode = useAppStore((s) => Boolean(s.splitView));

  const [docs, setDocs] = useState<MindMapDoc[]>([]);
  const [activeDoc, setActiveDoc] = useState<MindMapDoc | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('root');
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [showListDrawer, setShowListDrawer] = useState(!isSplitMode);
  const [mdModalOpen, setMdModalOpen] = useState(false);

  useEffect(() => {
    setShowListDrawer(!isSplitMode);
  }, [isSplitMode]);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [mdBuffer, setMdBuffer] = useState('');
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const saveTimer = useRef<number | null>(null);

  const load = async (selectId?: string) => {
    const list = await getApi().diagrams.listMindMaps();
    setDocs(list);
    const target = list.find((d) => d.id === (selectId ?? focusEntityId ?? activeDoc?.id)) ?? list[0] ?? null;
    setActiveDoc(target);
    if (target) setSelectedNodeId(target.root.id);
  };

  useEffect(() => {
    void load(focusEntityId ?? undefined);
  }, [focusEntityId]);

  const scheduleSave = (doc: MindMapDoc) => {
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      const saved = await getApi().diagrams.saveMindMap(doc);
      setDocs((prev) => prev.map((d) => (d.id === saved.id ? saved : d)));
    }, 350);
  };

  const mutateRoot = (nextRoot: MindMapNodeData, nextSelect?: string) => {
    if (!activeDoc) return;
    const nextDoc = { ...activeDoc, root: nextRoot };
    setActiveDoc(nextDoc);
    if (nextSelect) setSelectedNodeId(nextSelect);
    scheduleSave(nextDoc);
  };

  // XMind-style keyboard shortcuts: Tab (child), Enter (sibling), Delete (remove)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!activeDoc || editingNodeId || mdModalOpen) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'Tab') {
        e.preventDefault();
        const { root, createdId } = addChildNode(activeDoc.root, selectedNodeId);
        mutateRoot(root, createdId);
        setEditingNodeId(createdId);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const { root, createdId } = addSiblingNode(activeDoc.root, selectedNodeId);
        if (createdId) {
          mutateRoot(root, createdId);
          setEditingNodeId(createdId);
        }
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedNodeId !== activeDoc.root.id) {
          e.preventDefault();
          mutateRoot(deleteTreeNode(activeDoc.root, selectedNodeId), activeDoc.root.id);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeDoc, selectedNodeId, editingNodeId, mdModalOpen]);

  const handleCreateDoc = async () => {
    const created = await getApi().diagrams.saveMindMap({
      title: `思维导图 ${docs.length + 1}`,
      root: {
        id: 'root',
        text: '中心主题',
        color: '#0284c7',
        children: [
          { id: 'c1', text: '分支主题 1', color: '#0ea5e9', children: [] },
          { id: 'c2', text: '分支主题 2', color: '#10b981', children: [] },
        ],
      },
    });
    await load(created.id);
    pushToast('已创建新思维导图', 'success');
  };

  const handleImportMindMaps = async () => {
    try {
      const imported = await getApi().diagrams.importMindMaps();
      if (imported.length === 0) return;
      await load(imported[0].id);
      pushToast(`已导入 ${imported.length} 张外部思维导图`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '导入思维导图失败', 'error');
    }
  };

  const handleDeleteDoc = async (id: string) => {
    await getApi().diagrams.removeMindMap(id);
    setActiveDoc(null);
    await load();
    pushToast('已删除思维导图', 'info');
  };

  const handleExport = async (format: 'png' | 'svg') => {
    setExportMenuOpen(false);
    if (!canvasRef.current || !activeDoc) return;
    try {
      const dataUrl =
        format === 'png'
          ? await toPng(canvasRef.current, { pixelRatio: 2, backgroundColor: '#ffffff' })
          : await toSvg(canvasRef.current, { backgroundColor: '#ffffff' });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${activeDoc.title}.${format}`;
      a.click();
      pushToast(`已导出高清 ${format.toUpperCase()}`, 'success');
    } catch {
      pushToast('导出图片失败，请重试', 'error');
    }
  };

  const handleExportStructured = async (format: 'md' | 'mm' | 'json') => {
    setExportMenuOpen(false);
    if (!activeDoc) return;
    try {
      const res = await getApi().diagrams.exportMindMap({ doc: activeDoc, format });
      if (!res.canceled && res.filePath) {
        pushToast(`已导出至：${res.filePath}`, 'success');
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '导出思维导图失败', 'error');
    }
  };

  const layout = useMemo(
    () => (activeDoc ? layoutMindMap(activeDoc.root) : { nodes: [], width: 600, height: 400 }),
    [activeDoc?.root]
  );

  return (
    <div className="relative flex h-full overflow-hidden">
      {/* Sidebar */}
      {showListDrawer && (
      <aside
        className={`flex w-[230px] shrink-0 flex-col border-r border-line bg-surface-elevated ${
          isSplitMode ? 'absolute inset-y-0 left-0 z-30 shadow-2xl' : ''
        }`}
      >
        <div className="flex items-center justify-between border-b border-line p-3">
          <span className="text-sm font-bold">思维导图 ({docs.length})</span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => void handleImportMindMaps()}
              title="从外部导入 .xmind / .md / .mm / .json / .txt"
              className="flex items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1.5 text-xs font-medium text-ink hover:border-accent"
            >
              <Upload className="h-3.5 w-3.5" /> 导入
            </button>
            <button
              onClick={() => void handleCreateDoc()}
              className="flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> 新建
            </button>
            {isSplitMode && (
              <button
                onClick={() => setShowListDrawer(false)}
                className="rounded-lg p-1 text-ink-muted hover:bg-surface-muted"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {docs.map((d) => (
            <div
              key={d.id}
              onClick={() => {
                setActiveDoc(d);
                setSelectedNodeId(d.root.id);
                if (isSplitMode) setShowListDrawer(false);
              }}
              className={`group flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-xs transition ${
                activeDoc?.id === d.id
                  ? 'bg-accent/15 font-semibold text-accent'
                  : 'hover:bg-surface-muted'
              }`}
            >
              <span className="truncate">{d.title}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  void handleDeleteDoc(d.id);
                }}
                className="rounded p-1 text-ink-muted opacity-0 hover:text-rose-500 group-hover:opacity-100"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
        <div className="border-t border-line p-3 text-[11px] leading-relaxed text-ink-muted">
          快捷键：<kbd className="rounded bg-surface-muted px-1">Tab</kbd> 子节点 ·{' '}
          <kbd className="rounded bg-surface-muted px-1">Enter</kbd> 同级 ·{' '}
          <kbd className="rounded bg-surface-muted px-1">Del</kbd> 删除 · 双击编辑文字
        </div>
      </aside>
      )}

      {/* Canvas Area */}
      {activeDoc ? (
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-elevated px-3.5 py-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                onClick={() => setShowListDrawer((v) => !v)}
                title={showListDrawer ? '收起导图列表' : '展开导图列表'}
                className={`shrink-0 rounded-lg p-1.5 transition ${
                  showListDrawer
                    ? 'bg-accent/15 text-accent'
                    : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
                }`}
              >
                <PanelLeft className="h-4 w-4" />
              </button>
              <button
                onClick={() => void handleCreateDoc()}
                title="新建一张空白思维导图"
                className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-accent px-2 py-1 text-xs font-semibold text-white hover:brightness-110"
              >
                <Plus className="h-3.5 w-3.5" /> 新建
              </button>
              <input
                value={activeDoc.title}
                onChange={(e) => {
                  const next = { ...activeDoc, title: e.target.value };
                  setActiveDoc(next);
                  scheduleSave(next);
                }}
                className="min-w-[120px] bg-transparent text-sm font-bold outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => {
                  const { root, createdId } = addChildNode(activeDoc.root, selectedNodeId);
                  mutateRoot(root, createdId);
                  setEditingNodeId(createdId);
                }}
                className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs hover:border-accent"
              >
                + 子节点 (Tab)
              </button>
              <button
                onClick={() => {
                  const { root, createdId } = addSiblingNode(activeDoc.root, selectedNodeId);
                  if (createdId) {
                    mutateRoot(root, createdId);
                    setEditingNodeId(createdId);
                  }
                }}
                className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs hover:border-accent"
              >
                + 同级 (Enter)
              </button>
              <button
                onClick={() => {
                  setMdBuffer(mindMapToMarkdown(activeDoc.root));
                  setMdModalOpen(true);
                }}
                className="flex items-center gap-1 rounded-lg bg-accent/15 px-2.5 py-1.5 text-xs font-semibold text-accent hover:bg-accent hover:text-white"
              >
                <FileCode2 className="h-3.5 w-3.5" /> Markdown 互转
              </button>
              <button
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="font-mono text-xs text-ink-muted">{Math.round(zoom * 100)}%</span>
              <button
                onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.1).toFixed(2))))}
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                onClick={() => setZoom(1)}
                title="重置缩放"
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
              <div className="relative">
                <button
                  onClick={() => setExportMenuOpen((o) => !o)}
                  className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs hover:border-accent"
                >
                  <Download className="h-3.5 w-3.5" /> 导出
                </button>
                {exportMenuOpen && (
                  <div className="absolute right-0 top-full z-40 mt-1.5 w-56 overflow-hidden rounded-xl border border-line bg-surface-elevated p-1 shadow-xl">
                    <button
                      onClick={() => void handleExport('png')}
                      className="block w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-surface-muted"
                    >
                      导出高清图片 (.png)
                    </button>
                    <button
                      onClick={() => void handleExport('svg')}
                      className="block w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-surface-muted"
                    >
                      导出矢量图 (.svg)
                    </button>
                    <div className="my-1 border-t border-line" />
                    <button
                      onClick={() => void handleExportStructured('md')}
                      className="block w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-surface-muted"
                    >
                      导出 Markdown 大纲 (.md)
                    </button>
                    <button
                      onClick={() => void handleExportStructured('mm')}
                      className="block w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-surface-muted"
                    >
                      导出 XMind/FreeMind 通用 (.mm)
                    </button>
                    <button
                      onClick={() => void handleExportStructured('json')}
                      className="block w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-surface-muted"
                    >
                      导出原始结构 (.mindmap.json)
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="relative flex-1 overflow-auto p-6">
            <div
              ref={canvasRef}
              style={{
                width: layout.width,
                height: layout.height,
                transform: `scale(${zoom})`,
                transformOrigin: 'top left',
              }}
              className="relative"
            >
              {/* Curved Bezier Connectors */}
              <svg
                width={layout.width}
                height={layout.height}
                className="pointer-events-none absolute inset-0"
              >
                {layout.nodes.map((n) => {
                  if (!n.parent) return null;
                  const x1 = n.parent.x + n.parent.w;
                  const y1 = n.parent.y + n.parent.h / 2;
                  const x2 = n.x;
                  const y2 = n.y + n.h / 2;
                  const mx = (x1 + x2) / 2;
                  return (
                    <path
                      key={`edge_${n.data.id}`}
                      d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                      fill="none"
                      stroke={n.color}
                      strokeOpacity={0.65}
                      strokeWidth={n.depth === 1 ? 2.5 : 1.8}
                    />
                  );
                })}
              </svg>

              {/* Node Boxes */}
              {layout.nodes.map((n) => {
                const isSelected = selectedNodeId === n.data.id;
                const isEditing = editingNodeId === n.data.id;
                return (
                  <div
                    key={n.data.id}
                    onClick={() => setSelectedNodeId(n.data.id)}
                    onDoubleClick={() => setEditingNodeId(n.data.id)}
                    style={{
                      left: n.x,
                      top: n.y,
                      width: n.w,
                      height: n.h,
                      borderColor: n.depth === 0 ? 'transparent' : n.color,
                      backgroundColor: n.depth === 0 ? n.color : undefined,
                    }}
                    className={`absolute flex cursor-pointer items-center justify-center rounded-xl border-2 px-3 text-xs font-semibold shadow-sm transition ${
                      n.depth === 0
                        ? 'text-white shadow-md'
                        : 'bg-surface-elevated text-ink'
                    } ${isSelected ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : ''}`}
                  >
                    {isEditing ? (
                      <input
                        autoFocus
                        defaultValue={n.data.text}
                        onBlur={(e) => {
                          const val = e.target.value.trim() || '未命名节点';
                          mutateRoot(
                            updateTreeNode(activeDoc.root, n.data.id, (cur) => ({
                              ...cur,
                              text: val,
                            }))
                          );
                          setEditingNodeId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === 'Escape') {
                            (e.target as HTMLInputElement).blur();
                          }
                        }}
                        className="w-full bg-transparent text-center text-xs outline-none"
                      />
                    ) : (
                      <span className="truncate">{n.data.text}</span>
                    )}

                    {n.data.children.length > 0 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          mutateRoot(
                            updateTreeNode(activeDoc.root, n.data.id, (cur) => ({
                              ...cur,
                              collapsed: !cur.collapsed,
                            }))
                          );
                        }}
                        title={n.data.collapsed ? '展开子节点' : '折叠子节点'}
                        className="absolute -right-2.5 flex h-5 w-5 items-center justify-center rounded-full border border-line bg-surface-elevated text-[10px] text-ink shadow"
                      >
                        {n.data.collapsed ? n.data.children.length : '−'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="text-sm font-medium text-ink-muted">当前未打开思维导图，可直接新建或从外部导入</p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              onClick={() => void handleCreateDoc()}
              className="flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white shadow-sm hover:brightness-110"
            >
              <Plus className="h-4 w-4" /> 新建思维导图
            </button>
            <button
              onClick={() => void handleImportMindMaps()}
              className="flex items-center gap-1.5 rounded-xl border border-line bg-surface-elevated px-3.5 py-2 text-xs font-medium text-ink hover:border-accent"
            >
              <Upload className="h-3.5 w-3.5" /> 导入 (.xmind / .md / .mm)
            </button>
            {!showListDrawer && docs.length > 0 && (
              <button
                onClick={() => setShowListDrawer(true)}
                className="flex items-center gap-1.5 rounded-xl border border-line bg-surface-elevated px-3.5 py-2 text-xs font-medium text-ink hover:border-accent"
              >
                <PanelLeft className="h-3.5 w-3.5" /> 展开已有列表 ({docs.length})
              </button>
            )}
          </div>
        </div>
      )}

      {/* Markdown Bidirectional Conversion Modal */}
      {mdModalOpen && activeDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={() => setMdModalOpen(false)}
        >
          <div
            className="flex w-full max-w-2xl flex-col rounded-2xl border border-line bg-surface-elevated p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold">思维导图 ↔ Markdown 一键互转</h3>
            <p className="mt-1 text-xs text-ink-muted">
              直接编辑下方 Markdown 大纲（`#`、`##` 与缩进列表 `-`），点击应用即可实时重绘导图；也可一键复制粘贴到双链笔记中。
            </p>
            <textarea
              rows={14}
              value={mdBuffer}
              onChange={(e) => setMdBuffer(e.target.value)}
              className="mt-3 w-full rounded-xl border border-line bg-surface p-3 font-mono text-xs outline-none focus:border-accent"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => {
                  void navigator.clipboard.writeText(mdBuffer);
                  pushToast('已复制 Markdown 大纲', 'success');
                }}
                className="rounded-xl border border-line px-4 py-2 text-xs font-medium hover:border-accent"
              >
                复制 Markdown
              </button>
              <button
                onClick={() => setMdModalOpen(false)}
                className="rounded-xl border border-line px-4 py-2 text-xs font-medium"
              >
                取消
              </button>
              <button
                onClick={() => {
                  const parsed = markdownToMindMap(mdBuffer);
                  mutateRoot(parsed, parsed.id);
                  setMdModalOpen(false);
                  pushToast('已从 Markdown 更新思维导图', 'success');
                }}
                className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
              >
                应用到导图
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

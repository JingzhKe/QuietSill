import React, { useCallback, useEffect, useRef, useState } from 'react';
import dagre from '@dagrejs/dagre';
import {
  addEdge,
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { toPng, toSvg } from 'html-to-image';
import { Code2, Copy, Download, LayoutTemplate, PanelLeft, Plus, Trash2, Upload, X } from 'lucide-react';
import { getApi } from '@/core/api';
import { useAppStore } from '@/store/useAppStore';
import type { FlowchartDoc } from '@/types/workbench';
import { flowchartToMermaid, mermaidToFlowchart } from './flowchartMermaid';

type FlowNodeData = { label: string; color?: string };

const PillNode: React.FC<NodeProps> = ({ data, selected }) => {
  const d = data as FlowNodeData;
  return (
    <div
      style={{ backgroundColor: d.color || '#0284c7' }}
      className={`min-w-[140px] rounded-full px-5 py-2.5 text-center text-xs font-semibold text-white shadow-md ${
        selected ? 'ring-2 ring-slate-900 dark:ring-white' : ''
      }`}
    >
      <Handle type="target" position={Position.Top} />
      {d.label}
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
};

const ProcessNode: React.FC<NodeProps> = ({ data, selected }) => {
  const d = data as FlowNodeData;
  return (
    <div
      style={{ borderColor: d.color || '#0ea5e9' }}
      className={`min-w-[160px] rounded-xl border-2 bg-surface-elevated px-4 py-3 text-center text-xs font-semibold text-ink shadow-sm ${
        selected ? 'ring-2 ring-accent' : ''
      }`}
    >
      <Handle type="target" position={Position.Top} />
      {d.label}
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
};

const DecisionNode: React.FC<NodeProps> = ({ data, selected }) => {
  const d = data as FlowNodeData;
  return (
    <div
      style={{ borderColor: d.color || '#f59e0b' }}
      className={`min-w-[155px] rounded-2xl border-2 border-dashed bg-amber-500/10 px-4 py-3 text-center text-xs font-bold text-ink shadow-sm ${
        selected ? 'ring-2 ring-amber-500' : ''
      }`}
    >
      <Handle type="target" position={Position.Top} />
      ◆ {d.label}
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
};

const NODE_TYPES = {
  pill: PillNode,
  process: ProcessNode,
  decision: DecisionNode,
};

function applyDagreLayout(nodes: Node[], edges: Edge[], dir: 'TB' | 'LR' = 'TB'): Node[] {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: dir, nodesep: 55, ranksep: 72 });
  nodes.forEach((n) => g.setNode(n.id, { width: 185, height: 54 }));
  edges.forEach((e) => g.setEdge(e.source, e.target));
  dagre.layout(g);
  return nodes.map((n) => {
    const pos = g.node(n.id);
    return {
      ...n,
      position: { x: pos.x - 92, y: pos.y - 27 },
    };
  });
}

export const FlowchartView: React.FC = () => {
  const focusEntityId = useAppStore((s) => s.focusEntityId);
  const pushToast = useAppStore((s) => s.pushToast);
  const isSplitMode = useAppStore((s) => Boolean(s.splitView));

  const [docs, setDocs] = useState<FlowchartDoc[]>([]);
  const [activeDoc, setActiveDoc] = useState<FlowchartDoc | null>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [showListDrawer, setShowListDrawer] = useState(!isSplitMode);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  useEffect(() => {
    setShowListDrawer(!isSplitMode);
  }, [isSplitMode]);
  const [mermaidOpen, setMermaidOpen] = useState(false);
  const [mermaidDraft, setMermaidDraft] = useState('');
  const [mermaidDir, setMermaidDir] = useState<'TD' | 'LR'>('TD');
  const flowWrapperRef = useRef<HTMLDivElement | null>(null);
  const saveTimer = useRef<number | null>(null);

  const load = async (selectId?: string) => {
    const list = await getApi().diagrams.listFlowcharts();
    setDocs(list);
    const target =
      list.find((d) => d.id === (selectId ?? focusEntityId ?? activeDoc?.id)) ?? list[0] ?? null;
    setActiveDoc(target);
    if (target) {
      setNodes(target.nodes as Node[]);
      setEdges(target.edges as Edge[]);
    }
  };

  useEffect(() => {
    void load(focusEntityId ?? undefined);
  }, [focusEntityId]);

  const scheduleSave = useCallback(
    (doc: FlowchartDoc, nextNodes: Node[], nextEdges: Edge[]) => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(async () => {
        const saved = await getApi().diagrams.saveFlowchart({
          ...doc,
          nodes: nextNodes.map((n) => ({
            id: n.id,
            type: n.type || 'process',
            position: n.position,
            data: n.data as FlowchartDoc['nodes'][number]['data'],
          })),
          edges: nextEdges.map((e) => ({
            id: e.id,
            source: e.source,
            target: e.target,
            label: typeof e.label === 'string' ? e.label : undefined,
            animated: e.animated,
          })),
        });
        setDocs((prev) => prev.map((d) => (d.id === saved.id ? saved : d)));
      }, 450);
    },
    []
  );

  useEffect(() => {
    if (activeDoc) scheduleSave(activeDoc, nodes, edges);
  }, [nodes, edges, activeDoc, scheduleSave]);

  const onConnect = useCallback(
    (params: Connection) =>
      setEdges((eds) => addEdge({ ...params, animated: false }, eds)),
    [setEdges]
  );

  const addNode = (type: 'pill' | 'process' | 'decision') => {
    const id = `n_${Date.now().toString(36)}`;
    const color = type === 'pill' ? '#0284c7' : type === 'decision' ? '#f59e0b' : '#0ea5e9';
    const label = type === 'pill' ? '起止节点' : type === 'decision' ? '条件判断？' : '执行步骤';
    setNodes((nds) => [
      ...nds,
      {
        id,
        type,
        position: { x: 180 + Math.random() * 140, y: 120 + Math.random() * 140 },
        data: { label, color },
      },
    ]);
    setSelectedNodeId(id);
  };

  const handleCreateDoc = async () => {
    const created = await getApi().diagrams.saveFlowchart({
      title: `流程图 ${docs.length + 1}`,
      nodes: [
        { id: 's1', type: 'pill', position: { x: 200, y: 40 }, data: { label: '开始', color: '#0284c7' } },
        { id: 's2', type: 'process', position: { x: 200, y: 150 }, data: { label: '核心处理步骤', color: '#0ea5e9' } },
      ],
      edges: [{ id: 'e1', source: 's1', target: 's2' }],
    });
    await load(created.id);
    pushToast('已创建新流程图', 'success');
  };

  const handleDeleteDoc = async (id: string) => {
    await getApi().diagrams.removeFlowchart(id);
    setActiveDoc(null);
    await load();
    pushToast('已删除流程图', 'info');
  };

  const handleAutoLayout = (dir: 'TB' | 'LR') => {
    setNodes((nds) => applyDagreLayout(nds, edges, dir));
    pushToast(`已完成 ${dir === 'TB' ? '纵向' : '横向'} Dagre 自动美化排版`, 'success');
  };

  const handleExport = async (format: 'png' | 'svg' | 'json' | 'mmd') => {
    if (!activeDoc) return;
    setExportMenuOpen(false);
    try {
      if (format === 'json' || format === 'mmd') {
        const snapshotDoc: FlowchartDoc = {
          ...activeDoc,
          nodes: nodes.map((n) => ({
            id: n.id,
            type: n.type || 'process',
            position: n.position,
            data: n.data as FlowchartDoc['nodes'][number]['data'],
          })),
          edges: edges.map((e) => ({
            id: e.id,
            source: e.source,
            target: e.target,
            label: typeof e.label === 'string' ? e.label : undefined,
            animated: e.animated,
          })),
        };
        const res = await getApi().diagrams.exportFlowchart({
          doc: snapshotDoc,
          format,
          mermaidText:
            format === 'mmd'
              ? flowchartToMermaid(snapshotDoc.nodes, snapshotDoc.edges, mermaidDir)
              : undefined,
        });
        if (!res.canceled && res.filePath) {
          pushToast(`已导出至：${res.filePath}`, 'success');
        }
        return;
      }

      if (!flowWrapperRef.current) return;
      const dataUrl =
        format === 'png'
          ? await toPng(flowWrapperRef.current, { pixelRatio: 2, backgroundColor: '#f8fafc' })
          : await toSvg(flowWrapperRef.current, { backgroundColor: '#f8fafc' });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${activeDoc.title}.${format}`;
      a.click();
      pushToast(`已导出 ${format.toUpperCase()}`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '导出失败，请重试', 'error');
    }
  };

  const handleImportFiles = async () => {
    try {
      const imported = await getApi().diagrams.importFlowcharts();
      if (imported.length === 0) return;
      await load(imported[0].id);
      const first = imported[0];
      setNodes(applyDagreLayout(first.nodes as Node[], first.edges as Edge[], 'TB'));
      setEdges(first.edges as Edge[]);
      pushToast(`已导入 ${imported.length} 张流程图`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '导入流程图失败', 'error');
    }
  };

  const openMermaidModal = () => {
    const flowNodes: FlowchartDoc['nodes'] = nodes.map((n) => ({
      id: n.id,
      type: n.type || 'process',
      position: n.position,
      data: n.data as FlowchartDoc['nodes'][number]['data'],
    }));
    const flowEdges: FlowchartDoc['edges'] = edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: typeof e.label === 'string' ? e.label : undefined,
      animated: e.animated,
    }));
    setMermaidDraft(flowchartToMermaid(flowNodes, flowEdges, mermaidDir));
    setMermaidOpen(true);
  };

  const applyMermaidDraft = () => {
    const parsed = mermaidToFlowchart(mermaidDraft);
    if (parsed.nodes.length === 0) {
      pushToast('未能识别到有效 Mermaid 节点，请检查语法（如 A[开始] --> B[结束]）', 'error');
      return;
    }
    const laidOut = applyDagreLayout(parsed.nodes as Node[], parsed.edges as Edge[], parsed.direction);
    setNodes(laidOut);
    setEdges(parsed.edges as Edge[]);
    setSelectedNodeId(null);
    setMermaidOpen(false);
    pushToast(`已从 Mermaid 生成 ${parsed.nodes.length} 个节点并完成自动排版`, 'success');
  };

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? null;

  return (
    <div className="relative flex h-full overflow-hidden">
      {/* Left List */}
      {showListDrawer && (
      <aside
        className={`flex w-[225px] shrink-0 flex-col border-r border-line bg-surface-elevated ${
          isSplitMode ? 'absolute inset-y-0 left-0 z-30 shadow-2xl' : ''
        }`}
      >
        <div className="flex items-center justify-between border-b border-line p-3">
          <span className="text-sm font-bold">流程图 ({docs.length})</span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => void handleImportFiles()}
              title="导入 .json / .mmd / .md Mermaid 流程图"
              className="flex items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1.5 text-xs font-medium hover:border-accent"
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
                setNodes(d.nodes as Node[]);
                setEdges(d.edges as Edge[]);
                setSelectedNodeId(null);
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

        {/* Selected Node Inspector */}
        {selectedNode && (
          <div className="border-t border-line p-3 space-y-2">
            <div className="text-xs font-bold text-ink-muted">选中节点属性</div>
            <input
              value={(selectedNode.data as FlowNodeData).label ?? ''}
              onChange={(e) => {
                const val = e.target.value;
                setNodes((nds) =>
                  nds.map((n) =>
                    n.id === selectedNode.id ? { ...n, data: { ...n.data, label: val } } : n
                  )
                );
              }}
              className="w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs outline-none focus:border-accent"
            />
            <div className="flex items-center gap-1.5">
              {['#0284c7', '#10b981', '#8b5cf6', '#f59e0b', '#f43f5e'].map((c) => (
                <button
                  key={c}
                  onClick={() =>
                    setNodes((nds) =>
                      nds.map((n) =>
                        n.id === selectedNode.id ? { ...n, data: { ...n.data, color: c } } : n
                      )
                    )
                  }
                  style={{ backgroundColor: c }}
                  className="h-5 w-5 rounded-full border border-white/50 shadow-sm"
                />
              ))}
              <button
                onClick={() => {
                  setNodes((nds) => nds.filter((n) => n.id !== selectedNode.id));
                  setEdges((eds) =>
                    eds.filter((e) => e.source !== selectedNode.id && e.target !== selectedNode.id)
                  );
                  setSelectedNodeId(null);
                }}
                className="ml-auto rounded-lg bg-rose-500/15 px-2 py-1 text-[11px] font-medium text-rose-500"
              >
                删除
              </button>
            </div>
          </div>
        )}
      </aside>
      )}

      {/* Main Canvas */}
      {activeDoc ? (
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-elevated px-3.5 py-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                onClick={() => setShowListDrawer((v) => !v)}
                title={showListDrawer ? '收起流程图列表' : '展开流程图列表'}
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
                title="新建一张空白流程图"
                className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-accent px-2 py-1 text-xs font-semibold text-white hover:brightness-110"
              >
                <Plus className="h-3.5 w-3.5" /> 新建
              </button>
              <input
                value={activeDoc.title}
                onChange={(e) => setActiveDoc({ ...activeDoc, title: e.target.value })}
                className="min-w-[110px] flex-1 bg-transparent text-sm font-bold outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                onClick={() => addNode('pill')}
                className="rounded-lg border border-line bg-surface px-2.5 py-1.5 hover:border-accent"
              >
                + 起止节点
              </button>
              <button
                onClick={() => addNode('process')}
                className="rounded-lg border border-line bg-surface px-2.5 py-1.5 hover:border-accent"
              >
                + 步骤框
              </button>
              <button
                onClick={() => addNode('decision')}
                className="rounded-lg border border-line bg-surface px-2.5 py-1.5 hover:border-accent"
              >
                + 判断分支
              </button>
              <button
                onClick={() => handleAutoLayout('TB')}
                className="flex items-center gap-1 rounded-lg bg-accent/15 px-2.5 py-1.5 font-semibold text-accent hover:bg-accent hover:text-white"
              >
                <LayoutTemplate className="h-3.5 w-3.5" /> 纵向排版
              </button>
              <button
                onClick={() => handleAutoLayout('LR')}
                className="rounded-lg border border-line px-2.5 py-1.5 hover:border-accent"
              >
                横向排版
              </button>
              <button
                onClick={openMermaidModal}
                className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 font-medium hover:border-accent"
              >
                <Code2 className="h-3.5 w-3.5 text-accent" /> Mermaid 互转
              </button>
              <div className="relative">
                <button
                  onClick={() => setExportMenuOpen((o) => !o)}
                  className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 hover:border-accent"
                >
                  <Download className="h-3.5 w-3.5" /> 导出
                </button>
                {exportMenuOpen && (
                  <div className="absolute right-0 top-full z-40 mt-1.5 w-48 overflow-hidden rounded-xl border border-line bg-surface-elevated p-1 shadow-xl">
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
                      onClick={() => void handleExport('mmd')}
                      className="block w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-surface-muted"
                    >
                      导出 Mermaid 语法 (.mmd)
                    </button>
                    <button
                      onClick={() => void handleExport('json')}
                      className="block w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-surface-muted"
                    >
                      导出工程数据 (.flowchart.json)
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div ref={flowWrapperRef} className="relative flex-1 bg-surface">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={NODE_TYPES}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodeClick={(_e, node) => setSelectedNodeId(node.id)}
              onPaneClick={() => setSelectedNodeId(null)}
              fitView
            >
              <Background gap={18} size={1} />
              <Controls />
              <MiniMap />
            </ReactFlow>

            {/* Floating node inspector when left sidebar is collapsed (e.g. split-pane mode) */}
            {selectedNode && !showListDrawer && (
              <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface-elevated/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
                <input
                  value={(selectedNode.data as FlowNodeData).label ?? ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNodes((nds) =>
                      nds.map((n) =>
                        n.id === selectedNode.id ? { ...n, data: { ...n.data, label: val } } : n
                      )
                    );
                  }}
                  placeholder="节点名称"
                  className="w-36 rounded-lg border border-line bg-surface px-2 py-1 text-xs outline-none focus:border-accent"
                />
                <div className="flex items-center gap-1">
                  {['#0284c7', '#10b981', '#8b5cf6', '#f59e0b', '#f43f5e'].map((c) => (
                    <button
                      key={c}
                      onClick={() =>
                        setNodes((nds) =>
                          nds.map((n) =>
                            n.id === selectedNode.id ? { ...n, data: { ...n.data, color: c } } : n
                          )
                        )
                      }
                      style={{ backgroundColor: c }}
                      className="h-4 w-4 rounded-full border border-white/60 shadow-sm"
                    />
                  ))}
                </div>
                <button
                  onClick={() => {
                    setNodes((nds) => nds.filter((n) => n.id !== selectedNode.id));
                    setEdges((eds) =>
                      eds.filter((e) => e.source !== selectedNode.id && e.target !== selectedNode.id)
                    );
                    setSelectedNodeId(null);
                  }}
                  className="rounded-lg bg-rose-500/15 px-2 py-1 text-[11px] font-medium text-rose-500 hover:bg-rose-500 hover:text-white"
                >
                  删除节点
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="text-sm font-medium text-ink-muted">当前未打开流程图，可直接新建或从外部导入</p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              onClick={() => void handleCreateDoc()}
              className="flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white shadow-sm hover:brightness-110"
            >
              <Plus className="h-4 w-4" /> 新建流程图
            </button>
            <button
              onClick={() => void handleImportFiles()}
              className="flex items-center gap-1.5 rounded-xl border border-line bg-surface-elevated px-3.5 py-2 text-xs font-medium text-ink hover:border-accent"
            >
              <Upload className="h-3.5 w-3.5" /> 导入 (.json / Mermaid)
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

      {/* Mermaid Bidirectional Modal */}
      {mermaidOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={() => setMermaidOpen(false)}
        >
          <div
            className="flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-surface-elevated shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold">Mermaid 语法双向互转</h3>
                <p className="text-[11px] text-ink-muted">
                  可直接复制下方 Mermaid 代码贴入双链笔记，或粘贴 Mermaid 代码一键生成画布流程图
                </p>
              </div>
              <button
                onClick={() => setMermaidOpen(false)}
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="text-ink-muted">生成方向：</span>
                  {(['TD', 'LR'] as const).map((d) => (
                    <button
                      key={d}
                      onClick={() => {
                        setMermaidDir(d);
                        const fn: FlowchartDoc['nodes'] = nodes.map((n) => ({
                          id: n.id,
                          type: n.type || 'process',
                          position: n.position,
                          data: n.data as FlowchartDoc['nodes'][number]['data'],
                        }));
                        const fe: FlowchartDoc['edges'] = edges.map((e) => ({
                          id: e.id,
                          source: e.source,
                          target: e.target,
                          label: typeof e.label === 'string' ? e.label : undefined,
                          animated: e.animated,
                        }));
                        setMermaidDraft(flowchartToMermaid(fn, fe, d));
                      }}
                      className={`rounded-lg border px-2.5 py-1 ${
                        mermaidDir === d
                          ? 'border-accent bg-accent/15 font-semibold text-accent'
                          : 'border-line bg-surface'
                      }`}
                    >
                      {d === 'TD' ? '纵向 (TD)' : '横向 (LR)'}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => {
                    void navigator.clipboard.writeText(`\`\`\`mermaid\n${mermaidDraft}\n\`\`\``);
                    pushToast('已复制 Mermaid 代码块（可直接贴入笔记）', 'success');
                  }}
                  className="flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 hover:border-accent"
                >
                  <Copy className="h-3.5 w-3.5" /> 复制 Markdown 代码块
                </button>
              </div>

              <textarea
                rows={12}
                value={mermaidDraft}
                onChange={(e) => setMermaidDraft(e.target.value)}
                placeholder={'flowchart TD\n  A(["开始研究"]) --> B["文献检索"]\n  B --> C{"数据充分？"}\n  C -->|"是"| D["实证分析"]'}
                className="w-full rounded-xl border border-line bg-surface p-3.5 font-mono text-xs leading-relaxed text-ink outline-none focus:border-accent"
              />

              <div className="flex items-center justify-end gap-2">
                <button
                  onClick={() => setMermaidOpen(false)}
                  className="rounded-xl border border-line px-4 py-2 text-xs hover:bg-surface-muted"
                >
                  取消
                </button>
                <button
                  onClick={applyMermaidDraft}
                  className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
                >
                  应用到当前画布并自动排版
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

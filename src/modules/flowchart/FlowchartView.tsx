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
import { Download, LayoutTemplate, Plus, Trash2 } from 'lucide-react';
import { getApi } from '@/core/api';
import { useAppStore } from '@/store/useAppStore';
import type { FlowchartDoc } from '@/types/workbench';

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

  const [docs, setDocs] = useState<FlowchartDoc[]>([]);
  const [activeDoc, setActiveDoc] = useState<FlowchartDoc | null>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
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

  const handleExport = async (format: 'png' | 'svg') => {
    if (!flowWrapperRef.current || !activeDoc) return;
    try {
      const dataUrl =
        format === 'png'
          ? await toPng(flowWrapperRef.current, { pixelRatio: 2, backgroundColor: '#f8fafc' })
          : await toSvg(flowWrapperRef.current, { backgroundColor: '#f8fafc' });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${activeDoc.title}.${format}`;
      a.click();
      pushToast(`已导出 ${format.toUpperCase()}`, 'success');
    } catch {
      pushToast('导出失败，请重试', 'error');
    }
  };

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? null;

  return (
    <div className="flex h-full overflow-hidden">
      {/* Left List */}
      <aside className="flex w-[225px] shrink-0 flex-col border-r border-line bg-surface-elevated">
        <div className="flex items-center justify-between border-b border-line p-3">
          <span className="text-sm font-bold">流程图 ({docs.length})</span>
          <button
            onClick={() => void handleCreateDoc()}
            className="flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" /> 新建
          </button>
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

      {/* Main Canvas */}
      {activeDoc ? (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-elevated px-4 py-2.5">
            <input
              value={activeDoc.title}
              onChange={(e) => setActiveDoc({ ...activeDoc, title: e.target.value })}
              className="min-w-[160px] bg-transparent text-sm font-bold outline-none"
            />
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
                onClick={() => void handleExport('png')}
                className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 hover:border-accent"
              >
                <Download className="h-3.5 w-3.5" /> PNG
              </button>
              <button
                onClick={() => void handleExport('svg')}
                className="rounded-lg border border-line px-2.5 py-1.5 hover:border-accent"
              >
                SVG
              </button>
            </div>
          </div>

          <div ref={flowWrapperRef} className="flex-1 bg-surface">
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
          </div>
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center text-sm text-ink-muted">
          请选择或新建一张流程图
        </div>
      )}
    </div>
  );
};

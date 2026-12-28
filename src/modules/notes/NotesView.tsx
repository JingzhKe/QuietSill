import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  BookTemplate,
  Code2,
  Download,
  Eye,
  FilePlus,
  Heading2,
  Link2,
  List,
  ListChecks,
  Pin,
  Search,
  Share2,
  SplitSquareVertical,
  Trash2,
  Upload,
} from 'lucide-react';
import 'katex/dist/katex.min.css';
import { getApi } from '@/core/api';
import { useAppStore } from '@/store/useAppStore';
import type { NoteDoc, NoteMeta } from '@/types/workbench';
import { extractOutline, extractWikiLinks, markdownToHtml } from './markdownCodec';
import { NoteGraphView } from './NoteGraphView';
import { SnippetsModal } from './SnippetsModal';

export const NotesView: React.FC = () => {
  const focusEntityId = useAppStore((s) => s.focusEntityId);
  const pushToast = useAppStore((s) => s.pushToast);

  const [metas, setMetas] = useState<NoteMeta[]>([]);
  const [activeNote, setActiveNote] = useState<NoteDoc | null>(null);
  const [filter, setFilter] = useState('');
  const [editorMode, setEditorMode] = useState<'split' | 'edit' | 'preview' | 'graph'>('split');
  const [slashOpen, setSlashOpen] = useState(false);
  const [snippetsOpen, setSnippetsOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const saveTimer = useRef<number | null>(null);

  const refreshList = async (selectId?: string) => {
    const list = await getApi().notes.list();
    setMetas(list);
    const targetId = selectId ?? focusEntityId ?? activeNote?.id ?? list[0]?.id;
    if (targetId) {
      const doc = await getApi().notes.get(targetId);
      if (doc) setActiveNote(doc);
    } else {
      setActiveNote(null);
    }
  };

  useEffect(() => {
    void refreshList(focusEntityId ?? undefined);
  }, [focusEntityId]);

  const triggerAutoSave = (doc: NoteDoc) => {
    setDirty(true);
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      const saved = await getApi().notes.save(doc);
      setDirty(false);
      const list = await getApi().notes.list();
      setMetas(list);
      setActiveNote((cur) => (cur?.id === saved.id ? { ...cur, updatedAt: saved.updatedAt, links: saved.links } : cur));
    }, 500);
  };

  const handleCreateNote = async () => {
    const doc = await getApi().notes.save({
      title: `未命名笔记 ${metas.length + 1}`,
      folder: '默认笔记本',
      content: `# 新建知识笔记\n\n使用 \`[[笔记标题]]\` 可自动建立双向链接，输入 \`/\` 呼出快捷插入菜单。\n`,
    });
    await refreshList(doc.id);
    pushToast('已创建本地 Markdown 笔记', 'success');
  };

  const handleImportNotes = async () => {
    try {
      const imported = await getApi().notes.importFiles();
      if (imported.length === 0) return;
      await refreshList(imported[0].id);
      pushToast(`已导入 ${imported.length} 篇外部笔记`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '导入笔记失败', 'error');
    }
  };

  const handleExportNote = async (format: 'md' | 'html' | 'pdf') => {
    if (!activeNote) return;
    setExportMenuOpen(false);
    try {
      const res = await getApi().notes.exportFile({
        title: activeNote.title,
        content: activeNote.content,
        html: renderedHtml,
        format,
      });
      if (!res.canceled && res.filePath) {
        pushToast(`已导出 ${format.toUpperCase()} 至：${res.filePath}`, 'success');
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '导出笔记失败', 'error');
    }
  };

  const handleExportAllNotesZip = async () => {
    setExportMenuOpen(false);
    try {
      const res = await getApi().notes.exportAllZip();
      if (!res.canceled && res.filePath) {
        pushToast(`全部笔记已打包导出至：${res.filePath}`, 'success');
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '打包导出失败', 'error');
    }
  };

  const handleDeleteNote = async (id: string) => {
    await getApi().notes.remove(id);
    setActiveNote(null);
    await refreshList();
    pushToast('已删除笔记', 'info');
  };

  const insertAtCursor = (snippet: string) => {
    if (!activeNote) return;
    const ta = textareaRef.current;
    const start = ta?.selectionStart ?? activeNote.content.length;
    const end = ta?.selectionEnd ?? activeNote.content.length;
    const nextContent =
      activeNote.content.slice(0, start) + snippet + activeNote.content.slice(end);
    const next = { ...activeNote, content: nextContent };
    setActiveNote(next);
    triggerAutoSave(next);
    setSlashOpen(false);
    window.setTimeout(() => {
      if (ta) {
        ta.focus();
        ta.setSelectionRange(start + snippet.length, start + snippet.length);
      }
    }, 20);
  };

  const handlePasteImage = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const item = Array.from(e.clipboardData.items).find((i) => i.type.startsWith('image/'));
    if (!item) return;
    e.preventDefault();
    const file = item.getAsFile();
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result ?? '');
      const ext = file.type.split('/')[1] || 'png';
      const localUrl = await getApi().notes.saveImage(dataUrl, ext);
      insertAtCursor(`\n![粘贴图片](${localUrl})\n`);
      pushToast('图片已保存到本地 assets/ 目录', 'success');
    };
    reader.readAsDataURL(file);
  };

  const openLinkedNoteByTitle = async (title: string) => {
    const found = metas.find((m) => m.title.toLowerCase() === title.toLowerCase());
    if (found) {
      const doc = await getApi().notes.get(found.id);
      if (doc) setActiveNote(doc);
    } else {
      const created = await getApi().notes.save({
        title,
        folder: activeNote?.folder ?? '默认笔记本',
        content: `# ${title}\n\n来自 [[${activeNote?.title ?? ''}]] 的双向链接。\n`,
      });
      await refreshList(created.id);
      pushToast(`已自动创建双链笔记「${title}」`, 'success');
    }
  };

  const filteredMetas = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return metas;
    return metas.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.folder.toLowerCase().includes(q) ||
        m.excerpt.toLowerCase().includes(q)
    );
  }, [metas, filter]);

  const outline = useMemo(
    () => (activeNote ? extractOutline(activeNote.content) : []),
    [activeNote?.content]
  );

  const outboundLinks = useMemo(
    () => (activeNote ? extractWikiLinks(activeNote.content) : []),
    [activeNote?.content]
  );

  const backlinks = useMemo(() => {
    if (!activeNote) return [];
    return metas.filter(
      (m) =>
        m.id !== activeNote.id &&
        m.links.some((l) => l.toLowerCase() === activeNote.title.toLowerCase())
    );
  }, [metas, activeNote]);

  const renderedHtml = useMemo(() => {
    if (!activeNote) return '';
    return markdownToHtml(activeNote.content);
  }, [activeNote?.content]);

  const slashCommands = [
    { label: '二级标题', snippet: '\n## 章节标题\n' },
    { label: '待办复选框', snippet: '\n- [ ] 待办事项\n' },
    { label: 'LaTeX 公式块', snippet: '\n$$\nY = \\beta_0 + \\beta_1 X + \\varepsilon\n$$\n' },
    { label: '代码块', snippet: '\n```typescript\n// code here\n```\n' },
    { label: '三线表 / Markdown 表格', snippet: '\n| 变量 | 均值 | 标准差 |\n| --- | :---: | :---: |\n| X | 3.45 | 0.82 |\n' },
    { label: '插入双向链接', snippet: '[[笔记标题]]' },
  ];

  return (
    <div className="flex h-full overflow-hidden">
      {/* Left Note List */}
      <aside className="flex w-[250px] shrink-0 flex-col border-r border-line bg-surface-elevated">
        <div className="flex items-center justify-between border-b border-line p-3">
          <span className="text-sm font-bold">知识笔记 ({metas.length})</span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => void handleImportNotes()}
              title="从外部导入 .md / .markdown / .txt（支持多选）"
              className="flex items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1.5 text-xs font-medium text-ink hover:border-accent"
            >
              <Upload className="h-3.5 w-3.5" /> 导入
            </button>
            <button
              onClick={() => void handleCreateNote()}
              title="新建 Markdown 笔记"
              className="flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-semibold text-white hover:brightness-110"
            >
              <FilePlus className="h-3.5 w-3.5" /> 新建
            </button>
          </div>
        </div>

        <div className="p-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs">
            <Search className="h-3.5 w-3.5 text-ink-muted" />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="筛选笔记..."
              className="w-full bg-transparent outline-none"
            />
          </div>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto px-2.5 pb-4">
          {filteredMetas.map((m) => (
            <button
              key={m.id}
              onClick={() =>
                void getApi()
                  .notes.get(m.id)
                  .then((doc) => doc && setActiveNote(doc))
              }
              className={`block w-full rounded-xl p-2.5 text-left transition ${
                activeNote?.id === m.id
                  ? 'bg-accent/15 text-ink ring-1 ring-accent/40'
                  : 'hover:bg-surface-muted'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-xs font-semibold">{m.title}</span>
                {m.pinned && <Pin className="h-3 w-3 shrink-0 text-accent" />}
              </div>
              <div className="mt-1 truncate text-[11px] text-ink-muted">{m.excerpt || '空白笔记'}</div>
              <div className="mt-1 text-[10px] text-ink-muted/80">{m.folder}</div>
            </button>
          ))}
        </div>
      </aside>

      {/* Center Editor */}
      {activeNote ? (
        <div className="flex flex-1 flex-col overflow-hidden bg-surface">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-elevated px-4 py-2.5">
            <input
              value={activeNote.title}
              onChange={(e) => {
                const next = { ...activeNote, title: e.target.value };
                setActiveNote(next);
                triggerAutoSave(next);
              }}
              className="min-w-[180px] flex-1 bg-transparent text-base font-bold outline-none"
              placeholder="输入笔记标题..."
            />

            <div className="flex items-center gap-1">
              <button
                onClick={() => insertAtCursor('**加粗**')}
                title="加粗"
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => insertAtCursor('\n## ')}
                title="标题"
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <Heading2 className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => insertAtCursor('\n- ')}
                title="列表"
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => insertAtCursor('\n- [ ] ')}
                title="任务列表"
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <ListChecks className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => insertAtCursor('\n```ts\n\n```\n')}
                title="代码块"
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <Code2 className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setSlashOpen((o) => !o)}
                title="快捷插入菜单 (/)"
                className="rounded-lg border border-line px-2 py-1 text-[11px] font-medium text-ink-muted hover:border-accent hover:text-ink"
              >
                / 插入
              </button>
              <button
                onClick={() => setSnippetsOpen(true)}
                title="常用模板与文本片段库"
                className="flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-[11px] font-medium text-ink-muted hover:border-accent hover:text-ink"
              >
                <BookTemplate className="h-3.5 w-3.5" /> 模板库
              </button>

              <div className="relative">
                <button
                  onClick={() => setExportMenuOpen((o) => !o)}
                  title="导出当前笔记或全部笔记"
                  className="flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-[11px] font-medium text-ink-muted hover:border-accent hover:text-ink"
                >
                  <Download className="h-3.5 w-3.5" /> 导出
                </button>
                {exportMenuOpen && (
                  <div className="absolute right-0 top-full z-40 mt-1.5 w-48 overflow-hidden rounded-xl border border-line bg-surface-elevated p-1 shadow-xl">
                    <button
                      onClick={() => void handleExportNote('md')}
                      className="block w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-surface-muted"
                    >
                      导出 Markdown (.md)
                    </button>
                    <button
                      onClick={() => void handleExportNote('pdf')}
                      className="block w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-surface-muted"
                    >
                      导出 PDF 文档 (.pdf)
                    </button>
                    <button
                      onClick={() => void handleExportNote('html')}
                      className="block w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-surface-muted"
                    >
                      导出独立网页 (.html)
                    </button>
                    <div className="my-1 border-t border-line" />
                    <button
                      onClick={() => void handleExportAllNotesZip()}
                      className="block w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-accent hover:bg-surface-muted"
                    >
                      打包导出全部笔记 (.zip)
                    </button>
                  </div>
                )}
              </div>

              <span className="mx-1 text-line">|</span>

              <div className="flex rounded-lg border border-line p-0.5 text-[11px]">
                <button
                  onClick={() => setEditorMode('edit')}
                  className={`rounded px-2 py-1 ${
                    editorMode === 'edit' ? 'bg-accent text-white' : 'text-ink-muted'
                  }`}
                >
                  编辑
                </button>
                <button
                  onClick={() => setEditorMode('split')}
                  className={`flex items-center gap-1 rounded px-2 py-1 ${
                    editorMode === 'split' ? 'bg-accent text-white' : 'text-ink-muted'
                  }`}
                >
                  <SplitSquareVertical className="h-3 w-3" /> 分屏
                </button>
                <button
                  onClick={() => setEditorMode('preview')}
                  className={`flex items-center gap-1 rounded px-2 py-1 ${
                    editorMode === 'preview' ? 'bg-accent text-white' : 'text-ink-muted'
                  }`}
                >
                  <Eye className="h-3 w-3" /> 阅读
                </button>
                <button
                  onClick={() => setEditorMode('graph')}
                  className={`flex items-center gap-1 rounded px-2 py-1 ${
                    editorMode === 'graph' ? 'bg-accent text-white' : 'text-ink-muted'
                  }`}
                >
                  <Share2 className="h-3 w-3" /> 图谱
                </button>
              </div>

              <button
                onClick={() => {
                  const next = { ...activeNote, pinned: !activeNote.pinned };
                  setActiveNote(next);
                  triggerAutoSave(next);
                }}
                title="置顶笔记"
                className={`rounded-lg p-1.5 ${
                  activeNote.pinned ? 'text-accent' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Pin className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => void handleDeleteNote(activeNote.id)}
                title="删除笔记"
                className="rounded-lg p-1.5 text-ink-muted hover:bg-rose-500/10 hover:text-rose-500"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Slash Quick Menu */}
          {slashOpen && (
            <div className="flex flex-wrap gap-1.5 border-b border-line bg-surface-muted/70 px-4 py-2">
              {slashCommands.map((cmd) => (
                <button
                  key={cmd.label}
                  onClick={() => insertAtCursor(cmd.snippet)}
                  className="rounded-lg border border-line bg-surface-elevated px-2.5 py-1 text-xs hover:border-accent"
                >
                  + {cmd.label}
                </button>
              ))}
            </div>
          )}

          {/* Editor + Preview or Knowledge Graph Panes */}
          <div className="flex flex-1 overflow-hidden">
            {editorMode === 'graph' ? (
              <div className="flex-1 overflow-hidden">
                <NoteGraphView
                  notes={metas}
                  activeNoteId={activeNote.id}
                  onOpenNote={(id) => {
                    void getApi()
                      .notes.get(id)
                      .then((doc) => {
                        if (doc) {
                          setActiveNote(doc);
                          setEditorMode('split');
                        }
                      });
                  }}
                />
              </div>
            ) : (
              <>
                {(editorMode === 'edit' || editorMode === 'split') && (
                  <textarea
                    ref={textareaRef}
                    value={activeNote.content}
                    onPaste={(e) => void handlePasteImage(e)}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val.endsWith('\n/')) setSlashOpen(true);
                      const next = { ...activeNote, content: val };
                      setActiveNote(next);
                      triggerAutoSave(next);
                    }}
                    placeholder="使用标准 Markdown 写作，支持 [[双链]]、$LaTeX$ 公式与直接粘贴本地图片..."
                    className="h-full flex-1 resize-none border-r border-line bg-surface p-6 font-mono text-sm leading-relaxed text-ink outline-none"
                  />
                )}

                {(editorMode === 'preview' || editorMode === 'split') && (
                  <div
                    className="prose prose-slate dark:prose-invert max-w-none flex-1 overflow-y-auto p-6 text-sm"
                    dangerouslySetInnerHTML={{ __html: renderedHtml }}
                  />
                )}
              </>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-line bg-surface-elevated px-4 py-1.5 text-[11px] text-ink-muted">
            <span>本地文件：notes/{activeNote.id}.md</span>
            <span>{dirty ? '保存中...' : '已自动保存到本地'}</span>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center text-sm text-ink-muted">
          <p>选择左侧笔记或新建一篇 Markdown 文档</p>
        </div>
      )}

      {/* Right Outline & Backlinks Panel */}
      {activeNote && (
        <aside className="hidden w-[230px] shrink-0 flex-col border-l border-line bg-surface-elevated p-4 xl:flex">
          <div className="mb-4">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-muted">
              文档大纲
            </h3>
            {outline.length === 0 ? (
              <div className="text-xs text-ink-muted">暂无标题层级</div>
            ) : (
              <div className="space-y-1">
                {outline.map((item, i) => (
                  <div
                    key={i}
                    style={{ paddingLeft: `${(item.level - 1) * 10}px` }}
                    className="truncate text-xs text-ink hover:text-accent"
                  >
                    {item.text}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mb-4 border-t border-line pt-4">
            <h3 className="mb-2 flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-ink-muted">
              <Link2 className="h-3.5 w-3.5" /> 出链 ({outboundLinks.length})
            </h3>
            {outboundLinks.length === 0 ? (
              <div className="text-xs text-ink-muted">输入 [[标题]] 建立双链</div>
            ) : (
              <div className="space-y-1">
                {outboundLinks.map((title) => (
                  <button
                    key={title}
                    onClick={() => void openLinkedNoteByTitle(title)}
                    className="block w-full truncate rounded-lg bg-accent/10 px-2 py-1 text-left text-xs font-medium text-accent hover:bg-accent hover:text-white"
                  >
                    [[{title}]]
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-line pt-4">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-muted">
              反向链接 ({backlinks.length})
            </h3>
            {backlinks.length === 0 ? (
              <div className="text-xs text-ink-muted">暂无其他笔记链接到此页</div>
            ) : (
              <div className="space-y-1">
                {backlinks.map((b) => (
                  <button
                    key={b.id}
                    onClick={() =>
                      void getApi()
                        .notes.get(b.id)
                        .then((doc) => doc && setActiveNote(doc))
                    }
                    className="block w-full truncate rounded-lg border border-line bg-surface px-2 py-1.5 text-left text-xs hover:border-accent"
                  >
                    {b.title}
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
      )}
      <SnippetsModal
        open={snippetsOpen}
        onClose={() => setSnippetsOpen(false)}
        onInsert={(content) => insertAtCursor(content)}
      />
    </div>
  );
};

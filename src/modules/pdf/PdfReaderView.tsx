import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  ClipboardPaste,
  Columns2,
  FilePlus2,
  FolderOpen,
  Highlighter,
  PanelLeft,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { getApi } from '@/core/api';
import { useAppStore } from '@/store/useAppStore';
import type { NoteMeta, PdfDocEntry } from '@/types/workbench';

export const PdfReaderView: React.FC = () => {
  const pushToast = useAppStore((s) => s.pushToast);
  const setSplitView = useAppStore((s) => s.setSplitView);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const isSplitMode = useAppStore((s) => Boolean(s.splitView));

  const [pdfs, setPdfs] = useState<PdfDocEntry[]>([]);
  const [activePdf, setActivePdf] = useState<PdfDocEntry | null>(null);
  const [notes, setNotes] = useState<NoteMeta[]>([]);
  const [showListDrawer, setShowListDrawer] = useState(!isSplitMode);
  const [excerptOpen, setExcerptOpen] = useState(false);

  const [pageInput, setPageInput] = useState<number>(1);
  const [viewerPage, setViewerPage] = useState<number>(1);
  const [targetNoteId, setTargetNoteId] = useState<string>('');
  const [excerptText, setExcerptText] = useState('');
  const [commentText, setCommentText] = useState('');
  const [savingExcerpt, setSavingExcerpt] = useState(false);

  useEffect(() => {
    setShowListDrawer(!isSplitMode);
  }, [isSplitMode]);

  const loadAll = async (selectId?: string) => {
    const [pdfList, noteList] = await Promise.all([getApi().pdf.list(), getApi().notes.list()]);
    setPdfs(pdfList);
    setNotes(noteList);
    const target = pdfList.find((p) => p.id === (selectId ?? activePdf?.id)) ?? pdfList[0] ?? null;
    setActivePdf(target);
    if (target) {
      setPageInput(target.lastPage || 1);
      setViewerPage(target.lastPage || 1);
      setTargetNoteId(target.linkedNoteId ?? '');
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleOpenLocalPdf = async () => {
    const opened = await getApi().pdf.openDialog();
    if (!opened) return;
    await loadAll(opened.id);
    if (isSplitMode) setShowListDrawer(false);
    pushToast(`已打开本地 PDF：《${opened.title}》`, 'success');
  };

  const handleRemovePdf = async (id: string) => {
    await getApi().pdf.remove(id);
    if (activePdf?.id === id) setActivePdf(null);
    await loadAll();
    pushToast('已从最近阅读列表移除（不删除原文件）', 'info');
  };

  const handleJumpPage = async () => {
    if (!activePdf) return;
    const p = Math.max(1, Math.round(pageInput || 1));
    setPageInput(p);
    setViewerPage(p);
    const updated = await getApi().pdf.updateMeta(activePdf.id, { lastPage: p });
    setActivePdf(updated);
    setPdfs((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
  };

  const handlePasteSelection = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        pushToast('剪贴板为空：先在 PDF 中选中文字并按 Ctrl+C 复制', 'info');
        return;
      }
      setExcerptText(clip.trim());
    } catch {
      pushToast('请直接在下方输入框按 Ctrl+V 粘贴选中文本', 'info');
    }
  };

  const handleAppendExcerpt = async () => {
    if (!activePdf) return;
    if (!excerptText.trim()) {
      pushToast('请先输入或粘贴需要摘录的段落内容', 'error');
      return;
    }
    setSavingExcerpt(true);
    try {
      const savedNote = await getApi().pdf.appendExcerptToNote({
        noteId: targetNoteId || null,
        pdfTitle: activePdf.title,
        page: Math.max(1, Math.round(pageInput || 1)),
        excerpt: excerptText.trim(),
        comment: commentText.trim(),
      });
      // Remember linked note & page on this PDF
      const updatedPdf = await getApi().pdf.updateMeta(activePdf.id, {
        lastPage: Math.max(1, Math.round(pageInput || 1)),
        linkedNoteId: savedNote.id,
      });
      setActivePdf(updatedPdf);
      setTargetNoteId(savedNote.id);
      setExcerptText('');
      setCommentText('');
      const noteList = await getApi().notes.list();
      setNotes(noteList);
      window.dispatchEvent(
        new CustomEvent('quietsill:note-updated', { detail: { noteId: savedNote.id } })
      );
      pushToast(`已带页码 (p. ${pageInput}) 摘录写入笔记「${savedNote.title}」`, 'success');
    } finally {
      setSavingExcerpt(false);
    }
  };

  const handleOpenSplitNotes = () => {
    setActiveView('pdf');
    setSplitView('notes');
    pushToast('已开启「左 PDF 精读 + 右双链笔记」双栏对照模式', 'success');
  };

  return (
    <div className="relative flex h-full overflow-hidden">
      {/* Left Recent PDF Library */}
      {showListDrawer && (
        <aside
          className={`flex w-[240px] shrink-0 flex-col border-r border-line bg-surface-elevated ${
            isSplitMode ? 'absolute inset-y-0 left-0 z-30 shadow-2xl' : ''
          }`}
        >
          <div className="flex items-center justify-between border-b border-line p-3">
            <span className="text-sm font-bold">PDF 文献库 ({pdfs.length})</span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => void handleOpenLocalPdf()}
                className="flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-semibold text-white hover:brightness-110"
              >
                <FolderOpen className="h-3.5 w-3.5" /> 打开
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
            {pdfs.length === 0 ? (
              <div className="px-3 py-10 text-center text-xs text-ink-muted">
                点击右上角「打开」加载本地论文或电子教材 PDF
              </div>
            ) : (
              pdfs.map((p) => (
                <div
                  key={p.id}
                  onClick={() => {
                    setActivePdf(p);
                    setPageInput(p.lastPage || 1);
                    setViewerPage(p.lastPage || 1);
                    setTargetNoteId(p.linkedNoteId ?? '');
                    if (isSplitMode) setShowListDrawer(false);
                  }}
                  className={`group flex cursor-pointer items-start justify-between gap-2 rounded-xl px-3 py-2.5 text-xs transition ${
                    activePdf?.id === p.id
                      ? 'bg-accent/15 font-semibold text-accent'
                      : 'hover:bg-surface-muted'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{p.title}</div>
                    <div className="mt-0.5 text-[10px] text-ink-muted">
                      书签第 {p.lastPage || 1} 页
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleRemovePdf(p.id);
                    }}
                    title="从列表移除"
                    className="rounded p-1 text-ink-muted opacity-0 hover:text-rose-500 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-line p-3 text-[11px] leading-relaxed text-ink-muted">
            纯本地只读预览，不复制大文件。选中文字 <kbd className="rounded bg-surface-muted px-1">Ctrl+C</kbd> 后点「摘录到笔记」自动附带出处与页码。
          </div>
        </aside>
      )}

      {/* Main PDF Viewer Stage */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-surface">
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-elevated px-3.5 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              onClick={() => setShowListDrawer((v) => !v)}
              title={showListDrawer ? '收起文献列表' : '展开文献列表'}
              className={`shrink-0 rounded-lg p-1.5 transition ${
                showListDrawer
                  ? 'bg-accent/15 text-accent'
                  : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
              }`}
            >
              <PanelLeft className="h-4 w-4" />
            </button>
            <BookOpen className="h-4 w-4 shrink-0 text-accent" />
            <span className="truncate text-sm font-bold">
              {activePdf ? activePdf.title : '离线 PDF 精读器'}
            </span>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5 text-xs">
            {activePdf && (
              <>
                <div className="flex items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1">
                  <span className="text-[11px] text-ink-muted">页码</span>
                  <input
                    type="number"
                    min={1}
                    value={pageInput}
                    onChange={(e) => setPageInput(Math.max(1, Number(e.target.value) || 1))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleJumpPage();
                    }}
                    className="w-12 bg-transparent text-center font-mono text-xs outline-none"
                  />
                  <button
                    onClick={() => void handleJumpPage()}
                    className="rounded bg-surface-muted px-1.5 py-0.5 text-[10px] hover:text-accent"
                  >
                    跳转
                  </button>
                </div>

                <button
                  onClick={() => setExcerptOpen((o) => !o)}
                  className={`flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 font-semibold transition ${
                    excerptOpen
                      ? 'bg-amber-500 text-white'
                      : 'border border-amber-500/40 bg-amber-500/12 text-amber-600 hover:bg-amber-500 hover:text-white dark:text-amber-400'
                  }`}
                >
                  <Highlighter className="h-3.5 w-3.5" /> 摘录到笔记
                </button>
              </>
            )}

            {!isSplitMode && (
              <button
                onClick={handleOpenSplitNotes}
                title="开启左 PDF + 右双链笔记双屏精读模式"
                className="flex items-center gap-1 whitespace-nowrap rounded-lg border border-accent/40 bg-accent/10 px-2.5 py-1.5 font-semibold text-accent hover:bg-accent hover:text-white"
              >
                <Columns2 className="h-3.5 w-3.5" /> 双屏记笔记
              </button>
            )}

            <button
              onClick={() => void handleOpenLocalPdf()}
              className="flex items-center gap-1 whitespace-nowrap rounded-lg border border-line bg-surface px-2.5 py-1.5 hover:border-accent"
            >
              <FilePlus2 className="h-3.5 w-3.5" /> 打开 PDF
            </button>
          </div>
        </div>

        {/* Collapsible Excerpt Capture Panel */}
        {activePdf && excerptOpen && (
          <div className="space-y-2.5 border-b border-line bg-surface-elevated/95 px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-ink">写入目标笔记：</span>
                <select
                  value={targetNoteId}
                  onChange={(e) => setTargetNoteId(e.target.value)}
                  className="max-w-[240px] rounded-lg border border-line bg-surface px-2.5 py-1 text-xs outline-none focus:border-accent"
                >
                  <option value="">+ 自动新建《{activePdf.title} · 精读摘录》</option>
                  {notes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.title}（{n.folder}）
                    </option>
                  ))}
                </select>
                <span className="rounded bg-surface-muted px-2 py-0.5 font-mono text-[11px] text-ink-muted">
                  当前标注页码：p. {pageInput}
                </span>
              </div>
              <button
                onClick={() => void handlePasteSelection()}
                className="flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 hover:border-accent"
              >
                <ClipboardPaste className="h-3.5 w-3.5 text-accent" /> 读取剪贴板选中文字
              </button>
            </div>

            <textarea
              rows={3}
              value={excerptText}
              onChange={(e) => setExcerptText(e.target.value)}
              placeholder="在下方 PDF 中选中文字按 Ctrl+C 后点「读取剪贴板」，或直接粘贴原文段落..."
              className="w-full rounded-xl border border-line bg-surface p-2.5 text-xs leading-relaxed outline-none focus:border-accent"
            />

            <div className="flex flex-wrap items-center gap-2">
              <input
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="可选：写一句你的批注、启发或批评点..."
                className="min-w-[200px] flex-1 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs outline-none focus:border-accent"
              />
              <button
                disabled={savingExcerpt}
                onClick={() => void handleAppendExcerpt()}
                className="flex items-center gap-1 rounded-xl bg-accent px-4 py-1.5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" /> {savingExcerpt ? '写入中...' : '带页码写入笔记'}
              </button>
            </div>
          </div>
        )}

        {/* Native Chromium PDF Viewer */}
        {activePdf ? (
          <iframe
            key={`${activePdf.id}-${viewerPage}`}
            title={activePdf.title}
            src={`quietsill-media://pdf-doc/${encodeURIComponent(activePdf.id)}.pdf#page=${viewerPage}&view=FitH`}
            className="h-full w-full flex-1 border-0 bg-slate-800"
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-accent/12 text-accent">
              <BookOpen className="h-8 w-8" />
            </div>
            <div>
              <h2 className="text-lg font-bold">离线 PDF 文献精读器</h2>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-ink-muted">
                支持本地打开任意论文、电子教材或讲义 PDF，配合左右双屏边读边写双链笔记，一键带出处与页码摘录。
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                onClick={() => void handleOpenLocalPdf()}
                className="flex items-center gap-1.5 rounded-xl bg-accent px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:brightness-110"
              >
                <FolderOpen className="h-4 w-4" /> 打开本地 PDF 文件
              </button>
              {!isSplitMode && (
                <button
                  onClick={handleOpenSplitNotes}
                  className="flex items-center gap-1.5 rounded-xl border border-line bg-surface-elevated px-4 py-2.5 text-xs font-semibold hover:border-accent"
                >
                  <Columns2 className="h-4 w-4 text-accent" /> 开启双屏精读模式
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

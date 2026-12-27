import React, { useEffect, useRef, useState } from 'react';
import { CheckSquare, CornerDownLeft, Sparkles, X } from 'lucide-react';
import { getApi } from '@/core/api';

export const QuickCaptureWindow: React.FC = () => {
  const [kind, setKind] = useState<'memo' | 'todo'>('memo');
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onFocus = () => inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        void getApi().system.toggleQuickCapture(false);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        setKind((k) => (k === 'memo' ? 'todo' : 'memo'));
      }
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = text.trim();
    if (!val || saving) return;
    setSaving(true);
    try {
      if (kind === 'memo') {
        await getApi().memos.create(val);
      } else {
        await getApi().todos.create({ title: val, quadrant: 2, tags: ['闪念'] });
      }
      setText('');
      await getApi().system.toggleQuickCapture(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="drag-region flex h-screen w-screen flex-col justify-between overflow-hidden rounded-2xl border border-white/20 bg-slate-900/95 p-3.5 text-white shadow-2xl backdrop-blur-xl">
      <div className="flex items-center justify-between text-xs">
        <div className="no-drag flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setKind('memo')}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              kind === 'memo' ? 'bg-sky-500 text-white' : 'bg-white/10 text-slate-300 hover:bg-white/15'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" /> 闪念胶囊
          </button>
          <button
            type="button"
            onClick={() => setKind('todo')}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              kind === 'todo' ? 'bg-emerald-500 text-white' : 'bg-white/10 text-slate-300 hover:bg-white/15'
            }`}
          >
            <CheckSquare className="h-3.5 w-3.5" /> 收件箱待办
          </button>
        </div>

        <button
          type="button"
          onClick={() => void getApi().system.toggleQuickCapture(false)}
          className="no-drag rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="no-drag mt-2 flex items-center gap-2">
        <input
          ref={inputRef}
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            kind === 'memo'
              ? '记下转瞬即逝的灵感、会议要点或想法...'
              : '记下一件待办任务，自动落入四象限待办...'
          }
          className="flex-1 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-sm text-white outline-none placeholder:text-slate-400 focus:border-sky-400"
        />
        <button
          type="submit"
          disabled={!text.trim() || saving}
          className="flex h-10 items-center gap-1 rounded-xl bg-sky-500 px-4 text-xs font-semibold text-white transition hover:bg-sky-400 disabled:opacity-40"
        >
          <CornerDownLeft className="h-3.5 w-3.5" /> 保存
        </button>
      </form>

      <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
        <span>按 Tab 切换闪念 / 待办 · 回车即存 · Esc 关闭</span>
        <span>QuietSill 闪念捕捉</span>
      </div>
    </div>
  );
};

import React, { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';

export const ShortcutsModal: React.FC = () => {
  const open = useAppStore((s) => s.shortcutsOpen);
  const setOpen = useAppStore((s) => s.setShortcutsOpen);
  const quickCaptureShortcut =
    useAppStore((s) => s.config?.quickCaptureShortcut) || 'Alt+Space';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        setOpen(!useAppStore.getState().shortcutsOpen);
        return;
      }
      if (e.key === 'Escape' && useAppStore.getState().shortcutsOpen) {
        setOpen(false);
        return;
      }
      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const el = document.activeElement as HTMLElement | null;
        const tag = el?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || el?.isContentEditable) {
          return;
        }
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setOpen]);

  if (!open) return null;

  const groups: Array<{
    title: string;
    items: Array<{ keys: string[]; desc: string }>;
  }> = [
    {
      title: '全局工作台',
      items: [
        { keys: ['Ctrl', 'K'], desc: '打开全局命令面板（搜笔记、待办、模板、模块）' },
        { keys: [quickCaptureShortcut], desc: '电脑任意界面呼出全局闪念胶囊（设置页可自定义）' },
        { keys: ['Ctrl', '/'], desc: '打开 / 关闭快捷键速查浮层（非输入态按 ? 也可呼出）' },
        { keys: ['Esc'], desc: '退出全屏沉浸自习室或关闭当前弹窗' },
      ],
    },
    {
      title: '双链笔记 & PDF 精读',
      items: [
        { keys: ['Ctrl', 'F'], desc: '在当前笔记内查找与替换文本' },
        { keys: ['/'], desc: '行首输入 / 呼出快捷插入菜单（公式、表格、代码块）' },
        { keys: ['[[标题]]'], desc: '建立双向链接，点击出链自动跳转或创建关联笔记' },
        { keys: ['Ctrl', 'V'], desc: '直接粘贴截图并保存到本地 assets/ 目录' },
      ],
    },
    {
      title: '思维导图 & 流程图',
      items: [
        { keys: ['Tab'], desc: '为当前选中思维导图节点添加子节点' },
        { keys: ['Enter'], desc: '在同级下方插入新的兄弟节点' },
        { keys: ['Delete'], desc: '删除选中的导图节点' },
        { keys: ['双击节点'], desc: '直接内联编辑思维导图节点文字' },
      ],
    },
    {
      title: '双栏分屏对照',
      items: [
        { keys: ['拖拽中线'], desc: '自由调节左右双栏宽度比例（28%–72%）' },
        { keys: ['双击中线'], desc: '一键恢复 1:1 等宽双屏' },
      ],
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-line bg-surface-elevated shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-accent" />
            <h3 className="text-sm font-bold">QuietSill 快捷键速查卡</h3>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid max-h-[75vh] grid-cols-1 gap-4 overflow-y-auto p-5 sm:grid-cols-2">
          {groups.map((g) => (
            <div
              key={g.title}
              className="space-y-2.5 rounded-xl border border-line bg-surface p-4"
            >
              <div className="text-xs font-bold text-accent">{g.title}</div>
              <div className="space-y-2">
                {g.items.map((item) => (
                  <div
                    key={item.desc}
                    className="flex items-start justify-between gap-2 text-xs"
                  >
                    <span className="leading-relaxed text-ink-muted">{item.desc}</span>
                    <div className="flex shrink-0 items-center gap-1">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="rounded-md border border-line bg-surface-elevated px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink shadow-sm"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

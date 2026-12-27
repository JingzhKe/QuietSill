import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  ExternalLink,
  Layers,
  Puzzle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { CORE_MODULE_META } from '@/components/layout/AppShell';
import { getApi } from '@/core/api';
import { useAppStore } from '@/store/useAppStore';
import type { PluginPermission } from '@/types/workbench';

const ALL_PERMS: Array<{ id: PluginPermission; label: string; desc: string }> = [
  { id: 'storage', label: '本地键值存储', desc: '持久化保存插件自身数据' },
  { id: 'toast', label: '工作台轻提示', desc: '弹出完成通知提示' },
  { id: 'todos:read', label: '读取待办清单', desc: '统计或展示待办任务' },
  { id: 'todos:write', label: '新建待办任务', desc: '从插件一键写入待办' },
  { id: 'notes:read', label: '读取笔记列表', desc: '检索与联动知识笔记' },
  { id: 'checkin:read', label: '读取签到统计', desc: '获取连签与累计天数' },
  { id: 'pomodoro:read', label: '读取今日专注', desc: '联动当日番茄专注分钟' },
  { id: 'zotero:read', label: 'Zotero 只读检索', desc: '快照只读检索本机 Zotero 文献' },
];

export const PluginCenterView: React.FC = () => {
  const config = useAppStore((s) => s.config);
  const plugins = useAppStore((s) => s.plugins);
  const refreshPlugins = useAppStore((s) => s.refreshPlugins);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const pushToast = useAppStore((s) => s.pushToast);
  const toggleModuleEnabled = useAppStore((s) => s.toggleModuleEnabled);
  const reorderModule = useAppStore((s) => s.reorderModule);

  const [tab, setTab] = useState<'studio' | 'installed' | 'modules'>('studio');
  const [idea, setIdea] = useState('考研/论文倒数日卡片，支持添加多个重要节点、显示剩余天数进度条，并配一句鼓励语。');
  const [selectedPerms, setSelectedPerms] = useState<PluginPermission[]>(['storage', 'toast']);
  const [jsonInput, setJsonInput] = useState('');
  const [installing, setInstalling] = useState(false);

  const generatedPrompt = useMemo(() => {
    const permList = JSON.stringify(selectedPerms);
    return `你是 QuietSill 静窗专注工作台的零编译插件架构师。请根据我的需求，直接输出一个【纯 JSON 对象】（不要附加解释文字，可直接粘贴安装），严格包含 manifest 与 html 两个字段：

【我的功能需求】
${idea.trim() || '请设计一个简洁实用的桌面专注小工具'}

【输出 JSON 格式要求】
{
  "manifest": {
    "id": "小写英文连字符唯一ID（如 exam-countdown）",
    "name": "简短中文名称",
    "version": "1.0.0",
    "icon": "一个合适的 Emoji",
    "description": "一句话功能简介",
    "author": "AI Agent",
    "permissions": ${permList}
  },
  "html": "完整单文件 HTML 字符串（内联 CSS 与 vanilla JS，无外部 CDN 依赖，100% 离线运行）"
}

【主题与 SDK 规范（必须遵守）】
1. 颜色必须使用宿主自动注入的 CSS 变量，确保浅色/深色模式自动适配、零白闪：
   - 页面背景：rgb(var(--surface-rgb))
   - 卡片背景：rgb(var(--surface-elevated-rgb))
   - 主文字：rgb(var(--ink-rgb))；次文字：rgb(var(--ink-muted-rgb))
   - 边框线：rgb(var(--line-rgb) / 0.8)；主题强调色：rgb(var(--accent-rgb))；半透明强调底色：rgb(var(--accent-rgb) / 0.16)
2. 本地存储与工作台联动使用全局对象 window.QuietSillSDK：
   - await window.QuietSillSDK.storage.get(key)
   - await window.QuietSillSDK.storage.set(key, value)
   - await window.QuietSillSDK.todos.list() / create(title, quadrant)
   - await window.QuietSillSDK.notes.list()
   - await window.QuietSillSDK.checkin.stats()
   - await window.QuietSillSDK.pomodoro.todaySummary()
   - window.QuietSillSDK.toast('提示内容')
3. 界面审美要求：圆角卡片、清爽留白、现代中文无衬线字体、交互完整可用。`;
  }, [idea, selectedPerms]);

  const togglePerm = (p: PluginPermission) => {
    setSelectedPerms((cur) =>
      cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]
    );
  };

  const handleCopyPrompt = async () => {
    await navigator.clipboard.writeText(generatedPrompt);
    pushToast('已复制专属提示词！发送给任意 AI 并将返回的 JSON 粘回下方即可安装', 'success');
  };

  const handleInstall = async () => {
    if (!jsonInput.trim()) return;
    setInstalling(true);
    try {
      const installed = await getApi().plugins.installFromJson(jsonInput);
      await refreshPlugins();
      setJsonInput('');
      pushToast(`插件「${installed.manifest.name}」安装成功，已上线左侧导航！`, 'success');
      setActiveView(`plugin:${installed.manifest.id}`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '安装失败', 'error');
    } finally {
      setInstalling(false);
    }
  };

  const sortedModules = [...(config?.modules ?? [])].sort((a, b) => a.order - b.order);

  return (
    <div className="h-full overflow-y-auto p-6 lg:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">插件中心 & AI Agent 插件工坊</h1>
            <p className="mt-1 text-sm text-ink-muted">
              全核心模块自由插拔排序 · 零编译 60 秒用 AI 一句话扩展你的专属桌面工具
            </p>
          </div>
          <div className="flex rounded-xl border border-line bg-surface-elevated p-1 text-xs font-semibold">
            <button
              onClick={() => setTab('studio')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 ${
                tab === 'studio' ? 'bg-accent text-white' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" /> AI 插件工坊
            </button>
            <button
              onClick={() => setTab('installed')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 ${
                tab === 'installed' ? 'bg-accent text-white' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Puzzle className="h-3.5 w-3.5" /> 已安装插件 ({plugins.length})
            </button>
            <button
              onClick={() => setTab('modules')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 ${
                tab === 'modules' ? 'bg-accent text-white' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Layers className="h-3.5 w-3.5" /> 核心模块插拔
            </button>
          </div>
        </div>

        {/* Tab 1: AI Agent Plugin Studio */}
        {tab === 'studio' && (
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="space-y-4 rounded-2xl border border-line bg-surface-elevated p-5">
              <div>
                <span className="inline-block rounded-full bg-accent/15 px-2.5 py-0.5 text-[11px] font-bold text-accent">
                  第 1 步 · 描述需求并复制提示词
                </span>
                <h2 className="mt-2 text-base font-bold">用大白话写下你想要的新模块</h2>
              </div>

              <textarea
                rows={4}
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                placeholder="例如：论文进度字数追踪器、英语单词听写本、每日三问复盘卡片..."
                className="w-full rounded-xl border border-line bg-surface p-3 text-sm outline-none focus:border-accent"
              />

              <div>
                <div className="mb-2 text-xs font-semibold text-ink-muted">勾选需要联动的数据权限</div>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_PERMS.map((p) => {
                    const active = selectedPerms.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        onClick={() => togglePerm(p.id)}
                        title={p.desc}
                        className={`rounded-lg border px-2.5 py-1 text-xs transition ${
                          active
                            ? 'border-accent bg-accent/15 font-semibold text-accent'
                            : 'border-line bg-surface text-ink-muted hover:text-ink'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                onClick={() => void handleCopyPrompt()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-2.5 text-sm font-semibold text-white shadow-sm transition hover:brightness-110"
              >
                <Copy className="h-4 w-4" />
                一键复制专属提示词（发给 DeepSeek / Claude / ChatGPT）
              </button>
            </div>

            <div className="flex flex-col space-y-4 rounded-2xl border border-line bg-surface-elevated p-5">
              <div>
                <span className="inline-block rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  第 2 步 · 粘贴 AI 返回的 JSON 秒装上线
                </span>
                <h2 className="mt-2 text-base font-bold">零编译即时安装（无需重启）</h2>
              </div>

              <textarea
                rows={9}
                value={jsonInput}
                onChange={(e) => setJsonInput(e.target.value)}
                placeholder={'将 AI 生成的完整 JSON 粘贴到此处：\n{\n  "manifest": { "id": "...", "name": "..." },\n  "html": "<!doctype html>..."\n}'}
                className="flex-1 rounded-xl border border-line bg-surface p-3 font-mono text-xs outline-none focus:border-accent"
              />

              <button
                onClick={() => void handleInstall()}
                disabled={installing || !jsonInput.trim()}
                className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-500 disabled:opacity-45"
              >
                {installing ? '正在验证并安装...' : '立即安装并打开插件'}
              </button>
            </div>
          </div>
        )}

        {/* Tab 2: Installed Plugins */}
        {tab === 'installed' && (
          <div className="grid gap-4 md:grid-cols-2">
            {plugins.map((p) => (
              <div
                key={p.manifest.id}
                className="flex flex-col justify-between rounded-2xl border border-line bg-surface-elevated p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-surface-muted text-2xl">
                        {p.manifest.icon}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold">{p.manifest.name}</h3>
                          {p.manifest.builtin && (
                            <span className="rounded-md bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                              官方示范
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-ink-muted">
                          v{p.manifest.version} · {p.manifest.author || '本地插件'}
                        </div>
                      </div>
                    </div>

                    <label className="relative inline-flex cursor-pointer items-center">
                      <input
                        type="checkbox"
                        checked={p.enabled}
                        onChange={(e) => {
                          void getApi()
                            .plugins.setEnabled(p.manifest.id, e.target.checked)
                            .then(() => refreshPlugins());
                        }}
                        className="h-4 w-4 accent-accent"
                      />
                    </label>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-ink-muted">
                    {p.manifest.description}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-line/70 pt-3">
                  <button
                    disabled={!p.enabled}
                    onClick={() => setActiveView(`plugin:${p.manifest.id}`)}
                    className="flex items-center gap-1 rounded-lg bg-accent/15 px-3 py-1.5 text-xs font-semibold text-accent hover:bg-accent hover:text-white disabled:opacity-40"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> 打开插件
                  </button>
                  {!p.manifest.builtin && (
                    <button
                      onClick={() => {
                        void getApi()
                          .plugins.remove(p.manifest.id)
                          .then(() => refreshPlugins());
                        pushToast(`已卸载插件「${p.manifest.name}」`, 'info');
                      }}
                      className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> 卸载
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Tab 3: Core Modules Pluggable Manager */}
        {tab === 'modules' && (
          <div className="rounded-2xl border border-line bg-surface-elevated p-5">
            <p className="mb-4 text-xs text-ink-muted">
              关闭任意核心模块会立即从左侧导航隐藏，让工作台保持极简；你的本地数据（笔记、导图、待办与签到）始终完整保留，随时重新开启即可恢复。
            </p>
            <div className="space-y-2.5">
              {sortedModules.map((m, idx) => {
                const meta = CORE_MODULE_META[m.id];
                const Icon = meta.icon;
                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between rounded-xl border border-line/80 bg-surface px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/12 text-accent">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="text-sm font-bold">{meta.label}</div>
                        <div className="text-xs text-ink-muted">{meta.shortDesc}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        disabled={idx === 0}
                        onClick={() => void reorderModule(m.id, 'up')}
                        className="rounded-lg border border-line p-1.5 text-ink-muted hover:text-ink disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        disabled={idx === sortedModules.length - 1}
                        onClick={() => void reorderModule(m.id, 'down')}
                        className="rounded-lg border border-line p-1.5 text-ink-muted hover:text-ink disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <label className="ml-2 flex cursor-pointer items-center gap-1.5 text-xs font-medium">
                        <input
                          type="checkbox"
                          checked={m.enabled}
                          onChange={(e) => void toggleModuleEnabled(m.id, e.target.checked)}
                          className="h-4 w-4 accent-accent"
                        />
                        <span>{m.enabled ? '已启用' : '已隐藏'}</span>
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

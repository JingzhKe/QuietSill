import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Puzzle, RefreshCw, Shield } from 'lucide-react';
import { getApi } from '@/core/api';
import { useAppStore } from '@/store/useAppStore';

interface PluginHostViewProps {
  pluginId: string;
}

export const PluginHostView: React.FC<PluginHostViewProps> = ({ pluginId }) => {
  const plugins = useAppStore((s) => s.plugins);
  const themeVars = useAppStore((s) => s.themeVars);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const pushToast = useAppStore((s) => s.pushToast);

  const [reloadNonce, setReloadNonce] = useState(0);
  const [fallbackHtml, setFallbackHtml] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const themeVarsRef = useRef(themeVars);
  themeVarsRef.current = themeVars;

  const plugin = useMemo(
    () => plugins.find((p) => p.manifest.id === pluginId),
    [plugins, pluginId]
  );

  const isElectron = typeof window !== 'undefined' && Boolean(window.quietsill);

  const pluginProtocolSrc = useMemo(() => {
    if (!isElectron) return '';
    const varsEncoded = encodeURIComponent(JSON.stringify(themeVarsRef.current));
    return `quietsill-plugin://${encodeURIComponent(pluginId)}/index.html?vars=${varsEncoded}&_r=${reloadNonce}`;
  }, [isElectron, pluginId, reloadNonce]);

  useEffect(() => {
    if (isElectron) return;
    let alive = true;
    setError(null);
    void getApi()
      .plugins.getEntryHtml(pluginId, themeVarsRef.current)
      .then((html) => {
        if (alive) setFallbackHtml(html);
      })
      .catch((err) => {
        if (alive) setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      alive = false;
    };
  }, [isElectron, pluginId, reloadNonce]);

  const sendTheme = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage({ __quietsill: true, type: 'theme-sync', vars: themeVarsRef.current }, '*');
  }, []);

  // Live theme sync without reloading iframe
  useEffect(() => {
    sendTheme();
  }, [themeVars, sendTheme]);

  // SDK RPC bridge
  useEffect(() => {
    const onMessage = async (ev: MessageEvent) => {
      const d = ev.data;
      if (!d || !d.__quietsill || d.pluginId !== pluginId) return;

      const targetWin = (ev.source as Window | null) ?? iframeRef.current?.contentWindow;
      if (!targetWin) return;

      if (d.type === 'plugin-ready') {
        sendTheme();
        return;
      }

      if (d.type !== 'sdk-call') return;

      try {
        let result: unknown = null;
        if (d.method === 'toast') {
          pushToast(String(d.args?.[0] ?? ''), 'info');
          result = true;
        } else {
          result = await getApi().plugins.invokeSdk(pluginId, d.method, d.args ?? []);
        }
        targetWin.postMessage({ __quietsill: true, type: 'sdk-res', reqId: d.reqId, result }, '*');
      } catch (err) {
        targetWin.postMessage(
          {
            __quietsill: true,
            type: 'sdk-res',
            reqId: d.reqId,
            error: err instanceof Error ? err.message : String(err),
          },
          '*'
        );
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [pluginId, pushToast, sendTheme]);

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-sm text-rose-500">
        <div>插件加载失败：{error}</div>
        <button
          onClick={() => setActiveView('plugins')}
          className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
        >
          返回插件中心
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-surface">
      {/* Compact Plugin Toolbar */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface-elevated px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-base leading-none">{plugin?.manifest.icon ?? '🧩'}</span>
          <span className="truncate text-sm font-bold">{plugin?.manifest.name ?? pluginId}</span>
          {plugin?.manifest.version && (
            <span className="font-mono text-[11px] text-ink-muted">
              v{plugin.manifest.version}
            </span>
          )}
          {plugin && plugin.manifest.permissions.length > 0 && (
            <span className="hidden items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-[10px] text-ink-muted sm:inline-flex">
              <Shield className="h-3 w-3" /> {plugin.manifest.permissions.length} 项权限
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            onClick={() => setReloadNonce((n) => n + 1)}
            className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs text-ink-muted transition hover:bg-surface-muted hover:text-ink"
          >
            <RefreshCw className="h-3.5 w-3.5" /> 热重载
          </button>
          <button
            onClick={() => setActiveView('plugins')}
            className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-xs font-medium hover:border-accent"
          >
            <Puzzle className="h-3.5 w-3.5" /> 插件中心
          </button>
        </div>
      </div>

      {/* Sandboxed Plugin Frame */}
      <iframe
        key={`${pluginId}:${reloadNonce}`}
        ref={iframeRef}
        title={`plugin-${pluginId}`}
        src={isElectron ? pluginProtocolSrc : undefined}
        srcDoc={isElectron ? undefined : fallbackHtml}
        sandbox="allow-scripts allow-forms allow-modals"
        onLoad={sendTheme}
        className="w-full flex-1 border-0 bg-surface"
      />
    </div>
  );
};

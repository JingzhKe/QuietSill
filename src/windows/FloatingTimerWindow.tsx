import React, { useEffect, useState } from 'react';
import { Maximize2, Pause, Play, RotateCcw, X } from 'lucide-react';
import { getApi } from '@/core/api';
import type { FloatingTimerPayload } from '@/types/workbench';

export const FloatingTimerWindow: React.FC = () => {
  const [state, setState] = useState<FloatingTimerPayload>({
    formattedTime: '25:00',
    phaseLabel: '专注中',
    running: false,
    progress: 0,
    boundTodoTitle: null,
    mode: 'countdown',
  });

  useEffect(() => {
    const off = getApi().system.onFloatingUpdate((payload) => setState(payload));
    return off;
  }, []);

  const send = (action: 'toggle' | 'reset' | 'openMain' | 'close') => {
    getApi().system.sendFloatingAction(action);
  };

  return (
    <div className="drag-region flex h-screen w-screen flex-col justify-between overflow-hidden rounded-2xl border border-white/20 bg-slate-900/90 p-3.5 text-white shadow-2xl backdrop-blur-xl">
      <div className="flex items-center justify-between text-[11px] text-slate-300">
        <span className="flex items-center gap-1.5 font-medium">
          <span
            className={`h-2 w-2 rounded-full ${
              state.running ? 'animate-pulse bg-emerald-400' : 'bg-slate-500'
            }`}
          />
          {state.phaseLabel}
        </span>
        <div className="no-drag flex items-center gap-1">
          <button
            onClick={() => send('openMain')}
            title="回到主窗口"
            className="rounded p-1 text-slate-300 hover:bg-white/15 hover:text-white"
          >
            <Maximize2 className="h-3 w-3" />
          </button>
          <button
            onClick={() => send('close')}
            title="关闭悬浮窗"
            className="rounded p-1 text-slate-300 hover:bg-rose-500/80 hover:text-white"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="font-mono text-3xl font-bold leading-none tracking-tight">
            {state.formattedTime}
          </div>
          {state.boundTodoTitle && (
            <div className="mt-1 max-w-[148px] truncate text-[11px] text-sky-300">
              {state.boundTodoTitle}
            </div>
          )}
        </div>

        <div className="no-drag flex items-center gap-1.5">
          <button
            onClick={() => send('toggle')}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-500 text-white shadow transition hover:bg-sky-400"
          >
            {state.running ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="ml-0.5 h-4 w-4 fill-current" />
            )}
          </button>
          <button
            onClick={() => send('reset')}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-slate-200 transition hover:bg-white/20"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Bottom slim progress line */}
      <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full bg-sky-400 transition-all duration-300"
          style={{ width: `${Math.round(state.progress * 100)}%` }}
        />
      </div>
    </div>
  );
};

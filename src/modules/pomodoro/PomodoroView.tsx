import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BellOff,
  CheckCircle2,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Music,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  Target,
} from 'lucide-react';
import { StudyBackdrop } from '@/components/layout/StudyBackdrop';
import { getApi } from '@/core/api';
import { BUILTIN_WALLPAPERS } from '@/core/wallpapers';
import { useAppStore } from '@/store/useAppStore';
import { formatMMSS, usePomodoroStore, type TimerPhase } from '@/store/usePomodoroStore';
import type { TodoItem } from '@/types/workbench';
import { FocusMusicDrawer } from './FocusMusicDrawer';
import { FocusScenePicker } from './FocusScenePicker';

export const PomodoroView: React.FC = () => {
  const config = useAppStore((s) => s.config);
  const dndStatus = useAppStore((s) => s.dndStatus);
  const toggleDnd = useAppStore((s) => s.toggleDnd);
  const immersiveMode = useAppStore((s) => s.immersiveMode);
  const setImmersiveMode = useAppStore((s) => s.setImmersiveMode);
  const toggleFloatingTimer = useAppStore((s) => s.toggleFloatingTimer);
  const isSplitMode = useAppStore((s) => Boolean(s.splitView) && !s.immersiveMode);

  const wallpaper = useMemo(() => {
    const all = [...BUILTIN_WALLPAPERS, ...(config?.customWallpapers ?? [])];
    const id = config?.activeWallpaperId ?? 'study-snow';
    return all.find((w) => w.id === id) ?? BUILTIN_WALLPAPERS[0];
  }, [config?.activeWallpaperId, config?.customWallpapers]);

  const mode = usePomodoroStore((s) => s.mode);
  const phase = usePomodoroStore((s) => s.phase);
  const running = usePomodoroStore((s) => s.running);
  const secondsLeft = usePomodoroStore((s) => s.secondsLeft);
  const elapsedSeconds = usePomodoroStore((s) => s.elapsedSeconds);
  const totalSeconds = usePomodoroStore((s) => s.totalSeconds);
  const boundTodoId = usePomodoroStore((s) => s.boundTodoId);
  const boundTodoTitle = usePomodoroStore((s) => s.boundTodoTitle);
  const todayMinutes = usePomodoroStore((s) => s.todayMinutes);
  const todayCount = usePomodoroStore((s) => s.todayCount);
  const setMode = usePomodoroStore((s) => s.setMode);
  const setPhase = usePomodoroStore((s) => s.setPhase);
  const bindTodo = usePomodoroStore((s) => s.bindTodo);
  const toggle = usePomodoroStore((s) => s.toggle);
  const reset = usePomodoroStore((s) => s.reset);
  const completeEarly = usePomodoroStore((s) => s.completeEarly);
  const refreshToday = usePomodoroStore((s) => s.refreshToday);

  const formattedTime = mode === 'countdown' ? formatMMSS(secondsLeft) : formatMMSS(elapsedSeconds);
  const progress =
    mode === 'stopwatch'
      ? (elapsedSeconds % 3600) / 3600
      : totalSeconds > 0
      ? Math.min(1, Math.max(0, (totalSeconds - secondsLeft) / totalSeconds))
      : 0;

  const [drawer, setDrawer] = useState<'none' | 'scene' | 'audio'>('none');
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [showHud, setShowHud] = useState(true);
  const hideHudTimer = useRef<number | null>(null);

  useEffect(() => {
    void refreshToday();
    void getApi()
      .todos.list()
      .then((list) => setTodos(list.filter((t) => !t.completed)));
  }, [refreshToday]);

  // Smoothly exit immersive mode on Esc, or show exit hint on mouse move
  useEffect(() => {
    if (!immersiveMode) {
      setShowHud(true);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        void setImmersiveMode(false);
      }
    };
    const onMove = () => {
      setShowHud(true);
      if (hideHudTimer.current) window.clearTimeout(hideHudTimer.current);
      hideHudTimer.current = window.setTimeout(() => setShowHud(false), 3200);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousemove', onMove);
    hideHudTimer.current = window.setTimeout(() => setShowHud(false), 2600);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousemove', onMove);
      if (hideHudTimer.current) window.clearTimeout(hideHudTimer.current);
    };
  }, [immersiveMode, setImmersiveMode]);

  const handleStartToggle = () => {
    const willStart = !running;
    toggle();
    if (willStart && config?.pomodoro.autoEnterImmersive && !immersiveMode) {
      void setImmersiveMode(true);
    }
  };

  const phases: Array<{ id: TimerPhase; label: string }> = [
    { id: 'work', label: '专注' },
    { id: 'shortBreak', label: '短休' },
    { id: 'longBreak', label: '长休' },
  ];

  const radius = 126;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden text-white select-none">
      <StudyBackdrop wallpaper={wallpaper} dim={immersiveMode ? 0.22 : 0.3} />

      {/* Top Floating Capsule Bar */}
      <div
        className={`absolute z-20 flex items-center justify-between gap-2 transition-opacity duration-500 ${
          isSplitMode ? 'left-3 right-3 top-3' : 'left-5 right-5 top-5 flex-wrap gap-3'
        } ${immersiveMode && !showHud ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
      >
        <div
          className={`liquid-glass flex min-w-0 items-center rounded-2xl text-xs ${
            isSplitMode ? 'gap-2 px-3 py-1.5' : 'gap-3 px-4 py-2'
          }`}
        >
          <span className="truncate font-semibold text-white">{wallpaper.name}</span>
          <span className="text-white/40">|</span>
          <span className="shrink-0 whitespace-nowrap text-white/80">
            {isSplitMode ? (
              <>
                <strong className="text-sky-300">{todayMinutes}</strong>m · {todayCount}次
              </>
            ) : (
              <>
                今日已专注 <strong className="text-sky-300">{todayMinutes}</strong> 分钟 ·{' '}
                {todayCount} 周期
              </>
            )}
          </span>
        </div>

        <div className="liquid-glass flex shrink-0 items-center gap-1 rounded-2xl p-1">
          <button
            onClick={() => void toggleDnd()}
            title={dndStatus.active ? '关闭勿扰静音' : '开启 Windows 勿扰静音'}
            className={`flex items-center gap-1.5 rounded-xl text-xs font-medium transition ${
              isSplitMode ? 'p-1.5' : 'px-3 py-1.5'
            } ${
              dndStatus.active
                ? 'bg-amber-400/25 text-amber-200'
                : 'text-white/85 hover:bg-white/15'
            }`}
          >
            <BellOff className="h-3.5 w-3.5" />
            {!isSplitMode && (dndStatus.active ? '勿扰静音中' : '勿扰静音')}
          </button>

          <button
            onClick={() => setDrawer((d) => (d === 'scene' ? 'none' : 'scene'))}
            title="场景壁纸"
            className={`flex items-center gap-1.5 rounded-xl text-xs font-medium transition ${
              isSplitMode ? 'p-1.5' : 'px-3 py-1.5'
            } ${drawer === 'scene' ? 'bg-white text-slate-900' : 'text-white/85 hover:bg-white/15'}`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            {!isSplitMode && '场景壁纸'}
          </button>

          <button
            onClick={() => setDrawer((d) => (d === 'audio' ? 'none' : 'audio'))}
            title="白噪音 / 音乐"
            className={`flex items-center gap-1.5 rounded-xl text-xs font-medium transition ${
              isSplitMode ? 'p-1.5' : 'px-3 py-1.5'
            } ${drawer === 'audio' ? 'bg-white text-slate-900' : 'text-white/85 hover:bg-white/15'}`}
          >
            <Music className="h-3.5 w-3.5" />
            {!isSplitMode && '白噪音 / 音乐'}
          </button>

          <button
            onClick={() => void toggleFloatingTimer()}
            title="打开置顶悬浮迷你计时窗"
            className="rounded-xl p-1.5 text-white/85 transition hover:bg-white/15"
          >
            <PictureInPicture2 className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={() => void setImmersiveMode(!immersiveMode)}
            title={immersiveMode ? '退出全屏自习室 (Esc)' : '进入全屏沉浸自习室'}
            className="rounded-xl p-1.5 text-white/85 transition hover:bg-white/15"
          >
            {immersiveMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Central Liquid-Glass Timer HUD */}
      <div className="relative z-10 flex flex-col items-center px-3">
        {/* Mode & Phase Pill */}
        <div
          className={`flex flex-wrap items-center justify-center gap-2 transition-opacity duration-500 ${
            isSplitMode ? 'mb-3.5' : 'mb-5'
          } ${immersiveMode && !showHud ? 'opacity-0' : 'opacity-100'}`}
        >
          <div className="liquid-glass flex rounded-full p-1 text-xs font-medium">
            <button
              onClick={() => setMode('countdown')}
              className={`rounded-full px-3.5 py-1 transition ${
                mode === 'countdown' ? 'bg-white text-slate-900' : 'text-white/80 hover:text-white'
              }`}
            >
              番茄倒计时
            </button>
            <button
              onClick={() => setMode('stopwatch')}
              className={`rounded-full px-3.5 py-1 transition ${
                mode === 'stopwatch' ? 'bg-white text-slate-900' : 'text-white/80 hover:text-white'
              }`}
            >
              正计时心流
            </button>
          </div>

          {mode === 'countdown' && (
            <div className="liquid-glass flex rounded-full p-1 text-xs font-medium">
              {phases.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPhase(p.id)}
                  className={`rounded-full px-3 py-1 transition ${
                    phase === p.id ? 'bg-sky-400 text-slate-950' : 'text-white/80 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Progress Ring & Digital Time */}
        <div
          className={`liquid-glass relative flex flex-col items-center justify-center rounded-full transition-all ${
            isSplitMode ? 'h-[232px] w-[232px]' : 'h-[290px] w-[290px]'
          }`}
        >
          <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 290 290">
            <circle
              cx="145"
              cy="145"
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="6"
            />
            <circle
              cx="145"
              cy="145"
              r={radius}
              fill="none"
              stroke="rgb(var(--accent-rgb))"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-500"
            />
          </svg>

          <span className="text-[11px] font-medium uppercase tracking-[0.22em] text-white/75">
            {mode === 'stopwatch'
              ? 'DEEP FLOW'
              : phase === 'work'
              ? 'FOCUS SESSION'
              : phase === 'shortBreak'
              ? 'SHORT BREAK'
              : 'LONG BREAK'}
          </span>

          <div
            className={`mt-1 font-mono font-bold tracking-tight drop-shadow ${
              isSplitMode ? 'text-5xl' : 'text-6xl'
            }`}
          >
            {formattedTime}
          </div>

          {boundTodoTitle && (
            <div className="mt-3 max-w-[205px] truncate rounded-full bg-white/15 px-3 py-1 text-xs text-sky-100">
              🎯 {boundTodoTitle}
            </div>
          )}
        </div>

        {/* Action Controls */}
        <div
          className={`mt-6 flex items-center gap-3 transition-opacity duration-500 ${
            immersiveMode && !showHud ? 'opacity-20 hover:opacity-100' : 'opacity-100'
          }`}
        >
          <button
            onClick={reset}
            title="重置计时"
            className="liquid-glass flex h-12 w-12 items-center justify-center rounded-full text-white/90 transition hover:bg-white/20"
          >
            <RotateCcw className="h-5 w-5" />
          </button>

          <button
            onClick={handleStartToggle}
            className="flex h-14 items-center gap-2 rounded-full bg-white px-8 text-base font-bold text-slate-900 shadow-2xl transition hover:scale-105"
          >
            {running ? (
              <>
                <Pause className="h-5 w-5 fill-current" /> 暂停专注
              </>
            ) : (
              <>
                <Play className="h-5 w-5 fill-current" /> 开始专注
              </>
            )}
          </button>

          <button
            onClick={() => void completeEarly()}
            title="提前结算并计入今日专注时长"
            className="liquid-glass flex h-12 w-12 items-center justify-center rounded-full text-emerald-300 transition hover:bg-white/20"
          >
            <CheckCircle2 className="h-5 w-5" />
          </button>
        </div>

        {/* Bind Todo Selector */}
        <div
          className={`mt-5 transition-opacity duration-500 ${
            immersiveMode && !showHud ? 'pointer-events-none opacity-0' : 'opacity-100'
          }`}
        >
          <div className="liquid-glass flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs">
            <Target className="h-3.5 w-3.5 text-sky-300" />
            <span className="text-white/75">绑定任务：</span>
            <select
              value={boundTodoId ?? ''}
              onChange={(e) => {
                const id = e.target.value || null;
                const found = todos.find((t) => t.id === id);
                bindTodo(id, found?.title ?? null);
              }}
              className="max-w-[240px] bg-transparent text-xs font-medium text-white outline-none"
            >
              <option value="" className="bg-slate-900 text-white">
                自由专注（不绑定具体待办）
              </option>
              {todos.map((t) => (
                <option key={t.id} value={t.id} className="bg-slate-900 text-white">
                  {t.title}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Immersive Exit Hint */}
      {immersiveMode && showHud && (
        <div className="liquid-glass absolute bottom-5 left-1/2 z-20 -translate-x-1/2 rounded-full px-4 py-1.5 text-xs text-white/85">
          按 <kbd className="rounded bg-white/20 px-1.5 py-0.5 font-mono">Esc</kbd> 或点击右上角退出全屏自习室（后台计时不中断）
        </div>
      )}

      {/* Right Drawers */}
      <FocusScenePicker open={drawer === 'scene'} onClose={() => setDrawer('none')} />
      <FocusMusicDrawer open={drawer === 'audio'} onClose={() => setDrawer('none')} />
    </div>
  );
};

import { create } from 'zustand';
import { ambientAudio } from '@/core/ambientSound';
import { getApi } from '@/core/api';
import { useAppStore } from './useAppStore';

export type TimerMode = 'countdown' | 'stopwatch';
export type TimerPhase = 'work' | 'shortBreak' | 'longBreak';

interface PomodoroState {
  mode: TimerMode;
  phase: TimerPhase;
  running: boolean;
  secondsLeft: number;
  elapsedSeconds: number;
  totalSeconds: number;
  completedPomodoros: number;
  boundTodoId: string | null;
  boundTodoTitle: string | null;
  startedAt: string | null;
  todayMinutes: number;
  todayCount: number;

  syncFromConfig: () => void;
  refreshToday: () => Promise<void>;
  setMode: (mode: TimerMode) => void;
  setPhase: (phase: TimerPhase) => void;
  bindTodo: (id: string | null, title: string | null) => void;
  start: () => void;
  pause: () => void;
  toggle: () => void;
  reset: () => void;
  completeEarly: () => Promise<void>;
  tick: () => void;
  formatTime: () => string;
  getProgress: () => number;
}

let intervalHandle: number | null = null;
let lastTickAtMs: number | null = null;

function phaseDurationSec(phase: TimerPhase): number {
  const p = useAppStore.getState().config?.pomodoro;
  if (phase === 'work') return (p?.workMinutes ?? 25) * 60;
  if (phase === 'shortBreak') return (p?.shortBreakMinutes ?? 5) * 60;
  return (p?.longBreakMinutes ?? 15) * 60;
}

export function formatMMSS(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function broadcastFloating(state: PomodoroState): void {
  const phaseLabel =
    state.mode === 'stopwatch'
      ? '正计时专注'
      : state.phase === 'work'
      ? '专注中'
      : state.phase === 'shortBreak'
      ? '短休息'
      : '长休息';

  getApi().system.syncFloatingTimer({
    formattedTime:
      state.mode === 'countdown'
        ? formatMMSS(state.secondsLeft)
        : formatMMSS(state.elapsedSeconds),
    phaseLabel,
    running: state.running,
    progress: state.getProgress(),
    boundTodoTitle: state.boundTodoTitle,
    mode: state.mode,
  });
}

export const usePomodoroStore = create<PomodoroState>((set, get) => ({
  mode: 'countdown',
  phase: 'work',
  running: false,
  secondsLeft: 25 * 60,
  elapsedSeconds: 0,
  totalSeconds: 25 * 60,
  completedPomodoros: 0,
  boundTodoId: null,
  boundTodoTitle: null,
  startedAt: null,
  todayMinutes: 0,
  todayCount: 0,

  syncFromConfig: () => {
    const s = get();
    if (s.running) return;
    const sec = phaseDurationSec(s.phase);
    set({ secondsLeft: sec, totalSeconds: sec });
  },

  refreshToday: async () => {
    const sum = await getApi().pomodoro.todaySummary();
    set({ todayMinutes: sum.minutes, todayCount: sum.count });
  },

  setMode: (mode) => {
    get().pause();
    const sec = phaseDurationSec('work');
    set({ mode, phase: 'work', secondsLeft: sec, totalSeconds: sec, elapsedSeconds: 0 });
    broadcastFloating(get());
  },

  setPhase: (phase) => {
    get().pause();
    const sec = phaseDurationSec(phase);
    set({ phase, secondsLeft: sec, totalSeconds: sec, elapsedSeconds: 0 });
    broadcastFloating(get());
  },

  bindTodo: (id, title) => {
    set({ boundTodoId: id, boundTodoTitle: title });
    broadcastFloating(get());
  },

  start: () => {
    const s = get();
    if (s.running) return;
    const cfg = useAppStore.getState().config;
    set({ running: true, startedAt: s.startedAt ?? new Date().toISOString() });

    if (cfg?.pomodoro.autoEnableDnd && s.phase === 'work' && !useAppStore.getState().dndStatus.active) {
      void useAppStore.getState().toggleDnd(true);
    }

    if (intervalHandle !== null) window.clearInterval(intervalHandle);
    lastTickAtMs = Date.now();
    intervalHandle = window.setInterval(() => {
      get().tick();
    }, 500);
    broadcastFloating(get());
  },

  pause: () => {
    if (intervalHandle !== null) {
      window.clearInterval(intervalHandle);
      intervalHandle = null;
    }
    lastTickAtMs = null;
    set({ running: false });
    broadcastFloating(get());
  },

  toggle: () => {
    if (get().running) get().pause();
    else get().start();
  },

  reset: () => {
    get().pause();
    const sec = phaseDurationSec(get().phase);
    set({ secondsLeft: sec, totalSeconds: sec, elapsedSeconds: 0, startedAt: null });
    broadcastFloating(get());
  },

  completeEarly: async () => {
    const s = get();
    const elapsedMin = Math.max(
      1,
      Math.round(
        (s.mode === 'countdown' ? s.totalSeconds - s.secondsLeft : s.elapsedSeconds) / 60
      )
    );
    get().pause();
    await getApi().pomodoro.recordSession({
      mode: s.mode,
      phase: s.phase,
      durationMinutes: elapsedMin,
      todoId: s.boundTodoId,
      todoTitle: s.boundTodoTitle,
      completed: true,
      startedAt: s.startedAt ?? new Date().toISOString(),
      endedAt: new Date().toISOString(),
    });
    await get().refreshToday();
    useAppStore.getState().pushToast(`已记录 ${elapsedMin} 分钟专注时长！`, 'success');
    get().reset();
  },

  tick: () => {
    const s = get();
    if (!s.running) return;

    const now = Date.now();
    if (lastTickAtMs === null) {
      lastTickAtMs = now;
      return;
    }
    const deltaSec = Math.floor((now - lastTickAtMs) / 1000);
    if (deltaSec <= 0) return;
    lastTickAtMs += deltaSec * 1000;

    if (s.mode === 'stopwatch') {
      set({ elapsedSeconds: s.elapsedSeconds + deltaSec });
      broadcastFloating(get());
      return;
    }

    if (s.secondsLeft > deltaSec) {
      set({ secondsLeft: s.secondsLeft - deltaSec });
      broadcastFloating(get());
      return;
    }

    // Countdown finished!
    get().pause();
    const cfg = useAppStore.getState().config;
    if (cfg?.pomodoro.soundOnFinish !== false) {
      ambientAudio.playBellChime(cfg?.pomodoro.chimePreset ?? 'bell');
    }

    const durationMin = Math.max(1, Math.round(s.totalSeconds / 60));
    void getApi()
      .pomodoro.recordSession({
        mode: s.mode,
        phase: s.phase,
        durationMinutes: durationMin,
        todoId: s.boundTodoId,
        todoTitle: s.boundTodoTitle,
        completed: true,
        startedAt: s.startedAt ?? new Date().toISOString(),
        endedAt: new Date().toISOString(),
      })
      .then(() => get().refreshToday());

    if (s.phase === 'work') {
      const nextCount = s.completedPomodoros + 1;
      const interval = cfg?.pomodoro.longBreakInterval ?? 4;
      const nextPhase: TimerPhase = nextCount % interval === 0 ? 'longBreak' : 'shortBreak';
      const nextSec = phaseDurationSec(nextPhase);
      set({
        completedPomodoros: nextCount,
        phase: nextPhase,
        secondsLeft: nextSec,
        totalSeconds: nextSec,
        startedAt: null,
      });
      const msg = `完成 1 个专注周期（+${durationMin} 分钟），进入${nextPhase === 'longBreak' ? '长' : '短'}休息阶段`;
      useAppStore.getState().pushToast(msg, 'success');
      if (cfg?.pomodoro.desktopNotification !== false) {
        void getApi().system.notify('QuietSill 专注周期完成', msg);
      }
    } else {
      const nextSec = phaseDurationSec('work');
      set({
        phase: 'work',
        secondsLeft: nextSec,
        totalSeconds: nextSec,
        startedAt: null,
      });
      const msg = '休息结束，准备开启下一轮专注！';
      useAppStore.getState().pushToast(msg, 'info');
      if (cfg?.pomodoro.desktopNotification !== false) {
        void getApi().system.notify('QuietSill 休息结束', msg);
      }
    }

    broadcastFloating(get());
  },

  formatTime: () => {
    const s = get();
    return s.mode === 'countdown' ? formatMMSS(s.secondsLeft) : formatMMSS(s.elapsedSeconds);
  },

  getProgress: () => {
    const s = get();
    if (s.mode === 'stopwatch') return (s.elapsedSeconds % 3600) / 3600;
    if (s.totalSeconds <= 0) return 0;
    return Math.min(1, Math.max(0, (s.totalSeconds - s.secondsLeft) / s.totalSeconds));
  },
}));

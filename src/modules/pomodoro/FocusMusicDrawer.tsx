import React, { useEffect, useState } from 'react';
import {
  Music,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ambientAudio, type NoiseId } from '@/core/ambientSound';
import { getApi } from '@/core/api';
import { AMBIENT_NOISE_CHANNELS, BUILTIN_FOCUS_MUSIC } from '@/core/wallpapers';
import { useAppStore } from '@/store/useAppStore';

interface FocusMusicDrawerProps {
  open: boolean;
  onClose: () => void;
}

type PlayMode = 'list' | 'single' | 'shuffle';

export const FocusMusicDrawer: React.FC<FocusMusicDrawerProps> = ({ open, onClose }) => {
  const config = useAppStore((s) => s.config);
  const updateConfig = useAppStore((s) => s.updateConfig);
  const setNoiseVolume = useAppStore((s) => s.setNoiseVolume);
  const setMusicVolume = useAppStore((s) => s.setMusicVolume);
  const pushToast = useAppStore((s) => s.pushToast);

  const [tab, setTab] = useState<'noise' | 'music'>('noise');
  const [playMode, setPlayMode] = useState<PlayMode>('list');
  const [playing, setPlaying] = useState(() => ambientAudio.isMusicPlaying());
  const [currentTrackId, setCurrentTrackId] = useState<string>(
    () => ambientAudio.getCurrentTrack()?.id ?? BUILTIN_FOCUS_MUSIC[0].id
  );

  const allTracks = [...BUILTIN_FOCUS_MUSIC, ...(config?.customMusic ?? [])];
  const currentTrack = allTracks.find((t) => t.id === currentTrackId) ?? allTracks[0];
  const noiseVolumes = config?.noiseVolumes ?? {};
  const musicVolume = config?.musicVolume ?? 0.55;

  const playById = (id: string) => {
    const track = allTracks.find((t) => t.id === id);
    if (!track) return;
    setCurrentTrackId(track.id);
    ambientAudio.playMusic(track);
    setPlaying(true);
  };

  const handleNext = () => {
    const idx = allTracks.findIndex((t) => t.id === currentTrackId);
    if (playMode === 'single') {
      playById(currentTrackId);
      return;
    }
    if (playMode === 'shuffle' && allTracks.length > 1) {
      let nextIdx = idx;
      while (nextIdx === idx) nextIdx = Math.floor(Math.random() * allTracks.length);
      playById(allTracks[nextIdx].id);
      return;
    }
    const next = allTracks[(idx + 1) % allTracks.length];
    if (next) playById(next.id);
  };

  const handlePrev = () => {
    const idx = allTracks.findIndex((t) => t.id === currentTrackId);
    const prev = allTracks[(idx - 1 + allTracks.length) % allTracks.length];
    if (prev) playById(prev.id);
  };

  useEffect(() => {
    ambientAudio.setMusicEndedHandler(() => {
      handleNext();
    });
    return () => ambientAudio.setMusicEndedHandler(null);
  });

  if (!open) return null;

  const togglePlay = () => {
    if (playing) {
      ambientAudio.pauseMusic();
      setPlaying(false);
    } else if (currentTrack) {
      ambientAudio.playMusic(currentTrack);
      setPlaying(true);
    }
  };

  const handleImportMusic = async () => {
    const added = await getApi().media.importMusic();
    if (added.length === 0) return;
    const latest = await getApi().system.getConfig();
    await updateConfig({ customMusic: latest.customMusic });
    pushToast(`已导入 ${added.length} 首本地专注音频`, 'success');
  };

  const handleRemoveMusic = async (id: string) => {
    await getApi().media.removeMusic(id);
    const latest = await getApi().system.getConfig();
    await updateConfig({ customMusic: latest.customMusic });
  };

  const muteAllNoise = () => {
    ambientAudio.stopAllNoise();
    const zeroed: Record<string, number> = {};
    for (const ch of AMBIENT_NOISE_CHANNELS) zeroed[ch.id] = 0;
    void updateConfig({ noiseVolumes: zeroed });
  };

  const cycleMode = () => {
    setPlayMode((m) => (m === 'list' ? 'single' : m === 'single' ? 'shuffle' : 'list'));
  };

  return (
    <div className="liquid-glass absolute bottom-5 right-5 top-5 z-30 flex w-[350px] flex-col rounded-3xl p-5 text-white">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold">沉浸声景 & 音乐台</h3>
          <p className="text-xs text-white/70">双轨混音：纯音乐 + 6 路自然白噪音</p>
        </div>
        <button
          onClick={onClose}
          className="rounded-xl p-1.5 text-white/75 transition hover:bg-white/15 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="mb-4 grid grid-cols-2 rounded-2xl bg-white/10 p-1 text-xs font-semibold">
        <button
          onClick={() => setTab('noise')}
          className={`rounded-xl py-2 transition ${
            tab === 'noise' ? 'bg-white text-slate-900 shadow-sm' : 'text-white/80 hover:text-white'
          }`}
        >
          自然白噪音 (6)
        </button>
        <button
          onClick={() => setTab('music')}
          className={`rounded-xl py-2 transition ${
            tab === 'music' ? 'bg-white text-slate-900 shadow-sm' : 'text-white/80 hover:text-white'
          }`}
        >
          专注音乐台 ({allTracks.length})
        </button>
      </div>

      {tab === 'noise' ? (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-3 overflow-y-auto pr-1">
            {AMBIENT_NOISE_CHANNELS.map((ch) => {
              const vol = noiseVolumes[ch.id] ?? 0;
              const active = vol > 0.01;
              return (
                <div
                  key={ch.id}
                  className={`rounded-2xl border p-3 transition ${
                    active ? 'border-sky-400/70 bg-white/15' : 'border-white/15 bg-white/5'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <button
                      onClick={() => setNoiseVolume(ch.id as NoiseId, active ? 0 : 0.45)}
                      className="flex items-center gap-2 text-left"
                    >
                      <span className="text-lg">{ch.emoji}</span>
                      <div>
                        <div className="text-xs font-semibold">{ch.name}</div>
                        <div className="text-[10px] text-white/65">{ch.desc}</div>
                      </div>
                    </button>
                    <span className="font-mono text-xs text-white/80">
                      {Math.round(vol * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(vol * 100)}
                    onChange={(e) => setNoiseVolume(ch.id as NoiseId, Number(e.target.value) / 100)}
                    className="h-1.5 w-full cursor-pointer accent-sky-400"
                  />
                </div>
              );
            })}
          </div>
          <button
            onClick={muteAllNoise}
            className="mt-3 flex items-center justify-center gap-1.5 rounded-xl bg-white/12 py-2 text-xs font-medium text-white/85 transition hover:bg-white/20"
          >
            <VolumeX className="h-3.5 w-3.5" />
            一键静音全部白噪音
          </button>
        </div>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Player Card */}
          <div className="mb-3 rounded-2xl border border-white/15 bg-white/10 p-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-400/25 text-sky-200">
                <Music className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{currentTrack?.name}</div>
                <div className="truncate text-[11px] text-white/65">
                  {currentTrack?.artist ?? '本地纯音乐'}
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between">
              <button
                onClick={cycleMode}
                title={
                  playMode === 'list' ? '列表循环' : playMode === 'single' ? '单曲循环' : '随机播放'
                }
                className="rounded-lg p-1.5 text-white/75 hover:bg-white/15 hover:text-white"
              >
                {playMode === 'list' ? (
                  <Repeat className="h-4 w-4" />
                ) : playMode === 'single' ? (
                  <Repeat1 className="h-4 w-4 text-sky-300" />
                ) : (
                  <Shuffle className="h-4 w-4 text-sky-300" />
                )}
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={handlePrev}
                  className="rounded-xl p-2 text-white/85 hover:bg-white/15"
                >
                  <SkipBack className="h-4 w-4" />
                </button>
                <button
                  onClick={togglePlay}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-900 shadow-md transition hover:scale-105"
                >
                  {playing ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="ml-0.5 h-4 w-4 fill-current" />
                  )}
                </button>
                <button
                  onClick={handleNext}
                  className="rounded-xl p-2 text-white/85 hover:bg-white/15"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
              </div>

              <div className="w-7" />
            </div>

            <div className="mt-3 flex items-center gap-2">
              <Volume2 className="h-3.5 w-3.5 text-white/75" />
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(musicVolume * 100)}
                onChange={(e) => setMusicVolume(Number(e.target.value) / 100)}
                className="h-1.5 flex-1 cursor-pointer accent-sky-400"
              />
              <span className="w-8 text-right font-mono text-[11px] text-white/75">
                {Math.round(musicVolume * 100)}%
              </span>
            </div>
          </div>

          <button
            onClick={() => void handleImportMusic()}
            className="mb-3 flex items-center justify-center gap-1.5 rounded-xl bg-white/15 py-2 text-xs font-medium transition hover:bg-white/25"
          >
            <Upload className="h-3.5 w-3.5" />
            导入本地纯音乐（支持多选）
          </button>

          <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
            {allTracks.map((t) => {
              const active = t.id === currentTrackId;
              return (
                <div
                  key={t.id}
                  onClick={() => playById(t.id)}
                  className={`group flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-xs transition ${
                    active ? 'bg-sky-400/25 font-semibold text-white' : 'bg-white/5 hover:bg-white/15'
                  }`}
                >
                  <span className="truncate">{t.name}</span>
                  {!t.isBuiltin && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleRemoveMusic(t.id);
                      }}
                      className="rounded p-1 text-white/60 opacity-0 hover:bg-rose-500/80 hover:text-white group-hover:opacity-100"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

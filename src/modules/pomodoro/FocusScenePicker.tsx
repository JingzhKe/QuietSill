import React, { useMemo, useState } from 'react';
import { Check, FolderInput, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { getApi } from '@/core/api';
import { BUILTIN_WALLPAPERS } from '@/core/wallpapers';
import { useAppStore } from '@/store/useAppStore';

interface FocusScenePickerProps {
  open: boolean;
  onClose: () => void;
}

export const FocusScenePicker: React.FC<FocusScenePickerProps> = ({ open, onClose }) => {
  const config = useAppStore((s) => s.config);
  const updateConfig = useAppStore((s) => s.updateConfig);
  const pushToast = useAppStore((s) => s.pushToast);
  const [scanning, setScanning] = useState(false);

  const allWallpapers = useMemo(
    () => [...BUILTIN_WALLPAPERS, ...(config?.customWallpapers ?? [])],
    [config?.customWallpapers]
  );

  if (!open) return null;

  const activeId = config?.activeWallpaperId ?? 'study-snow';

  const handleImport = async () => {
    const added = await getApi().media.importWallpaper();
    if (!added) return;
    const latest = await getApi().system.getConfig();
    await updateConfig({
      customWallpapers: latest.customWallpapers,
      activeWallpaperId: added.id,
    });
    pushToast(`已导入并切换场景：${added.name}`, 'success');
  };

  const handleScanWE = async () => {
    setScanning(true);
    try {
      const items = await getApi().media.scanWallpaperEngine();
      if (items.length === 0) {
        pushToast('未在本机检测到新的 Wallpaper Engine 创意工坊视频壁纸', 'info');
      } else {
        const latest = await getApi().system.getConfig();
        await updateConfig({ customWallpapers: latest.customWallpapers });
        pushToast(`已从 Wallpaper Engine 导入 ${items.length} 款动态壁纸`, 'success');
      }
    } finally {
      setScanning(false);
    }
  };

  const handleRemove = async (id: string) => {
    await getApi().media.removeWallpaper(id);
    const latest = await getApi().system.getConfig();
    await updateConfig({
      customWallpapers: latest.customWallpapers,
      activeWallpaperId: latest.activeWallpaperId,
    });
    pushToast('已移除自定义壁纸', 'info');
  };

  return (
    <div className="liquid-glass absolute bottom-5 right-5 top-5 z-30 flex w-[340px] flex-col rounded-3xl p-5 text-white">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold">沉浸书房场景</h3>
          <p className="text-xs text-white/70">6 套精绘静谧书房 + 无限本地壁纸</p>
        </div>
        <button
          onClick={onClose}
          className="rounded-xl p-1.5 text-white/75 transition hover:bg-white/15 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2">
        <button
          onClick={() => void handleImport()}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-medium transition hover:bg-white/25"
        >
          <Upload className="h-3.5 w-3.5" />
          导入视频/图片
        </button>
        <button
          onClick={() => void handleScanWE()}
          disabled={scanning}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-medium transition hover:bg-white/25 disabled:opacity-50"
        >
          <FolderInput className="h-3.5 w-3.5" />
          {scanning ? '扫描中...' : 'Wallpaper Engine'}
        </button>
      </div>

      <div className="grid flex-1 grid-cols-2 gap-3 overflow-y-auto pr-1">
        {allWallpapers.map((wp) => {
          const selected = wp.id === activeId;
          return (
            <div
              key={wp.id}
              onClick={() => void updateConfig({ activeWallpaperId: wp.id })}
              className={`group relative cursor-pointer overflow-hidden rounded-2xl border transition ${
                selected
                  ? 'border-sky-400 ring-2 ring-sky-400/50'
                  : 'border-white/20 hover:border-white/45'
              }`}
            >
              <div className="aspect-video w-full bg-slate-900">
                {wp.kind === 'video' ? (
                  <video
                    src={wp.src}
                    muted
                    loop
                    playsInline
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <img
                    src={wp.src}
                    alt={wp.name}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                )}
              </div>
              <div className="bg-slate-950/65 px-2.5 py-2 backdrop-blur-sm">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-xs font-semibold">{wp.name}</span>
                  {selected && <Check className="h-3.5 w-3.5 shrink-0 text-sky-400" />}
                </div>
                <div className="truncate text-[10px] text-white/65">{wp.subtitle}</div>
              </div>
              {wp.particle !== 'none' && (
                <span className="absolute left-2 top-2 inline-flex items-center gap-0.5 rounded-full bg-slate-950/55 px-1.5 py-0.5 text-[10px] text-sky-200 backdrop-blur-sm">
                  <Sparkles className="h-2.5 w-2.5" /> 动态
                </span>
              )}
              {wp.isCustom && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleRemove(wp.id);
                  }}
                  title="删除自定义壁纸"
                  className="absolute right-2 top-2 rounded-lg bg-rose-500/80 p-1 text-white opacity-0 transition group-hover:opacity-100"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

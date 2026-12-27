import React from 'react';
import { AmbientParticles } from './AmbientParticles';
import type { WallpaperItem } from '@/types/workbench';

interface StudyBackdropProps {
  wallpaper: WallpaperItem;
  dim?: number;
  blur?: boolean;
  showParticles?: boolean;
}

export const StudyBackdrop: React.FC<StudyBackdropProps> = ({
  wallpaper,
  dim = 0.28,
  blur = false,
  showParticles = true,
}) => {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-slate-950">
      {wallpaper.kind === 'video' ? (
        <video
          key={wallpaper.src}
          src={wallpaper.src}
          autoPlay
          loop
          muted
          playsInline
          className={`h-full w-full object-cover transition-all duration-700 ${
            blur ? 'scale-105 blur-sm' : 'scale-100'
          }`}
        />
      ) : (
        <img
          key={wallpaper.src}
          src={wallpaper.src}
          alt={wallpaper.name}
          className={`h-full w-full object-cover transition-all duration-700 ${
            blur ? 'scale-105 blur-sm' : 'scale-100'
          }`}
        />
      )}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background: `radial-gradient(circle at 50% 42%, rgba(15,23,42,${dim * 0.6}) 0%, rgba(15,23,42,${Math.min(
            0.82,
            dim + 0.22
          )}) 100%)`,
        }}
      />
      {showParticles && <AmbientParticles type={wallpaper.particle} />}
    </div>
  );
};

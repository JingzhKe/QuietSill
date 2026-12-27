import React, { useEffect, useRef } from 'react';
import type { AmbientParticleType } from '@/types/workbench';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  rot: number;
  vrot: number;
  phase: number;
}

export const AmbientParticles: React.FC<{ type: AmbientParticleType }> = ({ type }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (type === 'none') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = (canvas.width = canvas.offsetWidth || window.innerWidth);
    let height = (canvas.height = canvas.offsetHeight || window.innerHeight);

    const onResize = () => {
      if (!canvas) return;
      width = canvas.width = canvas.offsetWidth || window.innerWidth;
      height = canvas.height = canvas.offsetHeight || window.innerHeight;
    };
    window.addEventListener('resize', onResize);

    const count =
      type === 'rain' ? 90 : type === 'stars' ? 55 : type === 'snow' ? 65 : 38;

    const particles: Particle[] = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx:
        type === 'rain'
          ? -1.2
          : type === 'sakura'
          ? -0.7 - Math.random() * 0.6
          : (Math.random() - 0.5) * 0.5,
      vy:
        type === 'rain'
          ? 8 + Math.random() * 6
          : type === 'snow'
          ? 0.6 + Math.random() * 1.1
          : type === 'sakura'
          ? 0.8 + Math.random() * 0.9
          : type === 'stars'
          ? 0
          : -0.15 - Math.random() * 0.3,
      size:
        type === 'rain'
          ? 12 + Math.random() * 14
          : type === 'sakura'
          ? 5 + Math.random() * 5
          : 1.5 + Math.random() * 3,
      alpha: 0.25 + Math.random() * 0.55,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.03,
      phase: Math.random() * Math.PI * 2,
    }));

    const draw = (t: number) => {
      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        p.phase += 0.018;
        if (type === 'snow') {
          p.x += p.vx + Math.sin(p.phase) * 0.35;
          p.y += p.vy;
          ctx.beginPath();
          ctx.fillStyle = `rgba(255,255,255,${p.alpha})`;
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (type === 'sakura') {
          p.x += p.vx + Math.sin(p.phase) * 0.5;
          p.y += p.vy;
          p.rot += p.vrot;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = `rgba(255, 196, 214, ${p.alpha})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (type === 'rain') {
          p.x += p.vx;
          p.y += p.vy;
          ctx.strokeStyle = `rgba(210, 232, 255, ${p.alpha * 0.65})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - 2.5, p.y + p.size);
          ctx.stroke();
        } else if (type === 'stars') {
          const twinkle = 0.25 + 0.65 * Math.abs(Math.sin(t * 0.001 + p.phase));
          ctx.fillStyle = `rgba(255, 250, 225, ${twinkle})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.75, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // sunmotes / fireflies
          p.x += Math.sin(p.phase) * 0.4;
          p.y += p.vy;
          const glow = 0.25 + 0.55 * Math.abs(Math.sin(p.phase));
          ctx.fillStyle =
            type === 'fireflies'
              ? `rgba(253, 224, 71, ${glow})`
              : `rgba(255, 248, 220, ${glow * 0.85})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 1.1, 0, Math.PI * 2);
          ctx.fill();
        }

        if (p.y > height + 20) {
          p.y = -15;
          p.x = Math.random() * width;
        } else if (p.y < -20) {
          p.y = height + 15;
          p.x = Math.random() * width;
        }
        if (p.x < -20) p.x = width + 15;
        if (p.x > width + 20) p.x = -15;
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, [type]);

  if (type === 'none') return null;
  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    />
  );
};

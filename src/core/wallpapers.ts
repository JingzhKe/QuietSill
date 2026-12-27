import type { CustomSoundTrack, WallpaperItem } from '@/types/workbench';

export const BUILTIN_WALLPAPERS: WallpaperItem[] = [
  {
    id: 'study-snow',
    name: '雪山书房',
    subtitle: '冬日暖灯 · 静雪松林',
    kind: 'image',
    src: './wallpapers/study-snow.jpg',
    particle: 'snow',
  },
  {
    id: 'study-sakura',
    name: '京都樱庭',
    subtitle: '午后障子 · 落樱锦鲤',
    kind: 'image',
    src: './wallpapers/study-sakura.jpg',
    particle: 'sakura',
  },
  {
    id: 'study-rain',
    name: '雨山暖灯',
    subtitle: '暮色青峦 · 听雨案头',
    kind: 'image',
    src: './wallpapers/study-rain.jpg',
    particle: 'rain',
  },
  {
    id: 'study-forest',
    name: '晨雾林屋',
    subtitle: '北欧杉窗 · 晨曦绿林',
    kind: 'image',
    src: './wallpapers/study-forest.jpg',
    particle: 'sunmotes',
  },
  {
    id: 'study-ocean',
    name: '晴夏海窗',
    subtitle: '白纱微风 · 碧海晴空',
    kind: 'image',
    src: './wallpapers/study-ocean.jpg',
    particle: 'sunmotes',
  },
  {
    id: 'study-night',
    name: '星夜阁楼',
    subtitle: '天窗银河 · 深夜独思',
    kind: 'image',
    src: './wallpapers/study-night.jpg',
    particle: 'stars',
  },
];

export const BUILTIN_FOCUS_MUSIC: CustomSoundTrack[] = [
  {
    id: 'builtin-lofi-piano',
    name: '雪窗柔琴 · Alpine Piano',
    artist: 'QuietSill 离线原生声景',
    src: '',
    isBuiltin: true,
    presetKey: 'lofi-piano',
  },
  {
    id: 'builtin-rain-rhodes',
    name: '雨夜电钢 · Velvet Rhodes',
    artist: 'QuietSill 离线原生声景',
    src: '',
    isBuiltin: true,
    presetKey: 'rain-rhodes',
  },
  {
    id: 'builtin-alpine-drone',
    name: '林雾深息 · Calm Pad',
    artist: 'QuietSill 离线原生声景',
    src: '',
    isBuiltin: true,
    presetKey: 'alpine-drone',
  },
  {
    id: 'builtin-midnight-chimes',
    name: '星夜风铃 · Night Chimes',
    artist: 'QuietSill 离线原生声景',
    src: '',
    isBuiltin: true,
    presetKey: 'midnight-chimes',
  },
];

export interface AmbientNoiseChannelDef {
  id: 'rain' | 'ocean' | 'stream' | 'forest' | 'campfire' | 'night';
  name: string;
  emoji: string;
  desc: string;
}

export const AMBIENT_NOISE_CHANNELS: AmbientNoiseChannelDef[] = [
  { id: 'rain', name: '窗外细雨', emoji: '🌧️', desc: '绵密雨滴轻叩窗棂' },
  { id: 'ocean', name: '海浪拍岸', emoji: '🌊', desc: '舒缓潮汐律动呼吸' },
  { id: 'stream', name: '山涧清泉', emoji: '💧', desc: '清脆溪流过石声' },
  { id: 'forest', name: '林间微风', emoji: '🍃', desc: '松涛轻拂树冠低语' },
  { id: 'campfire', name: '篝火噼啪', emoji: '🔥', desc: '暖炉柴火轻微爆裂' },
  { id: 'night', name: '夏夜虫鸣', emoji: '🌙', desc: '宁静夏夜远方微鸣' },
];

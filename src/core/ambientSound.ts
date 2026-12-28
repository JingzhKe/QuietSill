import type { CustomSoundTrack } from '@/types/workbench';

export type NoiseId = 'rain' | 'ocean' | 'stream' | 'forest' | 'campfire' | 'night';

interface ActiveNoiseNode {
  gain: GainNode;
  stop: () => void;
}

/**
 * Dual-track procedural Web Audio engine:
 * 1) 6 independent natural white-noise synthesizers (layered simultaneously)
 * 2) Built-in ambient pure-music chord synthesizer + local audio file playback
 */
class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseNodes = new Map<NoiseId, ActiveNoiseNode>();
  private noiseVolumes: Record<NoiseId, number> = {
    rain: 0,
    ocean: 0,
    stream: 0,
    forest: 0,
    campfire: 0,
    night: 0,
  };

  // Focus music state
  private musicAudio: HTMLAudioElement | null = null;
  private synthMusicTimer: number | null = null;
  private synthMusicGain: GainNode | null = null;
  private musicVolume = 0.55;
  private currentTrack: CustomSoundTrack | null = null;
  private musicPlaying = false;
  private onTrackEnded: (() => void) | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, kind: 'white' | 'pink' | 'brown', seconds = 4): AudioBuffer {
    const length = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        if (kind === 'white') {
          out[i] = white * 0.45;
        } else if (kind === 'pink') {
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
          b6 = white * 0.115926;
        } else {
          lastOut = (lastOut + 0.02 * white) / 1.02;
          out[i] = lastOut * 2.2;
        }
      }
    }
    return buffer;
  }

  private startNoiseChannel(id: NoiseId, initialVol: number): ActiveNoiseNode {
    const ctx = this.ensureContext();
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(Math.max(0.0001, initialVol * 0.45), ctx.currentTime);
    masterGain.connect(ctx.destination);

    const stopCallbacks: Array<() => void> = [];

    if (id === 'rain') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'pink', 5);
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1150;
      bp.Q.value = 0.55;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3400;
      src.connect(bp).connect(lp).connect(masterGain);
      src.start();
      stopCallbacks.push(() => src.stop());
    } else if (id === 'ocean') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'brown', 6);
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 520;

      const waveGain = ctx.createGain();
      waveGain.gain.value = 0.58;
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.11; // ~9s ocean tide
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0.38;
      lfo.connect(lfoDepth).connect(waveGain.gain);
      lfo.start();

      src.connect(lp).connect(waveGain).connect(masterGain);
      src.start();
      stopCallbacks.push(() => {
        src.stop();
        lfo.stop();
      });
    } else if (id === 'stream') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'pink', 4);
      src.loop = true;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 480;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1850;
      bp.Q.value = 0.8;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.45;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 320;
      lfo.connect(lfoGain).connect(bp.frequency);
      lfo.start();
      src.connect(hp).connect(bp).connect(masterGain);
      src.start();
      stopCallbacks.push(() => {
        src.stop();
        lfo.stop();
      });
    } else if (id === 'forest') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'pink', 6);
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 680;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.14;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 260;
      lfo.connect(lfoGain).connect(lp.frequency);
      lfo.start();
      src.connect(lp).connect(masterGain);
      src.start();
      stopCallbacks.push(() => {
        src.stop();
        lfo.stop();
      });
    } else if (id === 'campfire') {
      // Warm hearth bed + occasional crackles
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'brown', 5);
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 280;
      src.connect(lp).connect(masterGain);
      src.start();

      const crackleTimer = window.setInterval(() => {
        if (!this.ctx || Math.random() > 0.45) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(900 + Math.random() * 2400, this.ctx.currentTime);
        g.gain.setValueAtTime(0.001, this.ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.18, this.ctx.currentTime + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.035);
        osc.connect(g).connect(masterGain);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.04);
      }, 240);

      stopCallbacks.push(() => {
        src.stop();
        window.clearInterval(crackleTimer);
      });
    } else if (id === 'night') {
      // Soft ambient night air + distant cricket pulses
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'brown', 4);
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 220;
      const bedGain = ctx.createGain();
      bedGain.gain.value = 0.45;
      src.connect(lp).connect(bedGain).connect(masterGain);
      src.start();

      const cricketTimer = window.setInterval(() => {
        if (!this.ctx || Math.random() > 0.55) return;
        const t = this.ctx.currentTime;
        const baseFreq = 3900 + Math.random() * 450;
        for (let p = 0; p < 3; p++) {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(baseFreq, t + p * 0.075);
          g.gain.setValueAtTime(0.0001, t + p * 0.075);
          g.gain.linearRampToValueAtTime(0.035, t + p * 0.075 + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t + p * 0.075 + 0.055);
          osc.connect(g).connect(masterGain);
          osc.start(t + p * 0.075);
          osc.stop(t + p * 0.075 + 0.06);
        }
      }, 900);

      stopCallbacks.push(() => {
        src.stop();
        window.clearInterval(cricketTimer);
      });
    }

    return {
      gain: masterGain,
      stop: () => {
        for (const cb of stopCallbacks) {
          try {
            cb();
          } catch {}
        }
        try {
          masterGain.disconnect();
        } catch {}
      },
    };
  }

  setNoiseVolume(id: NoiseId, volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.noiseVolumes[id] = clamped;

    const existing = this.noiseNodes.get(id);
    if (clamped <= 0.005) {
      if (existing) {
        existing.stop();
        this.noiseNodes.delete(id);
      }
      return;
    }

    if (!existing) {
      const node = this.startNoiseChannel(id, clamped);
      this.noiseNodes.set(id, node);
    } else if (this.ctx) {
      existing.gain.gain.setTargetAtTime(clamped * 0.45, this.ctx.currentTime, 0.08);
    }
  }

  stopAllNoise(): void {
    for (const [id, node] of this.noiseNodes.entries()) {
      node.stop();
      this.noiseVolumes[id] = 0;
    }
    this.noiseNodes.clear();
  }

  getActiveNoiseCount(): number {
    return this.noiseNodes.size;
  }

  // ---- FOCUS MUSIC ENGINE ----
  setMusicEndedHandler(cb: (() => void) | null): void {
    this.onTrackEnded = cb;
  }

  setMusicVolume(vol: number): void {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    if (this.musicAudio) {
      this.musicAudio.volume = this.musicVolume;
    }
    if (this.synthMusicGain && this.ctx) {
      this.synthMusicGain.gain.setTargetAtTime(this.musicVolume * 0.28, this.ctx.currentTime, 0.1);
    }
  }

  private stopSynthMusic(): void {
    if (this.synthMusicTimer !== null) {
      window.clearInterval(this.synthMusicTimer);
      this.synthMusicTimer = null;
    }
    if (this.synthMusicGain) {
      try {
        this.synthMusicGain.disconnect();
      } catch {}
      this.synthMusicGain = null;
    }
  }

  private startBuiltinMusic(presetKey: NonNullable<CustomSoundTrack['presetKey']>): void {
    this.stopSynthMusic();
    const ctx = this.ensureContext();
    const master = ctx.createGain();
    master.gain.setValueAtTime(this.musicVolume * 0.28, ctx.currentTime);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = presetKey === 'alpine-drone' ? 900 : 1850;
    master.connect(filter).connect(ctx.destination);
    this.synthMusicGain = master;

    const scales: Record<string, number[][]> = {
      'lofi-piano': [
        [261.63, 329.63, 392.0, 493.88], // Cmaj7
        [220.0, 261.63, 329.63, 392.0],  // Am7
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [196.0, 246.94, 293.66, 392.0],  // G6
      ],
      'rain-rhodes': [
        [293.66, 349.23, 440.0, 523.25], // Dm7
        [196.0, 246.94, 329.63, 392.0],  // G13
        [261.63, 329.63, 392.0, 493.88], // Cmaj7
        [220.0, 261.63, 329.63, 440.0],  // Am
      ],
      'alpine-drone': [
        [130.81, 196.0, 261.63, 329.63],
        [146.83, 220.0, 293.66, 349.23],
        [174.61, 261.63, 329.63, 392.0],
        [130.81, 196.0, 246.94, 329.63],
      ],
      'midnight-chimes': [
        [392.0, 493.88, 587.33, 783.99],
        [329.63, 440.0, 523.25, 659.25],
        [349.23, 440.0, 523.25, 698.46],
        [293.66, 392.0, 493.88, 587.33],
      ],
    };

    const chords = scales[presetKey] ?? scales['lofi-piano'];
    let step = 0;

    const triggerChord = () => {
      if (!this.ctx || !this.synthMusicGain) return;
      const chord = chords[step % chords.length];
      step++;
      const now = this.ctx.currentTime;
      const dur = presetKey === 'alpine-drone' ? 5.2 : 3.4;

      chord.forEach((freq, idx) => {
        if (!this.ctx || !this.synthMusicGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = presetKey === 'rain-rhodes' ? 'sine' : presetKey === 'alpine-drone' ? 'triangle' : 'sine';
        const startAt = now + idx * (presetKey === 'midnight-chimes' ? 0.35 : 0.08);
        osc.frequency.setValueAtTime(freq, startAt);
        g.gain.setValueAtTime(0.0001, startAt);
        g.gain.linearRampToValueAtTime(0.22 / chord.length, startAt + (presetKey === 'alpine-drone' ? 1.1 : 0.09));
        g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
        osc.connect(g).connect(this.synthMusicGain);
        osc.start(startAt);
        osc.stop(startAt + dur + 0.1);
      });
    };

    triggerChord();
    this.synthMusicTimer = window.setInterval(
      triggerChord,
      presetKey === 'alpine-drone' ? 4800 : 3200
    );
  }

  playMusic(track: CustomSoundTrack): void {
    this.stopMusic();
    this.currentTrack = track;
    this.musicPlaying = true;

    if (track.isBuiltin && track.presetKey) {
      this.startBuiltinMusic(track.presetKey);
      return;
    }

    if (track.src) {
      const audio = new Audio(track.src);
      audio.volume = this.musicVolume;
      audio.onended = () => {
        this.musicPlaying = false;
        this.onTrackEnded?.();
      };
      this.musicAudio = audio;
      void audio.play().catch((err) => {
        console.warn('[audio] Failed to play local track:', err);
      });
    }
  }

  pauseMusic(): void {
    this.musicPlaying = false;
    this.stopSynthMusic();
    if (this.musicAudio) {
      this.musicAudio.pause();
    }
  }

  stopMusic(): void {
    this.musicPlaying = false;
    this.stopSynthMusic();
    if (this.musicAudio) {
      this.musicAudio.pause();
      this.musicAudio.currentTime = 0;
      this.musicAudio = null;
    }
  }

  isMusicPlaying(): boolean {
    return this.musicPlaying;
  }

  getCurrentTrack(): CustomSoundTrack | null {
    return this.currentTrack;
  }

  playBellChime(preset: 'bell' | 'zen' | 'crystal' | 'chime' = 'bell'): void {
    try {
      const ctx = this.ensureContext();
      const now = ctx.currentTime;

      if (preset === 'zen') {
        // Warm wooden-block / singing bowl double tap
        [396, 528].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + i * 0.28);
          gain.gain.setValueAtTime(0.0001, now + i * 0.28);
          gain.gain.linearRampToValueAtTime(0.22, now + i * 0.28 + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.28 + 1.4);
          osc.connect(gain).connect(ctx.destination);
          osc.start(now + i * 0.28);
          osc.stop(now + i * 0.28 + 1.5);
        });
        return;
      }

      if (preset === 'crystal') {
        // Ascending Cmaj9 arpeggio
        [523.25, 659.25, 783.99, 1046.5, 1174.66].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          const start = now + i * 0.1;
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.linearRampToValueAtTime(0.14, start + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.3);
          osc.connect(gain).connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 1.35);
        });
        return;
      }

      if (preset === 'chime') {
        // Soft wind-chime shimmer
        [659.25, 880, 987.77, 1318.5].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          const start = now + i * 0.18;
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.linearRampToValueAtTime(0.12, start + 0.04);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.8);
          osc.connect(gain).connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 1.9);
        });
        return;
      }

      // Default 'bell' — resonant Tibetan bell harmonic triad
      [528, 792, 1056].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.14);
        gain.gain.setValueAtTime(0.0001, now + i * 0.14);
        gain.gain.linearRampToValueAtTime(0.18 / (i + 1), now + i * 0.14 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 2.1);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + i * 0.14);
        osc.stop(now + i * 0.14 + 2.2);
      });
    } catch {
      // ignore audio context errors in headless test env
    }
  }
}

export const ambientAudio = new AmbientAudioEngine();

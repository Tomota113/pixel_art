import type { AudioCallbacks } from '../types';

export type MusicTrack =
  | 'none'
  | 'title'
  | 'shiganshina'
  | 'forest'
  | 'boss'
  | 'victory';

interface TrackPattern {
  bpm: number;
  steps: number;
  leadWave: OscillatorType;
  bassWave: OscillatorType;
  padWave: OscillatorType;
  lead: ReadonlyArray<number | null>;
  bass: ReadonlyArray<number | null>;
  harmony: ReadonlyArray<number | null>;
  drums: ReadonlyArray<'K' | 'S' | 'H' | 'B' | null>;
}

const MIN_GAIN = 0.0001;

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Procedural orchestral-chiptune step sequencer patterns (16th-note grids).
 * MIDI notes: D4=62, E4=64, F4=65, G4=67, A4=69, Bb4=70, C5=72, D5=74.
 */
const MUSIC_PATTERNS: Record<Exclude<MusicTrack, 'none'>, TrackPattern> = {
  // Heroic D-minor brass & strings overture
  title: {
    bpm: 118,
    steps: 32,
    leadWave: 'sawtooth',
    bassWave: 'triangle',
    padWave: 'sawtooth',
    // prettier-ignore
    lead: [
      62, null, null, 65, 69, null, 70, null,
      69, null, 67, null, 65, null, 64, null,
      62, null, null, 65, 69, null, 74, null,
      72, null, 70, null, 69, null, null, null,
    ],
    // prettier-ignore
    bass: [
      38, null, 38, null, 38, null, 38, null,
      34, null, 34, null, 36, null, 36, null,
      38, null, 38, null, 38, null, 38, null,
      33, null, 33, null, 33, 36, 37, null,
    ],
    // prettier-ignore
    harmony: [
      57, null, null, null, 57, null, null, null,
      58, null, null, null, 55, null, null, null,
      57, null, null, null, 62, null, null, null,
      60, null, null, null, 57, null, null, null,
    ],
    // prettier-ignore
    drums: [
      'K', null, 'H', null, 'S', null, 'H', null,
      'K', null, 'H', 'K', 'S', null, 'H', null,
      'K', null, 'H', null, 'S', null, 'H', null,
      'K', 'K', 'S', null, 'B', null, 'S', 'H',
    ],
  },

  // Urgent driving E-minor rooftop pursuit theme
  shiganshina: {
    bpm: 146,
    steps: 32,
    leadWave: 'square',
    bassWave: 'sawtooth',
    padWave: 'triangle',
    // prettier-ignore
    lead: [
      64, null, 67, null, 71, null, 72, null,
      71, null, 69, 67, 66, null, 67, null,
      64, null, 67, null, 71, null, 76, null,
      74, null, 72, null, 71, null, 66, null,
    ],
    // prettier-ignore
    bass: [
      40, 40, 52, 40, 40, 40, 52, 40,
      36, 36, 48, 36, 38, 38, 50, 38,
      40, 40, 52, 40, 40, 40, 52, 40,
      35, 35, 47, 35, 38, 38, 47, 38,
    ],
    // prettier-ignore
    harmony: [
      59, null, 59, null, 64, null, null, null,
      60, null, 60, null, 62, null, null, null,
      59, null, 59, null, 67, null, null, null,
      62, null, 60, null, 59, null, null, null,
    ],
    // prettier-ignore
    drums: [
      'K', 'H', 'S', 'H', 'K', 'H', 'S', 'H',
      'K', 'K', 'S', 'H', 'K', 'H', 'S', 'H',
      'K', 'H', 'S', 'H', 'K', 'H', 'S', 'H',
      'K', 'K', 'S', 'H', 'B', 'S', 'S', 'H',
    ],
  },

  // Tense mysterious F#-minor giant forest stalker theme
  forest: {
    bpm: 124,
    steps: 32,
    leadWave: 'triangle',
    bassWave: 'triangle',
    padWave: 'sine',
    // prettier-ignore
    lead: [
      66, null, null, 69, 73, null, null, null,
      74, null, 73, null, 71, null, 69, null,
      66, null, null, 69, 73, null, 78, null,
      77, null, 74, null, 73, null, null, null,
    ],
    // prettier-ignore
    bass: [
      42, null, 49, null, 42, null, 49, null,
      38, null, 45, null, 40, null, 47, null,
      42, null, 49, null, 42, null, 49, null,
      37, null, 44, null, 41, null, 44, null,
    ],
    // prettier-ignore
    harmony: [
      57, null, 61, null, 66, null, 61, null,
      57, null, 62, null, 59, null, 64, null,
      57, null, 61, null, 66, null, 61, null,
      56, null, 61, null, 65, null, null, null,
    ],
    // prettier-ignore
    drums: [
      'K', null, 'H', null, null, null, 'H', null,
      'K', null, 'H', null, 'S', null, 'H', null,
      'K', null, 'H', null, null, null, 'H', 'H',
      'K', null, 'S', null, 'K', null, 'H', null,
    ],
  },

  // Intense fast C-minor AoT boss anthem
  boss: {
    bpm: 164,
    steps: 32,
    leadWave: 'sawtooth',
    bassWave: 'sawtooth',
    padWave: 'square',
    // prettier-ignore
    lead: [
      72, null, 70, 68, 67, null, 72, null,
      74, null, 75, null, 74, 72, 70, null,
      68, null, 72, null, 75, null, 79, null,
      77, 75, 74, null, 72, null, 71, null,
    ],
    // prettier-ignore
    bass: [
      36, 36, 48, 36, 36, 36, 48, 36,
      32, 32, 44, 32, 34, 34, 46, 34,
      36, 36, 48, 36, 32, 32, 44, 32,
      31, 31, 43, 31, 35, 35, 47, 35,
    ],
    // prettier-ignore
    harmony: [
      60, null, 60, null, 63, null, 63, null,
      56, null, 56, null, 58, null, 58, null,
      60, null, 63, null, 68, null, 67, null,
      62, null, 67, null, 65, null, 62, null,
    ],
    // prettier-ignore
    drums: [
      'K', 'H', 'S', 'K', 'K', 'H', 'S', 'H',
      'K', 'K', 'S', 'H', 'K', 'S', 'S', 'H',
      'K', 'H', 'S', 'K', 'K', 'H', 'S', 'H',
      'B', 'K', 'S', 'K', 'S', 'S', 'B', 'S',
    ],
  },

  // Triumphant D-major Survey Corps victory fanfare
  victory: {
    bpm: 128,
    steps: 32,
    leadWave: 'sawtooth',
    bassWave: 'triangle',
    padWave: 'triangle',
    // prettier-ignore
    lead: [
      62, null, 66, null, 69, null, 74, null,
      null, null, 73, 74, 76, null, null, null,
      74, null, 71, null, 69, null, 66, null,
      67, null, 69, null, 74, null, null, null,
    ],
    // prettier-ignore
    bass: [
      38, null, 45, null, 38, null, 45, null,
      43, null, 50, null, 45, null, 52, null,
      38, null, 45, null, 43, null, 50, null,
      45, null, 52, null, 38, null, null, null,
    ],
    // prettier-ignore
    harmony: [
      57, null, 62, null, 66, null, null, null,
      59, null, 62, null, 64, null, null, null,
      62, null, 67, null, 66, null, null, null,
      64, null, 61, null, 62, null, null, null,
    ],
    // prettier-ignore
    drums: [
      'K', null, 'H', null, 'S', null, 'H', 'S',
      'K', null, 'H', null, 'S', 'S', 'H', null,
      'K', null, 'H', null, 'S', null, 'H', null,
      'K', 'K', 'S', null, 'B', null, null, null,
    ],
  },
};

/**
 * Web Audio procedural sound & music engine for Ailes de la Liberté.
 */
export class SoundEngine implements AudioCallbacks {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private volume = 0.65;
  private muted = false;
  private currentTrack: MusicTrack = 'none';
  private stepIndex = 0;
  private stepTimer = 0;

  /**
   * Lazily creates and unlocks the Web Audio context. Safe in Node/restricted environments.
   */
  public unlock(): void {
    try {
      const ctx = this.ensureContext();
      if (ctx) {
        this.safeResume(ctx);
      }
    } catch {
      // Ignore in non-audio or restricted environments
    }
  }

  public setVolume(vol: number): void {
    const clamped = Number.isFinite(vol) ? Math.max(0, Math.min(1, vol)) : 0.65;
    this.volume = clamped;
    this.syncMasterGain();
  }

  public setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    this.syncMasterGain();
  }

  public getVolume(): number {
    return this.volume;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicTrack(track: MusicTrack): void {
    if (this.currentTrack === track) return;
    this.currentTrack = track;
    this.stepIndex = 0;
    this.stepTimer = 0;
  }

  public update(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) {
      return;
    }
    if (this.currentTrack === 'none' || this.muted || this.volume <= 0.001) {
      return;
    }
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') {
      return;
    }
    const pattern = MUSIC_PATTERNS[this.currentTrack];
    if (!pattern) return;

    const clampedDt = Math.max(0, Math.min(0.1, dt));
    const stepDuration = 60 / pattern.bpm / 4;
    if (!Number.isFinite(this.stepTimer)) {
      this.stepTimer = 0;
    }
    this.stepTimer += clampedDt;

    let safety = 0;
    while (this.stepTimer >= stepDuration && safety < 4) {
      this.stepTimer -= stepDuration;
      this.triggerMusicStep(pattern, this.stepIndex, this.currentTrack);
      this.stepIndex = (this.stepIndex + 1) % pattern.steps;
      safety++;
    }
  }

  public playGrappleFire(): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, this.sfxGain!, {
      type: 'triangle',
      freqStart: 1120,
      freqEnd: 430,
      duration: 0.075,
      gain: 0.22,
      startTime: now,
    });
    this.playNoise(ctx, this.sfxGain!, {
      filterType: 'bandpass',
      freqStart: 2800,
      freqEnd: 1700,
      q: 2.2,
      duration: 0.085,
      gain: 0.24,
      startTime: now,
    });
  }

  public playGrappleLatch(): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, this.sfxGain!, {
      type: 'triangle',
      freqStart: 1480,
      freqEnd: 1440,
      duration: 0.06,
      gain: 0.22,
      startTime: now,
    });
    this.playTone(ctx, this.sfxGain!, {
      type: 'sine',
      freqStart: 2210,
      freqEnd: 2150,
      duration: 0.07,
      gain: 0.14,
      startTime: now + 0.01,
    });
    this.playTone(ctx, this.sfxGain!, {
      type: 'sine',
      freqStart: 170,
      freqEnd: 70,
      duration: 0.045,
      gain: 0.2,
      startTime: now,
    });
  }

  public playGasBoost(): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playNoise(ctx, this.sfxGain!, {
      filterType: 'bandpass',
      freqStart: 2000,
      freqEnd: 720,
      q: 1.3,
      duration: 0.22,
      gain: 0.34,
      startTime: now,
    });
    this.playTone(ctx, this.sfxGain!, {
      type: 'sine',
      freqStart: 145,
      freqEnd: 55,
      duration: 0.16,
      gain: 0.18,
      startTime: now,
    });
  }

  public playSlash(isSpin = false): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (isSpin) {
      this.playNoise(ctx, this.sfxGain!, {
        filterType: 'highpass',
        freqStart: 3600,
        freqEnd: 850,
        q: 1.0,
        duration: 0.21,
        gain: 0.36,
        startTime: now,
      });
      this.playTone(ctx, this.sfxGain!, {
        type: 'sawtooth',
        freqStart: 920,
        freqEnd: 240,
        duration: 0.16,
        gain: 0.18,
        startTime: now,
        filterFreq: 2400,
      });
      this.playTone(ctx, this.sfxGain!, {
        type: 'sawtooth',
        freqStart: 1180,
        freqEnd: 310,
        duration: 0.14,
        gain: 0.14,
        startTime: now + 0.055,
        filterFreq: 2600,
      });
    } else {
      this.playNoise(ctx, this.sfxGain!, {
        filterType: 'highpass',
        freqStart: 3200,
        freqEnd: 950,
        q: 1.1,
        duration: 0.12,
        gain: 0.3,
        startTime: now,
      });
      this.playTone(ctx, this.sfxGain!, {
        type: 'sawtooth',
        freqStart: 760,
        freqEnd: 250,
        duration: 0.09,
        gain: 0.15,
        startTime: now,
        filterFreq: 2100,
      });
    }
  }

  public playFleshSlice(heavy = false): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Sharp metallic steel blade sweep
    this.playTone(ctx, this.sfxGain!, {
      type: 'sawtooth',
      freqStart: heavy ? 2550 : 2100,
      freqEnd: heavy ? 540 : 720,
      duration: heavy ? 0.16 : 0.11,
      gain: heavy ? 0.16 : 0.13,
      startTime: now,
      filterFreq: 3200,
    });
    this.playTone(ctx, this.sfxGain!, {
      type: 'triangle',
      freqStart: heavy ? 1480 : 1280,
      freqEnd: heavy ? 320 : 480,
      duration: heavy ? 0.14 : 0.095,
      gain: heavy ? 0.15 : 0.12,
      startTime: now + 0.006,
    });

    // Wet tearing flesh noise burst
    this.playNoise(ctx, this.sfxGain!, {
      filterType: 'bandpass',
      freqStart: heavy ? 2400 : 2050,
      freqEnd: heavy ? 340 : 520,
      q: 1.5,
      duration: heavy ? 0.22 : 0.14,
      gain: heavy ? 0.38 : 0.28,
      startTime: now,
    });

    if (heavy) {
      // Heavy severed-muscle impact & arterial splatter tail
      this.playTone(ctx, this.sfxGain!, {
        type: 'sine',
        freqStart: 165,
        freqEnd: 42,
        duration: 0.19,
        gain: 0.34,
        startTime: now,
      });
      this.playNoise(ctx, this.sfxGain!, {
        filterType: 'bandpass',
        freqStart: 1450,
        freqEnd: 320,
        q: 1.2,
        duration: 0.17,
        gain: 0.26,
        startTime: now + 0.045,
      });
    }
  }

  public playHitCrit(): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, this.sfxGain!, {
      type: 'sine',
      freqStart: 195,
      freqEnd: 42,
      duration: 0.19,
      gain: 0.42,
      startTime: now,
    });
    this.playTone(ctx, this.sfxGain!, {
      type: 'sawtooth',
      freqStart: 340,
      freqEnd: 95,
      duration: 0.14,
      gain: 0.24,
      startTime: now,
      filterFreq: 1400,
    });
    this.playTone(ctx, this.sfxGain!, {
      type: 'triangle',
      freqStart: 1320,
      freqEnd: 1180,
      duration: 0.13,
      gain: 0.18,
      startTime: now + 0.01,
    });
    this.playNoise(ctx, this.sfxGain!, {
      filterType: 'bandpass',
      freqStart: 1900,
      freqEnd: 600,
      q: 0.9,
      duration: 0.14,
      gain: 0.32,
      startTime: now,
    });
  }

  public playHitNormal(): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, this.sfxGain!, {
      type: 'triangle',
      freqStart: 150,
      freqEnd: 55,
      duration: 0.11,
      gain: 0.28,
      startTime: now,
    });
    this.playNoise(ctx, this.sfxGain!, {
      filterType: 'bandpass',
      freqStart: 1300,
      freqEnd: 520,
      q: 1.0,
      duration: 0.08,
      gain: 0.22,
      startTime: now,
    });
  }

  public playDeflect(): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const partials = [1180, 1790, 2540];
    for (let i = 0; i < partials.length; i++) {
      this.playTone(ctx, this.sfxGain!, {
        type: i === 0 ? 'triangle' : 'sine',
        freqStart: partials[i],
        freqEnd: partials[i] * 0.96,
        duration: 0.22 - i * 0.04,
        gain: 0.2 - i * 0.045,
        startTime: now,
      });
    }
    this.playNoise(ctx, this.sfxGain!, {
      filterType: 'highpass',
      freqStart: 3400,
      freqEnd: 2400,
      q: 1.5,
      duration: 0.05,
      gain: 0.18,
      startTime: now,
    });
  }

  public playBladeBreak(): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playNoise(ctx, this.sfxGain!, {
      filterType: 'highpass',
      freqStart: 3600,
      freqEnd: 1800,
      q: 1.2,
      duration: 0.1,
      gain: 0.34,
      startTime: now,
    });
    this.playTone(ctx, this.sfxGain!, {
      type: 'square',
      freqStart: 1860,
      freqEnd: 510,
      duration: 0.16,
      gain: 0.18,
      startTime: now,
      filterFreq: 3200,
    });
    this.playTone(ctx, this.sfxGain!, {
      type: 'square',
      freqStart: 1340,
      freqEnd: 310,
      duration: 0.14,
      gain: 0.15,
      startTime: now + 0.03,
      filterFreq: 2600,
    });
  }

  public playReload(): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, this.sfxGain!, {
      type: 'triangle',
      freqStart: 660,
      freqEnd: 940,
      duration: 0.055,
      gain: 0.18,
      startTime: now,
    });
    this.playTone(ctx, this.sfxGain!, {
      type: 'triangle',
      freqStart: 1180,
      freqEnd: 1320,
      duration: 0.075,
      gain: 0.22,
      startTime: now + 0.075,
    });
  }

  public playTitanStep(heavy = false): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, this.sfxGain!, {
      type: 'sine',
      freqStart: heavy ? 74 : 94,
      freqEnd: heavy ? 24 : 32,
      duration: heavy ? 0.34 : 0.22,
      gain: heavy ? 0.44 : 0.3,
      startTime: now,
    });
    this.playNoise(ctx, this.sfxGain!, {
      filterType: 'lowpass',
      freqStart: heavy ? 260 : 320,
      freqEnd: 75,
      q: 0.8,
      duration: heavy ? 0.28 : 0.18,
      gain: heavy ? 0.32 : 0.2,
      startTime: now,
    });
  }

  public playTitanRoar(isBoss = false): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = isBoss ? 0.85 : 0.55;
    const baseStart = isBoss ? 92 : 118;
    const baseEnd = isBoss ? 52 : 68;
    this.playTone(ctx, this.sfxGain!, {
      type: 'sawtooth',
      freqStart: baseStart,
      freqEnd: baseEnd,
      duration: dur,
      gain: isBoss ? 0.28 : 0.22,
      startTime: now,
      filterFreq: isBoss ? 920 : 840,
    });
    this.playTone(ctx, this.sfxGain!, {
      type: 'sawtooth',
      freqStart: baseStart + 5,
      freqEnd: baseEnd + 3,
      duration: dur,
      gain: isBoss ? 0.24 : 0.18,
      startTime: now,
      filterFreq: isBoss ? 860 : 780,
    });
    this.playNoise(ctx, this.sfxGain!, {
      filterType: 'bandpass',
      freqStart: 620,
      freqEnd: 280,
      q: 1.5,
      duration: dur * 0.9,
      gain: isBoss ? 0.26 : 0.2,
      startTime: now + 0.03,
    });
  }

  public playTitanDeath(): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, this.sfxGain!, {
      type: 'sine',
      freqStart: 115,
      freqEnd: 26,
      duration: 0.45,
      gain: 0.42,
      startTime: now,
    });
    this.playTone(ctx, this.sfxGain!, {
      type: 'sawtooth',
      freqStart: 185,
      freqEnd: 58,
      duration: 0.42,
      gain: 0.2,
      startTime: now + 0.02,
      filterFreq: 520,
    });
    this.playNoise(ctx, this.sfxGain!, {
      filterType: 'bandpass',
      freqStart: 1500,
      freqEnd: 520,
      q: 0.9,
      duration: 0.72,
      gain: 0.34,
      startTime: now + 0.06,
    });
  }

  public playDevourCrunch(): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Visceral jaw snap + bone crack
    this.playTone(ctx, this.sfxGain!, {
      type: 'triangle',
      freqStart: 540,
      freqEnd: 88,
      duration: 0.1,
      gain: 0.3,
      startTime: now,
    });
    this.playNoise(ctx, this.sfxGain!, {
      filterType: 'highpass',
      freqStart: 2900,
      freqEnd: 780,
      q: 1.3,
      duration: 0.08,
      gain: 0.34,
      startTime: now,
    });

    // Heavy sub-bass crunch & wet tearing rumble
    this.playTone(ctx, this.sfxGain!, {
      type: 'sine',
      freqStart: 128,
      freqEnd: 24,
      duration: 0.44,
      gain: 0.48,
      startTime: now,
    });
    this.playNoise(ctx, this.sfxGain!, {
      filterType: 'bandpass',
      freqStart: 1350,
      freqEnd: 170,
      q: 0.85,
      duration: 0.38,
      gain: 0.4,
      startTime: now + 0.015,
    });

    // Staggered second bite crunch
    this.playTone(ctx, this.sfxGain!, {
      type: 'sawtooth',
      freqStart: 175,
      freqEnd: 44,
      duration: 0.24,
      gain: 0.22,
      startTime: now + 0.11,
      filterFreq: 620,
    });
    this.playNoise(ctx, this.sfxGain!, {
      filterType: 'lowpass',
      freqStart: 950,
      freqEnd: 140,
      q: 0.9,
      duration: 0.32,
      gain: 0.3,
      startTime: now + 0.11,
    });
  }

  public playHeartbeat(): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // First low thump ("lub")
    this.playTone(ctx, this.sfxGain!, {
      type: 'sine',
      freqStart: 76,
      freqEnd: 34,
      duration: 0.12,
      gain: 0.36,
      startTime: now,
      attack: 0.01,
    });
    this.playNoise(ctx, this.sfxGain!, {
      filterType: 'lowpass',
      freqStart: 190,
      freqEnd: 60,
      q: 0.8,
      duration: 0.09,
      gain: 0.16,
      startTime: now,
    });

    // Second tighter thump ("dub")
    this.playTone(ctx, this.sfxGain!, {
      type: 'sine',
      freqStart: 88,
      freqEnd: 38,
      duration: 0.11,
      gain: 0.3,
      startTime: now + 0.16,
      attack: 0.008,
    });
    this.playNoise(ctx, this.sfxGain!, {
      filterType: 'lowpass',
      freqStart: 220,
      freqEnd: 70,
      q: 0.8,
      duration: 0.08,
      gain: 0.13,
      startTime: now + 0.16,
    });
  }

  public playThunderSpearLaunch(): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, this.sfxGain!, {
      type: 'sawtooth',
      freqStart: 320,
      freqEnd: 880,
      duration: 0.2,
      gain: 0.2,
      startTime: now,
      filterFreq: 2200,
    });
    this.playNoise(ctx, this.sfxGain!, {
      filterType: 'bandpass',
      freqStart: 1200,
      freqEnd: 2800,
      q: 1.2,
      duration: 0.26,
      gain: 0.32,
      startTime: now,
    });
  }

  public playThunderSpearExplode(): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, this.sfxGain!, {
      type: 'sine',
      freqStart: 155,
      freqEnd: 22,
      duration: 0.54,
      gain: 0.5,
      startTime: now,
    });
    this.playTone(ctx, this.sfxGain!, {
      type: 'square',
      freqStart: 240,
      freqEnd: 42,
      duration: 0.32,
      gain: 0.22,
      startTime: now,
      filterFreq: 480,
    });
    this.playNoise(ctx, this.sfxGain!, {
      filterType: 'lowpass',
      freqStart: 2200,
      freqEnd: 130,
      q: 0.7,
      duration: 0.58,
      gain: 0.45,
      startTime: now,
    });
  }

  public playPlayerHurt(): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, this.sfxGain!, {
      type: 'sawtooth',
      freqStart: 220,
      freqEnd: 65,
      duration: 0.18,
      gain: 0.3,
      startTime: now,
      filterFreq: 900,
    });
    this.playNoise(ctx, this.sfxGain!, {
      filterType: 'lowpass',
      freqStart: 1200,
      freqEnd: 260,
      q: 0.9,
      duration: 0.12,
      gain: 0.28,
      startTime: now,
    });
  }

  public playTransform(): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Electric lightning crackle bursts
    for (let i = 0; i < 3; i++) {
      this.playNoise(ctx, this.sfxGain!, {
        filterType: 'highpass',
        freqStart: 2400 + i * 500,
        freqEnd: 900,
        q: 1.4,
        duration: 0.08,
        gain: 0.34,
        startTime: now + i * 0.055,
      });
    }
    // Thunder impact boom
    this.playTone(ctx, this.sfxGain!, {
      type: 'sine',
      freqStart: 210,
      freqEnd: 28,
      duration: 0.78,
      gain: 0.48,
      startTime: now + 0.04,
    });
    // Brassy harmonic surge
    const chord = [110, 165, 220];
    for (const freq of chord) {
      this.playTone(ctx, this.sfxGain!, {
        type: 'sawtooth',
        freqStart: freq,
        freqEnd: freq * 1.02,
        duration: 0.62,
        gain: 0.13,
        startTime: now + 0.08,
        filterFreq: 1300,
      });
    }
  }

  public playUiSelect(): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, this.sfxGain!, {
      type: 'triangle',
      freqStart: 740,
      freqEnd: 880,
      duration: 0.045,
      gain: 0.14,
      startTime: now,
    });
  }

  public playUiConfirm(): void {
    const ctx = this.prepareSfx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, this.sfxGain!, {
      type: 'triangle',
      freqStart: 523.25,
      freqEnd: 523.25,
      duration: 0.06,
      gain: 0.18,
      startTime: now,
    });
    this.playTone(ctx, this.sfxGain!, {
      type: 'triangle',
      freqStart: 783.99,
      freqEnd: 783.99,
      duration: 0.12,
      gain: 0.2,
      startTime: now + 0.055,
    });
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof globalThis === 'undefined') return null;

    const g = globalThis as unknown as {
      AudioContext?: new () => AudioContext;
      webkitAudioContext?: new () => AudioContext;
    };
    const AudioCtor = g.AudioContext ?? g.webkitAudioContext;
    if (typeof AudioCtor !== 'function') {
      return null;
    }

    try {
      const ctx = new AudioCtor();
      this.ctx = ctx;

      const master = ctx.createGain();
      const sfx = ctx.createGain();
      const music = ctx.createGain();

      sfx.gain.value = 0.88;
      music.gain.value = 0.32;

      sfx.connect(master);
      music.connect(master);

      if (typeof ctx.createDynamicsCompressor === 'function') {
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -12;
        compressor.knee.value = 18;
        compressor.ratio.value = 6;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.18;
        master.connect(compressor);
        compressor.connect(ctx.destination);
      } else {
        master.connect(ctx.destination);
      }

      this.masterGain = master;
      this.sfxGain = sfx;
      this.musicGain = music;
      this.noiseBuffer = this.createNoiseBuffer(ctx);
      this.syncMasterGain();
      return ctx;
    } catch {
      this.ctx = null;
      return null;
    }
  }

  private safeResume(ctx: AudioContext): void {
    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        const res = ctx.resume();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // Ignore resume errors in restricted/mock environments
    }
  }

  private prepareSfx(): AudioContext | null {
    if (this.muted || this.volume <= 0.001) return null;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return null;
    this.safeResume(ctx);
    return ctx;
  }

  private syncMasterGain(): void {
    if (!this.masterGain || !this.ctx) return;
    const target = this.muted ? 0 : this.volume * 0.78;
    try {
      this.masterGain.gain.setValueAtTime(target, this.ctx.currentTime);
    } catch {
      try {
        this.masterGain.gain.value = target;
      } catch {
        // Ignore gain assignment errors in restricted/mock environments
      }
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
    if (typeof ctx.createBuffer !== 'function') return null;
    const length = Math.max(1, Math.floor(ctx.sampleRate * 1.5));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private triggerMusicStep(
    pattern: TrackPattern,
    step: number,
    track: Exclude<MusicTrack, 'none'>
  ): void {
    const ctx = this.ctx;
    const dest = this.musicGain;
    if (!ctx || !dest) return;

    const now = ctx.currentTime + 0.005;
    const stepDur = 60 / pattern.bpm / 4;

    const leadMidi = pattern.lead[step];
    if (leadMidi !== null && leadMidi !== undefined) {
      this.playTone(ctx, dest, {
        type: pattern.leadWave,
        freqStart: midiToFreq(leadMidi),
        freqEnd: midiToFreq(leadMidi),
        duration: stepDur * 1.75,
        gain: 0.155,
        startTime: now,
        filterFreq: 2400,
      });
    }

    const bassMidi = pattern.bass[step];
    if (bassMidi !== null && bassMidi !== undefined) {
      this.playTone(ctx, dest, {
        type: pattern.bassWave,
        freqStart: midiToFreq(bassMidi),
        freqEnd: midiToFreq(bassMidi),
        duration: stepDur * 1.25,
        gain: 0.22,
        startTime: now,
        filterFreq: 680,
      });

      // Subtle warmer sub-bass / orchestral timpani foundation on title & boss (plus downbeat pulse on shiganshina)
      if (track === 'title' || track === 'boss') {
        const subFreq = Math.max(30, midiToFreq(bassMidi - 12));
        this.playTone(ctx, dest, {
          type: 'sine',
          freqStart: subFreq,
          freqEnd: subFreq,
          duration: stepDur * (step % 4 === 0 ? 1.8 : 1.1),
          gain: step % 4 === 0 ? 0.14 : 0.08,
          startTime: now,
          filterFreq: 240,
          attack: 0.012,
        });
        if (track === 'title' && step % 8 === 0) {
          this.playTone(ctx, dest, {
            type: 'triangle',
            freqStart: midiToFreq(bassMidi + 19),
            freqEnd: midiToFreq(bassMidi + 19),
            duration: stepDur * 2.6,
            gain: 0.048,
            startTime: now,
            filterFreq: 760,
            attack: 0.015,
          });
        }
      } else if (track === 'shiganshina' && step % 8 === 0) {
        this.playTone(ctx, dest, {
          type: 'sine',
          freqStart: Math.max(32, midiToFreq(bassMidi)),
          freqEnd: Math.max(32, midiToFreq(bassMidi)),
          duration: stepDur * 1.6,
          gain: 0.095,
          startTime: now,
          filterFreq: 220,
          attack: 0.01,
        });
      }
    }

    const harmMidi = pattern.harmony[step];
    if (harmMidi !== null && harmMidi !== undefined) {
      this.playTone(ctx, dest, {
        type: pattern.padWave,
        freqStart: midiToFreq(harmMidi),
        freqEnd: midiToFreq(harmMidi),
        duration: stepDur * 3.1,
        gain: 0.095,
        startTime: now,
        filterFreq: 1350,
        attack: 0.014,
      });

      // Clean polyphonic fifth/octave string shimmer for orchestral depth
      if (track === 'title' || track === 'boss' || track === 'victory') {
        this.playTone(ctx, dest, {
          type: track === 'boss' ? 'sine' : 'triangle',
          freqStart: midiToFreq(harmMidi + 7),
          freqEnd: midiToFreq(harmMidi + 7),
          duration: stepDur * 2.8,
          gain: 0.045,
          startTime: now,
          filterFreq: 1050,
          attack: 0.018,
        });
      } else if (track === 'forest' && step % 8 === 0) {
        this.playTone(ctx, dest, {
          type: 'sine',
          freqStart: midiToFreq(harmMidi + 12),
          freqEnd: midiToFreq(harmMidi + 12),
          duration: stepDur * 3.4,
          gain: 0.04,
          startTime: now,
          filterFreq: 1200,
          attack: 0.02,
        });
      }
    }

    const drum = pattern.drums[step];
    if (drum === 'K') {
      this.playTone(ctx, dest, {
        type: 'sine',
        freqStart: 120,
        freqEnd: 38,
        duration: 0.11,
        gain: 0.27,
        startTime: now,
      });
    } else if (drum === 'B') {
      this.playTone(ctx, dest, {
        type: 'sine',
        freqStart: 95,
        freqEnd: 30,
        duration: 0.18,
        gain: 0.32,
        startTime: now,
      });
      this.playTone(ctx, dest, {
        type: 'triangle',
        freqStart: 82,
        freqEnd: 34,
        duration: 0.24,
        gain: 0.15,
        startTime: now,
        filterFreq: 260,
      });
      this.playNoise(ctx, dest, {
        filterType: 'lowpass',
        freqStart: 700,
        freqEnd: 160,
        q: 0.8,
        duration: 0.16,
        gain: 0.15,
        startTime: now,
      });
    } else if (drum === 'S') {
      this.playNoise(ctx, dest, {
        filterType: 'bandpass',
        freqStart: 1850,
        freqEnd: 950,
        q: 1.0,
        duration: 0.085,
        gain: 0.16,
        startTime: now,
      });
      this.playTone(ctx, dest, {
        type: 'triangle',
        freqStart: 210,
        freqEnd: 110,
        duration: 0.05,
        gain: 0.11,
        startTime: now,
      });
    } else if (drum === 'H') {
      this.playNoise(ctx, dest, {
        filterType: 'highpass',
        freqStart: 5600,
        freqEnd: 4800,
        q: 1.0,
        duration: 0.032,
        gain: 0.075,
        startTime: now,
      });
    }
  }

  private attachDisconnectOnEnd(
    source: { onended: AudioScheduledSourceNode['onended'] },
    nodes: Array<{ disconnect?: () => void } | null>
  ): void {
    try {
      source.onended = () => {
        for (const node of nodes) {
          if (!node || typeof node.disconnect !== 'function') continue;
          try {
            node.disconnect();
          } catch {
            // Ignore disconnect errors
          }
        }
      };
    } catch {
      // Ignore if mock source does not support onended
    }
  }

  private playTone(
    ctx: AudioContext,
    dest: AudioNode,
    opts: {
      type: OscillatorType;
      freqStart: number;
      freqEnd: number;
      duration: number;
      gain: number;
      startTime: number;
      filterFreq?: number;
      attack?: number;
    }
  ): void {
    try {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      const dur = Math.max(0.015, opts.duration);
      const t0 = Math.max(ctx.currentTime, opts.startTime);
      const t1 = t0 + dur;

      osc.type = opts.type;
      osc.frequency.setValueAtTime(Math.max(20, opts.freqStart), t0);
      if (Math.abs(opts.freqEnd - opts.freqStart) > 0.5) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(20, opts.freqEnd),
          t1
        );
      }

      const peak = Math.max(MIN_GAIN, opts.gain);
      const attackDur = Math.min(opts.attack ?? 0.008, dur * 0.25);
      gainNode.gain.setValueAtTime(MIN_GAIN, t0);
      gainNode.gain.linearRampToValueAtTime(peak, t0 + attackDur);
      gainNode.gain.exponentialRampToValueAtTime(MIN_GAIN, t1);

      let filter: BiquadFilterNode | null = null;
      if (opts.filterFreq && typeof ctx.createBiquadFilter === 'function') {
        filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(opts.filterFreq, t0);
        osc.connect(filter);
        filter.connect(gainNode);
      } else {
        osc.connect(gainNode);
      }

      gainNode.connect(dest);
      this.attachDisconnectOnEnd(osc, [osc, filter, gainNode]);
      osc.start(t0);
      osc.stop(t1 + 0.015);
    } catch {
      // Ignore audio scheduling errors in restricted contexts
    }
  }

  private playNoise(
    ctx: AudioContext,
    dest: AudioNode,
    opts: {
      filterType: BiquadFilterType;
      freqStart: number;
      freqEnd: number;
      q: number;
      duration: number;
      gain: number;
      startTime: number;
    }
  ): void {
    if (!this.noiseBuffer) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const gainNode = ctx.createGain();
      const dur = Math.max(0.015, opts.duration);
      const t0 = Math.max(ctx.currentTime, opts.startTime);
      const t1 = t0 + dur;

      const peak = Math.max(MIN_GAIN, opts.gain);
      gainNode.gain.setValueAtTime(MIN_GAIN, t0);
      gainNode.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.006, dur * 0.2));
      gainNode.gain.exponentialRampToValueAtTime(MIN_GAIN, t1);

      let filter: BiquadFilterNode | null = null;
      if (typeof ctx.createBiquadFilter === 'function') {
        filter = ctx.createBiquadFilter();
        filter.type = opts.filterType;
        filter.Q.setValueAtTime(opts.q, t0);
        filter.frequency.setValueAtTime(Math.max(30, opts.freqStart), t0);
        if (Math.abs(opts.freqEnd - opts.freqStart) > 1) {
          filter.frequency.exponentialRampToValueAtTime(
            Math.max(30, opts.freqEnd),
            t1
          );
        }
        src.connect(filter);
        filter.connect(gainNode);
      } else {
        src.connect(gainNode);
      }

      gainNode.connect(dest);
      this.attachDisconnectOnEnd(src, [src, filter, gainNode]);
      src.start(t0);
      src.stop(t1 + 0.015);
    } catch {
      // Ignore audio scheduling errors in restricted contexts
    }
  }
}

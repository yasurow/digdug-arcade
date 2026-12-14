import type { AudioFrameState, SoundEvent } from '../types';
import {
  BGM_ESCAPE_BPM,
  BGM_NORMAL_BPM,
  BONUS_ARPEGGIO_FREQS,
  MISS_END_FREQ,
  MISS_START_FREQ,
  PUMP_INFLATE_FREQS,
  START_JINGLE_STEPS,
  START_JINGLE_TOTAL_DURATION,
  WALK_BGM_STEPS,
} from './melodies';

export const MASTER_VOLUME = 0.28;

export interface AudioParamHandle {
  value: number;
  setValueAtTime(value: number, startTime: number): void;
  linearRampToValueAtTime(value: number, endTime: number): void;
  exponentialRampToValueAtTime(value: number, endTime: number): void;
  cancelScheduledValues(startTime: number): void;
}

export interface AudioNodeHandle {
  connect(destination: AudioNodeHandle): void;
  connectParam(destination: AudioParamHandle): void;
  disconnect(): void;
}

export interface GainNodeHandle extends AudioNodeHandle {
  readonly gain: AudioParamHandle;
}

export interface OscillatorNodeHandle extends AudioNodeHandle {
  type: OscillatorType;
  readonly frequency: AudioParamHandle;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface BiquadFilterNodeHandle extends AudioNodeHandle {
  type: BiquadFilterType;
  readonly frequency: AudioParamHandle;
  readonly Q: AudioParamHandle;
}

export interface AudioBufferHandle {
  readonly length: number;
  getChannelData(channel: number): Float32Array;
}

export interface BufferSourceNodeHandle extends AudioNodeHandle {
  setBuffer(buffer: AudioBufferHandle): void;
  loop: boolean;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface AudioBackend {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly state: AudioContextState;
  readonly destination: AudioNodeHandle;
  resume(): Promise<void>;
  createOscillator(): OscillatorNodeHandle;
  createGain(): GainNodeHandle;
  createBiquadFilter(): BiquadFilterNodeHandle;
  createBuffer(channels: number, length: number, sampleRate: number): AudioBufferHandle;
  createBufferSource(): BufferSourceNodeHandle;
}

export type AudioBackendFactory = () => AudioBackend | null;

interface WrappedNode extends AudioNodeHandle {
  readonly raw: AudioNode;
}

interface WrappedParam extends AudioParamHandle {
  readonly raw: AudioParam;
}

interface WrappedBuffer extends AudioBufferHandle {
  readonly raw: AudioBuffer;
}

function wrapAudioParam(param: AudioParam): WrappedParam {
  return {
    raw: param,
    get value(): number {
      return param.value;
    },
    set value(v: number) {
      param.value = v;
    },
    setValueAtTime(v: number, t: number): void {
      param.setValueAtTime(v, t);
    },
    linearRampToValueAtTime(v: number, t: number): void {
      param.linearRampToValueAtTime(v, t);
    },
    exponentialRampToValueAtTime(v: number, t: number): void {
      param.exponentialRampToValueAtTime(v, t);
    },
    cancelScheduledValues(t: number): void {
      param.cancelScheduledValues(t);
    },
  };
}

function connectWrapped(source: AudioNode, destination: AudioNodeHandle): void {
  const maybeWrapped = destination as Partial<WrappedNode>;
  if (maybeWrapped.raw) {
    source.connect(maybeWrapped.raw);
  }
}

function connectWrappedParam(source: AudioNode, destination: AudioParamHandle): void {
  const maybeWrapped = destination as Partial<WrappedParam>;
  if (maybeWrapped.raw) {
    source.connect(maybeWrapped.raw);
  }
}

export function createBrowserAudioBackend(): AudioBackend | null {
  if (typeof window === 'undefined' || typeof window.AudioContext !== 'function') {
    return null;
  }

  const ctx = new window.AudioContext();
  const destination: WrappedNode = {
    raw: ctx.destination,
    connect(dest: AudioNodeHandle): void {
      connectWrapped(ctx.destination, dest);
    },
    connectParam(dest: AudioParamHandle): void {
      connectWrappedParam(ctx.destination, dest);
    },
    disconnect(): void {
      ctx.destination.disconnect();
    },
  };

  return {
    get currentTime(): number {
      return ctx.currentTime;
    },
    get sampleRate(): number {
      return ctx.sampleRate;
    },
    get state(): AudioContextState {
      return ctx.state;
    },
    destination,
    resume(): Promise<void> {
      return ctx.resume();
    },
    createGain(): GainNodeHandle {
      const node = ctx.createGain();
      const gain = wrapAudioParam(node.gain);
      const wrapped: GainNodeHandle & WrappedNode = {
        raw: node,
        gain,
        connect(dest: AudioNodeHandle): void {
          connectWrapped(node, dest);
        },
        connectParam(dest: AudioParamHandle): void {
          connectWrappedParam(node, dest);
        },
        disconnect(): void {
          node.disconnect();
        },
      };
      return wrapped;
    },
    createOscillator(): OscillatorNodeHandle {
      const node = ctx.createOscillator();
      const frequency = wrapAudioParam(node.frequency);
      const wrapped: OscillatorNodeHandle & WrappedNode = {
        raw: node,
        get type(): OscillatorType {
          return node.type;
        },
        set type(t: OscillatorType) {
          node.type = t;
        },
        frequency,
        connect(dest: AudioNodeHandle): void {
          connectWrapped(node, dest);
        },
        connectParam(dest: AudioParamHandle): void {
          connectWrappedParam(node, dest);
        },
        disconnect(): void {
          node.disconnect();
        },
        start(when?: number): void {
          node.start(when);
        },
        stop(when?: number): void {
          node.stop(when);
        },
      };
      return wrapped;
    },
    createBiquadFilter(): BiquadFilterNodeHandle {
      const node = ctx.createBiquadFilter();
      const frequency = wrapAudioParam(node.frequency);
      const Q = wrapAudioParam(node.Q);
      const wrapped: BiquadFilterNodeHandle & WrappedNode = {
        raw: node,
        get type(): BiquadFilterType {
          return node.type;
        },
        set type(t: BiquadFilterType) {
          node.type = t;
        },
        frequency,
        Q,
        connect(dest: AudioNodeHandle): void {
          connectWrapped(node, dest);
        },
        connectParam(dest: AudioParamHandle): void {
          connectWrappedParam(node, dest);
        },
        disconnect(): void {
          node.disconnect();
        },
      };
      return wrapped;
    },
    createBuffer(channels: number, length: number, sampleRate: number): AudioBufferHandle {
      const buf = ctx.createBuffer(channels, length, sampleRate);
      const wrapped: WrappedBuffer = {
        raw: buf,
        length: buf.length,
        getChannelData(ch: number): Float32Array {
          return buf.getChannelData(ch);
        },
      };
      return wrapped;
    },
    createBufferSource(): BufferSourceNodeHandle {
      const node = ctx.createBufferSource();
      const wrapped: BufferSourceNodeHandle & WrappedNode = {
        raw: node,
        setBuffer(buffer: AudioBufferHandle): void {
          const wb = buffer as Partial<WrappedBuffer>;
          if (wb.raw) {
            node.buffer = wb.raw;
          }
        },
        get loop(): boolean {
          return node.loop;
        },
        set loop(v: boolean) {
          node.loop = v;
        },
        connect(dest: AudioNodeHandle): void {
          connectWrapped(node, dest);
        },
        connectParam(dest: AudioParamHandle): void {
          connectWrappedParam(node, dest);
        },
        disconnect(): void {
          node.disconnect();
        },
        start(when?: number): void {
          node.start(when);
        },
        stop(when?: number): void {
          node.stop(when);
        },
      };
      return wrapped;
    },
  };
}

interface ActiveOscLoop {
  readonly osc: OscillatorNodeHandle;
  readonly gain: GainNodeHandle;
  readonly lfo?: OscillatorNodeHandle;
  readonly lfoGain?: GainNodeHandle;
}

interface ActiveNoiseLoop {
  readonly source: BufferSourceNodeHandle;
  readonly filter: BiquadFilterNodeHandle;
  readonly gain: GainNodeHandle;
}

/**
 * Pure Web Audio API 8-bit chiptune synthesizer & walking-synchronized step sequencer.
 * Zero external audio files or third-party libraries.
 */
export class SoundEngine {
  private readonly backendFactory: AudioBackendFactory;
  private ctx: AudioBackend | null = null;
  private masterGain: GainNodeHandle | null = null;
  private bgmGateGain: GainNodeHandle | null = null;
  private noiseBuffer: AudioBufferHandle | null = null;

  private muted = false;

  // Walking-synchronized BGM sequencer state (AC-03)
  private bgmStepIndex = 0;
  private bgmStepElapsed = 0;
  private bgmWalkingActive = false;
  private currentBpm = BGM_NORMAL_BPM;
  private activeBgmOscillators: OscillatorNodeHandle[] = [];

  // Continuous SE loop handles
  private wobbleLoop: ActiveOscLoop | null = null;
  private fallLoop: ActiveOscLoop | null = null;
  private fireLoop: ActiveNoiseLoop | null = null;

  public constructor(backendFactory: AudioBackendFactory = createBrowserAudioBackend) {
    this.backendFactory = backendFactory;
  }

  /**
   * Unlocks/resumes AudioContext on user gesture in compliance with Browser Autoplay Policy.
   */
  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(muted ? 0 : MASTER_VOLUME, now);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public getBgmStepIndex(): number {
    return this.bgmStepIndex;
  }

  public getCurrentBpm(): number {
    return this.currentBpm;
  }

  public isBgmPlaying(): boolean {
    return this.bgmWalkingActive;
  }

  public resetBgm(): void {
    this.silenceBgmImmediately();
    this.bgmStepIndex = 0;
    this.bgmStepElapsed = 0;
    this.bgmWalkingActive = false;
  }

  public stopAllContinuous(): void {
    this.silenceBgmImmediately();
    this.bgmWalkingActive = false;
    this.stopRockWobble();
    this.stopRockFall();
    this.stopFireNoise();
  }

  /**
   * Advances walking-synced BGM step sequencer and continuous state sound effects.
   */
  public update(dt: number, frameState: AudioFrameState, events: readonly SoundEvent[]): void {
    for (const event of events) {
      this.playEvent(event);
    }

    if (dt <= 0) {
      return;
    }

    this.updateWalkingBgm(dt, frameState.isWalking, frameState.isEscapeTempo);
    this.updateContinuousRockWobble(frameState.isRockWobbling);
    this.updateContinuousRockFall(frameState.isRockFalling);
    this.updateContinuousFireBreath(frameState.isFireActive);
  }

  public playEvent(event: SoundEvent): void {
    switch (event.type) {
      case 'START_JINGLE':
        this.playStartJingle();
        break;
      case 'PUMP_SHOOT':
        this.playPumpShoot();
        break;
      case 'PUMP_INFLATE':
        this.playPumpInflate(event.stage);
        break;
      case 'ENEMY_POP':
        this.playEnemyPop();
        break;
      case 'ROCK_LAND':
        this.playRockLand();
        break;
      case 'BONUS_CHIME':
        this.playBonusChime();
        break;
      case 'PLAYER_MISS':
        this.playPlayerMiss();
        break;
    }
  }

  /**
   * 2-voice square-wave start jingle (~2.0s)
   */
  public playStartJingle(): number {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) {
      return START_JINGLE_TOTAL_DURATION;
    }

    let cursor = ctx.currentTime;
    for (const step of START_JINGLE_STEPS) {
      const noteLen = step.duration * 0.88;
      if (step.leadFreq > 0) {
        this.scheduleTone(ctx, 'square', step.leadFreq, cursor, noteLen, 0.22);
      }
      if (step.harmonyFreq > 0) {
        this.scheduleTone(ctx, 'square', step.harmonyFreq, cursor, noteLen, 0.16);
      }
      cursor += step.duration;
    }

    return START_JINGLE_TOTAL_DURATION;
  }

  /**
   * Pump shoot: square wave pitch sweep 800Hz -> 200Hz over 0.05s
   */
  public playPumpShoot(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) {
      return;
    }

    const now = ctx.currentTime;
    const duration = 0.05;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(800, now);
    osc.frequency.exponentialRampToValueAtTime(200, now + duration);

    gain.gain.setValueAtTime(0.28, now);
    gain.gain.linearRampToValueAtTime(0.01, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration);
  }

  /**
   * Pump inflate: stepped ascending square wave (Stage 1: 220Hz, Stage 2: 330Hz, Stage 3: 440Hz)
   */
  public playPumpInflate(stage: 1 | 2 | 3): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) {
      return;
    }

    const baseFreq = PUMP_INFLATE_FREQS[stage];
    const now = ctx.currentTime;
    const duration = 0.085;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.linearRampToValueAtTime(baseFreq * 1.1, now + duration);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.linearRampToValueAtTime(0.01, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration);
  }

  /**
   * Enemy burst (stage 4): white noise + descending square sweep down to 80Hz over 0.3s
   */
  public playEnemyPop(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) {
      return;
    }

    const now = ctx.currentTime;
    const duration = 0.3;

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + duration);
    oscGain.gain.setValueAtTime(0.32, now);
    oscGain.gain.linearRampToValueAtTime(0.005, now + duration);
    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration);

    const noise = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const noiseGain = ctx.createGain();

    noise.setBuffer(this.ensureNoiseBuffer(ctx));
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + duration);

    noiseGain.gain.setValueAtTime(0.38, now);
    noiseGain.gain.linearRampToValueAtTime(0.005, now + duration);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + duration);
  }

  /**
   * Rock landing / shatter: band-pass filtered white noise + 50Hz low square wave
   */
  public playRockLand(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) {
      return;
    }

    const now = ctx.currentTime;
    const duration = 0.22;

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(50, now);
    oscGain.gain.setValueAtTime(0.36, now);
    oscGain.gain.linearRampToValueAtTime(0.005, now + duration);
    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration);

    const noise = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const noiseGain = ctx.createGain();
    noise.setBuffer(this.ensureNoiseBuffer(ctx));
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(240, now);
    filter.Q.setValueAtTime(1.5, now);
    noiseGain.gain.setValueAtTime(0.4, now);
    noiseGain.gain.linearRampToValueAtTime(0.005, now + duration);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + duration);
  }

  /**
   * Extend (1UP) & Vegetable pickup: C6 - E6 - G6 - C7 fast dispersed square arpeggio
   */
  public playBonusChime(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) {
      return;
    }

    const noteDuration = 0.075;
    let cursor = ctx.currentTime;
    for (const freq of BONUS_ARPEGGIO_FREQS) {
      this.scheduleTone(ctx, 'square', freq, cursor, noteDuration * 0.9, 0.26);
      cursor += noteDuration;
    }
  }

  /**
   * Player death / miss: smooth descending square sweep F#5 -> C3
   */
  public playPlayerMiss(): void {
    this.stopAllContinuous();

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) {
      return;
    }

    const now = ctx.currentTime;
    const duration = 0.85;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(MISS_START_FREQ, now);
    osc.frequency.exponentialRampToValueAtTime(MISS_END_FREQ, now + duration);

    gain.gain.setValueAtTime(0.28, now);
    gain.gain.setValueAtTime(0.26, now + duration * 0.75);
    gain.gain.linearRampToValueAtTime(0.005, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration);
  }

  private updateWalkingBgm(dt: number, isWalking: boolean, isEscapeTempo: boolean): void {
    this.currentBpm = isEscapeTempo ? BGM_ESCAPE_BPM : BGM_NORMAL_BPM;
    const stepDuration = 60 / this.currentBpm / 4;

    if (!isWalking) {
      if (this.bgmWalkingActive) {
        this.bgmWalkingActive = false;
        this.bgmStepElapsed = 0;
        this.silenceBgmImmediately();
      }
      return;
    }

    // Resuming from stop: immediately re-sound the preserved stepIndex
    if (!this.bgmWalkingActive) {
      this.bgmWalkingActive = true;
      this.bgmStepElapsed = 0;
      this.openBgmGateAndTriggerStep(this.bgmStepIndex, stepDuration);
    }

    this.bgmStepElapsed += dt;
    while (this.bgmStepElapsed >= stepDuration) {
      this.bgmStepElapsed -= stepDuration;
      this.bgmStepIndex = (this.bgmStepIndex + 1) % WALK_BGM_STEPS.length;
      this.openBgmGateAndTriggerStep(this.bgmStepIndex, stepDuration);
    }
  }

  private openBgmGateAndTriggerStep(stepIndex: number, stepDuration: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.bgmGateGain) {
      return;
    }

    const step = WALK_BGM_STEPS[stepIndex];
    if (!step) {
      return;
    }

    this.stopActiveBgmOscillators();

    const now = ctx.currentTime;
    this.bgmGateGain.gain.cancelScheduledValues(now);
    this.bgmGateGain.gain.setValueAtTime(1.0, now);

    const gateLen = Math.max(0.02, stepDuration * step.gateRatio);

    if (step.leadFreq > 0) {
      const leadOsc = ctx.createOscillator();
      const leadGain = ctx.createGain();
      leadOsc.type = 'square';
      leadOsc.frequency.setValueAtTime(step.leadFreq, now);
      leadGain.gain.setValueAtTime(0.22, now);
      leadGain.gain.linearRampToValueAtTime(0.005, now + gateLen);
      leadOsc.connect(leadGain);
      leadGain.connect(this.bgmGateGain);
      leadOsc.start(now);
      leadOsc.stop(now + gateLen);
      this.activeBgmOscillators.push(leadOsc);
    }

    if (step.bassFreq > 0) {
      const bassOsc = ctx.createOscillator();
      const bassGain = ctx.createGain();
      bassOsc.type = 'triangle';
      bassOsc.frequency.setValueAtTime(step.bassFreq, now);
      bassGain.gain.setValueAtTime(0.28, now);
      bassGain.gain.linearRampToValueAtTime(0.01, now + gateLen);
      bassOsc.connect(bassGain);
      bassGain.connect(this.bgmGateGain);
      bassOsc.start(now);
      bassOsc.stop(now + gateLen);
      this.activeBgmOscillators.push(bassOsc);
    }
  }

  private silenceBgmImmediately(): void {
    if (this.ctx && this.bgmGateGain) {
      const now = this.ctx.currentTime;
      this.bgmGateGain.gain.cancelScheduledValues(now);
      this.bgmGateGain.gain.setValueAtTime(0, now);
    }
    this.stopActiveBgmOscillators();
  }

  private stopActiveBgmOscillators(): void {
    for (const osc of this.activeBgmOscillators) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Already stopped
      }
    }
    this.activeBgmOscillators = [];
  }

  private updateContinuousRockWobble(isWobbling: boolean): void {
    if (!isWobbling) {
      this.stopRockWobble();
      return;
    }
    if (this.wobbleLoop !== null) {
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) {
      return;
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(60, now);
    gain.gain.setValueAtTime(0.24, now);

    lfo.type = 'square';
    lfo.frequency.setValueAtTime(18, now);
    lfoGain.gain.setValueAtTime(0.18, now);

    lfo.connect(lfoGain);
    lfoGain.connectParam(gain.gain);
    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    lfo.start(now);
    this.wobbleLoop = { osc, gain, lfo, lfoGain };
  }

  private stopRockWobble(): void {
    if (!this.wobbleLoop) {
      return;
    }
    try {
      this.wobbleLoop.osc.stop();
      this.wobbleLoop.lfo?.stop();
    } catch {
      // Ignore
    }
    this.wobbleLoop.osc.disconnect();
    this.wobbleLoop.lfo?.disconnect();
    this.wobbleLoop.lfoGain?.disconnect();
    this.wobbleLoop.gain.disconnect();
    this.wobbleLoop = null;
  }

  private updateContinuousRockFall(isFalling: boolean): void {
    if (!isFalling) {
      this.stopRockFall();
      return;
    }
    if (this.fallLoop !== null) {
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) {
      return;
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(400, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.9);

    gain.gain.setValueAtTime(0.22, now);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    this.fallLoop = { osc, gain };
  }

  private stopRockFall(): void {
    if (!this.fallLoop) {
      return;
    }
    try {
      this.fallLoop.osc.stop();
    } catch {
      // Ignore
    }
    this.fallLoop.osc.disconnect();
    this.fallLoop.gain.disconnect();
    this.fallLoop = null;
  }

  private updateContinuousFireBreath(isFireActive: boolean): void {
    if (!isFireActive) {
      this.stopFireNoise();
      return;
    }
    if (this.fireLoop !== null) {
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) {
      return;
    }

    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    source.setBuffer(this.ensureNoiseBuffer(ctx));
    source.loop = true;

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(600, now);
    filter.Q.setValueAtTime(3.0, now);

    gain.gain.setValueAtTime(0.38, now);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    source.start(now);

    this.fireLoop = { source, filter, gain };
  }

  private stopFireNoise(): void {
    if (!this.fireLoop) {
      return;
    }
    try {
      this.fireLoop.source.stop();
    } catch {
      // Ignore
    }
    this.fireLoop.source.disconnect();
    this.fireLoop.filter.disconnect();
    this.fireLoop.gain.disconnect();
    this.fireLoop = null;
  }

  private scheduleTone(
    ctx: AudioBackend,
    type: OscillatorType,
    freq: number,
    startTime: number,
    duration: number,
    volume: number,
  ): void {
    if (!this.masterGain) {
      return;
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.linearRampToValueAtTime(0.005, startTime + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration);
  }

  private ensureContext(): AudioBackend | null {
    if (this.ctx !== null) {
      return this.ctx;
    }

    const created = this.backendFactory();
    if (!created) {
      return null;
    }

    this.ctx = created;
    this.masterGain = created.createGain();
    this.masterGain.gain.setValueAtTime(
      this.muted ? 0 : MASTER_VOLUME,
      created.currentTime,
    );
    this.masterGain.connect(created.destination);

    this.bgmGateGain = created.createGain();
    this.bgmGateGain.gain.setValueAtTime(0, created.currentTime);
    this.bgmGateGain.connect(this.masterGain);

    return this.ctx;
  }

  private ensureNoiseBuffer(ctx: AudioBackend): AudioBufferHandle {
    if (this.noiseBuffer !== null) {
      return this.noiseBuffer;
    }
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * 1.0));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    let lfsr = 0xace1;
    for (let i = 0; i < sampleCount; i++) {
      const bit = ((lfsr >> 0) ^ (lfsr >> 2) ^ (lfsr >> 3) ^ (lfsr >> 5)) & 1;
      lfsr = (lfsr >> 1) | (bit << 15);
      channel[i] = (lfsr / 32768) * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }
}

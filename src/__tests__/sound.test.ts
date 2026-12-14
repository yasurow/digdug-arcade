import { describe, expect, it } from 'vitest';

import { BGM_ESCAPE_BPM, BGM_NORMAL_BPM } from '../audio/melodies';
import {
  type AudioBackend,
  type AudioBufferHandle,
  type AudioNodeHandle,
  type AudioParamHandle,
  type BiquadFilterNodeHandle,
  type BufferSourceNodeHandle,
  type GainNodeHandle,
  MASTER_VOLUME,
  type OscillatorNodeHandle,
  SoundEngine,
} from '../audio/SoundEngine';
import { FIXED_TIMESTEP } from '../constants';
import { Enemy } from '../game/Enemy';
import { GameEngine } from '../game/GameEngine';
import type { AudioFrameState } from '../types';

class MockAudioParam implements AudioParamHandle {
  public value = 0;
  public readonly setHistory: number[] = [];
  public readonly expRampHistory: number[] = [];

  public setValueAtTime(val: number, _time: number): void {
    this.value = val;
    this.setHistory.push(val);
  }

  public linearRampToValueAtTime(val: number, _time: number): void {
    this.value = val;
  }

  public exponentialRampToValueAtTime(val: number, _time: number): void {
    this.value = val;
    this.expRampHistory.push(val);
  }

  public cancelScheduledValues(_time: number): void {
    // no-op
  }
}

class MockGainNode implements GainNodeHandle {
  public readonly gain = new MockAudioParam();
  public connect(_dest: AudioNodeHandle): void {}
  public connectParam(_dest: AudioParamHandle): void {}
  public disconnect(): void {}
}

class MockOscillatorNode implements OscillatorNodeHandle {
  public type: OscillatorType = 'sine';
  public readonly frequency = new MockAudioParam();
  public started = false;
  public stopped = false;

  public connect(_dest: AudioNodeHandle): void {}
  public connectParam(_dest: AudioParamHandle): void {}
  public disconnect(): void {}
  public start(_when?: number): void {
    this.started = true;
  }
  public stop(_when?: number): void {
    this.stopped = true;
  }
}

class MockFilterNode implements BiquadFilterNodeHandle {
  public type: BiquadFilterType = 'lowpass';
  public readonly frequency = new MockAudioParam();
  public readonly Q = new MockAudioParam();

  public connect(_dest: AudioNodeHandle): void {}
  public connectParam(_dest: AudioParamHandle): void {}
  public disconnect(): void {}
}

class MockBufferSourceNode implements BufferSourceNodeHandle {
  public loop = false;
  public started = false;
  public stopped = false;
  public assignedBuffer: AudioBufferHandle | null = null;

  public setBuffer(buffer: AudioBufferHandle): void {
    this.assignedBuffer = buffer;
  }
  public connect(_dest: AudioNodeHandle): void {}
  public connectParam(_dest: AudioParamHandle): void {}
  public disconnect(): void {}
  public start(_when?: number): void {
    this.started = true;
  }
  public stop(_when?: number): void {
    this.stopped = true;
  }
}

class MockAudioBackend implements AudioBackend {
  public currentTime = 0;
  public readonly sampleRate = 44100;
  public state: AudioContextState = 'suspended';
  public resumeCount = 0;
  public readonly destination: AudioNodeHandle = new MockGainNode();

  public readonly gains: MockGainNode[] = [];
  public readonly oscillators: MockOscillatorNode[] = [];
  public readonly filters: MockFilterNode[] = [];
  public readonly bufferSources: MockBufferSourceNode[] = [];

  public async resume(): Promise<void> {
    this.resumeCount++;
    this.state = 'running';
  }

  public createGain(): GainNodeHandle {
    const g = new MockGainNode();
    this.gains.push(g);
    return g;
  }

  public createOscillator(): OscillatorNodeHandle {
    const osc = new MockOscillatorNode();
    this.oscillators.push(osc);
    return osc;
  }

  public createBiquadFilter(): BiquadFilterNodeHandle {
    const f = new MockFilterNode();
    this.filters.push(f);
    return f;
  }

  public createBuffer(_channels: number, length: number, _sampleRate: number): AudioBufferHandle {
    const data = new Float32Array(length);
    return {
      length,
      getChannelData: () => data,
    };
  }

  public createBufferSource(): BufferSourceNodeHandle {
    const src = new MockBufferSourceNode();
    this.bufferSources.push(src);
    return src;
  }
}

const IDLE_AUDIO_STATE: AudioFrameState = {
  isWalking: false,
  isEscapeTempo: false,
  isRockWobbling: false,
  isRockFalling: false,
  isFireActive: false,
};

describe('Phase 3: Walking-Synchronized BGM Sequencer, 1.4x Escape Tempo & Mute (AC-03)', () => {
  it('resumes AudioContext on unlock and toggles master gain to 0 when muted', () => {
    const backend = new MockAudioBackend();
    const sound = new SoundEngine(() => backend);

    sound.unlock();
    expect(backend.resumeCount).toBe(1);
    expect(backend.state).toBe('running');

    const masterGain = backend.gains[0];
    expect(masterGain?.gain.value).toBeCloseTo(MASTER_VOLUME, 5);

    expect(sound.toggleMute()).toBe(true);
    expect(sound.isMuted()).toBe(true);
    expect(masterGain?.gain.value).toBe(0);

    expect(sound.toggleMute()).toBe(false);
    expect(masterGain?.gain.value).toBeCloseTo(MASTER_VOLUME, 5);
  });

  it('advances BGM steps ONLY while walking, zeroes gate immediately on stop, and resumes from the exact same step', () => {
    const backend = new MockAudioBackend();
    const sound = new SoundEngine(() => backend);
    sound.unlock();

    const bgmGateGain = backend.gains[1];
    expect(bgmGateGain?.gain.value).toBe(0);
    expect(sound.getBgmStepIndex()).toBe(0);

    // Not walking -> step index stays 0 and gate remains silent
    sound.update(0.5, IDLE_AUDIO_STATE, []);
    expect(sound.getBgmStepIndex()).toBe(0);
    expect(sound.isBgmPlaying()).toBe(false);
    expect(bgmGateGain?.gain.value).toBe(0);

    // Walk for 3 steps at 120 BPM (1 step = 0.125s -> 0.40s advances 3 steps: 0 -> 1 -> 2 -> 3)
    sound.update(0.4, { ...IDLE_AUDIO_STATE, isWalking: true }, []);
    expect(sound.isBgmPlaying()).toBe(true);
    expect(sound.getCurrentBpm()).toBe(BGM_NORMAL_BPM);
    expect(sound.getBgmStepIndex()).toBe(3);
    expect(bgmGateGain?.gain.value).toBe(1);

    // Stop walking -> immediately drops BGM gate gain to 0 while preserving stepIndex = 3
    sound.update(FIXED_TIMESTEP, IDLE_AUDIO_STATE, []);
    expect(sound.isBgmPlaying()).toBe(false);
    expect(bgmGateGain?.gain.value).toBe(0);
    expect(sound.getBgmStepIndex()).toBe(3);

    // Wait 1 second idle -> stepIndex still preserved at 3
    sound.update(1.0, IDLE_AUDIO_STATE, []);
    expect(sound.getBgmStepIndex()).toBe(3);

    // Resume walking for a brief frame (< 1 step) -> re-sounds step 3 immediately!
    const oscCountBeforeResume = backend.oscillators.length;
    sound.update(0.02, { ...IDLE_AUDIO_STATE, isWalking: true }, []);
    expect(sound.isBgmPlaying()).toBe(true);
    expect(sound.getBgmStepIndex()).toBe(3);
    expect(bgmGateGain?.gain.value).toBe(1);
    expect(backend.oscillators.length).toBeGreaterThan(oscCountBeforeResume);
  });

  it('switches BGM tempo 1.4x from 120 BPM to 168 BPM when last enemy is escaping', () => {
    const backend = new MockAudioBackend();
    const sound = new SoundEngine(() => backend);
    sound.unlock();

    sound.update(0.05, { ...IDLE_AUDIO_STATE, isWalking: true, isEscapeTempo: true }, []);
    expect(sound.getCurrentBpm()).toBe(BGM_ESCAPE_BPM);
    expect(BGM_ESCAPE_BPM).toBe(168);
  });
});

describe('Phase 3: All 8-bit Procedural SEs & GameEngine Audio Event Integration', () => {
  it('synthesizes start jingle, pump shoot/inflate, enemy pop, rock wobble/fall/land, fire BPF noise, bonus, and miss', () => {
    const backend = new MockAudioBackend();
    const sound = new SoundEngine(() => backend);
    sound.unlock();

    // 2-voice square start jingle (~2.0s)
    const duration = sound.playStartJingle();
    expect(duration).toBeCloseTo(2.0, 1);

    // Pump shoot (800Hz -> 200Hz) & stepped pump inflate (220 -> 330 -> 440Hz)
    const beforePump = backend.oscillators.length;
    sound.playEvent({ type: 'PUMP_SHOOT' });
    const shootOsc = backend.oscillators[beforePump];
    expect(shootOsc?.type).toBe('square');
    expect(shootOsc?.frequency.setHistory[0]).toBe(800);
    expect(shootOsc?.frequency.expRampHistory[0]).toBe(200);

    sound.playEvent({ type: 'PUMP_INFLATE', stage: 1 });
    sound.playEvent({ type: 'PUMP_INFLATE', stage: 2 });
    sound.playEvent({ type: 'PUMP_INFLATE', stage: 3 });
    expect(backend.oscillators[beforePump + 1]?.frequency.setHistory[0]).toBe(220);
    expect(backend.oscillators[beforePump + 2]?.frequency.setHistory[0]).toBe(330);
    expect(backend.oscillators[beforePump + 3]?.frequency.setHistory[0]).toBe(440);

    // Enemy pop (noise + descending square to 80Hz) & Rock land (BPF noise + 50Hz square)
    const beforeNoise = backend.bufferSources.length;
    sound.playEvent({ type: 'ENEMY_POP' });
    sound.playEvent({ type: 'ROCK_LAND' });
    expect(backend.bufferSources.length).toBe(beforeNoise + 2);

    // Continuous Fygar fire breath: BPF white noise at 600Hz, Q = 3.0
    const beforeFilter = backend.filters.length;
    sound.update(FIXED_TIMESTEP, { ...IDLE_AUDIO_STATE, isFireActive: true }, []);
    const fireFilter = backend.filters[beforeFilter];
    expect(fireFilter?.type).toBe('bandpass');
    expect(fireFilter?.frequency.setHistory[0]).toBe(600);
    expect(fireFilter?.Q.setHistory[0]).toBe(3.0);

    // Continuous rock wobble (60Hz triangle) and rock fall (400Hz -> 80Hz square)
    sound.update(
      FIXED_TIMESTEP,
      { ...IDLE_AUDIO_STATE, isRockWobbling: true, isRockFalling: true },
      [],
    );
    sound.update(FIXED_TIMESTEP, IDLE_AUDIO_STATE, []);

    // Bonus chime (C6-E6-G6-C7) & Miss sweep (F#5 -> C3)
    const beforeBonus = backend.oscillators.length;
    sound.playEvent({ type: 'BONUS_CHIME' });
    expect(backend.oscillators.length).toBe(beforeBonus + 4);

    const beforeMiss = backend.oscillators.length;
    sound.playEvent({ type: 'PLAYER_MISS' });
    const missOsc = backend.oscillators[beforeMiss];
    expect(missOsc?.type).toBe('square');
    expect(missOsc?.frequency.setHistory[0]).toBeCloseTo(739.99, 1);
    expect(missOsc?.frequency.expRampHistory[0]).toBeCloseTo(130.81, 1);
  });

  it('emits pure SoundEvents from GameEngine during pump shoot, inflation, pop, and walking state', () => {
    const engine = new GameEngine(1);
    engine.rocks = [];
    engine.grid.carveTunnelSegment({ startCol: 5, startRow: 9, endCol: 9, endRow: 9 });
    engine.player.reset({ col: 6, row: 9 });
    engine.player.direction = 'RIGHT';

    const pooka = new Enemy(1, {
      type: 'POOKA',
      col: 7,
      row: 9,
      initialDirection: 'LEFT',
    });
    pooka.setGhostCooldownForTest(99);
    engine.enemies = [pooka];

    // Walking state updates AudioFrameState
    engine.update(FIXED_TIMESTEP, { moveDirection: 'LEFT' });
    expect(engine.getAudioFrameState().isWalking).toBe(true);
    expect(engine.getAudioFrameState().isEscapeTempo).toBe(true);

    // Stopping movement clears isWalking immediately
    engine.update(FIXED_TIMESTEP, { moveDirection: null });
    expect(engine.getAudioFrameState().isWalking).toBe(false);

    // Pump shoot + link hit emits PUMP_SHOOT and PUMP_INFLATE(1), followed by 2, 3, and ENEMY_POP
    engine.player.direction = 'RIGHT';
    engine.update(FIXED_TIMESTEP, { moveDirection: null, pumpJustPressed: true });
    for (let i = 0; i < 8 && engine.player.linkedEnemy === null; i++) {
      engine.update(FIXED_TIMESTEP, { moveDirection: null });
    }
    engine.update(FIXED_TIMESTEP, { moveDirection: null, pumpJustPressed: true });
    engine.update(FIXED_TIMESTEP, { moveDirection: null, pumpJustPressed: true });
    engine.update(FIXED_TIMESTEP, { moveDirection: null, pumpJustPressed: true });

    const types = engine.consumeSoundEvents().map((e) => e.type);
    expect(types).toContain('PUMP_SHOOT');
    expect(types).toContain('PUMP_INFLATE');
    expect(types).toContain('ENEMY_POP');
  });
});

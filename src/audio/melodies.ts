export interface BgmStep {
  readonly leadFreq: number; // 0 = rest
  readonly bassFreq: number; // 0 = rest
  readonly gateRatio: number; // staccato note gate (0..1 of step duration)
}

export interface HarmonyStep {
  readonly leadFreq: number; // 0 = rest
  readonly harmonyFreq: number; // 0 = rest
  readonly duration: number; // seconds
}

// Equal-temperament note frequencies (A4 = 440 Hz)
export const NOTE = {
  REST: 0,
  C3: 130.81,
  D3: 146.83,
  E3: 164.81,
  F3: 174.61,
  FS3: 185.0,
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  DS4: 311.13,
  E4: 329.63,
  F4: 349.23,
  FS4: 369.99,
  G4: 392.0,
  GS4: 415.3,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  DS5: 622.25,
  E5: 659.25,
  F5: 698.46,
  FS5: 739.99,
  G5: 783.99,
  A5: 880.0,
  B5: 987.77,
  C6: 1046.5,
  E6: 1318.51,
  G6: 1567.98,
  C7: 2093.0,
} as const;

export const BGM_NORMAL_BPM = 120;
export const BGM_ESCAPE_TEMPO_MULTIPLIER = 1.4;
export const BGM_ESCAPE_BPM = BGM_NORMAL_BPM * BGM_ESCAPE_TEMPO_MULTIPLIER; // 168 BPM

/**
 * 32-step (16th-note) arcade walking theme:
 * Crisp staccato square-wave lead paired with bouncy triangle-wave bassline.
 * Advances ONLY while player is actively moving.
 */
export const WALK_BGM_STEPS: readonly BgmStep[] = [
  // Bar 1: Bouncy repeated G5 staccato hook + chromatic walk-up
  { leadFreq: NOTE.G5, bassFreq: NOTE.G3, gateRatio: 0.62 },
  { leadFreq: NOTE.G5, bassFreq: NOTE.REST, gateRatio: 0.58 },
  { leadFreq: NOTE.G5, bassFreq: NOTE.D3, gateRatio: 0.62 },
  { leadFreq: NOTE.G5, bassFreq: NOTE.REST, gateRatio: 0.58 },
  { leadFreq: NOTE.G5, bassFreq: NOTE.G3, gateRatio: 0.62 },
  { leadFreq: NOTE.G5, bassFreq: NOTE.REST, gateRatio: 0.58 },
  { leadFreq: NOTE.E5, bassFreq: NOTE.D3, gateRatio: 0.72 },
  { leadFreq: NOTE.F5, bassFreq: NOTE.E3, gateRatio: 0.72 },

  { leadFreq: NOTE.FS5, bassFreq: NOTE.FS3, gateRatio: 0.68 },
  { leadFreq: NOTE.G5, bassFreq: NOTE.G3, gateRatio: 0.8 },
  { leadFreq: NOTE.REST, bassFreq: NOTE.D3, gateRatio: 0.5 },
  { leadFreq: NOTE.E5, bassFreq: NOTE.E3, gateRatio: 0.65 },
  { leadFreq: NOTE.C5, bassFreq: NOTE.C3, gateRatio: 0.8 },
  { leadFreq: NOTE.REST, bassFreq: NOTE.G3, gateRatio: 0.5 },
  { leadFreq: NOTE.D5, bassFreq: NOTE.D3, gateRatio: 0.7 },
  { leadFreq: NOTE.E5, bassFreq: NOTE.E3, gateRatio: 0.7 },

  // Bar 2: Answer phrase over F / D7 / G turnaround
  { leadFreq: NOTE.F5, bassFreq: NOTE.F3, gateRatio: 0.62 },
  { leadFreq: NOTE.F5, bassFreq: NOTE.REST, gateRatio: 0.58 },
  { leadFreq: NOTE.F5, bassFreq: NOTE.C3, gateRatio: 0.62 },
  { leadFreq: NOTE.F5, bassFreq: NOTE.REST, gateRatio: 0.58 },
  { leadFreq: NOTE.F5, bassFreq: NOTE.F3, gateRatio: 0.62 },
  { leadFreq: NOTE.E5, bassFreq: NOTE.E3, gateRatio: 0.68 },
  { leadFreq: NOTE.D5, bassFreq: NOTE.D3, gateRatio: 0.72 },
  { leadFreq: NOTE.E5, bassFreq: NOTE.A3, gateRatio: 0.72 },

  { leadFreq: NOTE.D5, bassFreq: NOTE.D3, gateRatio: 0.82 },
  { leadFreq: NOTE.B4, bassFreq: NOTE.G3, gateRatio: 0.72 },
  { leadFreq: NOTE.C5, bassFreq: NOTE.A3, gateRatio: 0.72 },
  { leadFreq: NOTE.D5, bassFreq: NOTE.B3, gateRatio: 0.72 },
  { leadFreq: NOTE.G5, bassFreq: NOTE.C4, gateRatio: 0.85 },
  { leadFreq: NOTE.REST, bassFreq: NOTE.G3, gateRatio: 0.5 },
  { leadFreq: NOTE.D5, bassFreq: NOTE.D3, gateRatio: 0.65 },
  { leadFreq: NOTE.REST, bassFreq: NOTE.G3, gateRatio: 0.5 },
] as const;

/**
 * 2-voice square-wave start jingle (~2.0 seconds total) played on READY start.
 */
export const START_JINGLE_STEPS: readonly HarmonyStep[] = [
  { leadFreq: NOTE.C5, harmonyFreq: NOTE.E4, duration: 0.14 },
  { leadFreq: NOTE.D5, harmonyFreq: NOTE.F4, duration: 0.14 },
  { leadFreq: NOTE.E5, harmonyFreq: NOTE.G4, duration: 0.14 },
  { leadFreq: NOTE.G5, harmonyFreq: NOTE.C5, duration: 0.24 },
  { leadFreq: NOTE.E5, harmonyFreq: NOTE.G4, duration: 0.14 },
  { leadFreq: NOTE.G5, harmonyFreq: NOTE.C5, duration: 0.28 },
  { leadFreq: NOTE.A5, harmonyFreq: NOTE.C5, duration: 0.16 },
  { leadFreq: NOTE.G5, harmonyFreq: NOTE.B4, duration: 0.16 },
  { leadFreq: NOTE.F5, harmonyFreq: NOTE.A4, duration: 0.16 },
  { leadFreq: NOTE.E5, harmonyFreq: NOTE.G4, duration: 0.16 },
  { leadFreq: NOTE.C6, harmonyFreq: NOTE.E5, duration: 0.28 },
] as const;

export const START_JINGLE_TOTAL_DURATION = START_JINGLE_STEPS.reduce(
  (sum, s) => sum + s.duration,
  0,
);

/**
 * Extend (1UP) & Vegetable pickup high-speed arpeggio: C6 - E6 - G6 - C7 (Section 5)
 */
export const BONUS_ARPEGGIO_FREQS: readonly number[] = [
  NOTE.C6,
  NOTE.E6,
  NOTE.G6,
  NOTE.C7,
] as const;

/**
 * Pump inflation stage pitches (Section 5: 220Hz -> 330Hz -> 440Hz)
 */
export const PUMP_INFLATE_FREQS: Readonly<Record<1 | 2 | 3, number>> = {
  1: 220,
  2: 330,
  3: 440,
} as const;

/**
 * Player miss / death descending range: F#5 -> C3 (Section 5)
 */
export const MISS_START_FREQ = NOTE.FS5; // 739.99 Hz
export const MISS_END_FREQ = NOTE.C3; // 130.81 Hz

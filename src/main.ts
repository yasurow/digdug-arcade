import './style.css';

import { SoundEngine } from './audio/SoundEngine';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  FIXED_TIMESTEP,
  MAX_FRAME_DELTA,
} from './constants';
import { GameEngine } from './game/GameEngine';
import { Renderer } from './render/Renderer';
import type { Direction, InputState, ScoreStorage } from './types';

const KEY_TO_DIRECTION: Readonly<Record<string, Direction>> = {
  ArrowUp: 'UP',
  KeyW: 'UP',
  ArrowDown: 'DOWN',
  KeyS: 'DOWN',
  ArrowLeft: 'LEFT',
  KeyA: 'LEFT',
  ArrowRight: 'RIGHT',
  KeyD: 'RIGHT',
};

const PUMP_KEYS = new Set(['Space', 'KeyZ']);
const START_KEYS = new Set(['Enter', 'NumpadEnter']);

function getBrowserScoreStorage(): ScoreStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function applyIntegerCanvasScale(canvas: HTMLCanvasElement): void {
  const maxWidth = Math.max(CANVAS_WIDTH, window.innerWidth - 32);
  const maxHeight = Math.max(CANVAS_HEIGHT, window.innerHeight - 64);
  const scale = Math.max(
    1,
    Math.min(3, Math.floor(Math.min(maxWidth / CANVAS_WIDTH, maxHeight / CANVAS_HEIGHT))),
  );
  canvas.style.width = `${CANVAS_WIDTH * scale}px`;
  canvas.style.height = `${CANVAS_HEIGHT * scale}px`;
}

function bootstrap(): void {
  const canvasEl = document.getElementById('game-canvas');
  if (!(canvasEl instanceof HTMLCanvasElement)) {
    throw new Error('Canvas element #game-canvas not found');
  }

  applyIntegerCanvasScale(canvasEl);
  window.addEventListener('resize', () => applyIntegerCanvasScale(canvasEl));

  const renderer = new Renderer(canvasEl);
  const engine = new GameEngine(1, {
    initialPhase: 'TITLE',
    storage: getBrowserScoreStorage(),
  });
  const sound = new SoundEngine();

  const directionStack: Direction[] = [];
  let pumpPressQueued = false;
  let startPressQueued = false;

  const unlockAudio = (): void => {
    sound.unlock();
  };

  window.addEventListener('pointerdown', unlockAudio);

  window.addEventListener('keydown', (event: KeyboardEvent) => {
    unlockAudio();

    if (event.code === 'KeyM') {
      event.preventDefault();
      if (!event.repeat) {
        sound.toggleMute();
      }
      return;
    }

    if (START_KEYS.has(event.code)) {
      event.preventDefault();
      if (!event.repeat) {
        startPressQueued = true;
      }
      return;
    }

    const dir = KEY_TO_DIRECTION[event.code];
    if (dir !== undefined) {
      event.preventDefault();
      const existingIdx = directionStack.indexOf(dir);
      if (existingIdx !== -1) {
        directionStack.splice(existingIdx, 1);
      }
      directionStack.push(dir);
      return;
    }

    if (PUMP_KEYS.has(event.code)) {
      event.preventDefault();
      if (!event.repeat) {
        pumpPressQueued = true;
      }
    }
  });

  window.addEventListener('keyup', (event: KeyboardEvent) => {
    const dir = KEY_TO_DIRECTION[event.code];
    if (dir !== undefined) {
      event.preventDefault();
      const existingIdx = directionStack.indexOf(dir);
      if (existingIdx !== -1) {
        directionStack.splice(existingIdx, 1);
      }
    }
  });

  window.addEventListener('blur', () => {
    directionStack.length = 0;
    pumpPressQueued = false;
    startPressQueued = false;
    sound.stopAllContinuous();
  });

  let lastTimestamp: number | null = null;
  let accumulator = 0;

  const frame = (timestamp: number): void => {
    if (lastTimestamp === null) {
      lastTimestamp = timestamp;
    }
    const elapsedSeconds = Math.min(MAX_FRAME_DELTA, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;
    accumulator += elapsedSeconds;

    while (accumulator >= FIXED_TIMESTEP) {
      const currentDirection = directionStack[directionStack.length - 1] ?? null;
      const input: InputState = {
        moveDirection: currentDirection,
        pumpJustPressed: pumpPressQueued,
        startJustPressed: startPressQueued,
      };
      pumpPressQueued = false;
      startPressQueued = false;

      const prevRound = engine.round;
      const prevPhase = engine.phase;
      engine.update(FIXED_TIMESTEP, input);

      if (engine.round !== prevRound || (prevPhase !== 'READY' && engine.phase === 'READY')) {
        sound.resetBgm();
      }

      sound.update(
        FIXED_TIMESTEP,
        engine.getAudioFrameState(),
        engine.consumeSoundEvents(),
      );
      accumulator -= FIXED_TIMESTEP;
    }

    renderer.renderEngine(engine, sound.isMuted());
    window.requestAnimationFrame(frame);
  };

  window.requestAnimationFrame(frame);
}

bootstrap();

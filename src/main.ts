import './style.css';

import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  FIXED_TIMESTEP,
  MAX_FRAME_DELTA,
} from './constants';
import { Grid } from './game/Grid';
import { initializeStage, STAGE_1 } from './game/stages';
import { Renderer } from './render/Renderer';
import type { Direction, InputState } from './types';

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
  const grid = new Grid();
  const player = initializeStage(grid, STAGE_1);

  const directionStack: Direction[] = [];

  window.addEventListener('keydown', (event: KeyboardEvent) => {
    const dir = KEY_TO_DIRECTION[event.code];
    if (dir !== undefined) {
      event.preventDefault();
      const existingIdx = directionStack.indexOf(dir);
      if (existingIdx !== -1) {
        directionStack.splice(existingIdx, 1);
      }
      directionStack.push(dir);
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

    const currentDirection = directionStack[directionStack.length - 1] ?? null;
    const input: InputState = { moveDirection: currentDirection };

    while (accumulator >= FIXED_TIMESTEP) {
      player.update(FIXED_TIMESTEP, input, grid);
      accumulator -= FIXED_TIMESTEP;
    }

    renderer.render(grid, player, {
      score: 0,
      highScore: 10000,
      round: STAGE_1.round,
    });

    window.requestAnimationFrame(frame);
  };

  window.requestAnimationFrame(frame);
}

bootstrap();

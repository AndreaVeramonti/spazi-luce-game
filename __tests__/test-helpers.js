/**
 * Shared test helpers for Spazi Luce unit tests.
 * Handles loading vanilla JS source files (no module system) into
 * the global scope for testing with vitest.
 */
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { readFileSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Load constants.js and expose all const globals to globalThis.
 * `new Function()` creates a function scope, so `const` declarations
 * don't leak — we capture them explicitly via a return statement.
 */
export function loadConstants() {
  if (globalThis.SPACES) return; // already loaded

  const code = readFileSync(resolve(__dirname, '../js/constants.js'), 'utf-8');
  new Function(code)();

  const getConsts = new Function(code + `
    return {
      SPACES, TOOLS, DIRECTIONS, TILE_TYPES, TILE_SIZE,
      CANVAS_WIDTH, CANVAS_HEIGHT, SCALE,
      PLAYER_SPEED, ENEMY_SPEED, BOMB_FUSE, IDEA_TYPES
    };
  `);
  Object.assign(globalThis, getConsts());
}

/**
 * Load a JS file via `new Function()` evaluation.
 * Use this for files that export via `window.*` (IIFE pattern).
 */
export function loadScript(relativePath) {
  const code = readFileSync(resolve(__dirname, '..', relativePath), 'utf-8');
  new Function(code)();
}

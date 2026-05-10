/**
 * Spazi Luce — Color Palette
 * QSci 7-color palette + utility functions.
 * All exports on `window` (vanilla JS, no module system).
 */

// ── Palette ───────────────────────────────────────────────────────────────────

const PALETTE = Object.freeze({
  ROSSO: '#e63323',
  ROSA: '#f6b1a6',
  VERDE_CHIARO: '#cacc84',
  AZZURRO: '#66c1bf',
  CREMA: '#f6f5ee',
  VERDE: '#4a6741',
  NERO: '#302d2e',
});

// ── Color Name Registry ───────────────────────────────────────────────────────

const COLOR_NAMES = Object.freeze(Object.keys(PALETTE));

// ── Color Groups ──────────────────────────────────────────────────────────────

const PALETTE_GROUPS = Object.freeze({
  bg: ['NERO'],
  walls: ['VERDE', 'ROSSO'],
  accent: ['AZZURRO', 'ROSA'],
  ui: ['CREMA', 'VERDE_CHIARO'],
  enemy: ['ROSSO', 'ROSA'],
});

// ── Utilities ─────────────────────────────────────────────────────────────────

/**
 * Return the hex color string for a given palette color name.
 * @param {string} name - One of COLOR_NAMES (case-sensitive).
 * @returns {string} Hex color string (e.g. '#e63323').
 */
function getColor(name) {
  return PALETTE[name] || PALETTE.NERO;
}

/**
 * Convert a palette color name to an integer suitable for Phaser.
 * Phaser expects 0xRRGGBB format for integer colors.
 * @param {string} name - One of COLOR_NAMES.
 * @returns {number} Integer color (e.g. 0xe63323).
 */
function colorToPhaser(name) {
  const hex = getColor(name);
  return parseInt(hex.slice(1), 16);
}

// ── Exports ───────────────────────────────────────────────────────────────────

window.PALETTE = PALETTE;
window.COLOR_NAMES = COLOR_NAMES;
window.PALETTE_GROUPS = PALETTE_GROUPS;
window.getColor = getColor;
window.colorToPhaser = colorToPhaser;

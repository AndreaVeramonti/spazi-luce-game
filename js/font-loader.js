/**
 * Spazi Luce — Font Loader
 * =========================
 * Loads and provides access to the QSci and QSciIcon fonts for the game.
 *
 * Fonts are already injected via @font-face in main.js (base64-embedded).
 * This module handles:
 *   - Readiness checking (Promise-based, works with CSS Font Loading API)
 *   - A glyph-to-text utility for Phaser Text rendering
 *
 * Dependencies:
 *   - font-data.js  (provides QSCI_B64, QSCI_ICON_B64 globals — loaded earlier)
 *   - main.js       (injects @font-face rules referencing those base64 strings)
 *
 * All exports are attached to `window` (vanilla JS, no module system).
 *
 * QSci palette reference:
 *   Rosso #e63323, Rosa #f6b1a6, VerdeChiaro #cacc84,
 *   Azzurro #66c1bf, Crema #f6f5ee, Verde #4a6741, Nero #302d2e
 */

(function () {
  'use strict';

  // ── Constants ──────────────────────────────────────────────────────────────

  /** @const {string} Name of the icon / sprite font face. */
  var FONT_ICON = 'QSciIcon';
  /** @const {string} Name of the text font face. */
  var FONT_TEXT = 'QSci';

  // ── Font Loading ───────────────────────────────────────────────────────────

  /**
   * Wait for both QSciIcon and QSci fonts to be available.
   *
   * Uses the CSS Font Loading API (`document.fonts`):
   *   1. Awaits `document.fonts.ready` — the Promise that fires once the
   *      browser has finished its initial font load.
   *   2. Checks whether each font family can actually be used via
   *      `document.fonts.check()`.
   *   3. If either font isn't recognised yet, forces an explicit
   *      `document.fonts.load()` which triggers a network (or data-URI) fetch.
   *
   * Safe to call multiple times — `document.fonts.ready` always returns the
   * same Promise once settled.
   *
   * @returns {Promise<void>} Resolves when both fonts are ready for use.
   */
  function loadFonts() {
    return document.fonts.ready.then(function () {
      var qsciOk  = document.fonts.check('1em ' + FONT_TEXT);
      var iconOk  = document.fonts.check('1em ' + FONT_ICON);

      if (qsciOk && iconOk) {
        return;
      }

      // Force-load any font the browser hasn't activated yet.
      var loads = [];
      if (!qsciOk) loads.push(document.fonts.load('1em ' + FONT_TEXT));
      if (!iconOk) loads.push(document.fonts.load('1em ' + FONT_ICON));
      return Promise.all(loads);
    });
  }

  /**
   * Convenience alias for `loadFonts()`.
   *
   * Slightly friendlier name when all you need is a "ready" signal.
   *
   * @returns {Promise<void>}
   */
  function fontReady() {
    return loadFonts();
  }

  // ── Glyph Helpers ──────────────────────────────────────────────────────────

  /**
   * Return the character string to pass to a Phaser Text object when rendering
   * a glyph from the QSciIcon or QSci font.
   *
   * The QSciIcon font maps standard ASCII characters (A-Z, a-z, 0-9, symbols)
   * to bespoke icon glyphs.  This helper is intentionally a pass-through so that
   * callers have a consistent API and can swap in mapping logic later if needed.
   *
   * Usage in Phaser:
   * ```js
   * var label = this.add.text(16, 16, glyphToText('A'), {
   *   fontFamily: 'QSciIcon',
   *   fontSize: 16,
   *   color: '#f6f5ee'
   * });
   * ```
   *
   * @param {string}  char     - The character / glyph identifier.
   * @param {number}  [size]   - Font size in pixels (currently unused, kept
   *                              for forward-compatibility with sizing logic).
   * @returns {string} The string to render (the character itself).
   */
  function glyphToText(char, size) {
    return String(char);
  }

  // ── Exports ────────────────────────────────────────────────────────────────

  window.loadFonts  = loadFonts;
  window.fontReady  = fontReady;
  window.glyphToText = glyphToText;
})();

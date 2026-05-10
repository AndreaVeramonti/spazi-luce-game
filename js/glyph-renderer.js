/**
 * Spazi Luce — Glyph Renderer
 * ============================
 * Renders individual QSciIcon / QSci font glyphs to offscreen canvases
 * for use as Phaser textures or direct display.
 *
 * Fonts are embedded via base64 in font-data.js and injected in main.js.
 * This module extracts individual characters from those fonts onto
 * <canvas> elements, which Phaser can consume as textures.
 *
 * QSci palette reference:
 *   Rosso #e63323, Rosa #f6b1a6, VerdeChiaro #cacc84,
 *   Azzurro #66c1bf, Crema #f6f5ee, Verde #4a6741, Nero #302d2e
 */

(function () {
  'use strict';

  // ── Constants ──────────────────────────────────────────────────────────────

  /** Default tile size in pixels.  Matches constants.js TILE_SIZE. */
  var TILE_SIZE = 16;
  /** Default fill colour — Crema, neutral and readable on dark backgrounds. */
  var DEFAULT_COLOR = '#f6f5ee';
  /** QSciIcon font family used for sprite/icon glyphs. */
  var FONT_ICON = 'QSciIcon';
  /** QSci font family used for text glyphs. */
  var FONT_TEXT = 'QSci';

  // ── Helpers ────────────────────────────────────────────────────────────────

  /**
   * Create a suitably-sized <canvas> element.
   *
   * Tries OffscreenCanvas first (as required by project guidelines), then
   * falls back to regular DOM canvas if OffscreenCanvas is unavailable.
   *
   * @param {number} w - Width in pixels.
   * @param {number} h - Height in pixels.
   * @returns {HTMLCanvasElement} A regular (always on-screen-compatible) canvas.
   */
  function makeCanvas(w, h) {
    var canvas;
    try {
      canvas = new OffscreenCanvas(w, h);
    } catch (e) {
      canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
    }

    // OffscreenCanvas is not directly usable as a Phaser texture,
    // so we always produce a regular HTMLCanvasElement.
    if (canvas instanceof OffscreenCanvas) {
      var reg = document.createElement('canvas');
      reg.width = w;
      reg.height = h;
      var regCtx = reg.getContext('2d');
      if (regCtx) regCtx.drawImage(canvas, 0, 0);
      return reg;
    }

    return canvas;
  }

  /**
   * Check whether the requested font family is loaded and ready for use.
   * Logs a warning if the font isn't available (helps catch timing issues).
   *
   * @param {string} fontFamily - CSS font-family name.
   * @returns {boolean} True if the font is ready.
   */
  function checkFontLoaded(fontFamily) {
    var loaded = document.fonts && document.fonts.check('1em ' + fontFamily);
    if (!loaded) {
      console.warn(
        '[glyph-renderer] Font "' + fontFamily + '" is not yet loaded. ' +
        'Glyph may render with a fallback font. Call loadFonts() first.'
      );
    }
    return loaded;
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  /**
   * Render a single glyph character to a <canvas> element.
   *
   * The canvas output can be passed directly to Phaser's `add.image()` or
   * `textures.addCanvas()` for use as a sprite / icon texture.
   *
   * @param {string}  char         - The character to render (e.g. 'A', '!').
   * @param {number}  [size]       - Canvas width & height in pixels.
   *                                 Defaults to TILE_SIZE (16).
   * @param {string}  [color]      - CSS fill colour (hex recommended).
   *                                 Defaults to Crema #f6f5ee.
   * @param {string}  [fontFamily] - Font to use.  Defaults to 'QSciIcon'.
   *                                 Pass 'QSci' for text glyphs.
   * @returns {HTMLCanvasElement} Canvas element containing the rendered glyph.
   */
  function glyphToSprite(char, size, color, fontFamily) {
    size       = size       || TILE_SIZE;
    color      = color      || DEFAULT_COLOR;
    fontFamily = fontFamily || FONT_ICON;

    checkFontLoaded(fontFamily);

    var canvas = makeCanvas(size, size);
    var ctx    = canvas.getContext('2d');
    if (!ctx) {
      return canvas;  // bare canvas, but non-breaking
    }

    ctx.clearRect(0, 0, size, size);
    ctx.font        = size + 'px ' + fontFamily;
    ctx.textAlign   = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle   = color;
    ctx.fillText(String(char), size / 2, size / 2);

    return canvas;
  }

  /**
   * Render a single glyph to a data-URI string.
   *
   * Useful for CSS backgrounds, `Image` src, or anywhere a string URL
   * is more convenient than a canvas reference.
   *
   * @param {string}  char         - The character to render.
   * @param {number}  [size]       - Canvas size in pixels (default 16).
   * @param {string}  [color]      - Fill colour (default Crema #f6f5ee).
   * @param {string}  [fontFamily] - Font family (default 'QSciIcon').
   * @param {string}  [type]       - MIME type for toDataURL (default 'image/png').
   * @returns {string} data-URI string.
   */
  function glyphTexture(char, size, color, fontFamily, type) {
    var canvas = glyphToSprite(char, size, color, fontFamily);
    return canvas.toDataURL(type || 'image/png');
  }

  /**
   * Pre-render an array of glyph characters into a map of char → canvas.
   *
   * Useful for bulk-loading textures at boot time so individual glyphs don't
   * need to be rendered on-the-fly during gameplay.
   *
   * @param {string[]} chars    - Array of characters to pre-render.
   * @param {number}   [size]   - Canvas size in pixels (default 16).
   * @param {string}   [color]  - Fill colour (default Crema #f6f5ee).
   * @param {string}   [fontFamily] - Font family (default 'QSciIcon').
   * @returns {Object<string, HTMLCanvasElement>} Map of char → canvas element.
   */
  function preloadGlyphs(chars, size, color, fontFamily) {
    var map = {};
    for (var i = 0; i < chars.length; i++) {
      var c = String(chars[i]);
      if (c.length === 0) continue;
      map[c] = glyphToSprite(c, size, color, fontFamily);
    }
    return map;
  }

  // ── Exports ────────────────────────────────────────────────────────────────

  window.glyphToSprite = glyphToSprite;
  window.glyphTexture  = glyphTexture;
  window.preloadGlyphs = preloadGlyphs;
})();

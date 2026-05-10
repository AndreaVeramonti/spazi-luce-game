/**
 * Spazi Luce — Central Loader
 * Lists all JS files in the correct load order.
 * Scripts are loaded via <script> tags in index.html.
 *
 * Load order:
 *   1. constants.js    — Game constants (SPACES, TOOLS, TILE_TYPES, etc.)
 *   2. types.js        — JSDoc type definitions (no runtime code)
 *   3. font-data.js    — Base64-embedded QSci and QSciIcon font data
 *   4. main.js         — Phaser config + @font-face injection
 *   5. palette.js      — QSci 7-color palette and utility functions
 *   6. tile-generator.js — Procedural tile map generation
 *   7. font-loader.js  — Font loading, readiness checking, glyphToText
 *   8. glyph-renderer.js — OffscreenCanvas glyph rendering
 *   9. save.js         — localStorage save/load manager
 *  10. audio.js        — Web Audio API sound engine
 */

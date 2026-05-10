import { describe, it, expect, beforeAll } from 'vitest';

describe('Glyph Renderer', () => {
  beforeAll(() => {
    const fs = require('fs');
    const path = require('path');
    const code = fs.readFileSync(path.resolve(__dirname, '../js/glyph-renderer.js'), 'utf-8');
    new Function(code)();
  });

  describe('glyphToSprite', () => {
    it('returns a canvas element', () => {
      const canvas = glyphToSprite('A');
      expect(canvas).toBeDefined();
      expect(canvas.tagName).toBe('CANVAS');
    });

    it('creates a canvas with default size 16x16', () => {
      const canvas = glyphToSprite('A');
      expect(canvas.width).toBe(16);
      expect(canvas.height).toBe(16);
    });

    it('creates a canvas with custom size', () => {
      const canvas = glyphToSprite('A', 32);
      expect(canvas.width).toBe(32);
      expect(canvas.height).toBe(32);
    });

    it('accepts custom color parameter', () => {
      const canvas = glyphToSprite('A', 16, '#ff0000');
      expect(canvas).toBeDefined();
      expect(canvas.tagName).toBe('CANVAS');
    });

    it('accepts custom fontFamily parameter', () => {
      const canvas = glyphToSprite('A', 16, '#f6f5ee', 'QSci');
      expect(canvas).toBeDefined();
      expect(canvas.tagName).toBe('CANVAS');
    });

    it('handles empty character', () => {
      const canvas = glyphToSprite('', 16);
      // Should still return a canvas rather than crashing
      expect(canvas.tagName).toBe('CANVAS');
    });
  });

  describe('preloadGlyphs', () => {
    it('returns an object mapping chars to canvases', () => {
      const result = preloadGlyphs(['A', 'B', 'C']);
      expect(result).toBeDefined();
      expect(typeof result).toBe('object');
      expect(Object.keys(result).length).toBe(3);
    });

    it('each value is a canvas element', () => {
      const result = preloadGlyphs(['A', 'B']);
      expect(result.A.tagName).toBe('CANVAS');
      expect(result.B.tagName).toBe('CANVAS');
    });

    it('returns empty object for empty array', () => {
      const result = preloadGlyphs([]);
      expect(result).toEqual({});
    });

    it('skips empty string entries', () => {
      const result = preloadGlyphs(['A', '', 'B']);
      expect(Object.keys(result).length).toBe(2);
      expect(result.A).toBeDefined();
      expect(result.B).toBeDefined();
    });

    it('accepts size, color, and fontFamily parameters', () => {
      const result = preloadGlyphs(['A', 'B'], 32, '#ff0000', 'QSci');
      expect(result.A.width).toBe(32);
      expect(result.B.width).toBe(32);
    });
  });

  describe('glyphTexture', () => {
    it('returns a string (data URI)', () => {
      const uri = glyphTexture('A');
      expect(typeof uri).toBe('string');
      expect(uri.length).toBeGreaterThan(0);
    });
  });

  describe('global exports', () => {
    it('exports glyphToSprite as function', () => {
      expect(typeof glyphToSprite).toBe('function');
    });

    it('exports glyphTexture as function', () => {
      expect(typeof glyphTexture).toBe('function');
    });

    it('exports preloadGlyphs as function', () => {
      expect(typeof preloadGlyphs).toBe('function');
    });
  });
});

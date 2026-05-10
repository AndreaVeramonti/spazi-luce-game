import { describe, it, expect, beforeAll } from 'vitest';

describe('Font Loader', () => {
  beforeAll(() => {
    const fs = require('fs');
    const path = require('path');
    const code = fs.readFileSync(path.resolve(__dirname, '../js/font-loader.js'), 'utf-8');
    new Function(code)();
  });

  describe('glyphToText', () => {
    it('returns the same character passed in', () => {
      expect(glyphToText('A')).toBe('A');
    });

    it('handles multi-character strings', () => {
      expect(glyphToText('Hello')).toBe('Hello');
    });

    it('handles numbers as strings', () => {
      expect(glyphToText('1')).toBe('1');
    });

    it('handles symbols', () => {
      expect(glyphToText('!')).toBe('!');
    });

    it('accepts optional size parameter without changing behavior', () => {
      expect(glyphToText('A', 32)).toBe('A');
      expect(glyphToText('A', 16)).toBe('A');
    });

    it('handles empty string', () => {
      expect(glyphToText('')).toBe('');
    });
  });

  describe('fontReady / loadFonts', () => {
    it('fontReady resolves to undefined', async () => {
      const result = await fontReady();
      expect(result).toBeUndefined();
    });

    it('loadFonts resolves successfully', async () => {
      const result = await loadFonts();
      // The function returns void when fonts are ready,
      // or a Promise.all result when force-loaded
      expect(result === undefined || result === null || Array.isArray(result)).toBe(true);
    });

    it('loadFonts is safe to call multiple times', async () => {
      await loadFonts();
      await loadFonts();
      // Should not throw
    });
  });

  describe('global exports', () => {
    it('exports loadFonts as a function', () => {
      expect(typeof loadFonts).toBe('function');
    });

    it('exports fontReady as a function', () => {
      expect(typeof fontReady).toBe('function');
    });

    it('exports glyphToText as a function', () => {
      expect(typeof glyphToText).toBe('function');
    });
  });
});

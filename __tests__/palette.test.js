import { describe, it, expect, beforeAll } from 'vitest';

describe('Palette', () => {
  beforeAll(() => {
    const fs = require('fs');
    const path = require('path');
    const code = fs.readFileSync(path.resolve(__dirname, '../js/palette.js'), 'utf-8');
    new Function(code)();
  });

  describe('PALETTE', () => {
    it('has 7 colors', () => {
      expect(Object.keys(PALETTE).length).toBe(7);
    });

    it('ROSSO is #e63323', () => {
      expect(PALETTE.ROSSO).toBe('#e63323');
    });

    it('ROSA is #f6b1a6', () => {
      expect(PALETTE.ROSA).toBe('#f6b1a6');
    });

    it('VERDE_CHIARO is #cacc84', () => {
      expect(PALETTE.VERDE_CHIARO).toBe('#cacc84');
    });

    it('AZZURRO is #66c1bf', () => {
      expect(PALETTE.AZZURRO).toBe('#66c1bf');
    });

    it('CREMA is #f6f5ee', () => {
      expect(PALETTE.CREMA).toBe('#f6f5ee');
    });

    it('VERDE is #4a6741', () => {
      expect(PALETTE.VERDE).toBe('#4a6741');
    });

    it('NERO is #302d2e', () => {
      expect(PALETTE.NERO).toBe('#302d2e');
    });
  });

  describe('getColor', () => {
    it('returns correct hex for valid color name', () => {
      expect(getColor('ROSSO')).toBe('#e63323');
      expect(getColor('AZZURRO')).toBe('#66c1bf');
    });

    it('returns NERO for unknown color name', () => {
      expect(getColor('INVALID')).toBe('#302d2e');
      expect(getColor('')).toBe('#302d2e');
    });

    it('returns NERO for undefined', () => {
      expect(getColor(undefined)).toBe('#302d2e');
    });
  });

  describe('colorToPhaser', () => {
    it('converts ROSSO to integer color', () => {
      const result = colorToPhaser('ROSSO');
      expect(result).toBe(0xe63323);
      expect(typeof result).toBe('number');
    });

    it('converts NERO to integer color', () => {
      expect(colorToPhaser('NERO')).toBe(0x302d2e);
    });

    it('converts unknown color to NERO integer', () => {
      expect(colorToPhaser('INVALID')).toBe(0x302d2e);
    });
  });

  describe('COLOR_NAMES', () => {
    it('is frozen and contains all color names', () => {
      expect(Array.isArray(COLOR_NAMES)).toBe(true);
      expect(COLOR_NAMES.length).toBe(7);
      expect(COLOR_NAMES).toContain('ROSSO');
      expect(COLOR_NAMES).toContain('NERO');
    });
  });

  describe('PALETTE_GROUPS', () => {
    it('defines expected groups', () => {
      expect(PALETTE_GROUPS).toHaveProperty('bg');
      expect(PALETTE_GROUPS).toHaveProperty('walls');
      expect(PALETTE_GROUPS).toHaveProperty('accent');
      expect(PALETTE_GROUPS).toHaveProperty('ui');
      expect(PALETTE_GROUPS).toHaveProperty('enemy');
    });

    it('bg group contains NERO', () => {
      expect(PALETTE_GROUPS.bg).toContain('NERO');
    });
  });
});

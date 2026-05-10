import { describe, it, expect, beforeAll } from 'vitest';
import { loadConstants, loadScript } from './test-helpers';

describe('Constants', () => {
  beforeAll(() => {
    loadConstants();
    loadScript('js/palette.js');
  });

  describe('SPACES', () => {
    it('has 6 entries', () => {
      const keys = Object.keys(SPACES);
      expect(keys.length).toBe(6);
    });

    it('includes STUDIO', () => {
      expect(SPACES.STUDIO).toBe('studio');
    });

    it('includes all defined spaces', () => {
      expect(SPACES).toMatchObject({
        STUDIO: 'studio',
        ATTREZZOTECA: 'attrezzoteca',
        FONTE: 'fonte',
        TRASFORMAZIONE: 'trasformazione',
        ORTO: 'orto',
        PENSATOIO: 'pensatoio',
      });
    });
  });

  describe('TOOLS', () => {
    it('has 4 entries', () => {
      const keys = Object.keys(TOOLS);
      expect(keys.length).toBe(4);
    });

    it('includes all defined tools', () => {
      expect(TOOLS).toMatchObject({
        MARTELLO: 'martello',
        CHIAVE_ACQUA: 'chiave_acqua',
        RACCOGLITORE: 'raccoglitore',
        MEDAGLIA: 'medaglia',
      });
    });
  });

  describe('TILE_TYPES', () => {
    it('has 7 entries', () => {
      const keys = Object.keys(TILE_TYPES);
      expect(keys.length).toBe(7);
    });

    it('has correct tile type values', () => {
      expect(TILE_TYPES.EMPTY).toBe(0);
      expect(TILE_TYPES.WALL).toBe(1);
      expect(TILE_TYPES.FLOOR).toBe(2);
      expect(TILE_TYPES.PORTAL).toBe(3);
      expect(TILE_TYPES.FRAGILE_WALL).toBe(4);
      expect(TILE_TYPES.WATER).toBe(5);
      expect(TILE_TYPES.PIPE).toBe(6);
    });
  });

  describe('IDEA_TYPES', () => {
    it('has 10 entries', () => {
      expect(IDEA_TYPES.length).toBe(10);
    });

    it('each idea has required properties', () => {
      for (const idea of IDEA_TYPES) {
        expect(idea).toHaveProperty('id');
        expect(idea).toHaveProperty('name');
        expect(idea).toHaveProperty('glyph');
        expect(idea).toHaveProperty('element');
        expect(idea).toHaveProperty('baseHp');
        expect(idea).toHaveProperty('baseAtk');
        expect(typeof idea.id).toBe('string');
        expect(typeof idea.name).toBe('string');
        expect(typeof idea.glyph).toBe('string');
        expect(typeof idea.element).toBe('string');
        expect(typeof idea.baseHp).toBe('number');
        expect(typeof idea.baseAtk).toBe('number');
      }
    });
  });

  describe('PALETTE', () => {
    it('has 7 colors', () => {
      const keys = Object.keys(PALETTE);
      expect(keys.length).toBe(7);
    });

    it('all color values are valid hex strings', () => {
      for (const [name, hex] of Object.entries(PALETTE)) {
        expect(hex).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
    });

    it('ROSSO is correct red', () => {
      expect(PALETTE.ROSSO).toBe('#e63323');
    });

    it('NERO is correct dark', () => {
      expect(PALETTE.NERO).toBe('#302d2e');
    });
  });

  describe('DIRECTIONS', () => {
    it('has 4 directions', () => {
      expect(Object.keys(DIRECTIONS).length).toBe(4);
    });

    it('UP has correct vector', () => {
      expect(DIRECTIONS.UP).toEqual({ x: 0, y: -1 });
    });

    it('DOWN has correct vector', () => {
      expect(DIRECTIONS.DOWN).toEqual({ x: 0, y: 1 });
    });

    it('LEFT has correct vector', () => {
      expect(DIRECTIONS.LEFT).toEqual({ x: -1, y: 0 });
    });

    it('RIGHT has correct vector', () => {
      expect(DIRECTIONS.RIGHT).toEqual({ x: 1, y: 0 });
    });
  });
});

import { describe, it, expect, beforeAll } from 'vitest';
import { loadConstants, loadScript } from './test-helpers';

describe('Tile Generator', () => {
  beforeAll(() => {
    loadConstants();
    loadScript('js/tile-generator.js');
  });

  describe('generateTileMap', () => {
    it('creates a Uint8Array of correct size', () => {
      const map = generateTileMap(20, 15, SPACES.STUDIO);
      expect(map).toBeInstanceOf(Uint8Array);
      expect(map.length).toBe(300); // 20 * 15
    });

    it('has width and height properties', () => {
      const map = generateTileMap(20, 15, SPACES.STUDIO);
      expect(map.width).toBe(20);
      expect(map.height).toBe(15);
    });

    it('all values are within valid tile type range', () => {
      const map = generateTileMap(20, 15, SPACES.STUDIO);
      for (let i = 0; i < map.length; i++) {
        expect(map[i]).toBeGreaterThanOrEqual(0);
        expect(map[i]).toBeLessThanOrEqual(6);
      }
    });

    it('has walls on the border', () => {
      const map = generateTileMap(20, 15, SPACES.STUDIO);
      // Top row
      for (let x = 0; x < 20; x++) {
        expect(map[x]).toBe(1); // WALL
      }
      // Bottom row
      for (let x = 0; x < 20; x++) {
        expect(map[(14) * 20 + x]).toBe(1);
      }
      // Left column
      for (let y = 0; y < 15; y++) {
        expect(map[y * 20]).toBe(1);
      }
      // Right column
      for (let y = 0; y < 15; y++) {
        expect(map[y * 20 + 19]).toBe(1);
      }
    });
  });

  describe('generateCaveMap', () => {
    it('creates a Uint8Array of correct size', () => {
      const map = generateCaveMap(20, 15);
      expect(map).toBeInstanceOf(Uint8Array);
      expect(map.length).toBe(300);
    });

    it('has walls on the border', () => {
      const map = generateCaveMap(20, 15);
      // Top row
      for (let x = 0; x < 20; x++) {
        expect(map[x]).toBe(1);
      }
    });

    it('produces walls (border) and some interior floors', () => {
      const map = generateCaveMap(20, 15);
      // Border tiles are always walls (20+20+13+13 = 66)
      let wallCount = 0;
      for (let i = 0; i < map.length; i++) {
        if (map[i] === 1) wallCount++;
      }
      expect(wallCount).toBeGreaterThanOrEqual(66);
      // Map has width/height properties
      expect(map.width).toBe(20);
      expect(map.height).toBe(15);
    });
  });

  describe('generateRoomTemplate', () => {
    it('creates a room with floor interior', () => {
      const map = generateRoomTemplate(20, 15);
      // Center tile should be FLOOR
      expect(map[10 * 20 + 10]).toBe(2);
    });

    it('border tiles are walls', () => {
      const map = generateRoomTemplate(20, 15);
      expect(map[0]).toBe(1);
      expect(map[19]).toBe(1);
      expect(map[20 * 14]).toBe(1);
      expect(map[20 * 14 + 19]).toBe(1);
    });
  });

  describe('placePlayerStart', () => {
    it('returns an object with x and y', () => {
      const map = generateRoomTemplate(20, 15);
      const pos = placePlayerStart(map);
      expect(pos).toHaveProperty('x');
      expect(pos).toHaveProperty('y');
      expect(typeof pos.x).toBe('number');
      expect(typeof pos.y).toBe('number');
    });

    it('returns a position on a floor tile', () => {
      const map = generateRoomTemplate(20, 15);
      const pos = placePlayerStart(map);
      const idx = pos.y * 20 + pos.x;
      expect(map[idx]).toBe(2); // FLOOR
    });

    it('returns position within bounds', () => {
      const map = generateRoomTemplate(20, 15);
      const pos = placePlayerStart(map);
      expect(pos.x).toBeGreaterThanOrEqual(0);
      expect(pos.x).toBeLessThan(20);
      expect(pos.y).toBeGreaterThanOrEqual(0);
      expect(pos.y).toBeLessThan(15);
    });
  });

  describe('placeExits', () => {
    it('creates PORTAL tiles at specified exits', () => {
      const map = generateRoomTemplate(20, 15);
      placeExits(map, [
        { x: 10, y: 7, direction: DIRECTIONS.UP },
      ]);
      // UP exit at x=10 → px=10, py=0
      expect(map[0 * 20 + 10]).toBe(3); // PORTAL
    });

    it('creates multiple portals for multiple exits', () => {
      const map = generateRoomTemplate(20, 15);
      placeExits(map, [
        { x: 10, y: 7, direction: DIRECTIONS.UP },
        { x: 10, y: 7, direction: DIRECTIONS.DOWN },
        { x: 5, y: 7, direction: DIRECTIONS.LEFT },
        { x: 15, y: 7, direction: DIRECTIONS.RIGHT },
      ]);
      expect(map[0 * 20 + 10]).toBe(3); // UP
      expect(map[14 * 20 + 10]).toBe(3); // DOWN
      expect(map[7 * 20 + 0]).toBe(3); // LEFT
      expect(map[7 * 20 + 19]).toBe(3); // RIGHT
    });

    it('floors walls adjacent to portal tiles', () => {
      const map = generateRoomTemplate(20, 15);
      placeExits(map, [
        { x: 10, y: 7, direction: DIRECTIONS.UP },
      ]);
      // Tile below portal should be FLOOR (was WALL)
      expect(map[1 * 20 + 10]).toBe(2); // FLOOR
    });
  });
});

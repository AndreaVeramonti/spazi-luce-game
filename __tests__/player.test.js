import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { loadConstants, loadScript } from './test-helpers';

describe('Player', () => {
  /** @type {import('vitest').Mocked<object>} */
  var mockScene;
  /** @type {Uint8Array} */
  var mockTileMap;
  var MAP_W = 20;
  var MAP_H = 15;

  beforeAll(() => {
    loadConstants();
    loadScript('js/systems/Player.js');

    // Stub SoundManager so move() doesn't throw
    if (typeof SoundManager === 'undefined') {
      globalThis.SoundManager = { playSfx: function () {} };
    }
  });

  beforeEach(()  => {
    // Build a fresh tilemap: EMPTY interior, WALL border
    var w = MAP_W, h = MAP_H;
    var map = new Uint8Array(w * h);
    for (var i = 0; i < map.length; i++) {
      map[i] = TILE_TYPES.EMPTY;
    }
    // Border walls
    for (var x = 0; x < w; x++) {
      map[x]                = TILE_TYPES.WALL;
      map[(h - 1) * w + x]  = TILE_TYPES.WALL;
    }
    for (var y = 0; y < h; y++) {
      map[y * w]          = TILE_TYPES.WALL;
      map[y * w + (w - 1)] = TILE_TYPES.WALL;
    }
    map.width  = w;
    map.height = h;

    mockTileMap = map;

    mockScene = {
      tileMap:   map,
      mapWidth:  w,
      mapHeight: h,
      add:       null,
      textures:  null,
    };
  });

  // ── Constructor ───────────────────────────────────────────────────────────

  describe('constructor', () => {
    it('sets initial position', () => {
      var p = new Player(mockScene, 5, 3);
      expect(p.x).toBe(5);
      expect(p.y).toBe(3);
    });

    it('defaults HP to 20 / 20', () => {
      var p = new Player(mockScene, 5, 3);
      expect(p.hp).toBe(20);
      expect(p.maxHp).toBe(20);
    });

    it('starts with empty tool inventory', () => {
      var p = new Player(mockScene, 5, 3);
      expect(p.tools).toEqual([]);
    });

    it('starts with empty idea collection', () => {
      var p = new Player(mockScene, 5, 3);
      expect(p.ideas).toEqual([]);
    });

    it('default direction is UP', () => {
      var p = new Player(mockScene, 5, 3);
      expect(p.direction).toEqual(DIRECTIONS.UP);
    });
  });

  // ── Movement ──────────────────────────────────────────────────────────────

  describe('move', () => {
    it('moves right on EMPTY tile', () => {
      var p = new Player(mockScene, 5, 5);
      var ok = p.move(DIRECTIONS.RIGHT);
      expect(ok).toBe(true);
      expect(p.x).toBe(6);
      expect(p.y).toBe(5);
    });

    it('moves left on EMPTY tile', () => {
      var p = new Player(mockScene, 5, 5);
      var ok = p.move(DIRECTIONS.LEFT);
      expect(ok).toBe(true);
      expect(p.x).toBe(4);
      expect(p.y).toBe(5);
    });

    it('moves up on EMPTY tile', () => {
      var p = new Player(mockScene, 5, 5);
      var ok = p.move(DIRECTIONS.UP);
      expect(ok).toBe(true);
      expect(p.x).toBe(5);
      expect(p.y).toBe(4);
    });

    it('moves down on EMPTY tile', () => {
      var p = new Player(mockScene, 5, 5);
      var ok = p.move(DIRECTIONS.DOWN);
      expect(ok).toBe(true);
      expect(p.x).toBe(5);
      expect(p.y).toBe(6);
    });

    it('blocks movement into WALL tile', () => {
      var p = new Player(mockScene, 1, 1);
      var ok = p.move(DIRECTIONS.LEFT);   // x=0 is WALL
      expect(ok).toBe(false);
      expect(p.x).toBe(1);
      expect(p.y).toBe(1);
    });

    it('blocks movement out of bounds (top edge)', () => {
      var p = new Player(mockScene, 5, 1);
      var ok = p.move(DIRECTIONS.UP);     // y=0 is WALL
      expect(ok).toBe(false);
      expect(p.x).toBe(5);
      expect(p.y).toBe(1);
    });

    it('updates direction even when movement is blocked', () => {
      var p = new Player(mockScene, 1, 1);
      p.move(DIRECTIONS.LEFT);
      expect(p.direction).toEqual(DIRECTIONS.LEFT);
    });

    it('updates direction on successful move', () => {
      var p = new Player(mockScene, 5, 5);
      p.move(DIRECTIONS.DOWN);
      expect(p.direction).toEqual(DIRECTIONS.DOWN);
    });

    it('walks on FLOOR tiles', () => {
      mockTileMap[6 + 5 * MAP_W] = TILE_TYPES.FLOOR;
      var p = new Player(mockScene, 5, 5);
      var ok = p.move(DIRECTIONS.RIGHT);
      expect(ok).toBe(true);
      expect(p.x).toBe(6);
    });

    it('walks on PORTAL tiles', () => {
      mockTileMap[6 + 5 * MAP_W] = TILE_TYPES.PORTAL;
      var p = new Player(mockScene, 5, 5);
      var ok = p.move(DIRECTIONS.RIGHT);
      expect(ok).toBe(true);
      expect(p.x).toBe(6);
    });

    it('toggles walkFrame on each move', () => {
      var p = new Player(mockScene, 5, 5);
      expect(p.walkFrame).toBe(0);
      p.move(DIRECTIONS.RIGHT);
      expect(p.walkFrame).toBe(1);
      p.move(DIRECTIONS.RIGHT);
      expect(p.walkFrame).toBe(0);
      p.move(DIRECTIONS.RIGHT);
      expect(p.walkFrame).toBe(1);
    });
  });

  // ── Combat / Health ───────────────────────────────────────────────────────

  describe('takeDamage', () => {
    it('reduces HP by the given amount', () => {
      var p = new Player(mockScene, 5, 5);
      p.takeDamage(5);
      expect(p.hp).toBe(15);
    });

    it('clamps HP to a minimum of 0', () => {
      var p = new Player(mockScene, 5, 5);
      p.takeDamage(50);
      expect(p.hp).toBe(0);
    });
  });

  describe('heal', () => {
    it('restores HP', () => {
      var p = new Player(mockScene, 5, 5);
      p.takeDamage(10);
      p.heal(5);
      expect(p.hp).toBe(15);
    });

    it('does not exceed maxHp', () => {
      var p = new Player(mockScene, 5, 5);
      p.heal(10);  // already full
      expect(p.hp).toBe(20);
    });
  });

  describe('isAlive', () => {
    it('returns true when HP > 0', () => {
      var p = new Player(mockScene, 5, 5);
      expect(p.isAlive()).toBe(true);
    });

    it('returns false when HP is 0', () => {
      var p = new Player(mockScene, 5, 5);
      p.takeDamage(20);
      expect(p.isAlive()).toBe(false);
    });
  });

  // ── Inventory ─────────────────────────────────────────────────────────────

  describe('addTool / hasTool', () => {
    it('adds a tool to the inventory', () => {
      var p = new Player(mockScene, 5, 5);
      p.addTool({ id: 'martello', name: 'Martello' });
      expect(p.tools.length).toBe(1);
    });

    it('hasTool returns true when the tool exists', () => {
      var p = new Player(mockScene, 5, 5);
      p.addTool({ id: 'martello' });
      expect(p.hasTool('martello')).toBe(true);
    });

    it('hasTool returns false when the tool does not exist', () => {
      var p = new Player(mockScene, 5, 5);
      p.addTool({ id: 'martello' });
      expect(p.hasTool('chiave_acqua')).toBe(false);
    });
  });

  describe('addIdea', () => {
    it('adds an idea to the collection', () => {
      var p = new Player(mockScene, 5, 5);
      p.addIdea({ id: 'fiamma_iniziale', name: 'Fiamma Iniziale' });
      expect(p.ideas.length).toBe(1);
    });
  });

  // ── Serialization ─────────────────────────────────────────────────────────

  describe('save / load', () => {
    it('save returns all player properties', () => {
      var p = new Player(mockScene, 5, 3);
      p.addTool({ id: 'martello' });
      p.addIdea({ id: 'fiamma_iniziale' });
      p.takeDamage(3);

      var data = p.save();

      expect(data.x).toBe(5);
      expect(data.y).toBe(3);
      expect(data.hp).toBe(17);
      expect(data.maxHp).toBe(20);
      expect(data.tools).toEqual([{ id: 'martello' }]);
      expect(data.ideas).toEqual([{ id: 'fiamma_iniziale' }]);
    });

    it('load restores all properties', () => {
      var p = new Player(mockScene, 0, 0);
      p.load({
        x: 10,
        y: 7,
        direction: { x: 1, y: 0 },
        hp: 15,
        maxHp: 20,
        tools: [{ id: 'martello' }],
        ideas: [{ id: 'fiamma_iniziale' }],
      });

      expect(p.x).toBe(10);
      expect(p.y).toBe(7);
      expect(p.direction).toEqual({ x: 1, y: 0 });
      expect(p.hp).toBe(15);
      expect(p.maxHp).toBe(20);
      expect(p.tools).toEqual([{ id: 'martello' }]);
      expect(p.ideas).toEqual([{ id: 'fiamma_iniziale' }]);
    });

    it('save / load roundtrip preserves full state', () => {
      var p = new Player(mockScene, 5, 3);
      p.move(DIRECTIONS.RIGHT);
      p.move(DIRECTIONS.DOWN);
      p.takeDamage(4);
      p.addTool({ id: 'martello' });
      p.addTool({ id: 'chiave_acqua' });
      p.addIdea({ id: 'fiamma_iniziale' });

      var data  = p.save();
      var p2    = new Player(mockScene, 0, 0);
      p2.load(data);

      expect(p2.x).toBe(6);
      expect(p2.y).toBe(4);
      expect(p2.hp).toBe(16);
      expect(p2.maxHp).toBe(20);
      expect(p2.tools.length).toBe(2);
      expect(p2.tools[0].id).toBe('martello');
      expect(p2.tools[1].id).toBe('chiave_acqua');
      expect(p2.ideas.length).toBe(1);
      expect(p2.ideas[0].id).toBe('fiamma_iniziale');
    });

    it('load handles missing tools/ideas gracefully', () => {
      var p = new Player(mockScene, 0, 0);
      p.load({
        x: 5, y: 3,
        direction: { x: 0, y: -1 },
        hp: 20, maxHp: 20,
      });

      expect(p.tools).toEqual([]);
      expect(p.ideas).toEqual([]);
    });
  });
});

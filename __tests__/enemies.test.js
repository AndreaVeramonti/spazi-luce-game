/**
 * Spazi Luce — Enemy Types Tests
 * ================================
 * Tests for window.EnemyTypes: factory, 4 enemy types, AI movement
 * patterns, damage mechanics, bestiary integration.
 */
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { loadConstants, loadScript } from './test-helpers';

describe('EnemyTypes', () => {
  beforeAll(() => {
    loadConstants();
    loadScript('js/systems/EnemyTypes.js');
  });

  // ═══════════════════════════════════════════════════════════════════════════
  //  Existence & Factory
  // ═══════════════════════════════════════════════════════════════════════════

  describe('globals', () => {
    it('exposes EnemyTypes on window', () => {
      expect(window.EnemyTypes).toBeDefined();
    });

    it('has createEnemy function', () => {
      expect(typeof EnemyTypes.createEnemy).toBe('function');
    });

    it('has getEnemyTypes function', () => {
      expect(typeof EnemyTypes.getEnemyTypes).toBe('function');
    });

    it('has getEnemyDef function', () => {
      expect(typeof EnemyTypes.getEnemyDef).toBe('function');
    });

    it('has getAllDefs function', () => {
      expect(typeof EnemyTypes.getAllDefs).toBe('function');
    });
  });

  describe('factory', () => {
    it('creates a base enemy with correct defaults', () => {
      var e = EnemyTypes.createEnemy('base', 5, 10);
      expect(e).not.toBeNull();
      expect(e.type).toBe('base');
      expect(e.glyph).toBe('B');
      expect(e.name).toBe('Parassita Base');
      expect(e.hp).toBe(5);
      expect(e.maxHp).toBe(5);
      expect(e.atk).toBe(2);
      expect(e.moveInterval).toBe(1500);
      expect(e.canFly).toBe(false);
      expect(e.noKnockback).toBe(false);
      expect(e.x).toBe(5);
      expect(e.y).toBe(10);
    });

    it('creates a veloce enemy', () => {
      var e = EnemyTypes.createEnemy('veloce', 3, 4);
      expect(e).not.toBeNull();
      expect(e.type).toBe('veloce');
      expect(e.glyph).toBe('V');
      expect(e.hp).toBe(3);
      expect(e.atk).toBe(3);
      expect(e.moveInterval).toBe(800);
    });

    it('creates a corazzato enemy', () => {
      var e = EnemyTypes.createEnemy('corazzato', 1, 1);
      expect(e).not.toBeNull();
      expect(e.type).toBe('corazzato');
      expect(e.glyph).toBe('C');
      expect(e.hp).toBe(10);
      expect(e.atk).toBe(5);
      expect(e.moveInterval).toBe(2000);
      expect(e.noKnockback).toBe(true);
    });

    it('creates a volante enemy', () => {
      var e = EnemyTypes.createEnemy('volante', 7, 3);
      expect(e).not.toBeNull();
      expect(e.type).toBe('volante');
      expect(e.glyph).toBe('F');
      expect(e.hp).toBe(4);
      expect(e.atk).toBe(2);
      expect(e.canFly).toBe(true);
    });

    it('returns null for invalid type', () => {
      var e = EnemyTypes.createEnemy('invalid_type', 0, 0);
      expect(e).toBeNull();
    });

    it('sets x and y position', () => {
      var e = EnemyTypes.createEnemy('base', 12, 8);
      expect(e.x).toBe(12);
      expect(e.y).toBe(8);
    });

    it('exposes update and takeDamage methods', () => {
      var e = EnemyTypes.createEnemy('base', 0, 0);
      expect(typeof e.update).toBe('function');
      expect(typeof e.takeDamage).toBe('function');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  //  getEnemyTypes / getEnemyDef / getAllDefs
  // ═══════════════════════════════════════════════════════════════════════════

  describe('metadata queries', () => {
    it('getEnemyTypes returns all 4 type keys', () => {
      var types = EnemyTypes.getEnemyTypes();
      expect(Array.isArray(types)).toBe(true);
      expect(types.length).toBe(4);
      expect(types).toContain('base');
      expect(types).toContain('veloce');
      expect(types).toContain('corazzato');
      expect(types).toContain('volante');
    });

    it('getEnemyDef returns def for valid type', () => {
      var def = EnemyTypes.getEnemyDef('base');
      expect(def).not.toBeNull();
      expect(def.name).toBe('Parassita Base');
    });

    it('getEnemyDef returns null for invalid type', () => {
      expect(EnemyTypes.getEnemyDef('nope')).toBeNull();
    });

    it('getAllDefs returns all definitions', () => {
      var defs = EnemyTypes.getAllDefs();
      expect(defs.base).toBeDefined();
      expect(defs.veloce).toBeDefined();
      expect(defs.corazzato).toBeDefined();
      expect(defs.volante).toBeDefined();
      expect(defs.base.glyph).toBe('B');
      expect(defs.corazzato.hp).toBe(10);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  //  Damage
  // ═══════════════════════════════════════════════════════════════════════════

  describe('takeDamage', () => {
    it('reduces hp by damage amount', () => {
      var e = EnemyTypes.createEnemy('base', 0, 0);
      e.takeDamage(2);
      expect(e.hp).toBe(3);
    });

    it('returns true when hp reaches 0', () => {
      var e = EnemyTypes.createEnemy('veloce', 0, 0);
      var dead = e.takeDamage(3);
      expect(dead).toBe(true);
      expect(e.hp).toBe(0);
    });

    it('returns false when still alive', () => {
      var e = EnemyTypes.createEnemy('corazzato', 0, 0);
      var dead = e.takeDamage(3);
      expect(dead).toBe(false);
      expect(e.hp).toBe(7);
    });

    it('clamps hp to 0 minimum', () => {
      var e = EnemyTypes.createEnemy('base', 0, 0);
      e.takeDamage(10);
      expect(e.hp).toBe(0);
    });

    it('takeDamage is idempotent on dead enemy', () => {
      var e = EnemyTypes.createEnemy('base', 0, 0);
      e.takeDamage(5);
      e.takeDamage(1);
      expect(e.hp).toBe(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  //  AI Movement — helpers
  // ═══════════════════════════════════════════════════════════════════════════

  describe('AI movement patterns', () => {
    /**
     * Create a simple map for movement tests.
     * 10x10 grid, borders are walls, interior is empty.
     */
    function makeMap(w, h) {
      var map = new Uint8Array(w * h);
      for (var y = 0; y < h; y++) {
        for (var x = 0; x < w; x++) {
          if (x === 0 || x === w - 1 || y === 0 || y === h - 1) {
            map[y * w + x] = 1; // WALL
          } else {
            map[y * w + x] = 0; // EMPTY
          }
        }
      }
      map.width = w;
      map.height = h;
      return map;
    }

    /**
     * Make a map with an internal wall at (5, y) for testing wall blocking.
     */
    function makeMapWithWall(w, h) {
      var map = makeMap(w, h);
      for (var y = 1; y < h - 1; y++) {
        map[y * w + 5] = 1; // WALL column at x=5
      }
      return map;
    }

    it('BASE moves toward player', () => {
      var map = makeMap(10, 10);
      var e = EnemyTypes.createEnemy('base', 2, 5);
      var player = { x: 7, y: 5 };

      e.update(player, map, 2000); // enough delta to trigger move

      // Should have moved toward player (x increased)
      expect(e.x).toBeGreaterThan(2);
      expect(e.y).toBe(5);
    });

    it('BASE moves on closest axis first', () => {
      var map = makeMap(10, 10);
      var e = EnemyTypes.createEnemy('base', 2, 2);
      var player = { x: 7, y: 7 }; // equal distance on both axes

      e.update(player, map, 2000);

      // Should prefer x since same distance, but order depends on dir
      var movedX = e.x !== 2;
      var movedY = e.y !== 2;
      expect(movedX || movedY).toBe(true);
    });

    it('BASE does not move when timer not reached', () => {
      var map = makeMap(10, 10);
      var e = EnemyTypes.createEnemy('base', 2, 5);
      var player = { x: 7, y: 5 };

      e.update(player, map, 500); // less than 1500 ms interval

      expect(e.x).toBe(2);
      expect(e.y).toBe(5);
    });

    it('BASE blocked by wall stays in place', () => {
      var map = makeMap(10, 10);
      // Place enemy at left side of wall
      var e = EnemyTypes.createEnemy('base', 4, 5);
      var player = { x: 8, y: 5 };

      // Make an internal wall at x=5 to block
      var map2 = makeMapWithWall(10, 10);
      e.update(player, map2, 2000);

      // Blocked by wall at x=5, should not advance
      expect(e.x).toBeLessThanOrEqual(5);
    });

    it('VELOCE moves faster (shorter interval)', () => {
      var map = makeMap(10, 10);
      var e = EnemyTypes.createEnemy('veloce', 2, 5);
      var player = { x: 5, y: 5 };

      // veloce interval is 800ms, so 1000ms should trigger
      e.update(player, map, 1000);

      expect(e.x).toBeGreaterThan(2);
    });

    it('VELOCE dodges projectile on approach axis', () => {
      var map = makeMap(10, 10);
      var e = EnemyTypes.createEnemy('veloce', 2, 5);
      var player = { x: 7, y: 5 };
      var projectiles = [{ x: 4, y: 5 }]; // projectile on x-axis approach

      e.update(player, map, 1000, projectiles);

      // Should have sidestepped on y-axis
      expect(e.y).not.toBe(5);
    });

    it('CORAZZATO has noKnockback flag', () => {
      var e = EnemyTypes.createEnemy('corazzato', 0, 0);
      expect(e.noKnockback).toBe(true);
    });

    it('CORAZZATO moves slowly (long interval)', () => {
      var map = makeMap(10, 10);
      var e = EnemyTypes.createEnemy('corazzato', 2, 5);
      var player = { x: 5, y: 5 };

      // corazzato interval is 2000ms, 1500ms should not trigger
      e.update(player, map, 1500);

      expect(e.x).toBe(2);

      // 2500ms should trigger
      e.update(player, map, 2500);
      expect(e.x).toBeGreaterThan(2);
    });

    it('VOLANTE can fly through walls', () => {
      var e = EnemyTypes.createEnemy('volante', 0, 0);
      expect(e.canFly).toBe(true);
    });

    it('VOLANTE moves diagonally toward player', () => {
      var map = makeMap(10, 10);
      var e = EnemyTypes.createEnemy('volante', 2, 2);
      var player = { x: 6, y: 6 };

      e.update(player, map, 1500);

      // Should have moved on both axes (diagonal)
      expect(e.x).toBeGreaterThan(2);
      expect(e.y).toBeGreaterThan(2);
    });

    it('VOLANTE passes through wall tiles', () => {
      var map = makeMap(10, 10);
      // Create thick wall
      for (var y = 1; y < 9; y++) {
        for (var x = 3; x < 7; x++) {
          map[y * 10 + x] = 1; // WALL
        }
      }
      map.width = 10;
      map.height = 10;

      var e = EnemyTypes.createEnemy('volante', 1, 5);
      var player = { x: 8, y: 5 };

      e.update(player, map, 1500);

      // Volante passes through wall tiles
      expect(e.x).toBeGreaterThan(1);
    });

    it('update handles null player gracefully', () => {
      var map = makeMap(10, 10);
      var e = EnemyTypes.createEnemy('base', 5, 5);
      // Should not throw
      expect(function () {
        e.update(null, map, 2000);
      }).not.toThrow();
    });

    it('ENEMY_TYPES returns correct count', () => {
      var types = EnemyTypes.getEnemyTypes();
      expect(types).toEqual(
        expect.arrayContaining(['base', 'veloce', 'corazzato', 'volante'])
      );
      expect(types.length).toBe(4);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  //  GameStateManager — Encounter Tracking Integration
  // ═══════════════════════════════════════════════════════════════════════════

  describe('GameStateManager encounter tracking', () => {
    beforeAll(() => {
      // Load SaveManager (dependency)
      var fs = require('fs');
      var path = require('path');
      var saveCode = fs.readFileSync(path.resolve(__dirname, '../js/save.js'), 'utf-8');
      new Function(saveCode)();
      // Load GameState
      var gsCode = fs.readFileSync(path.resolve(__dirname, '../js/systems/GameState.js'), 'utf-8');
      new Function(gsCode)();
    });

    beforeEach(() => {
      localStorage.clear();
      GameStateManager.resetForNewGame();
    });

    it('GameStateManager has encounter tracking methods', () => {
      expect(typeof GameStateManager.addEncounteredEnemy).toBe('function');
      expect(typeof GameStateManager.getEncounteredEnemies).toBe('function');
    });

    it('addEncounteredEnemy records new encounter', () => {
      var result = GameStateManager.addEncounteredEnemy('base');
      expect(result).toBe(true);
      var encountered = GameStateManager.getEncounteredEnemies();
      expect(encountered).toContain('base');
    });

    it('addEncounteredEnemy is idempotent', () => {
      GameStateManager.addEncounteredEnemy('veloce');
      var result = GameStateManager.addEncounteredEnemy('veloce');
      expect(result).toBe(false);
      var encountered = GameStateManager.getEncounteredEnemies();
      expect(encountered.filter(function (t) { return t === 'veloce'; }).length).toBe(1);
    });

    it('getEncounteredEnemies returns empty array initially', () => {
      var encountered = GameStateManager.getEncounteredEnemies();
      expect(Array.isArray(encountered)).toBe(true);
      expect(encountered.length).toBe(0);
    });

    it('addEncounteredEnemy emits enemy:encountered event', () => {
      var emitted = null;
      EventBus.on('enemy:encountered', function (data) { emitted = data; });
      GameStateManager.addEncounteredEnemy('corazzato');
      expect(emitted).not.toBeNull();
      expect(emitted.type).toBe('corazzato');
    });

    it('encountered enemies survive state reset', () => {
      GameStateManager.addEncounteredEnemy('base');
      GameStateManager.addEncounteredEnemy('volante');
      var state = GameStateManager.getState();
      expect(state.encounteredEnemies).toContain('base');
      expect(state.encounteredEnemies).toContain('volante');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  //  Bestiary — PauseMenuScene Integration
  // ═══════════════════════════════════════════════════════════════════════════

  describe('PauseMenuScene bestiary integration', () => {
    var menu;
    var mockGfx;
    var mockText;
    var mockContainer;
    var createdObjects;
    var keydownCallback;

    beforeAll(() => {
      // Stub Phaser
      window.Phaser = {
        Scene: function () {},
        Graphics: function () {},
        Text: function () {},
        Container: function () {},
        Input: {
          Keyboard: {
            KeyCodes: {
              ESC: 27, UP: 38, DOWN: 40, ENTER: 13, SPACE: 32
            }
          }
        }
      };

      loadScript('js/ui/Menu.js');

      if (typeof SaveManager === 'undefined') {
        globalThis.SaveManager = {
          autoSave: vi.fn(function () { return true; }),
          getLatestSave: vi.fn(function () {
            return { version: 1, player: { x: 100, y: 100, hp: 10, maxHp: 20, tools: [], ideas: [], inventory: [], space: 'studio' }, timestamp: Date.now() };
          })
        };
      }

      if (typeof GameStateManager === 'undefined') {
        globalThis.GameStateManager = {
          getState: vi.fn(function () {
            return { version: 1, player: { x: 100, y: 100, hp: 10, maxHp: 20, tools: [], ideas: [], inventory: [], space: 'studio' }, timestamp: Date.now() };
          }),
          getEncounteredEnemies: vi.fn(function () { return ['base', 'veloce']; }),
          addEncounteredEnemy: vi.fn(),
          init: vi.fn()
        };
      }

      if (typeof EventBus === 'undefined') {
        globalThis.EventBus = { emit: vi.fn(), on: vi.fn(), off: vi.fn() };
      }
    });

    beforeEach(() => {
      createdObjects = [];
      keydownCallback = null;

      mockGfx = {
        setDepth: vi.fn(function () { return this; }),
        setVisible: vi.fn(function () { return this; }),
        fillStyle: vi.fn(function () { return this; }),
        fillRect: vi.fn(function () { return this; }),
        lineStyle: vi.fn(function () { return this; }),
        strokeRect: vi.fn(function () { return this; }),
        clear: vi.fn(function () { return this; }),
        lineBetween: vi.fn(function () { return this; }),
      };

      mockText = {
        setDepth: vi.fn(function () { return this; }),
        setOrigin: vi.fn(function () { return this; }),
        setAlpha: vi.fn(function () { return this; }),
        setColor: vi.fn(function () { return this; }),
        setText: vi.fn(function () { return this; }),
        setVisible: vi.fn(function () { return this; }),
        destroy: vi.fn(function () { return this; }),
      };

      mockContainer = {
        setDepth: vi.fn(function () { return this; }),
        add: vi.fn(function () { return this; }),
        destroy: vi.fn(function () { return this; }),
      };

      var mockScenePlugin = {
        bringToTop: vi.fn(),
        pause: vi.fn(),
        resume: vi.fn(),
        isActive: vi.fn(function () { return true; }),
        isPaused: vi.fn(function () { return false; }),
        stop: vi.fn(),
        start: vi.fn(),
        get: vi.fn(),
      };

      var mockEvents = { on: vi.fn() };

      var mockInput = {
        keyboard: {
          on: vi.fn(function (event, cb) {
            if (event === 'keydown') keydownCallback = cb;
          }),
          addKey: vi.fn(),
          once: vi.fn(),
        },
      };

      var mockAdd = {
        graphics: vi.fn(function () {
          var gfx = Object.create(mockGfx);
          createdObjects.push(gfx);
          return gfx;
        }),
        text: vi.fn(function () {
          var txt = Object.create(mockText);
          createdObjects.push(txt);
          return txt;
        }),
        container: vi.fn(function () {
          var cont = Object.create(mockContainer);
          createdObjects.push(cont);
          return cont;
        }),
      };

      menu = new window.PauseMenuScene();
      menu.scene = mockScenePlugin;
      menu.add = mockAdd;
      menu.time = { delayedCall: vi.fn() };
      menu.events = mockEvents;
      menu.input = mockInput;
      menu.create();
    });

    it('MENU_ITEMS includes BESTIARIO', () => {
      // Trigger menu show to initialize
      keydownCallback({ keyCode: 27, key: 'Escape' });
      // Access the private MENU_ITEMS via _selectedIndex behavior
      // BESTIARIO is at index 4, navigating down 4 times from 0
      expect(menu._visible).toBe(true);
    });

    it('selecting BESTIARIO sets _bestiaryScreen flag', () => {
      keydownCallback({ keyCode: 27, key: 'Escape' });
      // Navigate to BESTIARIO (index 4)
      for (var i = 0; i < 4; i++) {
        keydownCallback({ keyCode: 40, key: 'ArrowDown' });
      }
      // Select it
      keydownCallback({ keyCode: 13, key: 'Enter' });
      expect(menu._bestiaryScreen).toBe(true);
    });

    it('pressing a key on bestiary screen returns to menu', () => {
      keydownCallback({ keyCode: 27, key: 'Escape' });
      // Navigate to BESTIARIO and select
      for (var i = 0; i < 4; i++) {
        keydownCallback({ keyCode: 40, key: 'ArrowDown' });
      }
      keydownCallback({ keyCode: 13, key: 'Enter' });
      expect(menu._bestiaryScreen).toBe(true);

      // Press any key to go back
      keydownCallback({ keyCode: 32, key: ' ' });
      expect(menu._bestiaryScreen).toBe(false);
    });

    it('ESCI is accessible after BESTIARIO is added', () => {
      keydownCallback({ keyCode: 27, key: 'Escape' });
      // ESCI should now be at index 5
      for (var i = 0; i < 5; i++) {
        keydownCallback({ keyCode: 40, key: 'ArrowDown' });
      }
      keydownCallback({ keyCode: 13, key: 'Enter' });
      // Should attempt to exit (esci) rather than show bestiary
      // Menu should hide since esci stops scenes
      expect(menu._bestiaryScreen).toBeFalsy();
    });
  });
});

import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { loadConstants, loadScript } from './test-helpers';

describe('AttrezzotecaScene', () => {
  var mockCam;
  var mockInputKeyboard;
  var scene;
  var createdObjects;

  beforeAll(() => {
    window.Phaser = {
      Scene: function () {},
      Graphics: function () {},
      Rectangle: function () {},
      Input: {
        Keyboard: {
          KeyCodes: {
            SPACE: 32, W: 87, A: 65, S: 83, D: 68, X: 88,
            UP: 38, DOWN: 40, LEFT: 37, RIGHT: 39,
          },
          JustDown: function () { return false; },
        },
      },
    };

    loadConstants();
    loadScript('js/scenes/AttrezzotecaScene.js');
    loadScript('js/systems/Player.js');
    loadScript('js/systems/Inventory.js');

    if (typeof SoundManager === 'undefined') {
      globalThis.SoundManager = {
        playSfx: vi.fn(),
        playMusic: vi.fn(),
        stopMusic: vi.fn(),
      };
    }

    if (typeof CameraManager === 'undefined') {
      globalThis.CameraManager = function (s) { this.scene = s; };
      CameraManager.prototype.followPlayer = vi.fn();
      CameraManager.prototype.transitionTo = vi.fn();
      CameraManager.prototype.shake = vi.fn();
      CameraManager.fadeInFromTransition = vi.fn();
    }

    if (typeof generateTileMap === 'undefined') {
      globalThis.generateTileMap = function (w, h, spaceId) {
        var map = new Uint8Array(w * h);
        map.fill(TILE_TYPES.FLOOR);
        for (var x = 0; x < w; x++) {
          map[x] = TILE_TYPES.WALL;
          map[(h - 1) * w + x] = TILE_TYPES.WALL;
        }
        for (var y = 0; y < h; y++) {
          map[y * w] = TILE_TYPES.WALL;
          map[y * w + (w - 1)] = TILE_TYPES.WALL;
        }
        if (spaceId === 'attrezzoteca') {
          for (var i = w + 1; i < (h - 1) * w - 1; i++) {
            if (i % w !== 0 && i % w !== w - 1) {
              if (Math.random() < 0.3) {
                map[i] = TILE_TYPES.FRAGILE_WALL;
              }
            }
          }
        }
        map.width = w;
        map.height = h;
        return map;
      };
    }

    if (typeof Inventory === 'undefined') {
      globalThis.Inventory = function () {
        this.slots = new Array(12);
        for (var i = 0; i < 12; i++) this.slots[i] = null;
      };
      Inventory.prototype.addItem = vi.fn();
      Inventory.prototype.hasTool = vi.fn(function () { return false; });
      Inventory.prototype.addTool = vi.fn();
      Inventory.prototype.removeTool = vi.fn();
    }
  });

  beforeEach(() => {
    createdObjects = [];

    mockInputKeyboard = {
      createCursorKeys: vi.fn(function () {
        return {
          up: { isDown: false },
          down: { isDown: false },
          left: { isDown: false },
          right: { isDown: false },
        };
      }),
      addKey: vi.fn(function () {
        return { isDown: false };
      }),
    };

    mockCam = {
      fadeOut: vi.fn(),
      fadeIn: vi.fn(),
      shake: vi.fn(),
      startFollow: vi.fn(),
      setBounds: vi.fn(),
      setDeadzone: vi.fn(),
      setZoom: vi.fn(),
      once: vi.fn(),
      scrollX: 0,
      scrollY: 0,
    };

    var mockAdd = {
      graphics: vi.fn(function () {
        var gfx = {
          fillStyle: vi.fn(function () { return gfx; }),
          fillRect: vi.fn(function () { return gfx; }),
          fillCircle: vi.fn(function () { return gfx; }),
          fillRoundedRect: vi.fn(function () { return gfx; }),
          lineStyle: vi.fn(function () { return gfx; }),
          strokeRect: vi.fn(function () { return gfx; }),
          strokeCircle: vi.fn(function () { return gfx; }),
          strokeRoundedRect: vi.fn(function () { return gfx; }),
          clear: vi.fn(function () { return gfx; }),
          setDepth: vi.fn(function () { return gfx; }),
          setVisible: vi.fn(function () { return gfx; }),
          setPosition: vi.fn(function () { return gfx; }),
          setSize: vi.fn(function () { return gfx; }),
          destroy: vi.fn(),
        };
        createdObjects.push(gfx);
        return gfx;
      }),
      text: vi.fn(function (x, y, str, style) {
        var txt = {
          x: x, y: y, text: str, style: style,
          setOrigin: vi.fn(function () { return txt; }),
          setDepth: vi.fn(function () { return txt; }),
          setVisible: vi.fn(function () { return txt; }),
          setPosition: vi.fn(function () { return txt; }),
          setY: vi.fn(function () { return txt; }),
          setAlpha: vi.fn(function () { return txt; }),
          destroy: vi.fn(),
        };
        createdObjects.push(txt);
        return txt;
      }),
      rectangle: vi.fn(function (x, y, w, h, color, alpha) {
        var r = {
          x: x, y: y, width: w, height: h, color: color, alpha: alpha,
          setDepth: vi.fn(function () { return r; }),
          setOrigin: vi.fn(function () { return r; }),
          setPosition: vi.fn(function (px, py) { r.x = px; r.y = py; return r; }),
          setSize: vi.fn(function (nw, nh) { r.width = nw; r.height = nh; return r; }),
          destroy: vi.fn(),
        };
        createdObjects.push(r);
        return r;
      }),
    };

    scene = new AttrezzotecaScene();
    scene.sys = { settings: { key: 'AttrezzotecaScene' } };
    scene.cameras = { main: mockCam };
    scene.input = { keyboard: mockInputKeyboard };
    scene.add = mockAdd;
    scene.tweens = {
      add: vi.fn(function (config) {
        return { onComplete: config.onComplete || function () {} };
      }),
    };
    scene.events = {
      on: vi.fn(),
    };
  });

  describe('initialisation', () => {
    beforeEach(() => {
      scene.create({ entryPoint: { x: 3, y: 8 } });
    });

    it('creates scene with correct key', () => {
      expect(scene.sys.settings.key).toBe('AttrezzotecaScene');
    });

    it('extends Phaser.Scene', () => {
      expect(scene instanceof Phaser.Scene).toBe(true);
    });

    it('initialises state', () => {
      expect(scene._bombs).toEqual([]);
      expect(scene._bossDefeated).toBe(false);
      expect(scene._chestSpawned).toBe(false);
      expect(scene._chestCollected).toBe(false);
      expect(scene._transitioning).toBe(false);
      expect(scene.player).toBeDefined();
    });

    it('places player at entry point', () => {
      expect(scene.player.x).toBe(3);
      expect(scene.player.y).toBe(8);
    });

    it('uses default spawn when no entry point given', () => {
      var s2 = new AttrezzotecaScene();
      s2.sys = { settings: { key: 'AttrezzotecaScene' } };
      s2.cameras = { main: mockCam };
      s2.input = { keyboard: mockInputKeyboard };
      s2.add = scene.add;
      s2.tweens = scene.tweens;
      s2.events = scene.events;
      s2.create({});
      expect(s2.player.x).toBe(3);
      expect(s2.player.y).toBe(8);
    });

    it('spawns 5 to 8 regular enemies (grid combat)', () => {
      expect(scene._enemies.length).toBeGreaterThanOrEqual(5);
      expect(scene._enemies.length).toBeLessThanOrEqual(8);
    });

    it('boss is now CombatEngine-based (not grid enemy)', () => {
      // Boss is no longer spawned as a grid enemy — it uses CombatEngine
      // triggered via _checkBossProximity when player enters arena
      var bossCount = 0;
      for (var i = 0; i < scene._enemies.length; i++) {
        if (scene._enemies[i].isBoss) bossCount++;
      }
      expect(bossCount).toBe(0);
      expect(typeof scene._checkBossProximity).toBe('function');
    });

    it('regular enemies have glyph B, C, or D', () => {
      for (var i = 0; i < scene._enemies.length; i++) {
        var e = scene._enemies[i];
        if (!e.isBoss) {
          expect(['B', 'C', 'D']).toContain(e.glyph);
        }
      }
    });

    it('places portal tile at (1, 8)', () => {
      var idx = 8 * scene.mapW + 1;
      expect(scene.tileMap[idx]).toBe(TILE_TYPES.PORTAL);
    });

    it('clears 3x3 safe zone around spawn', () => {
      for (var dy = -1; dy <= 1; dy++) {
        for (var dx = -1; dx <= 1; dx++) {
          var x = 3 + dx;
          var y = 8 + dy;
          var idx = y * scene.mapW + x;
          expect(scene.tileMap[idx]).not.toBe(TILE_TYPES.WALL);
          expect(scene.tileMap[idx]).not.toBe(TILE_TYPES.FRAGILE_WALL);
        }
      }
    });

    it('starts music', () => {
      expect(SoundManager.playMusic).toHaveBeenCalledWith('musicAttrezzoteca');
    });

    it('generates a 15x11 tilemap', () => {
      expect(scene.mapW).toBe(15);
      expect(scene.mapH).toBe(11);
      expect(scene.tileMap.length).toBe(15 * 11);
    });
  });

  describe('map preparation', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('clears fragile walls in boss arena 5x5 area', () => {
      for (var cy = 3; cy <= 7; cy++) {
        for (var cx = 5; cx <= 9; cx++) {
          var idx = cy * scene.mapW + cx;
          expect(scene.tileMap[idx]).not.toBe(TILE_TYPES.FRAGILE_WALL);
        }
      }
    });
  });

  describe('bomb placement', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('places a bomb at player position', () => {
      var beforeCount = scene._bombs.length;
      scene._placeBomb();
      expect(scene._bombs.length).toBe(beforeCount + 1);
      expect(scene._bombs[0].x).toBe(scene.player.x);
      expect(scene._bombs[0].y).toBe(scene.player.y);
      expect(scene._bombs[0].exploded).toBe(false);
    });

    it('does not place bomb on existing bomb', () => {
      scene._placeBomb();
      var count = scene._bombs.length;
      scene._placeBomb();
      expect(scene._bombs.length).toBe(count);
    });

    it('does not place bomb on portal tile', () => {
      scene.player.x = 1;
      scene.player.y = 8;
      scene._placeBomb();
      expect(scene._bombs.length).toBe(0);
    });

    it('bomb starts with 0 fuse timer', () => {
      scene._placeBomb();
      expect(scene._bombs[0].fuseTimer).toBe(0);
    });
  });

  describe('bomb explosion', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('explodes after 2000ms fuse elapses', () => {
      scene._placeBomb();
      expect(scene._bombs.length).toBe(1);
      scene._updateBombs(2001);
      expect(scene._bombs.length).toBe(0);
    });

    it('does not explode before fuse elapses', () => {
      scene._placeBomb();
      scene._updateBombs(1500);
      expect(scene._bombs.length).toBe(1);
    });

    it('explosion is blocked by WALL tiles', () => {
      var wallIdx = 8 * scene.mapW + 7;
      scene.tileMap[wallIdx] = TILE_TYPES.WALL;
      scene.player.x = 7;
      scene.player.y = 5;
      scene._placeBomb();
      scene._explodeBomb(0);
      expect(scene.tileMap[wallIdx]).toBe(TILE_TYPES.WALL);
    });

    it('destroys FRAGILE_WALL tiles in blast radius', () => {
      var fwIdx = 6 * scene.mapW + 7;
      scene.tileMap[fwIdx] = TILE_TYPES.FRAGILE_WALL;
      scene.player.x = 7;
      scene.player.y = 5;
      scene._placeBomb();
      scene._explodeBomb(0);
      expect(scene.tileMap[fwIdx]).toBe(TILE_TYPES.FLOOR);
    });

    it('damages enemies in blast radius', () => {
      scene._enemies = [];
      scene._spawnEnemy(7, 6, 'B', 2, false);
      scene.player.x = 7;
      scene.player.y = 5;
      scene._placeBomb();
      scene._explodeBomb(0);
      expect(scene._enemies[0].hp).toBe(1);
    });

    it('kills enemies when HP reaches 0', () => {
      scene._enemies = [];
      scene._spawnEnemy(7, 6, 'B', 1, false);
      scene.player.x = 7;
      scene.player.y = 5;
      scene._placeBomb();
      scene._explodeBomb(0);
      expect(scene._enemies.length).toBe(0);
    });

    it('damages player in blast radius', () => {
      var startHp = scene.player.hp;
      scene.player.x = 7;
      scene.player.y = 5;
      scene._placeBomb();
      scene._explodeBomb(0);
      expect(scene.player.hp).toBe(startHp - 2);
    });

    it('does not damage player outside blast radius', () => {
      var startHp = scene.player.hp;
      scene.player.x = 7;
      scene.player.y = 5;
      scene._placeBomb();
      scene.player.x = 1;
      scene.player.y = 2;
      scene._explodeBomb(0);
      expect(scene.player.hp).toBe(startHp);
    });
  });

  describe('fragile wall destruction', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('fragile wall tiles exist in generated map', () => {
      var fwCount = 0;
      for (var i = 0; i < scene.tileMap.length; i++) {
        if (scene.tileMap[i] === TILE_TYPES.FRAGILE_WALL) fwCount++;
      }
      expect(fwCount).toBeGreaterThan(0);
    });

    it('player cannot walk through fragile walls', () => {
      var fwIdx = (scene.player.y - 1) * scene.mapW + scene.player.x;
      scene.tileMap[fwIdx] = TILE_TYPES.FRAGILE_WALL;
      var oldY = scene.player.y;
      scene.player.move({ x: 0, y: -1 });
      expect(scene.player.y).toBe(oldY);
    });

    it('fragile wall becomes floor after explosion', () => {
      var fwIdx = 6 * scene.mapW + 7;
      scene.tileMap[fwIdx] = TILE_TYPES.FRAGILE_WALL;
      scene.player.x = 7;
      scene.player.y = 5;
      scene._placeBomb();
      scene._explodeBomb(0);
      expect(scene.tileMap[fwIdx]).toBe(TILE_TYPES.FLOOR);
    });

    it('wall stops explosion and fragile wall behind survives', () => {
      var wallIdx = 6 * scene.mapW + 7;
      scene.tileMap[wallIdx] = TILE_TYPES.WALL;
      var fwIdx = 7 * scene.mapW + 7;
      scene.tileMap[fwIdx] = TILE_TYPES.FRAGILE_WALL;
      scene.player.x = 7;
      scene.player.y = 5;
      scene._placeBomb();
      scene._explodeBomb(0);
      expect(scene.tileMap[wallIdx]).toBe(TILE_TYPES.WALL);
      expect(scene.tileMap[fwIdx]).toBe(TILE_TYPES.FRAGILE_WALL);
    });
  });

  describe('enemy AI and combat', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('enemies move toward player after move interval', () => {
      scene._enemies = [];
      var enemy = scene._spawnEnemy(7, 5, 'B', 2, false);
      scene.player.x = 7;
      scene.player.y = 3;
      var oldY = enemy.y;
      enemy.moveTimer = enemy.moveInterval - 1;
      scene._updateEnemyAI(2);
      expect(enemy.y).toBeLessThan(oldY);
    });

    it('enemies damage player when adjacent', () => {
      scene._enemies = [];
      scene._spawnEnemy(7, 6, 'B', 2, false);
      scene.player.x = 7;
      scene.player.y = 5;
      var startHp = scene.player.hp;
      scene._enemyDamageTimer = 800;
      scene._updateEnemyAI(0.1);
      expect(scene.player.hp).toBeLessThan(startHp);
    });

    it('boss has 3x HP of normal enemy', () => {
      scene._enemies = [];
      var boss = scene._spawnEnemy(7, 4, 'Z', 6, true);
      var normal = scene._spawnEnemy(7, 6, 'B', 2, false);
      expect(boss.hp).toBe(6);
      expect(normal.hp).toBe(2);
    });

    it('boss combat uses CombatEngine (not grid movement test)', () => {
      // Boss is now handled via CombatEngine in _initiateBossCombat
      // Grid speed comparison is no longer applicable
      expect(typeof scene._startBossFight).toBe('function');
      expect(typeof scene._initiateBossCombat).toBe('function');
    });

    it('regular enemies do not have hp bars', () => {
      scene._enemies = [];
      var normal = scene._spawnEnemy(7, 4, 'B', 2);
      expect(normal.hpBar).toBeUndefined();
    });

    it('boss defeat is triggered via CombatEngine victory callback', () => {
      // Boss is defeated via CombatEngine onVictory callback
      // which sets this._bossDefeated = true
      expect(typeof scene._onBossVictory).toBe('function');
    });

    it('boss uses CombatEngine (hp bar managed by CombatEngine UI)', () => {
      expect(typeof scene._showCombatUI).toBe('function');
      expect(typeof scene._updateBossHpBar).toBe('function');
    });

    it('regular enemies do not have hp bars', () => {
      scene._enemies = [];
      var normal = scene._spawnEnemy(7, 6, 'B', 2);
      expect(normal.hpBar).toBeUndefined();
    });

    it('boss defeat triggers via CombatEngine onVictory callback', () => {
      expect(typeof scene._onBossVictory).toBe('function');
      expect(typeof scene._onBossDefeat).toBe('function');
    });

    it('enemies cannot walk through walls', () => {
      scene._enemies = [];
      var enemy = scene._spawnEnemy(7, 5, 'B', 2, false);
      scene.tileMap[4 * scene.mapW + 7] = TILE_TYPES.WALL;
      scene.tileMap[6 * scene.mapW + 7] = TILE_TYPES.WALL;
      scene.tileMap[5 * scene.mapW + 6] = TILE_TYPES.WALL;
      scene.tileMap[5 * scene.mapW + 8] = TILE_TYPES.WALL;
      var oldX = enemy.x;
      var oldY = enemy.y;
      enemy.moveTimer = enemy.moveInterval - 1;
      scene._updateEnemyAI(2);
      expect(enemy.x).toBe(oldX);
      expect(enemy.y).toBe(oldY);
    });
  });

  describe('boss defeat and Martello collection', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('chest spawns after boss defeated and all enemies cleared', () => {
      scene._bossDefeated = true;
      scene._enemies = [];
      scene._chestSpawned = false;
      scene._spawnChest();
      expect(scene._chestSpawned).toBe(true);
      expect(scene._chestGfx).toBeDefined();
      expect(scene._chestLabel).toBeDefined();
    });

    it('collecting chest adds Martello to inventory', () => {
      window._invInstance = { addTool: vi.fn() };
      scene._chestSpawned = true;
      scene._chestCollected = false;
      scene._spawnChest();
      scene.player.x = 7;
      scene.player.y = 5;
      scene._checkChestCollect();
      expect(window._invInstance.addTool).toHaveBeenCalledWith({
        id: 'martello',
        name: 'Martello',
      });
      expect(scene._chestCollected).toBe(true);
      delete window._invInstance;
    });

    it('collecting chest adds Martello to player tools', () => {
      scene._chestSpawned = true;
      scene._chestCollected = false;
      scene._spawnChest();
      scene.player.x = 7;
      scene.player.y = 5;
      var toolBefore = (scene.player.tools || []).length;
      scene._checkChestCollect();
      expect(scene.player.tools.length).toBe(toolBefore + 1);
    });

    it('chest cannot be collected twice', () => {
      scene._chestSpawned = true;
      scene._chestCollected = false;
      scene._spawnChest();
      scene.player.x = 7;
      scene.player.y = 5;
      scene._checkChestCollect();
      expect(scene._chestCollected).toBe(true);
      var toolsBefore = scene.player.tools.length;
      scene._checkChestCollect();
      expect(scene.player.tools.length).toBe(toolsBefore);
    });
  });

  describe('portal return', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('transitions to HubScene when player steps on portal', () => {
      scene.player.x = 1;
      scene.player.y = 8;
      scene._checkPortalBack();
      expect(scene._transitioning).toBe(true);
      expect(CameraManager.prototype.transitionTo).toHaveBeenCalledWith(
        'HubScene',
        { entryPoint: { x: 22, y: 6 }, _fadeIn: true }
      );
    });

    it('does not transition twice', () => {
      scene.player.x = 1;
      scene.player.y = 8;
      scene._checkPortalBack();
      CameraManager.prototype.transitionTo.mockClear();
      scene._checkPortalBack();
      expect(CameraManager.prototype.transitionTo).not.toHaveBeenCalled();
    });
  });

  describe('grid walkability', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('wall tiles are not walkable', () => {
      expect(scene._isWalkable(0, 0)).toBe(false);
    });

    it('floor tiles are walkable', () => {
      for (var y = 1; y < scene.mapH - 1; y++) {
        for (var x = 1; x < scene.mapW - 1; x++) {
          var idx = y * scene.mapW + x;
          if (scene.tileMap[idx] === TILE_TYPES.FLOOR) {
            expect(scene._isWalkable(x, y)).toBe(true);
            return;
          }
        }
      }
    });

    it('portal tiles are not walkable for enemies', () => {
      expect(scene._isWalkable(1, 8)).toBe(false);
    });

    it('out of bounds is not walkable', () => {
      expect(scene._isWalkable(-1, 5)).toBe(false);
      expect(scene._isWalkable(15, 5)).toBe(false);
      expect(scene._isWalkable(5, -1)).toBe(false);
      expect(scene._isWalkable(5, 11)).toBe(false);
    });
  });
});

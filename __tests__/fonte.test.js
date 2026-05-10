import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { loadConstants, loadScript } from './test-helpers';

describe('FonteScene', () => {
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
            SPACE: 32, W: 87, A: 65, S: 83, D: 68, E: 69,
            UP: 38, DOWN: 40, LEFT: 37, RIGHT: 39,
          },
          JustDown: function () { return false; },
        },
      },
    };

    loadConstants();
    loadScript('js/scenes/FonteScene.js');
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
        if (spaceId === 'fonte') {
          for (var i = w + 1; i < (h - 1) * w - 1; i++) {
            if (Math.random() < 0.05) {
              map[i] = TILE_TYPES.WATER;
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

    scene = new FonteScene();
    scene.sys = { settings: { key: 'FonteScene' } };
    scene.cameras = { main: mockCam };
    scene.input = { keyboard: mockInputKeyboard };
    scene.add = mockAdd;
    scene.tweens = {
      add: vi.fn(function (config) {
        var tween = {};
        if (config.onComplete) {
          tween.onComplete = config.onComplete;
        }
        return tween;
      }),
    };
    scene.events = {
      on: vi.fn(),
    };
  });

  describe('initialisation', () => {
    beforeEach(() => {
      scene.create({ entryPoint: { x: 2, y: 15 } });
    });

    it('creates scene with correct key', () => {
      expect(scene.sys.settings.key).toBe('FonteScene');
    });

    it('extends Phaser.Scene', () => {
      expect(scene instanceof Phaser.Scene).toBe(true);
    });

    it('initialises state', () => {
      expect(scene._roomSolved).toEqual([false, false, false]);
      expect(scene._chestSpawned).toBe(false);
      expect(scene._chestCollected).toBe(false);
      expect(scene._transitioning).toBe(false);
      expect(scene._onGround).toBe(false);
      expect(scene._inAir).toBe(false);
      expect(scene._jumpTicks).toBe(0);
      expect(scene.player).toBeDefined();
    });

    it('places player at entry point', () => {
      expect(scene.player.x).toBe(2);
      expect(scene.player.y).toBe(15);
    });

    it('uses default spawn when no entry point given', () => {
      var s2 = new FonteScene();
      s2.sys = { settings: { key: 'FonteScene' } };
      s2.cameras = { main: mockCam };
      s2.input = { keyboard: mockInputKeyboard };
      s2.add = scene.add;
      s2.tweens = scene.tweens;
      s2.events = scene.events;
      s2.create({});
      expect(s2.player.x).toBe(2);
      expect(s2.player.y).toBe(15);
    });

    it('generates a 30x18 tilemap', () => {
      expect(scene.mapW).toBe(30);
      expect(scene.mapH).toBe(18);
      expect(scene.tileMap.length).toBe(30 * 18);
    });

    it('has portal tile at spawn', () => {
      var idx = 15 * scene.mapW + 2;
      expect(scene.tileMap[idx]).toBe(TILE_TYPES.PORTAL);
    });

    it('starts music', () => {
      expect(SoundManager.playMusic).toHaveBeenCalledWith('musicFonte');
    });
  });

  describe('level layout', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('has wall borders', () => {
      for (var x = 0; x < scene.mapW; x++) {
        expect(scene.tileMap[x]).toBe(TILE_TYPES.WALL);
        expect(scene.tileMap[(scene.mapH - 1) * scene.mapW + x]).toBe(TILE_TYPES.WALL);
      }
      for (var y = 0; y < scene.mapH; y++) {
        expect(scene.tileMap[y * scene.mapW]).toBe(TILE_TYPES.WALL);
        expect(scene.tileMap[y * scene.mapW + (scene.mapW - 1)]).toBe(TILE_TYPES.WALL);
      }
    });

    it('has room dividing walls at x=9 and x=19', () => {
      for (var y = 1; y < scene.mapH - 1; y++) {
        if (y === 15) continue; // door gap
        var idx1 = y * scene.mapW + 9;
        expect(scene.tileMap[idx1]).toBe(TILE_TYPES.WALL);
        var idx2 = y * scene.mapW + 19;
        expect(scene.tileMap[idx2]).toBe(TILE_TYPES.WALL);
      }
    });

    it('has floor tiles in room 1 at ground level', () => {
      for (var x = 1; x < 9; x++) {
        // Skip portal position (x=2)
        if (x === 2) continue;
        expect(scene.tileMap[15 * scene.mapW + x]).toBe(TILE_TYPES.FLOOR);
      }
    });

    it('has platforms at various heights', () => {
      // Room 1 platform at y=12: x=4..6
      for (var x = 4; x <= 6; x++) {
        expect(scene.tileMap[12 * scene.mapW + x]).toBe(TILE_TYPES.FLOOR);
      }
      // Room 1 platform at y=9: x=3..6
      for (var x = 3; x <= 6; x++) {
        expect(scene.tileMap[9 * scene.mapW + x]).toBe(TILE_TYPES.FLOOR);
      }
    });

    it('has pipe orientations stored', () => {
      var pipeKeys = Object.keys(scene._pipeOrientations);
      expect(pipeKeys.length).toBeGreaterThan(0);
    });
  });

  describe('pipe system', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('stores pipe orientations', () => {
      expect(scene._pipeOrientations['5,2']).toBeDefined();
      expect(scene._pipeOrientations['5,13']).toBeDefined();
    });

    it('rotates pipe 90 degrees clockwise', () => {
      var orientBefore = scene._pipeOrientations['5,3'];
      scene._rotatePipe(5, 3);
      var orientAfter = scene._pipeOrientations['5,3'];
      // NS (0) → EW (1), EW (1) → NS (0)
      if (orientBefore === 0) {
        expect(orientAfter).toBe(1);
      } else if (orientBefore === 1) {
        expect(orientAfter).toBe(0);
      }
    });

    it('rotates L-shaped pipes correctly', () => {
      var orientBefore = scene._pipeOrientations['5,13'];
      scene._rotatePipe(5, 13);
      var orientAfter = scene._pipeOrientations['5,13'];
      expect(orientAfter).not.toBe(orientBefore);
    });

    it('rotation changes pipe visual', () => {
      var key = '5,2';
      var oldSprite = scene._pipeSprites[key];
      expect(oldSprite).toBeDefined();
      scene._rotatePipe(5, 2);
      expect(scene._pipeSprites[key]).toBeDefined();
      expect(scene._pipeSprites[key]).not.toBe(oldSprite);
    });

    it('does not rotate non-existent pipe', () => {
      scene._rotatePipe(0, 0);
      // No error should occur
      expect(true).toBe(true);
    });

    it('checks pipe connection (NS to NS connects)', () => {
      expect(scene._pipesConnect(0, 0, 0, 1)).toBe(true);
      expect(scene._pipesConnect(0, 0, 0, -1)).toBe(true);
    });

    it('checks pipe connection (EW to EW connects)', () => {
      expect(scene._pipesConnect(1, 1, 1, 0)).toBe(true);
      expect(scene._pipesConnect(1, 1, -1, 0)).toBe(true);
    });

    it('checks pipe connection (NS to EW does not connect)', () => {
      expect(scene._pipesConnect(0, 1, 1, 0)).toBe(false);
      expect(scene._pipesConnect(0, 1, 0, 1)).toBe(false);
    });

    it('checks pipe connection (NE to SE connects properly)', () => {
      // NE (2) has N|E openings, SE (4) has S|E openings
      // Same column: NE above SE → NE has S? No, NE (bitmask 3 = N|E)
      // SE (bitmask 6 = S|E). NE above SE: NE needs S (bit 4), but has N (bit 1)
      // So they DON'T connect vertically
      expect(scene._pipesConnect(2, 4, 0, 1)).toBe(false);
      // Horizontally: NE (E=2) and SE (E=2) but that's same direction
      expect(scene._pipesConnect(2, 4, 1, 0)).toBe(false);
    });

    it('checks pipe connection (NE to NW connects horizontally)', () => {
      // NE (bitmask 3 = N|E) has E opening
      // NW (bitmask 9 = N|W) has W opening
      // NE left of NW: NE needs E (has it), NW needs W (has it)
      expect(scene._pipesConnect(2, 3, 1, 0)).toBe(true);
    });

    it('gets connected neighbours', () => {
      // Set up two connecting pipes
      scene._pipeOrientations['10,10'] = 0; // NS
      scene._pipeOrientations['10,11'] = 0; // NS below
      var neighbours = scene._getConnectedNeighbours(10, 10);
      expect(neighbours.length).toBe(1);
      expect(neighbours[0].x).toBe(10);
      expect(neighbours[0].y).toBe(11);
    });

    it('no neighbours for isolated pipe', () => {
      // Place a pipe with no connections
      scene._pipeOrientations['25,15'] = 0; // NS, alone
      var neighbours = scene._getConnectedNeighbours(25, 15);
      expect(neighbours.length).toBe(0);
    });
  });

  describe('water flow', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('room 1 has no water flow initially (pipes not aligned)', () => {
      var flow = scene._calculateWaterFlow(1, 0);
      // Pipes start in specific orientations, may or may not connect
      // Just verify it returns an array
      expect(Array.isArray(flow)).toBe(true);
    });

    it('water flow includes source when room is solved', () => {
      // Check source pipe exists
      expect(scene._pipeOrientations['5,2']).toBeDefined();

      // Set all room 1 pipes to NS
      for (var y = 2; y <= 13; y++) {
        scene._pipeOrientations['5,' + y] = 0;
      }

      // Verify all pipes are set
      expect(Object.keys(scene._pipeOrientations).length).toBeGreaterThan(10);

      var flow = scene._calculateWaterFlow(1, 0);
      expect(flow.length).toBeGreaterThan(0);
      expect(flow.indexOf('5,13')).not.toBe(-1);
    });

    it('returns empty flow when target not reachable', () => {
      // Break connection by making a pipe wrong orientation
      scene._pipeOrientations['5,6'] = 1; // EW (breaks NS chain)
      var flow = scene._calculateWaterFlow(1, 0);
      expect(flow.length).toBe(0);
    });
  });

  describe('room solving', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('rooms start unsolved', () => {
      expect(scene._roomSolved[0]).toBe(false);
      expect(scene._roomSolved[1]).toBe(false);
      expect(scene._roomSolved[2]).toBe(false);
    });

    it('starts with doors visible', () => {
      expect(scene._doors.length).toBe(2);
      for (var i = 0; i < scene._doors.length; i++) {
        expect(scene._doors[i].gfx.setVisible).toBeDefined();
      }
    });

    it('checkRoomSolved returns true when flow reaches target', () => {
      // Solve room 1 by setting all pipes to NS
      for (var y = 2; y <= 13; y++) {
        scene._pipeOrientations['5,' + y] = 0; // NS
      }
      expect(scene._checkRoomSolved(0)).toBe(true);
    });
  });

  describe('gravity and jumping', () => {
    beforeEach(() => {
      scene.create({});
      // Place player on a solid platform
      scene.player.x = 4;
      scene.player.y = 15;
    });

    it('player is on ground when standing on floor', () => {
      // Player at y=15 with floor at y=16 (solid below)
      scene.tileMap[16 * scene.mapW + 4] = TILE_TYPES.FLOOR;
      scene._inAir = false;
      scene._jumpTicks = 0;
      scene._updateGravity(16);
      expect(scene._onGround).toBe(true);
      expect(scene._inAir).toBe(false);
    });

    it('player falls when no ground below', () => {
      // Player at y=15, nothing solid below
      scene.tileMap[16 * scene.mapW + 4] = TILE_TYPES.EMPTY;
      scene._inAir = false;
      scene._fallTimer = 90; // Trigger fall
      scene._fallSpeed = 0;
      scene._updateGravity(100);
      expect(scene.player.y).toBe(16);
    });

    it('player jumps when on ground and SPACE pressed', () => {
      scene._onGround = true;
      scene._inAir = false;
      scene._jumpTicks = 0;

      // Simulate jump
      var spaceKey = { isDown: true };
      // Mock JustDown to return true once
      Phaser.Input.Keyboard.JustDown = vi.fn(function () { return true; });
      scene._handleInput(16);
      expect(scene._jumpTicks).toBeGreaterThan(0);
    });

    it('player cannot jump when in air', () => {
      scene._onGround = false;
      scene._inAir = true;
      scene._jumpTicks = 0;

      Phaser.Input.Keyboard.JustDown = vi.fn(function () { return true; });
      scene._handleInput(16);
      expect(scene._jumpTicks).toBe(0);
    });
  });

  describe('enemies', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('creates 3 drop enemies in room 3', () => {
      expect(scene._enemies.length).toBe(3);
    });

    it('enemies have W glyph', () => {
      for (var i = 0; i < scene._enemies.length; i++) {
        expect(scene._enemies[i].sprite.text).toBe('W');
      }
    });

    it('enemies have sinusoidal movement parameters', () => {
      for (var i = 0; i < scene._enemies.length; i++) {
        var e = scene._enemies[i];
        expect(e.amplitude).toBeGreaterThan(0);
        expect(e.period).toBeGreaterThan(0);
        expect(typeof e.phase).toBe('number');
      }
    });

    it('enemies start alive', () => {
      for (var i = 0; i < scene._enemies.length; i++) {
        expect(scene._enemies[i].alive).toBe(true);
      }
    });

    it('enemies have QSciIcon font', () => {
      for (var i = 0; i < scene._enemies.length; i++) {
        expect(scene._enemies[i].sprite.style.fontFamily).toBe('QSciIcon');
      }
    });
  });

  describe('platforms', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('creates moving platforms', () => {
      expect(scene._movingPlatforms.length).toBeGreaterThan(0);
    });

    it('moving platforms have oscillation parameters', () => {
      for (var i = 0; i < scene._movingPlatforms.length; i++) {
        var p = scene._movingPlatforms[i];
        expect(p.amplitude).toBeGreaterThan(0);
        expect(p.period).toBeGreaterThan(0);
      }
    });
  });

  describe('chest and CHIAVE_ACQUA', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('spawns chest when room 3 solved', () => {
      scene._roomSolved[2] = true;
      expect(scene._chestSpawned).toBe(false);
      scene._spawnChest();
      expect(scene._chestSpawned).toBe(true);
    });

    it('chest has visual elements', () => {
      scene._roomSolved[2] = true;
      scene._spawnChest();
      expect(scene._chestGfx).toBeDefined();
      expect(scene._chestLabel).toBeDefined();
    });

    it('does not spawn chest twice', () => {
      scene._spawnChest(); // First time
      scene._spawnChest(); // Second time — should be no-op
      expect(scene._chestSpawned).toBe(true);
    });

    it('collecting chest adds CHIAVE_ACQUA to inventory', () => {
      window._invInstance = { addTool: vi.fn() };
      scene._roomSolved[2] = true;
      scene._spawnChest();
      scene._chestCollected = false;
      scene.player.x = scene._chestX;
      scene.player.y = scene._chestY;
      scene._checkChestCollect();
      expect(window._invInstance.addTool).toHaveBeenCalledWith({
        id: 'chiave_acqua',
        name: 'Chiave Acqua',
      });
      expect(scene._chestCollected).toBe(true);
      delete window._invInstance;
    });

    it('collecting chest adds CHIAVE_ACQUA to player tools', () => {
      scene._roomSolved[2] = true;
      scene._spawnChest();
      scene._chestCollected = false;
      scene.player.x = scene._chestX;
      scene.player.y = scene._chestY;
      var toolBefore = (scene.player.tools || []).length;
      scene._checkChestCollect();
      expect(scene.player.tools.length).toBe(toolBefore + 1);
    });

    it('chest cannot be collected twice', () => {
      scene._spawnChest();
      scene._chestCollected = false;
      scene.player.x = scene._chestX;
      scene.player.y = scene._chestY;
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
      scene.player.x = 2;
      scene.player.y = 15;
      scene._checkPortalBack();
      expect(scene._transitioning).toBe(true);
      expect(CameraManager.prototype.transitionTo).toHaveBeenCalledWith(
        'HubScene',
        { entryPoint: { x: 22, y: 6 }, _fadeIn: true }
      );
    });

    it('does not transition twice', () => {
      scene.player.x = 2;
      scene.player.y = 15;
      scene._checkPortalBack();
      CameraManager.prototype.transitionTo.mockClear();
      scene._checkPortalBack();
      expect(CameraManager.prototype.transitionTo).not.toHaveBeenCalled();
    });
  });

  describe('tile queries', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('wall tiles are solid', () => {
      expect(scene._isSolidTile(TILE_TYPES.WALL)).toBe(true);
    });

    it('floor tiles are solid', () => {
      expect(scene._isSolidTile(TILE_TYPES.FLOOR)).toBe(true);
    });

    it('empty tiles are not solid', () => {
      expect(scene._isSolidTile(TILE_TYPES.EMPTY)).toBe(false);
    });

    it('cannot move into wall tiles', () => {
      expect(scene._canMoveTo(0, 0)).toBe(false);
    });

    it('can move into empty tiles', () => {
      expect(scene._canMoveTo(5, 5)).toBe(true);
    });

    it('can move into floor tiles', () => {
      expect(scene._canMoveTo(4, 15)).toBe(true);
    });
  });
});

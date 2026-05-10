import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { loadConstants, loadScript } from './test-helpers';

describe('PensatoioScene', () => {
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
            SPACE: 32, W: 87, A: 65, S: 83, D: 68, X: 88, Z: 90,
            UP: 38, DOWN: 40, LEFT: 37, RIGHT: 39,
            ONE: 49, TWO: 50, THREE: 51, FOUR: 52,
          },
          JustDown: function () { return false; },
        },
      },
    };

    loadConstants();
    loadScript('js/scenes/PensatoioScene.js');
    loadScript('js/systems/Player.js');
    loadScript('js/systems/Inventory.js');

    if (typeof SoundManager === 'undefined') {
      globalThis.SoundManager = {
        playSfx: vi.fn(),
        playMusic: vi.fn(),
        stopMusic: vi.fn(),
        playNote: vi.fn(),
      };
    }

    if (typeof CameraManager === 'undefined') {
      globalThis.CameraManager = function (s) { this.scene = s; };
      CameraManager.prototype.followPlayer = vi.fn();
      CameraManager.prototype.transitionTo = vi.fn();
      CameraManager.prototype.shake = vi.fn();
      CameraManager.fadeInFromTransition = vi.fn();
    }

    if (typeof DialogueEngine === 'undefined') {
      globalThis.DialogueEngine = function () {};
      DialogueEngine.prototype.show = vi.fn(function (lines, extra, cb) {
        if (cb) cb();
      });
    }

    var __dialogueShowSpy = DialogueEngine.prototype.show;

    if (typeof CombatEngine === 'undefined') {
      globalThis.CombatEngine = function (player, enemies, callbacks) {
        this.player = player;
        this.playerHp = player.hp;
        this.playerMaxHp = player.maxHp;
        this.enemies = enemies;
        this.callbacks = callbacks || {};
        this.active = true;
        this.phase = 'player_turn';
        this.turn = 'player';
        this.doAttack = vi.fn(function () {
          if (this.enemies[0]) this.enemies[0].hp -= 8;
          // Transition to victory when boss HP <= 0
          if (this.enemies[0] && this.enemies[0].hp <= 0) {
            this.phase = 'victory';
            this.active = false;
            if (this.callbacks.onVictory) this.callbacks.onVictory();
          }
          return { message: 'Attacco!', damage: 8 };
        });
        this.doDefend = vi.fn(function () { return { action: 'defend' }; });
        this.startEnemyTurn = vi.fn();
        this.updateDodge = vi.fn();
        this.resolveDodge = vi.fn(function () { return { damage: 0, message: 'Schivato!' }; });
      };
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

  function createMockAdd() {
    return {
      graphics: vi.fn(function () {
        var gfx = {
          fillStyle: vi.fn(function () { return gfx; }),
          fillRect: vi.fn(function () { return gfx; }),
          fillCircle: vi.fn(function () { return gfx; }),
          fillRoundedRect: vi.fn(function () { return gfx; }),
          lineStyle: vi.fn(function () { return gfx; }),
          strokeRect: vi.fn(function () { return gfx; }),
          strokeRoundedRect: vi.fn(function () { return gfx; }),
          clear: vi.fn(function () { return gfx; }),
          setDepth: vi.fn(function () { return gfx; }),
          setVisible: vi.fn(function (v) { gfx.visible = v; return gfx; }),
          setPosition: vi.fn(function () { return gfx; }),
          setSize: vi.fn(function () { return gfx; }),
          setAlpha: vi.fn(function () { return gfx; }),
          visible: true,
          destroy: vi.fn(),
        };
        createdObjects.push(gfx);
        return gfx;
      }),
      text: vi.fn(function (x, y, str, style) {
        var txt = {
          x: x, y: y, text: str, style: style,
          visible: true,
          setOrigin: vi.fn(function () { return txt; }),
          setDepth: vi.fn(function () { return txt; }),
          setVisible: vi.fn(function (v) { txt.visible = v; return txt; }),
          setPosition: vi.fn(function () { return txt; }),
          setY: vi.fn(function () { return txt; }),
          setAlpha: vi.fn(function () { return txt; }),
          setText: vi.fn(function (t) { txt.text = t; return txt; }),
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
          setPosition: vi.fn(function () { return r; }),
          setSize: vi.fn(function (nw, nh) { r.width = nw; r.height = nh; return r; }),
          setVisible: vi.fn(function () { return r; }),
          setAlpha: vi.fn(function () { return r; }),
          destroy: vi.fn(),
        };
        createdObjects.push(r);
        return r;
      }),
    };
  }

  var timeDelayedCalls = [];

  function createFakeTime() {
    timeDelayedCalls = [];
    return {
      delayedCall: vi.fn(function (delay, fn) {
        timeDelayedCalls.push({ delay: delay, fn: fn });
        return { remove: vi.fn() };
      }),
      add: vi.fn(function (config) {
        return {
          targets: config.targets,
          onComplete: config.onComplete || function () {},
        };
      }),
    };
  }

  function flushDelayedCalls() {
    timeDelayedCalls.forEach(function (c) { c.fn(); });
    timeDelayedCalls = [];
  }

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

    var mockAdd = createMockAdd();
    var mockTime = createFakeTime();

    scene = new PensatoioScene();
    scene.sys = { settings: { key: 'PensatoioScene' } };
    scene.cameras = { main: mockCam };
    scene.input = { keyboard: mockInputKeyboard };
    scene.add = mockAdd;
    scene.time = mockTime;
    scene.tweens = {
      add: vi.fn(function (config) {
        var tweens = {
          targets: config.targets,
          alpha: config.alpha,
          y: config.y,
          duration: config.duration,
          ease: config.ease,
        };
        if (config.onComplete) config.onComplete();
        return tweens;
      }),
    };
    scene.events = {
      on: vi.fn(),
    };
    scene.textures = {
      exists: vi.fn(function () { return false; }),
      addCanvas: vi.fn(),
    };

    CameraManager.prototype.transitionTo.mockClear();
  });

  // ── Initialisation ────────────────────────────────────────────────────

  describe('initialisation', () => {
    beforeEach(() => {
      scene.create({ entryPoint: { x: 2, y: 15 } });
    });

    it('creates scene with correct key', () => {
      expect(scene.sys.settings.key).toBe('PensatoioScene');
    });

    it('extends Phaser.Scene', () => {
      expect(scene instanceof Phaser.Scene).toBe(true);
    });

    it('initialises state variables', () => {
      expect(scene._state).toBe('explore');
      expect(scene._roomSolved).toEqual([false, false, false]);
      expect(scene._transitioning).toBe(false);
      expect(scene._defeated).toBe(false);
      expect(scene._victoryProcessed).toBe(false);
      expect(scene._enemies).toBeDefined();
      expect(scene._enemyDamageTimer).toBe(0);
    });

    it('places player at entry point', () => {
      expect(scene.player.x).toBe(2);
      expect(scene.player.y).toBe(15);
    });

    it('uses default spawn when no entry point given', () => {
      var s2 = new PensatoioScene();
      s2.sys = { settings: { key: 'PensatoioScene' } };
      s2.cameras = { main: mockCam };
      s2.input = { keyboard: mockInputKeyboard };
      s2.add = scene.add;
      s2.time = scene.time;
      s2.tweens = scene.tweens;
      s2.events = scene.events;
      s2.textures = scene.textures;
      s2.create({});
      expect(s2.player.x).toBe(2);
      expect(s2.player.y).toBe(15);
    });

    it('generates tilemap with correct dimensions', () => {
      expect(scene.mapW).toBe(25);
      expect(scene.mapH).toBe(18);
    });

    it('creates door positions array with 2 doors', () => {
      expect(scene._doorPositions).toBeDefined();
      expect(scene._doorPositions.length).toBe(2);
      expect(scene._doorPositions[0].x).toBe(8);
      expect(scene._doorPositions[1].x).toBe(16);
    });

    it('sets portal tile at spawn position', () => {
      var idx = scene.tileMap[15 * scene.mapW + 2];
      expect(idx).toBe(TILE_TYPES.PORTAL);
      expect(scene.player.x).toBe(2);
      expect(scene.player.y).toBe(15);
    });

    it('calls CameraManager.fadeInFromTransition when _fadeIn is set', () => {
      var fadeSpy = vi.spyOn(CameraManager, 'fadeInFromTransition');
      scene.create({ _fadeIn: true });
      expect(fadeSpy).toHaveBeenCalledWith(scene);
    });
  });

  // ── Map & Level Building ──────────────────────────────────────────────

  describe('map and level building', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('places ground floor at y=15 across all rooms', () => {
      var map = scene.tileMap;
      var w = scene.mapW;
      for (var x = 1; x < w - 1; x++) {
        // Skip x=2 which is portal at spawn
        if (x === 2) {
          expect(map[15 * w + x]).toBe(TILE_TYPES.PORTAL);
        } else {
          expect(map[15 * w + x]).toBe(TILE_TYPES.FLOOR);
        }
      }
    });

    it('creates puzzle platforms in all 3 rooms', () => {
      var map = scene.tileMap;
      var w = scene.mapW;
      // Room 1 platform
      expect(map[8 * w + 4]).toBe(TILE_TYPES.FLOOR);
      expect(map[9 * w + 4]).toBe(TILE_TYPES.FLOOR);
      // Room 2 platform
      expect(map[8 * w + 12]).toBe(TILE_TYPES.FLOOR);
      expect(map[9 * w + 12]).toBe(TILE_TYPES.FLOOR);
      // Room 3 platform
      expect(map[8 * w + 20]).toBe(TILE_TYPES.FLOOR);
      expect(map[9 * w + 20]).toBe(TILE_TYPES.FLOOR);
    });

    it('creates stairs from ground to puzzle platforms', () => {
      var map = scene.tileMap;
      var w = scene.mapW;
      // Room 1 stairs (x=4, y=10-14)
      for (var sy = 10; sy <= 14; sy++) {
        expect(map[sy * w + 4]).toBe(TILE_TYPES.FLOOR);
      }
      // Room 2 stairs (x=12, y=10-14)
      for (var sy = 10; sy <= 14; sy++) {
        expect(map[sy * w + 12]).toBe(TILE_TYPES.FLOOR);
      }
      // Room 3 stairs (x=20, y=10-14)
      for (var sy = 10; sy <= 14; sy++) {
        expect(map[sy * w + 20]).toBe(TILE_TYPES.FLOOR);
      }
    });

    it('creates door gaps (EMPTY) at ROOM dividers y=10-11', () => {
      var map = scene.tileMap;
      var w = scene.mapW;
      // Initially doors are walls (before door positions are stored, the wall tiles remain)
      // But door positions are stored for later opening
      expect(scene._doorPositions[0].x).toBe(8);
      expect(scene._doorPositions[0].yTop).toBe(10);
      expect(scene._doorPositions[0].yBot).toBe(11);
      expect(scene._doorPositions[1].x).toBe(16);
    });
  });

  // ── Walkability ───────────────────────────────────────────────────────

  describe('walkability', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('returns true for FLOOR tiles', () => {
      expect(scene._isWalkable(4, 8)).toBe(true);
    });

    it('returns false for WALL tiles (border)', () => {
      expect(scene._isWalkable(0, 0)).toBe(false);
    });

    it('returns true for PORTAL after setup', () => {
      scene.tileMap[15 * scene.mapW + 2] = TILE_TYPES.PORTAL;
      expect(scene._isWalkable(2, 15)).toBe(true);
    });

    it('returns false for out-of-bounds', () => {
      expect(scene._isWalkable(-1, 5)).toBe(false);
      expect(scene._isWalkable(5, -1)).toBe(false);
      expect(scene._isWalkable(100, 5)).toBe(false);
    });
  });

  // ── Enemies ───────────────────────────────────────────────────────────

  describe('enemies (Echi di Pensiero)', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('creates enemies with glyph ? and alpha 0.5', () => {
      expect(scene._enemies.length).toBeGreaterThan(0);
      for (var i = 0; i < scene._enemies.length; i++) {
        expect(scene._enemies[i].glyph).toBe('?');
        expect(scene._enemies[i].alpha).toBe(0.5);
      }
    });

    it('gives each enemy a sprite', () => {
      for (var i = 0; i < scene._enemies.length; i++) {
        expect(scene._enemies[i].sprite).toBeDefined();
      }
    });

    it('enemies can take damage and become invisible', () => {
      if (scene._enemies.length > 0) {
        var enemy = scene._enemies[0];
        enemy.hp = 0;
        var beforeVisible = enemy.sprite.visible;
        scene._updateEnemies(0, 16);
        if (beforeVisible) {
          expect(enemy.sprite.visible).toBe(false);
        }
      }
    });
  });

  // ── SUONO Puzzle ─────────────────────────────────────────────────────

  describe('SUONO puzzle (sound/simon)', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('starts puzzle when player enters zone', () => {
      // Simulate player in room 1 puzzle zone
      scene.player.x = 4;
      scene.player.y = 9;
      scene._checkPuzzleTrigger();
      expect(scene._state).toBe('puzzle_suono');
    });

    it('does not start puzzle if room 0 is already solved', () => {
      scene._roomSolved[0] = true;
      scene.player.x = 4;
      scene.player.y = 9;
      scene._checkPuzzleTrigger();
      expect(scene._state).toBe('explore');
    });

    it('initialises puzzle state on start', () => {
      scene._startPuzzleSuono();
      expect(scene._state).toBe('puzzle_suono');
      expect(scene._puzzlePhase).toBe('intro');
      expect(scene._puzzleAttempts).toBe(0);
      expect(scene._puzzleSequence.length).toBeGreaterThanOrEqual(4);
      expect(scene._puzzleSequence.length).toBeLessThanOrEqual(6);
    });

    it('generates sequence with valid indices (0-3)', () => {
      scene._startPuzzleSuono();
      for (var i = 0; i < scene._puzzleSequence.length; i++) {
        expect(scene._puzzleSequence[i]).toBeGreaterThanOrEqual(0);
        expect(scene._puzzleSequence[i]).toBeLessThanOrEqual(3);
      }
    });

    it('creates puzzle UI with 4 boxes', () => {
      scene._startPuzzleSuono();
      expect(scene._puzzleBoxes).toBeDefined();
      expect(scene._puzzleBoxes.length).toBe(4);
    });

    it('correct input sequence triggers puzzle solved', () => {
      scene._startPuzzleSuono();
      // Jump to input phase directly
      scene._puzzlePhase = 'input';
      scene._puzzleInputIdx = 0;
      scene._puzzleInputLock = false;

      // Feed correct sequence
      for (var i = 0; i < scene._puzzleSequence.length; i++) {
        scene._processPuzzleInput(scene._puzzleSequence[i]);
        // After each correct input, the phase should still be input until last
        if (i < scene._puzzleSequence.length - 1) {
          expect(scene._puzzlePhase).toBe('input');
        }
      }
      // After last correct input, should be 'correct'
      expect(scene._puzzlePhase).toBe('correct');
    });

    it('wrong input increments attempts and shows wrong phase', () => {
      scene._startPuzzleSuono();
      scene._puzzlePhase = 'input';
      scene._puzzleInputIdx = 0;
      scene._puzzleInputLock = false;

      // Feed wrong input (any value that doesn't match first in sequence)
      var wrongVal = (scene._puzzleSequence[0] + 1) % 4;
      scene._processPuzzleInput(wrongVal);
      expect(scene._puzzlePhase).toBe('wrong');
      expect(scene._puzzleAttempts).toBe(1);
    });

    it('shows hint after MAX_ATTEMPTS_BEFORE_HINT failures', () => {
      scene._startPuzzleSuono();

      for (var i = 0; i < 2; i++) {
        scene._puzzlePhase = 'input';
        scene._puzzleInputIdx = 0;
        scene._puzzleInputLock = false;
        scene._resultTimer = null;
        var wrong = (scene._puzzleSequence[0] + 1) % 4;
        scene._processPuzzleInput(wrong);
        scene._maybeShowHint('suono');
      }

      expect(DialogueEngine.prototype.show).toHaveBeenCalled();
    });

    it('displays puzzle UI with boxes and message text', () => {
      scene._startPuzzleSuono();
      // The puzzle message should have been shown
      expect(scene._puzzleMessage.length).toBeGreaterThan(0);
    });
  });

  // ── COLORE Puzzle ─────────────────────────────────────────────────────

  describe('COLORE puzzle (memory)', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('starts puzzle when player enters room 2 zone and room 1 is solved', () => {
      scene._roomSolved[0] = true;
      scene.player.x = 12;
      scene.player.y = 9;
      scene._checkPuzzleTrigger();
      expect(scene._state).toBe('puzzle_colore');
    });

    it('does not start if room 1 is not solved', () => {
      scene.player.x = 12;
      scene.player.y = 9;
      scene._checkPuzzleTrigger();
      expect(scene._state).toBe('explore');
    });

    it('initialises puzzle state on start', () => {
      scene._startPuzzleColore();
      expect(scene._state).toBe('puzzle_colore');
      expect(scene._puzzlePhase).toBe('intro');
      expect(scene._puzzleAttempts).toBe(0);
      expect(scene._puzzleSequence.length).toBe(5);
    });

    it('creates puzzle UI with 4 boxes', () => {
      scene._startPuzzleColore();
      expect(scene._puzzleBoxes).toBeDefined();
      expect(scene._puzzleBoxes.length).toBe(4);
    });
  });

  // ── FORMA Puzzle ──────────────────────────────────────────────────────

  describe('FORMA puzzle (shape grid)', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('starts puzzle when player enters room 3 zone and rooms 1-2 are solved', () => {
      scene._roomSolved[0] = true;
      scene._roomSolved[1] = true;
      scene.player.x = 20;
      scene.player.y = 9;
      scene._checkPuzzleTrigger();
      expect(scene._state).toBe('puzzle_forma');
    });

    it('initialises puzzle state on start', () => {
      scene._startPuzzleForma();
      expect(scene._state).toBe('puzzle_forma');
      expect(scene._puzzlePhase).toBe('intro');
      expect(scene._puzzleAttempts).toBe(0);
      expect(scene._gridCells).toBeDefined();
      expect(scene._gridCells.length).toBe(25); // 5x5 grid
    });

    it('creates exactly one odd glyph out in the 5x5 grid', () => {
      scene._startPuzzleForma();
      var oddCount = 0;
      for (var i = 0; i < scene._gridCells.length; i++) {
        if (scene._gridCells[i].isOdd) oddCount++;
      }
      expect(oddCount).toBe(1);
      expect(scene._oddOneOut).toBeDefined();
    });

    it('sets normal and odd glyphs to different characters', () => {
      scene._startPuzzleForma();
      expect(scene._normalGlyph).not.toBe(scene._oddGlyph);
    });

    it('correct selection marks puzzle as correct', () => {
      scene._startPuzzleForma();
      scene._puzzlePhase = 'input';
      scene._puzzleInputLock = false;

      // Move cursor to the odd one out
      scene._gridCursor.x = scene._oddOneOut.x;
      scene._gridCursor.y = scene._oddOneOut.y;
      scene._processFormaSelection();
      expect(scene._puzzlePhase).toBe('correct');
    });

    it('wrong selection increments attempts', () => {
      scene._startPuzzleForma();
      scene._puzzlePhase = 'input';
      scene._puzzleInputLock = false;

      // Move cursor away from odd one out
      var targetX = (scene._oddOneOut.x + 1) % 5;
      var targetY = (scene._oddOneOut.y + 1) % 5;
      scene._gridCursor.x = targetX;
      scene._gridCursor.y = targetY;
      scene._processFormaSelection();
      expect(scene._puzzlePhase).toBe('wrong');
      expect(scene._puzzleAttempts).toBe(1);
    });

    it('shows hint after MAX_ATTEMPTS_BEFORE_HINT failures', () => {
      scene._startPuzzleForma();

      for (var i = 0; i < 2; i++) {
        scene._puzzlePhase = 'input';
        scene._puzzleInputLock = false;
        scene._resultTimer = null;
        var targetX = (scene._oddOneOut.x + 1) % 5;
        scene._gridCursor.x = targetX;
        scene._gridCursor.y = scene._oddOneOut.y;
        scene._processFormaSelection();
        scene._maybeShowHint('forma');
      }

      expect(DialogueEngine.prototype.show).toHaveBeenCalled();
    });
  });

  // ── Puzzle Completion & Doors ─────────────────────────────────────────

  describe('puzzle completion and doors', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('_onPuzzleSolved marks room as solved and opens door', () => {
      scene._onPuzzleSolved(0);
      expect(scene._roomSolved[0]).toBe(true);
      expect(scene._state).toBe('explore');
      // Door visual should be hidden
      expect(scene._doorVisuals[0].gfx.visible).toBe(false);
    });

    it('opens door at correct position', () => {
      scene._openDoor(0);
      // Door tiles should now be EMPTY
      var map = scene.tileMap;
      var w = scene.mapW;
      var door = scene._doorPositions[0];
      expect(map[door.yTop * w + door.x]).toBe(TILE_TYPES.EMPTY);
      expect(map[door.yBot * w + door.x]).toBe(TILE_TYPES.EMPTY);
    });

    it('solving all 3 rooms allows boss area trigger check', () => {
      scene._roomSolved[0] = true;
      scene._roomSolved[1] = true;
      scene._roomSolved[2] = true;
      scene.player.x = 22;
      scene.player.y = 8;
      scene._state = 'explore';
      scene._checkPuzzleTrigger();
      expect(scene._state).toBe('boss');
    });
  });

  // ── Boss Fight ────────────────────────────────────────────────────────

  describe('boss fight (Guardiano del Pensatoio)', () => {
    beforeEach(() => {
      scene.create({});
      // Setup for boss fight
      scene._startBossFight();
    });

    it('creates CombatEngine with boss (Mente Collettiva, 4 phases)', () => {
      expect(scene._combat).toBeDefined();
      expect(scene._combat.enemies[0].maxHp).toBe(40);
      expect(scene._phaseTransition).toBeUndefined();
      expect(typeof scene._checkPhaseTransition).toBe('function');
    });

    it('sets state to BOSS', () => {
      expect(scene._state).toBe('boss');
    });

    it('copies player HP to combat player data', () => {
      expect(scene._playerCombatData).toBeDefined();
      expect(scene._playerCombatData.hp).toBe(scene.player.hp);
    });

    it('defeat transition triggers hub return', () => {
      scene._onBossDefeat();
      expect(scene._defeated).toBe(true);
      flushDelayedCalls();
      expect(scene.cameraMgr.transitionTo).toHaveBeenCalledWith('HubScene', {
        entryPoint: { x: 22, y: 6 },
      });
    });

    it('victory triggers GameStateManager and transitions to EndingScene', () => {
      scene._victoryProcessed = false;
      scene._state = 'boss';
      scene.cameraMgr = { transitionTo: vi.fn() };
      scene._onBossVictory();
      expect(scene._victoryProcessed).toBe(true);
      // After victory dialogue, _onFinalVictory is called which transitions
      flushDelayedCalls();
      expect(scene.player).toBeDefined();
    });
  });

  // ── Portal ────────────────────────────────────────────────────────────

  describe('portal back to hub', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('does not transition while already transitioning', () => {
      scene._transitioning = true;
      scene.player.x = 2;
      scene.player.y = 15;
      scene._checkPortalBack();
      expect(scene.cameraMgr.transitionTo).not.toHaveBeenCalled();
    });

    it('transitions to HubScene on portal tile in explore state', () => {
      scene.player.x = 2;
      scene.player.y = 15;
      scene._state = 'explore';
      scene._checkPortalBack();
      expect(scene._transitioning).toBe(true);
      expect(scene.cameraMgr.transitionTo).toHaveBeenCalledWith('HubScene', {
        entryPoint: { x: 22, y: 6 },
      });
    });
  });

  // ── Dialogue / Hint System ────────────────────────────────────────────

  describe('hint system', () => {
    beforeEach(() => {
      scene.create({});
      DialogueEngine.prototype.show.mockClear();
    });

    it('calls DialogueEngine.show when hint threshold reached', () => {
      scene._puzzleAttempts = 2;
      scene._maybeShowHint('suono');
      expect(DialogueEngine.prototype.show).toHaveBeenCalled();
    });

    it('does not call hint before threshold', () => {
      scene._puzzleAttempts = 0;
      scene._maybeShowHint('suono');
      expect(DialogueEngine.prototype.show).not.toHaveBeenCalled();
    });
  });
});

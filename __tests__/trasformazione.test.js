import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { loadConstants, loadScript } from './test-helpers';

describe('TrasformazioneScene', () => {
  var mockCam;
  var mockInputKeyboard;
  var scene;
  var createdObjects;

  beforeAll(() => {
    window.Phaser = {
      Scene: function (config) {
        if (config) this.scene = { key: config.key };
      },
      Graphics: function () {},
      Rectangle: function () {},
      Text: function () {},
      Input: {
        Keyboard: {
          KeyCodes: {
            SPACE: 32, W: 87, A: 65, S: 83, D: 68,
            Z: 90, X: 88, C: 67, V: 86,
            UP: 38, DOWN: 40, LEFT: 37, RIGHT: 39,
          },
          JustDown: function () { return false; },
        },
      },
      Tweens: {
        Timeline: function () { return { add: function () {} }; },
      },
    };

    loadConstants();
    loadScript('js/scenes/TrasformazioneScene.js');
    loadScript('js/systems/Player.js');
    loadScript('js/systems/Combat.js');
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

    if (typeof DialogueEngine === 'undefined') {
      globalThis.DialogueEngine = function () {
        this._visible = false;
        this._onComplete = null;
      };
      DialogueEngine.prototype.show = vi.fn(function (lines, onChoice, onComplete) {
        this._visible = true;
        this._onComplete = onComplete || null;
      });
      DialogueEngine.prototype.hide = vi.fn(function () {
        this._visible = false;
        if (typeof this._onComplete === 'function') {
          this._onComplete();
        }
      });
      DialogueEngine.prototype.isVisible = function () { return this._visible; };
    }
  });

  beforeEach(() => {
    // Reset mocks
    vi.clearAllMocks();

    // Create Phaser-like mock objects for the scene
    createdObjects = {};

    var addMock = {
      graphics: vi.fn(function () {
        var g = {
          clear: vi.fn(),
          fillStyle: vi.fn(),
          fillRect: vi.fn(),
          fillCircle: vi.fn(),
          fillRoundedRect: vi.fn(),
          lineStyle: vi.fn(),
          strokeRect: vi.fn(),
          strokeCircle: vi.fn(),
          strokeRoundedRect: vi.fn(),
          setDepth: vi.fn(),
          setPosition: vi.fn(),
          setVisible: vi.fn(),
          destroy: vi.fn(),
        };
        createdObjects.lastGfx = g;
        return g;
      }),
      text: vi.fn(function () {
        var t = {
          setOrigin: vi.fn().mockReturnThis(),
          setDepth: vi.fn().mockReturnThis(),
          setVisible: vi.fn().mockReturnThis(),
          setText: vi.fn().mockReturnThis(),
          setPosition: vi.fn().mockReturnThis(),
          setAlpha: vi.fn().mockReturnThis(),
          destroy: vi.fn(),
          setScrollFactor: vi.fn().mockReturnThis(),
        };
        createdObjects.lastText = t;
        return t;
      }),
      rectangle: vi.fn(function () {
        var r = {
          setOrigin: vi.fn().mockReturnThis(),
          setDepth: vi.fn().mockReturnThis(),
          setVisible: vi.fn().mockReturnThis(),
          setSize: vi.fn().mockReturnThis(),
          setPosition: vi.fn().mockReturnThis(),
          setAlpha: vi.fn().mockReturnThis(),
          setScrollFactor: vi.fn().mockReturnThis(),
          destroy: vi.fn(),
        };
        createdObjects.lastRect = r;
        return r;
      }),
    };

    var inputMock = {
      keyboard: {
        createCursorKeys: vi.fn(function () {
          return {
            up: { isDown: false },
            down: { isDown: false },
            left: { isDown: false },
            right: { isDown: false },
          };
        }),
        addKey: vi.fn(function () {
          return {
            isDown: false,
          };
        }),
      },
    };

    var timeMock = {
      delayedCall: vi.fn(function (delay, callback) {
        // Store for manual triggering
        var timer = { callback: callback, delay: delay, remove: vi.fn() };
        createdObjects.lastTimer = timer;
        return timer;
      }),
    };

    var tweensMock = {
      add: vi.fn(function (config) {
        createdObjects.lastTween = config;
      }),
    };

    var eventsMock = {
      on: vi.fn(),
    };

    var camerasMock = {
      main: {
        shake: vi.fn(),
        fadeOut: vi.fn(),
        once: vi.fn(),
      },
    };

    scene = new TrasformazioneScene();
    // Stub Phaser.Scene prototype methods
    scene.add = addMock;
    scene.input = inputMock;
    scene.time = timeMock;
    scene.tweens = tweensMock;
    scene.events = eventsMock;
    scene.cameras = camerasMock;
  });

  // =======================================================================
  //  Scene Initialisation
  // =======================================================================

  describe('scene initialisation', () => {
    it('creates scene with correct key', () => {
      expect(scene).toBeTruthy();
      expect(scene.scene.key).toBe('TrasformazioneScene');
    });

    it('sets initial state to PRE_BATTLE', () => {
      scene.create({});
      expect(scene.getState()).toBe('pre_battle');
    });

    it('initializes boss phase to 1', () => {
      scene.create({});
      expect(scene.getBossPhase()).toBe(1);
    });

    it('prepares the tilemap on create', () => {
      scene.create({});
      expect(scene.tileMap).toBeTruthy();
      expect(scene.tileMap.width).toBe(20);
      expect(scene.tileMap.height).toBe(14);
    });

    it('starts music on create', () => {
      scene.create({});
      expect(SoundManager.playMusic).toHaveBeenCalledWith('musicTrasformazione');
    });

    it('stops music on shutdown', () => {
      scene.create({});
      // Get the shutdown handler
      expect(scene.events.on).toHaveBeenCalledWith('shutdown', expect.any(Function));
      // Trigger shutdown
      var shutdownHandler = scene.events.on.mock.calls[0][1];
      shutdownHandler();
      expect(SoundManager.stopMusic).toHaveBeenCalled();
    });

    it('fades in when _fadeIn flag is set', () => {
      scene.create({ _fadeIn: true });
      expect(CameraManager.fadeInFromTransition).toHaveBeenCalledWith(scene);
    });
  });

  // =======================================================================
  //  Map Preparation
  // =======================================================================

  describe('map preparation', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('clears a 3x3 area around spawn point', () => {
      // Spawn is at (10, 12); 3x3 = tiles (9-11, 11-13)
      // Tile (10,12) is PORTAL (set after clearing), rest are FLOOR
      var map = scene.tileMap;
      for (var dy = -1; dy <= 1; dy++) {
        for (var dx = -1; dx <= 1; dx++) {
          var x = 10 + dx;
          var y = 12 + dy;
          var idx = y * 20 + x;
          if (x === 10 && y === 12) {
            expect(map[idx]).toBe(TILE_TYPES.PORTAL);
          } else {
            expect(map[idx]).toBe(TILE_TYPES.FLOOR);
          }
        }
      }
    });

    it('clears a 5x5 area around boss position', () => {
      for (var dy = -2; dy <= 2; dy++) {
        for (var dx = -2; dx <= 2; dx++) {
          var x = 10 + dx;
          var y = 6 + dy;
          var idx = y * 20 + x;
          expect(scene.tileMap[idx]).toBe(TILE_TYPES.FLOOR);
        }
      }
    });

    it('places a portal tile at the return position', () => {
      var idx = 12 * 20 + 10;
      expect(scene.tileMap[idx]).toBe(TILE_TYPES.PORTAL);
    });

    it('clears a corridor between spawn and boss', () => {
      for (var py = 9; py < 11; py++) {
        var idx1 = py * 20 + 10;
        var idx2 = py * 20 + 9;
        var idx3 = py * 20 + 11;
        expect(scene.tileMap[idx1]).toBe(TILE_TYPES.FLOOR);
        expect(scene.tileMap[idx2]).toBe(TILE_TYPES.FLOOR);
        expect(scene.tileMap[idx3]).toBe(TILE_TYPES.FLOOR);
      }
    });
  });

  // =======================================================================
  //  Walkability
  // =======================================================================

  describe('walkability', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('walls are not walkable', () => {
      expect(scene._isWalkable(0, 0)).toBe(false);
    });

    it('floor tiles are walkable', () => {
      expect(scene._isWalkable(10, 12)).toBe(true);
    });

    it('out of bounds tiles are not walkable', () => {
      expect(scene._isWalkable(-1, 5)).toBe(false);
      expect(scene._isWalkable(5, -1)).toBe(false);
      expect(scene._isWalkable(20, 5)).toBe(false);
      expect(scene._isWalkable(5, 14)).toBe(false);
    });
  });

  // =======================================================================
  //  Pre-Battle Cutscene
  // =======================================================================

  describe('pre-battle cutscene', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('triggers cutscene when player is near boss', () => {
      // Move player close to boss (10,6), trigger distance is 2
      // Boss at (10,6), player at (10,8) - within 2 tiles
      scene.player.x = 10;
      scene.player.y = 8;
      scene._state = 'pre_battle';

      scene._checkBossProximity();

      expect(scene.getState()).toBe('cutscene');
    });

    it('does not trigger when player is far from boss', () => {
      scene.player.x = 10;
      scene.player.y = 12;
      scene._state = 'pre_battle';

      scene._checkBossProximity();

      expect(scene.getState()).toBe('pre_battle');
    });

    it('shows dialogue with Guardiano lines', () => {
      scene._startPreBattleCutscene();

      expect(scene.getState()).toBe('cutscene');
      expect(DialogueEngine.prototype.show).toHaveBeenCalled();
      var showCall = DialogueEngine.prototype.show.mock.calls[0];
      expect(showCall[0]).toBeTruthy();
      expect(showCall[0].length).toBeGreaterThan(0);
      expect(showCall[0][0].speaker).toBe('Guardiano');
      expect(showCall[0][0].text).toContain('arrivato');
    });

    it('starts combat after dialogue completes', () => {
      scene._startPreBattleCutscene();
      expect(scene.getState()).toBe('cutscene');

      // Simulate dialogue completion callback
      var showCall = DialogueEngine.prototype.show.mock.calls[0];
      var onComplete = showCall[2];
      expect(typeof onComplete).toBe('function');
      onComplete();

      expect(scene.getState()).toBe('combat');
      expect(scene.getCombat()).toBeTruthy();
      expect(scene.getCombat().isActive()).toBe(true);
    });

    it('creates CombatEngine with correct boss stats', () => {
      scene._startPreBattleCutscene();
      // Complete dialogue
      var onComplete = DialogueEngine.prototype.show.mock.calls[0][2];
      onComplete();

      var combat = scene.getCombat();
      expect(combat.enemies.length).toBe(1);
      expect(combat.enemies[0].name).toBe('Guardiano');
      expect(combat.enemies[0].maxHp).toBe(30);
      expect(combat.enemies[0].atk).toBe(5);
    });

    it('creates CombatEngine with player data', () => {
      scene._startPreBattleCutscene();
      var onComplete = DialogueEngine.prototype.show.mock.calls[0][2];
      onComplete();

      var combat = scene.getCombat();
      expect(combat.playerHp).toBe(20);
      expect(combat.playerMaxHp).toBe(20);
    });
  });

  // =======================================================================
  //  Boss Phase Transitions
  // =======================================================================

  describe('boss phase transitions', () => {
    beforeEach(() => {
      scene.create({});
      // Start combat
      scene._state = 'combat';
      scene._bossPhase = 1;
      var combatPlayer = { hp: 20, maxHp: 20, tools: [], ideas: [], items: {} };
      scene._combat = new CombatEngine(combatPlayer, [
        { name: 'Guardiano', maxHp: 30, hp: 30, atk: 5 },
      ]);
    });

    it('starts at phase 1', () => {
      expect(scene.getBossPhase()).toBe(1);
    });

    it('transitions to phase 2 when boss HP drops to 50%', () => {
      // Set boss HP to 50% (15/30)
      scene._combat.enemies[0].hp = 15;
      scene._updateBossPhase();

      expect(scene.getBossPhase()).toBe(2);
      expect(scene._combat.enemies[0].atk).toBe(7);
    });

    it('transitions to phase 3 when boss HP drops to 25%', () => {
      // Set boss HP to 25% (7/30)
      scene._combat.enemies[0].hp = 7;
      scene._updateBossPhase();

      expect(scene.getBossPhase()).toBe(3);
      expect(scene._combat.enemies[0].atk).toBe(10);
    });

    it('does not transition at high HP', () => {
      scene._combat.enemies[0].hp = 20; // 67%
      scene._updateBossPhase();

      expect(scene.getBossPhase()).toBe(1);
      expect(scene._combat.enemies[0].atk).toBe(5);
    });

    it('does not regress phase when HP goes up', () => {
      // First trigger phase 2
      scene._combat.enemies[0].hp = 15;
      scene._updateBossPhase();
      expect(scene.getBossPhase()).toBe(2);

      // HP goes back up (e.g., healing) - should stay at phase 2
      scene._combat.enemies[0].hp = 25;
      scene._updateBossPhase();
      expect(scene.getBossPhase()).toBe(2);
    });

    it('transitions directly from phase 1 to phase 3 if HP drops fast', () => {
      scene._combat.enemies[0].hp = 5; // 17% - below both thresholds
      scene._updateBossPhase();

      // Should go to phase 3 directly
      expect(scene.getBossPhase()).toBe(3);
      expect(scene._combat.enemies[0].atk).toBe(10);
    });

    it('spawns minions at phase 2', () => {
      scene._combat.enemies[0].hp = 15;
      scene._updateBossPhase();

      expect(scene._combat.enemies.length).toBe(2); // boss + 1 minion
      var minion = scene._combat.enemies[1];
      expect(minion.name).toBe('Minion');
      expect(minion.hp).toBe(8);
      expect(minion.atk).toBe(3);
    });

    it('spawns more minions at phase 3', () => {
      scene._combat.enemies[0].hp = 7;
      scene._updateBossPhase();

      expect(scene._combat.enemies.length).toBe(3); // boss + 2 minions
    });
  });

  // =======================================================================
  //  Combat Actions
  // =======================================================================

  describe('combat actions', () => {
    beforeEach(() => {
      scene.create({});
      scene._state = 'combat';
      scene._bossPhase = 1;
      var combatPlayer = { hp: 20, maxHp: 20, tools: [], ideas: [], items: {} };
      scene._playerCombatData = combatPlayer;
      scene._combat = new CombatEngine(combatPlayer, [
        { name: 'Guardiano', maxHp: 30, hp: 30, atk: 5 },
      ]);
    });

    it('processes attack action (crit)', () => {
      // Set bar to crit zone for guaranteed hit
      scene._combat.barPosition = 0.5;
      var result = scene._processPlayerAction('attack');
      expect(result).toBeTruthy();
      expect(result.action).toBe('attack');
      expect(result.result).toBe('crit');
    });

    it('processes defend action', () => {
      var result = scene._processPlayerAction('defend');
      expect(result).toBeTruthy();
      expect(result.action).toBe('defend');
    });

    it('updates boss HP bar after attack', () => {
      scene._combat.barPosition = 0.5;
      scene._processPlayerAction('attack');
      // Boss HP should have decreased from crit (16 damage)
      expect(scene._combat.enemies[0].hp).toBe(14);
    });

    it('only allows one action per turn', () => {
      scene._combat.barPosition = 0.5;
      scene._processPlayerAction('attack');
      scene._actionLock = true;
      var result2 = scene._processPlayerAction('attack');
      expect(result2).toBeNull();
    });

    it('triggers victory when boss HP reaches 0', () => {
      scene._combat.enemies[0].hp = 1;
      scene._combat.barPosition = 0.5;
      scene._processPlayerAction('attack');
      expect(scene._victoryProcessed).toBe(true);
      expect(scene.getState()).toBe('victory_cutscene');
    });
  });

  // =======================================================================
  //  Victory & MEDAGLIA Reward
  // =======================================================================

  describe('victory and MEDAGLIA reward', () => {
    beforeEach(() => {
      scene.create({});
      scene.player = {
        hp: 20,
        maxHp: 20,
        x: 10,
        y: 6,
        tools: [],
        ideas: [],
        addTool: vi.fn(),
        move: vi.fn(),
        takeDamage: vi.fn(),
      };
    });

    it('awards MEDAGLIA to global inventory on victory', () => {
      window._invInstance = {
        addTool: vi.fn(),
        hasTool: vi.fn(function () { return false; }),
      };

      scene._onVictory();

      // DialogueEngine.show should be called with VICTORY_LINES
      expect(DialogueEngine.prototype.show).toHaveBeenCalled();

      // Simulate dialogue completion
      var showCall = DialogueEngine.prototype.show.mock.calls[0];
      var onComplete = showCall[2];
      onComplete();

      expect(window._invInstance.addTool).toHaveBeenCalledWith({
        id: 'medaglia',
        name: 'Medaglia',
      });
    });

    it('awards MEDAGLIA to player tools on victory', () => {
      scene._awardMedaglia();

      expect(scene.player.addTool).toHaveBeenCalledWith({
        id: 'medaglia',
        name: 'Medaglia',
      });
    });

    it('transitions to DONE state after award', () => {
      scene._awardMedaglia();

      expect(scene.getState()).toBe('done');
    });

    it('creates portal visual after award', () => {
      scene._awardMedaglia();

      expect(scene._portalObjects).toBeTruthy();
      expect(scene._portalObjects.gfx).toBeTruthy();
      expect(scene._portalObjects.label).toBeTruthy();
    });

    it('sets victory processed flag to prevent double-trigger', () => {
      scene._onVictory();
      expect(scene._victoryProcessed).toBe(true);

      // Second call should be no-op
      scene._onVictory();
      // Dialogue should only have been called once
      expect(DialogueEngine.prototype.show).toHaveBeenCalledTimes(1);
    });
  });

  // =======================================================================
  //  Portal Return
  // =======================================================================

  describe('portal return', () => {
    beforeEach(() => {
      scene.create({});
      scene._state = 'done';
    });

    it('transitions to HubScene when player stands on portal', () => {
      // Portal is at (10, 12) - set in _prepareMap
      scene.player.x = 10;
      scene.player.y = 12;

      scene._checkPortalBack();

      expect(scene._transitioning).toBe(true);
      expect(CameraManager.prototype.transitionTo).toHaveBeenCalledWith('HubScene', {
        entryPoint: { x: 22, y: 6 },
      });
    });

    it('does not transition when not on portal', () => {
      scene.player.x = 5;
      scene.player.y = 5;
      scene._transitioning = false;

      scene._checkPortalBack();

      expect(scene._transitioning).toBe(false);
    });

    it('does not transition twice', () => {
      scene.player.x = 10;
      scene.player.y = 12;
      scene._transitioning = true;

      scene._checkPortalBack();

      expect(CameraManager.prototype.transitionTo).not.toHaveBeenCalled();
    });
  });

  // =======================================================================
  //  Defeat
  // =======================================================================

  describe('defeat handling', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('transitions back to HubScene on defeat', () => {
      scene._defeated = false;
      scene.cameraMgr = new CameraManager(scene);

      scene._onDefeat();

      expect(scene._defeated).toBe(true);
    });

    it('prevents double defeat processing', () => {
      scene._defeated = true;
      scene._onDefeat();

      // No crash, state stays defeated
      expect(scene._defeated).toBe(true);
    });
  });

  // =======================================================================
  //  Scene State Machine
  // =======================================================================

  describe('scene state machine', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('starts in PRE_BATTLE state', () => {
      expect(scene.getState()).toBe('pre_battle');
    });

    it('transitions to CUTSCENE when pre-battle starts', () => {
      scene._startPreBattleCutscene();
      expect(scene.getState()).toBe('cutscene');
    });

    it('transitions to COMBAT after cutscene ends', () => {
      scene._startPreBattleCutscene();
      // Trigger dialogue onComplete
      var showCall = DialogueEngine.prototype.show.mock.calls[0];
      showCall[2]();
      expect(scene.getState()).toBe('combat');
    });

    it('transitions to VICTORY_CUTSCENE on boss defeat', () => {
      scene._onVictory();
      expect(scene.getState()).toBe('victory_cutscene');
    });

    it('transitions to DONE after victory dialogue', () => {
      scene._awardMedaglia();
      expect(scene.getState()).toBe('done');
    });
  });

  // =======================================================================
  //  Boss Visual
  // =======================================================================

  describe('boss visual', () => {
    beforeEach(() => {
      scene.create({});
    });

    it('creates boss visual with glyph T', () => {
      expect(scene._bossVisual).toBeTruthy();
      expect(scene._bossVisual.bossText).toBeTruthy();
      expect(scene._bossVisual.glow).toBeTruthy();
    });

    it('updates HP bar width based on boss HP ratio', () => {
      scene._state = 'combat';
      scene._combat = {
        enemies: [{ hp: 15, maxHp: 30 }],
      };

      scene._updateBossHpBar();

      // HP bar should be at 50% width
      expect(scene._bossHpBar.setSize).toHaveBeenCalled();
      var callArgs = scene._bossHpBar.setSize.mock.calls[0];
      expect(callArgs[0]).toBe(scene._bossHpBarMaxW * 0.5);
    });
  });
});

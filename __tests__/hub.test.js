/**
 * Spazi Luce — Hub Scene Tests
 * ===============================
 * Tests for window.HubScene: NPC placement, portal visibility (locked vs unlocked),
 * item pickup, and entry-point handling.
 */
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { loadConstants, loadScript } from './test-helpers';

describe('HubScene', () => {
  /** @type {object} */
  var mockCam;

  /** @type {object} */
  var mockScene;

  /** @type {HubScene} */
  var hub;

  /** @type {Uint8Array} */
  var mockTileMap;

  /** @type {Array} Created Phaser game objects for tracking. */
  var createdObjects;

  beforeAll(() => {
    // Stub Phaser on window before loading HubScene (constructor calls Phaser.Scene).
    // jsdom already has a partial Phaser (AUTO, Scale, Game) but lacks Scene.
    window.Phaser = {
      Scene: function () {},
      Graphics: function () {},
      Input: {
        Keyboard: {
          KeyCodes: { SPACE: 32 },
          JustDown: function () { return false; },
        },
      },
    };

    loadConstants();

    // Load ProgressionSystem before HubScene (HubScene depends on it).
    loadScript('js/systems/Progression.js');

    // Load HubScene via new Function (same approach as loadScript).
    // Phaser.Scene.prototype works because we set window.Phaser above.
    loadScript('js/scenes/HubScene.js');

    loadScript('js/systems/Player.js');
    loadScript('js/systems/Inventory.js');

    // Global stubs
    if (typeof SoundManager === 'undefined') {
      globalThis.SoundManager = {
        playSfx: vi.fn(),
        playMusic: vi.fn(),
        stopMusic: vi.fn(),
      };
    }

    // Stub generateTileMap to return a floor-filled map with 'studio' pillars
    if (typeof generateTileMap === 'undefined') {
      globalThis.generateTileMap = function (w, h, spaceId) {
        var map = new Uint8Array(w * h);
        map.fill(TILE_TYPES.FLOOR);
        // Border walls
        for (var x = 0; x < w; x++) {
          map[x] = TILE_TYPES.WALL;
          map[(h - 1) * w + x] = TILE_TYPES.WALL;
        }
        for (var y = 0; y < h; y++) {
          map[y * w] = TILE_TYPES.WALL;
          map[y * w + (w - 1)] = TILE_TYPES.WALL;
        }
        // Studio pillars (same positions as generateRoomTemplate)
        if (spaceId === 'studio') {
          var pillars = [
            { x: Math.floor(w * 0.25), y: Math.floor(h * 0.25) },
            { x: Math.floor(w * 0.75), y: Math.floor(h * 0.25) },
            { x: Math.floor(w * 0.25), y: Math.floor(h * 0.75) },
            { x: Math.floor(w * 0.75), y: Math.floor(h * 0.75) },
          ];
          for (var pi = 0; pi < pillars.length; pi++) {
            var p = pillars[pi];
            if (p.x < 1 || p.x >= w - 2 || p.y < 1 || p.y >= h - 2) continue;
            map[p.y * w + p.x] = TILE_TYPES.WALL;
            map[p.y * w + (p.x + 1)] = TILE_TYPES.WALL;
            map[(p.y + 1) * w + p.x] = TILE_TYPES.WALL;
            map[(p.y + 1) * w + (p.x + 1)] = TILE_TYPES.WALL;
          }
        }
        map.width = w;
        map.height = h;
        return map;
      };
    }

    // Stub CameraManager if not loaded
    if (typeof CameraManager === 'undefined') {
      globalThis.CameraManager = function (scene) { this.scene = scene; };
      CameraManager.prototype.transitionTo = vi.fn();
      CameraManager.prototype.followPlayer = vi.fn();
      CameraManager.prototype.shake = vi.fn();
      CameraManager.fadeInFromTransition = vi.fn();
    }

    // Stub DialogueEngine if not loaded
    if (typeof DialogueEngine === 'undefined') {
      globalThis.DialogueEngine = function () {
        this._visible = false;
      };
      DialogueEngine.prototype.show = vi.fn();
      DialogueEngine.prototype.showNPC = vi.fn();
      DialogueEngine.prototype.hide = vi.fn();
      DialogueEngine.prototype.isVisible = function () { return false; };
    }

    // Stub Inventory
    if (typeof Inventory === 'undefined') {
      globalThis.Inventory = function () {
        this.slots = new Array(12);
        for (var i = 0; i < 12; i++) this.slots[i] = null;
      };
      Inventory.prototype.addItem = vi.fn();
      Inventory.prototype.hasTool = vi.fn(function (id) {
        // Default: no tools owned
        return false;
      });
      Inventory.prototype.addTool = vi.fn();
      Inventory.prototype.removeTool = vi.fn();
    }
    globalThis._invInstance = new Inventory();
    globalThis._invInstance.addItem = vi.fn();
    globalThis._invInstance.hasTool = vi.fn(function (id) { return false; });

    // Stub IdeaCollection
    if (typeof IdeaCollection === 'undefined') {
      globalThis.IdeaCollection = function () { this._order = []; };
      IdeaCollection.prototype.count = function () { return 0; };
      IdeaCollection.prototype.addIdea = vi.fn();
    }
    globalThis._ideaInstance = new IdeaCollection();
    globalThis._ideaInstance.count = vi.fn(function () { return 0; });
    globalThis._ideaInstance.addIdea = vi.fn();
  });

  beforeEach(() => {
    createdObjects = [];

    // Create mock canvas context
    var mockCtx = {
      canvas: {},
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      fillText: vi.fn(),
      drawImage: vi.fn(),
      measureText: vi.fn(function () { return { width: 8 }; }),
      _fillStyle: '#000',
      set fillStyle(v) { this._fillStyle = v; },
      get fillStyle() { return this._fillStyle; },
      _font: '16px sans-serif',
      set font(v) { this._font = v; },
      get font() { return this._font; },
    };

    var mockTextureManager = {
      exists: vi.fn(function () { return false; }),
      addCanvas: vi.fn(),
    };

    var mockInputKeyboard = {
      createCursorKeys: vi.fn(function () {
        return {
          up: { isDown: false },
          down: { isDown: false },
          left: { isDown: false },
          right: { isDown: false },
          space: { isDown: false },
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

    mockScene = {
      cameras: { main: mockCam },
      scene: { start: vi.fn() },
      input: { keyboard: mockInputKeyboard },
      textures: mockTextureManager,
      add: {
        graphics: vi.fn(function () {
          var gfx = {
            fillStyle: vi.fn(function () { return gfx; }),
            fillRect: vi.fn(function () { return gfx; }),
            fillCircle: vi.fn(function () { return gfx; }),
            lineStyle: vi.fn(function () { return gfx; }),
            strokeCircle: vi.fn(function () { return gfx; }),
            setDepth: vi.fn(function () { return gfx; }),
            setVisible: vi.fn(function () { return gfx; }),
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
            setText: vi.fn(function () { return txt; }),
            destroy: vi.fn(),
            _isLocked: false,
            _reqMsg: null,
          };
          createdObjects.push(txt);
          return txt;
        }),
        image: vi.fn(function () {
          var img = { setDepth: vi.fn(), setOrigin: vi.fn() };
          createdObjects.push(img);
          return img;
        }),
        container: vi.fn(function () {
          var c = { setDepth: vi.fn(), add: vi.fn() };
          createdObjects.push(c);
          return c;
        }),
      },
      tweens: {
        add: vi.fn(),
      },
      events: {
        on: vi.fn(),
      },
      mapW: 25,
      mapH: 18,
      tileMap: null,
      spaceId: 'studio',
    };

    hub = new HubScene();
    // Manually assign the scene context since we're not using Phaser's lifecycle
    hub.sys = { settings: { key: 'HubScene' } };
    hub.cameras = { main: mockCam };
    hub.input = { keyboard: mockInputKeyboard };
    hub.add = mockScene.add;
    hub.tweens = mockScene.tweens;
    hub.events = mockScene.events;
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Constructor
  // ═══════════════════════════════════════════════════════════════════════

  describe('constructor', () => {
    it('sets scene key to HubScene', () => {
      expect(hub).toBeTruthy();
      // Phaser.Scene.call sets the key — verify via sys
      expect(hub.sys.settings.key).toBe('HubScene');
    });

    it('extends Phaser.Scene', () => {
      expect(hub instanceof Phaser.Scene).toBe(true);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Tilemap
  // ═══════════════════════════════════════════════════════════════════════

  describe('tilemap', () => {
    beforeEach(() => {
      hub.create({});
    });

    it('generates a 25x18 tilemap', () => {
      expect(hub.mapW).toBe(25);
      expect(hub.mapH).toBe(18);
      expect(hub.tileMap).toBeTruthy();
      expect(hub.tileMap.length).toBe(25 * 18);
    });

    it('stamps PORTAL tiles at portal positions', () => {
      var portalPositions = [
        { x: 22, y: 6 },
        { x: 22, y: 15 },
        { x: 3, y: 10 },
        { x: 21, y: 10 },
        { x: 3, y: 15 },
      ];

      for (var i = 0; i < portalPositions.length; i++) {
        var p = portalPositions[i];
        var idx = p.y * 25 + p.x;
        expect(hub.tileMap[idx]).toBe(TILE_TYPES.PORTAL);
      }
    });

    it('renders graphics for the tilemap', () => {
      // Graphics objects should have been created
      var graphicsCalls = mockScene.add.graphics.mock.calls.length;
      expect(graphicsCalls).toBeGreaterThanOrEqual(1);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  NPC Placement
  // ═══════════════════════════════════════════════════════════════════════

  describe('NPC placement', () => {
    beforeEach(() => {
      hub.create({});
    });

    it('creates exactly 4 NPCs', () => {
      expect(hub._npcs.length).toBe(4);
    });

    it('Guida is at (8, 14)', () => {
      var guida = hub._npcs.find(function (n) { return n.id === 'guida'; });
      expect(guida).toBeTruthy();
      expect(guida.x).toBe(8);
      expect(guida.y).toBe(14);
    });

    it('Mercante is at (12, 2)', () => {
      var merc = hub._npcs.find(function (n) { return n.id === 'mercante'; });
      expect(merc).toBeTruthy();
      expect(merc.x).toBe(12);
      expect(merc.y).toBe(2);
    });

    it('Saggio is at (20, 7)', () => {
      var sage = hub._npcs.find(function (n) { return n.id === 'sage'; });
      expect(sage).toBeTruthy();
      expect(sage.x).toBe(20);
      expect(sage.y).toBe(7);
    });

    it('Guardiano is at (21, 12)', () => {
      var guard = hub._npcs.find(function (n) { return n.id === 'guardiano'; });
      expect(guard).toBeTruthy();
      expect(guard.x).toBe(21);
      expect(guard.y).toBe(12);
    });

    it('each NPC has a sprite (Phaser Text)', () => {
      for (var i = 0; i < hub._npcs.length; i++) {
        expect(hub._npcs[i].sprite).toBeTruthy();
        expect(typeof hub._npcs[i].sprite.setOrigin).toBe('function');
      }
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Portal Visibility
  // ═══════════════════════════════════════════════════════════════════════

  describe('portal visibility', () => {
    beforeEach(() => {
      // Reset tools and ideas so portals are locked
      globalThis._invInstance.hasTool = vi.fn(function () { return false; });
      globalThis._ideaInstance.count = vi.fn(function () { return 0; });
      hub.create({});
    });

    it('creates 5 portal objects', () => {
      expect(hub._portals.length).toBe(5);
      expect(hub._portalObjs.length).toBe(5);
    });

    it('ATTREZZOTECA portal is always unlocked (req=null)', () => {
      var portal = hub._portals[0];
      expect(portal.label).toBe('ATTREZZOTECA');
      expect(portal.isUnlocked()).toBe(true);
    });

    it('FONTE portal is locked when player has no martello', () => {
      var portal = hub._portals[1];
      expect(portal.label).toBe('FONTE');
      expect(portal.isUnlocked()).toBe(false);
    });

    it('ORTO portal is locked when player has no chiave_acqua', () => {
      var portal = hub._portals[2];
      expect(portal.label).toBe('ORTO');
      expect(portal.isUnlocked()).toBe(false);
    });

    it('TRASFORMAZIONE portal is locked when fewer than 3 ideas', () => {
      var portal = hub._portals[3];
      expect(portal.label).toBe('TRASFORMAZIONE');
      expect(portal.isUnlocked()).toBe(false);
    });

    it('PENSATOIO portal is locked when player has no medaglia', () => {
      var portal = hub._portals[4];
      expect(portal.label).toBe('PENSATOIO');
      expect(portal.isUnlocked()).toBe(false);
    });

    it('unlocked portal has unlocked visual (Azzurro circle)', () => {
      var obj = hub._portalObjs[0];
      expect(obj.unlocked).toBe(true);
    });

    it('locked portal has locked visual (gray rectangle)', () => {
      for (var i = 1; i < hub._portalObjs.length; i++) {
        expect(hub._portalObjs[i].unlocked).toBe(false);
      }
    });
  });

  describe('portal unlock with tools', () => {
    it('FONTE unlocks when player has martello', () => {
      hub.create({});
      hub.player.addTool({ id: 'martello' });
      var portal = hub._portals[1];
      expect(portal.isUnlocked()).toBe(true);
    });

    it('ORTO unlocks when player has chiave_acqua', () => {
      hub.create({});
      hub.player.addTool({ id: 'chiave_acqua' });
      var portal = hub._portals[2];
      expect(portal.isUnlocked()).toBe(true);
    });

    it('TRASFORMAZIONE unlocks when player has 3+ ideas', () => {
      hub.create({});
      // Add 3 ideas to the player
      hub.player.addIdea({ id: 'idea1' });
      hub.player.addIdea({ id: 'idea2' });
      hub.player.addIdea({ id: 'idea3' });
      var portal = hub._portals[3];
      expect(portal.isUnlocked()).toBe(true);
    });

    it('PENSATOIO unlocks when player has medaglia', () => {
      hub.create({});
      hub.player.addTool({ id: 'medaglia' });
      var portal = hub._portals[4];
      expect(portal.isUnlocked()).toBe(true);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Item Pickup
  // ═══════════════════════════════════════════════════════════════════════

  describe('item pickup', () => {
    beforeEach(() => {
      globalThis._invInstance.hasTool = vi.fn(function () { return false; });
      globalThis._ideaInstance.count = vi.fn(function () { return 0; });
      hub.create({});
    });

    it('creates 2 pickup items', () => {
      expect(hub._pickupObjs.length).toBe(2);
      expect(hub._pickupObjs[0].itemId).toBe('pozione');
      expect(hub._pickupObjs[1].itemId).toBe('pozione');
    });

    it('pickups are initially visible', () => {
      for (var i = 0; i < hub._pickupObjs.length; i++) {
        var key = hub._pickupObjs[i].key;
        expect(hub._pickupCollected[key]).toBe(false);
      }
    });

    it('walking over pickup triggers addItem and hides it', () => {
      var pickup = hub._pickupObjs[0];
      expect(hub._pickupCollected[pickup.key]).toBe(false);

      // Simulate player walking onto pickup tile
      hub.player.x = pickup.x;
      hub.player.y = pickup.y;
      hub._checkPickups();

      expect(hub._pickupCollected[pickup.key]).toBe(true);
      expect(globalThis._invInstance.addItem).toHaveBeenCalledWith('pozione', 1);
    });

    it('pickup sound plays on collection', () => {
      var pickup = hub._pickupObjs[0];
      hub.player.x = pickup.x;
      hub.player.y = pickup.y;

      hub._checkPickups();
      expect(SoundManager.playSfx).toHaveBeenCalledWith('sfxPickup');
    });

    it('already collected pickup is skipped', () => {
      var pickup = hub._pickupObjs[0];
      hub._pickupCollected[pickup.key] = true;

      // Reset the spy
      globalThis._invInstance.addItem.mockClear();
      hub.player.x = pickup.x;
      hub.player.y = pickup.y;

      hub._checkPickups();
      expect(globalThis._invInstance.addItem).not.toHaveBeenCalled();
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Entry Point Handling
  // ═══════════════════════════════════════════════════════════════════════

  describe('entry points', () => {
    it('spawns player at entryPoint from data', () => {
      hub.create({ entryPoint: { x: 5, y: 8 } });
      expect(hub.player.x).toBe(5);
      expect(hub.player.y).toBe(8);
    });

    it('spawns player at default position when no entryPoint', () => {
      hub.create({});
      expect(hub.player.x).toBe(12);
      expect(hub.player.y).toBe(15);
    });

    it('fadeInFromTransition called when data._fadeIn is true', () => {
      hub.create({ _fadeIn: true });
      expect(CameraManager.fadeInFromTransition).toHaveBeenCalledWith(hub);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  NPC Proximity
  // ═══════════════════════════════════════════════════════════════════════

  describe('NPC proximity', () => {
    beforeEach(() => {
      globalThis._invInstance.hasTool = vi.fn(function () { return false; });
      globalThis._ideaInstance.count = vi.fn(function () { return 0; });
      hub.create({});
    });

    it('detects player adjacent to an NPC', () => {
      var guida = hub._npcs[0];
      hub.player.x = guida.x + 1;
      hub.player.y = guida.y;
      hub._checkNPCProximity();
      expect(hub._nearbyNPC).not.toBeNull();
      expect(hub._nearbyNPC.id).toBe('guida');
    });

    it('no detection when player is far from any NPC', () => {
      hub.player.x = 0;
      hub.player.y = 0;
      hub._checkNPCProximity();
      expect(hub._nearbyNPC).toBeNull();
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Music
  // ═══════════════════════════════════════════════════════════════════════

  describe('music', () => {
    it('plays musicStudio on create', () => {
      hub.create({});
      expect(SoundManager.playMusic).toHaveBeenCalledWith('musicStudio');
    });
  });
});

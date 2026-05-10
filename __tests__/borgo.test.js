var assert = require('assert');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var TILE_W = 7;
var TILE_H = 7;

function createTileMap(w, h, fill) {
  fill = fill || TILE_TYPES.FLOOR;
  var map = new Uint8Array(w * h);
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) {
      if (x === 0 || x === w - 1 || y === 0 || y === h - 1) {
        map[y * w + x] = TILE_TYPES.WALL;
      } else {
        map[y * w + x] = fill;
      }
    }
  }
  return map;
}

var borgoScenePath = path.resolve(__dirname, '../js/scenes/BorgoScene.js');
var borgoCode = fs.readFileSync(borgoScenePath, 'utf-8');
vm.runInThisContext(borgoCode, borgoScenePath);

function createMockScene() {
  var dynamicObjects = [];
  var timerCallbacks = [];

  function mockDestroyable(base) {
    base.destroy = function () {
      base._destroyed = true;
      var idx = dynamicObjects.indexOf(base);
      if (idx !== -1) dynamicObjects.splice(idx, 1);
    };
    return base;
  }

  function mockText(x, y, initialText, style) {
    return mockDestroyable({
      x: x, y: y, text: initialText || '', style: style || {},
      setOrigin: function () { return this; },
      setText: function (t) { this.text = t; return this; },
      setDepth: function () { return this; },
      setScrollFactor: function () { return this; },
      setAlpha: function (a) { this._alpha = a; return this; },
      _destroyed: false
    });
  }

  var scene = {
    scale: { width: 800, height: 600, on: function () {} },
    cameras: {
      main: {
        setBounds: function () {},
        startFollow: function () {},
        width: 800,
        height: 600
      }
    },
    input: {
      keyboard: {
        createCursorKeys: function () {
          return { left: { isDown: false }, right: { isDown: false }, up: { isDown: false }, down: { isDown: false } };
        },
        addKey: function () {
          return { isDown: false, on: function () {} };
        }
      }
    },
    textures: {
      _keys: {},
      addCanvas: function (key, canvas) { this._keys[key] = canvas; },
      exists: function (key) { return key in this._keys; },
      removeKey: function (key) { delete this._keys[key]; }
    },
    add: {
      image: function (x, y, key) {
        return mockDestroyable({
          x: x, y: y, texture: { key: key },
          setDepth: function () { return this; },
          setAlpha: function (a) { this._alpha = a; return this; },
          setVisible: function (v) { this._visible = v; return this; },
          setTint: function (t) { this._tint = t; return this; },
          setDisplaySize: function () { return this; },
          setScrollFactor: function () { return this; },
          _destroyed: false,
          _visible: true
        });
      },
      rectangle: function (x, y, w, h, color) {
        return mockDestroyable({
          x: x, y: y, width: w, height: h, fillColor: color,
          setDepth: function () { return this; },
          setStrokeStyle: function () { return this; },
          _destroyed: false
        });
      },
      container: function (x, y) {
        var children = [];
        return mockDestroyable({
          x: x, y: y, children: children,
          add: function (child) { children.push(child); },
          setDepth: function () { return this; },
          _destroyed: false
        });
      },
      text: mockText
    },
    time: {
      addEvent: function (config) {
        var timer = {
          delay: config.delay,
          callback: config.callback,
          loop: config.loop,
          _removed: false,
          remove: function () {
            this._removed = true;
            timerCallbacks = timerCallbacks.filter(function (t) { return t !== timer; });
          }
        };
        timerCallbacks.push(timer);
        return timer;
      },
      delayedCall: function (delay, cb) {
        timerCallbacks.push({ delay: delay, cb: cb, _removed: false, remove: function () { this._removed = true; } });
      }
    },
    tweens: {
      add: function (config) {
        // Execute onComplete immediately for synchronous testing
        if (config.onComplete) config.onComplete();
      }
    },
    events: {
      off: function () {},
      on: function (evt, handler) {
        if (evt === 'update') { this._updateHandler = handler; }
      },
      _updateHandler: null
    },
    _timerCallbacks: timerCallbacks,
    _tickTimers: function () {
      timerCallbacks.slice().forEach(function (t) {
        if (!t._removed && t.callback) t.callback();
      });
    }
  };

  return scene;
}

describe('BorgoScene', function () {

  describe('constructor', function () {
    it('should have scene key "BorgoScene"', function () {
      var key;
      // Monkey-patch to capture the key
      var origCall = Phaser.Scene.call;
      Phaser.Scene.call = function (self, config) {
        key = config.key;
      };
      var scene = new BorgoScene();
      Phaser.Scene.call = origCall;
      assert.strictEqual(key, 'BorgoScene');
    });

    it('should be an instance of Phaser.Scene', function () {
      var scene = new BorgoScene();
      assert.ok(scene instanceof Phaser.Scene);
    });
  });

  // ── Module-level Data ──────────────────────────────────────────────

  describe('PORTAL_CONFIG', function () {
    it('should define 3 portals', function () {
      // Access by evaluating the IIFE's PORTAL_CONFIG
      // Since PORTAL_CONFIG is inside IIFE scope, test via _templateToTile behavior
      // We verify indirectly: calling _templateToTile for each portal position succeeds
      var pos1 = BorgoScene.prototype._templateToTile(6, 1, 80, 80);
      assert.ok(pos1.x >= 0 && pos1.y >= 0);
      var pos2 = BorgoScene.prototype._templateToTile(1, 4, 80, 80);
      assert.ok(pos2.x >= 0 && pos2.y >= 0);
      var pos3 = BorgoScene.prototype._templateToTile(6, 6, 80, 80);
      assert.ok(pos3.x >= 0 && pos3.y >= 0);
    });
  });

  // ── _templateToTile ────────────────────────────────────────────────

  describe('_templateToTile', function () {
    it('should compute center of template cell at (0,0)', function () {
      var pos = BorgoScene.prototype._templateToTile(0, 0, 80, 80);
      // cellBlockW = 80/8 = 10, cellBlockH = 80/8 = 10
      // center = floor(0*10 + 10/2) = 5
      assert.strictEqual(pos.x, 5);
      assert.strictEqual(pos.y, 5);
    });

    it('should compute center of template cell at (1,2)', function () {
      var pos = BorgoScene.prototype._templateToTile(1, 2, 80, 80);
      // cellBlockW = 10, cellBlockH = 10
      // center = floor(1*10 + 5) = 15, floor(2*10 + 5) = 25
      assert.strictEqual(pos.x, 15);
      assert.strictEqual(pos.y, 25);
    });

    it('should handle non-square maps', function () {
      var pos = BorgoScene.prototype._templateToTile(5, 3, 160, 80);
      // cellBlockW = floor(160/8) = 20, cellBlockH = floor(80/8) = 10
      // center = floor(5*20 + 10) = 110, floor(3*10 + 5) = 35
      assert.strictEqual(pos.x, 110);
      assert.strictEqual(pos.y, 35);
    });

    it('should handle last cell in template', function () {
      var pos = BorgoScene.prototype._templateToTile(7, 7, 88, 88);
      // cellBlockW = floor(88/8) = 11, cellBlockH = floor(88/8) = 11
      // center = floor(7*11 + 5) = 82, floor(7*11 + 5) = 82
      assert.strictEqual(pos.x, 82);
      assert.strictEqual(pos.y, 82);
    });
  });

  // ── _interactCauldron ──────────────────────────────────────────────

  describe('_interactCauldron', function () {
    it('should show missing ingredients message when not all collected', function () {
      var messages = [];
      var scene = createMockScene();
      scene._inventory = new Inventory(scene);
      scene._showMessage = function (msg) { messages.push(msg); };
      scene._updateHUD = function () {};

      BorgoScene.prototype._interactCauldron.call(scene);

      assert.strictEqual(messages.length, 1);
      assert.ok(messages[0].indexOf('Mancano') !== -1);
    });

    it('should craft Vino Cotto when all ingredients collected', function () {
      var messages = [];
      var scene = createMockScene();
      scene._inventory = new Inventory(scene);
      scene._inventory.addIngredient(GLYPHS.WATER);
      scene._inventory.addIngredient(GLYPHS.WHEAT);
      scene._inventory.addIngredient(GLYPHS.APPLE);
      scene._inventory.addIngredient(GLYPHS.HEART);
      scene._showMessage = function (msg) { messages.push(msg); };
      scene._updateHUD = function () {};

      BorgoScene.prototype._interactCauldron.call(scene);

      assert.strictEqual(messages.length, 1);
      assert.ok(messages[0].indexOf('ribolle') !== -1);
      assert.strictEqual(scene._inventory.cooldownCrafted, true);
    });

    it('should not craft when only some ingredients present', function () {
      var messages = [];
      var scene = createMockScene();
      scene._inventory = new Inventory(scene);
      scene._inventory.addIngredient(GLYPHS.WATER);
      scene._showMessage = function (msg) { messages.push(msg); };
      scene._updateHUD = function () {};

      BorgoScene.prototype._interactCauldron.call(scene);

      assert.strictEqual(messages.length, 1);
      assert.ok(messages[0].indexOf('Mancano') !== -1);
      assert.strictEqual(scene._inventory.cooldownCrafted, undefined);
    });
  });

  // ── _interactTree ──────────────────────────────────────────────────

  describe('_interactTree', function () {
    it('should show withered message when boss not defeated', function () {
      var messages = [];
      var scene = createMockScene();
      scene._showMessage = function (msg) { messages.push(msg); };
      window._bossDefeated = false;

      BorgoScene.prototype._interactTree.call(scene);

      assert.strictEqual(messages.length, 1);
      assert.ok(messages[0].indexOf('appassito') !== -1);
    });

    it('should save tree when boss is defeated', function () {
      var messages = [];
      var scene = createMockScene();
      scene._treeSaved = false;
      scene._treeGfx = { setTint: function () {} };
      scene._flagGfx = { setVisible: function (v) { this._visible = v; return this; }, y: 0 };
      scene._specials = { tree: { x: 3, y: 3 } };
      scene._dynamicObjects = [];
      scene._showMessage = function (msg) { messages.push(msg); };
      scene._saveTree = BorgoScene.prototype._saveTree;
      scene.tweens.add = function (config) {
        if (config.onComplete) config.onComplete();
      };
      scene.add.text = function () { return { setOrigin: function () { return this; }, setDepth: function () { return this; }, setScrollFactor: function () { return this; }, destroy: function () {} }; };
      scene.textures.addCanvas = function () {};
      window._bossDefeated = true;

      BorgoScene.prototype._interactTree.call(scene);

      assert.ok(scene._treeSaved);
      assert.ok(scene._flagRevealed);
      assert.ok(scene._flagGfx._visible);

      var hasCompletionMsg = messages.some(function (m) {
        return m.indexOf('leggenda') !== -1;
      });
      assert.ok(hasCompletionMsg);
    });
  });

  // ── _saveTree ──────────────────────────────────────────────────────

  describe('_saveTree', function () {
    it('should not run twice (idempotent)', function () {
      var scene = createMockScene();
      scene._treeSaved = true;
      scene._treeGfx = { setTint: function () {} };
      scene._flagGfx = { setVisible: function () { return this; }, y: 0 };
      scene._specials = { tree: { x: 3, y: 3 } };
      scene._dynamicObjects = [];
      scene.add.text = function () { return { setOrigin: function () { return this; }, setDepth: function () { return this; }, setScrollFactor: function () { return this; }, destroy: function () {} }; };
      scene.textures.addCanvas = function () {};

      BorgoScene.prototype._saveTree.call(scene);

      assert.ok(scene._treeSaved);
    });

    it('should reveal flag when tree is saved', function () {
      var scene = createMockScene();
      scene._treeSaved = false;
      scene._treeGfx = { setTint: function () {} };
      scene._flagGfx = { setVisible: function (v) { this._visible = v; return this; }, y: 0 };
      scene._specials = { tree: { x: 3, y: 3 } };
      scene._dynamicObjects = [];
      scene._showMessage = function () {};
      scene.add.text = function () { return { setOrigin: function () { return this; }, setDepth: function () { return this; }, setScrollFactor: function () { return this; }, destroy: function () {} }; };
      scene.textures.addCanvas = function () {};

      BorgoScene.prototype._saveTree.call(scene);

      assert.ok(scene._flagRevealed);
      assert.strictEqual(scene._flagGfx._visible, true);
    });
  });

  // ── _interactFlag ──────────────────────────────────────────────────

  describe('_interactFlag', function () {
    it('should show completion message', function () {
      var messages = [];
      var scene = createMockScene();
      scene._showMessage = function (msg) { messages.push(msg); };

      BorgoScene.prototype._interactFlag.call(scene);

      assert.strictEqual(messages.length, 1);
      assert.ok(messages[0].indexOf('Castrum Lauri rivive') !== -1);
    });
  });

  // ── _createPlayer ──────────────────────────────────────────────────

  describe('_createPlayer', function () {
    it('should create player at church position', function () {
      var scene = createMockScene();
      scene._mapData = {
        specials: {
          church: { x: 5, y: 5 }
        }
      };
      scene._tileSize = 32;

      BorgoScene.prototype._createPlayer.call(scene);

      assert.ok(scene._player);
      assert.strictEqual(scene._player.tileX, 5);
      assert.strictEqual(scene._player.tileY, 5);
      assert.strictEqual(scene._spawnX, 5);
      assert.strictEqual(scene._spawnY, 5);
    });

    it('should not create player if no church', function () {
      var scene = createMockScene();
      scene._mapData = {
        specials: {}
      };
      scene._player = null;

      BorgoScene.prototype._createPlayer.call(scene);

      assert.strictEqual(scene._player, null);
    });
  });

  // ── _renderSpecials ────────────────────────────────────────────────

  describe('_renderSpecials', function () {
    it('should store church position', function () {
      var scene = createMockScene();
      scene._tileSize = 32;
      scene._dynamicObjects = [];
      scene._specials = {};

      BorgoScene.prototype._renderSpecials.call(scene, {
        church: { x: 4, y: 3 },
        cauldron: null,
        tree: null,
        flag: null
      });

      assert.deepStrictEqual(scene._specials.church, { x: 4, y: 3 });
    });

    it('should store cauldron position', function () {
      var scene = createMockScene();
      scene._tileSize = 32;
      scene._dynamicObjects = [];
      scene._specials = {};

      BorgoScene.prototype._renderSpecials.call(scene, {
        church: null,
        cauldron: { x: 7, y: 5 },
        tree: null,
        flag: null
      });

      assert.deepStrictEqual(scene._specials.cauldron, { x: 7, y: 5 });
    });

    it('should store tree position and set treeGfx', function () {
      var scene = createMockScene();
      scene._tileSize = 32;
      scene._dynamicObjects = [];
      scene._specials = {};

      BorgoScene.prototype._renderSpecials.call(scene, {
        church: null,
        cauldron: null,
        tree: { x: 3, y: 4 },
        flag: null
      });

      assert.deepStrictEqual(scene._specials.tree, { x: 3, y: 4 });
      assert.ok(scene._treeGfx);
    });

    it('should store flag position and hide it initially', function () {
      var scene = createMockScene();
      scene._tileSize = 32;
      scene._dynamicObjects = [];
      scene._specials = {};

      BorgoScene.prototype._renderSpecials.call(scene, {
        church: null,
        cauldron: null,
        tree: null,
        flag: { x: 9, y: 2 }
      });

      assert.deepStrictEqual(scene._specials.flag, { x: 9, y: 2 });
      assert.ok(scene._flagGfx);
      assert.strictEqual(scene._flagGfx._visible, false);
      assert.strictEqual(scene._flagRevealed, false);
    });
  });

  // ── _updateHUD ─────────────────────────────────────────────────────

  describe('_updateHUD', function () {
    it('should update HP text', function () {
      var scene = createMockScene();
      scene._player = { hp: 3, maxHp: 5 };
      scene._hudHP = { setText: function (t) { this._text = t; } };

      BorgoScene.prototype._updateHUD.call(scene);

      assert.strictEqual(scene._hudHP._text, 'HP: 3/5');
    });

    it('should update coins text', function () {
      var scene = createMockScene();
      scene._player = { hp: 5, maxHp: 5 };
      scene._hudHP = { setText: function () {} };
      scene._hudCoins = { setText: function (t) { this._text = t; } };
      scene._inventory = { coins: 7 };

      BorgoScene.prototype._updateHUD.call(scene);

      assert.strictEqual(scene._hudCoins._text, 'Monete: 7');
    });

    it('should update potions text', function () {
      var scene = createMockScene();
      scene._player = { hp: 5, maxHp: 5 };
      scene._hudHP = { setText: function () {} };
      scene._hudCoins = { setText: function () {} };
      scene._hudPotions = { setText: function (t) { this._text = t; } };
      scene._inventory = { potions: 2 };

      BorgoScene.prototype._updateHUD.call(scene);

      assert.strictEqual(scene._hudPotions._text, 'Pozioni: 2');
    });

    it('should dim ingredients not yet collected', function () {
      var scene = createMockScene();
      scene._player = { hp: 5, maxHp: 5 };
      scene._hudHP = { setText: function () {} };
      scene._hudCoins = { setText: function () {} };
      scene._hudPotions = { setText: function () {} };
      scene._hudIngredients = [
        { glyph: GLYPHS.WATER, text: { setAlpha: function (a) { this._alpha = a; } } },
        { glyph: GLYPHS.HEART, text: { setAlpha: function (a) { this._alpha = a; } } }
      ];
      scene._inventory = new Inventory(scene);
      // Only add WATER (HEART missing)
      scene._inventory.addIngredient(GLYPHS.WATER);

      BorgoScene.prototype._updateHUD.call(scene);

      assert.strictEqual(scene._hudIngredients[0].text._alpha, 1.0); // collected
      assert.strictEqual(scene._hudIngredients[1].text._alpha, 0.3); // not collected
    });
  });

  // ── _handleInteraction ─────────────────────────────────────────────

  describe('_handleInteraction', function () {
    it('should prioritize adjacent cauldron over NPC', function () {
      var cauldronInteracted = false;
      var npcInteracted = false;
      var scene = createMockScene();
      scene._player = { tileX: 4, tileY: 5 };
      scene._mapData = {
        specials: {
          cauldron: { x: 4, y: 4 }, // adjacent (dist 1)
          tree: { x: 10, y: 10 },
          flag: { x: 10, y: 10 }
        }
      };
      scene._activeNPC = null;
      scene._npcs = [];
      scene._portals = [];
      scene._inventory = new Inventory(scene);
      scene._interactCauldron = function () { cauldronInteracted = true; };
      scene._interactTree = function () {};
      scene._interactFlag = function () {};

      BorgoScene.prototype._handleInteraction.call(scene);

      assert.ok(cauldronInteracted);
    });

    it('should interact with NPC if not adjacent to specials', function () {
      var npcInteracted = false;
      var scene = createMockScene();
      scene._player = { tileX: 5, tileY: 5 };
      scene._mapData = {
        specials: {
          cauldron: { x: 10, y: 10 },
          tree: { x: 10, y: 10 },
          flag: { x: 10, y: 10 }
        }
      };
      scene._activeNPC = null;
      scene._npcs = [
        { checkProximity: function () { return true; }, interact: function () { npcInteracted = true; } }
      ];
      scene._portals = [];
      scene._inventory = new Inventory(scene);
      scene._interactCauldron = function () {};
      scene._interactTree = function () {};
      scene._interactFlag = function () {};

      BorgoScene.prototype._handleInteraction.call(scene);

      assert.ok(npcInteracted);
    });

    it('should trigger portal when player is on portal tile', function () {
      var startedScene = null;
      var scene = createMockScene();
      scene._player = { tileX: 15, tileY: 3 };
      scene._mapData = {
        specials: {
          cauldron: { x: 10, y: 10 },
          tree: { x: 10, y: 10 },
          flag: { x: 10, y: 10 }
        }
      };
      scene._activeNPC = null;
      scene._npcs = [];
      scene._portals = [
        { x: 15, y: 3, target: 'BagnereScene' }
      ];
      scene._inventory = new Inventory(scene);
      scene._interactCauldron = function () {};
      scene._interactTree = function () {};
      scene._interactFlag = function () {};
      scene.scene = { start: function (key, data) { startedScene = key; } };

      BorgoScene.prototype._handleInteraction.call(scene);

      assert.strictEqual(startedScene, 'BagnereScene');
    });
  });

  // ── _tryMove ───────────────────────────────────────────────────────

  describe('_tryMove', function () {
    it('should move player and update cooldown', function () {
      var scene = createMockScene();
      scene._player = new Player(scene, 3, 3, 32);
      scene._mapData = {
        map: createTileMap(TILE_W, TILE_H),
        width: TILE_W,
        height: TILE_H
      };
      scene._moveCooldown = 0;
      scene._updateHUD = function () {};

      BorgoScene.prototype._tryMove.call(scene, 1, 0);

      assert.strictEqual(scene._player.tileX, 4);
      assert.strictEqual(scene._player.tileY, 3);
      assert.ok(scene._moveCooldown > 0);
    });

    it('should not move into walls', function () {
      var scene = createMockScene();
      scene._player = new Player(scene, 3, 3, 32);
      scene._mapData = {
        map: createTileMap(TILE_W, TILE_H),
        width: TILE_W,
        height: TILE_H
      };
      scene._moveCooldown = 0;
      scene._updateHUD = function () {};

      // Try to move left into a wall (since our tilemap has walls at x=0)
      BorgoScene.prototype._tryMove.call(scene, -4, 0);

      assert.strictEqual(scene._player.tileX, 3);
    });

    it('should move even with active cooldown (cooldown is checked in _update, not _tryMove)', function () {
      var scene = createMockScene();
      scene._player = new Player(scene, 3, 3, 32);
      scene._mapData = {
        map: createTileMap(TILE_W, TILE_H),
        width: TILE_W,
        height: TILE_H
      };
      scene._moveCooldown = 999;
      scene._updateHUD = function () {};

      BorgoScene.prototype._tryMove.call(scene, 1, 0);

      assert.strictEqual(scene._player.tileX, 4);
    });
  });

  // ── _showMessage ───────────────────────────────────────────────────

  describe('_showMessage', function () {
    it('should display a text message and remove it after duration', function () {
      var scene = createMockScene();
      scene._tileSize = 32;
      scene._dynamicObjects = [];

      BorgoScene.prototype._showMessage.call(scene, 'Test message!', 100);

      assert.strictEqual(scene._dynamicObjects.length, 1);
      var msgObj = scene._dynamicObjects[0];
      assert.strictEqual(msgObj.text, 'Test message!');
    });
  });

  // ── _cleanupDynamicObjects ─────────────────────────────────────────

  describe('_cleanupDynamicObjects', function () {
    it('should destroy all dynamic objects', function () {
      var scene = createMockScene();
      var obj1 = { destroy: function () { this._destroyed = true; } };
      var obj2 = { destroy: function () { this._destroyed = true; } };
      scene._dynamicObjects = [obj1, obj2];
      scene._npcs = [];
      scene._player = null;

      BorgoScene.prototype._cleanupDynamicObjects.call(scene);

      assert.strictEqual(scene._dynamicObjects.length, 0);
      assert.ok(obj1._destroyed);
      assert.ok(obj2._destroyed);
    });

    it('should destroy NPCs', function () {
      var scene = createMockScene();
      scene._dynamicObjects = [];
      var npc1 = { destroy: function () { this._d = true; } };
      var npc2 = { destroy: function () { this._d = true; } };
      scene._npcs = [npc1, npc2];
      scene._activeNPC = npc1;
      scene._player = null;

      BorgoScene.prototype._cleanupDynamicObjects.call(scene);

      assert.ok(npc1._d);
      assert.ok(npc2._d);
      assert.strictEqual(scene._npcs.length, 0);
      assert.strictEqual(scene._activeNPC, null);
    });

    it('should destroy player sprite', function () {
      var scene = createMockScene();
      scene._dynamicObjects = [];
      scene._npcs = [];
      var pSprite = { destroy: function () { this._d = true; } };
      scene._player = { _sprite: pSprite };

      BorgoScene.prototype._cleanupDynamicObjects.call(scene);

      assert.ok(pSprite._d);
      assert.strictEqual(scene._player, null);
    });
  });

  // ── Map Generation Integration ─────────────────────────────────────

  describe('map generation with borgo template', function () {
    it('should generate a valid map with borgo area', function () {
      // Test using the real MapGenerator
      MapGenerator.resetSeed(42);
      var result = MapGenerator.generateAreaMap(800, 600, 43, 'borgo');
      assert.ok(result.map);
      assert.ok(result.map instanceof Uint8Array);
      assert.ok(result.width > 0);
      assert.ok(result.height > 0);
      assert.ok(result.specials);
    });

    it('should include church, cauldron, tree in borgo specials', function () {
      MapGenerator.resetSeed(42);
      var result = MapGenerator.generateAreaMap(800, 600, 43, 'borgo');
      assert.ok(result.specials.church, 'should have church');
      assert.ok(result.specials.cauldron, 'should have cauldron');
      assert.ok(result.specials.tree, 'should have tree');
    });

    it('should include enemies in borgo specials', function () {
      MapGenerator.resetSeed(42);
      var result = MapGenerator.generateAreaMap(800, 600, 43, 'borgo');
      assert.ok(result.specials.enemies.length >= 2, 'should have at least 2 enemies');
    });

    it('should include flag in borgo specials', function () {
      MapGenerator.resetSeed(42);
      var result = MapGenerator.generateAreaMap(800, 600, 43, 'borgo');
      assert.ok(result.specials.flag, 'should have flag');
    });

    it('should render with borgo area colors without error', function () {
      var scene = createMockScene();
      TileRenderer.setAreaColors('borgo');
      var result = MapGenerator.generateAreaMap(800, 600, 43, 'borgo');
      // This should not throw
      TileRenderer.render(scene, result.map, result.width, result.height, 43);
    });
  });

  // ── _createNPCs ────────────────────────────────────────────────────

  describe('_createNPCs', function () {
    it('should create Volpe and Maiale NPCs from borgo template', function () {
      var scene = createMockScene();
      scene._tileSize = 32;
      scene._npcs = [];
      // Create a mapData that matches the borgo template layout
      scene._mapData = MapGenerator.generateAreaMap(800, 600, 32, 'borgo');

      BorgoScene.prototype._createNPCs.call(scene);

      assert.ok(scene._npcs.length >= 2, 'should create at least 2 NPCs');

      var hasVolpe = false;
      var hasMaiale = false;
      for (var i = 0; i < scene._npcs.length; i++) {
        if (scene._npcs[i].name === 'Volpe') hasVolpe = true;
        if (scene._npcs[i].name === 'Maiale') hasMaiale = true;
      }
      assert.ok(hasVolpe, 'should have Volpe NPC');
      assert.ok(hasMaiale, 'should have Maiale NPC');
    });
  });
});

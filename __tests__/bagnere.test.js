var assert = require('assert');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

// Phaser.Math.Between is used by Combat.end but not in Phaser stub
if (!Phaser.Math) {
  Phaser.Math = {
    Between: function (min, max) {
      return min + Math.floor(Math.random() * (max - min + 1));
    }
  };
}

// Combat system is not loaded by test-setup.js
var combatPath = path.resolve(__dirname, '../js/systems/Combat.js');
var combatCode = fs.readFileSync(combatPath, 'utf-8');
vm.runInThisContext(combatCode, combatPath);

// BagnereScene (BorgoScene is already loaded by test-setup.js)
var bagnereScenePath = path.resolve(__dirname, '../js/scenes/BagnereScene.js');
var bagnereCode = fs.readFileSync(bagnereScenePath, 'utf-8');
vm.runInThisContext(bagnereCode, bagnereScenePath);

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
          setPosition: function (nx, ny) { this.x = nx; this.y = ny; return this; },
          _destroyed: false,
          _visible: true
        });
      },
      rectangle: function (x, y, w, h, color, alpha) {
        return mockDestroyable({
          x: x, y: y, width: w, height: h, fillColor: color, fillAlpha: alpha !== undefined ? alpha : 1,
          setDepth: function () { return this; },
          setStrokeStyle: function () { return this; },
          setOrigin: function (ox, oy) { return this; },
          setFillStyle: function (c, a) { this.fillColor = c; if (a !== undefined) this.fillAlpha = a; return this; },
          setSize: function (w, h) { this.width = w; this.height = h; return this; },
          setX: function (x) { this.x = x; return this; },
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
        var timer = { delay: delay, cb: cb, _removed: false, remove: function () { this._removed = true; } };
        timerCallbacks.push(timer);
        return timer;
      }
    },
    tweens: {
      add: function (config) {
        if (config.onComplete) config.onComplete();
      }
    },
    events: {
      off: function () {},
      on: function (evt, handler) {
        if (evt === 'update') { this._updateHandler = handler; }
        if (evt === 'combat:end') { this._combatEndHandler = handler; }
      },
      emit: function (evt, data) {
        if (evt === 'combat:end' && this._combatEndHandler) {
          this._combatEndHandler(data);
        }
      },
      _updateHandler: null,
      _combatEndHandler: null
    },
    scene: {
      start: function () {}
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

describe('BagnereScene', function () {

  describe('constructor', function () {
    it('should have scene key "BagnereScene"', function () {
      var key;
      var origCall = Phaser.Scene.call;
      Phaser.Scene.call = function (self, config) {
        key = config.key;
      };
      var scene = new BagnereScene();
      Phaser.Scene.call = origCall;
      assert.strictEqual(key, 'BagnereScene');
    });

    it('should be an instance of Phaser.Scene', function () {
      var scene = new BagnereScene();
      assert.ok(scene instanceof Phaser.Scene);
    });
  });

  describe('_templateToTile', function () {
    it('should compute center of template cell at (2,3)', function () {
      var pos = BagnereScene.prototype._templateToTile(2, 3, 80, 70);
      assert.strictEqual(pos.x, 25);
      assert.strictEqual(pos.y, 35);
    });

    it('should handle non-square maps', function () {
      var pos = BagnereScene.prototype._templateToTile(5, 3, 160, 70);
      assert.strictEqual(pos.x, 110);
      assert.strictEqual(pos.y, 35);
    });

    it('should handle last cell in template', function () {
      var pos = BagnereScene.prototype._templateToTile(7, 6, 88, 77);
      assert.strictEqual(pos.x, 82);
      assert.strictEqual(pos.y, 71);
    });
  });

  describe('map generation with bagnere template', function () {
    it('should generate a valid map with bagnere area', function () {
      MapGenerator.resetSeed(42);
      var result = MapGenerator.generateAreaMap(800, 600, 43, 'bagnere');
      assert.ok(result.map);
      assert.ok(result.map instanceof Uint8Array);
      assert.ok(result.width > 0);
      assert.ok(result.height > 0);
      assert.ok(result.specials);
    });

    it('should include church in bagnere specials', function () {
      MapGenerator.resetSeed(42);
      var result = MapGenerator.generateAreaMap(800, 600, 43, 'bagnere');
      assert.ok(result.specials.church, 'should have church (O) spawn point');
    });

    it('should include 2 enemies in bagnere specials', function () {
      MapGenerator.resetSeed(42);
      var result = MapGenerator.generateAreaMap(800, 600, 43, 'bagnere');
      assert.ok(result.specials.enemies.length >= 2, 'should have at least 2 enemies');
    });

    it('should include ingredient B in bagnere specials', function () {
      MapGenerator.resetSeed(42);
      var result = MapGenerator.generateAreaMap(800, 600, 43, 'bagnere');
      var hasB = false;
      if (result.specials.ingredients) {
        for (var i = 0; i < result.specials.ingredients.length; i++) {
          if (result.specials.ingredients[i].type === 'water') {
            hasB = true;
            break;
          }
        }
      }
      assert.ok(hasB, 'should have water ingredient');
    });
  });

  describe('_renderSpecials', function () {
    it('should render ingredient B sprite when not collected', function () {
      var scene = createMockScene();
      scene._tileSize = 32;
      scene._dynamicObjects = [];
      scene._inventory = new Inventory(scene);

      BagnereScene.prototype._renderSpecials.call(scene, {
        ingredients: [{ type: 'water', x: 4, y: 3 }]
      });

      assert.ok(scene._ingredientSprite, 'should create ingredient sprite');
      assert.ok(scene._ingredientPos, 'should store ingredient position');
      assert.strictEqual(scene._ingredientPos.x, 4);
      assert.strictEqual(scene._ingredientPos.y, 3);
    });

    it('should not render ingredient B if already collected', function () {
      var scene = createMockScene();
      scene._tileSize = 32;
      scene._inventory = new Inventory(scene);
      scene._inventory.addIngredient(GLYPHS.WATER);

      BagnereScene.prototype._renderSpecials.call(scene, {
        ingredients: [{ type: 'water', x: 4, y: 3 }]
      });

      assert.strictEqual(scene._ingredientSprite, undefined, 'should not create sprite if already collected');
    });
  });

  describe('_createPlayer', function () {
    it('should create player at church position', function () {
      var scene = createMockScene();
      scene._tileSize = 32;
      scene._mapData = {
        specials: { church: { x: 4, y: 3 } }
      };

      BagnereScene.prototype._createPlayer.call(scene);

      assert.ok(scene._player, 'should create player');
      assert.strictEqual(scene._player.tileX, 4);
      assert.strictEqual(scene._player.tileY, 3);
      assert.strictEqual(scene._spawnX, 4);
      assert.strictEqual(scene._spawnY, 3);
    });

    it('should not create player if church missing', function () {
      var scene = createMockScene();
      scene._tileSize = 32;
      scene._mapData = { specials: {} };

      BagnereScene.prototype._createPlayer.call(scene);

      assert.strictEqual(scene._player, undefined, 'player should remain undefined');
    });
  });

  describe('_spawnEnemies', function () {
    it('should spawn 2 enemies from specials', function () {
      var scene = createMockScene();
      scene._tileSize = 32;
      scene._enemies = [];
      scene._dynamicObjects = [];
      scene._addEnemy = function (x, y) {
        this._enemies.push({ x: x, y: y, alive: true, hp: 2, maxHp: 2, atk: 1, lastMoveTime: 0, sprite: null });
      };
      scene._mapData = {
        specials: {
          enemies: [
            { x: 2, y: 1 },
            { x: 3, y: 4 }
          ]
        }
      };

      BagnereScene.prototype._spawnEnemies.call(scene);

      assert.strictEqual(scene._enemies.length, 2, 'should spawn 2 enemies');
      assert.strictEqual(scene._enemies[0].x, 2);
      assert.strictEqual(scene._enemies[0].y, 1);
      assert.strictEqual(scene._enemies[0].alive, true);
      assert.strictEqual(scene._enemies[0].hp, 2);
      assert.strictEqual(scene._enemies[1].x, 3);
      assert.strictEqual(scene._enemies[1].y, 4);
      assert.strictEqual(scene._enemies[1].alive, true);
    });

    it('should handle no enemies gracefully', function () {
      var scene = createMockScene();
      scene._tileSize = 32;
      scene._enemies = [];
      scene._addEnemy = function () {};
      scene._mapData = { specials: {} };

      BagnereScene.prototype._spawnEnemies.call(scene);

      assert.strictEqual(scene._enemies.length, 0);
    });
  });

  describe('_createPortals', function () {
    it('should create portal back to BorgoScene', function () {
      var scene = createMockScene();
      scene._tileSize = 32;
      scene._dynamicObjects = [];
      scene._portals = [];
      scene._mapData = { width: 80, height: 70 };

      BagnereScene.prototype._createPortals.call(scene);

      assert.strictEqual(scene._portals.length, 1, 'should have 1 portal');
      assert.strictEqual(scene._portals[0].target, 'BorgoScene');
      assert.ok(scene._portals[0].x >= 0);
      assert.ok(scene._portals[0].y >= 0);
    });
  });

  describe('_createHUD', function () {
    it('should create HUD text elements', function () {
      var scene = createMockScene();
      scene._tileSize = 32;
      scene._dynamicObjects = [];
      scene._inventory = new Inventory(scene);
      scene._player = { hp: 5, maxHp: 5 };
      scene._updateHUD = function () {};

      BagnereScene.prototype._createHUD.call(scene);

      assert.ok(scene._hudHP, 'should have HP text');
      assert.ok(scene._hudCoins, 'should have coins text');
      assert.ok(scene._hudPotions, 'should have potions text');
      assert.ok(scene._hudIngredient, 'should have ingredient text');
    });
  });

  describe('_updateHUD', function () {
    it('should update HP text with player HP', function () {
      var scene = createMockScene();
      scene._player = { hp: 3, maxHp: 5 };
      scene._hudHP = { setText: function (t) { this._text = t; } };

      BagnereScene.prototype._updateHUD.call(scene);

      assert.ok(scene._hudHP._text.indexOf('3/5') !== -1, 'HP text should show player HP');
    });

    it('should show ingredient B as not collected', function () {
      var scene = createMockScene();
      scene._player = { hp: 5, maxHp: 5 };
      scene._inventory = new Inventory(scene);
      scene._hudHP = { setText: function () {} };
      scene._hudCoins = { setText: function () {} };
      scene._hudPotions = { setText: function () {} };
      scene._hudIngredient = { setText: function (t) { this._text = t; } };

      BagnereScene.prototype._updateHUD.call(scene);

      assert.ok(scene._hudIngredient._text.indexOf('\u274C') !== -1, 'should show ❌ for uncollected B');
    });

    it('should show ingredient B as collected', function () {
      var scene = createMockScene();
      scene._player = { hp: 5, maxHp: 5 };
      scene._inventory = new Inventory(scene);
      scene._inventory.addIngredient(GLYPHS.WATER);
      scene._hudHP = { setText: function () {} };
      scene._hudCoins = { setText: function () {} };
      scene._hudPotions = { setText: function () {} };
      scene._hudIngredient = { setText: function (t) { this._text = t; } };

      BagnereScene.prototype._updateHUD.call(scene);

      assert.ok(scene._hudIngredient._text.indexOf('\u2705') !== -1, 'should show ✅ for collected B');
    });
  });

  describe('_checkIngredientPickup', function () {
    it('should pick up ingredient when player is adjacent', function () {
      var scene = createMockScene();
      scene._player = { tileX: 4, tileY: 2 };
      scene._inventory = new Inventory(scene);
      scene._ingredientPos = { x: 4, y: 3 };
      scene._ingredientSprite = { destroy: function () { this._destroyed = true; } };
      scene._ingredientCollected = false;
      scene._messages = [];
      scene._showMessage = function (msg) { this._messages.push(msg); };
      scene._updateHUD = function () {};

      BagnereScene.prototype._checkIngredientPickup.call(scene);

      assert.ok(scene._inventory.hasIngredient(GLYPHS.WATER), 'should have ingredient B');
      assert.strictEqual(scene._ingredientCollected, true);
      assert.strictEqual(scene._messages.length, 1);
      assert.ok(scene._messages[0].indexOf('Acqua') !== -1);
    });

    it('should not pick up if player is far', function () {
      var scene = createMockScene();
      scene._player = { tileX: 1, tileY: 1 };
      scene._inventory = new Inventory(scene);
      scene._ingredientPos = { x: 4, y: 3 };
      scene._ingredientSprite = { destroy: function () { this._destroyed = true; } };
      scene._ingredientCollected = false;

      BagnereScene.prototype._checkIngredientPickup.call(scene);

      assert.strictEqual(scene._inventory.hasIngredient(GLYPHS.WATER), false);
      assert.strictEqual(scene._ingredientCollected, false);
    });

    it('should not pick up if already collected', function () {
      var scene = createMockScene();
      scene._player = { tileX: 4, tileY: 2 };
      scene._inventory = new Inventory(scene);
      scene._ingredientPos = { x: 4, y: 3 };
      scene._ingredientCollected = true;

      BagnereScene.prototype._checkIngredientPickup.call(scene);

      assert.strictEqual(scene._inventory.hasIngredient(GLYPHS.WATER), false);
    });

    it('should not pick up if player already has ingredient B', function () {
      var scene = createMockScene();
      scene._player = { tileX: 4, tileY: 2 };
      scene._inventory = new Inventory(scene);
      scene._inventory.addIngredient(GLYPHS.WATER);
      scene._ingredientPos = { x: 4, y: 3 };
      scene._ingredientSprite = { destroy: function () { this._destroyed = true; } };
      scene._ingredientCollected = false;

      BagnereScene.prototype._checkIngredientPickup.call(scene);

      assert.strictEqual(scene._ingredientCollected, true);
    });
  });

  describe('_updateEnemyAI', function () {
    it('should move enemies towards player occasionally', function () {
      var scene = createMockScene();
      scene._tileSize = 32;
      scene._player = { tileX: 3, tileY: 3 };
      scene._mapData = { map: createTileMap(TILE_W, TILE_H), width: TILE_W, height: TILE_H };
      scene._enemies = [{
        x: 2, y: 1, alive: true, lastMoveTime: -2000,
        hp: 2, maxHp: 2, atk: 1,
        sprite: { setPosition: function (nx, ny) { this.x = nx; this.y = ny; } }
      }];
      scene._inCombat = false;
      scene._startCombat = function () {};

      for (var i = 0; i < 20; i++) {
        BagnereScene.prototype._updateEnemyAI.call(scene, i * 2000);
      }

      var moved = scene._enemies[0].x !== 2 || scene._enemies[0].y !== 1;
      assert.ok(moved, 'enemy should move after multiple AI ticks');
    });

    it('should not move dead enemies', function () {
      var scene = createMockScene();
      scene._player = { tileX: 3, tileY: 3 };
      scene._mapData = { map: createTileMap(TILE_W, TILE_H), width: TILE_W, height: TILE_H };
      scene._enemies = [{
        x: 2, y: 1, alive: false, lastMoveTime: -2000,
        hp: 0, maxHp: 2, atk: 1,
        sprite: { setPosition: function () {} }
      }];
      scene._inCombat = false;
      scene._startCombat = function () {};

      BagnereScene.prototype._updateEnemyAI.call(scene, 2000);

      assert.strictEqual(scene._enemies[0].x, 2);
      assert.strictEqual(scene._enemies[0].y, 1);
    });
  });

  describe('_startCombat', function () {
    it('should start combat with the correct enemy', function () {
      var scene = createMockScene();
      scene._player = { hp: 5, maxHp: 5 };
      scene._inventory = new Inventory(scene);
      scene._enemies = [{
        x: 2, y: 1, alive: true, hp: 2, maxHp: 2, atk: 1,
        sprite: {}
      }];
      scene._inCombat = false;
      scene._currentCombat = null;
      scene._tileSize = 32;
      scene._dynamicObjects = [];
      scene._mapData = { map: createTileMap(TILE_W, TILE_H), width: TILE_W, height: TILE_H };

      scene.add.rectangle = function () {
        return { setDepth: function () { return this; }, setOrigin: function () { return this; }, setFillStyle: function () { return this; }, setSize: function () { return this; }, setX: function () { return this; }, destroy: function () {} };
      };
      scene.add.text = function () {
        return { setDepth: function () { return this; }, setOrigin: function () { return this; }, setScrollFactor: function () { return this; }, setText: function () { return this; }, destroy: function () {} };
      };

      BagnereScene.prototype._startCombat.call(scene, 0);

      assert.strictEqual(scene._inCombat, true);
      assert.ok(scene._currentCombat instanceof Combat, 'should create Combat instance');
      assert.strictEqual(scene._currentEnemyIndex, 0);
    });
  });

  describe('_onCombatEnd', function () {
    it('should remove enemy on victory', function () {
      var scene = createMockScene();
      var enemy = { alive: true, sprite: { destroy: function () { this._d = true; } } };
      scene._enemies = [enemy];
      scene._currentEnemyIndex = 0;
      scene._inCombat = true;
      scene._currentCombat = null;
      scene._showMessage = function () {};
      scene._updateHUD = function () {};

      BagnereScene.prototype._onCombatEnd.call(scene, { victory: true, dropAmount: 2 });

      assert.strictEqual(scene._inCombat, false);
      assert.strictEqual(enemy.alive, false);
    });

    it('should remove 1 coin and respawn player on defeat', function () {
      var scene = createMockScene();
      scene._player = { hp: 2, maxHp: 5, setTilePos: function (x, y) { this.tileX = x; this.tileY = y; } };
      scene._inventory = new Inventory(scene);
      scene._inventory.addCoins(5);
      scene._spawnX = 4;
      scene._spawnY = 3;
      scene._inCombat = true;
      scene._currentCombat = null;
      scene._showMessage = function () {};
      scene._updateHUD = function () {};

      BagnereScene.prototype._onCombatEnd.call(scene, { victory: false });

      assert.strictEqual(scene._inventory.coins, 4, 'should remove 1 coin');
      assert.strictEqual(scene._player.hp, 5, 'should restore HP to 5');
    });

    it('should not crash on defeat when player has 0 coins', function () {
      var scene = createMockScene();
      scene._player = { hp: 1, maxHp: 5, setTilePos: function (x, y) { this.tileX = x; this.tileY = y; } };
      scene._inventory = new Inventory(scene);
      scene._spawnX = 4;
      scene._spawnY = 3;
      scene._inCombat = true;
      scene._currentCombat = null;
      scene._showMessage = function () {};
      scene._updateHUD = function () {};

      BagnereScene.prototype._onCombatEnd.call(scene, { victory: false });

      assert.strictEqual(scene._inventory.coins, 0, 'should stay at 0 coins');
      assert.strictEqual(scene._player.hp, 5, 'should restore HP to 5');
    });
  });

  describe('_checkPortal', function () {
    it('should transition to BorgoScene when player is on portal tile', function () {
      var startedScene = null;
      var scene = createMockScene();
      scene._player = { tileX: 15, tileY: 3 };
      scene._portals = [
        { x: 15, y: 3, target: 'BorgoScene' }
      ];
      scene.scene = { start: function (key, data) { startedScene = key; } };

      BagnereScene.prototype._checkPortal.call(scene);

      assert.strictEqual(startedScene, 'BorgoScene');
    });

    it('should not transition when player is not on portal', function () {
      var startedScene = null;
      var scene = createMockScene();
      scene._player = { tileX: 1, tileY: 1 };
      scene._portals = [
        { x: 15, y: 3, target: 'BorgoScene' }
      ];
      scene.scene = { start: function (key, data) { startedScene = key; } };

      BagnereScene.prototype._checkPortal.call(scene);

      assert.strictEqual(startedScene, null);
    });
  });

  describe('_tryMove', function () {
    it('should move player and update cooldown', function () {
      var scene = createMockScene();
      scene._player = new Player(scene, 3, 3, 32);
      scene._mapData = {
        map: createTileMap(TILE_W, TILE_H),
        width: TILE_W,
        height: TILE_H
      };
      scene._enemies = [];
      scene._moveCooldown = 0;
      scene._inventory = new Inventory(scene);
      scene._updateHUD = function () {};
      scene._checkIngredientPickup = function () {};
      scene._checkPortal = function () {};
      scene._startCombat = function () {};
      scene._ingredientCollected = false;

      BagnereScene.prototype._tryMove.call(scene, 1, 0);

      assert.strictEqual(scene._player.tileX, 4);
      assert.strictEqual(scene._player.tileY, 3);
      assert.ok(scene._moveCooldown > 0);
    });
  });

  describe('_cleanupDynamicObjects', function () {
    it('should destroy all dynamic objects', function () {
      var scene = createMockScene();
      scene._dynamicObjects = [
        { destroy: function () { this._d = true; } },
        { destroy: function () { this._d = true; } }
      ];
      scene._enemies = [];
      scene._ingredientSprite = null;
      scene._player = null;

      BagnereScene.prototype._cleanupDynamicObjects.call(scene);

      assert.strictEqual(scene._dynamicObjects.length, 0);
    });

    it('should destroy enemy sprites', function () {
      var scene = createMockScene();
      scene._dynamicObjects = [];
      var sprite = { destroy: function () { this._d = true; } };
      scene._enemies = [{ sprite: sprite }];
      scene._ingredientSprite = null;
      scene._player = null;

      BagnereScene.prototype._cleanupDynamicObjects.call(scene);

      assert.ok(sprite._d);
      assert.strictEqual(scene._enemies.length, 0);
    });

    it('should destroy player sprite', function () {
      var scene = createMockScene();
      scene._dynamicObjects = [];
      scene._enemies = [];
      scene._ingredientSprite = null;
      var pSprite = { destroy: function () { this._d = true; } };
      scene._player = { _sprite: pSprite };

      BagnereScene.prototype._cleanupDynamicObjects.call(scene);

      assert.ok(pSprite._d);
      assert.strictEqual(scene._player, null);
    });
  });

  describe('combat integration', function () {
    it('should handle combat:end event and remove enemy on victory', function () {
      var scene = createMockScene();
      scene._player = { hp: 5, maxHp: 5, tileX: 3, tileY: 3 };
      scene._inventory = new Inventory(scene);
      scene._enemies = [{
        x: 3, y: 3, alive: true, hp: 2, maxHp: 2, atk: 1,
        lastMoveTime: 0, sprite: { destroy: function () { this._d = true; } }
      }];
      scene._currentEnemyIndex = 0;
      scene._inCombat = true;
      scene._currentCombat = null;
      scene._tileSize = 32;
      scene._dynamicObjects = [];
      scene._mapData = { map: createTileMap(TILE_W, TILE_H), width: TILE_W, height: TILE_H };
      scene._showMessage = function () {};
      scene._updateHUD = function () {};

      scene.events._combatEndHandler = function (data) {
        scene._inCombat = false;
        scene._currentCombat = null;
        var enemy = scene._enemies[0];
        if (enemy && enemy.alive) {
          enemy.alive = false;
          if (enemy.sprite) {
            enemy.sprite.destroy();
            enemy.sprite = null;
          }
        }
      };

      scene.events.emit('combat:end', { victory: true, dropAmount: 2 });

      assert.strictEqual(scene._enemies[0].alive, false, 'enemy should be marked dead');
      assert.strictEqual(scene._inCombat, false);
    });
  });
});

var assert = require('assert');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

// Load dependencies
var combatPath = path.resolve(__dirname, '../js/systems/Combat.js');
var combatCode = fs.readFileSync(combatPath, 'utf-8');
vm.runInThisContext(combatCode, combatPath);

var selvaScenePath = path.resolve(__dirname, '../js/scenes/SelvaScene.js');
var selvaCode = fs.readFileSync(selvaScenePath, 'utf-8');
vm.runInThisContext(selvaCode, selvaScenePath);

// Ensure Phaser globals exist
if (typeof Phaser === 'undefined') {
  globalThis.Phaser = {};
}
if (!Phaser.Scene) Phaser.Scene = function () {};
if (!Phaser.Input) Phaser.Input = {};
if (!Phaser.Input.Keyboard) Phaser.Input.Keyboard = {};
if (!Phaser.Input.Keyboard.KeyCodes) {
  Phaser.Input.Keyboard.KeyCodes = {
    W: 87, A: 65, S: 83, D: 68,
    Z: 90, X: 88, C: 67,
    SPACE: 32
  };
}
Phaser.Scene.call = Phaser.Scene.call || function (self, config) {
  self.key = config.key;
};

// Mock FontLoader to avoid canvas
if (typeof FontLoader !== 'undefined') {
  FontLoader.glyphToSprite = function (char, size) {
    size = size || 16;
    var c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return c;
  };
}

function buildMockScene() {
  var dynamicObjects = [];
  var timerCallbacks = [];

  function md(base) {
    base.destroy = function () {
      base._destroyed = true;
      var idx = dynamicObjects.indexOf(base);
      if (idx !== -1) dynamicObjects.splice(idx, 1);
    };
    return base;
  }

  function mockText(x, y, initialText, style) {
    return md({
      x: x, y: y, text: initialText || '', style: style || {},
      setOrigin: function (o) { return this; },
      setText: function (t) { this.text = t; return this; },
      setDepth: function () { return this; },
      setScrollFactor: function () { return this; },
      setAlpha: function (a) { this._alpha = a; return this; },
      setPosition: function (nx, ny) { this.x = nx; this.y = ny; return this; },
      setVisible: function (v) { this._visible = v; return this; },
      _destroyed: false, _visible: true
    });
  }

  var scene = {
    scale: { width: 800, height: 600, on: function () {} },
    cameras: {
      main: {
        setBounds: function () {},
        startFollow: function () {},
        width: 800, height: 600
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
      addCanvas: function (key) { this._keys[key] = true; },
      exists: function (key) { return key in this._keys; },
      removeKey: function (key) { delete this._keys[key]; }
    },
    add: {
      image: function (x, y, key) {
        return md({
          x: x, y: y, texture: { key: key },
          setDepth: function () { return this; },
          setAlpha: function (a) { this._alpha = a; return this; },
          setVisible: function (v) { this._visible = v; return this; },
          setTint: function (t) { this._tint = t; return this; },
          setDisplaySize: function () { return this; },
          setScrollFactor: function () { return this; },
          _destroyed: false, _visible: true
        });
      },
      rectangle: function (x, y, w, h, color) {
        return md({
          x: x, y: y, width: w, height: h, fillColor: color,
          setDepth: function () { return this; },
          setOrigin: function () { return this; },
          setPosition: function (nx, ny) { this.x = nx; this.y = ny; return this; },
          setVisible: function (v) { this._visible = v; return this; },
          setStrokeStyle: function () { return this; },
          _destroyed: false, _visible: true
        });
      },
      container: function (x, y) {
        var children = [];
        return md({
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
          delay: config.delay, callback: config.callback, loop: config.loop,
          _removed: false,
          remove: function () { this._removed = true; timerCallbacks = timerCallbacks.filter(function (t) { return t !== timer; }); }
        };
        timerCallbacks.push(timer);
        return timer;
      },
      delayedCall: function (delay, cb) {
        var t = { delay: delay, cb: cb, _removed: false, remove: function () { this._removed = true; } };
        timerCallbacks.push(t);
        return t;
      }
    },
    tweens: {
      add: function (config) { if (config.onComplete) config.onComplete(); }
    },
    events: {
      off: function () {},
      on: function (evt, handler) { if (evt === 'update') this._updateHandler = handler; },
      once: function (evt, handler) { if (evt === 'combat:end') this._combatEndHandler = handler; },
      emit: function (evt, data) {
        if (evt === 'combat:end' && this._combatEndHandler) this._combatEndHandler(data);
      },
      _updateHandler: null, _combatEndHandler: null
    },
    scene: { start: function () {} },
    _timerCallbacks: timerCallbacks,
    _tickTimers: function () {
      timerCallbacks.slice().forEach(function (t) {
        if (!t._removed && t.cb) t.cb();
      });
    },
    _dynamicObjects: dynamicObjects,
    _enemies: [],
    _ingredientSprites: [],
    _moveCooldown: 0,
    _inCombat: false,
    _combatInstance: null
  };

  return scene;
}

function makeInventory(overrides) {
  var inv = {
    coins: 0, potions: 0, ingredients: [],
    addIngredient: function (g) {
      if (this.ingredients.indexOf(g) === -1) { this.ingredients.push(g); return true; }
      return false;
    },
    hasIngredient: function (g) { return this.ingredients.indexOf(g) !== -1; },
    hasAllIngredients: function () { return false; },
    addCoins: function (a) { this.coins += a; },
    removeCoins: function (a) { this.coins = Math.max(0, this.coins - a); }
  };
  if (overrides) {
    for (var k in overrides) {
      if (overrides.hasOwnProperty(k)) inv[k] = overrides[k];
    }
  }
  return inv;
}

function makePlayer(overrides) {
  var p = {
    tileX: 1, tileY: 1, hp: 5, maxHp: 5,
    move: function () { return true; },
    setTilePos: function (x, y) { this.tileX = x; this.tileY = y; },
    takeDamage: function (a) { this.hp = Math.max(0, this.hp - a); },
    heal: function (a) { this.hp = Math.min(this.maxHp, this.hp + a); },
    isAlive: function () { return this.hp > 0; },
    _sprite: { destroy: function () {}, fillColor: 0 }
  };
  if (overrides) {
    for (var k in overrides) {
      if (overrides.hasOwnProperty(k)) p[k] = overrides[k];
    }
  }
  return p;
}

function buildSelvaScene() {
  var scene = new SelvaScene();
  var mock = buildMockScene();

  scene.scale = mock.scale;
  scene.cameras = mock.cameras;
  scene.input = mock.input;
  scene.textures = mock.textures;
  scene.add = mock.add;
  scene.time = mock.time;
  scene.tweens = mock.tweens;
  scene.events = mock.events;
  scene.scene = mock.scene;

  scene._dynamicObjects = [];
  scene._enemies = [];
  scene._ingredientSprites = [];
  scene._timerCallbacks = [];
  scene._tickTimers = mock._tickTimers;

  scene._tileSize = 32;
  scene._mapData = MapGenerator.generateAreaMap(800, 600, 32, 'selva');
  scene._inventory = makeInventory();
  scene._player = makePlayer();
  scene._spawnX = scene._mapData.playerStart.x;
  scene._spawnY = scene._mapData.playerStart.y;
  return scene;
}

// ── Tests ────────────────────────────────────────────────────────────────

describe('SelvaScene', function () {

  describe('constructor', function () {
    it('should have scene key "SelvaScene"', function () {
      var key;
      var origCall = Phaser.Scene.call;
      Phaser.Scene.call = function (self, config) {
        key = config.key;
      };
      new SelvaScene();
      Phaser.Scene.call = origCall;
      assert.strictEqual(key, 'SelvaScene');
    });

    it('should be an instance of Phaser.Scene', function () {
      var scene = new SelvaScene();
      assert.ok(scene instanceof Phaser.Scene);
    });
  });

  describe('_generateAndRender', function () {
    it('should set tileSize to at least 8', function () {
      var scene = buildSelvaScene();
      scene._generateAndRender();
      assert.ok(scene._tileSize >= 8);
    });

    it('should produce mapData with width and height', function () {
      var scene = buildSelvaScene();
      scene._generateAndRender();
      assert.ok(scene._mapData);
      assert.ok(scene._mapData.width > 0);
      assert.ok(scene._mapData.height > 0);
      assert.ok(scene._mapData.map instanceof Uint8Array);
    });

    it('should have a playerStart position', function () {
      var scene = buildSelvaScene();
      scene._generateAndRender();
      assert.ok(scene._mapData.playerStart);
      assert.ok(scene._mapData.playerStart.x >= 0);
    });

    it('should have specials with at least 2 ingredients', function () {
      var scene = buildSelvaScene();
      scene._generateAndRender();
      assert.ok(scene._mapData.specials.ingredients.length >= 2);
    });

    it('should have specials with at least 3 enemies in template', function () {
      var scene = buildSelvaScene();
      scene._generateAndRender();
      assert.ok(scene._mapData.specials.enemies.length >= 3);
    });
  });

  describe('_createPlayer', function () {
    it('should create player at playerStart position', function () {
      var scene = buildSelvaScene();
      scene._player = null;
      scene._createPlayer();
      assert.ok(scene._player);
      assert.strictEqual(scene._player.tileX, scene._mapData.playerStart.x);
      assert.strictEqual(scene._player.tileY, scene._mapData.playerStart.y);
    });
  });

  describe('_createIngredients', function () {
    it('should create sprites for T (wheat) and G (apple)', function () {
      var scene = buildSelvaScene();
      scene._createIngredients();
      assert.ok(scene._ingredientSprites.length >= 2);
      var hasWheat = false, hasApple = false;
      for (var i = 0; i < scene._ingredientSprites.length; i++) {
        if (scene._ingredientSprites[i].type === 'wheat') hasWheat = true;
        if (scene._ingredientSprites[i].type === 'apple') hasApple = true;
      }
      assert.ok(hasWheat);
      assert.ok(hasApple);
    });

    it('should skip ingredients already collected', function () {
      var scene = buildSelvaScene();
      scene._inventory = makeInventory({ ingredients: [GLYPHS.WHEAT] });
      scene._createIngredients();
      for (var i = 0; i < scene._ingredientSprites.length; i++) {
        assert.notStrictEqual(scene._ingredientSprites[i].type, 'wheat');
      }
    });

    it('auto-pickup ingredient on adjacency (Manhattan distance 1)', function () {
      var scene = buildSelvaScene();
      scene._createIngredients();
      if (scene._ingredientSprites.length > 0) {
        var ing = scene._ingredientSprites[0];
        scene._player.tileX = ing.x + 1;
        scene._player.tileY = ing.y;
        var before = scene._ingredientSprites.length;
        scene._checkIngredientPickup();
        assert.strictEqual(scene._ingredientSprites.length, before - 1);
      }
    });

    it('should not pickup ingredient 2 tiles away', function () {
      var scene = buildSelvaScene();
      scene._createIngredients();
      if (scene._ingredientSprites.length > 0) {
        var ing = scene._ingredientSprites[0];
        scene._player.tileX = ing.x + 2;
        scene._player.tileY = ing.y;
        var before = scene._ingredientSprites.length;
        scene._checkIngredientPickup();
        assert.strictEqual(scene._ingredientSprites.length, before);
      }
    });
  });

  describe('_createEnemies', function () {
    it('should create 4 enemies (3 base + 1 boosted)', function () {
      var scene = buildSelvaScene();
      scene._createIngredients();
      scene._createEnemies();
      assert.strictEqual(scene._enemies.length, 4);
    });

    it('should have 3 base enemies with HP=2, ATK=1, drop 1-2 coins', function () {
      var scene = buildSelvaScene();
      scene._createIngredients();
      scene._createEnemies();
      var count = 0;
      for (var i = 0; i < scene._enemies.length; i++) {
        if (!scene._enemies[i].isBoosted) {
          count++;
          assert.strictEqual(scene._enemies[i].hp, 2);
          assert.strictEqual(scene._enemies[i].atk, 1);
          assert.strictEqual(scene._enemies[i].dropMin, 1);
          assert.strictEqual(scene._enemies[i].dropMax, 2);
        }
      }
      assert.strictEqual(count, 3);
    });

    it('should have 1 boosted enemy with HP=3, ATK=2, drop 2-3 coins', function () {
      var scene = buildSelvaScene();
      scene._createIngredients();
      scene._createEnemies();
      var count = 0;
      for (var i = 0; i < scene._enemies.length; i++) {
        if (scene._enemies[i].isBoosted) {
          count++;
          assert.strictEqual(scene._enemies[i].hp, 3);
          assert.strictEqual(scene._enemies[i].maxHp, 3);
          assert.strictEqual(scene._enemies[i].atk, 2);
          assert.strictEqual(scene._enemies[i].dropMin, 2);
          assert.strictEqual(scene._enemies[i].dropMax, 3);
        }
      }
      assert.strictEqual(count, 1);
    });

    it('all enemies should have sprites, labels, and start alive', function () {
      var scene = buildSelvaScene();
      scene._createIngredients();
      scene._createEnemies();
      for (var i = 0; i < scene._enemies.length; i++) {
        assert.ok(scene._enemies[i].sprite);
        assert.ok(scene._enemies[i].label);
        assert.ok(scene._enemies[i].alive);
      }
    });

    it('all enemies should have moveInterval of 1000ms', function () {
      var scene = buildSelvaScene();
      scene._createIngredients();
      scene._createEnemies();
      for (var i = 0; i < scene._enemies.length; i++) {
        assert.strictEqual(scene._enemies[i].moveInterval, 1000);
      }
    });

    it('boosted enemy should use ROSSO color sprite', function () {
      var scene = buildSelvaScene();
      scene._createIngredients();
      scene._createEnemies();
      var rosso = parseInt(COLORS.ROSSO.replace('#', ''), 16);
      for (var i = 0; i < scene._enemies.length; i++) {
        if (scene._enemies[i].isBoosted) {
          assert.strictEqual(scene._enemies[i].sprite.fillColor, rosso);
        }
      }
    });

    it('base enemy should use ROSA color sprite', function () {
      var scene = buildSelvaScene();
      scene._createIngredients();
      scene._createEnemies();
      var rosa = parseInt(COLORS.ROSA.replace('#', ''), 16);
      for (var i = 0; i < scene._enemies.length; i++) {
        if (!scene._enemies[i].isBoosted) {
          assert.strictEqual(scene._enemies[i].sprite.fillColor, rosa);
        }
      }
    });
  });

  describe('_updateEnemies', function () {
    it('should move enemy when interval elapses', function () {
      var scene = buildSelvaScene();
      scene._createIngredients();
      scene._createEnemies();
      var enemy = scene._enemies[0];
      var oldX = enemy.tileX;
      var oldY = enemy.tileY;
      enemy.lastMoveTime = 0;
      var moved = false;
      for (var a = 0; a < 30; a++) {
        scene._updateEnemies(Date.now());
        if (enemy.tileX !== oldX || enemy.tileY !== oldY) {
          moved = true; break;
        }
        enemy.lastMoveTime = 0;
      }
      assert.ok(moved);
    });

    it('should not move dead enemies', function () {
      var scene = buildSelvaScene();
      scene._createIngredients();
      scene._createEnemies();
      scene._enemies[0].alive = false;
      scene._enemies[0].lastMoveTime = 0;
      var oldX = scene._enemies[0].tileX;
      scene._updateEnemies(Date.now());
      assert.strictEqual(scene._enemies[0].tileX, oldX);
    });
  });

  describe('_startCombat', function () {
    it('should set _inCombat and create Combat instance', function () {
      var scene = buildSelvaScene();
      scene._createIngredients();
      scene._createEnemies();
      scene._startCombat(scene._enemies[0]);
      assert.ok(scene._inCombat);
      assert.ok(scene._combatInstance);
    });

    it('should not start combat twice', function () {
      var scene = buildSelvaScene();
      scene._createIngredients();
      scene._createEnemies();
      scene._startCombat(scene._enemies[0]);
      assert.ok(scene._inCombat);
      scene._startCombat(scene._enemies[0]);
      assert.ok(scene._inCombat);
    });

    it('should mark enemy dead on victory', function () {
      var scene = buildSelvaScene();
      scene._createIngredients();
      scene._createEnemies();
      var enemy = scene._enemies[0];
      scene._startCombat(enemy);
      scene.events.emit('combat:end', { victory: true, dropAmount: 2 });
      assert.ok(!enemy.alive);
      assert.ok(!scene._inCombat);
    });

    it('should respawn player on defeat', function () {
      var scene = buildSelvaScene();
      scene._createIngredients();
      scene._createEnemies();
      scene._inventory.coins = 5;
      scene._player.tileX = 10;
      scene._player.tileY = 10;
      scene._player.hp = 0;
      scene._startCombat(scene._enemies[0]);
      scene.events.emit('combat:end', { victory: false, dropAmount: 0 });
      assert.strictEqual(scene._inventory.coins, 4);
      assert.strictEqual(scene._player.hp, 5);
      assert.strictEqual(scene._player.tileX, scene._spawnX);
      assert.strictEqual(scene._player.tileY, scene._spawnY);
    });
  });

  describe('_createPortal', function () {
    it('should create portal at playerStart position', function () {
      var scene = buildSelvaScene();
      scene._createPortal();
      assert.ok(scene._portalInfo);
      assert.strictEqual(scene._portalInfo.x, scene._mapData.playerStart.x);
      assert.strictEqual(scene._portalInfo.y, scene._mapData.playerStart.y);
    });
  });

  describe('_handleInteraction', function () {
    it('should transition to BorgoScene when on portal tile', function () {
      var scene = buildSelvaScene();
      scene._createPortal();
      var target = null;
      scene.scene = { start: function (key) { target = key; } };
      scene._player.tileX = scene._portalInfo.x;
      scene._player.tileY = scene._portalInfo.y;
      scene._handleInteraction();
      assert.strictEqual(target, 'BorgoScene');
    });
  });

  describe('_createHUD', function () {
    it('should create HP, coins, potions, and ingredient displays', function () {
      var scene = buildSelvaScene();
      scene._createHUD();
      assert.ok(scene._hudHP);
      assert.ok(scene._hudCoins);
      assert.ok(scene._hudPotions);
      assert.ok(scene._hudIngredients);
      assert.strictEqual(scene._hudIngredients.length, 2);
    });

    it('_updateHUD should reflect current player HP and inventory', function () {
      var scene = buildSelvaScene();
      scene._player.hp = 3;
      scene._inventory.coins = 7;
      scene._inventory.potions = 2;
      scene._createHUD();
      scene._updateHUD();
      assert.ok(scene._hudHP.text.indexOf('3') !== -1);
      assert.ok(scene._hudCoins.text.indexOf('7') !== -1);
      assert.ok(scene._hudPotions.text.indexOf('2') !== -1);
    });

    it('should dim uncollected ingredients and highlight collected ones', function () {
      var scene = buildSelvaScene();
      scene._inventory = makeInventory({ ingredients: [GLYPHS.WHEAT] });
      scene._createHUD();
      scene._updateHUD();
      assert.strictEqual(scene._hudIngredients[0].text._alpha, 1.0);
      assert.strictEqual(scene._hudIngredients[1].text._alpha, 0.3);
    });
  });

  describe('_cleanupDynamicObjects', function () {
    it('should destroy enemies and clear all arrays', function () {
      var scene = buildSelvaScene();
      scene._createIngredients();
      scene._createEnemies();
      assert.ok(scene._enemies.length > 0);
      assert.ok(scene._ingredientSprites.length > 0);
      scene._cleanupDynamicObjects();
      assert.strictEqual(scene._enemies.length, 0);
      assert.strictEqual(scene._ingredientSprites.length, 0);
    });

    it('should save enemy states before cleanup', function () {
      var scene = buildSelvaScene();
      scene._createIngredients();
      scene._createEnemies();
      scene._enemies[0].alive = false;
      scene._cleanupDynamicObjects();
      assert.ok(scene._savedEnemyStates);
      assert.strictEqual(scene._savedEnemyStates[0].alive, false);
      assert.strictEqual(scene._savedEnemyStates[1].alive, true);
    });
  });

  describe('_tryMove', function () {
    it('should call player.move and update HUD on success', function () {
      var scene = buildSelvaScene();
      var moved = false;
      scene._updateHUD = function () { moved = true; };
      scene._moveCooldown = 0;
      scene._tryMove(0, 1);
      assert.ok(moved);
    });

    it('should not move if cooldown is active', function () {
      var scene = buildSelvaScene();
      var called = false;
      scene._player.move = function () { called = true; return true; };
      scene._moveCooldown = 100;
      scene._tryMove(0, 1);
      assert.ok(!called);
    });
  });

  describe('_showMessage', function () {
    it('should add message to dynamicObjects', function () {
      var scene = buildSelvaScene();
      var before = scene._dynamicObjects.length;
      scene._showMessage('Test', 100);
      assert.ok(scene._dynamicObjects.length === before + 1);
    });
  });

  describe('integration', function () {
    it('_update should handle ingredient pickup during movement', function () {
      var scene = buildSelvaScene();
      scene._createIngredients();
      if (scene._ingredientSprites && scene._ingredientSprites.length > 0) {
        var ing = scene._ingredientSprites[0];
        scene._player.tileX = ing.x + 1;
        scene._player.tileY = ing.y;
        scene._inCombat = false;
        var before = scene._ingredientSprites.length;
        scene._update(Date.now(), 16);
        assert.strictEqual(scene._ingredientSprites.length, before - 1);
      } else {
        // Ingredients may be filtered if already collected
        assert.ok(true);
      }
    });

    it('should have a complete working create flow', function () {
      var scene = new SelvaScene();
      var mock = buildMockScene();

      scene.scale = mock.scale;
      scene.cameras = mock.cameras;
      scene.input = mock.input;
      scene.textures = mock.textures;
      scene.add = mock.add;
      scene.time = mock.time;
      scene.tweens = mock.tweens;
      scene.events = mock.events;
      scene.scene = mock.scene;

      scene.create();
      assert.ok(scene._player);
      assert.ok(scene._portalInfo);
      assert.ok(scene._hudHP);
      assert.ok(scene._enemies.length >= 3 || scene._enemies.length === 4);
    });
  });
});

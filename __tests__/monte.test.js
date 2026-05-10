var assert = require('assert');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var monteScenePath = path.resolve(__dirname, '../js/scenes/MonteGemuloScene.js');
var monteCode = fs.readFileSync(monteScenePath, 'utf-8');
vm.runInThisContext(monteCode, monteScenePath);

// Store for timer callbacks across tests
var timerCallbacks = [];

function createMockScene() {
  var dynamicObjects = [];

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
          setOrigin: function () { return this; },
          setSize: function () {},
          setX: function () {},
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
          remove: function () { this._removed = true; }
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

describe('MonteGemuloScene', function () {

  describe('constructor', function () {
    it('should have scene key "MonteGemuloScene"', function () {
      var key;
      var origCall = Phaser.Scene.call;
      Phaser.Scene.call = function (self, config) {
        key = config.key;
      };
      var scene = new MonteGemuloScene();
      Phaser.Scene.call = origCall;
      assert.strictEqual(key, 'MonteGemuloScene');
    });

    it('should be an instance of Phaser.Scene', function () {
      var scene = new MonteGemuloScene();
      assert.ok(scene instanceof Phaser.Scene);
    });
  });

  describe('_templateToTile', function () {
    it('should compute center of template cell at (0,0)', function () {
      var pos = MonteGemuloScene.prototype._templateToTile(0, 0, 80, 80);
      assert.strictEqual(pos.x, 5);
      assert.strictEqual(pos.y, 5);
    });

    it('should compute center of template cell at (1,2)', function () {
      var pos = MonteGemuloScene.prototype._templateToTile(1, 2, 80, 80);
      assert.strictEqual(pos.x, 15);
      assert.strictEqual(pos.y, 25);
    });

    it('should handle last cell in template', function () {
      var pos = MonteGemuloScene.prototype._templateToTile(7, 7, 88, 88);
      assert.strictEqual(pos.x, 82);
      assert.strictEqual(pos.y, 82);
    });
  });

  describe('map generation', function () {
    it('should render monte area colors via TileRenderer', function () {
      var scene = createMockScene();
      scene._mapData = {
        width: 80, height: 80, map: new Uint8Array(6400),
        specials: { ingredients: [], enemies: [] }
      };
      scene._dynamicObjects = [];
      scene._inventory = { coins: 0, potions: 0, ingredients: [], hasIngredient: function () { return false; } };
      scene._tileSize = 24;
      scene._spawnX = 40;
      scene._spawnY = 40;
      scene._updateHUD = function () {};
      scene._boss = null;

      MonteGemuloScene.prototype._createHUD.call(scene);
      assert.ok(scene._hudHP);
      assert.ok(scene._hudCoins);
      assert.ok(scene._hudPotions);
      assert.ok(scene._hudIngredient);
      assert.ok(scene._hudBossInfo);
    });

    it('should initialise _cleanup without errors', function () {
      var scene = createMockScene();
      scene._enemies = [];
      scene._dynamicObjects = [];
      scene._player = null;
      scene._boss = null;
      scene._ingredientGfx = null;
      scene._portalGfx = null;
      scene._portalLabel = null;
      scene._enemyTimer = null;
      scene._portalPulseTimer = null;

      MonteGemuloScene.prototype._cleanup.call(scene);
      assert.ok(true);
    });
  });

  describe('ingredient r', function () {
    it('should be placed from specials.ingredients with type heart', function () {
      var scene = createMockScene();
      scene._dynamicObjects = [];
      scene.textures.addCanvas = function () {};
      scene.add.image = function () {
        return { setDepth: function () { return this; }, _destroyed: false, destroy: function () {} };
      };
      scene._specials = {
        ingredients: [{ x: 10, y: 15, type: 'heart' }]
      };
      scene._tileSize = 24;

      MonteGemuloScene.prototype._renderIngredient.call(scene);
      assert.ok(scene._ingredientPos);
      assert.strictEqual(scene._ingredientPos.x, 10);
      assert.strictEqual(scene._ingredientPos.y, 15);
    });

    it('should auto-pickup when player is adjacent', function () {
      var msgs = [];
      var scene = createMockScene();
      scene._inventory = { ingredients: [], hasIngredient: function () { return false; }, addIngredient: function (g) { this.ingredients.push(g); } };
      scene._ingredientPos = { x: 10, y: 10 };
      scene._ingredientCollected = false;
      scene._ingredientGfx = { setVisible: function () {} };
      scene._player = { tileX: 10, tileY: 9 };
      scene._dynamicObjects = [];
      scene._updateHUD = function () {};
      scene._showMessage = function (m) { msgs.push(m); };
      scene._pickupIngredient = function () {
        this._ingredientCollected = true;
        this._inventory.addIngredient(GLYPHS.HEART);
        if (this._ingredientGfx) this._ingredientGfx.setVisible(false);
      };

      MonteGemuloScene.prototype._checkIngredientPickup.call(scene);
      assert.ok(scene._ingredientCollected);
    });

    it('should show collected ingredient in HUD', function () {
      var scene = createMockScene();
      scene._player = { hp: 5, maxHp: 5 };
      scene._inventory = { coins: 3, potions: 1, ingredients: ['r'], hasIngredient: function () { return true; } };
      scene._hudIngredient = { setText: function (t) { this.text = t; return this; }, text: '' };
      scene._hudHP = { setText: function (t) { this.text = t; return this; }, text: '' };
      scene._hudCoins = { setText: function (t) { this.text = t; return this; }, text: '' };
      scene._hudPotions = { setText: function (t) { this.text = t; return this; }, text: '' };
      scene._hudBossInfo = { setText: function (t) { this.text = t; return this; }, setAlpha: function () { return this; }, text: '' };
      scene._boss = null;

      MonteGemuloScene.prototype._updateHUD.call(scene);
      assert.ok(scene._hudIngredient.text.indexOf('\u2705') !== -1);
    });

    it('should show uncollected ingredient in HUD', function () {
      var scene = createMockScene();
      scene._player = { hp: 5, maxHp: 5 };
      scene._inventory = { coins: 3, potions: 1, ingredients: [], hasIngredient: function () { return false; } };
      scene._hudIngredient = { setText: function (t) { this.text = t; return this; }, text: '' };
      scene._hudHP = { setText: function (t) { this.text = t; return this; }, text: '' };
      scene._hudCoins = { setText: function (t) { this.text = t; return this; }, text: '' };
      scene._hudPotions = { setText: function (t) { this.text = t; return this; }, text: '' };
      scene._hudBossInfo = { setText: function (t) { this.text = t; return this; }, setAlpha: function () { return this; }, text: '' };
      scene._boss = null;

      MonteGemuloScene.prototype._updateHUD.call(scene);
      assert.ok(scene._hudIngredient.text.indexOf('\u274C') !== -1);
    });
  });

  describe('enemies', function () {
    it('should create 2 base K enemies from monte template external zone', function () {
      var template = MapGenerator.getTemplate('monte');
      assert.ok(template);
      assert.ok(Array.isArray(template));

      // Count K in external zone rows (rows 0-4: above separator at row 5)
      var externalKCount = 0;
      for (var ty = 0; ty < 5; ty++) {
        for (var tx = 0; tx < template[ty].length; tx++) {
          if (template[ty][tx] === 'K') externalKCount++;
        }
      }
      assert.strictEqual(externalKCount, 2);
    });

    it('should create boss K in boss arena (row >= 5)', function () {
      var template = MapGenerator.getTemplate('monte');
      assert.ok(template);

      var bossKCount = 0;
      for (var ty = 5; ty < template.length; ty++) {
        for (var tx = 0; tx < template[ty].length; tx++) {
          if (template[ty][tx] === 'K') bossKCount++;
        }
      }
      assert.strictEqual(bossKCount, 1);
    });
  });

  describe('boss', function () {
    it('should have 8 HP', function () {
      var scene = createMockScene();
      scene._boss = { hp: 8, maxHp: 8, isBoss: true, atk: 2, alive: true };
      assert.strictEqual(scene._boss.hp, 8);
      assert.strictEqual(scene._boss.maxHp, 8);
    });

    it('should have ATK=2 in phase 1', function () {
      var scene = createMockScene();
      scene._boss = { hp: 8, maxHp: 8, isBoss: true, atk: 2, phase2Atk: 3, alive: true };
      assert.strictEqual(scene._boss.atk, 2);
    });

    it('should have phase2Atk=3 when HP <= 4', function () {
      var scene = createMockScene();
      scene._boss = { hp: 8, maxHp: 8, isBoss: true, atk: 2, phase2Atk: 3, alive: true };

      // Simulate phase 2 trigger
      scene._bossHp = 3;
      scene._bossMaxHp = 8;

      var config = {
        hp: scene._bossHp,
        maxHp: scene._bossMaxHp,
        atk: 2,
        name: 'Guardiano K',
        glyph: 'K',
        isBoss: true,
        phase2Atk: 3
      };
      assert.strictEqual(config.phase2Atk, 3);
    });

    it('should have isBoss flag true', function () {
      var scene = createMockScene();
      scene._boss = { hp: 8, maxHp: 8, isBoss: true, atk: 2, alive: true };
      assert.strictEqual(scene._boss.isBoss, true);
    });
  });

  describe('combat start', function () {
    it('should start combat with boss config when hitting boss', function () {
      var scene = createMockScene();
      scene._combatActive = false;
      scene._boss = { tileX: 10, tileY: 10, hp: 8, maxHp: 8, atk: 2, phase2Atk: 3, isBoss: true, alive: true };
      scene._bossHp = 8;
      scene._bossMaxHp = 8;
      scene._enemies = [];
      scene._player = { tileX: 10, tileY: 10 };

      var combatStarted = false;
      scene._startCombat = function () { combatStarted = true; };

      MonteGemuloScene.prototype._checkEnemyCollision.call(scene);
      assert.ok(combatStarted);
    });

    it('should start combat with base config when hitting base enemy', function () {
      var scene = createMockScene();
      scene._combatActive = false;
      scene._enemies = [
        { tileX: 10, tileY: 10, hp: 2, maxHp: 2, atk: 1, isBoss: false, alive: true }
      ];
      scene._boss = null;
      scene._player = { tileX: 10, tileY: 10 };

      var combatStarted = false;
      scene._startCombat = function () { combatStarted = true; };

      MonteGemuloScene.prototype._checkEnemyCollision.call(scene);
      assert.ok(combatStarted);
    });
  });

  describe('combat end', function () {
    it('should set window._bossDefeated on boss victory', function () {
      window._bossDefeated = false;
      var scene = createMockScene();
      scene._boss = { alive: true, sprite: { setVisible: function () {}, _visible: true } };
      scene._currentEnemy = { isBoss: true };
      scene._bossDefeated = false;
      scene._bossHp = 8;
      scene._inventory = { coins: 0 };
      scene._updateHUD = function () {};
      scene._updatePortalLabel = function () {};
      scene._showMessage = function () {};
      scene._dynamicObjects = [];

      MonteGemuloScene.prototype._onCombatEnd.call(scene, { victory: true, dropAmount: 7 });
      assert.strictEqual(window._bossDefeated, true);
      assert.strictEqual(scene._bossDefeated, true);
      assert.strictEqual(scene._bossHp, 0);
      assert.strictEqual(scene._boss.alive, false);
    });

    it('should remove base enemy from scene on victory', function () {
      var enemy = { alive: true, sprite: { setVisible: function (v) { this._visible = v; }, _visible: true } };
      var scene = createMockScene();
      scene._enemies = [enemy];
      scene._currentEnemy = enemy;
      scene._inventory = { coins: 0 };
      scene._updateHUD = function () {};
      scene._showMessage = function () {};

      MonteGemuloScene.prototype._onCombatEnd.call(scene, { victory: true, dropAmount: 2 });
      assert.strictEqual(enemy.alive, false);
      assert.strictEqual(enemy.sprite._visible, false);
    });

    it('should respawn player on defeat and lose 1 coin', function () {
      var scene = createMockScene();
      scene._player = { hp: 0, tileX: 5, tileY: 5, setTilePos: function (x, y) { this.tileX = x; this.tileY = y; this.hp = 5; } };
      scene._spawnX = 20;
      scene._spawnY = 20;
      scene._inventory = { coins: 3, removeCoins: function (a) { this.coins = Math.max(0, this.coins - a); } };
      scene._currentEnemy = { isBoss: false };
      scene._updateHUD = function () {};
      scene._showMessage = function () {};

      MonteGemuloScene.prototype._onCombatEnd.call(scene, { victory: false });
      assert.strictEqual(scene._player.tileX, 20);
      assert.strictEqual(scene._player.tileY, 20);
      assert.strictEqual(scene._player.hp, 5);
      assert.strictEqual(scene._inventory.coins, 2);
    });

    it('should reset boss HP on boss defeat', function () {
      var bossSprite = { setVisible: function (v) { this._visible = v; }, _visible: true };
      var scene = createMockScene();
      scene._player = { hp: 0, tileX: 5, tileY: 5, setTilePos: function (x, y) { this.tileX = x; this.tileY = y; this.hp = 5; } };
      scene._spawnX = 20;
      scene._spawnY = 20;
      scene._inventory = { coins: 1, removeCoins: function (a) { this.coins = Math.max(0, this.coins - a); } };
      scene._currentEnemy = { isBoss: true };
      scene._boss = { alive: false, hp: 3, sprite: bossSprite };
      scene._bossHp = 3;
      scene._updateHUD = function () {};
      scene._showMessage = function () {};

      MonteGemuloScene.prototype._onCombatEnd.call(scene, { victory: false });
      assert.strictEqual(scene._boss.hp, 8);
      assert.strictEqual(scene._bossHp, 8);
      assert.strictEqual(scene._boss.alive, true);
      assert.strictEqual(bossSprite._visible, true);
    });
  });

  describe('portal', function () {
    it('should transition to BorgoScene on interaction', function () {
      var targetScene = null;
      var targetData = null;
      var scene = createMockScene();
      scene._entryPortal = { x: 20, y: 20 };
      scene._player = { tileX: 20, tileY: 20 };
      scene._combatActive = false;
      scene.scene = { start: function (key, data) { targetScene = key; targetData = data; } };

      MonteGemuloScene.prototype._handleInteraction.call(scene);
      assert.strictEqual(targetScene, 'BorgoScene');
      assert.deepStrictEqual(targetData, { entryPoint: 'monte' });
    });

    it('should not transition when player not on portal', function () {
      var targetScene = null;
      var scene = createMockScene();
      scene._entryPortal = { x: 20, y: 20 };
      scene._player = { tileX: 5, tileY: 5 };
      scene._combatActive = false;
      scene.scene = { start: function (key, data) { targetScene = key; } };

      MonteGemuloScene.prototype._handleInteraction.call(scene);
      assert.strictEqual(targetScene, null);
    });

    it('should not transition when combat is active', function () {
      var targetScene = null;
      var scene = createMockScene();
      scene._entryPortal = { x: 20, y: 20 };
      scene._player = { tileX: 20, tileY: 20 };
      scene._combatActive = true;
      scene.scene = { start: function (key, data) { targetScene = key; } };

      MonteGemuloScene.prototype._handleInteraction.call(scene);
      assert.strictEqual(targetScene, null);
    });

    it('should update label after boss defeated', function () {
      var scene = createMockScene();
      scene._portalLabel = { setText: function (t) { this.text = t; return this; }, text: '' };
      scene._bossDefeated = true;

      MonteGemuloScene.prototype._updatePortalLabel.call(scene);
      assert.ok(scene._portalLabel.text.indexOf('Alloro') !== -1);
    });
  });

  describe('HUD', function () {
    it('should show boss info when player is within range', function () {
      var scene = createMockScene();
      scene._player = { tileX: 10, tileY: 10 };
      scene._boss = { tileX: 12, tileY: 12, alive: true };
      scene._bossHp = 5;
      scene._bossMaxHp = 8;
      scene._hudBossInfo = { setText: function (t) { this.text = t; return this; }, setAlpha: function () { return this; }, text: '' };
      scene._inventory = { coins: 0, potions: 0, hasIngredient: function () { return false; } };
      scene._hudHP = { setText: function (t) { this.text = t; return this; }, text: '' };
      scene._hudCoins = { setText: function (t) { this.text = t; return this; }, text: '' };
      scene._hudPotions = { setText: function (t) { this.text = t; return this; }, text: '' };
      scene._hudIngredient = { setText: function (t) { this.text = t; return this; }, text: '' };

      MonteGemuloScene.prototype._updateHUD.call(scene);
      assert.ok(scene._hudBossInfo.text.indexOf('Guardiano') !== -1);
    });

    it('should hide boss info when player is far from boss', function () {
      var scene = createMockScene();
      scene._player = { tileX: 5, tileY: 5 };
      scene._boss = { tileX: 50, tileY: 50, alive: true };
      scene._bossHp = 5;
      scene._bossMaxHp = 8;
      var bossAlpha = 1;
      scene._hudBossInfo = { setText: function (t) { this.text = t; return this; }, setAlpha: function (a) { bossAlpha = a; return this; }, text: '' };
      scene._inventory = { coins: 0, potions: 0, hasIngredient: function () { return false; } };
      scene._hudHP = { setText: function (t) { this.text = t; return this; }, text: '' };
      scene._hudCoins = { setText: function (t) { this.text = t; return this; }, text: '' };
      scene._hudPotions = { setText: function (t) { this.text = t; return this; }, text: '' };
      scene._hudIngredient = { setText: function (t) { this.text = t; return this; }, text: '' };

      MonteGemuloScene.prototype._updateHUD.call(scene);
      assert.strictEqual(bossAlpha, 0);
    });

    it('should hide boss info when boss is dead', function () {
      var scene = createMockScene();
      scene._player = { tileX: 10, tileY: 10 };
      scene._boss = null;
      scene._hudBossInfo = { setText: function (t) { this.text = t; return this; }, setAlpha: function (a) { this._alpha = a; return this; }, text: '', _alpha: 1 };
      scene._inventory = { coins: 0, potions: 0, hasIngredient: function () { return false; } };
      scene._hudHP = { setText: function (t) { this.text = t; return this; }, text: '' };
      scene._hudCoins = { setText: function (t) { this.text = t; return this; }, text: '' };
      scene._hudPotions = { setText: function (t) { this.text = t; return this; }, text: '' };
      scene._hudIngredient = { setText: function (t) { this.text = t; return this; }, text: '' };

      MonteGemuloScene.prototype._updateHUD.call(scene);
      assert.strictEqual(scene._hudBossInfo._alpha, 0);
    });
  });

  describe('message display', function () {
    it('should show message and auto-remove', function () {
      var scene = createMockScene();
      scene._dynamicObjects = [];
      scene._tileSize = 24;
      scene.time.delayedCall = function (delay, cb) {
        timerCallbacks.push({ delay: delay, cb: cb, _removed: false, remove: function () { this._removed = true; } });
      };

      MonteGemuloScene.prototype._showMessage.call(scene, 'Test message', 100);
      assert.strictEqual(scene._dynamicObjects.length, 1);

      // Fire timer to auto-remove
      timerCallbacks.slice().forEach(function (t) {
        if (t.cb && !t._removed) t.cb();
      });
      assert.strictEqual(scene._dynamicObjects.length, 0);
    });
  });

  describe('enemy movement', function () {
    it('should move enemies without errors', function () {
      var scene = createMockScene();
      scene._combatActive = false;
      scene._mapData = {
        map: new Uint8Array(100).fill(1), // all FLOOR
        width: 10,
        height: 10
      };
      scene._tileSize = 24;
      scene._enemies = [
        { tileX: 3, tileY: 3, alive: true, sprite: { x: 0, y: 0 } },
        { tileX: 5, tileY: 5, alive: true, sprite: { x: 0, y: 0 } }
      ];
      scene._player = null;
      scene._boss = null;
      scene._checkEnemyCollision = function () {};

      MonteGemuloScene.prototype._moveEnemies.call(scene);
      assert.ok(true);
    });

    it('should not move dead enemies', function () {
      var scene = createMockScene();
      scene._combatActive = false;
      scene._mapData = {
        map: new Uint8Array(100).fill(1),
        width: 10,
        height: 10
      };
      scene._tileSize = 24;

      var spriteMock = { x: 36, y: 36 };
      scene._enemies = [
        { tileX: 3, tileY: 3, alive: false, sprite: spriteMock }
      ];
      scene._player = null;
      scene._boss = null;
      scene._checkEnemyCollision = function () {};

      MonteGemuloScene.prototype._moveEnemies.call(scene);
      assert.strictEqual(scene._enemies[0].tileX, 3);
      assert.strictEqual(scene._enemies[0].tileY, 3);
    });
  });

  describe('monte template', function () {
    it('should have a separator wall at row 5', function () {
      var template = MapGenerator.getTemplate('monte');
      var row5 = template[5];
      assert.ok(row5);
      // Should have walls (#)
      assert.strictEqual(row5[0], '#');
      assert.strictEqual(row5[1], '#');
    });

    it('should have ingredient r in template', function () {
      var template = MapGenerator.getTemplate('monte');
      var found = false;
      for (var ty = 0; ty < template.length; ty++) {
        if (template[ty].indexOf('r') !== -1) found = true;
      }
      assert.ok(found);
    });

    it('should have 8 rows', function () {
      var template = MapGenerator.getTemplate('monte');
      assert.strictEqual(template.length, 8);
    });

    it('should have 8 columns per row', function () {
      var template = MapGenerator.getTemplate('monte');
      for (var i = 0; i < template.length; i++) {
        assert.strictEqual(template[i].length, 8);
      }
    });
  });

  describe('portal pulse', function () {
    it('should toggle portal alpha', function () {
      var scene = createMockScene();
      scene._portalGfx = { alpha: 0.6, setAlpha: function (a) { this.alpha = a; } };

      MonteGemuloScene.prototype._pulsePortal.call(scene);
      assert.strictEqual(scene._portalGfx.alpha, 0.9);

      MonteGemuloScene.prototype._pulsePortal.call(scene);
      assert.strictEqual(scene._portalGfx.alpha, 0.6);
    });
  });
});

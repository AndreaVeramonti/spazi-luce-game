var assert = require('assert');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

// ── Extend Phaser mock with APIs Combat.js needs ──────────────────────────

if (typeof Phaser !== 'undefined') {
  if (!Phaser.Math) {
    Phaser.Math = {};
  }
  Phaser.Math.Between = Phaser.Math.Between || function (min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  };

  // Override Rectangle stub with a richer mock
  Phaser.GameObjects.Rectangle = function (scene, x, y, w, h, color, alpha) {
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.width = w;
    this.height = h;
    this.fillColor = color;
    this.alpha = alpha || 1;
    this._destroyed = false;
    this._depth = 0;
    this._originX = 0;
    this._originY = 0;
  };
  Phaser.GameObjects.Rectangle.prototype.setDepth = function (d) { this._depth = d; return this; };
  Phaser.GameObjects.Rectangle.prototype.setOrigin = function (x, y) { this._originX = x; this._originY = y; return this; };
  Phaser.GameObjects.Rectangle.prototype.setSize = function (w, h) { this.width = w; this.height = h; };
  Phaser.GameObjects.Rectangle.prototype.setX = function (x) { this.x = x; };
  Phaser.GameObjects.Rectangle.prototype.destroy = function () { this._destroyed = true; };

  // Add Text game object
  Phaser.GameObjects.Text = function (scene, x, y, text, style) {
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.text = text;
    this.style = style;
    this._destroyed = false;
    this._depth = 0;
    this._originX = 0;
    this._originY = 0;
  };
  Phaser.GameObjects.Text.prototype.setDepth = function (d) { this._depth = d; return this; };
  Phaser.GameObjects.Text.prototype.setOrigin = function (x, y) { this._originX = x; this._originY = y; return this; };
  Phaser.GameObjects.Text.prototype.setDepth = function (d) { this._depth = d; return this; };
  Phaser.GameObjects.Text.prototype.setText = function (t) { this.text = t; };
  Phaser.GameObjects.Text.prototype.destroy = function () { this._destroyed = true; };
}

// ── Load Combat.js ──────────────────────────────────────────────────────────

var combatCode = fs.readFileSync(
  path.resolve(__dirname, '../js/systems/Combat.js'),
  'utf-8'
);
vm.runInThisContext(combatCode, path.resolve(__dirname, '../js/systems/Combat.js'));

// ── Mock factories ──────────────────────────────────────────────────────────

function createMockScene() {
  var elements = [];
  var listeners = {};

  return {
    cameras: {
      main: { width: 320, height: 240 }
    },
    events: {
      on: function (event, fn) {
        if (!listeners[event]) listeners[event] = [];
        listeners[event].push(fn);
      },
      emit: function (event, data) {
        if (listeners[event]) {
          listeners[event].forEach(function (fn) { fn(data); });
        }
      }
    },
    add: {
      rectangle: function (x, y, w, h, color, alpha) {
        var r = new Phaser.GameObjects.Rectangle(this._scene || this, x, y, w, h, color, alpha);
        elements.push(r);
        return r;
      },
      text: function (x, y, text, style) {
        var t = new Phaser.GameObjects.Text(this._scene || this, x, y, text, style);
        elements.push(t);
        return t;
      }
    },
    time: {
      delayedCall: function (delay, callback) {
        var timer = {
          _callback: callback,
          _delay: delay,
          _removed: false,
          remove: function () { this._removed = true; }
        };
        return timer;
      }
    },
    _elements: elements,
    getElements: function () { return elements; }
  };
}

function createMockPlayer(hp, maxHp) {
  hp = hp !== undefined ? hp : 5;
  maxHp = maxHp !== undefined ? maxHp : 5;
  return {
    hp: hp,
    maxHp: maxHp,
    isAlive: function () { return this.hp > 0; },
    takeDamage: function (amount) {
      this.hp = Math.max(0, this.hp - amount);
    },
    heal: function (amount) {
      this.hp = Math.min(this.maxHp, this.hp + amount);
    }
  };
}

function createMockInventory(potions, coins) {
  potions = potions !== undefined ? potions : 2;
  coins = coins !== undefined ? coins : 0;
  return {
    potions: potions,
    coins: coins,
    usePotion: function (player) {
      if (this.potions > 0) {
        this.potions--;
        player.heal(1);
        return true;
      }
      return false;
    },
    addCoins: function (amount) {
      this.coins += amount;
    }
  };
}

// ── Tests ───────────────────────────────────────────────────────────────────

describe('Combat — Default configs', function () {
  it('ENEMY_K_BASE has correct values', function () {
    assert.strictEqual(Combat.ENEMY_K_BASE.hp, 2);
    assert.strictEqual(Combat.ENEMY_K_BASE.maxHp, 2);
    assert.strictEqual(Combat.ENEMY_K_BASE.atk, 1);
    assert.strictEqual(Combat.ENEMY_K_BASE.name, 'K');
    assert.strictEqual(Combat.ENEMY_K_BASE.isBoss, false);
  });

  it('ENEMY_K_STRONG has correct values', function () {
    assert.strictEqual(Combat.ENEMY_K_STRONG.hp, 3);
    assert.strictEqual(Combat.ENEMY_K_STRONG.maxHp, 3);
    assert.strictEqual(Combat.ENEMY_K_STRONG.atk, 2);
    assert.strictEqual(Combat.ENEMY_K_STRONG.isBoss, false);
  });

  it('BOSS_K has correct values', function () {
    assert.strictEqual(Combat.BOSS_K.hp, 8);
    assert.strictEqual(Combat.BOSS_K.maxHp, 8);
    assert.strictEqual(Combat.BOSS_K.atk, 2);
    assert.strictEqual(Combat.BOSS_K.name, 'Guardiano K');
    assert.strictEqual(Combat.BOSS_K.isBoss, true);
    assert.strictEqual(Combat.BOSS_K.phase2Atk, 3);
  });
});

describe('Combat — Constructor', function () {
  it('sets initial state correctly', function () {
    var scene = createMockScene();
    var player = createMockPlayer();
    var inventory = createMockInventory();
    var config = { hp: 3, maxHp: 3, atk: 1, name: 'K', glyph: 'K', isBoss: false };

    var combat = new Combat(scene, player, inventory, config);

    assert.strictEqual(combat.turn, 'player');
    assert.strictEqual(combat.defending, false);
    assert.strictEqual(combat.phase2, false);
    assert.strictEqual(combat.gameOver, false);
    assert.strictEqual(combat.scene, scene);
    assert.strictEqual(combat.player, player);
    assert.strictEqual(combat.inventory, inventory);
    assert.strictEqual(combat.enemyConfig, config);
  });

  it('start() creates UI overlay elements', function () {
    var scene = createMockScene();
    var player = createMockPlayer();
    var inventory = createMockInventory();
    var config = { hp: 3, maxHp: 3, atk: 1, name: 'K', glyph: 'K', isBoss: false };

    var combat = new Combat(scene, player, inventory, config);
    combat.start();

    // Should have overlay, enemy label, HP bg, HP fill, player HP text, menu
    assert.ok(scene.getElements().length >= 6, 'expected at least 6 UI elements, got ' + scene.getElements().length);
  });
});

describe('Combat — playerAction', function () {
  it('attack reduces enemy HP by 1', function () {
    var scene = createMockScene();
    var player = createMockPlayer();
    var inventory = createMockInventory();
    var config = { hp: 3, maxHp: 3, atk: 1, name: 'K', glyph: 'K', isBoss: false };

    var combat = new Combat(scene, player, inventory, config);
    combat.start();

    combat.playerAction('attack');

    assert.strictEqual(config.hp, 2);
  });

  it('defend sets defending flag', function () {
    var scene = createMockScene();
    var player = createMockPlayer();
    var inventory = createMockInventory();
    var config = { hp: 3, maxHp: 3, atk: 1, name: 'K', glyph: 'K', isBoss: false };

    var combat = new Combat(scene, player, inventory, config);
    combat.start();

    combat.playerAction('defend');

    assert.strictEqual(combat.defending, true);
  });

  it('potion heals player and consumes potion when available', function () {
    var scene = createMockScene();
    var player = createMockPlayer(3, 5);
    var inventory = createMockInventory(2);
    var config = { hp: 3, maxHp: 3, atk: 1, name: 'K', glyph: 'K', isBoss: false };

    var combat = new Combat(scene, player, inventory, config);
    combat.start();

    combat.playerAction('potion');

    assert.strictEqual(player.hp, 4, 'player should be healed by 1');
    assert.strictEqual(inventory.potions, 1, 'potion should be consumed');
  });

  it('potion shows "Nessuna pozione" when no potions', function () {
    var scene = createMockScene();
    var player = createMockPlayer(3, 5);
    var inventory = createMockInventory(0);
    var config = { hp: 3, maxHp: 3, atk: 1, name: 'K', glyph: 'K', isBoss: false };

    var combat = new Combat(scene, player, inventory, config);
    combat.start();

    combat.playerAction('potion');

    assert.strictEqual(player.hp, 3, 'player should not be healed');
    assert.strictEqual(inventory.potions, 0);
  });

  it('changes turn to enemy after player action', function () {
    var scene = createMockScene();
    var player = createMockPlayer();
    var inventory = createMockInventory();
    var config = { hp: 3, maxHp: 3, atk: 1, name: 'K', glyph: 'K', isBoss: false };

    var combat = new Combat(scene, player, inventory, config);
    combat.start();

    combat.playerAction('attack');

    assert.strictEqual(combat.turn, 'enemy');
  });

  it('is no-op when game is over', function () {
    var scene = createMockScene();
    var player = createMockPlayer();
    var inventory = createMockInventory();
    var config = { hp: 3, maxHp: 3, atk: 1, name: 'K', glyph: 'K', isBoss: false };

    var combat = new Combat(scene, player, inventory, config);
    combat.start();
    combat.gameOver = true;

    combat.playerAction('attack');

    assert.strictEqual(config.hp, 3, 'hp should not change when game over');
  });
});

describe('Combat — enemyTurn', function () {
  it('damages player when not defending', function () {
    var scene = createMockScene();
    var player = createMockPlayer(5, 5);
    var inventory = createMockInventory();
    var config = { hp: 3, maxHp: 3, atk: 2, name: 'K', glyph: 'K', isBoss: false };

    var combat = new Combat(scene, player, inventory, config);
    combat.defending = false;

    combat.enemyTurn();

    assert.strictEqual(player.hp, 3, 'player should take 2 damage');
  });

  it('does no damage when defending and resets block', function () {
    var scene = createMockScene();
    var player = createMockPlayer(5, 5);
    var inventory = createMockInventory();
    var config = { hp: 3, maxHp: 3, atk: 2, name: 'K', glyph: 'K', isBoss: false };

    var combat = new Combat(scene, player, inventory, config);
    combat.defending = true;

    combat.enemyTurn();

    assert.strictEqual(player.hp, 5, 'player should take 0 damage when defending');
    assert.strictEqual(combat.defending, false, 'defending flag should reset');
  });

  it('returns turn to player after attack', function () {
    var scene = createMockScene();
    var player = createMockPlayer(5, 5);
    var inventory = createMockInventory();
    var config = { hp: 3, maxHp: 3, atk: 1, name: 'K', glyph: 'K', isBoss: false };

    var combat = new Combat(scene, player, inventory, config);
    combat.defending = false;

    combat.enemyTurn();

    assert.strictEqual(combat.turn, 'player');
  });

  it('ends combat when player HP reaches 0', function () {
    var scene = createMockScene();
    var player = createMockPlayer(1, 5);
    var config = { hp: 3, maxHp: 3, atk: 2, name: 'K', glyph: 'K', isBoss: false };

    var combat = new Combat(scene, player, null, config);
    combat.defending = false;

    combat.enemyTurn();

    assert.strictEqual(player.hp, 0);
    assert.strictEqual(combat.gameOver, true);
  });
});

describe('Combat — Boss phase2', function () {
  it('triggers phase2 when HP drops to half or below', function () {
    var scene = createMockScene();
    var player = createMockPlayer();
    var inventory = createMockInventory();
    var config = { hp: 5, maxHp: 8, atk: 2, name: 'Guardiano K', glyph: 'K', isBoss: true, phase2Atk: 3 };

    var combat = new Combat(scene, player, inventory, config);
    // Set hp to 4 (half of 8) to trigger phase2 on next action
    config.hp = 4;

    combat.playerAction('defend');

    assert.strictEqual(combat.phase2, true);
  });

  it('does double damage in phase2 (hits twice with phase2Atk)', function () {
    var scene = createMockScene();
    var player = createMockPlayer(10, 10);
    var inventory = createMockInventory();
    var config = { hp: 4, maxHp: 8, atk: 2, name: 'Guardiano K', glyph: 'K', isBoss: true, phase2Atk: 3 };

    var combat = new Combat(scene, player, inventory, config);
    combat.phase2 = true;
    combat.defending = false;

    combat.enemyTurn();

    // phase2Atk=3, hits twice = 6 damage
    assert.strictEqual(player.hp, 4, 'expected 10 - 3 - 3 = 4');
  });

  it('uses atk value in phase2 (not phase2Atk) when player is defending in phase2', function () {
    var scene = createMockScene();
    var player = createMockPlayer(10, 10);
    var inventory = createMockInventory();
    var config = { hp: 4, maxHp: 8, atk: 2, name: 'Guardiano K', glyph: 'K', isBoss: true, phase2Atk: 3 };

    var combat = new Combat(scene, player, inventory, config);
    combat.phase2 = true;
    combat.defending = true;

    combat.enemyTurn();

    // Defending blocks all damage
    assert.strictEqual(player.hp, 10, 'defending should block phase2 damage');
    assert.strictEqual(combat.defending, false, 'defending flag should reset');
  });
});

describe('Combat — end / victory / defeat', function () {
  it('victory with boss drops 5-9 coins', function () {
    var scene = createMockScene();
    var player = createMockPlayer();
    var inventory = createMockInventory(0, 0);
    var config = { hp: 1, maxHp: 8, atk: 2, name: 'Guardiano K', glyph: 'K', isBoss: true, phase2Atk: 3 };

    var combat = new Combat(scene, player, inventory, config);
    combat.end(true);

    assert.ok(inventory.coins >= 5 && inventory.coins <= 9,
      'boss should drop 5-9 coins, got ' + inventory.coins);
    assert.ok(combat.dropAmount >= 5 && combat.dropAmount <= 9,
      'dropAmount should be 5-9, got ' + combat.dropAmount);
    assert.strictEqual(combat.gameOver, true);
  });

  it('victory with base enemy drops 1-3 coins', function () {
    var scene = createMockScene();
    var player = createMockPlayer();
    var inventory = createMockInventory(0, 0);
    var config = { hp: 1, maxHp: 2, atk: 1, name: 'K', glyph: 'K', isBoss: false };

    var combat = new Combat(scene, player, inventory, config);
    combat.end(true);

    assert.ok(inventory.coins >= 1 && inventory.coins <= 3,
      'base enemy should drop 1-3 coins, got ' + inventory.coins);
    assert.strictEqual(combat.gameOver, true);
  });

  it('defeat sets gameOver without dropping coins', function () {
    var scene = createMockScene();
    var player = createMockPlayer(0, 5);
    var inventory = createMockInventory(0, 5);
    var config = { hp: 3, maxHp: 3, atk: 1, name: 'K', glyph: 'K', isBoss: false };

    var combat = new Combat(scene, player, inventory, config);
    combat.end(false);

    assert.strictEqual(combat.gameOver, true);
    assert.strictEqual(combat.dropAmount, 0);
    assert.strictEqual(inventory.coins, 5, 'coins should not change on defeat');
  });

  it('emits combat:end event with victory data', function () {
    var scene = createMockScene();
    var emitted = null;
    scene.events.on('combat:end', function (data) { emitted = data; });

    var player = createMockPlayer();
    var inventory = createMockInventory(0, 0);
    var config = { hp: 1, maxHp: 2, atk: 1, name: 'K', glyph: 'K', isBoss: false };

    var combat = new Combat(scene, player, inventory, config);
    combat.end(true);

    assert.ok(emitted !== null, 'combat:end should be emitted');
    assert.strictEqual(emitted.victory, true);
    assert.ok(typeof emitted.dropAmount === 'number');
  });

  it('emits combat:end event with defeat data', function () {
    var scene = createMockScene();
    var emitted = null;
    scene.events.on('combat:end', function (data) { emitted = data; });

    var player = createMockPlayer(0, 5);
    var config = { hp: 3, maxHp: 3, atk: 1, name: 'K', glyph: 'K', isBoss: false };

    var combat = new Combat(scene, player, null, config);
    combat.end(false);

    assert.ok(emitted !== null, 'combat:end should be emitted');
    assert.strictEqual(emitted.victory, false);
    assert.strictEqual(emitted.dropAmount, 0);
  });
});

describe('Combat — destroy', function () {
  it('cleans up all elements and timers', function () {
    var scene = createMockScene();
    var player = createMockPlayer();
    var inventory = createMockInventory();
    var config = { hp: 3, maxHp: 3, atk: 1, name: 'K', glyph: 'K', isBoss: false };

    var combat = new Combat(scene, player, inventory, config);
    combat.start();
    combat.destroy();

    assert.strictEqual(combat._elements.length, 0);
    assert.strictEqual(combat._timers.length, 0);
  });
});

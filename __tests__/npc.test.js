var assert = require('assert');

// ── Phaser mock helpers ─────────────────────────────────────────────────────

function createMockScene() {
  var timerCallbacks = [];

  var textureKeys = {};

  function mockDestroyable(base) {
    base.destroy = function () {
      base._destroyed = true;
    };
    return base;
  }

  var add = {
    image: function (x, y, key) {
      return mockDestroyable({
        x: x,
        y: y,
        texture: { key: key },
        setDepth: function () { return this; },
        setDisplaySize: function () { return this; },
        _destroyed: false
      });
    },
    rectangle: function (x, y, w, h, color) {
      return mockDestroyable({
        x: x, y: y, width: w, height: h, fillColor: color,
        setStrokeStyle: function () { return this; },
        _destroyed: false
      });
    },
    container: function (x, y) {
      var children = [];
      return mockDestroyable({
        x: x, y: y,
        add: function (child) { children.push(child); },
        setDepth: function () { return this; },
        children: children,
        _destroyed: false
      });
    },
    text: function (x, y, initialText, style) {
      var txt = initialText || '';
      return mockDestroyable({
        x: x, y: y, text: txt, style: style,
        setOrigin: function () { return this; },
        setText: function (t) { txt = t; this.text = t; return this; },
        _destroyed: false
      });
    }
  };

  var scene = {
    scale: { width: 800, height: 600 },
    textures: {
      addCanvas: function (key, canvas) {
        textureKeys[key] = canvas;
      },
      exists: function (key) { return key in textureKeys; },
      removeKey: function (key) { delete textureKeys[key]; }
    },
    add: add,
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
      }
    },
    _timerCallbacks: timerCallbacks,
    _tickTimers: function () {
      // Run one tick of all active timers
      timerCallbacks.slice().forEach(function (t) {
        if (!t._removed && t.callback) t.callback();
      });
    },
    _tickAll: function (count) {
      for (var i = 0; i < count; i++) {
        this._tickTimers();
      }
    }
  };

  return scene;
}

// ── Tests ────────────────────────────────────────────────────────────────────

describe('NPC', function () {
  var mockScene;

  beforeEach(function () {
    mockScene = createMockScene();
  });

  // ── Construction ───────────────────────────────────────────────────────────

  describe('constructor', function () {
    it('stores tile position', function () {
      var npc = new NPC(mockScene, 3, 7, 16, 'E', '#f6b1a6', 'Volpe', []);
      assert.strictEqual(npc.tileX, 3);
      assert.strictEqual(npc.tileY, 7);
    });

    it('stores glyph, color and name', function () {
      var npc = new NPC(mockScene, 0, 0, 16, 'P', '#4a6741', 'Maiale', []);
      assert.strictEqual(npc.glyph, 'P');
      assert.strictEqual(npc.color, '#4a6741');
      assert.strictEqual(npc.name, 'Maiale');
    });

    it('stores dialogues array', function () {
      var d = ['Hello!', 'How are you?'];
      var npc = new NPC(mockScene, 0, 0, 16, 'E', '#f6b1a6', 'Volpe', d);
      assert.strictEqual(npc._dialogues, d);
    });

    it('defaults dialogues to empty array when not provided', function () {
      var npc = new NPC(mockScene, 0, 0, 16, 'E', '#f6b1a6', 'Volpe');
      assert.deepStrictEqual(npc._dialogues, []);
    });

    it('creates a Phaser sprite via FontLoader.glyphToSprite', function () {
      var npc = new NPC(mockScene, 2, 3, 16, 'E', '#f6b1a6', 'Volpe', []);
      assert.ok(npc._sprite, 'should have a sprite object');
      assert.strictEqual(npc._sprite.texture.key.indexOf('npc_E_'), 0);
    });
  });

  // ── checkProximity ─────────────────────────────────────────────────────────

  describe('checkProximity', function () {
    it('returns true when player is on same tile', function () {
      var npc = new NPC(mockScene, 5, 5, 16, 'E', '#f6b1a6', 'Volpe', []);
      assert.strictEqual(npc.checkProximity(5, 5), true);
    });

    it('returns true at Manhattan distance 1', function () {
      var npc = new NPC(mockScene, 5, 5, 16, 'E', '#f6b1a6', 'Volpe', []);
      assert.strictEqual(npc.checkProximity(5, 6), true);
      assert.strictEqual(npc.checkProximity(6, 5), true);
    });

    it('returns true at Manhattan distance 2 (boundary)', function () {
      var npc = new NPC(mockScene, 5, 5, 16, 'E', '#f6b1a6', 'Volpe', []);
      assert.strictEqual(npc.checkProximity(7, 5), true);
      assert.strictEqual(npc.checkProximity(5, 7), true);
      assert.strictEqual(npc.checkProximity(6, 6), true);
    });

    it('returns false at Manhattan distance 3', function () {
      var npc = new NPC(mockScene, 5, 5, 16, 'E', '#f6b1a6', 'Volpe', []);
      assert.strictEqual(npc.checkProximity(8, 5), false);
      assert.strictEqual(npc.checkProximity(5, 8), false);
      assert.strictEqual(npc.checkProximity(4, 8), false);
    });

    it('returns false when far away', function () {
      var npc = new NPC(mockScene, 0, 0, 16, 'E', '#f6b1a6', 'Volpe', []);
      assert.strictEqual(npc.checkProximity(50, 50), false);
    });

    it('works with negative coordinates', function () {
      var npc = new NPC(mockScene, -3, -3, 16, 'E', '#f6b1a6', 'Volpe', []);
      assert.strictEqual(npc.checkProximity(-3, -3), true);
      assert.strictEqual(npc.checkProximity(-1, -3), true);
      assert.strictEqual(npc.checkProximity(0, -3), false);
    });
  });

  // ── Volpe E (guide) dialogue ───────────────────────────────────────────────

  describe('Volpe E dialogue', function () {
    var volpeDialogues;
    var volpe;

    beforeEach(function () {
      volpeDialogues = [
        "Benvenuto a Castrum Lauri!",
        "Per salvare l'Alloro devi raccogliere 4 ingredienti...",
        "...e sconfiggere il guardiano K sul Monte Gemulo.",
        "Cerca l'Acqua alle Bagnere, il Grano e la Mela nei Campi, e il Cuore sul Monte."
      ];
      volpe = new NPC(mockScene, 10, 10, 16, 'E', '#f6b1a6', 'Volpe', volpeDialogues);
    });

    it('interact shows panel and starts typewriter with first line', function () {
      volpe.interact(null, {});
      assert.ok(volpe._panel, 'panel should exist after interact');
      assert.ok(volpe._panelText, 'panel text should exist');
      assert.ok(volpe._twTimer, 'typewriter timer should exist');
      assert.strictEqual(volpe._idx, 0);
    });

    it('advance returns "ongoing" after completing first line', function () {
      volpe.interact(null, {});
      // Complete the typewriter first
      volpe.advance();
      // Now advance to next line
      var result = volpe.advance();
      assert.strictEqual(result, 'ongoing');
      assert.strictEqual(volpe._idx, 1);
    });

    it('cycles through all 4 dialogue lines', function () {
      volpe.interact(null, {});
      assert.strictEqual(volpe._idx, 0);

      // Complete typewriter then advance for each line
      // Advance 1: complete typewriter
      volpe.advance();
      // Advance 2: line 1 → line 2
      assert.strictEqual(volpe.advance(), 'ongoing');
      assert.strictEqual(volpe._idx, 1);

      volpe.advance(); // complete typewriter for line 2
      assert.strictEqual(volpe.advance(), 'ongoing');
      assert.strictEqual(volpe._idx, 2);

      volpe.advance(); // complete typewriter for line 3
      assert.strictEqual(volpe.advance(), 'ongoing');
      assert.strictEqual(volpe._idx, 3);
    });

    it('returns "done" after all lines shown and panel is destroyed', function () {
      volpe.interact(null, {});
      // Advance through all 4 lines
      for (var i = 0; i < 3; i++) {
        volpe.advance(); // complete typewriter
        volpe.advance(); // go to next line
      }
      volpe.advance(); // complete typewriter for last line
      var result = volpe.advance(); // try to advance past last line
      assert.strictEqual(result, 'done');
      assert.strictEqual(volpe._panel, null);
    });
  });

  // ── Maiale P (merchant) ────────────────────────────────────────────────────

  describe('Maiale P merchant', function () {
    var merchant;
    var inventory;

    beforeEach(function () {
      merchant = new NPC(mockScene, 15, 15, 16, 'P', '#4a6741', 'Maiale', []);
      inventory = { coins: 5, potions: 0 };
    });

    it('shows buy prompt when player has coins', function () {
      merchant.interact(null, inventory);
      assert.strictEqual(merchant._mState, 'prompt');
      assert.ok(merchant._panel, 'panel should be shown');
    });

    it('advance returns "await_input" at prompt state', function () {
      merchant.interact(null, inventory);
      merchant.advance(); // complete typewriter
      var result = merchant.advance();
      assert.strictEqual(result, 'await_input');
    });

    it('purchase decreases coins and increases potions on S input', function () {
      merchant.interact(null, inventory);
      merchant.advance(); // complete typewriter
      merchant.advance(); // await_input

      merchant.handleMerchantInput('S', inventory);
      assert.strictEqual(inventory.coins, 4);
      assert.strictEqual(inventory.potions, 1);
      assert.strictEqual(merchant._mState, 'afterMessage');
    });

    it('purchase with lowercase s also works', function () {
      merchant.interact(null, inventory);
      merchant.advance(); // complete typewriter
      merchant.advance(); // await_input

      merchant.handleMerchantInput('s', inventory);
      assert.strictEqual(inventory.coins, 4);
      assert.strictEqual(inventory.potions, 1);
    });

    it('decline does not change inventory on N input', function () {
      merchant.interact(null, inventory);
      merchant.advance(); // complete typewriter
      merchant.advance(); // await_input

      merchant.handleMerchantInput('N', inventory);
      assert.strictEqual(inventory.coins, 5);
      assert.strictEqual(inventory.potions, 0);
      assert.strictEqual(merchant._mState, 'afterMessage');
    });

    it('shows "no coins" when inventory has 0 coins', function () {
      inventory.coins = 0;
      merchant.interact(null, inventory);
      assert.strictEqual(merchant._mState, 'afterMessage');
    });

    it('shows "no coins" when inventory is null', function () {
      merchant.interact(null, null);
      assert.strictEqual(merchant._mState, 'afterMessage');
    });

    it('shows "no coins" when coins field is undefined', function () {
      merchant.interact(null, {});
      assert.strictEqual(merchant._mState, 'afterMessage');
    });

    it('advance returns "done" after merchant no-coins message', function () {
      inventory.coins = 0;
      merchant.interact(null, inventory);
      merchant.advance(); // complete typewriter
      var result = merchant.advance(); // afterMessage
      assert.strictEqual(result, 'done');
      assert.strictEqual(merchant._panel, null);
    });

    it('advance returns "done" after purchase message', function () {
      merchant.interact(null, inventory);
      merchant.advance(); // complete prompt typewriter
      merchant.advance(); // await_input
      merchant.handleMerchantInput('S', inventory);
      merchant.advance(); // complete "Grazie" typewriter
      var result = merchant.advance(); // afterMessage
      assert.strictEqual(result, 'done');
      assert.strictEqual(merchant._panel, null);
    });

    it('advance returns "done" after decline message', function () {
      merchant.interact(null, inventory);
      merchant.advance(); // complete prompt typewriter
      merchant.advance(); // await_input
      merchant.handleMerchantInput('N', inventory);
      merchant.advance(); // complete "Torna" typewriter
      var result = merchant.advance(); // afterMessage
      assert.strictEqual(result, 'done');
    });

    it('handleMerchantInput is no-op when not in prompt state', function () {
      // No coins scenario — skip straight to afterMessage
      inventory.coins = 0;
      merchant.interact(null, inventory);
      // mState is 'afterMessage', not 'prompt'
      merchant.handleMerchantInput('S', inventory);
      // No change
      assert.strictEqual(inventory.coins, 0);
      assert.strictEqual(inventory.potions, 0);
    });

    it('multiple purchases work correctly', function () {
      merchant.interact(null, inventory);
      merchant.advance();
      merchant.advance();
      merchant.handleMerchantInput('S', inventory);
      merchant.advance();
      assert.strictEqual(merchant.advance(), 'done');
      assert.strictEqual(inventory.coins, 4);
      assert.strictEqual(inventory.potions, 1);

      // Re-interact
      merchant.interact(null, inventory);
      merchant.advance();
      merchant.advance();
      merchant.handleMerchantInput('S', inventory);
      merchant.advance();
      assert.strictEqual(merchant.advance(), 'done');
      assert.strictEqual(inventory.coins, 3);
      assert.strictEqual(inventory.potions, 2);
    });

    it('shows "no coins" when coins reach 0', function () {
      inventory.coins = 0;
      merchant.interact(null, inventory);
      assert.strictEqual(merchant._mState, 'afterMessage');
    });
  });

  // ── destroy ────────────────────────────────────────────────────────────────

  describe('destroy', function () {
    it('destroys sprite and panel', function () {
      var npc = new NPC(mockScene, 0, 0, 16, 'E', '#f6b1a6', 'Volpe', ['Hi!']);
      npc.interact(null, {});
      var sprite = npc._sprite;
      var panel = npc._panel;
      npc.destroy();
      assert.ok(sprite._destroyed);
      assert.ok(panel._destroyed);
      assert.strictEqual(npc._interacting, false);
    });
  });

  // ── Edge cases ─────────────────────────────────────────────────────────────

  describe('edge cases', function () {
    it('advance returns "done" when not interacting', function () {
      var npc = new NPC(mockScene, 0, 0, 16, 'E', '#f6b1a6', 'Volpe', ['Hi!']);
      assert.strictEqual(npc.advance(), 'done');
    });

    it('advance after last line returns "done"', function () {
      var npc = new NPC(mockScene, 0, 0, 16, 'E', '#f6b1a6', 'Volpe', ['Only one line']);
      npc.interact(null, {});
      npc.advance(); // complete typewriter
      assert.strictEqual(npc.advance(), 'done');
    });

    it('handleMerchantInput is no-op when not merchant', function () {
      var npc = new NPC(mockScene, 0, 0, 16, 'E', '#f6b1a6', 'Volpe', ['Hello']);
      var inv = { coins: 5 };
      npc.interact(null, inv);
      npc.handleMerchantInput('S', inv);
      // Should be no-op — Volpe is not a merchant
      assert.strictEqual(inv.coins, 5);
    });
  });
});

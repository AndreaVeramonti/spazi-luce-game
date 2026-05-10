var assert = require('assert');

describe('Inventory', function () {
  var inv;

  beforeEach(function () {
    inv = new Inventory(null);
  });

  describe('constructor', function () {
    it('starts with empty ingredients', function () {
      assert.deepStrictEqual(inv.ingredients, []);
    });

    it('starts with 0 coins', function () {
      assert.strictEqual(inv.coins, 0);
    });

    it('starts with 0 potions', function () {
      assert.strictEqual(inv.potions, 0);
    });
  });

  describe('addIngredient / hasIngredient', function () {
    it('adds ingredient', function () {
      inv.addIngredient('B');
      assert.ok(inv.hasIngredient('B'));
    });

    it('does not add duplicates', function () {
      inv.addIngredient('B');
      inv.addIngredient('B');
      assert.strictEqual(inv.ingredients.length, 1);
    });

    it('adds multiple distinct ingredients', function () {
      inv.addIngredient('B');
      inv.addIngredient('T');
      assert.strictEqual(inv.ingredients.length, 2);
    });

    it('hasIngredient returns false for uncollected', function () {
      assert.strictEqual(inv.hasIngredient('B'), false);
    });
  });

  describe('hasAllIngredients', function () {
    it('returns false when none collected', function () {
      assert.strictEqual(inv.hasAllIngredients(), false);
    });

    it('returns false when partially collected', function () {
      inv.addIngredient('B');
      inv.addIngredient('T');
      assert.strictEqual(inv.hasAllIngredients(), false);
    });

    it('returns false with 3 of 4', function () {
      inv.addIngredient('B');
      inv.addIngredient('T');
      inv.addIngredient('G');
      assert.strictEqual(inv.hasAllIngredients(), false);
    });

    it('returns true when all 4 collected', function () {
      inv.addIngredient('B');
      inv.addIngredient('T');
      inv.addIngredient('G');
      inv.addIngredient('r');
      assert.ok(inv.hasAllIngredients());
    });
  });

  describe('getIngredients', function () {
    it('returns a copy of ingredients array', function () {
      inv.addIngredient('B');
      var copy = inv.getIngredients();
      assert.deepStrictEqual(copy, ['B']);
      copy.push('T');
      assert.strictEqual(inv.ingredients.length, 1);
    });
  });

  describe('coins', function () {
    it('addCoins increases coins', function () {
      inv.addCoins(5);
      assert.strictEqual(inv.coins, 5);
    });

    it('addCoins accumulates', function () {
      inv.addCoins(3);
      inv.addCoins(7);
      assert.strictEqual(inv.coins, 10);
    });

    it('removeCoins decreases coins', function () {
      inv.addCoins(10);
      inv.removeCoins(3);
      assert.strictEqual(inv.coins, 7);
    });

    it('removeCoins clamps to 0', function () {
      inv.addCoins(2);
      inv.removeCoins(5);
      assert.strictEqual(inv.coins, 0);
    });

    it('hasEnoughCoins returns true when enough', function () {
      inv.addCoins(10);
      assert.ok(inv.hasEnoughCoins(5));
    });

    it('hasEnoughCoins returns false when not enough', function () {
      inv.addCoins(3);
      assert.strictEqual(inv.hasEnoughCoins(5), false);
    });

    it('hasEnoughCoins with exact amount', function () {
      inv.addCoins(5);
      assert.ok(inv.hasEnoughCoins(5));
    });

    it('hasEnoughCoins with 0 amount', function () {
      assert.ok(inv.hasEnoughCoins(0));
    });
  });

  describe('potions', function () {
    it('addPotion increments potions', function () {
      inv.addPotion();
      assert.strictEqual(inv.potions, 1);
    });

    it('getPotionCount returns potion count', function () {
      inv.addPotion();
      inv.addPotion();
      assert.strictEqual(inv.getPotionCount(), 2);
    });

    it('usePotion returns true when available', function () {
      inv.addPotion();
      var player = { heal: function () {} };
      var result = inv.usePotion(player);
      assert.ok(result);
    });

    it('usePotion decrements potions', function () {
      inv.addPotion();
      var player = { heal: function () {} };
      inv.usePotion(player);
      assert.strictEqual(inv.potions, 0);
    });

    it('usePotion calls player.heal(1)', function () {
      inv.addPotion();
      var healed = 0;
      var player = { heal: function (n) { healed = n; } };
      inv.usePotion(player);
      assert.strictEqual(healed, 1);
    });

    it('usePotion returns false when no potions', function () {
      var player = { heal: function () {} };
      var result = inv.usePotion(player);
      assert.strictEqual(result, false);
    });

    it('usePotion does not decrement below 0', function () {
      var player = { heal: function () {} };
      inv.usePotion(player);
      assert.strictEqual(inv.potions, 0);
    });
  });

  describe('reset', function () {
    it('clears all state', function () {
      inv.addIngredient('B');
      inv.addCoins(10);
      inv.addPotion();
      inv.reset();
      assert.deepStrictEqual(inv.ingredients, []);
      assert.strictEqual(inv.coins, 0);
      assert.strictEqual(inv.potions, 0);
    });

    it('can be reused after reset', function () {
      inv.addIngredient('B');
      inv.reset();
      inv.addIngredient('T');
      assert.ok(inv.hasIngredient('T'));
      assert.strictEqual(inv.hasIngredient('B'), false);
    });
  });
});

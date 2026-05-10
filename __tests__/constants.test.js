var assert = require('assert');

describe('GLYPHS', function () {
  it('PLAYER is "/"', function () {
    assert.strictEqual(GLYPHS.PLAYER, '/');
  });

  it('FOX is "E"', function () {
    assert.strictEqual(GLYPHS.FOX, 'E');
  });

  it('PIG is "P"', function () {
    assert.strictEqual(GLYPHS.PIG, 'P');
  });

  it('MONSTER is "K"', function () {
    assert.strictEqual(GLYPHS.MONSTER, 'K');
  });

  it('CHURCH is "O"', function () {
    assert.strictEqual(GLYPHS.CHURCH, 'O');
  });

  it('WATER is "B"', function () {
    assert.strictEqual(GLYPHS.WATER, 'B');
  });

  it('WHEAT is "T"', function () {
    assert.strictEqual(GLYPHS.WHEAT, 'T');
  });

  it('APPLE is "G"', function () {
    assert.strictEqual(GLYPHS.APPLE, 'G');
  });

  it('HEART is "r"', function () {
    assert.strictEqual(GLYPHS.HEART, 'r');
  });

  it('CAULDRON is "Z"', function () {
    assert.strictEqual(GLYPHS.CAULDRON, 'Z');
  });

  it('TREE is "f"', function () {
    assert.strictEqual(GLYPHS.TREE, 'f');
  });

  it('LIGHTNING is "v"', function () {
    assert.strictEqual(GLYPHS.LIGHTNING, 'v');
  });

  it('FLAG is "F"', function () {
    assert.strictEqual(GLYPHS.FLAG, 'F');
  });

  it('POTION is "2"', function () {
    assert.strictEqual(GLYPHS.POTION, '2');
  });

  it('COIN is "9"', function () {
    assert.strictEqual(GLYPHS.COIN, '9');
  });

  it('is frozen', function () {
    assert.ok(Object.isFrozen(GLYPHS));
  });
});

describe('COLORS', function () {
  it('has ROSSO', function () {
    assert.ok(COLORS.ROSSO);
  });

  it('has ROSA', function () {
    assert.ok(COLORS.ROSA);
  });

  it('has VERDE_CHIARO', function () {
    assert.ok(COLORS.VERDE_CHIARO);
  });

  it('has AZZURRO', function () {
    assert.ok(COLORS.AZZURRO);
  });

  it('has CREMA', function () {
    assert.ok(COLORS.CREMA);
  });

  it('has VERDE', function () {
    assert.ok(COLORS.VERDE);
  });

  it('has NERO', function () {
    assert.ok(COLORS.NERO);
  });

  it('has exactly 7 colors', function () {
    assert.strictEqual(Object.keys(COLORS).length, 7);
  });
});

describe('TILE_TYPES', function () {
  it('EMPTY is 0', function () {
    assert.strictEqual(TILE_TYPES.EMPTY, 0);
  });

  it('FLOOR is 1', function () {
    assert.strictEqual(TILE_TYPES.FLOOR, 1);
  });

  it('WALL is 2', function () {
    assert.strictEqual(TILE_TYPES.WALL, 2);
  });

  it('GOAL is 3', function () {
    assert.strictEqual(TILE_TYPES.GOAL, 3);
  });

  it('is frozen', function () {
    assert.ok(Object.isFrozen(TILE_TYPES));
  });
});

describe('getColor', function () {
  it('returns "#e63323" for ROSSO', function () {
    assert.strictEqual(getColor('ROSSO'), '#e63323');
  });

  it('returns NERO fallback "#302d2e" for INVALID', function () {
    assert.strictEqual(getColor('INVALID'), '#302d2e');
  });
});

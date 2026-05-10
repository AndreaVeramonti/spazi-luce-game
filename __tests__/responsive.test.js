var assert = require('assert');

function computeTileSize(w, h) {
  var minDim = Math.min(w, h);
  var size = Math.floor(minDim / 25);
  return Math.max(size, 8);
}

describe('computeTileSize', function () {
  it('1920x1080 returns 43', function () {
    assert.strictEqual(computeTileSize(1920, 1080), 43);
  });

  it('2560x1440 returns 57', function () {
    assert.strictEqual(computeTileSize(2560, 1440), 57);
  });

  it('1080x1920 returns 43', function () {
    assert.strictEqual(computeTileSize(1080, 1920), 43);
  });

  it('1440x900 returns 36', function () {
    assert.strictEqual(computeTileSize(1440, 900), 36);
  });

  it('minimum 8px at tiny viewport', function () {
    assert.strictEqual(computeTileSize(100, 100), 8);
  });

  it('minimum 8px at ultra wide', function () {
    assert.strictEqual(computeTileSize(2560, 200), 8);
  });

  it('landscape vs portrait same result', function () {
    assert.strictEqual(computeTileSize(1920, 1080), computeTileSize(1080, 1920));
  });
});

describe('TileRenderer.computeTileSize', function () {
  it('2560x1440 returns 57', function () {
    assert.strictEqual(TileRenderer.computeTileSize(2560, 1440), 57);
  });

  it('1080x1920 returns 43', function () {
    assert.strictEqual(TileRenderer.computeTileSize(1080, 1920), 43);
  });

  it('800x600 returns 24', function () {
    assert.strictEqual(TileRenderer.computeTileSize(800, 600), 24);
  });

  it('100x100 clamps to minimum 8', function () {
    assert.strictEqual(TileRenderer.computeTileSize(100, 100), 8);
  });
});

describe('MapGenerator', function () {
  it('generate exists and is a function', function () {
    assert.ok(MapGenerator);
    assert.strictEqual(typeof MapGenerator.generate, 'function');
  });
});

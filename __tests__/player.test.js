var assert = require('assert');

describe('Player', function () {
  var mockScene;
  var tileMap;
  var mapW, mapH;
  var tileSize = 43;
  var storedCallbacks;

  function makeTileMap(w, h) {
    var map = new Uint8Array(w * h);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        if (x === 0 || x === w - 1 || y === 0 || y === h - 1) {
          map[y * w + x] = TILE_TYPES.WALL;
        } else {
          map[y * w + x] = TILE_TYPES.FLOOR;
        }
      }
    }
    return map;
  }

  beforeEach(function () {
    storedCallbacks = [];
    mockScene = {
      add: {
        rectangle: function (x, y, w, h, color) {
          return {
            x: x,
            y: y,
            width: w,
            height: h,
            fillColor: color,
            fillAlpha: 1,
            setFillStyle: function (c, a) {
              this.fillColor = c;
              if (a !== undefined) this.fillAlpha = a;
            },
            destroy: function () {},
            setDepth: function () {}
          };
        }
      },
      time: {
        delayedCall: function (delay, cb) {
          storedCallbacks.push({ delay: delay, cb: cb });
        }
      },
      textures: {
        addCanvas: function () {},
        exists: function () { return false; },
        removeKey: function () {}
      }
    };
    mapW = 7;
    mapH = 7;
    tileMap = makeTileMap(mapW, mapH);
  });

  describe('construction', function () {
    it('should set default HP to 5', function () {
      var p = new Player(mockScene, 3, 3, tileSize);
      assert.strictEqual(p.hp, 5);
    });

    it('should set maxHp to 5', function () {
      var p = new Player(mockScene, 3, 3, tileSize);
      assert.strictEqual(p.maxHp, 5);
    });

    it('should store tileX and tileY', function () {
      var p = new Player(mockScene, 2, 4, tileSize);
      assert.strictEqual(p.tileX, 2);
      assert.strictEqual(p.tileY, 4);
    });

    it('should store tileSize', function () {
      var p = new Player(mockScene, 3, 3, 64);
      assert.strictEqual(p.tileSize, 64);
    });

    it('should create a sprite', function () {
      var p = new Player(mockScene, 3, 3, tileSize);
      assert.ok(p._sprite);
      assert.strictEqual(typeof p._sprite, 'object');
    });
  });

  describe('move', function () {
    it('should move right (dx=1)', function () {
      var p = new Player(mockScene, 3, 3, tileSize);
      var ok = p.move(1, 0, tileMap, mapW, mapH);
      assert.ok(ok);
      assert.strictEqual(p.tileX, 4);
      assert.strictEqual(p.tileY, 3);
    });

    it('should move left (dx=-1)', function () {
      var p = new Player(mockScene, 3, 3, tileSize);
      var ok = p.move(-1, 0, tileMap, mapW, mapH);
      assert.ok(ok);
      assert.strictEqual(p.tileX, 2);
      assert.strictEqual(p.tileY, 3);
    });

    it('should move up (dy=-1)', function () {
      var p = new Player(mockScene, 3, 3, tileSize);
      var ok = p.move(0, -1, tileMap, mapW, mapH);
      assert.ok(ok);
      assert.strictEqual(p.tileX, 3);
      assert.strictEqual(p.tileY, 2);
    });

    it('should move down (dy=1)', function () {
      var p = new Player(mockScene, 3, 3, tileSize);
      var ok = p.move(0, 1, tileMap, mapW, mapH);
      assert.ok(ok);
      assert.strictEqual(p.tileX, 3);
      assert.strictEqual(p.tileY, 4);
    });
  });

  describe('wall collision', function () {
    it('should not move into a wall tile', function () {
      var p = new Player(mockScene, 1, 1, tileSize);
      var ok = p.move(-1, 0, tileMap, mapW, mapH);
      assert.ok(!ok);
      assert.strictEqual(p.tileX, 1);
      assert.strictEqual(p.tileY, 1);
    });

    it('should not move out of bounds (top)', function () {
      var p = new Player(mockScene, 1, 1, tileSize);
      var ok = p.move(0, -1, tileMap, mapW, mapH);
      assert.ok(!ok);
    });

    it('should not move out of bounds (right)', function () {
      var p = new Player(mockScene, 5, 3, tileSize);
      var ok = p.move(1, 0, tileMap, mapW, mapH);
      assert.ok(!ok);
    });

    it('should move freely on floor tiles', function () {
      var p = new Player(mockScene, 3, 3, tileSize);
      assert.ok(p.move(1, 0, tileMap, mapW, mapH));
    });
  });

  describe('takeDamage', function () {
    it('should reduce HP by the given amount', function () {
      var p = new Player(mockScene, 3, 3, tileSize);
      p.takeDamage(2);
      assert.strictEqual(p.hp, 3);
    });

    it('should clamp HP to 0', function () {
      var p = new Player(mockScene, 3, 3, tileSize);
      p.takeDamage(10);
      assert.strictEqual(p.hp, 0);
    });

    it('should queue a damage flash via delayedCall', function () {
      var p = new Player(mockScene, 3, 3, tileSize);
      assert.strictEqual(storedCallbacks.length, 0);
      p.takeDamage(1);
      assert.strictEqual(storedCallbacks.length, 1);
      assert.strictEqual(storedCallbacks[0].delay, 200);
    });
  });

  describe('heal', function () {
    it('should increase HP', function () {
      var p = new Player(mockScene, 3, 3, tileSize);
      p.takeDamage(3);
      p.heal(2);
      assert.strictEqual(p.hp, 4);
    });

    it('should not exceed maxHp', function () {
      var p = new Player(mockScene, 3, 3, tileSize);
      p.heal(10);
      assert.strictEqual(p.hp, 5);
    });

    it('should heal to maxHp exactly', function () {
      var p = new Player(mockScene, 3, 3, tileSize);
      p.takeDamage(2);
      p.heal(2);
      assert.strictEqual(p.hp, 5);
    });
  });

  describe('isAlive', function () {
    it('should return true when hp > 0', function () {
      var p = new Player(mockScene, 3, 3, tileSize);
      assert.ok(p.isAlive());
    });

    it('should return false when hp === 0', function () {
      var p = new Player(mockScene, 3, 3, tileSize);
      p.takeDamage(5);
      assert.ok(!p.isAlive());
    });
  });

  describe('setTilePos', function () {
    it('should update tileX and tileY', function () {
      var p = new Player(mockScene, 3, 3, tileSize);
      p.setTilePos(5, 2);
      assert.strictEqual(p.tileX, 5);
      assert.strictEqual(p.tileY, 2);
    });

    it('should update sprite pixel position', function () {
      var p = new Player(mockScene, 3, 3, tileSize);
      var halfTile = tileSize / 2;
      assert.strictEqual(p._sprite.x, 3 * tileSize + halfTile);
      assert.strictEqual(p._sprite.y, 3 * tileSize + halfTile);
      p.setTilePos(1, 6);
      assert.strictEqual(p._sprite.x, 1 * tileSize + halfTile);
      assert.strictEqual(p._sprite.y, 6 * tileSize + halfTile);
    });
  });

  describe('movement cooldown', function () {
    it('should enforce 120ms cooldown between moves', function () {
      var p = new Player(mockScene, 3, 3, tileSize);
      // First move succeeds
      assert.ok(p.move(1, 0, tileMap, mapW, mapH));
      // Second immediate move fails due to cooldown
      assert.ok(!p.move(1, 0, tileMap, mapW, mapH));
    });
  });
});

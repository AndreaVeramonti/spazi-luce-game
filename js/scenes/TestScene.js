// Task 3 — TestScene: Phaser scene with dynamic tile map rendering

var TestScene = (function () {
  'use strict';

  function TestScene() {
    Phaser.Scene.call(this, { key: 'TestScene' });
  }

  TestScene.prototype = Object.create(Phaser.Scene.prototype);
  TestScene.prototype.constructor = TestScene;

  TestScene.prototype.create = function () {
    var self = this;

    this._playerPos = null;    // {x, y} in tile coords
    this._playerGfx = null;    // Phaser.GameObjects.Rectangle
    this._tileSize = 0;
    this._mapData = null;
    this._goalText = null;
    this._hudText = null;
    this._moveCooldown = 0;

    this._generateAndRender();
    this._createPlayer();

    // Handle resize
    this.scale.on('resize', function (gameSize) {
      self._generateAndRender();
      self._createPlayer();
    });

    // CRITICAL FIX: Phaser v3.80.1 in Scale.RESIZE mode does NOT call
    // prototypal update() methods. Use the events system instead.
    // Prevent duplicate listeners if create() is somehow called again
    this.events.off('update');
    this.events.on('update', function(time, delta) {
      if (!self._playerPos || !self._mapData) return;
      if (self._moveCooldown > 0) {
        self._moveCooldown -= delta;
        return;
      }

      var dx = 0, dy = 0;
      if (self._cursors && self._cursors.left.isDown) { dx = -1; }
      else if (self._cursors && self._cursors.right.isDown) { dx = 1; }
      else if (self._cursors && self._cursors.up.isDown) { dy = -1; }
      else if (self._cursors && self._cursors.down.isDown) { dy = 1; }

      if (self._wasd && self._wasd.A.isDown) { dx = -1; }
      else if (self._wasd && self._wasd.D.isDown) { dx = 1; }
      else if (self._wasd && self._wasd.W.isDown) { dy = -1; }
      else if (self._wasd && self._wasd.S.isDown) { dy = 1; }

      if (dx !== 0 || dy !== 0) {
        self._tryMove(dx, dy, time);
      }
    });
  };

  TestScene.prototype._generateAndRender = function () {
    var w = this.scale.width;
    var h = this.scale.height;

    // Clear previous tiles
    TileRenderer.clear(this);

    this._tileSize = TileRenderer.computeTileSize(w, h);
    var result = MapGenerator.generate(w, h, this._tileSize);
    this._mapData = result;

    TileRenderer.render(this, result.map, result.width, result.height, this._tileSize);

    // Recreate HUD text
    if (this._hudText) this._hudText.destroy();
    this._hudText = null;
    this._createHUD();
  };

  TestScene.prototype._createPlayer = function () {
    if (!this._mapData || !this._mapData.playerStart) return;

    // Destroy existing player graphics
    if (this._playerGfx) {
      this._playerGfx.destroy();
      this._playerGfx = null;
    }

    this._playerPos = {
      x: this._mapData.playerStart.x,
      y: this._mapData.playerStart.y
    };
    this._updateHUD();

    // Create player as a solid colored rectangle
    // (glyph rendering via FontLoader.glyphToSprite will be added in Task 4)
    var px = this._playerPos.x * this._tileSize;
    var py = this._playerPos.y * this._tileSize;

    this._playerGfx = this.add.rectangle(
      px + this._tileSize / 2,
      py + this._tileSize / 2,
      this._tileSize * 0.8,
      this._tileSize * 0.8,
      0x66c1bf // Azzurro
    ).setDepth(10);

    // Setup input
    if (!this._cursors) {
      this._cursors = this.input.keyboard.createCursorKeys();
      this._wasd = {
        W: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
        A: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
        S: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
        D: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D)
      };
    }
  };

  TestScene.prototype._tryMove = function (dx, dy, time) {
    var newX = this._playerPos.x + dx;
    var newY = this._playerPos.y + dy;
    var map = this._mapData.map;
    var mapW = this._mapData.width;

    // Bounds check
    if (newX < 0 || newX >= mapW || newY < 0 || newY >= this._mapData.height) {
      return;
    }

    var tile = map[newY * mapW + newX];

    // Wall collision check
    if (tile === TILE_TYPES.WALL) {
      return; // Can't move into walls
    }

    // Move player
    this._playerPos.x = newX;
    this._playerPos.y = newY;

    // Update position
    this._playerGfx.x = newX * this._tileSize + this._tileSize / 2;
    this._playerGfx.y = newY * this._tileSize + this._tileSize / 2;

    // Update HUD
    this._updateHUD();

    // Cooldown to prevent too-fast movement
    this._moveCooldown = 150;

    // Check GOAL
    if (tile === TILE_TYPES.GOAL) {
      this._onGoalReached();
    }
  };

  TestScene.prototype._onGoalReached = function () {
    var self = this;
    var w = this.scale.width;
    var h = this.scale.height;

    // Show "COMPLETATO!" text
    if (this._goalText) this._goalText.destroy();
    this._goalText = this.add.text(w / 2, h / 2, 'COMPLETATO!', {
      fontSize: Math.max(Math.floor(this._tileSize * 2), 24) + 'px',
      color: '#66c1bf',
      fontFamily: 'QSci',
      fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(100);

    // After 2 seconds, regenerate map
    this.time.delayedCall(2000, function () {
      if (self._goalText) {
        self._goalText.destroy();
        self._goalText = null;
      }
      self._generateAndRender();
      self._createPlayer();
    });
  };

  TestScene.prototype._createHUD = function () {
    var tileSize = this._tileSize;
    var padding = Math.max(Math.floor(tileSize / 2), 4);
    var fontSize = Math.max(Math.floor(tileSize * 0.6), 12);

    this._hudText = this.add.text(padding, padding, '', {
      fontSize: fontSize + 'px',
      color: '#302d2e',
      fontFamily: 'QSci'
    }).setDepth(100);

    this._updateHUD();
  };

  TestScene.prototype._updateHUD = function () {
    if (this._hudText && this._playerPos) {
      this._hudText.setText('Pos: (' + this._playerPos.x + ', ' + this._playerPos.y + ')');
    }
  };

  return TestScene;
})();

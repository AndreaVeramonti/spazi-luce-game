// Task 5 — Player: grid-based movement, HP, damage flash
// Glyph: '/' — COLORS.CREMA (#f6f5ee)

var Player = (function () {
  'use strict';

  var MOVE_COOLDOWN = 120; // ms between moves

  /**
   * Convert hex string (#f6f5ee) to Phaser integer (0xf6f5ee).
   * @param {string} hexStr
   * @returns {number}
   */
  function _hexToInt(hexStr) {
    return parseInt(hexStr.replace('#', ''), 16);
  }

  /**
   * Construct a new Player.
   * @param {Phaser.Scene} scene
   * @param {number} tileX - starting tile column
   * @param {number} tileY - starting tile row
   * @param {number} tileSize - tile size in pixels
   */
  function Player(scene, tileX, tileY, tileSize) {
    this.scene = scene;
    this.tileSize = tileSize;
    this.hp = 5;
    this.maxHp = 5;
    this.tileX = tileX;
    this.tileY = tileY;
    this._lastMoveTime = 0;
    this._spriteOriginalColor = 0;
    this._sprite = null;

    this._createSprite(scene, tileSize);
  }

  /**
   * Attempt grid movement by (dx, dy).
   * Blocked by WALL tiles and map edges.
   * @param {number} dx - -1, 0, or 1
   * @param {number} dy - -1, 0, or 1
   * @param {Uint8Array} tileMap - flat tile type array
   * @param {number} mapW - map width in tiles
   * @param {number} mapH - map height in tiles
   * @returns {boolean} true if move succeeded
   */
  Player.prototype.move = function (dx, dy, tileMap, mapW, mapH) {
    var now = Date.now();
    if (now - this._lastMoveTime < MOVE_COOLDOWN) return false;

    var newX = this.tileX + dx;
    var newY = this.tileY + dy;

    // Bounds check
    if (newX < 0 || newX >= mapW || newY < 0 || newY >= mapH) return false;

    // Wall collision (only WALL blocks — FLOOR, EMPTY, GOAL are walkable)
    if (tileMap[newY * mapW + newX] === TILE_TYPES.WALL) return false;

    this._lastMoveTime = now;
    this.setTilePos(newX, newY);
    return true;
  };

  /**
   * Apply damage to the player.
   * HP is clamped to 0. Triggers visual flash.
   * @param {number} amount
   */
  Player.prototype.takeDamage = function (amount) {
    this.hp = Math.max(0, this.hp - amount);
    this._flashDamage();
  };

  /**
   * Heal the player.
   * HP is clamped to maxHp (5).
   * @param {number} amount
   */
  Player.prototype.heal = function (amount) {
    this.hp = Math.min(this.maxHp, this.hp + amount);
  };

  /**
   * @returns {boolean} true if player is alive (hp > 0)
   */
  Player.prototype.isAlive = function () {
    return this.hp > 0;
  };

  /**
   * Set the player's tile position and update sprite pixel position.
   * @param {number} tx - tile column
   * @param {number} ty - tile row
   */
  Player.prototype.setTilePos = function (tx, ty) {
    this.tileX = tx;
    this.tileY = ty;
    this._updateSpritePosition();
  };

  // ── Private helpers ────────────────────────────────────────────────────────

  /** Position the sprite at the center of the current tile. */
  Player.prototype._updateSpritePosition = function () {
    if (!this._sprite) return;
    this._sprite.x = this.tileX * this.tileSize + this.tileSize / 2;
    this._sprite.y = this.tileY * this.tileSize + this.tileSize / 2;
  };

  /** Flash the sprite to ROSSO (#e63323) for 200ms, then restore. */
  Player.prototype._flashDamage = function () {
    if (!this._sprite) return;
    var self = this;
    this._sprite.fillColor = _hexToInt(COLORS.ROSSO);
    this.scene.time.delayedCall(200, function () {
      if (self._sprite) {
        self._sprite.fillColor = self._spriteOriginalColor;
      }
    });
  };

  /**
   * Create the Phaser game object for the player sprite.
   * Primary: Phaser.GameObjects.Rectangle filled with CREMA.
   * Attempts to overlay a glyph texture via FontLoader when available.
   * @param {Phaser.Scene} scene
   * @param {number} tileSize
   */
  Player.prototype._createSprite = function (scene, tileSize) {
    var size = Math.floor(tileSize * 0.8);
    var color = _hexToInt(COLORS.CREMA);
    this._spriteOriginalColor = color;

    // Create colored rectangle as the base sprite
    var sprite = scene.add.rectangle(
      this.tileX * tileSize + tileSize / 2,
      this.tileY * tileSize + tileSize / 2,
      size,
      size,
      color
    );

    // Attempt to add glyph texture via FontLoader (non-critical)
    try {
      if (typeof FontLoader !== 'undefined' && typeof FontLoader.glyphToSprite === 'function') {
        var canvas = FontLoader.glyphToSprite(GLYPHS.PLAYER, tileSize, COLORS.CREMA);
        if (canvas && scene.textures && typeof scene.textures.addCanvas === 'function') {
          if (scene.textures.exists('player_glyph')) { scene.textures.removeKey('player_glyph'); }
          scene.textures.addCanvas('player_glyph', canvas);
        }
      }
    } catch (e) {
      // Glyph overlay is optional — fall through to rectangle-only display
    }

    this._sprite = sprite;
  };

  return Player;
})();

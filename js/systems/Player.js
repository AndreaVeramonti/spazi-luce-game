/**
 * Spazi Luce — Player System
 * ============================
 * Player character with tile-based movement, collision detection,
 * damage/heal system, tool/idea inventory, and serialization.
 *
 * Renders via glyphToSprite('@') for the character sprite with a
 * 2-frame walk animation (idle + 2px horizontal shift).
 *
 * Exposed as window.Player — no module system (IIFE pattern).
 *
 * @file
 */

(function () {
  'use strict';

  // ── Constants ─────────────────────────────────────────────────────────────

  /** Default glyph character for the player sprite. */
  var PLAYER_GLYPH = '@';
  /** Colour name for the player sprite (Crema — light beige). */
  var PLAYER_COLOR = '#f6f5ee';
  /** Font family for the player glyph. */
  var PLAYER_FONT = 'QSciIcon';
  /** Texture key registered with Phaser for the player sprite. */
  var SPRITE_KEY = 'player_sprite';

  // ── Constructor ───────────────────────────────────────────────────────────

  /**
   * Create a new Player instance.
   *
   * @param {object} scene - Phaser scene reference. Must expose a tileMap
   *                         (Uint8Array with .width / .height properties)
   *                         for collision detection.
   * @param {number} x     - Starting tile x-position on the map grid.
   * @param {number} y     - Starting tile y-position on the map grid.
   * @constructor
   */
  function Player(scene, x, y) {
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.direction = { x: 0, y: -1 }; // Default: facing UP
    this.hp = 20;
    this.maxHp = 20;
    this.tools = [];
    this.ideas = [];
    this.walkFrame = 0; // 0 = idle, 1 = walk animation active

    this._createSprite();
  }

  // ── Sprite Management ─────────────────────────────────────────────────────

  /**
   * Create the visual sprite using glyphToSprite.
   * Gracefully no-ops when glyphToSprite or Phaser is unavailable (tests, etc.).
   * @private
   */
  Player.prototype._createSprite = function () {
    if (typeof glyphToSprite !== 'function') return;
    if (!this.scene || !this.scene.add || !this.scene.textures) return;

    var canvas = glyphToSprite(PLAYER_GLYPH, TILE_SIZE, PLAYER_COLOR, PLAYER_FONT);

    if (!this.scene.textures.exists(SPRITE_KEY)) {
      this.scene.textures.addCanvas(SPRITE_KEY, canvas);
    }

    this.sprite = this.scene.add.image(
      this.x * TILE_SIZE + TILE_SIZE / 2,
      this.y * TILE_SIZE + TILE_SIZE / 2,
      SPRITE_KEY
    );
    this.sprite.setDepth(10);
  };

  /**
   * Update the sprite position on the tile grid.
   * Applies a 2-px horizontal offset during the walk animation frame.
   * @private
   */
  Player.prototype._updateSprite = function () {
    if (!this.sprite) return;

    var offsetX = this.walkFrame === 1 ? 2 : 0;
    this.sprite.setPosition(
      this.x * TILE_SIZE + TILE_SIZE / 2 + offsetX,
      this.y * TILE_SIZE + TILE_SIZE / 2
    );
  };

  // ── Tile Helpers ──────────────────────────────────────────────────────────

  /**
   * Get the tile type at a given grid position.
   * Out-of-bounds coordinates are treated as WALL.
   *
   * @param {number} x - Tile x-coordinate.
   * @param {number} y - Tile y-coordinate.
   * @returns {number} Tile type value from TILE_TYPES.
   * @private
   */
  Player.prototype._getTile = function (x, y) {
    if (!this.scene || !this.scene.tileMap) return TILE_TYPES.WALL;

    var map = this.scene.tileMap;
    var w = map.width || this.scene.mapWidth;
    var h = map.height || this.scene.mapHeight;

    if (x < 0 || x >= w || y < 0 || y >= h) {
      return TILE_TYPES.WALL;
    }

    return map[y * w + x];
  };

  // ── Movement ──────────────────────────────────────────────────────────────

  /**
   * Attempt to move the player one tile in the given direction.
   *
   * Checks the target tile type via the scene tilemap.
   * WALL and FRAGILE_WALL tiles block movement; all other tile types (EMPTY,
   * FLOOR, PORTAL, WATER, PIPE) are walkable.
   *
   * @param {{ x: number, y: number }} direction - Movement vector from DIRECTIONS.
   * @returns {boolean} True if the player moved; false if blocked.
   */
  Player.prototype.move = function (direction) {
    var targetX = this.x + direction.x;
    var targetY = this.y + direction.y;

    this.direction = { x: direction.x, y: direction.y };

    var tileType = this._getTile(targetX, targetY);

    if (tileType === TILE_TYPES.WALL || tileType === TILE_TYPES.FRAGILE_WALL) {
      return false;
    }

    this.x = targetX;
    this.y = targetY;
    this.walkFrame = this.walkFrame === 0 ? 1 : 0;
    this._updateSprite();

    // Play footstep sound effect
    if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
      SoundManager.playSfx('sfxStep');
    }

    return true;
  };

  // ── Combat / Health ───────────────────────────────────────────────────────

  /**
   * Reduce the player's HP by the given amount.
   * HP is clamped to a minimum of 0.
   * Triggers a brief camera shake on the scene when available.
   *
   * @param {number} amount - Hit points to subtract.
   */
  Player.prototype.takeDamage = function (amount) {
    this.hp = Math.max(0, this.hp - amount);

    if (this.scene && this.scene.cameras && this.scene.cameras.main) {
      this.scene.cameras.main.shake(100, 0.01);
    }
  };

  /**
   * Restore the player's HP.
   * HP is capped at maxHp — overheal is discarded.
   *
   * @param {number} amount - Hit points to restore.
   */
  Player.prototype.heal = function (amount) {
    this.hp = Math.min(this.maxHp, this.hp + amount);
  };

  /**
   * Check whether the player is still alive.
   *
   * @returns {boolean} True when hp > 0.
   */
  Player.prototype.isAlive = function () {
    return this.hp > 0;
  };

  // ── Inventory ─────────────────────────────────────────────────────────────

  /**
   * Add a tool to the player's inventory.
   *
   * @param {object} tool - Tool object (should include an `id` property).
   */
  Player.prototype.addTool = function (tool) {
    this.tools.push(tool);
  };

  /**
   * Check whether the player has a specific tool by its identifier.
   *
   * @param {string} toolId - Tool ID to look up (e.g. 'martello').
   * @returns {boolean} True if a matching tool exists in the inventory.
   */
  Player.prototype.hasTool = function (toolId) {
    return this.tools.some(function (t) {
      return t.id === toolId;
    });
  };

  /**
   * Add an idea to the player's idea collection.
   *
   * @param {object} idea - Idea object to add.
   */
  Player.prototype.addIdea = function (idea) {
    this.ideas.push(idea);
  };

  // ── Serialization ─────────────────────────────────────────────────────────

  /**
   * Serialize the full player state to a plain object for saving.
   *
   * @returns {object} Serializable player data.
   */
  Player.prototype.save = function () {
    return {
      x: this.x,
      y: this.y,
      direction: { x: this.direction.x, y: this.direction.y },
      hp: this.hp,
      maxHp: this.maxHp,
      tools: this.tools.slice(),
      ideas: this.ideas.slice(),
    };
  };

  /**
   * Restore player state from a previously saved data object.
   *
   * @param {object} data - Saved player data (as produced by save()).
   */
  Player.prototype.load = function (data) {
    this.x = data.x;
    this.y = data.y;
    this.direction = { x: data.direction.x, y: data.direction.y };
    this.hp = data.hp;
    this.maxHp = data.maxHp;
    this.tools = data.tools ? data.tools.slice() : [];
    this.ideas = data.ideas ? data.ideas.slice() : [];
    this.walkFrame = 0;

    this._updateSprite();
  };

  // ── Export ────────────────────────────────────────────────────────────────

  window.Player = Player;

})();

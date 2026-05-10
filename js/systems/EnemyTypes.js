/**
 * Spazi Luce — Enemy Types
 * =========================
 * Reusable enemy type definitions with factory function.
 * 4 enemy types:
 *   BASE     — standard enemy, moves toward player
 *   VELOCE   — fast enemy, dodges projectiles
 *   CORAZZATO — armored enemy, slow no knockback
 *   VOLANTE  — flying enemy, passes through walls, diagonal movement
 *
 * Each enemy object returned by createEnemy():
 *   { type, glyph, hp, maxHp, atk, speed, movePattern, canFly,
 *     noKnockback, update(player, map, delta), x, y, scene, sprite,
 *     moveTimer }
 *
 * Uses IIFE pattern — exported as window.EnemyTypes.
 *
 * @file
 */

(function () {
  'use strict';

  // ═══════════════════════════════════════════════════════════════════════════
  //  Enemy type definitions (stat blocks + metadata)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Registry of enemy type definitions.
   * Each entry: { glyph, hp, atk, speed, movePattern, canFly, noKnockback,
   *               name, description }
   *
   * @private
   * @type {Object<string, object>}
   */
  var ENEMY_DEFS = {
    base: {
      glyph: 'B',
      name: 'Parassita Base',
      hp: 5,
      atk: 2,
      speed: 1,
      moveInterval: 1500,   // ms between moves
      canFly: false,
      noKnockback: false,
      description: 'Un parassita lento ma persistente.',
    },
    veloce: {
      glyph: 'V',
      name: 'Parassita Veloce',
      hp: 3,
      atk: 3,
      speed: 1,
      moveInterval: 800,
      canFly: false,
      noKnockback: false,
      description: 'Schivare i suoi attacchi è difficile.',
    },
    corazzato: {
      glyph: 'C',
      name: 'Parassita Corazzato',
      hp: 10,
      atk: 5,
      speed: 1,
      moveInterval: 2000,
      canFly: false,
      noKnockback: true,
      description: 'La sua corazza respinge ogni colpo.',
    },
    volante: {
      glyph: 'F',
      name: 'Parassita Volante',
      hp: 4,
      atk: 2,
      speed: 1,
      moveInterval: 1200,
      canFly: true,
      noKnockback: false,
      description: 'Attraversa i muri come un\'ombra.',
    },
  };

  /**
   * All valid enemy type keys.
   * @private
   */
  var ENEMY_KEYS = Object.keys(ENEMY_DEFS);

  // ═══════════════════════════════════════════════════════════════════════════
  //  AI Movement Patterns
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Check if a tile position is walkable on the given map.
   *
   * Walkable tiles are TILE_TYPES.EMPTY (0), TILE_TYPES.FLOOR, etc.
   * For non-flying enemies, WALL tiles (1) and FRAGILE_WALL are blocked.
   * For flying enemies, only map boundaries block movement.
   *
   * @private
   * @param {number} x  - Tile x coordinate.
   * @param {number} y  - Tile y coordinate.
   * @param {object} map - Map data (Uint8Array with .width, .height).
   * @param {boolean} canFly - Whether the enemy ignores wall tiles.
   * @returns {boolean} True if the position is walkable.
   */
  function isWalkable(x, y, map, canFly) {
    if (!map || typeof map.width === 'undefined') return false;
    if (x < 0 || x >= map.width || y < 0 || y >= map.height) return false;

    var idx = y * map.width + x;
    var tile = map[idx];

    // Empty/floor tiles are always passable
    if (tile === 0 || tile === 2 || tile === 3) return true;

    // Flying enemies pass through walls
    if (canFly) {
      return tile === 1 || tile === 4 || tile === 0 || tile === 2 || tile === 3;
    }

    // Non-flying enemies: walls and fragile walls block
    return false;
  }

  /**
   * Get the cardinal direction unit vector from `from` toward `to`.
   * Tries to move on the axis with the greatest distance first.
   *
   * @private
   * @param {{x:number, y:number}} from
   * @param {{x:number, y:number}} to
   * @returns {{dx:number, dy:number}}
   */
  function directionToward(from, to) {
    var dx = Math.sign(to.x - from.x);
    var dy = Math.sign(to.y - from.y);
    return { dx: dx, dy: dy };
  }

  /**
   * BASE movement pattern — move toward player each tick.
   * Tries primary axis (greatest distance), then secondary if blocked.
   *
   * @private
   * @param {object} enemy  - Enemy instance.
   * @param {object} player - Player-like object with .x, .y (tile coords).
   * @param {object} map    - Tile map data.
   */
  function moveBase(enemy, player, map) {
    if (!player) return;

    var dir = directionToward(enemy, player);
    var moves = [];

    // Prefer axis with greatest distance
    var dx = player.x - enemy.x;
    var dy = player.y - enemy.y;

    if (Math.abs(dx) >= Math.abs(dy)) {
      moves.push({ x: dir.dx, y: 0 });
      moves.push({ x: 0, y: dir.dy });
    } else {
      moves.push({ x: 0, y: dir.dy });
      moves.push({ x: dir.dx, y: 0 });
    }

    for (var i = 0; i < moves.length; i++) {
      var tx = enemy.x + moves[i].x;
      var ty = enemy.y + moves[i].y;
      if (isWalkable(tx, ty, map, enemy.canFly)) {
        enemy.x = tx;
        enemy.y = ty;
        return;
      }
    }
  }

  /**
   * VELOCE movement pattern — move toward player with lateral dodge.
   * If a projectile is detected on approach axis, sidestep.
   *
   * @private
   * @param {object} enemy  - Enemy instance.
   * @param {object} player - Player-like object.
   * @param {object} map    - Tile map data.
   * @param {Array}  [projectiles] - Optional array of projectile positions.
   */
  function moveVeloce(enemy, player, map, projectiles) {
    if (!player) return;

    var dir = directionToward(enemy, player);
    var dx = player.x - enemy.x;
    var dy = player.y - enemy.y;

    // Check for projectile threat on approach path
    var threatAxis = null;
    if (Array.isArray(projectiles)) {
      for (var p = 0; p < projectiles.length; p++) {
        var proj = projectiles[p];
        if (typeof proj.x === 'undefined') continue;
        var pdx = Math.sign(proj.x - enemy.x);
        var pdy = Math.sign(proj.y - enemy.y);
        // If projectile is on approach axis
        if (pdx === dir.dx && pdy === 0) threatAxis = 'x';
        if (pdy === dir.dy && pdx === 0) threatAxis = 'y';
      }
    }

    // Determine movement order
    var moves = [];
    if (threatAxis === 'x') {
      // Sidestep on y axis first (try both directions)
      moves.push({ x: 0, y: 1 });
      moves.push({ x: 0, y: -1 });
      moves.push({ x: dir.dx, y: 0 });
    } else if (threatAxis === 'y') {
      // Sidestep on x axis first (try both directions)
      moves.push({ x: 1, y: 0 });
      moves.push({ x: -1, y: 0 });
      moves.push({ x: 0, y: dir.dy });
    } else {
      // Standard approach
      if (Math.abs(dx) >= Math.abs(dy)) {
        moves.push({ x: dir.dx, y: 0 });
        moves.push({ x: 0, y: dir.dy });
      } else {
        moves.push({ x: 0, y: dir.dy });
        moves.push({ x: dir.dx, y: 0 });
      }
    }

    for (var i = 0; i < moves.length; i++) {
      var tx = enemy.x + moves[i].x;
      var ty = enemy.y + moves[i].y;
      if (isWalkable(tx, ty, map, enemy.canFly)) {
        enemy.x = tx;
        enemy.y = ty;
        return;
      }
    }
  }

  /**
   * CORAZZATO movement pattern — slow, relentless approach.
   * Ignores stun/knockback. Simply moves toward player each tick.
   *
   * @private
   * @param {object} enemy  - Enemy instance.
   * @param {object} player - Player-like object.
   * @param {object} map    - Tile map data.
   */
  function moveCorazzato(enemy, player, map) {
    // Same as base but slower by moveInterval
    moveBase(enemy, player, map);
  }

  /**
   * VOLANTE movement pattern — diagonal movement through walls.
   * Moves in both x and y axes each tick if possible.
   *
   * @private
   * @param {object} enemy  - Enemy instance.
   * @param {object} player - Player-like object.
   * @param {object} map    - Tile map data.
   */
  function moveVolante(enemy, player, map) {
    if (!player) return;

    var dir = directionToward(enemy, player);

    // Try diagonal move first (both axes simultaneously)
    var tx = enemy.x + dir.dx;
    var ty = enemy.y + dir.dy;
    if (isWalkable(tx, ty, map, true)) {
      enemy.x = tx;
      enemy.y = ty;
      return;
    }

    // Fall back to single-axis
    var dx = player.x - enemy.x;
    var dy = player.y - enemy.y;

    if (Math.abs(dx) >= Math.abs(dy)) {
      if (isWalkable(enemy.x + dir.dx, enemy.y, map, true)) {
        enemy.x += dir.dx;
        return;
      }
      if (isWalkable(enemy.x, enemy.y + dir.dy, map, true)) {
        enemy.y += dir.dy;
      }
    } else {
      if (isWalkable(enemy.x, enemy.y + dir.dy, map, true)) {
        enemy.y += dir.dy;
        return;
      }
      if (isWalkable(enemy.x + dir.dx, enemy.y, map, true)) {
        enemy.x += dir.dx;
      }
    }
  }

  /**
   * Map of AI movement functions by pattern name.
   * @private
   */
  var AI_MOVES = {
    base: moveBase,
    veloce: moveVeloce,
    corazzato: moveCorazzato,
    volante: moveVolante,
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Factory
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Create an enemy instance at the given tile position.
   *
   * @param {string} type   - Enemy type key ('base', 'veloce', 'corazzato', 'volante').
   * @param {number} x      - Tile x position.
   * @param {number} y      - Tile y position.
   * @param {object} scene  - Phaser scene (for sprite creation, optional).
   * @returns {object|null} Enemy descriptor, or null if type is invalid.
   */
  function createEnemy(type, x, y, scene) {
    var def = ENEMY_DEFS[type];
    if (!def) return null;

    var enemy = {
      type: type,
      glyph: def.glyph,
      name: def.name,
      hp: def.hp,
      maxHp: def.hp,
      atk: def.atk,
      speed: def.speed,
      moveInterval: def.moveInterval,
      canFly: def.canFly,
      noKnockback: def.noKnockback,
      description: def.description,
      movePattern: type,
      x: x,
      y: y,
      scene: scene || null,
      sprite: null,
      moveTimer: 0,
      hpBar: null,
      hpBarBg: null,
    };

    // Create sprite if scene is provided
    if (scene && typeof scene.add !== 'undefined') {
      var px = x * 16 + 8;
      var py = y * 16 + 8;

      // Use Phaser text as glyph sprite
      enemy.sprite = scene.add.text(px, py, def.glyph, {
        fontFamily: 'QSciIcon',
        fontSize: '16px',
        color: '#e63323',
      }).setOrigin(0.5, 0.5);

      // HP bar background
      enemy.hpBarBg = scene.add.rectangle(px, py - 11, 16, 2, 0x302d2e)
        .setOrigin(0.5, 0.5);

      // HP bar
      enemy.hpBar = scene.add.rectangle(px - 8, py - 11, 16, 2, 0x66c1bf)
        .setOrigin(0, 0.5);
    }

    // ── Update method ────────────────────────────────────────────────────

    /**
     * Tick the enemy AI.  Should be called each frame.
     *
     * @param {object}  player       - Player with .x, .y (tile coords).
     * @param {object}  map          - Tile map (Uint8Array with .width, .height).
     * @param {number}  delta        - Ms since last frame.
     * @param {Array}   [projectiles] - Optional projectile array for dodge AI.
     */
    enemy.update = function (player, map, delta, projectiles) {
      this.moveTimer += delta;
      if (this.moveTimer < this.moveInterval) return;
      this.moveTimer = 0;

      var aiFn = AI_MOVES[this.movePattern] || AI_MOVES.base;
      aiFn(this, player, map, projectiles);

      if (this.sprite) {
        this.sprite.setPosition(this.x * 16 + 8, this.y * 16 + 8);
      }
      if (this.hpBar) {
        this.hpBar.setPosition(this.x * 16, this.y * 16 - 11);
      }
      if (this.hpBarBg) {
        this.hpBarBg.setPosition(this.x * 16 + 8, this.y * 16 - 11);
      }
    };

    /**
     * Apply damage to this enemy.
     *
     * @param {number} amount - Damage amount.
     * @returns {boolean} True if the enemy died.
     */
    enemy.takeDamage = function (amount) {
      if (this.hp <= 0) return true;
      this.hp = Math.max(0, this.hp - amount);

      if (this.hpBar) {
        var ratio = this.hp / this.maxHp;
        this.hpBar.setSize(Math.max(0, 16 * ratio), 2);
      }

      return this.hp <= 0;
    };

    return enemy;
  }

  /**
   * Return the list of all valid enemy type keys.
   *
   * @returns {string[]}
   */
  function getEnemyTypes() {
    return ENEMY_KEYS.slice();
  }

  /**
   * Get the definition data for a given enemy type.
   *
   * @param {string} type - Enemy type key.
   * @returns {object|null}
   */
  function getEnemyDef(type) {
    return ENEMY_DEFS[type] || null;
  }

  /**
   * Get all enemy definitions (for bestiary display).
   *
   * @returns {Object<string, object>}
   */
  function getAllDefs() {
    var result = {};
    var i, key;
    for (i = 0; i < ENEMY_KEYS.length; i++) {
      key = ENEMY_KEYS[i];
      result[key] = {
        glyph: ENEMY_DEFS[key].glyph,
        name: ENEMY_DEFS[key].name,
        hp: ENEMY_DEFS[key].hp,
        atk: ENEMY_DEFS[key].atk,
        description: ENEMY_DEFS[key].description,
      };
    }
    return result;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  Exports
  // ═══════════════════════════════════════════════════════════════════════════

  window.EnemyTypes = {
    createEnemy: createEnemy,
    getEnemyTypes: getEnemyTypes,
    getEnemyDef: getEnemyDef,
    getAllDefs: getAllDefs,
  };

})();

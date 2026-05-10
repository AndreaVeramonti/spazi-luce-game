/**
 * Spazi Luce — Combat System (Undertale-style)
 * ==============================================
 * Turn-based combat with timing-based attacks and simplified bullet hell dodging.
 *
 * Flow:
 *   Player turn  →  choose action (ATTACK / DEFEND / ITEM / IDEA)
 *   Enemy turn   →  simplified bullet hell (dodge 2-4 projectiles with WASD)
 *   Repeat until victory or defeat.
 *
 * ATTACK: timing mini-game — a bar oscillates left/right.
 *   Center 20%   → CRIT (2x damage)
 *   Middle 40%   → NORMAL (1x damage)
 *   Outer 40%    → MISS (0 damage)
 *
 * DEFEND: reduces incoming damage by 50 % for the current enemy turn.
 *
 * ITEM: use inventory items (Pozione, SuperPozione, BombaAttrezzo).
 *
 * IDEA: use a collected Idea creature for elemental damage (baseAtk).
 *
 * Uses IIFE pattern — exported as window.CombatEngine.
 *
 * @file
 */

(function () {
  'use strict';

  // ── Hit-zone thresholds (pure position → result mapping) ──────────────────

  /** Bar positions at or above this are in the CRIT zone. */
  var CRIT_LOW = 0.4;
  /** Bar positions at or below this are in the CRIT zone. */
  var CRIT_HIGH = 0.6;
  /** Low end of the NORMAL zone (inclusive). */
  var NORM_LOW = 0.2;
  /** High end of the NORMAL zone (inclusive). */
  var NORM_HIGH = 0.8;

  // ── Item definitions ──────────────────────────────────────────────────────

  /** @type {Object<string, {type: string, value: number}>} */
  var ITEM_DEFS = {
    Pozione:       { type: 'heal',   value: 10 },
    SuperPozione:  { type: 'heal',   value: 25 },
    BombaAttrezzo:  { type: 'damage', value: 30 },
  };

  // ── Turn phases ───────────────────────────────────────────────────────────

  var PHASE = {
    PLAYER_TURN: 'player_turn',
    ENEMY_TURN:  'enemy_turn',
    VICTORY:     'victory',
    DEFEAT:      'defeat',
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Constructor
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Create a new combat encounter.
   *
   * @param {object}   player         - The Player instance (or mock).
   *   Must expose: .hp, .maxHp, .ideas[], optionally .items{}
   * @param {Array}    enemies        - Array of enemy descriptors.
   *   Each: { name, maxHp, atk }
   * @param {object}   [callbacks]    - Optional callbacks (onVictory, onDefeat…).
   * @constructor
   */
  function CombatEngine(player, enemies, callbacks) {
    this.player = player;
    this.playerHp = player.hp;
    this.playerMaxHp = player.maxHp;
    this.turn = 'player';
    this.phase = PHASE.PLAYER_TURN;
    this.defending = false;
    this.active = true;
    this.callbacks = callbacks || {};
    this.lastMessage = '';

    // ── Normalize enemies ───────────────────────────────────────────────
    this.enemies = [];
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      var maxHp = e.maxHp || e.hp || 20;
      this.enemies.push({
        name: e.name || 'Enemy',
        hp: maxHp,
        maxHp: maxHp,
        atk: e.atk || 5,
      });
    }

    // ── Items (from player if present, otherwise defaults) ──────────────
    if (player.items && typeof player.items === 'object') {
      this.items = {};
      for (var key in player.items) {
        if (player.items.hasOwnProperty(key)) {
          this.items[key] = player.items[key];
        }
      }
    } else {
      this.items = { Pozione: 2, SuperPozione: 1, BombaAttrezzo: 1 };
    }

    // ── Timing-bar state ────────────────────────────────────────────────
    this.barPosition = 0;
    this.barDirection = 1;
    this.barSpeed = 3;
    this.barStopped = false;

    // ── Dodge / bullet-hell state ───────────────────────────────────────
    this.dodgeX = 0;
    this.dodgeY = 0;
    this.numBullets = 0;
    this.dodgeActive = false;
    this.bulletTargets = [];
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  Public API
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Whether combat is still ongoing.
   * @returns {boolean}
   */
  CombatEngine.prototype.isActive = function () {
    return this.active;
  };

  /**
   * Snapshot of the current combat state.
   * @returns {{ turn: string, phase: string, playerHp: number,
   *             playerMaxHp: number, enemies: Array }}
   */
  CombatEngine.prototype.getState = function () {
    var enemies = [];
    for (var i = 0; i < this.enemies.length; i++) {
      enemies.push({
        name: this.enemies[i].name,
        hp: this.enemies[i].hp,
        maxHp: this.enemies[i].maxHp,
      });
    }
    return {
      turn: this.turn,
      phase: this.phase,
      playerHp: this.playerHp,
      playerMaxHp: this.playerMaxHp,
      enemies: enemies,
    };
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Hit calculation  (pure — no side effects, easy to test)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Convert a bar position (0 – 1) into a hit result.
   *
   * @param {number} position - Bar position in [0, 1].
   * @returns {{ result: string, multiplier: number }}
   *   result: 'crit' | 'normal' | 'miss'
   *   multiplier: 2 | 1 | 0
   */
  CombatEngine.prototype.resolveHit = function (position) {
    if (position >= CRIT_LOW && position <= CRIT_HIGH) {
      return { result: 'crit', multiplier: 2 };
    }
    if (position >= NORM_LOW && position <= NORM_HIGH) {
      return { result: 'normal', multiplier: 1 };
    }
    return { result: 'miss', multiplier: 0 };
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Timing bar  (oscillates 0 → 1 → 0 …)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Advance the timing bar by a delta-time in seconds.
   * @param {number} dt - Seconds since last update.
   */
  CombatEngine.prototype.updateBar = function (dt) {
    if (this.barStopped) return;
    this.barPosition += this.barDirection * this.barSpeed * dt;
    if (this.barPosition >= 1) {
      this.barPosition = 1;
      this.barDirection = -1;
    } else if (this.barPosition <= 0) {
      this.barPosition = 0;
      this.barDirection = 1;
    }
  };

  /**
   * Stop the bar at its current position and return that position.
   * @returns {number|null} The bar position, or null if already stopped.
   */
  CombatEngine.prototype.stopBar = function () {
    if (this.barStopped) return null;
    this.barStopped = true;
    return this.barPosition;
  };

  /** @private */
  CombatEngine.prototype._resetBar = function () {
    this.barPosition = 0;
    this.barDirection = 1;
    this.barSpeed = 3;
    this.barStopped = false;
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Player actions
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Execute an ATTACK action.
   *
   * Stops the timing bar, resolves the hit, damages the target enemy,
   * and advances the turn (or ends combat).
   *
   * @param {number} [targetIndex] - Index into the alive-enemies list.
   *   Defaults to the first alive enemy.
   * @returns {object|null} Result object or null if action is invalid.
   */
  CombatEngine.prototype.doAttack = function (targetIndex) {
    if (this.phase !== PHASE.PLAYER_TURN || this.turn !== 'player') return null;

    var position = this.stopBar();
    if (position === null) return null;

    var hit = this.resolveHit(position);
    var target = this._getAliveEnemy(targetIndex);
    if (!target) {
      this.phase = PHASE.VICTORY;
      this.active = false;
      return { result: 'victory' };
    }

    var BASE_DAMAGE = 8;
    var damage = BASE_DAMAGE * hit.multiplier;
    target.hp = Math.max(0, target.hp - damage);

    this.lastMessage = hit.result === 'crit' ? 'Critical hit!' :
      hit.result === 'normal' ? 'Hit for ' + damage + '!' :
        'Miss!';

    if (this._allEnemiesDead()) {
      this.phase = PHASE.VICTORY;
      this.active = false;
    } else {
      this._advanceTurn();
    }

    return {
      action: 'attack',
      result: hit.result,
      damage: damage,
      target: target.name,
      targetHp: target.hp,
    };
  };

  /**
   * Execute a DEFEND action — reduces incoming damage by 50 %.
   * Advances the turn immediately.
   *
   * @returns {object|null}
   */
  CombatEngine.prototype.doDefend = function () {
    if (this.phase !== PHASE.PLAYER_TURN || this.turn !== 'player') return null;
    this.defending = true;
    this.lastMessage = 'Defending!';
    this._advanceTurn();
    return { action: 'defend' };
  };

  /**
   * Use an inventory item (heal or damage).
   *
   * @param {string} itemName - One of 'Pozione', 'SuperPozione', 'BombaAttrezzo'.
   * @returns {object|null}
   */
  CombatEngine.prototype.useItem = function (itemName) {
    if (this.phase !== PHASE.PLAYER_TURN || this.turn !== 'player') return null;

    var def = ITEM_DEFS[itemName];
    if (!def) return null;
    if (!this.items[itemName] || this.items[itemName] <= 0) return null;

    this.items[itemName]--;

    if (def.type === 'heal') {
      var before = this.playerHp;
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + def.value);
      var healed = this.playerHp - before;
      this.lastMessage = 'Used ' + itemName + '! Restored ' + healed + ' HP.';
      this._advanceTurn();
      return { action: 'item', item: itemName, healed: healed };
    }

    if (def.type === 'damage') {
      var target = this._getAliveEnemy();
      if (!target) {
        this.phase = PHASE.VICTORY;
        this.active = false;
        return { action: 'item', item: itemName };
      }
      target.hp = Math.max(0, target.hp - def.value);
      this.lastMessage = 'Used ' + itemName + '! ' + def.value + ' damage!';

      if (this._allEnemiesDead()) {
        this.phase = PHASE.VICTORY;
        this.active = false;
      } else {
        this._advanceTurn();
      }
      return { action: 'item', item: itemName, damage: def.value, target: target.name };
    }

    return null;
  };

  /**
   * Use a collected Idea for elemental damage.
   *
   * @param {number} ideaIndex - Index into player.ideas[].
   * @returns {object|null}
   */
  CombatEngine.prototype.useIdea = function (ideaIndex) {
    if (this.phase !== PHASE.PLAYER_TURN || this.turn !== 'player') return null;

    var idea = this.player.ideas[ideaIndex];
    if (!idea) return null;

    // Look up baseAtk from IDEA_TYPES (fallback 3 if unknown)
    var baseAtk = 3;
    if (typeof IDEA_TYPES !== 'undefined') {
      for (var i = 0; i < IDEA_TYPES.length; i++) {
        if (IDEA_TYPES[i].id === idea.id) {
          baseAtk = IDEA_TYPES[i].baseAtk;
          break;
        }
      }
    }

    var target = this._getAliveEnemy();
    if (!target) {
      this.phase = PHASE.VICTORY;
      this.active = false;
      return { action: 'idea', idea: idea.name || idea.id, damage: 0 };
    }

    target.hp = Math.max(0, target.hp - baseAtk);
    this.lastMessage = (idea.name || idea.id) + ' deals ' + baseAtk + ' damage!';

    if (this._allEnemiesDead()) {
      this.phase = PHASE.VICTORY;
      this.active = false;
    } else {
      this._advanceTurn();
    }

    return {
      action: 'idea',
      idea: idea.name || idea.id,
      damage: baseAtk,
      target: target.name,
    };
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Enemy turn  — simplified bullet hell
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Start the enemy turn: spawn 2–4 bullet targets.
   * @returns {object|null}
   */
  CombatEngine.prototype.startEnemyTurn = function () {
    if (this.turn !== 'enemy') return null;
    this.phase = PHASE.ENEMY_TURN;

    this.numBullets = 2 + Math.floor(Math.random() * 3); // 2, 3, or 4
    this.bulletTargets = [];
    for (var i = 0; i < this.numBullets; i++) {
      this.bulletTargets.push({
        x: (Math.random() - 0.5) * 2,
        y: (Math.random() - 0.5) * 2,
      });
    }
    this.dodgeX = 0;
    this.dodgeY = 0;
    this.dodgeActive = true;

    return { numBullets: this.numBullets };
  };

  /**
   * Update the dodge position during the bullet-hell phase.
   * Both axes are clamped to [-1, 1].
   *
   * @param {number} dx - Delta x (e.g. -1 left, +1 right).
   * @param {number} dy - Delta y (e.g. -1 up, +1 down).
   */
  CombatEngine.prototype.updateDodge = function (dx, dy) {
    if (!this.dodgeActive) return;
    this.dodgeX = Math.max(-1, Math.min(1, this.dodgeX + dx));
    this.dodgeY = Math.max(-1, Math.min(1, this.dodgeY + dy));
  };

  /**
   * End the dodge phase and resolve how many bullets hit the player.
   *
   * Damage per hit = (total enemy ATK) / (number of bullets), rounded.
   * If the player used DEFEND, total damage is halved.
   *
   * @returns {object|null} { hits, damage, remainingHp } or null if invalid.
   */
  CombatEngine.prototype.resolveDodge = function () {
    if (!this.dodgeActive) return null;
    this.dodgeActive = false;

    // Count hits within the hitbox radius
    var hitRadius = 0.4;
    var hits = 0;
    for (var i = 0; i < this.bulletTargets.length; i++) {
      var b = this.bulletTargets[i];
      var dx = b.x - this.dodgeX;
      var dy = b.y - this.dodgeY;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < hitRadius) hits++;
    }

    // Damage = (total enemy ATK / num bullets) * hits
    var alive = this._getAliveEnemies();
    var totalBase = 0;
    for (var j = 0; j < alive.length; j++) {
      totalBase += alive[j].atk;
    }
    var damagePerHit = totalBase / Math.max(1, this.numBullets);
    var totalDamage = Math.round(hits * damagePerHit);

    // Defend halves damage
    if (this.defending) {
      totalDamage = Math.floor(totalDamage / 2);
      this.defending = false;
    }

    this.playerHp = Math.max(0, this.playerHp - totalDamage);

    if (this.playerHp <= 0) {
      this.phase = PHASE.DEFEAT;
      this.active = false;
    } else {
      this.turn = 'player';
      this.phase = PHASE.PLAYER_TURN;
      this._resetBar();
    }

    return { hits: hits, damage: totalDamage, remainingHp: this.playerHp };
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Utility
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Return the current item inventory (shallow copy).
   * @returns {Object<string, number>}
   */
  CombatEngine.prototype.getItems = function () {
    var copy = {};
    for (var key in this.items) {
      if (this.items.hasOwnProperty(key)) {
        copy[key] = this.items[key];
      }
    }
    return copy;
  };

  /**
   * Static item definitions.
   * @returns {Array<{name: string, type: string, value: number}>}
   */
  CombatEngine.getItemDefinitions = function () {
    var list = [];
    for (var key in ITEM_DEFS) {
      if (ITEM_DEFS.hasOwnProperty(key)) {
        list.push({ name: key, type: ITEM_DEFS[key].type, value: ITEM_DEFS[key].value });
      }
    }
    return list;
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Private helpers
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Return enemies whose hp > 0.
   * @returns {Array}
   * @private
   */
  CombatEngine.prototype._getAliveEnemies = function () {
    var alive = [];
    for (var i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].hp > 0) alive.push(this.enemies[i]);
    }
    return alive;
  };

  /**
   * Return a single alive enemy by index (defaults to first).
   * @param {number} [index]
   * @returns {object|null}
   * @private
   */
  CombatEngine.prototype._getAliveEnemy = function (index) {
    var alive = this._getAliveEnemies();
    if (alive.length === 0) return null;
    if (index !== undefined && index >= 0 && index < alive.length) {
      return alive[index];
    }
    return alive[0];
  };

  /**
   * Check whether all enemies have been defeated.
   * @returns {boolean}
   * @private
   */
  CombatEngine.prototype._allEnemiesDead = function () {
    return this._getAliveEnemies().length === 0;
  };

  /**
   * Swap the turn to the other side.
   * @private
   */
  CombatEngine.prototype._advanceTurn = function () {
    if (this.turn === 'player') {
      this.turn = 'enemy';
      this.phase = PHASE.ENEMY_TURN;
    } else {
      this.turn = 'player';
      this.phase = PHASE.PLAYER_TURN;
      this._resetBar();
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Export
  // ═══════════════════════════════════════════════════════════════════════════

  window.CombatEngine = CombatEngine;
})();

/**
 * Spazi Luce — Attrezzoteca Scene (Bomberman Grid-Combat)
 * =======================================================
 * Bomb planting, fragile wall destruction, enemy AI, boss fight.
 * Grid-based combat inspired by Bomberman mechanics.
 *
 * Exposed as window.AttrezzotecaScene — no module system (IIFE pattern).
 *
 * @file
 */
(function () {
  'use strict';

  // ── Constants ─────────────────────────────────────────────────────────────

  /** Map width in tiles. */
  var MAP_W = 15;
  /** Map height in tiles. */
  var MAP_H = 11;
  /** Player spawn x (from HubScene portal entryPoint {x:3,y:8}). */
  var SPAWN_X = 3;
  /** Player spawn y. */
  var SPAWN_Y = 8;
  /** Return portal position x. */
  var PORTAL_BACK_X = 1;
  /** Return portal position y. */
  var PORTAL_BACK_Y = 8;
  /** Boss spawn x (center area). */
  var BOSS_X = 7;
  /** Boss spawn y. */
  var BOSS_Y = 5;
  /** Chest position x (center, appears after boss defeat). */
  var CHEST_X = 7;
  /** Chest position y. */
  var CHEST_Y = 5;

  var DEPTH_TILE = 0;
  var DEPTH_PORTAL = 3;
  var DEPTH_EXPLOSION = 4;
  var DEPTH_BOMB = 5;
  var DEPTH_ENEMY = 8;
  var DEPTH_BOSS = 9;
  var DEPTH_CHEST = 10;
  var DEPTH_UI = 20;

  var MOVE_COOLDOWN = 120;
  var BOMB_FUSE_MS = 2000;
  var EXPLOSION_RANGE = 3;
  var BOMB_PLACE_COOLDOWN = 300;
  var ENEMY_DAMAGE_COOLDOWN = 800;

  // Colors
  var COL_TILE_WALL = 0x302d2e;
  var COL_TILE_FLOOR = 0x4a6741;
  var COL_TILE_FRAGILE = 0x66c1bf;
  var COL_EXPLOSION = 0xe63323;
  var COL_PORTAL = 0xcacc84;
  var COL_ENEMY = '#e63323';

  // Enemy definitions
  var ENEMY_COUNT_MIN = 5;
  var ENEMY_COUNT_MAX = 8;
  var ENEMY_GLYPHS = ['B', 'C', 'D'];
  var ENEMY_HP = 2;
  var ENEMY_MOVE_INTERVAL = 1500;
  var ENEMY_DAMAGE = 1;

  // Boss constants — Guardiano Meccanico (CombatEngine boss)
  var BOSS_MAX_HP = 30;
  var BOSS_ATK_P1 = 4;
  var BOSS_ATK_P2 = 6;
  var BOSS_ATK_P3 = 8;
  var PHASE_2_THRESHOLD = 0.60;
  var PHASE_3_THRESHOLD = 0.25;

  var STATE = {
    EXPLORE: 'explore',
    COMBAT: 'combat',
    COMBAT_DONE: 'combat_done',
  };

  /** Spawn positions for regular enemies (will be verified/cleared). */
  var ENEMY_SPAWNS = [
    { x: 10, y: 2 },
    { x: 4,  y: 2 },
    { x: 2,  y: 5 },
    { x: 12, y: 5 },
    { x: 4,  y: 8 },
    { x: 10, y: 8 },
    { x: 2,  y: 3 },
    { x: 12, y: 3 },
  ];

  // ── Constructor ───────────────────────────────────────────────────────────

  /**
   * Create the AttrezzotecaScene.
   * Phaser.Scene with key 'AttrezzotecaScene'.
   * @constructor
   */
  function AttrezzotecaScene() {
    Phaser.Scene.call(this, { key: 'AttrezzotecaScene' });
  }

  AttrezzotecaScene.prototype = Object.create(Phaser.Scene.prototype);
  AttrezzotecaScene.prototype.constructor = AttrezzotecaScene;

  // ── create ────────────────────────────────────────────────────────────────

  /**
   * Phaser create lifecycle hook.
   * Initialises tilemap, player, enemies, bombs, input, and music.
   *
   * @param {object} [data] - Scene data (entryPoint, _fadeIn).
   */
  AttrezzotecaScene.prototype.create = function (data) {
    var self = this;

    if (data && data._fadeIn) {
      CameraManager.fadeInFromTransition(this);
    }

    this.mapW = MAP_W;
    this.mapH = MAP_H;

    // Generate cave-style tilemap with fragile walls
    this.tileMap = generateTileMap(MAP_W, MAP_H, SPACES.ATTREZZOTECA);
    this._prepareMap();

    // Systems
    this.cameraMgr = new CameraManager(this);

    // Player at spawn or entry point
    var sx = (data && data.entryPoint && data.entryPoint.x) || SPAWN_X;
    var sy = (data && data.entryPoint && data.entryPoint.y) || SPAWN_Y;
    this.player = new Player(this, sx, sy);

    // State
    this._moveTimer = 0;
    this._bombCooldown = 0;
    this._bombs = [];
    this._enemies = [];
    this._bossDefeated = false;
    this._chestSpawned = false;
    this._chestCollected = false;
    this._enemyDamageTimer = 0;
    this._transitioning = false;
    this._state = STATE.EXPLORE;
    this._bossPhase = 1;
    this._combat = null;
    this._enemyTurnStarted = false;
    this._enemyTurnTimer = 0;
    this._actionLock = false;
    this._playerCombatData = null;
    this._victoryProcessed = false;
    this._defeated = false;

    // Tilemap graphics (stored for partial redraws)
    this._tileGfx = this.add.graphics();
    this._renderTilemap();
    this._createPortalVisual();
    this._createEnemies();

    this.cameraMgr.followPlayer(this.player, MAP_W, MAP_H);

    // Input
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = {
      up:    this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      down:  this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      left:  this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      right: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
    };
    this.xKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.X);

    // Music
    if (typeof SoundManager !== 'undefined' && SoundManager.playMusic) {
      SoundManager.playMusic('musicAttrezzoteca');
    }

    // Stop music on shutdown
    this.events.on('shutdown', function () {
      if (typeof SoundManager !== 'undefined' && SoundManager.stopMusic) {
        SoundManager.stopMusic();
      }
    });
  };

  // ── update ────────────────────────────────────────────────────────────────

  /**
   * Phaser update lifecycle hook — runs every frame.
   * Handles input, bomb timers, enemy AI, portal, and chest collection.
   *
   * @param {number} time  - Game time in ms.
   * @param {number} delta - Frame delta in ms.
   */
  AttrezzotecaScene.prototype.update = function (time, delta) {
    if (this._state === STATE.COMBAT) {
      this._handleBossCombat(time, delta);
      return;
    }

    this._handleInput(delta);
    this._updateBombs(delta);
    this._updateEnemyAI(delta);
    this._checkBossProximity();
    this._checkPortalBack();
    this._checkChestCollect();
  };

  // ── Map Preparation ──────────────────────────────────────────────────────

  /**
   * Clear safe zones in the procedurally generated cave map:
   * spawn area, portal area, path to center, boss arena, enemy spawns.
   * @private
   */
  AttrezzotecaScene.prototype._prepareMap = function () {
    var map = this.tileMap;
    var w = this.mapW;
    var h = this.mapH;

    function clearTile(x, y) {
      if (x >= 0 && x < w && y >= 0 && y < h) {
        map[y * w + x] = TILE_TYPES.FLOOR;
      }
    }

    // 3×3 safe zone around spawn point
    for (var dy = -1; dy <= 1; dy++) {
      for (var dx = -1; dx <= 1; dx++) {
        clearTile(SPAWN_X + dx, SPAWN_Y + dy);
      }
    }

    // Portal back area
    clearTile(PORTAL_BACK_X,     PORTAL_BACK_Y);
    clearTile(PORTAL_BACK_X + 1, PORTAL_BACK_Y);
    clearTile(PORTAL_BACK_X,     PORTAL_BACK_Y + 1);
    clearTile(PORTAL_BACK_X,     PORTAL_BACK_Y - 1);

    // Path from spawn to center (corridor)
    for (var px = SPAWN_X + 1; px < BOSS_X; px++) {
      clearTile(px, Math.floor((SPAWN_Y + BOSS_Y) / 2));
    }
    for (var py = Math.min(SPAWN_Y, BOSS_Y); py <= Math.max(SPAWN_Y, BOSS_Y); py++) {
      clearTile(SPAWN_X + 1, py);
    }

    // 5×5 boss arena at center
    for (var cy = BOSS_Y - 2; cy <= BOSS_Y + 2; cy++) {
      for (var cx = BOSS_X - 2; cx <= BOSS_X + 2; cx++) {
        clearTile(cx, cy);
      }
    }

    // Clear enemy spawn positions
    for (var i = 0; i < ENEMY_SPAWNS.length; i++) {
      clearTile(ENEMY_SPAWNS[i].x, ENEMY_SPAWNS[i].y);
    }

    // Place portal back tile
    map[PORTAL_BACK_Y * w + PORTAL_BACK_X] = TILE_TYPES.PORTAL;
  };

  // ── Tilemap Rendering ────────────────────────────────────────────────────

  /**
   * Render (or re-render) the full tilemap via Phaser Graphics.
   * Clears and redraws all tiles — called once on create and
   * after each explosion that destroys fragile walls.
   * @private
   */
  AttrezzotecaScene.prototype._renderTilemap = function () {
    var gfx = this._tileGfx;
    gfx.clear();
    var map = this.tileMap;
    var w = this.mapW;
    var h = this.mapH;
    var s = TILE_SIZE;

    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var type = map[y * w + x];
        var px = x * s;
        var py = y * s;

        if (type === TILE_TYPES.WALL) {
          gfx.fillStyle(COL_TILE_WALL, 1);
          gfx.fillRect(px, py, s, s);
          gfx.fillStyle(0x4a6741, 0.5);
          gfx.fillRect(px, py, s, 1);
          gfx.fillRect(px, py, 1, s);
        } else if (type === TILE_TYPES.FRAGILE_WALL) {
          gfx.fillStyle(COL_TILE_FRAGILE, 1);
          gfx.fillRect(px, py, s, s);
          gfx.fillStyle(0xffffff, 0.15);
          gfx.fillRect(px + 2, py + 2, s - 4, s - 4);
          gfx.lineStyle(1, 0x302d2e, 0.4);
          gfx.strokeRect(px + 1, py + 1, s - 2, s - 2);
        } else {
          // FLOOR / EMPTY
          gfx.fillStyle(COL_TILE_FLOOR, 1);
          gfx.fillRect(px, py, s, s);
          gfx.fillStyle(0x5a7751, 0.5);
          gfx.fillRect(px, py, s, 1);
          gfx.fillRect(px, py, 1, s);
        }
      }
    }

    gfx.setDepth(DEPTH_TILE);
  };

  // ── Portals ──────────────────────────────────────────────────────────────

  /**
   * Create the visual indicator for the return portal (circled arrow glyph).
   * @private
   */
  AttrezzotecaScene.prototype._createPortalVisual = function () {
    var cx = PORTAL_BACK_X * TILE_SIZE + TILE_SIZE / 2;
    var cy = PORTAL_BACK_Y * TILE_SIZE + TILE_SIZE / 2;
    var r = TILE_SIZE / 2 - 1;

    var gfx = this.add.graphics();
    gfx.fillStyle(COL_PORTAL, 0.55);
    gfx.fillCircle(cx, cy, r);
    gfx.lineStyle(1, 0xffffff, 0.7);
    gfx.strokeCircle(cx, cy, r);
    gfx.setDepth(DEPTH_PORTAL);

    var label = this.add.text(cx, cy, '\u2190', {
      fontFamily: 'QSci', fontSize: '10px', color: '#ffffff',
    }).setOrigin(0.5).setDepth(DEPTH_PORTAL + 1);

    this._portalObjects = { gfx: gfx, label: label };
  };

  /**
   * Check whether the player is standing on the return portal.
   * If so, transition back to HubScene with a one-shot guard.
   * @private
   */
  AttrezzotecaScene.prototype._checkPortalBack = function () {
    if (!this.player || !this.tileMap || this._transitioning) return;
    var idx = this.player.y * this.mapW + this.player.x;
    if (idx < 0 || idx >= this.tileMap.length) return;
    if (this.tileMap[idx] === TILE_TYPES.PORTAL) {
      this._transitioning = true;
      this.cameraMgr.transitionTo('HubScene', {
        entryPoint: { x: 22, y: 6 },
        _fadeIn: true,
      });
    }
  };

  // ── Enemies ──────────────────────────────────────────────────────────────

  /**
   * Spawn all enemies: one boss at the center arena and
   * a random count (5-8) of regular Parassiti at spawn points.
   * @private
   */
  AttrezzotecaScene.prototype._createEnemies = function () {
    var count = ENEMY_COUNT_MIN + Math.floor(Math.random() * (ENEMY_COUNT_MAX - ENEMY_COUNT_MIN + 1));

    // Regular enemies at spawn positions
    for (var i = 0; i < count; i++) {
      var spawn = ENEMY_SPAWNS[i % ENEMY_SPAWNS.length];
      var glyph = ENEMY_GLYPHS[i % ENEMY_GLYPHS.length];
      this._spawnEnemy(spawn.x, spawn.y, glyph, ENEMY_HP);
    }
  };

  /**
   * Create a single enemy (regular or boss) at the given grid position.
   * Renders via QSciIcon glyph text object.
   *
   * @param {number}  x       - Grid x position.
   * @param {number}  y       - Grid y position.
   * @param {string}  glyph   - QSciIcon glyph character.
   * @param {number}  hp      - Hit points.
   * @param {boolean} isBoss  - Whether this is the boss enemy.
   * @returns {object} The created enemy descriptor.
   * @private
   */
  AttrezzotecaScene.prototype._spawnEnemy = function (x, y, glyph, hp) {
    var cx = x * TILE_SIZE + TILE_SIZE / 2;
    var cy = y * TILE_SIZE + TILE_SIZE / 2;

    var sprite = this.add.text(cx, cy, glyph, {
      fontFamily: 'QSciIcon',
      fontSize: TILE_SIZE + 'px',
      color: COL_ENEMY,
    }).setOrigin(0.5);

    sprite.setDepth(DEPTH_ENEMY);

    var enemy = {
      x: x,
      y: y,
      glyph: glyph,
      hp: hp,
      maxHp: hp,
      sprite: sprite,
      moveTimer: Math.random() * 500,
      moveInterval: ENEMY_MOVE_INTERVAL,
    };

    this._enemies.push(enemy);
    return enemy;
  };

  /**
   * Run AI for all enemies each frame.
   * Enemies move toward the player on their movement interval,
   * preferring the primary axis toward the player.
   * Deals damage to adjacent players on a cooldown.
   *
   * @param {number} delta - Frame delta in ms.
   * @private
   */
  AttrezzotecaScene.prototype._updateEnemyAI = function (delta) {
    for (var i = 0; i < this._enemies.length; i++) {
      var enemy = this._enemies[i];

      // Movement timer
      enemy.moveTimer += delta;
      if (enemy.moveTimer < enemy.moveInterval) continue;
      enemy.moveTimer = 0;

      // Direction toward player
      var dx = Math.sign(this.player.x - enemy.x);
      var dy = Math.sign(this.player.y - enemy.y);

      // Build ordered move preference list
      var moves = [];
      if (dx !== 0 && dy !== 0) {
        // Randomise primary axis when not aligned
        if (Math.random() < 0.5) {
          moves.push({ x: dx, y: 0 }, { x: 0, y: dy });
        } else {
          moves.push({ x: 0, y: dy }, { x: dx, y: 0 });
        }
      } else {
        if (dx !== 0) moves.push({ x: dx, y: 0 });
        if (dy !== 0) moves.push({ x: 0, y: dy });
      }

      // Try each move preference
      var moved = false;
      for (var m = 0; m < moves.length; m++) {
        var tx = enemy.x + moves[m].x;
        var ty = enemy.y + moves[m].y;
        if (this._isWalkable(tx, ty)) {
          enemy.x = tx;
          enemy.y = ty;
          enemy.sprite.setPosition(
            tx * TILE_SIZE + TILE_SIZE / 2,
            ty * TILE_SIZE + TILE_SIZE / 2
          );
          moved = true;
          break;
        }
      }

      // If cannot move toward player, try random direction
      if (!moved) {
        var randDirs = [
          { x: 0, y: -1 }, { x: 0, y: 1 },
          { x: -1, y: 0 }, { x: 1, y: 0 },
        ];
        // Fisher-Yates shuffle
        for (var r = randDirs.length - 1; r > 0; r--) {
          var ri = Math.floor(Math.random() * (r + 1));
          var tmp = randDirs[r];
          randDirs[r] = randDirs[ri];
          randDirs[ri] = tmp;
        }
        for (var r = 0; r < randDirs.length; r++) {
          var tx = enemy.x + randDirs[r].x;
          var ty = enemy.y + randDirs[r].y;
          if (this._isWalkable(tx, ty)) {
            enemy.x = tx;
            enemy.y = ty;
            enemy.sprite.setPosition(
              tx * TILE_SIZE + TILE_SIZE / 2,
              ty * TILE_SIZE + TILE_SIZE / 2
            );
            break;
          }
        }
      }
    }

    // Enemy-player contact damage (with cooldown)
    this._enemyDamageTimer += delta;
    if (this._enemyDamageTimer >= ENEMY_DAMAGE_COOLDOWN) {
      this._enemyDamageTimer = 0;
      for (var i = 0; i < this._enemies.length; i++) {
        var enemy = this._enemies[i];
        var dist = Math.abs(this.player.x - enemy.x) +
                   Math.abs(this.player.y - enemy.y);
        if (dist <= 1) {
          this.player.takeDamage(ENEMY_DAMAGE);
        }
      }
    }
  };

  /**
   * Check if a grid position is walkable (within bounds, not wall,
   * not fragile wall, not portal, not occupied by another enemy).
   *
   * @param {number} x - Grid x position.
   * @param {number} y - Grid y position.
   * @returns {boolean} True if the tile is walkable.
   * @private
   */
  AttrezzotecaScene.prototype._isWalkable = function (x, y) {
    if (x < 0 || x >= this.mapW || y < 0 || y >= this.mapH) return false;

    var idx = y * this.mapW + x;
    var type = this.tileMap[idx];
    if (type === TILE_TYPES.WALL || type === TILE_TYPES.FRAGILE_WALL) return false;
    if (type === TILE_TYPES.PORTAL) return false;

    // Check other enemies at position
    for (var i = 0; i < this._enemies.length; i++) {
      if (this._enemies[i].x === x && this._enemies[i].y === y) return false;
    }

    // Check bombs at position
    for (var i = 0; i < this._bombs.length; i++) {
      if (this._bombs[i].x === x && this._bombs[i].y === y) return false;
    }

    // Check player at position (enemies don't walk through player)
    if (this.player && this.player.x === x && this.player.y === y) return false;

    return true;
  };

  /**
   * Remove an enemy from the game (from explosion or other damage).
   * Destroys its sprite and HP bar. If it was the boss, marks
   * boss defeated and spawns the chest.
   *
   * @param {number} idx - Index in this._enemies array.
   * @private
   */
  AttrezzotecaScene.prototype._killEnemy = function (idx) {
    var enemy = this._enemies[idx];
    if (!enemy) return;

    enemy.sprite.destroy();
    if (enemy.hpBar) {
      enemy.hpBar.destroy();
    }
    if (enemy.hpBarBg) {
      enemy.hpBarBg.destroy();
    }

    this._enemies.splice(idx, 1);

    if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
      SoundManager.playSfx('sfxHit');
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Boss — Guardiano Meccanico (CombatEngine, 3 phases)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Check if the player is within the boss arena area.
   * Transitions to CombatEngine boss fight when player enters.
   * @private
   */
  AttrezzotecaScene.prototype._checkBossProximity = function () {
    if (this._bossDefeated) return;
    if (this._state !== STATE.EXPLORE) return;
    if (!this.player) return;

    // Check if player is within the 5×5 boss arena
    var dx = Math.abs(this.player.x - BOSS_X);
    var dy = Math.abs(this.player.y - BOSS_Y);
    if (dx <= 2 && dy <= 2) {
      this._startBossFight();
    }
  };

  /**
   * Start the boss fight — dialogue intro, then combat.
   * @private
   */
  AttrezzotecaScene.prototype._startBossFight = function () {
    this._state = STATE.COMBAT;
    this._bossPhase = 1;

    // Lock player movement
    this._moveTimer = 99999;

    // Show combat UI
    this._showCombatUI();
    this._initiateBossCombat();
    this._showCombatMessage('Guardiano Meccanico: Hai risvegliato i miei ingranaggi!', 3000);
  };

  /**
   * Initialize the CombatEngine for the boss fight with phase 1 stats.
   * @private
   */
  AttrezzotecaScene.prototype._initiateBossCombat = function () {
    var combatPlayer = {
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      tools: this.player.tools || [],
      ideas: this.player.ideas || [],
      items: { Pozione: 2, SuperPozione: 1, BombaAttrezzo: 1 },
    };

    var bossEnemy = {
      name: 'Guardiano Meccanico',
      maxHp: BOSS_MAX_HP,
      hp: BOSS_MAX_HP,
      atk: BOSS_ATK_P1,
    };

    var self = this;
    this._combat = new CombatEngine(combatPlayer, [bossEnemy], {
      onVictory: function () { self._onBossVictory(); },
      onDefeat: function () { self._onBossDefeat(); },
    });

    this._playerCombatData = combatPlayer;
    this._bossPhase = 1;
    this._enemyTurnStarted = false;
    this._enemyTurnTimer = 0;
    this._actionLock = false;
  };

  /**
   * Handle the combat update loop — checks phase transitions.
   * @param {number} time
   * @param {number} delta
   * @private
   */
  AttrezzotecaScene.prototype._handleBossCombat = function (time, delta) {
    if (!this._combat || !this._combat.active) return;

    // Check phase transitions
    this._checkPhaseTransition();

    switch (this._combat.phase) {
      case 'player_turn':
        this._handlePlayerAction(time, delta);
        break;
      case 'enemy_turn':
        if (!this._enemyTurnStarted) {
          this._enemyTurnStarted = true;
          this._hideCombatActions();
          this._showCombatMessage('Schiva! (WASD)', 1500);
          this._combat.startEnemyTurn();
          this._enemyTurnTimer = 0;
        } else {
          this._updateEnemyDodge(time, delta);
        }
        break;
      case 'victory':
        if (!this._victoryProcessed) {
          this._combat.active = false;
          this._onBossVictory();
        }
        break;
      case 'defeat':
        if (!this._defeated) {
          this._combat.active = false;
          this._onBossDefeat();
        }
        break;
    }
  };

  /**
   * Check and apply boss phase transitions based on HP thresholds.
   * @private
   */
  AttrezzotecaScene.prototype._checkPhaseTransition = function () {
    if (!this._combat || !this._combat.enemies || this._combat.enemies.length === 0) return;
    var boss = this._combat.enemies[0];
    var ratio = boss.hp / boss.maxHp;

    if (ratio <= PHASE_3_THRESHOLD && this._bossPhase < 3) {
      this._bossPhase = 3;
      boss.atk = BOSS_ATK_P3;
      this._showCombatMessage('FASE 3: Scudo rotante! Danno ridotto del 50%!', 2500);
      this._updateBossHpBar();
    } else if (ratio <= PHASE_2_THRESHOLD && this._bossPhase < 2) {
      this._bossPhase = 2;
      boss.atk = BOSS_ATK_P2;
      this._showCombatMessage('FASE 2: Evoca mini-nemici!', 2000);
      this._updateBossHpBar();
    }
  };

  /**
   * Handle player action during their turn.
   * @param {number} time
   * @param {number} delta
   * @private
   */
  AttrezzotecaScene.prototype._handlePlayerAction = function (time, delta) {
    if (this._actionLock) return;

    if (Phaser.Input.Keyboard.JustDown(this.xKey)) {
      this._actionLock = true;
      this._showCombatMessage('Attacco in corso!', 500);

      // Phase 3: reduced damage
      var result;
      if (this._bossPhase >= 3) {
        result = this._combat.doAttack();
        if (result && result.damage) {
          result.damage = Math.round(result.damage * 0.5);
          result.message = 'Scudo assorbe! Danno: ' + result.damage;
        }
      } else {
        result = this._combat.doAttack();
      }

      if (result) {
        this._showCombatMessage(result.message || 'Attacco!', 2000);
        this._updateBossHpBar();
      }
      this._actionLock = false;
      this._enemyTurnStarted = false;
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(this.cursors.down) ||
        Phaser.Input.Keyboard.JustDown(this.wasd.down)) {
      this._actionLock = true;

      // Phase 2: also spawns a mini-nemy visual
      if (this._bossPhase >= 2) {
        this._showCombatMessage('Mini-nemici evocati! Difesa ridotta!', 1500);
      }

      var result = this._combat.doDefend();
      if (result) {
        this._showCombatMessage('Difesa attivata!', 1500);
      }
      this._actionLock = false;
      this._enemyTurnStarted = false;
    }
  };

  /**
   * Update the enemy turn dodge phase.
   * @param {number} time
   * @param {number} delta
   * @private
   */
  AttrezzotecaScene.prototype._updateEnemyDodge = function (time, delta) {
    this._enemyTurnTimer += delta;

    if (this.cursors.left.isDown || this.wasd.left.isDown) {
      this._combat.updateDodge(-1, 0);
    }
    if (this.cursors.right.isDown || this.wasd.right.isDown) {
      this._combat.updateDodge(1, 0);
    }
    if (this.cursors.up.isDown || this.wasd.up.isDown) {
      this._combat.updateDodge(0, -1);
    }
    if (this.cursors.down.isDown || this.wasd.down.isDown) {
      this._combat.updateDodge(0, 1);
    }

    if (this._enemyTurnTimer >= 1500) {
      var result = this._combat.resolveDodge();
      if (result) {
        this._showCombatMessage(result.message || 'Subisci ' + result.damage + ' danni!', 2000);
      }

      if (this._playerCombatData) {
        this.player.hp = this._playerCombatData.hp;
      }

      if (this._combat.phase === 'defeat') {
        this._combat.active = false;
        this._onBossDefeat();
        return;
      }

      this._enemyTurnStarted = false;
      this._showCombatActions();
      this._showCombatMessage('X=ATTACCA | GI=DIFENDI', 2000);
    }
  };

  // ── Combat UI ──────────────────────────────────────────────────────────

  /**
   * Create and show combat UI elements.
   * @private
   */
  AttrezzotecaScene.prototype._showCombatUI = function () {
    this._combatMsg = this.add.text(480, 16, '', {
      fontFamily: 'QSci',
      fontSize: '8px',
      color: '#66c1bf',
      align: 'center',
    }).setOrigin(0.5, 0).setDepth(DEPTH_UI);

    this._actionBarBg = this.add.rectangle(480, 700, 960, 40, 0x302d2e, 0.85)
      .setOrigin(0.5).setDepth(DEPTH_UI);
    this._actionText = this.add.text(480, 700, '', {
      fontFamily: 'QSci',
      fontSize: '9px',
      color: '#f6f5ee',
      align: 'center',
    }).setOrigin(0.5).setDepth(DEPTH_UI + 1);

    var barW = 200;
    var barH = 6;
    var barX = 480 - barW / 2;
    var barY = 36;

    this._bossHpBarBg = this.add.rectangle(barX, barY, barW, barH, 0x302d2e)
      .setOrigin(0, 0.5).setDepth(DEPTH_UI);
    this._bossHpBar = this.add.rectangle(barX, barY, barW, barH, 0xe63323)
      .setOrigin(0, 0.5).setDepth(DEPTH_UI);
    this._bossHpBarMaxW = barW;

    this._bossNameText = this.add.text(480, 24, 'GUARDIANO MECCANICO', {
      fontFamily: 'QSci',
      fontSize: '7px',
      color: '#66c1bf',
    }).setOrigin(0.5).setDepth(DEPTH_UI);

    this._showCombatActions();
  };

  /**
   * Show combat action buttons.
   * @private
   */
  AttrezzotecaScene.prototype._showCombatActions = function () {
    this._actionText.setText('X: ATTACCA | GI: DIFENDI');
    this._actionText.setVisible(true);
    this._actionBarBg.setVisible(true);
  };

  /**
   * Hide combat action buttons.
   * @private
   */
  AttrezzotecaScene.prototype._hideCombatActions = function () {
    this._actionText.setVisible(false);
    this._actionBarBg.setVisible(false);
  };

  /**
   * Show a combat status message.
   * @param {string} msg
   * @param {number} [duration=2000]
   * @private
   */
  AttrezzotecaScene.prototype._showCombatMessage = function (msg, duration) {
    duration = duration || 2000;
    this._combatMsg.setText(msg);
    this._combatMsg.setVisible(true);
    if (this._combatMsgTimer) this._combatMsgTimer.remove();
    var self = this;
    this._combatMsgTimer = this.time.delayedCall(duration, function () {
      self._combatMsg.setVisible(false);
    });
  };

  /**
   * Hide all combat UI elements.
   * @private
   */
  AttrezzotecaScene.prototype._hideCombatUI = function () {
    this._hideCombatActions();
    if (this._combatMsg) this._combatMsg.setVisible(false);
    if (this._combatMsgTimer) this._combatMsgTimer.remove();
    if (this._bossHpBarBg) this._bossHpBarBg.destroy();
    if (this._bossHpBar) this._bossHpBar.destroy();
    if (this._bossNameText) this._bossNameText.destroy();
  };

  /**
   * Update the boss HP bar width.
   * @private
   */
  AttrezzotecaScene.prototype._updateBossHpBar = function () {
    if (!this._combat || !this._combat.enemies || this._combat.enemies.length === 0) return;
    var boss = this._combat.enemies[0];
    if (!boss || !this._bossHpBar) return;
    var ratio = Math.max(0, boss.hp / boss.maxHp);
    this._bossHpBar.setSize(Math.max(0, this._bossHpBarMaxW * ratio), 6);
  };

  // ── Boss Victory / Defeat ─────────────────────────────────────────────

  /**
   * Handle boss defeat — spawn chest with Martello.
   * @private
   */
  AttrezzotecaScene.prototype._onBossVictory = function () {
    if (this._victoryProcessed) return;
    this._victoryProcessed = true;

    this._hideCombatUI();

    if (this._playerCombatData) {
      this.player.hp = this._playerCombatData.hp;
    }

    this._bossDefeated = true;
    this._state = STATE.EXPLORE;

    // Mark space completed
    if (typeof GameStateManager !== 'undefined' && GameStateManager.completeSpace) {
      GameStateManager.completeSpace(SPACES.ATTREZZOTECA);
    }
    if (typeof GameStateManager !== 'undefined' && GameStateManager.setBossDefeated) {
      GameStateManager.setBossDefeated(SPACES.ATTREZZOTECA);
    }

    // Spawn chest
    this._spawnChest();

    if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
      SoundManager.playSfx('sfxPickup');
    }
  };

  /**
   * Handle player defeat — transition back to hub.
   * @private
   */
  AttrezzotecaScene.prototype._onBossDefeat = function () {
    if (this._defeated) return;
    this._defeated = true;

    this._hideCombatUI();
    this._showCombatMessage('Sconfitto...', 2000);

    var self = this;
    this.time.delayedCall(2500, function () {
      if (!self._transitioning) {
        self._transitioning = true;
        self.cameraMgr.transitionTo('HubScene', {
          entryPoint: { x: 22, y: 6 },
        });
      }
    });
  };

  // ── Bombs ────────────────────────────────────────────────────────────────

  /**
   * Place a bomb at the player's current tile position.
   * No-op if a bomb already exists at that position.
   * Bomb starts a 2-second fuse timer and explodes automatically.
   * @private
   */
  AttrezzotecaScene.prototype._placeBomb = function () {
    if (!this.player) return;
    var bx = this.player.x;
    var by = this.player.y;

    // Don't allow bomb on portal tile
    var tileIdx = by * this.mapW + bx;
    if (this.tileMap[tileIdx] === TILE_TYPES.PORTAL) return;

    // Check no bomb already at this position
    for (var i = 0; i < this._bombs.length; i++) {
      if (this._bombs[i].x === bx && this._bombs[i].y === by) return;
    }

    // Visual: small pulsating circle
    var cx = bx * TILE_SIZE + TILE_SIZE / 2;
    var cy = by * TILE_SIZE + TILE_SIZE / 2;

    var bombGfx = this.add.graphics();
    bombGfx.fillStyle(0x302d2e, 1);
    bombGfx.fillCircle(cx, cy, 5);
    bombGfx.fillStyle(0xffffff, 0.25);
    bombGfx.fillCircle(cx - 1, cy - 1, 2);
    bombGfx.setDepth(DEPTH_BOMB);

    // Pulsing animation
    this.tweens.add({
      targets: bombGfx,
      alpha: 0.6,
      duration: 400,
      yoyo: true,
      repeat: 3,
      ease: 'Sine.easeInOut',
    });

    if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
      SoundManager.playSfx('sfxStep');
    }

    this._bombs.push({
      x: bx,
      y: by,
      fuseTimer: 0,
      exploded: false,
      sprite: bombGfx,
    });
  };

  /**
   * Update all active bomb fuse timers.
   * Explodes any bomb whose fuse has elapsed.
   *
   * @param {number} delta - Frame delta in ms.
   * @private
   */
  AttrezzotecaScene.prototype._updateBombs = function (delta) {
    for (var i = this._bombs.length - 1; i >= 0; i--) {
      var bomb = this._bombs[i];
      if (bomb.exploded) continue;
      bomb.fuseTimer += delta;
      if (bomb.fuseTimer >= BOMB_FUSE_MS) {
        this._explodeBomb(i);
      }
    }
  };

  /**
   * Detonate a bomb: calculate cross-pattern blast tiles,
   * destroy fragile walls, damage enemies and player, show visuals.
   *
   * @param {number} idx - Index in this._bombs array.
   * @private
   */
  AttrezzotecaScene.prototype._explodeBomb = function (idx) {
    var bomb = this._bombs[idx];
    if (!bomb) return;
    bomb.exploded = true;
    bomb.sprite.destroy();

    // Calculate blast tiles (cross pattern, range 3, stopped by WALL)
    var blastTiles = [{ x: bomb.x, y: bomb.y }];
    var dirs = [
      { x: 0, y: -1 }, { x: 0, y: 1 },
      { x: -1, y: 0 }, { x: 1, y: 0 },
    ];

    for (var d = 0; d < dirs.length; d++) {
      for (var r = 1; r <= EXPLOSION_RANGE; r++) {
        var tx = bomb.x + dirs[d].x * r;
        var ty = bomb.y + dirs[d].y * r;
        if (tx < 0 || tx >= this.mapW || ty < 0 || ty >= this.mapH) break;

        var tileIdx = ty * this.mapW + tx;
        var tileType = this.tileMap[tileIdx];
        if (tileType === TILE_TYPES.WALL) break;

        blastTiles.push({ x: tx, y: ty });

        if (tileType === TILE_TYPES.FRAGILE_WALL) {
          this.tileMap[tileIdx] = TILE_TYPES.FLOOR;
        }
      }
    }

    // Show visual explosion effect
    this._showExplosionVisual(blastTiles);

    // Sound
    if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
      SoundManager.playSfx('sfxExplosion');
    }

    // Camera shake
    if (this.cameraMgr) {
      this.cameraMgr.shake(200, 0.01);
    }

    // Damage enemies in blast tiles
    for (var e = this._enemies.length - 1; e >= 0; e--) {
      var enemy = this._enemies[e];
      for (var b = 0; b < blastTiles.length; b++) {
        if (enemy.x === blastTiles[b].x && enemy.y === blastTiles[b].y) {
          enemy.hp--;
          if (enemy.hp <= 0) {
            this._killEnemy(e);
          }
          break;
        }
      }
    }

    // Damage player if in blast tiles
    for (var b = 0; b < blastTiles.length; b++) {
      if (this.player.x === blastTiles[b].x &&
          this.player.y === blastTiles[b].y) {
        this.player.takeDamage(2);
        break;
      }
    }

    // Redraw tilemap (fragile walls may have been destroyed)
    this._renderTilemap();

    // Remove this bomb
    this._bombs.splice(idx, 1);
  };

  /**
   * Show a brief explosion visual at the given tile positions.
   * Animated red rectangles that fade out quickly.
   *
   * @param {Array<{x: number, y: number}>} tiles - Explosion-affected tiles.
   * @private
   */
  AttrezzotecaScene.prototype._showExplosionVisual = function (tiles) {
    var s = TILE_SIZE;
    for (var i = 0; i < tiles.length; i++) {
      var t = tiles[i];
      var px = t.x * s + s / 2;
      var py = t.y * s + s / 2;

      var rect = this.add.rectangle(px, py, s, s, COL_EXPLOSION, 0.8);
      rect.setDepth(DEPTH_EXPLOSION);

      // Inner bright flash
      var inner = this.add.rectangle(px, py, s / 2, s / 2, 0xffffff, 0.5);
      inner.setDepth(DEPTH_EXPLOSION + 1);

      this.tweens.add({
        targets: [rect, inner],
        alpha: 0,
        duration: 200 + Math.random() * 100,
        ease: 'Power2',
        onComplete: function () {
          rect.destroy();
          inner.destroy();
        },
      });
    }
  };

  // ── Chest (Martello pickup after boss) ────────────────────────────────────

  /**
   * Spawn the chest at the center of the boss arena.
   * Chest contains the Martello tool. Visible as a pulsing '?' box.
   * @private
   */
  AttrezzotecaScene.prototype._spawnChest = function () {
    this._chestSpawned = true;
    var cx = CHEST_X * TILE_SIZE + TILE_SIZE / 2;
    var cy = CHEST_Y * TILE_SIZE + TILE_SIZE / 2;

    this._chestGfx = this.add.graphics();
    this._chestGfx.fillStyle(0xcacc84, 1);
    this._chestGfx.fillRoundedRect(cx - 7, cy - 6, 14, 12, 2);
    this._chestGfx.lineStyle(1, 0x302d2e, 1);
    this._chestGfx.strokeRoundedRect(cx - 7, cy - 6, 14, 12, 2);
    this._chestGfx.setDepth(DEPTH_CHEST);

    this._chestLabel = this.add.text(cx, cy, '?', {
      fontFamily: 'QSciIcon',
      fontSize: '10px',
      color: '#302d2e',
    }).setOrigin(0.5).setDepth(DEPTH_CHEST + 1);

    // Floating animation
    this.tweens.add({
      targets: [this._chestGfx, this._chestLabel],
      y: '-=2',
      duration: 600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  };

  /**
   * Check if the player is standing on the chest position.
   * If so, add Martello to both player and global inventory.
   * Shows a floating 'MARTELLO!' pickup message.
   * @private
   */
  AttrezzotecaScene.prototype._checkChestCollect = function () {
    if (!this._chestSpawned || this._chestCollected) return;
    if (!this.player) return;

    if (this.player.x === CHEST_X && this.player.y === CHEST_Y) {
      this._chestCollected = true;

      // Add Martello to global inventory
      if (window._invInstance) {
        window._invInstance.addTool({ id: 'martello', name: 'Martello' });
      }

      // Also add to player tools array
      if (this.player && typeof this.player.addTool === 'function') {
        this.player.addTool({ id: 'martello', name: 'Martello' });
      }

      // Destroy chest visuals
      if (this._chestGfx) this._chestGfx.destroy();
      if (this._chestLabel) this._chestLabel.destroy();

      // Show collection text
      var cx = CHEST_X * TILE_SIZE + TILE_SIZE / 2;
      var cy = CHEST_Y * TILE_SIZE - 8;
      var msg = this.add.text(cx, cy, 'MARTELLO!', {
        fontFamily: 'QSci',
        fontSize: '8px',
        color: '#cacc84',
      }).setOrigin(0.5).setDepth(DEPTH_UI);

      this.tweens.add({
        targets: msg,
        alpha: 0,
        y: cy - 10,
        duration: 1500,
        ease: 'Power2',
        onComplete: function () { msg.destroy(); },
      });

      if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
        SoundManager.playSfx('sfxPickup');
      }
    }
  };

  // ── Input ────────────────────────────────────────────────────────────────

  /**
   * Handle player movement (WASD / arrow keys, grid-snapping, 120ms cooldown)
   * and bomb placement (X key).
   *
   * @param {number} delta - Frame delta in ms.
   * @private
   */
  AttrezzotecaScene.prototype._handleInput = function (delta) {
    if (!this.player) return;

    this._moveTimer += delta;
    this._bombCooldown += delta;

    // Movement
    if (this._moveTimer >= MOVE_COOLDOWN) {
      this._moveTimer = 0;

      var dir = null;
      if (this.cursors.up.isDown || this.wasd.up.isDown) {
        dir = { x: 0, y: -1 };
      } else if (this.cursors.down.isDown || this.wasd.down.isDown) {
        dir = { x: 0, y: 1 };
      } else if (this.cursors.left.isDown || this.wasd.left.isDown) {
        dir = { x: -1, y: 0 };
      } else if (this.cursors.right.isDown || this.wasd.right.isDown) {
        dir = { x: 1, y: 0 };
      }

      if (dir) {
        // Block movement onto bombs
        var tx = this.player.x + dir.x;
        var ty = this.player.y + dir.y;
        var blocked = false;
        for (var i = 0; i < this._bombs.length; i++) {
          if (this._bombs[i].x === tx && this._bombs[i].y === ty) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          this.player.move(dir);
        }
      }
    }

    // Bomb placement (X key, with cooldown)
    if (this.xKey.isDown && this._bombCooldown >= BOMB_PLACE_COOLDOWN) {
      this._bombCooldown = 0;
      this._placeBomb();
    }
  };

  // ── Exports ──────────────────────────────────────────────────────────────

  window.AttrezzotecaScene = AttrezzotecaScene;
})();

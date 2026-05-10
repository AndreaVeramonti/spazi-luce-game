/**
 * Spazi Luce — Orto Scene (Pokémon-like Garden)
 * ===============================================
 * Top-down garden where player plants Seeds of Ideas in flowerbeds,
 * grows new Ideas by walking, and catches wild Ideas with timing mini-puzzle.
 *
 * Mechanics:
 *   - Collect Seeds scattered on the ground
 *   - Plant Seeds in 3 flowerbeds (SPACE to interact)
 *   - Walk 50 steps to grow a planted Seed into a random Idea
 *   - 5-6 wild Ideas roam the garden; approach and press SPACE to attempt capture
 *   - Capture mini-puzzle: stop an oscillating marker in the sweet zone
 *   - NPC Giardiniere gives first Seed + RACCOGLITORE tool on first talk
 *
 * Exposed as window.OrtoScene — no module system (IIFE pattern).
 *
 * @file
 */
(function () {
  'use strict';

  // ── Constants ─────────────────────────────────────────────────────────────

  /** Map width in tiles. */
  var MAP_W = 20;
  /** Map height in tiles. */
  var MAP_H = 15;
  /** Player spawn x (from HubScene portal entryPoint {x:12,y:2}). */
  var SPAWN_X = 12;
  /** Player spawn y. */
  var SPAWN_Y = 2;
  /** Return portal position x. */
  var PORTAL_BACK_X = 1;
  /** Return portal position y. */
  var PORTAL_BACK_Y = 12;
  /** NPC Giardiniere position x. */
  var NPC_X = 10;
  /** NPC Giardiniere position y. */
  var NPC_Y = 7;

  /** The 3 flowerbed positions (aiuole). */
  var FLOWERBEDS = [
    { x: 4,  y: 6 },
    { x: 10, y: 6 },
    { x: 16, y: 6 },
  ];

  /** Seed pickup spawn positions. */
  var SEED_SPAWNS = [
    { x: 3,  y: 3 },
    { x: 17, y: 3 },
    { x: 7,  y: 11 },
    { x: 13, y: 11 },
    { x: 10, y: 13 },
  ];

  /** Wild idea spawn positions. */
  var WILD_SPAWNS = [
    { x: 6,  y: 2 },
    { x: 14, y: 8 },
    { x: 2,  y: 8 },
    { x: 18, y: 2 },
    { x: 8,  y: 13 },
    { x: 16, y: 13 },
  ];

  /** Definitions for wild ideas roaming the garden. */
  var WILD_IDEA_DEFS = [
    { id: 'goccia_sorgente', glyph: 'G', color: '#66c1bf' },
    { id: 'grano_antico',    glyph: 'A', color: '#cacc84' },
    { id: 'soffio_vitale',   glyph: 'S', color: '#f6f5ee' },
    { id: 'bagliore_alba',   glyph: 'B', color: '#f6b1a6' },
    { id: 'ombra_silenzio',  glyph: 'O', color: '#302d2e' },
    { id: 'scintilla',       glyph: 'C', color: '#e63323' },
  ];

  /** Idea IDs that can be grown from seeds (subset of IDEA_TYPES). */
  var GROWABLE_IDS = [
    'goccia_sorgente',
    'grano_antico',
    'soffio_vitale',
    'bagliore_alba',
    'ombra_silenzio',
    'scintilla',
  ];

  var DEPTH_TILE = 0;
  var DEPTH_SEED_GLOW = 1;
  var DEPTH_SEED_PICKUP = 2;
  var DEPTH_PORTAL = 3;
  var DEPTH_FLOWERBED = 4;
  var DEPTH_SEED_PLANTED = 5;
  var DEPTH_NPC = 8;
  var DEPTH_NPC_LABEL = 9;
  var DEPTH_WILD = 7;
  var DEPTH_PLAYER = 10;
  var DEPTH_UI = 20;
  var DEPTH_CATCH_OVERLAY = 25;
  var DEPTH_CATCH_UI = 26;

  /** Steps the player must walk for a planted seed to grow. */
  var STEPS_TO_GROW = 50;
  /** Maximum number of seeds the player can carry at once. */
  var MAX_SEEDS = 5;
  /** Movement interval for wild ideas in ms. */
  var WILD_MOVE_INTERVAL = 1500;
  /** Catch-bar marker speed in pixels per frame. */
  var CATCH_BAR_SPEED = 4;
  /** Total catch-bar width in pixels. */
  var CATCH_BAR_W = 120;
  /** Sweet-zone width in pixels. */
  var CATCH_ZONE_W = 28;
  /** Marker width in pixels. */
  var CATCH_MARKER_W = 8;
  /** Y position of the catch bar on screen (720px canvas). */
  var CATCH_BAR_Y = 380;

  // Boss constants — Radice Antica
  var BOSS_ORTO_X = 10;
  var BOSS_ORTO_Y = 10;
  var BOSS_ORTO_MAX_HP = 25;
  var BOSS_ORTO_ATK_P1 = 4;
  var BOSS_ORTO_ATK_P2 = 6;
  var PHASE2_ORTO = 0.50;
  var VINE_TILES = [
    { x: 8, y: 9 }, { x: 9, y: 9 },
    { x: 11, y: 9 }, { x: 12, y: 9 },
    { x: 8, y: 11 }, { x: 9, y: 11 },
    { x: 11, y: 11 }, { x: 12, y: 11 },
  ];

  var STATE_ORTO = {
    EXPLORE: 'explore',
    BOSS: 'boss',
    DONE: 'done',
  };

  // Tile colours
  var COL_WALL = 0x3a5e31;
  var COL_FLOOR = 0x4a6741;
  var COL_FLOWERBED = 0xf6b1a6;
  var COL_PORTAL = 0x66c1bf;

  // ── Constructor ───────────────────────────────────────────────────────────

  /**
   * Create the OrtoScene.
   * Phaser.Scene with key 'OrtoScene'.
   * @constructor
   */
  function OrtoScene() {
    Phaser.Scene.call(this, { key: 'OrtoScene' });
  }

  OrtoScene.prototype = Object.create(Phaser.Scene.prototype);
  OrtoScene.prototype.constructor = OrtoScene;

  // ── create ────────────────────────────────────────────────────────────────

  /**
   * Phaser create lifecycle hook.
   * Initialises tilemap, player, flowerbeds, NPC, seeds, wild ideas, input,
   * and music.
   *
   * @param {object} [data] - Scene data (entryPoint, _fadeIn).
   */
  OrtoScene.prototype.create = function (data) {
    var self = this;

    if (data && data._fadeIn) {
      CameraManager.fadeInFromTransition(this);
    }

    this.mapW = MAP_W;
    this.mapH = MAP_H;

    // Generate garden tilemap (room template + hedge rows)
    this.tileMap = generateTileMap(MAP_W, MAP_H, SPACES.ORTO);
    this._prepareMap();

    // Systems
    this.cameraMgr = new CameraManager(this);

    // Player at spawn or entry point
    var sx = (data && data.entryPoint && data.entryPoint.x) || SPAWN_X;
    var sy = (data && data.entryPoint && data.entryPoint.y) || SPAWN_Y;
    this.player = new Player(this, sx, sy);

    // State
    this._moveTimer = 0;
    this._walkCounter = 0;
    this._seedsCarried = 0;
    this._plantedSeeds = [];       // { bedIdx, stepPlanted, grown, ideaId }
    this._bedSprites = [];
    this._createFlowerbeds();
    this._stateOrto = STATE_ORTO.EXPLORE;
    this._bossOrtoPhase = 1;
    this._combatOrto = null;
    this._enemyTurnStartedOrto = false;
    this._enemyTurnTimerOrto = 0;
    this._actionLockOrto = false;
    this._playerCombatDataOrto = null;
    this._victoryProcessedOrto = false;
    this._defeatedOrto = false;
    this._bossOrtoDefeated = false;
    this._vineGfx = [];
    this._vineTimer = 0;
    this._vinePos = 0;

    // Input keys
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = {
      up:    this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      down:  this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      left:  this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      right: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
    };
    this.spaceKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.zKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Z);

    // Create scene objects
    this._tileGfx = this.add.graphics();
    this._scatterSeeds();
    this._createNPC();
    this._createWildIdeas();
    this._createPortalVisual();
    this._renderTilemap();

    this.cameraMgr.followPlayer(this.player, MAP_W, MAP_H);

    // Music
    if (typeof SoundManager !== 'undefined' && SoundManager.playMusic) {
      SoundManager.playMusic('musicOrto');
    }

    this.events.on('shutdown', function () {
      if (typeof SoundManager !== 'undefined' && SoundManager.stopMusic) {
        SoundManager.stopMusic();
      }
    });
  };

  // ── Map Preparation ───────────────────────────────────────────────────────

  /**
   * Prepare the tilemap: stamp portal tile and clear spawn zone.
   * @private
   */
  OrtoScene.prototype._prepareMap = function () {
    // Stamp portal tile at back exit
    var portalIdx = PORTAL_BACK_Y * MAP_W + PORTAL_BACK_X;
    if (typeof TILE_TYPES !== 'undefined') {
      this.tileMap[portalIdx] = TILE_TYPES.PORTAL;
    }

    // Clear spawn zone (3x3 area around spawn point)
    for (var dy = -1; dy <= 1; dy++) {
      for (var dx = -1; dx <= 1; dx++) {
        var sx = SPAWN_X + dx;
        var sy = SPAWN_Y + dy;
        if (sx >= 0 && sx < MAP_W && sy >= 0 && sy < MAP_H) {
          var idx = sy * MAP_W + sx;
          if (typeof TILE_TYPES !== 'undefined' && this.tileMap[idx] === TILE_TYPES.WALL) {
            this.tileMap[idx] = TILE_TYPES.FLOOR;
          }
        }
      }
    }
  };

  // ── Tilemap Rendering ─────────────────────────────────────────────────────

  /**
   * Render the tilemap to screen using Phaser Graphics.
   * Each tile type gets a colored rectangle.
   * @private
   */
  OrtoScene.prototype._renderTilemap = function () {
    var gfx = this._tileGfx;
    gfx.clear();
    var map = this.tileMap;
    var w = this.mapW;
    var h = this.mapH;
    var s = TILE_SIZE;

    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var tile = map[y * w + x];
        var px = x * s;
        var py = y * s;

        if (tile === 1) { // WALL
          gfx.fillStyle(COL_WALL, 1);
          gfx.fillRect(px, py, s, s);
        } else if (tile === 0 || tile === 2 || tile === 3) { // FLOOR / EMPTY / PORTAL
          gfx.fillStyle(COL_FLOOR, 1);
          gfx.fillRect(px, py, s, s);
        }
      }
    }
    gfx.setDepth(DEPTH_TILE);
  };

  // ── Portal Visual ─────────────────────────────────────────────────────────

  /**
   * Create a visible portal marker at the return portal position.
   * @private
   */
  OrtoScene.prototype._createPortalVisual = function () {
    var px = PORTAL_BACK_X * TILE_SIZE;
    var py = PORTAL_BACK_Y * TILE_SIZE;

    var portalGfx = this.add.graphics();
    portalGfx.fillStyle(COL_PORTAL, 0.6);
    portalGfx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
    portalGfx.lineStyle(1, 0xffffff, 0.3);
    portalGfx.strokeRect(px, py, TILE_SIZE, TILE_SIZE);
    portalGfx.setDepth(DEPTH_PORTAL);

    var label = this.add.text(px + TILE_SIZE / 2, py + TILE_SIZE / 2,
      '\u2190', {
        fontFamily: 'QSciIcon', fontSize: '10px', color: '#ffffff',
      }).setOrigin(0.5).setDepth(DEPTH_PORTAL + 1);

    this._portalObjects = { gfx: portalGfx, label: label };
  };

  // ── Flowerbeds ────────────────────────────────────────────────────────────

  /**
   * Create flowerbed visuals and data structures.
   * Initialises _bedSprites with graphics and text for each of the 3 beds.
   * @private
   */
  OrtoScene.prototype._createFlowerbeds = function () {
    this._bedSprites = [];
    for (var i = 0; i < FLOWERBEDS.length; i++) {
      var bed = FLOWERBEDS[i];
      var cx = bed.x * TILE_SIZE + TILE_SIZE / 2;

      var gfx = this.add.graphics();
      gfx.fillStyle(COL_FLOWERBED, 1);
      gfx.fillRect(bed.x * TILE_SIZE + 1, bed.y * TILE_SIZE + 1,
                   TILE_SIZE - 2, TILE_SIZE - 2);
      gfx.lineStyle(1, 0x302d2e, 0.3);
      gfx.strokeRect(bed.x * TILE_SIZE + 1, bed.y * TILE_SIZE + 1,
                     TILE_SIZE - 2, TILE_SIZE - 2);
      gfx.setDepth(DEPTH_FLOWERBED);

      var plantedText = this.add.text(cx, bed.y * TILE_SIZE + TILE_SIZE / 2,
        '', {
          fontFamily: 'QSciIcon', fontSize: '12px', color: '#cacc84',
        }).setOrigin(0.5).setDepth(DEPTH_SEED_PLANTED).setVisible(false);

      this._bedSprites.push({
        gfx: gfx,
        plantedText: plantedText,
      });
    }
  };

  // ── NPC (Giardiniere) ─────────────────────────────────────────────────────

  /**
   * Create the Giardiniere NPC at center of the map.
   * Glyph 'G', with name label and interaction zone indicator.
   * @private
   */
  OrtoScene.prototype._createNPC = function () {
    var cx = NPC_X * TILE_SIZE + TILE_SIZE / 2;
    var cy = NPC_Y * TILE_SIZE + TILE_SIZE / 2;

    this._npcSprite = this.add.text(cx, cy, 'G', {
      fontFamily: 'QSciIcon',
      fontSize: TILE_SIZE + 'px',
      color: '#cacc84',
    }).setOrigin(0.5).setDepth(DEPTH_NPC);

    this._npcLabel = this.add.text(cx, cy - TILE_SIZE - 2, 'Giardiniere', {
      fontFamily: 'QSci', fontSize: '7px', color: '#cacc84',
    }).setOrigin(0.5).setDepth(DEPTH_NPC_LABEL);

    // Subtle interaction zone indicator
    var zoneGfx = this.add.graphics();
    zoneGfx.lineStyle(1, 0xcacc84, 0.2);
    zoneGfx.strokeCircle(cx, cy, TILE_SIZE * 1.8);
    zoneGfx.setDepth(DEPTH_NPC - 1);
  };

  // ── Seeds ─────────────────────────────────────────────────────────────────

  /**
   * Scatter seed pickups around the garden map.
   * Each seed is a small glyph with a subtle glow.
   * @private
   */
  OrtoScene.prototype._scatterSeeds = function () {
    this._seedPickups = [];

    for (var i = 0; i < SEED_SPAWNS.length; i++) {
      var sp = SEED_SPAWNS[i];
      var cx = sp.x * TILE_SIZE + TILE_SIZE / 2;
      var cy = sp.y * TILE_SIZE + TILE_SIZE / 2;

      // Glow
      var glow = this.add.graphics();
      glow.fillStyle(0xf6b1a6, 0.15);
      glow.fillCircle(cx, cy, 6);
      glow.setDepth(DEPTH_SEED_GLOW);

      // Seed glyph (bullet operator)
      var sprite = this.add.text(cx, cy, '\u2219', {
        fontFamily: 'QSciIcon',
        fontSize: '10px',
        color: '#f6b1a6',
      }).setOrigin(0.5).setDepth(DEPTH_SEED_PICKUP);

      this._seedPickups.push({
        x: sp.x,
        y: sp.y,
        sprite: sprite,
        glow: glow,
        collected: false,
      });
    }

    this._updateSeedUI();
  };

  /**
   * Update the HUD text showing how many seeds the player carries.
   * @private
   */
  OrtoScene.prototype._updateSeedUI = function () {
    if (!this._seedCountText) {
      this._seedCountText = this.add.text(5, 5, '', {
        fontFamily: 'QSci', fontSize: '8px', color: '#f6f5ee',
      }).setDepth(DEPTH_UI);
    }
    this._seedCountText.setText('Semi: ' + this._seedsCarried + '/' + MAX_SEEDS);
  };

  /**
   * Auto-pickup a seed when the player walks over it.
   * @param {number} x - Player tile x.
   * @param {number} y - Player tile y.
   * @returns {boolean} True if a seed was collected.
   * @private
   */
  OrtoScene.prototype._collectSeed = function (x, y) {
    if (this._seedsCarried >= MAX_SEEDS) return false;

    for (var i = 0; i < this._seedPickups.length; i++) {
      var s = this._seedPickups[i];
      if (!s.collected && s.x === x && s.y === y) {
        s.collected = true;
        s.sprite.setVisible(false);
        s.glow.setVisible(false);
        this._seedsCarried++;
        this._updateSeedUI();

        if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
          SoundManager.playSfx('sfxStep');
        }
        return true;
      }
    }
    return false;
  };

  // ── Planting ──────────────────────────────────────────────────────────────

  /**
   * Plant a carried seed at the specified flowerbed.
   * Checks that the player has seeds and the bed is not already occupied.
   *
   * @param {number} bedIndex - Index into FLOWERBEDS.
   * @returns {boolean} True if the seed was planted.
   * @private
   */
  OrtoScene.prototype._plantAtBed = function (bedIndex) {
    if (this._seedsCarried <= 0) return false;

    // Check if bed already has an un-grown seed
    for (var i = 0; i < this._plantedSeeds.length; i++) {
      if (this._plantedSeeds[i].bedIdx === bedIndex &&
          !this._plantedSeeds[i].grown) {
        return false;
      }
    }

    var bed = FLOWERBEDS[bedIndex];
    var bedSprite = this._bedSprites[bedIndex];

    this._seedsCarried--;
    this._updateSeedUI();

    this._plantedSeeds.push({
      bedIdx: bedIndex,
      stepPlanted: this._walkCounter,
      grown: false,
      ideaId: null,
    });

    // Show seed dot visual on flowerbed
    bedSprite.plantedText.setText('\u2219');
    bedSprite.plantedText.setColor('#cacc84');
    bedSprite.plantedText.setVisible(true);

    if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
      SoundManager.playSfx('sfxStep');
    }

    return true;
  };

  // ── Growth ────────────────────────────────────────────────────────────────

  /**
   * Check all planted seeds: any that have been in the ground for
   * STEPS_TO_GROW or more steps mature into a random Idea.
   * @private
   */
  OrtoScene.prototype._checkGrowth = function () {
    for (var i = 0; i < this._plantedSeeds.length; i++) {
      var p = this._plantedSeeds[i];
      if (p.grown) continue;

      if (this._walkCounter - p.stepPlanted >= STEPS_TO_GROW) {
        p.grown = true;
        this._growIdea(p);
      }
    }
  };

  /**
   * Convert a planted seed into a matured Idea.
   * Picks a random uncollected Idea from GROWABLE_IDS, adds it to the
   * IdeaCollection, and updates the flowerbed visual.
   *
   * @param {object} plantedSeed - Entry from this._plantedSeeds.
   * @private
   */
  OrtoScene.prototype._growIdea = function (plantedSeed) {
    var bedIndex = plantedSeed.bedIdx;
    var bedSprite = this._bedSprites[bedIndex];

    // Determine which ideas the player does NOT yet have
    var uncollected = [];
    for (var i = 0; i < GROWABLE_IDS.length; i++) {
      var id = GROWABLE_IDS[i];
      var hasIt = false;
      if (typeof IdeaCollection !== 'undefined' && window._ideaInstance) {
        hasIt = window._ideaInstance.hasIdea(id);
      }
      if (!hasIt) {
        uncollected.push(id);
      }
    }

    // Pick from uncollected if any, otherwise any growable
    var pool = uncollected.length > 0 ? uncollected : GROWABLE_IDS;
    var chosenId = pool[Math.floor(Math.random() * pool.length)];
    plantedSeed.ideaId = chosenId;

    // Add to IdeaCollection
    if (typeof IdeaCollection !== 'undefined' && window._ideaInstance) {
      window._ideaInstance.addIdea(chosenId);
    } else if (typeof IdeaCollection !== 'undefined') {
      // Fallback: try direct addIdea
      try { IdeaCollection.addIdea(chosenId); } catch (e) {}
    }

    // Look up the glyph for the matured idea
    var glyph = '?';
    var color = '#cacc84';
    for (var j = 0; j < WILD_IDEA_DEFS.length; j++) {
      if (WILD_IDEA_DEFS[j].id === chosenId) {
        glyph = WILD_IDEA_DEFS[j].glyph;
        color = WILD_IDEA_DEFS[j].color;
        break;
      }
    }

    // Update flowerbed visual to show the idea glyph
    var bed = FLOWERBEDS[bedIndex];
    var cx = bed.x * TILE_SIZE + TILE_SIZE / 2;
    bedSprite.plantedText.setText(glyph);
    bedSprite.plantedText.setColor(color);
    bedSprite.plantedText.setPosition(cx, bed.y * TILE_SIZE + TILE_SIZE / 2);

    if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
      SoundManager.playSfx('sfxStep');
    }
  };

  // ── Wild Ideas ────────────────────────────────────────────────────────────

  /**
   * Spawn 5-6 wild ideas at predefined positions around the garden.
   * Each uses a QSciIcon glyph and roams randomly.
   * @private
   */
  OrtoScene.prototype._createWildIdeas = function () {
    this._wildIdeas = [];
    var count = 5 + Math.floor(Math.random() * 2); // 5-6

    for (var i = 0; i < count; i++) {
      var def = WILD_IDEA_DEFS[i % WILD_IDEA_DEFS.length];
      var spawn = WILD_SPAWNS[i % WILD_SPAWNS.length];
      var cx = spawn.x * TILE_SIZE + TILE_SIZE / 2;
      var cy = spawn.y * TILE_SIZE + TILE_SIZE / 2;

      var sprite = this.add.text(cx, cy, def.glyph, {
        fontFamily: 'QSciIcon',
        fontSize: TILE_SIZE + 'px',
        color: def.color,
      }).setOrigin(0.5).setDepth(DEPTH_WILD);

      this._wildIdeas.push({
        x: spawn.x,
        y: spawn.y,
        glyph: def.glyph,
        id: def.id,
        sprite: sprite,
        moveTimer: Math.random() * WILD_MOVE_INTERVAL,
        caught: false,
        color: def.color,
      });
    }
  };

  /**
   * Update wild idea movement AI.
   * Each wild idea moves every WILD_MOVE_INTERVAL ms in a random
   * cardinal direction, only onto walkable tiles.
   *
   * @param {number} delta - Frame delta in ms.
   * @private
   */
  OrtoScene.prototype._updateWildIdeas = function (delta) {
    // Pause movement during capture puzzle
    if (this._catchPuzzle) return;

    for (var i = 0; i < this._wildIdeas.length; i++) {
      var w = this._wildIdeas[i];
      if (w.caught) continue;

      w.moveTimer += delta;
      if (w.moveTimer >= WILD_MOVE_INTERVAL) {
        w.moveTimer = 0;

        // Choose a random direction
        var dirs = [
          DIRECTIONS.UP, DIRECTIONS.DOWN,
          DIRECTIONS.LEFT, DIRECTIONS.RIGHT,
        ];
        var dir = dirs[Math.floor(Math.random() * dirs.length)];

        var nx = w.x + dir.x;
        var ny = w.y + dir.y;

        // Bounds + walkability check
        if (nx >= 0 && nx < this.mapW && ny >= 0 && ny < this.mapH) {
          var idx = ny * this.mapW + nx;
          var tile = this.tileMap[idx];
          if (tile !== TILE_TYPES.WALL && tile !== TILE_TYPES.FRAGILE_WALL) {
            w.x = nx;
            w.y = ny;
            w.sprite.setPosition(
              nx * TILE_SIZE + TILE_SIZE / 2,
              ny * TILE_SIZE + TILE_SIZE / 2
            );
          }
        }
      }
    }
  };

  // ── Input Handling ────────────────────────────────────────────────────────

  /**
   * Process keyboard input each frame.
   * Movement (WASD / arrows) with cooldown, seed pickup, and SPACE interactions.
   *
   * @param {number} delta - Frame delta in ms.
   * @private
   */
  OrtoScene.prototype._handleInput = function (delta) {
    if (!this.player || this._transitioning) return;

    // Block movement input during dialogue or catch puzzle
    if (this._dialogueActive || this._catchPuzzle) return;

    this._moveTimer += delta;
    if (this._moveTimer < 120) return;
    this._moveTimer = 0;

    var dx = 0;
    var dy = 0;

    if (this.cursors.left.isDown || this.wasd.left.isDown) {
      dx = -1;
    } else if (this.cursors.right.isDown || this.wasd.right.isDown) {
      dx = 1;
    } else if (this.cursors.up.isDown || this.wasd.up.isDown) {
      dy = -1;
    } else if (this.cursors.down.isDown || this.wasd.down.isDown) {
      dy = 1;
    }

    if (dx !== 0 || dy !== 0) {
      var dir = { x: dx, y: dy };
      var moved = this.player.move(dir);
      if (moved) {
        this._walkCounter++;
        this._checkSeedPickup();
      }
      return;
    }

    // SPACE key for interactions
    if (Phaser.Input.Keyboard.JustDown(this.spaceKey)) {
      this._handleInteraction();
    }
  };

  /**
   * Check if player is standing on a seed and auto-collect it.
   * @private
   */
  OrtoScene.prototype._checkSeedPickup = function () {
    var px = this.player.x;
    var py = this.player.y;

    for (var i = 0; i < this._seedPickups.length; i++) {
      var s = this._seedPickups[i];
      if (!s.collected && s.x === px && s.y === py) {
        this._collectSeed(px, py);
        return;
      }
    }
  };

  /**
   * Handle SPACE key interaction: NPC → flowerbed → wild idea.
   * Checks adjacency for each target type in priority order.
   * @private
   */
  OrtoScene.prototype._handleInteraction = function () {
    var px = this.player.x;
    var py = this.player.y;

    // 1) NPC interaction (adjacent)
    if (Math.abs(px - NPC_X) <= 1 && Math.abs(py - NPC_Y) <= 1) {
      this._interactWithNPC();
      return;
    }

    // 2) Flowerbed interaction (adjacent)
    for (var i = 0; i < FLOWERBEDS.length; i++) {
      var bed = FLOWERBEDS[i];
      if (Math.abs(px - bed.x) <= 1 && Math.abs(py - bed.y) <= 1) {
        this._interactWithFlowerbed(i);
        return;
      }
    }

    // 3) Wild idea interaction (adjacent)
    for (var j = 0; j < this._wildIdeas.length; j++) {
      var w = this._wildIdeas[j];
      if (w.caught) continue;
      if (Math.abs(px - w.x) <= 1 && Math.abs(py - w.y) <= 1) {
        this._startCatchPuzzle(w);
        return;
      }
    }
  };

  // ── NPC Dialogue ──────────────────────────────────────────────────────────

  /**
   * Start dialogue with the Giardiniere NPC.
   * First interaction gives RACCOGLITORE tool + 1 free seed.
   * Subsequent interactions show encouragement.
   * @private
   */
  OrtoScene.prototype._interactWithNPC = function () {
    var self = this;
    this._dialogueActive = true;

    if (!this._npcInteracted) {
      // First encounter: introduction + rewards
      var lines = [
        {
          speaker: 'Giardiniere',
          text: 'Benvenuto nell\'ORTO DEI PENSIERI!',
        },
        {
          speaker: 'Giardiniere',
          text: 'Qui puoi coltivare IDEE nuove dai Semi del Pensiero.',
        },
        {
          speaker: 'Giardiniere',
          text: 'Tieni un RACCOGLITORE per raccogliere i semi dalle piante.',
        },
        {
          speaker: 'Giardiniere',
          text: 'E anche un SEME per iniziare. Piantalo in una AIUOLA e cammina per l\'orto per farlo germogliare!',
        },
        {
          speaker: 'Giardiniere',
          text: 'Vedi quelle IDEE SELVATICHE? Avvicinati e premi SPAZIO per catturarle con un minigioco di tempismo!',
        },
      ];

      this.dialogue.show(lines, null, function () {
        self._dialogueActive = false;
        self._addRaccoglitore();
        self._seedsCarried++;
        self._updateSeedUI();
        self._npcInteracted = true;
      });
    } else {
      // Subsequent encounters
      var lines = [
        {
          speaker: 'Giardiniere',
          text: 'Continua a coltivare le tue IDEE!',
        },
        {
          speaker: 'Giardiniere',
          text: 'Cammina per l\'orto per far crescere i semi piantati.',
        },
        {
          speaker: 'Giardiniere',
          text: 'Cattura le IDEE SELVATICHE quando sei pronto.',
        },
      ];

      this.dialogue.show(lines, null, function () {
        self._dialogueActive = false;
      });
    }
  };

  /**
   * Add the RACCOGLITORE tool to the player's inventory.
   * Falls back to scene state if Inventory is unavailable.
   * @private
   */
  OrtoScene.prototype._addRaccoglitore = function () {
    this._hasRaccoglitore = true;

    // Try global Inventory
    if (typeof Inventory !== 'undefined' && window.gameInventory) {
      window.gameInventory.addTool({
        id: 'raccoglitore',
        name: 'Raccoglitore',
      });
      return;
    }

    // Try adding via player tools array directly
    if (this.player && this.player.tools) {
      for (var i = 0; i < this.player.tools.length; i++) {
        if (this.player.tools[i] &&
            this.player.tools[i].id === 'raccoglitore') {
          return; // Already has it
        }
      }
      this.player.tools.push({ id: 'raccoglitore', name: 'Raccoglitore' });
    }
  };

  // ── Flowerbed Interaction ─────────────────────────────────────────────────

  /**
   * Interact with a flowerbed: plant seed or check growth progress.
   *
   * @param {number} bedIndex - Index into FLOWERBEDS.
   * @private
   */
  OrtoScene.prototype._interactWithFlowerbed = function (bedIndex) {
    var self = this;

    // Check if this bed has a fully grown idea
    for (var i = 0; i < this._plantedSeeds.length; i++) {
      var p = this._plantedSeeds[i];
      if (p.bedIdx === bedIndex && p.grown) {
        // Idea already grown
        this._dialogueActive = true;
        this.dialogue.show([
          {
            speaker: 'Giardiniere',
            text: 'Questa idea \u00E8 cresciuta! \u00C8 nella tua collezione.',
          },
        ], null, function () {
          self._dialogueActive = false;
        });
        return;
      }
    }

    // Check if bed has an un-grown seed
    for (var j = 0; j < this._plantedSeeds.length; j++) {
      var p2 = this._plantedSeeds[j];
      if (p2.bedIdx === bedIndex && !p2.grown) {
        var stepsSoFar = this._walkCounter - p2.stepPlanted;
        var remaining = STEPS_TO_GROW - Math.min(stepsSoFar, STEPS_TO_GROW);
        this._dialogueActive = true;
        this.dialogue.show([
          {
            speaker: 'Giardiniere',
            text: 'Il seme sta crescendo! Ancora ' + remaining + ' passi.',
          },
        ], null, function () {
          self._dialogueActive = false;
        });
        return;
      }
    }

    // Empty bed — try to plant
    if (this._seedsCarried > 0) {
      this._plantAtBed(bedIndex);
    } else {
      this._dialogueActive = true;
      this.dialogue.show([
        {
          speaker: 'Giardiniere',
          text: 'Non hai semi. Cercane in giro o parla con me per averne uno.',
        },
      ], null, function () {
        self._dialogueActive = false;
      });
    }
  };

  // ── Catch Puzzle (Timing Mini-game) ──────────────────────────────────────

  /**
   * Start the timing-based capture puzzle for a wild idea.
   * A bar oscillates left-right; press SPACE when the marker is in the
   * sweet zone (centre) to catch the idea.
   *
   * @param {object} wildIdea - Wild idea descriptor from this._wildIdeas.
   * @private
   */
  OrtoScene.prototype._startCatchPuzzle = function (wildIdea) {
    this._catchPuzzle = {
      wild: wildIdea,
      markerX: 0,
      direction: 1,
      completed: false,
      success: false,
    };

    // Semi-transparent overlay
    this._catchOverlay = this.add.graphics();
    this._catchOverlay.fillStyle(0x000000, 0.6);
    this._catchOverlay.fillRect(0, 0, 960, 720);
    this._catchOverlay.setDepth(DEPTH_CATCH_OVERLAY);

    // Catch UI graphics
    this._catchGfx = this.add.graphics();
    this._catchGfx.setDepth(DEPTH_CATCH_UI);

    // Instructions
    this._catchText = this.add.text(480, CATCH_BAR_Y - 30,
      'Premi SPAZIO per catturare!', {
        fontFamily: 'QSci', fontSize: '10px', color: '#f6f5ee',
      }).setOrigin(0.5).setDepth(DEPTH_CATCH_UI + 1);

    // Wild idea name
    var wildName = wildIdea.id || 'Idea Selvatica';
    this._catchNameText = this.add.text(480, CATCH_BAR_Y - 50,
      wildName, {
        fontFamily: 'QSci', fontSize: '9px', color: '#cacc84',
      }).setOrigin(0.5).setDepth(DEPTH_CATCH_UI + 1);

    // Dim the wild idea during capture
    wildIdea.sprite.setAlpha(0.3);
  };

  /**
   * Update the catch puzzle each frame: move the marker and draw the UI.
   * @param {number} delta - Frame delta in ms (unused, frame-based movement).
   * @private
   */
  OrtoScene.prototype._updateCatchPuzzle = function (delta) {
    if (!this._catchPuzzle || this._catchPuzzle.completed) return;

    var c = this._catchPuzzle;
    var barX = (960 - CATCH_BAR_W) / 2;
    var barY = CATCH_BAR_Y;
    var halfBar = CATCH_BAR_W / 2;
    var halfMarker = CATCH_MARKER_W / 2;
    var limit = halfBar - halfMarker;

    // Move marker (bounce)
    c.markerX += CATCH_BAR_SPEED * c.direction;
    if (c.markerX >= limit) {
      c.markerX = limit;
      c.direction = -1;
    } else if (c.markerX <= -limit) {
      c.markerX = -limit;
      c.direction = 1;
    }

    // Sweet zone boundaries in screen space
    var barCenterX = barX + halfBar;
    var zoneLeft = barCenterX - CATCH_ZONE_W / 2;
    var zoneRight = barCenterX + CATCH_ZONE_W / 2;

    // Draw catch UI
    var gfx = this._catchGfx;
    gfx.clear();

    // Bar background (dark)
    gfx.fillStyle(0x302d2e, 1);
    gfx.fillRect(barX, barY, CATCH_BAR_W, 16);

    // Sweet zone (green centre)
    gfx.fillStyle(0x4a6741, 1);
    gfx.fillRect(zoneLeft, barY, CATCH_ZONE_W, 16);

    // Border
    gfx.lineStyle(1, 0xf6f5ee, 0.5);
    gfx.strokeRect(barX, barY, CATCH_BAR_W, 16);

    // Marker (pink)
    var markerScreenX = barCenterX + c.markerX - halfMarker;
    gfx.fillStyle(0xf6b1a6, 1);
    gfx.fillRect(markerScreenX, barY - 2, CATCH_MARKER_W, 20);

    // Check for SPACE press to attempt capture
    if (Phaser.Input.Keyboard.JustDown(this.spaceKey)) {
      var markerCenterX = barCenterX + c.markerX;
      c.success = (markerCenterX >= zoneLeft && markerCenterX <= zoneRight);
      c.completed = true;
      this._completeCatch();
    }
  };

  /**
   * Finalise the catch puzzle: show success/failure feedback.
   * @private
   */
  OrtoScene.prototype._completeCatch = function () {
    var self = this;
    var c = this._catchPuzzle;
    var wild = c.wild;

    // Clean up catch UI
    if (this._catchText) {
      this._catchText.destroy();
      this._catchText = null;
    }
    if (this._catchNameText) {
      this._catchNameText.destroy();
      this._catchNameText = null;
    }
    if (this._catchGfx) {
      this._catchGfx.destroy();
      this._catchGfx = null;
    }
    if (this._catchOverlay) {
      this._catchOverlay.destroy();
      this._catchOverlay = null;
    }

    if (c.success) {
      // Capture succeeded
      wild.caught = true;
      wild.sprite.setVisible(false);

      // Add to IdeaCollection
      if (typeof IdeaCollection !== 'undefined' && window._ideaInstance) {
        window._ideaInstance.addIdea(wild.id);
      } else if (typeof IdeaCollection !== 'undefined') {
        try { IdeaCollection.addIdea(wild.id); } catch (e) {}
      }

      // Feedback dialogue
      this._dialogueActive = true;
      this.dialogue.show([
        {
          speaker: 'Giardiniere',
          text: 'Idea catturata! \u00C8 stata aggiunta alla tua collezione!',
        },
      ], null, function () {
        self._dialogueActive = false;
      });

      if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
        SoundManager.playSfx('sfxStep');
      }
    } else {
      // Capture failed — restore wild idea
      wild.sprite.setAlpha(1);

      this._dialogueActive = true;
      this.dialogue.show([
        {
          speaker: 'Giardiniere',
          text: 'Mancato! Riprova quando sei pronto.',
        },
      ], null, function () {
        self._dialogueActive = false;
      });
    }

    this._catchPuzzle = null;
  };

  // ── Export ────────────────────────────────────────────────────────────────

  // ═══════════════════════════════════════════════════════════════════════════
  //  Update & Input Loop
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Phaser update lifecycle hook — runs every frame.
   * Handles input, wild ideas, catch puzzle, boss proximity, and portal.
   *
   * @param {number} time  - Game time in ms.
   * @param {number} delta - Frame delta in ms.
   */
  OrtoScene.prototype.update = function (time, delta) {
    if (this._catchPuzzle) {
      this._updateCatchPuzzle(delta);
      return;
    }

    if (this._stateOrto === STATE_ORTO.BOSS) {
      this._handleOrtoBossCombat(time, delta);
      return;
    }

    this._handleInput(delta);
    this._updateWildIdeas(delta);
    this._checkOrtoBossTrigger();
    this._checkPortalBack();
    this._checkChestCollect();
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Portal — Return to Hub
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Check whether the player is standing on the return portal.
   * @private
   */
  OrtoScene.prototype._checkPortalBack = function () {
    if (!this.player || !this.tileMap || this._transitioning) return;
    var idx = this.player.y * this.mapW + this.player.x;
    if (idx < 0 || idx >= this.tileMap.length) return;
    if (this.tileMap[idx] === TILE_TYPES.PORTAL) {
      this._transitioning = true;
      this.cameraMgr.transitionTo('HubScene', {
        entryPoint: { x: 3, y: 10 },
        _fadeIn: true,
      });
    }
  };

  /**
   * Generic portal check — hook for future portal interactions.
   * Delegates to _checkPortalBack.
   * @private
   */
  OrtoScene.prototype._checkPortal = function () {
    this._checkPortalBack();
  };

  /**
   * Trigger the Radice Antica boss fight directly.
   * Sets state to BOSS and starts combat sequence.
   * @private
   */
  OrtoScene.prototype._triggerBoss = function () {
    if (this._stateOrto === STATE_ORTO.BOSS || this._bossOrtoDefeated) return;
    this._startOrtoBossFight();
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Boss — Radice Antica (CombatEngine)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Check if the player approaches the boss area (after RACCOGLITORE).
   * @private
   */
  OrtoScene.prototype._checkOrtoBossTrigger = function () {
    if (this._bossOrtoDefeated) return;
    if (this._stateOrto !== STATE_ORTO.EXPLORE) return;
    if (!this._hasRaccoglitore) return;
    if (!this.player) return;

    // Check proximity to boss area
    var dx = Math.abs(this.player.x - BOSS_ORTO_X);
    var dy = Math.abs(this.player.y - BOSS_ORTO_Y);
    if (dx <= 2 && dy <= 2) {
      this._startOrtoBossFight();
    }
  };

  /**
   * Start the Radice Antica boss fight.
   * @private
   */
  OrtoScene.prototype._startOrtoBossFight = function () {
    this._stateOrto = STATE_ORTO.BOSS;
    this._bossOrtoPhase = 1;

    // Lock player movement
    this._moveTimer = 99999;

    // Show boss awakening vines
    this._createVineVisuals();

    // Show combat UI and start combat
    this._showOrtoCombatUI();
    this._initiateOrtoCombat();
    this._showOrtoCombatMessage('Radice Antica: Le radici ti avvolgono!', 3000);
  };

  /**
   * Create vine visual barriers around the boss arena.
   * 4 vines that block 2 tiles each and shift position.
   * @private
   */
  OrtoScene.prototype._createVineVisuals = function () {
    this._vineGfx = [];
    var self = this;

    VINE_TILES.forEach(function (pos) {
      var gfx = self.add.graphics();
      gfx.fillStyle(0x3a5e31, 1);
      gfx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
      gfx.lineStyle(1, 0x4a6741, 0.5);
      gfx.strokeRect(0, 0, TILE_SIZE, TILE_SIZE);
      gfx.setDepth(DEPTH_TILE + 1);
      gfx.setPosition(pos.x * TILE_SIZE, pos.y * TILE_SIZE);
      self._vineGfx.push(gfx);

      // Block tiles
      var idx = pos.y * self.mapW + pos.x;
      self.tileMap[idx] = TILE_TYPES.WALL;
    });

    this._vineTimer = 0;
    this._vinePos = 0;
  };

  /**
   * Initialize the CombatEngine for the Orto boss.
   * @private
   */
  OrtoScene.prototype._initiateOrtoCombat = function () {
    var combatPlayer = {
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      tools: this.player.tools || [],
      ideas: this.player.ideas || [],
      items: { Pozione: 2, SuperPozione: 1, BombaAttrezzo: 1 },
    };

    var bossEnemy = {
      name: 'Radice Antica',
      maxHp: BOSS_ORTO_MAX_HP,
      hp: BOSS_ORTO_MAX_HP,
      atk: BOSS_ORTO_ATK_P1,
    };

    var self = this;
    this._combatOrto = new CombatEngine(combatPlayer, [bossEnemy], {
      onVictory: function () { self._onOrtoVictory(); },
      onDefeat: function () { self._onOrtoDefeat(); },
    });

    this._playerCombatDataOrto = combatPlayer;
    this._bossOrtoPhase = 1;
    this._enemyTurnStartedOrto = false;
    this._enemyTurnTimerOrto = 0;
    this._actionLockOrto = false;
  };

  /**
   * Handle boss combat update loop.
   * @param {number} time
   * @param {number} delta
   * @private
   */
  OrtoScene.prototype._handleOrtoBossCombat = function (time, delta) {
    if (!this._combatOrto || !this._combatOrto.active) return;

    this._checkOrtoPhaseTransition();

    switch (this._combatOrto.phase) {
      case 'player_turn':
        this._handleOrtoPlayerAction(time, delta);
        break;
      case 'enemy_turn':
        if (!this._enemyTurnStartedOrto) {
          this._enemyTurnStartedOrto = true;
          this._hideOrtoCombatActions();
          this._showOrtoCombatMessage('Spore! Schiva! (WASD)', 1500);
          this._combatOrto.startEnemyTurn();
          this._enemyTurnTimerOrto = 0;
        } else {
          this._updateOrtoEnemyDodge(time, delta);
        }
        break;
      case 'victory':
        if (!this._victoryProcessedOrto) {
          this._combatOrto.active = false;
          this._onOrtoVictory();
        }
        break;
      case 'defeat':
        if (!this._defeatedOrto) {
          this._combatOrto.active = false;
          this._onOrtoDefeat();
        }
        break;
    }
  };

  /**
   * Check phase transition for Radice Antica (50% HP).
   * @private
   */
  OrtoScene.prototype._checkOrtoPhaseTransition = function () {
    if (!this._combatOrto || !this._combatOrto.enemies || this._combatOrto.enemies.length === 0) return;
    var boss = this._combatOrto.enemies[0];
    if (!boss) return;
    var ratio = boss.hp / boss.maxHp;

    if (ratio <= PHASE2_ORTO && this._bossOrtoPhase < 2) {
      this._bossOrtoPhase = 2;
      boss.atk = BOSS_ORTO_ATK_P2;
      this._showOrtoCombatMessage('FASE 2: Attacco radice! Danno aumentato!', 2500);
      this._updateOrtoBossHpBar();
    }
  };

  /**
   * Handle player action during Orto boss fight.
   * Z/SPACE to attack, DOWN to defend.
   * @param {number} time
   * @param {number} delta
   * @private
   */
  OrtoScene.prototype._handleOrtoPlayerAction = function (time, delta) {
    if (this._actionLockOrto) return;

    if (Phaser.Input.Keyboard.JustDown(this.spaceKey) ||
        Phaser.Input.Keyboard.JustDown(this.zKey)) {
      this._actionLockOrto = true;
      this._showOrtoCombatMessage('Attacco!', 500);

      // Check if player has fire-element ideas for 1.5x damage
      var hasFire = false;
      if (this.player && this.player.ideas) {
        for (var i = 0; i < this.player.ideas.length; i++) {
          if (this.player.ideas[i].element === 'fuoco') {
            hasFire = true;
            break;
          }
        }
      }

      var result = this._combatOrto.doAttack(0);
      if (result) {
        if (hasFire && result.damage) {
          result.damage = Math.round(result.damage * 1.5);
          this._showOrtoCombatMessage('Fuoco! Danno x1.5: ' + result.damage, 2000);
        } else {
          this._showOrtoCombatMessage(result.message || 'Colpisci la Radice!', 2000);
        }
        this._updateOrtoBossHpBar();
      }

      this._actionLockOrto = false;
      this._enemyTurnStartedOrto = false;
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(this.cursors.down) ||
        Phaser.Input.Keyboard.JustDown(this.wasd.down)) {
      this._actionLockOrto = true;
      var result = this._combatOrto.doDefend();
      if (result) {
        this._showOrtoCombatMessage('Difesa attivata!', 1500);
      }
      this._actionLockOrto = false;
      this._enemyTurnStartedOrto = false;
    }
  };

  /**
   * Update enemy turn dodge phase for Orto boss.
   * @param {number} time
   * @param {number} delta
   * @private
   */
  OrtoScene.prototype._updateOrtoEnemyDodge = function (time, delta) {
    this._enemyTurnTimerOrto += delta;

    if (this.cursors.left.isDown || this.wasd.left.isDown) {
      this._combatOrto.updateDodge(-1, 0);
    }
    if (this.cursors.right.isDown || this.wasd.right.isDown) {
      this._combatOrto.updateDodge(1, 0);
    }
    if (this.cursors.up.isDown || this.wasd.up.isDown) {
      this._combatOrto.updateDodge(0, -1);
    }
    if (this.cursors.down.isDown || this.wasd.down.isDown) {
      this._combatOrto.updateDodge(0, 1);
    }

    if (this._enemyTurnTimerOrto >= 1500) {
      var result = this._combatOrto.resolveDodge();
      if (result) {
        this._showOrtoCombatMessage(result.message || 'Subisci ' + result.damage + ' danni!', 2000);
      }

      if (this._playerCombatDataOrto) {
        this.player.hp = this._playerCombatDataOrto.hp;
      }

      if (this._combatOrto.phase === 'defeat') {
        this._combatOrto.active = false;
        this._onOrtoDefeat();
        return;
      }

      this._enemyTurnStartedOrto = false;
      this._showOrtoCombatActions();
      this._showOrtoCombatMessage('SPAZIO=ATTACCA | GI=DIFENDI', 2000);
    }
  };

  // ── Combat UI ──────────────────────────────────────────────────────────

  OrtoScene.prototype._showOrtoCombatUI = function () {
    this._combatMsgOrto = this.add.text(480, 16, '', {
      fontFamily: 'QSci',
      fontSize: '8px',
      color: '#cacc84',
      align: 'center',
    }).setOrigin(0.5, 0).setDepth(DEPTH_UI);

    this._actionBarBgOrto = this.add.rectangle(480, 700, 960, 40, 0x302d2e, 0.85)
      .setOrigin(0.5).setDepth(DEPTH_UI);
    this._actionTextOrto = this.add.text(480, 700, '', {
      fontFamily: 'QSci',
      fontSize: '9px',
      color: '#f6f5ee',
      align: 'center',
    }).setOrigin(0.5).setDepth(DEPTH_UI + 1);

    var barW = 200;
    var barH = 6;
    var barX = 480 - barW / 2;
    var barY = 36;

    this._bossHpBarBgOrto = this.add.rectangle(barX, barY, barW, barH, 0x302d2e)
      .setOrigin(0, 0.5).setDepth(DEPTH_UI);
    this._bossHpBarOrto = this.add.rectangle(barX, barY, barW, barH, 0x4a6741)
      .setOrigin(0, 0.5).setDepth(DEPTH_UI);
    this._bossHpBarMaxWOrto = barW;

    this._bossNameTextOrto = this.add.text(480, 24, 'RADICE ANTICA', {
      fontFamily: 'QSci',
      fontSize: '7px',
      color: '#cacc84',
    }).setOrigin(0.5).setDepth(DEPTH_UI);

    this._showOrtoCombatActions();
  };

  OrtoScene.prototype._showOrtoCombatActions = function () {
    this._actionTextOrto.setText('SPAZIO: ATTACCA | GI: DIFENDI');
    this._actionTextOrto.setVisible(true);
    this._actionBarBgOrto.setVisible(true);
  };

  OrtoScene.prototype._hideOrtoCombatActions = function () {
    this._actionTextOrto.setVisible(false);
    this._actionBarBgOrto.setVisible(false);
  };

  OrtoScene.prototype._showOrtoCombatMessage = function (msg, duration) {
    duration = duration || 2000;
    this._combatMsgOrto.setText(msg);
    this._combatMsgOrto.setVisible(true);
    if (this._combatMsgTimerOrto) this._combatMsgTimerOrto.remove();
    var self = this;
    this._combatMsgTimerOrto = this.time.delayedCall(duration, function () {
      self._combatMsgOrto.setVisible(false);
    });
  };

  OrtoScene.prototype._hideOrtoCombatUI = function () {
    this._hideOrtoCombatActions();
    if (this._combatMsgOrto) this._combatMsgOrto.setVisible(false);
    if (this._combatMsgTimerOrto) this._combatMsgTimerOrto.remove();
    if (this._bossHpBarBgOrto) this._bossHpBarBgOrto.destroy();
    if (this._bossHpBarOrto) this._bossHpBarOrto.destroy();
    if (this._bossNameTextOrto) this._bossNameTextOrto.destroy();
  };

  OrtoScene.prototype._updateOrtoBossHpBar = function () {
    if (!this._combatOrto || !this._combatOrto.enemies || this._combatOrto.enemies.length === 0) return;
    var boss = this._combatOrto.enemies[0];
    if (!boss || !this._bossHpBarOrto) return;
    var ratio = Math.max(0, boss.hp / boss.maxHp);
    this._bossHpBarOrto.setSize(Math.max(0, this._bossHpBarMaxWOrto * ratio), 6);
  };

  /**
   * Handle Orto boss victory — award MEDAGLIA if not already obtained.
   * @private
   */
  OrtoScene.prototype._onOrtoVictory = function () {
    if (this._victoryProcessedOrto) return;
    this._victoryProcessedOrto = true;

    this._hideOrtoCombatUI();

    // Remove vine barriers
    for (var i = 0; i < this._vineGfx.length; i++) {
      if (this._vineGfx[i]) this._vineGfx[i].destroy();
      var pos = VINE_TILES[i];
      if (pos) {
        var idx = pos.y * this.mapW + pos.x;
        this.tileMap[idx] = TILE_TYPES.FLOOR;
      }
    }
    this._vineGfx = [];

    if (this._playerCombatDataOrto) {
      this.player.hp = this._playerCombatDataOrto.hp;
    }

    this._bossOrtoDefeated = true;
    this._stateOrto = STATE_ORTO.DONE;

    // Mark space + boss
    if (typeof GameStateManager !== 'undefined' && GameStateManager.completeSpace) {
      GameStateManager.completeSpace(SPACES.ORTO);
    }
    if (typeof GameStateManager !== 'undefined' && GameStateManager.setBossDefeated) {
      GameStateManager.setBossDefeated(SPACES.ORTO);
    }

    // Show victory message
    var cx = this.player.x * TILE_SIZE + TILE_SIZE / 2;
    var cy = this.player.y * TILE_SIZE - 8;
    var msg = this.add.text(cx, cy, 'RADICE SCONFITTA!', {
      fontFamily: 'QSci',
      fontSize: '9px',
      color: '#cacc84',
    }).setOrigin(0.5).setDepth(DEPTH_UI);

    this.tweens.add({
      targets: msg,
      alpha: 0,
      y: cy - 12,
      duration: 2000,
      ease: 'Power2',
      onComplete: function () { msg.destroy(); },
    });

    if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
      SoundManager.playSfx('sfxPickup');
    }
  };

  /**
   * Handle player defeat — transition back to hub.
   * @private
   */
  OrtoScene.prototype._onOrtoDefeat = function () {
    if (this._defeatedOrto) return;
    this._defeatedOrto = true;

    this._hideOrtoCombatUI();
    this._showOrtoCombatMessage('Sconfitto...', 2000);

    // Restore vine tiles
    for (var i = 0; i < this._vineGfx.length; i++) {
      if (this._vineGfx[i]) this._vineGfx[i].destroy();
      var pos = VINE_TILES[i];
      if (pos) {
        var idx = pos.y * this.mapW + pos.x;
        this.tileMap[idx] = TILE_TYPES.FLOOR;
      }
    }
    this._vineGfx = [];

    var self = this;
    this.time.delayedCall(2500, function () {
      if (!self._transitioning) {
        self._transitioning = true;
        self.cameraMgr.transitionTo('HubScene', {
          entryPoint: { x: 10, y: 15 },
        });
      }
    });
  };

  window.OrtoScene = OrtoScene;
})();

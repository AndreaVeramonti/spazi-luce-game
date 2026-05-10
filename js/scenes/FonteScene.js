/**
 * Spazi Luce — Fonte Scene (Puzzle Platform, Side-Scroll)
 * =======================================================
 * Pipe-rotation puzzles with gravity, jumping, platforms,
 * drop enemies, and 3 progressive puzzle rooms.
 * Side-scrolling camera follows the player horizontally.
 *
 * Exposed as window.FonteScene — no module system (IIFE pattern).
 *
 * @file
 */
(function () {
  'use strict';

  // ── Constants ─────────────────────────────────────────────────────────────

  /** Map width in tiles. */
  var MAP_W = 30;
  /** Map height in tiles. */
  var MAP_H = 18;
  /** Player spawn x. */
  var SPAWN_X = 2;
  /** Player spawn y. */
  var SPAWN_Y = 15;
  /** Return portal position x. */
  var PORTAL_BACK_X = 2;
  /** Return portal position y. */
  var PORTAL_BACK_Y = 15;

  // Room boundaries (column ranges)
  var ROOM1_END = 9;
  var ROOM2_START = 10;
  var ROOM2_END = 19;
  var ROOM3_START = 20;
  var ROOM3_END = 28;

  // Depth layers
  var DEPTH_TILE = 0;
  var DEPTH_PIPE = 3;
  var DEPTH_WATER_FLOW = 4;
  var DEPTH_ENEMY = 6;
  var DEPTH_PLATFORM = 7;
  var DEPTH_PLAYER = 10;
  var DEPTH_CHEST = 10;
  var DEPTH_DOOR = 5;
  var DEPTH_PORTAL = 3;
  var DEPTH_UI = 20;

  // Movement / gravity
  var MOVE_COOLDOWN = 130;
  var FALL_INTERVAL = 90;
  var JUMP_TICKS = 3;
  var JUMP_INTERVAL = 55;
  var GRAVITY_ACCEL = 0.15;
  var MAX_FALL_SPEED = 4;

  // Enemy
  var ENEMY_GLYPH = 'W';
  var ENEMY_HP = 1;
  var ENEMY_DAMAGE = 1;
  var ENEMY_DAMAGE_COOLDOWN = 800;
  var ENEMY_AMP = 2;
  var ENEMY_PERIOD = 2000;

  // Pipe system
  var PIPE_BITMASKS = [
    5,  // 0: NS  (N|S) vertical
    10, // 1: EW  (E|W) horizontal
    3,  // 2: NE  (N|E) L-shape
    9,  // 3: NW  (N|W) L-shape
    6,  // 4: SE  (S|E) L-shape
    12, // 5: SW  (S|W) L-shape
  ];
  var PIPE_ROTATE_CW = [
    1, // NS → EW
    0, // EW → NS
    4, // NE → SE
    5, // NW → SW
    3, // SE → NW
    2, // SW → NE
  ];
  var PIPE_GLYPHS = [
    0x2502, // NS: │
    0x2500, // EW: ─
    0x2514, // NE: └
    0x2518, // NW: ┘
    0x250C, // SE: ┌
    0x2510, // SW: ┐
  ];

  // Boss constants — Spirito dell'Acqua
  var BOSS_ARENA_X = ROOM3_END - 2;
  var BOSS_ARENA_Y = 10;
  var BOSS_MAX_HP = 28;
  var BOSS_ATK_P1 = 5;
  var BOSS_ATK_P2 = 7;
  var PHASE2_THRESHOLD_SPIRIT = 0.50;
  var PLATFORM_SWITCH_MS = 2000;
  var BOSS_PLATFORM_POSITIONS = [
    { x: ROOM3_END - 3, y: 10 },
    { x: ROOM3_END - 1, y: 10 },
    { x: ROOM3_END - 2, y: 8 },
    { x: ROOM3_END - 2, y: 12 },
  ];

  var STATE_FONTE = {
    EXPLORE: 'explore',
    BOSS: 'boss',
    DONE: 'done',
  };

  // Colors
  var COL_SKY = 0x66c1bf;
  var COL_PLATFORM = 0xcacc84;
  var COL_WALL = 0x302d2e;
  var COL_PIPE_BG = 0xf6f5ee;
  var COL_WATER = 0x66c1bf;
  var COL_FLOW = 0x4a6741;
  var COL_PORTAL = 0xcacc84;
  var COL_CHEST_BG = 0xf6b1a6;
  var COL_DOOR = 0x4a6741;
  var COL_ENEMY = '#e63323';

  // ── Constructor ───────────────────────────────────────────────────────────

  /**
   * Create the FonteScene.
   * Phaser.Scene with key 'FonteScene'.
   * @constructor
   */
  function FonteScene() {
    Phaser.Scene.call(this, { key: 'FonteScene' });
  }

  FonteScene.prototype = Object.create(Phaser.Scene.prototype);
  FonteScene.prototype.constructor = FonteScene;

  // ── create ────────────────────────────────────────────────────────────────

  /**
   * Phaser create lifecycle hook.
   * Initialises tilemap, player, pipes, enemies, input, gravity, and music.
   *
   * @param {object} [data] - Scene data (entryPoint, _fadeIn).
   */
  FonteScene.prototype.create = function (data) {
    var self = this;

    if (data && data._fadeIn) {
      CameraManager.fadeInFromTransition(this);
    }

    this.mapW = MAP_W;
    this.mapH = MAP_H;

    // State (initialised before _buildLevel which populates _pipeOrientations)
    this._moveTimer = 0;
    this._onGround = false;
    this._inAir = false;
    this._fallTimer = 0;
    this._fallSpeed = 0;
    this._jumpTicks = 0;
    this._jumpTimer = 0;
    this._enemies = [];
    this._enemyDamageTimer = 0;
    this._pipeOrientations = {};
    this._roomSolved = [false, false, false];
    this._doors = [];
    this._chestSpawned = false;
    this._chestCollected = false;
    this._transitioning = false;
    this._pipeInteractCooldown = 0;
    this._waterFlowTiles = [];
    this._waterFlowGfx = null;
    this._movingPlatforms = [];
    this._state = STATE_FONTE.EXPLORE;
    this._bossPhase = 1;
    this._combat = null;
    this._enemyTurnStarted = false;
    this._enemyTurnTimer = 0;
    this._actionLock = false;
    this._playerCombatData = null;
    this._victoryProcessed = false;
    this._defeated = false;
    this._bossDefeated = false;
    this._bossAwakened = false;
    this._platformTimer = 0;
    this._platformVisible = true;
    this._platformGfxBoss = [];

    // Generate base tilemap
    this.tileMap = generateTileMap(MAP_W, MAP_H, SPACES.FONTE);
    this._buildLevel();

    // Systems
    this.cameraMgr = new CameraManager(this);

    // Player at spawn or entry point
    var sx = (data && data.entryPoint && data.entryPoint.x) || SPAWN_X;
    var sy = (data && data.entryPoint && data.entryPoint.y) || SPAWN_Y;
    this.player = new Player(this, sx, sy);

    // Tilemap graphics
    this._tileGfx = this.add.graphics();
    this._renderTilemap();
    this._createPortalVisual();
    this._createDoors();
    this._createPipeVisuals();
    this._createEnemies();
    this._createMovingPlatforms();

    this.cameraMgr.followPlayer(this.player, MAP_W, MAP_H);

    // Input
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = {
      up:    this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      down:  this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      left:  this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      right: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
    };
    this.spaceKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.eKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E);

    // Music
    if (typeof SoundManager !== 'undefined' && SoundManager.playMusic) {
      SoundManager.playMusic('musicFonte');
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
   * Handles input, gravity, pipe interaction, enemies, water flow, and doors.
   *
   * @param {number} time  - Game time in ms.
   * @param {number} delta - Frame delta in ms.
   */
  FonteScene.prototype.update = function (time, delta) {
    if (this._state === STATE_FONTE.BOSS) {
      this._handleBossCombat(time, delta);
      this._updateBossPlatforms(time, delta);
      return;
    }

    this._handleInput(delta);
    this._updateGravity(delta);
    this._updateEnemies(time, delta);
    this._updateMovingPlatforms(time, delta);
    this._updatePipeVisuals();
    this._checkRoom3BossTrigger();
    this._checkPortalBack();
    this._checkChestCollect();
  };

  // ── Level Building ────────────────────────────────────────────────────────

  /**
   * Build a hand-crafted puzzle level on top of the generated tilemap.
   * Creates 3 rooms with platforms, pipes, and room dividers.
   * @private
   */
  FonteScene.prototype._buildLevel = function () {
    var map = this.tileMap;
    var w = this.mapW;
    var h = this.mapH;

    // Clear interior — everything becomes EMPTY (air) initially
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var idx = y * w + x;
        // Keep border walls
        if (x === 0 || x === w - 1 || y === 0 || y === h - 1) {
          map[idx] = TILE_TYPES.WALL;
        } else {
          map[idx] = TILE_TYPES.EMPTY;
        }
      }
    }

    // ── Room dividers ──
    for (var dy = 1; dy < h - 1; dy++) {
      map[dy * w + ROOM1_END] = TILE_TYPES.WALL;
      map[dy * w + ROOM2_END] = TILE_TYPES.WALL;
    }

    // Door gaps — walkable path between rooms
    map[15 * w + ROOM1_END] = TILE_TYPES.EMPTY;
    map[15 * w + ROOM2_END] = TILE_TYPES.EMPTY;

    // ── Room 1: Simple vertical pipe chain ──
    // Ground at y=15
    for (var x = 1; x < ROOM1_END; x++) {
      map[15 * w + x] = TILE_TYPES.FLOOR;
      map[16 * w + x] = TILE_TYPES.FLOOR;
    }
    // Platforms for reaching pipes
    for (var x = 4; x <= 6; x++) { map[12 * w + x] = TILE_TYPES.FLOOR; }
    for (var x = 3; x <= 6; x++) { map[9 * w + x] = TILE_TYPES.FLOOR; }
    for (var x = 4; x <= 6; x++) { map[6 * w + x] = TILE_TYPES.FLOOR; }
    for (var x = 3; x <= 5; x++) { map[3 * w + x] = TILE_TYPES.FLOOR; }

    // Pipe chain: source (5,2) to target (5,13) in room 1
    // All NS pipes form a vertical chain. Some start as wrong orientation
    // to create the puzzle (player rotates them to NS).
    this._addPipe(5, 2, 0); // NS source
    this._addPipe(5, 3, 0); // NS
    this._addPipe(5, 4, 0); // NS
    this._addPipe(5, 5, 0); // NS
    this._addPipe(5, 6, 1); // EW — wrong! needs rotation
    this._addPipe(5, 7, 0); // NS
    this._addPipe(5, 8, 0); // NS
    this._addPipe(5, 9, 1); // EW — wrong!
    this._addPipe(5, 10, 0); // NS
    this._addPipe(5, 11, 0); // NS
    this._addPipe(5, 12, 0); // NS
    this._addPipe(5, 13, 0); // NS target

    // Place FLOOR under pipe tiles
    for (var y = 2; y <= 13; y++) {
      map[y * w + 5] = TILE_TYPES.FLOOR;
    }

    // ── Room 2: L-shaped pipe path ──
    for (var x = ROOM2_START; x < ROOM2_END; x++) {
      map[15 * w + x] = TILE_TYPES.FLOOR;
      map[16 * w + x] = TILE_TYPES.FLOOR;
    }
    // Platforms
    for (var x = ROOM2_START + 1; x <= ROOM2_START + 4; x++) { map[12 * w + x] = TILE_TYPES.FLOOR; }
    for (var x = ROOM2_START + 2; x <= ROOM2_START + 6; x++) { map[9 * w + x] = TILE_TYPES.FLOOR; }
    for (var x = ROOM2_START + 1; x <= ROOM2_START + 5; x++) { map[6 * w + x] = TILE_TYPES.FLOOR; }
    for (var x = ROOM2_START + 3; x <= ROOM2_START + 6; x++) { map[3 * w + x] = TILE_TYPES.FLOOR; }

    // L-shaped path: NE source → vertical → EW → vertical target
    this._addPipe(ROOM2_START + 2, 2, 2); // NE source
    this._addPipe(ROOM2_START + 2, 3, 0); // NS
    this._addPipe(ROOM2_START + 2, 4, 0); // NS
    this._addPipe(ROOM2_START + 2, 5, 0); // NS
    this._addPipe(ROOM2_START + 2, 6, 5); // SW turn right
    this._addPipe(ROOM2_START + 3, 6, 1); // EW
    this._addPipe(ROOM2_START + 4, 6, 1); // EW
    this._addPipe(ROOM2_START + 5, 6, 4); // SE turn down
    this._addPipe(ROOM2_START + 5, 7, 0); // NS
    this._addPipe(ROOM2_START + 5, 8, 0); // NS
    this._addPipe(ROOM2_START + 5, 9, 5); // SW turn right
    this._addPipe(ROOM2_START + 6, 9, 1); // EW
    this._addPipe(ROOM2_START + 7, 9, 4); // SE turn down
    this._addPipe(ROOM2_START + 7, 10, 0); // NS
    this._addPipe(ROOM2_START + 7, 11, 0); // NS
    this._addPipe(ROOM2_START + 7, 12, 0); // NS
    this._addPipe(ROOM2_START + 7, 13, 0); // NS target

    // Floor under room 2 pipes
    for (var y = 2; y <= 13; y++) {
      map[y * w + (ROOM2_START + 2)] = TILE_TYPES.FLOOR;
      map[y * w + (ROOM2_START + 5)] = TILE_TYPES.FLOOR;
      map[y * w + (ROOM2_START + 7)] = TILE_TYPES.FLOOR;
    }
    map[6 * w + (ROOM2_START + 3)] = TILE_TYPES.FLOOR;
    map[6 * w + (ROOM2_START + 4)] = TILE_TYPES.FLOOR;
    map[9 * w + (ROOM2_START + 6)] = TILE_TYPES.FLOOR;

    // ── Room 3: Pipes + enemies ──
    for (var x = ROOM3_START; x < ROOM3_END; x++) {
      map[15 * w + x] = TILE_TYPES.FLOOR;
      map[16 * w + x] = TILE_TYPES.FLOOR;
    }
    // Platforms
    for (var x = ROOM3_START + 1; x <= ROOM3_START + 5; x++) { map[12 * w + x] = TILE_TYPES.FLOOR; }
    for (var x = ROOM3_START + 2; x <= ROOM3_START + 5; x++) { map[9 * w + x] = TILE_TYPES.FLOOR; }
    for (var x = ROOM3_START + 3; x <= ROOM3_START + 7; x++) { map[6 * w + x] = TILE_TYPES.FLOOR; }
    for (var x = ROOM3_START + 2; x <= ROOM3_START + 5; x++) { map[3 * w + x] = TILE_TYPES.FLOOR; }

    // Winding pipe path
    this._addPipe(ROOM3_START + 3, 2, 3); // NW source
    this._addPipe(ROOM3_START + 3, 3, 0); // NS
    this._addPipe(ROOM3_START + 3, 4, 2); // NE turn right
    this._addPipe(ROOM3_START + 4, 4, 1); // EW
    this._addPipe(ROOM3_START + 5, 4, 1); // EW
    this._addPipe(ROOM3_START + 6, 4, 3); // NW turn left
    this._addPipe(ROOM3_START + 6, 5, 0); // NS
    this._addPipe(ROOM3_START + 6, 6, 4); // SE turn right
    this._addPipe(ROOM3_START + 7, 6, 1); // EW
    this._addPipe(ROOM3_START + 7, 7, 4); // SE turn down
    this._addPipe(ROOM3_START + 7, 8, 0); // NS
    this._addPipe(ROOM3_START + 7, 9, 0); // NS
    this._addPipe(ROOM3_START + 7, 10, 0); // NS
    this._addPipe(ROOM3_START + 7, 11, 0); // NS
    this._addPipe(ROOM3_START + 7, 12, 0); // NS
    this._addPipe(ROOM3_START + 7, 13, 0); // NS target

    // Floor under room 3 pipes
    for (var y = 2; y <= 13; y++) {
      map[y * w + (ROOM3_START + 3)] = TILE_TYPES.FLOOR;
      map[y * w + (ROOM3_START + 6)] = TILE_TYPES.FLOOR;
      map[y * w + (ROOM3_START + 7)] = TILE_TYPES.FLOOR;
    }
    map[4 * w + (ROOM3_START + 4)] = TILE_TYPES.FLOOR;
    map[4 * w + (ROOM3_START + 5)] = TILE_TYPES.FLOOR;
    map[6 * w + (ROOM3_START + 7)] = TILE_TYPES.FLOOR;

    // Portal back at spawn position
    map[PORTAL_BACK_Y * w + PORTAL_BACK_X] = TILE_TYPES.PORTAL;
  };

  /**
   * Add a pipe at the given position with the given orientation.
   * @param {number} x - Grid x.
   * @param {number} y - Grid y.
   * @param {number} orientation - Pipe orientation index (0-5).
   * @private
   */
  FonteScene.prototype._addPipe = function (x, y, orientation) {
    this._pipeOrientations[x + ',' + y] = orientation;
  };

  // ── Tilemap Rendering ────────────────────────────────────────────────────

  /**
   * Render the full tilemap via Phaser Graphics.
   * @private
   */
  FonteScene.prototype._renderTilemap = function () {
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
          gfx.fillStyle(COL_WALL, 1);
          gfx.fillRect(px, py, s, s);
          gfx.fillStyle(0x4a6741, 0.4);
          gfx.fillRect(px, py, s, 1);
          gfx.fillRect(px, py, 1, s);
        } else if (type === TILE_TYPES.FLOOR) {
          gfx.fillStyle(COL_PLATFORM, 1);
          gfx.fillRect(px, py, s, s);
          gfx.fillStyle(0xd6d88f, 0.6);
          gfx.fillRect(px, py, s, 1);
          gfx.fillRect(px, py, 1, s);
        } else if (type === TILE_TYPES.WATER) {
          gfx.fillStyle(COL_WATER, 1);
          gfx.fillRect(px, py, s, s);
          gfx.fillStyle(0xffffff, 0.15);
          gfx.fillRect(px + 1, py + 4, 3, 1);
          gfx.fillRect(px + 8, py + 9, 3, 1);
        } else {
          // EMPTY / air — sky background
          gfx.fillStyle(COL_SKY, 1);
          gfx.fillRect(px, py, s, s);
        }
      }
    }

    gfx.setDepth(DEPTH_TILE);
  };

  // ── Pipe Visuals ─────────────────────────────────────────────────────────

  /**
   * Create visual pipe sprites over pipe positions.
   * @private
   */
  FonteScene.prototype._createPipeVisuals = function () {
    this._pipeSprites = {};
    var s = TILE_SIZE;

    for (var key in this._pipeOrientations) {
      if (!this._pipeOrientations.hasOwnProperty(key)) continue;
      var parts = key.split(',');
      var x = parseInt(parts[0], 10);
      var y = parseInt(parts[1], 10);
      var orient = this._pipeOrientations[key];
      var cx = x * s + s / 2;
      var cy = y * s + s / 2;

      var gfx = this.add.graphics();
      this._drawPipeTile(gfx, 0, 0, orient);
      gfx.setPosition(cx - s / 2, cy - s / 2);
      gfx.setDepth(DEPTH_PIPE);
      this._pipeSprites[key] = gfx;
    }
  };

  /**
   * Draw a single pipe tile to a graphics context.
   * @param {Phaser.GameObjects.Graphics} gfx - Graphics target.
   * @param {number} ox - Local x offset.
   * @param {number} oy - Local y offset.
   * @param {number} orient - Pipe orientation (0-5).
   * @private
   */
  FonteScene.prototype._drawPipeTile = function (gfx, ox, oy, orient) {
    var s = TILE_SIZE;
    var mid = s / 2;
    var thick = 4;
    var halfThick = thick / 2;
    var bitmask = PIPE_BITMASKS[orient];

    // Background circle
    gfx.fillStyle(COL_PIPE_BG, 1);
    gfx.fillCircle(ox + mid, oy + mid, mid - 1);

    // Draw connections based on bitmask
    gfx.fillStyle(COL_WALL, 1);
    if (bitmask & 1) { // NORTH
      gfx.fillRect(ox + mid - halfThick, oy, thick, mid + halfThick);
    }
    if (bitmask & 2) { // EAST
      gfx.fillRect(ox + mid, oy + mid - halfThick, mid + 1, thick);
    }
    if (bitmask & 4) { // SOUTH
      gfx.fillRect(ox + mid - halfThick, oy + mid, thick, mid + 1);
    }
    if (bitmask & 8) { // WEST
      gfx.fillRect(ox, oy + mid - halfThick, mid + 1, thick);
    }

    // Center hub circle
    gfx.fillStyle(COL_WALL, 1);
    gfx.fillCircle(ox + mid, oy + mid, halfThick);
  };

  /**
   * Update pipe visuals (water flow highlights).
   * @private
   */
  FonteScene.prototype._updatePipeVisuals = function () {
    // Calculate water flow for each room
    for (var r = 0; r < 3; r++) {
      var solved = this._checkRoomSolved(r);
      if (solved !== this._roomSolved[r]) {
        this._roomSolved[r] = solved;
        this._updateDoors();
      }
    }

    // Water flow visual is drawn on demand
    this._drawWaterFlow();
  };

  /**
   * Draw water flow highlighting on the pipe chain.
   * @private
   */
  FonteScene.prototype._drawWaterFlow = function () {
    if (this._waterFlowGfx) {
      this._waterFlowGfx.clear();
    } else {
      this._waterFlowGfx = this.add.graphics().setDepth(DEPTH_WATER_FLOW);
    }

    var flowTiles = this._calculateWaterFlow(1, 0); // Room 1
    var hasFlow1 = flowTiles.length > 0;
    flowTiles = this._calculateWaterFlow(2, 1); // Room 2
    var hasFlow2 = flowTiles.length > 0;
    flowTiles = this._calculateWaterFlow(3, 2); // Room 3
    var hasFlow3 = flowTiles.length > 0;

    // Draw flow lines on solved room
    var gfx = this._waterFlowGfx;
    var s = TILE_SIZE;
    var seen = {};

    // Try each room's flow starting from the highest unsolved
    for (var r = 0; r < 3; r++) {
      var roomId = r;
      flowTiles = this._calculateWaterFlow(roomId + 1, roomId);
      if (this._roomSolved[roomId]) {
        for (var i = 0; i < flowTiles.length; i++) {
          var key = flowTiles[i];
          if (seen[key]) continue;
          seen[key] = true;
          var parts = key.split(',');
          var fx = parseInt(parts[0], 10);
          var fy = parseInt(parts[1], 10);
          gfx.fillStyle(COL_FLOW, 0.6);
          gfx.fillCircle(fx * s + s / 2, fy * s + s / 2, 3);
        }
      }
    }
  };

  // ── Pipe System ─────────────────────────────────────────────────────────

  /**
   * Rotate the pipe at the given position 90° clockwise.
   * @param {number} x - Grid x.
   * @param {number} y - Grid y.
   * @private
   */
  FonteScene.prototype._rotatePipe = function (x, y) {
    var key = x + ',' + y;
    if (!this._pipeOrientations.hasOwnProperty(key)) return;

    var orient = this._pipeOrientations[key];
    this._pipeOrientations[key] = PIPE_ROTATE_CW[orient];

    // Update visual
    if (this._pipeSprites[key]) {
      this._pipeSprites[key].destroy();
    }
    var s = TILE_SIZE;
    var cx = x * s + s / 2;
    var cy = y * s + s / 2;
    var gfx = this.add.graphics();
    this._drawPipeTile(gfx, 0, 0, this._pipeOrientations[key]);
    gfx.setPosition(cx - s / 2, cy - s / 2);
    gfx.setDepth(DEPTH_PIPE);
    this._pipeSprites[key] = gfx;

    // SFX
    if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
      SoundManager.playSfx('sfxStep');
    }
  };

  /**
   * Check if two pipe orientations connect in the given direction.
   * @param {number} orientA - Orientation index of pipe A.
   * @param {number} orientB - Orientation index of pipe B.
   * @param {number} dx - Direction x (-1, 0, or 1).
   * @param {number} dy - Direction y (-1, 0, or 1).
   * @returns {boolean} True if pipes connect.
   * @private
   */
  FonteScene.prototype._pipesConnect = function (orientA, orientB, dx, dy) {
    var bitA = PIPE_BITMASKS[orientA];
    var bitB = PIPE_BITMASKS[orientB];

    if (dx === 1) {
      // A needs EAST, B needs WEST
      return (bitA & 2) !== 0 && (bitB & 8) !== 0;
    }
    if (dx === -1) {
      return (bitA & 8) !== 0 && (bitB & 2) !== 0;
    }
    if (dy === 1) {
      // A needs SOUTH, B needs NORTH
      return (bitA & 4) !== 0 && (bitB & 1) !== 0;
    }
    if (dy === -1) {
      return (bitA & 1) !== 0 && (bitB & 4) !== 0;
    }
    return false;
  };

  /**
   * Get all neighbours of a pipe tile that are connected.
   * @param {number} x - Grid x.
   * @param {number} y - Grid y.
   * @returns {Array<{x: number, y: number}>} Connected neighbour positions.
   * @private
   */
  FonteScene.prototype._getConnectedNeighbours = function (x, y) {
    var key = x + ',' + y;
    if (!this._pipeOrientations.hasOwnProperty(key)) return [];

    var orient = this._pipeOrientations[key];
    var neighbours = [];
    var dirs = [{ x: 0, y: -1 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 1, y: 0 }];

    for (var d = 0; d < dirs.length; d++) {
      var nx = x + dirs[d].x;
      var ny = y + dirs[d].y;
      var nKey = nx + ',' + ny;
      if (!this._pipeOrientations.hasOwnProperty(nKey)) continue;

      var nOrient = this._pipeOrientations[nKey];
      if (this._pipesConnect(orient, nOrient, dirs[d].x, dirs[d].y)) {
        neighbours.push({ x: nx, y: ny });
      }
    }

    return neighbours;
  };

  /**
   * Trace water flow from source to target using BFS.
   * @param {number} roomNum - Room number (1, 2, or 3).
   * @param {number} roomIdx - Room index (0, 1, 2).
   * @returns {Array<string>} Keys of pipe tiles in the flow path.
   * @private
   */
  FonteScene.prototype._calculateWaterFlow = function (roomNum, roomIdx) {
    var sourceKey, targetKey;

    switch (roomIdx) {
      case 0:
        sourceKey = '5,2';
        targetKey = '5,13';
        break;
      case 1:
        sourceKey = (ROOM2_START + 2) + ',2';
        targetKey = (ROOM2_START + 7) + ',13';
        break;
      case 2:
        sourceKey = (ROOM3_START + 3) + ',2';
        targetKey = (ROOM3_START + 7) + ',13';
        break;
    }

    if (!this._pipeOrientations.hasOwnProperty(sourceKey)) return [];

    // BFS from source
    var visited = {};
    var queue = [sourceKey];
    visited[sourceKey] = true;

    while (queue.length > 0) {
      var current = queue.shift();
      if (current === targetKey) {
        // Found path — reconstruct
        var path = [current];
        while (current !== sourceKey) {
          // BFS found target, we need the actual path
          // Since this is for visual display, just mark all visited
          current = visited[current] ? sourceKey : sourceKey;
        }
        return Object.keys(visited);
      }

      var parts = current.split(',');
      var cx = parseInt(parts[0], 10);
      var cy = parseInt(parts[1], 10);
      var neighbours = this._getConnectedNeighbours(cx, cy);

      for (var n = 0; n < neighbours.length; n++) {
        var nKey = neighbours[n].x + ',' + neighbours[n].y;
        if (!visited[nKey]) {
          visited[nKey] = true;
          queue.push(nKey);
        }
      }
    }

    // No path found
    return [];
  };

  // ── Room Solving ────────────────────────────────────────────────────────

  /**
   * Check if a room's pipe puzzle is solved.
   * @param {number} roomIdx - Room index (0, 1, 2).
   * @returns {boolean} True if water flows from source to target.
   * @private
   */
  FonteScene.prototype._checkRoomSolved = function (roomIdx) {
    var flow = this._calculateWaterFlow(roomIdx + 1, roomIdx);
    if (flow.length === 0) return false;

    var targetKey;
    switch (roomIdx) {
      case 0: targetKey = '5,13'; break;
      case 1: targetKey = (ROOM2_START + 7) + ',13'; break;
      case 2: targetKey = (ROOM3_START + 7) + ',13'; break;
    }

    return flow.indexOf(targetKey) !== -1;
  };

  // ── Doors ──────────────────────────────────────────────────────────────

  /**
   * Create visual door blocks between rooms.
   * @private
   */
  FonteScene.prototype._createDoors = function () {
    var s = TILE_SIZE;
    // Door at end of room 1 (x=9, y=14..15, but gap at 15)
    for (var d = 0; d < 2; d++) {
      var doorX = d === 0 ? ROOM1_END : ROOM2_END;
      var doorY = 14; // door above the gap

      var doorGfx = this.add.graphics();
      doorGfx.fillStyle(COL_DOOR, 1);
      doorGfx.fillRect(doorX * s, doorY * s, s, s);
      doorGfx.setDepth(DEPTH_DOOR);
      this._doors.push({ gfx: doorGfx, x: doorX, y: doorY, roomIdx: d });
    }
  };

  /**
   * Update door visibility based on room solved state.
   * @private
   */
  FonteScene.prototype._updateDoors = function () {
    for (var i = 0; i < this._doors.length; i++) {
      var door = this._doors[i];
      if (this._roomSolved[door.roomIdx]) {
        door.gfx.setVisible(false);
      }
    }
  };

  // ── Portals ──────────────────────────────────────────────────────────────

  /**
   * Create the visual indicator for the return portal.
   * @private
   */
  FonteScene.prototype._createPortalVisual = function () {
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
   * @private
   */
  FonteScene.prototype._checkPortalBack = function () {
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
   * Create drop enemies (W glyph) with sinusoidal movement.
   * @private
   */
  FonteScene.prototype._createEnemies = function () {
    var spawns = [
      { x: ROOM3_START + 2, y: 11 },
      { x: ROOM3_START + 4, y: 8 },
      { x: ROOM3_START + 6, y: 5 },
    ];

    for (var i = 0; i < spawns.length; i++) {
      this._spawnEnemy(spawns[i].x, spawns[i].y);
    }
  };

  /**
   * Create a single enemy at the given grid position.
   * @param {number} x - Grid x position.
   * @param {number} y - Grid y position.
   * @returns {object} The created enemy descriptor.
   * @private
   */
  FonteScene.prototype._spawnEnemy = function (x, y) {
    var cx = x * TILE_SIZE + TILE_SIZE / 2;
    var cy = y * TILE_SIZE + TILE_SIZE / 2;

    var sprite = this.add.text(cx, cy, ENEMY_GLYPH, {
      fontFamily: 'QSciIcon',
      fontSize: TILE_SIZE + 'px',
      color: COL_ENEMY,
    }).setOrigin(0.5);

    sprite.setDepth(DEPTH_ENEMY);

    var enemy = {
      x: x,
      y: y,
      startX: x,
      startY: y,
      hp: ENEMY_HP,
      maxHp: ENEMY_HP,
      sprite: sprite,
      phase: Math.random() * Math.PI * 2,
      amplitude: ENEMY_AMP,
      period: ENEMY_PERIOD,
      axis: 'x', // sinusoidal movement axis
      alive: true,
    };

    this._enemies.push(enemy);
    return enemy;
  };

  /**
   * Update all enemies — sinusoidal movement and damage.
   * @param {number} time - Game time in ms.
   * @param {number} delta - Frame delta in ms.
   * @private
   */
  FonteScene.prototype._updateEnemies = function (time, delta) {
    for (var i = 0; i < this._enemies.length; i++) {
      var enemy = this._enemies[i];
      if (!enemy.alive) continue;

      // Sinusoidal movement
      var offset = Math.sin(time / enemy.period * Math.PI * 2 + enemy.phase) * enemy.amplitude;

      if (enemy.axis === 'x') {
        enemy.sprite.setPosition(
          (enemy.startX + offset) * TILE_SIZE + TILE_SIZE / 2,
          enemy.startY * TILE_SIZE + TILE_SIZE / 2
        );
        // For collision, round to nearest tile
        enemy.x = Math.round(enemy.startX + offset);
        enemy.y = enemy.startY;
      } else {
        enemy.sprite.setPosition(
          enemy.startX * TILE_SIZE + TILE_SIZE / 2,
          (enemy.startY + offset) * TILE_SIZE + TILE_SIZE / 2
        );
        enemy.x = enemy.startX;
        enemy.y = Math.round(enemy.startY + offset);
      }
    }

    // Contact damage with cooldown
    this._enemyDamageTimer += delta;
    if (this._enemyDamageTimer >= ENEMY_DAMAGE_COOLDOWN) {
      this._enemyDamageTimer = 0;
      for (var i = 0; i < this._enemies.length; i++) {
        var enemy = this._enemies[i];
        if (!enemy.alive) continue;
        if (this.player && this.player.x === enemy.x && this.player.y === enemy.y) {
          this.player.takeDamage(ENEMY_DAMAGE);
        }
      }
    }
  };

  // ── Gravity / Jump ────────────────────────────────────────────────────────

  /**
   * Update gravity and jumping state.
   * @param {number} delta - Frame delta in ms.
   * @private
   */
  FonteScene.prototype._updateGravity = function (delta) {
    if (!this.player) return;

    // Handle active jump (moving up)
    if (this._jumpTicks > 0) {
      this._jumpTimer += delta;
      if (this._jumpTimer >= JUMP_INTERVAL) {
        this._jumpTimer -= JUMP_INTERVAL;
        var canMoveUp = this._canMoveTo(this.player.x, this.player.y - 1);
        if (canMoveUp) {
          this.player.y--;
        }
        this._jumpTicks--;
        if (this._jumpTicks <= 0) {
          this._inAir = true;
          this._fallSpeed = GRAVITY_ACCEL;
        }
      }
      return;
    }

    // Check if standing on solid ground
    var tileBelow = this._getTileType(this.player.x, this.player.y + 1);
    var solidBelow = this._isSolidTile(tileBelow);

    if (solidBelow && !this._inAir) {
      this._onGround = true;
      this._fallSpeed = 0;
      this._fallTimer = 0;
      return;
    }

    // In air — apply gravity
    this._onGround = false;
    this._inAir = true;

    this._fallTimer += delta;
    this._fallSpeed += GRAVITY_ACCEL * (delta / 16);
    if (this._fallSpeed > MAX_FALL_SPEED) this._fallSpeed = MAX_FALL_SPEED;

    if (this._fallTimer >= FALL_INTERVAL) {
      this._fallTimer = 0;
      var fallDistance = Math.floor(this._fallSpeed);
      if (fallDistance < 1) fallDistance = 1;

      for (var f = 0; f < fallDistance; f++) {
        var tileType = this._getTileType(this.player.x, this.player.y + 1);
        if (this._isSolidTile(tileType)) {
          // Landed
          this._inAir = false;
          this._fallSpeed = 0;
          break;
        }
        var canFall = this._canMoveTo(this.player.x, this.player.y + 1);
        if (canFall) {
          this.player.y++;
        } else {
          this._inAir = false;
          this._fallSpeed = 0;
          break;
        }
      }
    }
  };

  /**
   * Check if a tile type is solid (can stand on).
   * @param {number} tileType - TILE_TYPES value.
   * @returns {boolean} True if solid.
   * @private
   */
  FonteScene.prototype._isSolidTile = function (tileType) {
    // FLOOR, WALL, PIPE are solid
    return tileType === TILE_TYPES.FLOOR ||
           tileType === TILE_TYPES.WALL ||
           tileType === TILE_TYPES.PIPE;
  };

  /**
   * Get the tile type at a grid position.
   * @param {number} x - Grid x.
   * @param {number} y - Grid y.
   * @returns {number} Tile type.
   * @private
   */
  FonteScene.prototype._getTileType = function (x, y) {
    if (!this.tileMap) return TILE_TYPES.WALL;
    if (x < 0 || x >= this.mapW || y < 0 || y >= this.mapH) return TILE_TYPES.WALL;
    return this.tileMap[y * this.mapW + x];
  };

  /**
   * Check if a grid position is clear to move into.
   * @param {number} x - Grid x.
   * @param {number} y - Grid y.
   * @returns {boolean} True if player can occupy this tile.
   * @private
   */
  FonteScene.prototype._canMoveTo = function (x, y) {
    var type = this._getTileType(x, y);
    // Can walk on EMPTY, FLOOR, PORTAL, PIPE, WATER
    // Cannot walk on WALL
    return type !== TILE_TYPES.WALL;
  };

  // ── Moving Platforms ──────────────────────────────────────────────────────

  /**
   * Create moving platforms that oscillate vertically.
   * @private
   */
  FonteScene.prototype._createMovingPlatforms = function () {
    var s = TILE_SIZE;

    // One moving platform in room 1
    this._movingPlatforms = [
      {
        x: 6,
        y: 11,
        baseY: 11,
        amplitude: 2,
        period: 3000,
        phase: 0,
        axis: 'y',
        gfx: this.add.graphics(),
      },
      {
        x: ROOM2_START + 4,
        y: 8,
        baseY: 8,
        amplitude: 2,
        period: 2500,
        phase: Math.PI,
        axis: 'y',
        gfx: this.add.graphics(),
      },
    ];

    for (var i = 0; i < this._movingPlatforms.length; i++) {
      var plat = this._movingPlatforms[i];
      this._drawPlatform(plat);
    }
  };

  /**
   * Draw a moving platform visual.
   * @param {object} plat - Platform descriptor.
   * @private
   */
  FonteScene.prototype._drawPlatform = function (plat) {
    var s = TILE_SIZE;
    plat.gfx.clear();
    plat.gfx.fillStyle(COL_PLATFORM, 1);
    plat.gfx.fillRect(0, 0, s, s);
    plat.gfx.fillStyle(0xd6d88f, 0.6);
    plat.gfx.fillRect(0, 0, s, 1);
    plat.gfx.fillRect(0, 0, 1, s);
    plat.gfx.setDepth(DEPTH_PLATFORM);
  };

  /**
   * Update moving platform positions.
   * @param {number} time - Game time in ms.
   * @param {number} delta - Frame delta in ms.
   * @private
   */
  FonteScene.prototype._updateMovingPlatforms = function (time, delta) {
    var s = TILE_SIZE;

    for (var i = 0; i < this._movingPlatforms.length; i++) {
      var plat = this._movingPlatforms[i];
      var offset = Math.sin(time / plat.period * Math.PI * 2 + plat.phase) * plat.amplitude;

      if (plat.axis === 'y') {
        plat.gfx.setPosition(plat.x * s, (plat.baseY + offset) * s);
        plat.y = Math.round(plat.baseY + offset);

        // If player is standing on this platform, move with it
        if (this.player && this.player.x === plat.x && this.player.y === plat.y - 1) {
          this.player.y = plat.y - 1;
        }
      }
    }
  };

  // ── Input ────────────────────────────────────────────────────────────────

  /**
   * Handle player input: horizontal movement, jump, and pipe rotation.
   * @param {number} delta - Frame delta in ms.
   * @private
   */
  FonteScene.prototype._handleInput = function (delta) {
    if (!this.player) return;

    this._moveTimer += delta;
    this._pipeInteractCooldown += delta;

    // Horizontal movement — only when grounded or in air (partial control)
    if (this._moveTimer >= MOVE_COOLDOWN) {
      this._moveTimer = 0;

      var dir = null;
      if (this.cursors.left.isDown || this.wasd.left.isDown) {
        dir = { x: -1, y: 0 };
      } else if (this.cursors.right.isDown || this.wasd.right.isDown) {
        dir = { x: 1, y: 0 };
      }

      if (dir) {
        // Check if target tile is walkable (not WALL)
        if (this._canMoveTo(this.player.x + dir.x, this.player.y)) {
          this.player.move(dir);
        }
      }
    }

    // Jump (SPACE)
    if (Phaser.Input.Keyboard.JustDown(this.spaceKey)) {
      if (this._onGround) {
        this._jumpTicks = JUMP_TICKS;
        this._jumpTimer = 0;
        this._inAir = false;
        this._onGround = false;
      }
    }

    // Pipe rotation (E key)
    if (this._pipeInteractCooldown >= 300) {
      if (Phaser.Input.Keyboard.JustDown(this.eKey)) {
        this._pipeInteractCooldown = 0;
        // Try to rotate pipe at player position or adjacent
        var pipeFound = false;
        if (this._pipeOrientations.hasOwnProperty(this.player.x + ',' + this.player.y)) {
          this._rotatePipe(this.player.x, this.player.y);
          pipeFound = true;
        }
        // Also check adjacent tiles
        if (!pipeFound) {
          var adjDirs = [{ x: 0, y: -1 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 1, y: 0 }];
          for (var d = 0; d < adjDirs.length; d++) {
            var ax = this.player.x + adjDirs[d].x;
            var ay = this.player.y + adjDirs[d].y;
            if (this._pipeOrientations.hasOwnProperty(ax + ',' + ay)) {
              this._rotatePipe(ax, ay);
              break;
            }
          }
        }
      }
    }
  };

  // ── Chest ────────────────────────────────────────────────────────────────

  /**
   * Spawn a chest with CHIAVE_ACQUA after room 3 is solved.
   * @private
   */
  FonteScene.prototype._spawnChest = function () {
    if (this._chestSpawned) return;
    this._chestSpawned = true;

    // Place chest at the end of room 3
    var chestX = ROOM3_END - 1;
    var chestY = 14;

    // Ensure the tile is walkable
    this.tileMap[chestY * this.mapW + chestX] = TILE_TYPES.FLOOR;

    var cx = chestX * TILE_SIZE + TILE_SIZE / 2;
    var cy = chestY * TILE_SIZE + TILE_SIZE / 2;

    this._chestGfx = this.add.graphics();
    this._chestGfx.fillStyle(COL_CHEST_BG, 1);
    this._chestGfx.fillRoundedRect(cx - 7, cy - 6, 14, 12, 2);
    this._chestGfx.lineStyle(1, 0x302d2e, 1);
    this._chestGfx.strokeRoundedRect(cx - 7, cy - 6, 14, 12, 2);
    this._chestGfx.setDepth(DEPTH_CHEST);
    this._chestX = chestX;
    this._chestY = chestY;

    this._chestLabel = this.add.text(cx, cy, '?', {
      fontFamily: 'QSciIcon',
      fontSize: '10px',
      color: '#302d2e',
    }).setOrigin(0.5).setDepth(DEPTH_CHEST + 1);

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
   * If so, add CHIAVE_ACQUA to inventory.
   * @private
   */
  FonteScene.prototype._checkChestCollect = function () {
    if (!this._chestSpawned || this._chestCollected) return;
    if (!this.player) return;

    if (this.player.x === this._chestX && this.player.y === this._chestY) {
      this._chestCollected = true;

      // Add CHIAVE_ACQUA to global inventory
      if (window._invInstance) {
        window._invInstance.addTool({ id: 'chiave_acqua', name: 'Chiave Acqua' });
      }

      // Also add to player tools array
      if (this.player && typeof this.player.addTool === 'function') {
        this.player.addTool({ id: 'chiave_acqua', name: 'Chiave Acqua' });
      }

      // Destroy chest visuals
      if (this._chestGfx) this._chestGfx.destroy();
      if (this._chestLabel) this._chestLabel.destroy();

      // Show collection text
      var cx = this._chestX * TILE_SIZE + TILE_SIZE / 2;
      var cy = this._chestY * TILE_SIZE - 8;
      var msg = this.add.text(cx, cy, 'CHIAVE ACQUA!', {
        fontFamily: 'QSci',
        fontSize: '7px',
        color: '#66c1bf',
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

  // ═══════════════════════════════════════════════════════════════════════════
  //  Boss — Spirito dell'Acqua
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Check if player has entered the boss area after all 3 rooms solved.
   * @private
   */
  FonteScene.prototype._checkRoom3BossTrigger = function () {
    if (this._chestCollected) return;
    if (this._state !== STATE_FONTE.EXPLORE) return;
    if (this._bossDefeated) return;
    if (!this._roomSolved[0] || !this._roomSolved[1] || !this._roomSolved[2]) return;
    if (!this.player) return;

    // Awaken boss when player approaches the right side of room 3
    if (!this._bossAwakened) {
      this._bossAwakened = true;

      // Show boss awakening message
      var self = this;
      var msg = this.add.text(480, 300, 'Lo Spirito dell\'Acqua si risveglia...', {
        fontFamily: 'QSci',
        fontSize: '9px',
        color: '#66c1bf',
      }).setOrigin(0.5).setDepth(DEPTH_UI);

      this.tweens.add({
        targets: msg,
        alpha: 0,
        duration: 3000,
        onComplete: function () { msg.destroy(); },
      });

      this.time.delayedCall(2000, function () {
        self._startSpiritFight();
      });
    }
  };

  /**
   * Start the Spirit boss fight.
   * @private
   */
  FonteScene.prototype._startSpiritFight = function () {
    this._state = STATE_FONTE.BOSS;
    this._bossPhase = 1;

    // Lock player
    this._moveTimer = 99999;

    this._createBossPlatforms();
    this._showCombatUI();
    this._initiateSpiritCombat();
    this._showCombatMessage('Spirito dell\'Acqua: Le correnti ti travolgeranno!', 3000);
  };

  /**
   * Create the disappearing/reappearing platforms for the boss arena.
   * @private
   */
  FonteScene.prototype._createBossPlatforms = function () {
    this._platformGfxBoss = [];
    var self = this;

    BOSS_PLATFORM_POSITIONS.forEach(function (pos) {
      var gfx = self.add.graphics();
      gfx.fillStyle(0xcacc84, 1);
      gfx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
      gfx.setDepth(DEPTH_PLATFORM);
      gfx.setPosition(pos.x * TILE_SIZE, pos.y * TILE_SIZE);
      self._platformGfxBoss.push(gfx);
    });

    this._platformVisible = true;
    this._platformTimer = 0;
  };

  /**
   * Update boss platform visibility (toggle every 2s).
   * @param {number} time
   * @param {number} delta
   * @private
   */
  FonteScene.prototype._updateBossPlatforms = function (time, delta) {
    this._platformTimer += delta;
    if (this._platformTimer >= PLATFORM_SWITCH_MS) {
      this._platformTimer = 0;
      this._platformVisible = !this._platformVisible;

      for (var i = 0; i < this._platformGfxBoss.length; i++) {
        this._platformGfxBoss[i].setAlpha(this._platformVisible ? 1 : 0.2);
      }

      // Update tile map walkability for boss platforms
      for (var j = 0; j < BOSS_PLATFORM_POSITIONS.length; j++) {
        var pos = BOSS_PLATFORM_POSITIONS[j];
        var idx = pos.y * this.mapW + pos.x;
        if (this._platformVisible) {
          this.tileMap[idx] = TILE_TYPES.FLOOR;
        } else {
          this.tileMap[idx] = TILE_TYPES.EMPTY;
        }
      }
    }
  };

  /**
   * Initialize the CombatEngine for the Spirit boss.
   * @private
   */
  FonteScene.prototype._initiateSpiritCombat = function () {
    var combatPlayer = {
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      tools: this.player.tools || [],
      ideas: this.player.ideas || [],
      items: { Pozione: 2, SuperPozione: 1, BombaAttrezzo: 1 },
    };

    var bossEnemy = {
      name: 'Spirito dell\'Acqua',
      maxHp: BOSS_MAX_HP,
      hp: BOSS_MAX_HP,
      atk: BOSS_ATK_P1,
    };

    var self = this;
    this._combat = new CombatEngine(combatPlayer, [bossEnemy], {
      onVictory: function () { self._onSpiritVictory(); },
      onDefeat: function () { self._onSpiritDefeat(); },
    });

    this._playerCombatData = combatPlayer;
    this._bossPhase = 1;
    this._enemyTurnStarted = false;
    this._enemyTurnTimer = 0;
    this._actionLock = false;
  };

  /**
   * Handle boss combat update loop.
   * @param {number} time
   * @param {number} delta
   * @private
   */
  FonteScene.prototype._handleBossCombat = function (time, delta) {
    if (!this._combat || !this._combat.active) return;

    this._checkSpiritPhaseTransition();

    switch (this._combat.phase) {
      case 'player_turn':
        this._handlePlayerActionSpirit(time, delta);
        break;
      case 'enemy_turn':
        if (!this._enemyTurnStarted) {
          this._enemyTurnStarted = true;
          this._hideCombatActions();
          this._showCombatMessage('Ondata! Schiva! (WASD)', 1500);
          this._combat.startEnemyTurn();
          this._enemyTurnTimer = 0;
        } else {
          this._updateEnemyDodgeSpirit(time, delta);
        }
        break;
      case 'victory':
        if (!this._victoryProcessed) {
          this._combat.active = false;
          this._onSpiritVictory();
        }
        break;
      case 'defeat':
        if (!this._defeated) {
          this._combat.active = false;
          this._onSpiritDefeat();
        }
        break;
    }
  };

  /**
   * Check phase transitions for Spirit boss (wave attack at 50%).
   * @private
   */
  FonteScene.prototype._checkSpiritPhaseTransition = function () {
    if (!this._combat || !this._combat.enemies || this._combat.enemies.length === 0) return;
    var boss = this._combat.enemies[0];
    if (!boss) return;
    var ratio = boss.hp / boss.maxHp;

    if (ratio <= PHASE2_THRESHOLD_SPIRIT && this._bossPhase < 2) {
      this._bossPhase = 2;
      boss.atk = BOSS_ATK_P2;
      this._showCombatMessage('FASE 2: Proiettili incrociati! Attento!', 2500);
      this._updateBossHpBarSpirit();
    }
  };

  /**
   * Handle player action during Spirit boss fight.
   * @param {number} time
   * @param {number} delta
   * @private
   */
  FonteScene.prototype._handlePlayerActionSpirit = function (time, delta) {
    if (this._actionLock) return;

    if (Phaser.Input.Keyboard.JustDown(this.spaceKey)) {
      this._actionLock = true;
      this._showCombatMessage('Attacco!', 500);
      var result = this._combat.doAttack(0);
      if (result) {
        this._showCombatMessage(result.message || 'Colpisci lo Spirito!', 2000);
        this._updateBossHpBarSpirit();
      }
      this._actionLock = false;
      this._enemyTurnStarted = false;
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(this.cursors.down) ||
        Phaser.Input.Keyboard.JustDown(this.wasd.down)) {
      this._actionLock = true;
      var result = this._combat.doDefend();
      if (result) {
        this._showCombatMessage('Difesa attivata!', 1500);
      }
      this._actionLock = false;
      this._enemyTurnStarted = false;
    }
  };

  /**
   * Update enemy turn dodge phase.
   * @param {number} time
   * @param {number} delta
   * @private
   */
  FonteScene.prototype._updateEnemyDodgeSpirit = function (time, delta) {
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
        this._onSpiritDefeat();
        return;
      }

      this._enemyTurnStarted = false;
      this._showCombatActionsSpirit();
      this._showCombatMessage('SPAZIO=ATTACCA | GI=DIFENDI', 2000);
    }
  };

  // ── Combat UI ──────────────────────────────────────────────────────────

  FonteScene.prototype._showCombatUI = function () {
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
    this._bossHpBar = this.add.rectangle(barX, barY, barW, barH, 0x66c1bf)
      .setOrigin(0, 0.5).setDepth(DEPTH_UI);
    this._bossHpBarMaxW = barW;

    this._bossNameText = this.add.text(480, 24, 'SPIRITO DELL\'ACQUA', {
      fontFamily: 'QSci',
      fontSize: '7px',
      color: '#66c1bf',
    }).setOrigin(0.5).setDepth(DEPTH_UI);

    this._showCombatActionsSpirit();
  };

  FonteScene.prototype._showCombatActionsSpirit = function () {
    this._actionText.setText('SPAZIO: ATTACCA | GI: DIFENDI');
    this._actionText.setVisible(true);
    this._actionBarBg.setVisible(true);
  };

  FonteScene.prototype._hideCombatActions = function () {
    this._actionText.setVisible(false);
    this._actionBarBg.setVisible(false);
  };

  FonteScene.prototype._showCombatMessage = function (msg, duration) {
    duration = duration || 2000;
    this._combatMsg.setText(msg);
    this._combatMsg.setVisible(true);
    if (this._combatMsgTimer) this._combatMsgTimer.remove();
    var self = this;
    this._combatMsgTimer = this.time.delayedCall(duration, function () {
      self._combatMsg.setVisible(false);
    });
  };

  FonteScene.prototype._hideCombatUI = function () {
    this._hideCombatActions();
    if (this._combatMsg) this._combatMsg.setVisible(false);
    if (this._combatMsgTimer) this._combatMsgTimer.remove();
    if (this._bossHpBarBg) this._bossHpBarBg.destroy();
    if (this._bossHpBar) this._bossHpBar.destroy();
    if (this._bossNameText) this._bossNameText.destroy();
    // Destroy boss platforms
    for (var i = 0; i < this._platformGfxBoss.length; i++) {
      if (this._platformGfxBoss[i]) this._platformGfxBoss[i].destroy();
    }
    this._platformGfxBoss = [];
  };

  FonteScene.prototype._updateBossHpBarSpirit = function () {
    if (!this._combat || !this._combat.enemies || this._combat.enemies.length === 0) return;
    var boss = this._combat.enemies[0];
    if (!boss || !this._bossHpBar) return;
    var ratio = Math.max(0, boss.hp / boss.maxHp);
    this._bossHpBar.setSize(Math.max(0, this._bossHpBarMaxW * ratio), 6);
  };

  /**
   * Handle Spirit boss defeat — spawn chest with CHIAVE_ACQUA.
   * @private
   */
  FonteScene.prototype._onSpiritVictory = function () {
    if (this._victoryProcessed) return;
    this._victoryProcessed = true;

    this._hideCombatUI();

    if (this._playerCombatData) {
      this.player.hp = this._playerCombatData.hp;
    }

    this._bossDefeated = true;
    this._state = STATE_FONTE.DONE;

    // Mark space completed
    if (typeof GameStateManager !== 'undefined' && GameStateManager.completeSpace) {
      GameStateManager.completeSpace(SPACES.FONTE);
    }
    if (typeof GameStateManager !== 'undefined' && GameStateManager.setBossDefeated) {
      GameStateManager.setBossDefeated(SPACES.FONTE);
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
  FonteScene.prototype._onSpiritDefeat = function () {
    if (this._defeated) return;
    this._defeated = true;

    this._hideCombatUI();
    this._showCombatMessage('Sconfitto...', 2000);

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

  // ── Exports ──────────────────────────────────────────────────────────────

  window.FonteScene = FonteScene;
})();

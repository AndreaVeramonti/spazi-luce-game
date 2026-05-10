/**
 * Spazi Luce — Pensatoio Scene (Sensory Puzzles, Final Space)
 * =============================================================
 * 3 consecutive sensory puzzle rooms (Suono, Colore, Forma) followed
 * by a boss fight against the Guardiano del Pensatoio.
 * Side-scrolling camera follows the player horizontally.
 *
 * Puzzles:
 *   1. SUONO (Sound) — Simon-says sequence of 4 notes repeated by player
 *   2. COLORE (Color) — Visual memory sequence of colored tiles
 *   3. FORMA (Shape) — 5×5 grid, find the odd glyph out
 *
 * After all 3 puzzles: boss fight via CombatEngine (Undertale-style).
 *
 * Exposed as window.PensatoioScene — no module system (IIFE pattern).
 *
 * @file
 */
(function () {
  'use strict';

  // ── Constants ─────────────────────────────────────────────────────────────

  /** Map width in tiles. */
  var MAP_W = 25;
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
  var ROOM1_END = 8;
  var ROOM2_START = 9;
  var ROOM2_END = 16;
  var ROOM3_START = 17;

  // Puzzle interaction zones
  var PUZZLE1_X = 4;
  var PUZZLE2_X = 12;
  var PUZZLE3_X = 20;
  var PUZZLE_Y = 8;

  // Depth layers
  var DEPTH_TILE = 0;
  var DEPTH_DOOR = 5;
  var DEPTH_ENEMY = 6;
  var DEPTH_PUZZLE_BG = 7;
  var DEPTH_PUZZLE = 8;
  var DEPTH_BOSS = 8;
  var DEPTH_PLAYER = 10;
  var DEPTH_PORTAL = 3;
  var DEPTH_UI = 20;

  // Movement
  var MOVE_COOLDOWN = 130;

  // Enemy
  var ENEMY_GLYPH = '?';
  var ENEMY_HP = 2;
  var ENEMY_DAMAGE = 1;
  var ENEMY_DAMAGE_COOLDOWN = 800;
  var ENEMY_MOVE_INTERVAL = 1200;

  // Puzzle
  var MAX_ATTEMPTS_BEFORE_HINT = 2;
  var SEQUENCE_MIN = 4;
  var SEQUENCE_MAX = 6;
  var COLOR_SEQUENCE_LEN = 5;
  var GRID_SIZE = 5;

  // Boss — Mente Collettiva (4 phases)
  var BOSS_MAX_HP = 40;
  var BOSS_ATK_P1 = 4;
  var BOSS_ATK_P2 = 6;
  var BOSS_ATK_P3 = 8;
  var BOSS_ATK_P4 = 10;
  var PHASE2_MS_THRESHOLD = 0.75;
  var PHASE3_MS_THRESHOLD = 0.50;
  var PHASE4_MS_THRESHOLD = 0.25;
  var PHASE_NAMES = [
    'Mente Collettiva',
    'Mente: Enigma',
    'Mente: Distorsione',
    'Mente: Abisso',
  ];

  // Colors
  var COL_WALL = 0x302d2e;
  var COL_FLOOR = 0x171718;
  var COL_FLOOR_ALT = 0x1e1f20;
  var COL_ACCENT = 0x66c1bf;
  var COL_UI_BG = 0x302d2e;
  var COL_UI_TEXT = '#66c1bf';
  var COL_UI_ACTION = '#f6f5ee';
  var COL_PORTAL = 0x66c1bf;
  var COL_PORTAL_BG = 0x302d2e;
  var COL_HINT = '#cacc84';

  // Puzzle tile colors (4 distinct colors for the 4 options)
  var PUZZLE_COLORS = [
    0xe63323, // ROSSO
    0x66c1bf, // AZZURRO
    0xcacc84, // VERDE_CHIARO
    0xf6b1a6, // ROSA
  ];
  var PUZZLE_COLOR_STRS = ['#e63323', '#66c1bf', '#cacc84', '#f6b1a6'];

  // Notes for sound puzzle (one per color)
  var PUZZLE_NOTES = ['C4', 'E4', 'G4', 'C5'];

  /** Glyph characters for the shape puzzle grid. */
  var SHAPE_GLYPHS = ['@', '#', '&', '%', '+'];

  /** Scene states. */
  var STATE = {
    /** Free movement, no puzzle active. */
    EXPLORE: 'explore',
    /** Sound puzzle (Simon-says) active. */
    PUZZLE_SUONO: 'puzzle_suono',
    /** Color memory puzzle active. */
    PUZZLE_COLORE: 'puzzle_colore',
    /** Shape puzzle active. */
    PUZZLE_FORMA: 'puzzle_forma',
    /** Boss combat active. */
    BOSS: 'boss',
    /** Victory cutscene / portal active. */
    DONE: 'done',
  };

  /** Puzzle phases (for tracking progress within a single puzzle). */
  var PUZZLE_PHASE = {
    /** Puzzle intro / instructions shown. */
    INTRO: 'intro',
    /** Sequence is being shown / played to the player. */
    SHOWING: 'showing',
    /** Player is providing input. */
    INPUT: 'input',
    /** Correct! Brief celebration. */
    CORRECT: 'correct',
    /** Wrong! Brief error display. */
    WRONG: 'wrong',
  };

  /** Hints for each puzzle, shown after MAX_ATTEMPTS_BEFORE_HINT failures. */
  var HINT_TEXTS = {
    suono: [
      { speaker: 'Sistema', text: 'Ascolta attentamente... Ogni suono corrisponde a un tasto. Ripeti la sequenza nell\'ordine esatto.' },
      { speaker: 'Sistema', text: 'Il primo suono corrisponde al tasto 1, il secondo al tasto 2, e cos - via.' },
    ],
    colore: [
      { speaker: 'Sistema', text: 'Osserva i colori che appaiono. Ricorda l\'ordine esatto in cui lampeggiano.' },
      { speaker: 'Sistema', text: 'Ogni colore ha un numero: 1=Rosso, 2=Azzurro, 3=Verde, 4=Rosa.' },
    ],
    forma: [
      { speaker: 'Sistema', text: 'Cerca il glifo diverso dagli altri nella griglia. Solo uno - diverso.' },
      { speaker: 'Sistema', text: 'Usa le frecce per muoverti tra i glifi e premi Z per confermare.' },
    ],
  };

  // ── Constructor ───────────────────────────────────────────────────────────

  /**
   * Create the PensatoioScene.
   * Phaser.Scene with key 'PensatoioScene'.
   * @constructor
   */
  function PensatoioScene() {
    Phaser.Scene.call(this, { key: 'PensatoioScene' });
  }

  PensatoioScene.prototype = Object.create(Phaser.Scene.prototype);
  PensatoioScene.prototype.constructor = PensatoioScene;

  // ── create ────────────────────────────────────────────────────────────────

  /**
   * Phaser create lifecycle hook.
   * Initialises tilemap, player, puzzle state, enemies, and music.
   *
   * @param {object} [data] - Scene data (entryPoint, _fadeIn).
   */
  PensatoioScene.prototype.create = function (data) {
    var self = this;

    if (data && data._fadeIn) {
      CameraManager.fadeInFromTransition(this);
    }

    this.mapW = MAP_W;
    this.mapH = MAP_H;

    // State
    this._state = STATE.EXPLORE;
    this._moveTimer = 0;
    this._transitioning = false;
    this._roomSolved = [false, false, false];
    this._doors = [];
    this._enemies = [];
    this._enemyDamageTimer = 0;
    this._defeated = false;
    this._victoryProcessed = false;

    // Puzzle state
    this._puzzlePhase = null;
    this._puzzleAttempts = 0;
    this._puzzleSequence = [];
    this._puzzleInputIdx = 0;
    this._showTimer = 0;
    this._showIndex = 0;
    this._isShowing = false;
    this._gridCursor = { x: 0, y: 0 };
    this._oddOneOut = { x: 0, y: 0 };
    this._oddGlyph = '';
    this._normalGlyph = '';
    this._puzzleMessage = '';
    this._puzzleInputLock = false; // prevent accidental double-input

    // Combat state
    this._combat = null;
    this._bossPhase = 1;

    // Generate base tilemap
    this.tileMap = generateTileMap(MAP_W, MAP_H, SPACES.PENSATOIO);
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
    this._createDoorVisuals();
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
    this.actionKeys = {
      interact: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      confirm:  this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Z),
    };
    this.numKeys = [
      this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ONE),
      this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.TWO),
      this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.THREE),
      this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.FOUR),
    ];

    // Dialogue
    this.dialogue = new DialogueEngine(this);

    // Puzzle container (for puzzle UI elements)
    this._puzzleGfx = null;
    this._puzzleTexts = [];

    // Music
    if (typeof SoundManager !== 'undefined' && SoundManager.playMusic) {
      SoundManager.playMusic('musicPensatoio');
    }

    // Stop music on shutdown
    this.events.on('shutdown', function () {
      if (typeof SoundManager !== 'undefined' && SoundManager.stopMusic) {
        SoundManager.stopMusic();
      }
    });
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  update
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Phaser update lifecycle hook — runs every frame.
   * Dispatches to the correct handler based on current state.
   *
   * @param {number} time  - Game time in ms.
   * @param {number} delta - Frame delta in ms.
   */
  PensatoioScene.prototype.update = function (time, delta) {
    switch (this._state) {
      case STATE.EXPLORE:
        this._handleMovement(delta);
        this._updateEnemies(time, delta);
        this._checkPuzzleTrigger();
        this._checkPortalBack();
        break;
      case STATE.PUZZLE_SUONO:
        this._updateSuonoPuzzle(time, delta);
        break;
      case STATE.PUZZLE_COLORE:
        this._updateColorePuzzle(time, delta);
        break;
      case STATE.PUZZLE_FORMA:
        this._updateFormaPuzzle(time, delta);
        break;
      case STATE.BOSS:
        this._handleCombat(time, delta);
        break;
      case STATE.DONE:
        this._handleMovement(delta);
        this._checkPortalBack();
        break;
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Level Building
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Build the puzzle level layout on top of the generated tilemap.
   * Creates 3 rooms with walls for dividing and floor/platform areas.
   * @private
   */
  PensatoioScene.prototype._buildLevel = function () {
    var map = this.tileMap;
    var w = this.mapW;
    var h = this.mapH;

    // Clear interior
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var idx = y * w + x;
        if (x === 0 || x === w - 1 || y === 0 || y === h - 1) {
          map[idx] = TILE_TYPES.WALL;
        } else {
          map[idx] = TILE_TYPES.EMPTY;
        }
      }
    }

    // ── Room dividers ──
    // Full walls at ROOM1_END and ROOM2_END, with door gaps at y=10-11
    var DOOR_Y_TOP = 10;
    var DOOR_Y_BOT = 11;
    for (var dy = 1; dy < h - 1; dy++) {
      if (dy >= DOOR_Y_TOP && dy <= DOOR_Y_BOT) continue; // door gap
      map[dy * w + ROOM1_END] = TILE_TYPES.WALL;
      map[dy * w + ROOM2_END] = TILE_TYPES.WALL;
    }

    // Store door positions for later reference
    this._doorPositions = [
      { x: ROOM1_END, yTop: DOOR_Y_TOP, yBot: DOOR_Y_BOT },
      { x: ROOM2_END, yTop: DOOR_Y_TOP, yBot: DOOR_Y_BOT },
    ];

    // ── Floor platforms ──
    function placeFloor(x, y) {
      if (x >= 0 && x < w && y >= 0 && y < h) {
        map[y * w + x] = TILE_TYPES.FLOOR;
      }
    }

    // Ground at y=15-17 across all rooms
    for (var gx = 1; gx < w - 1; gx++) {
      placeFloor(gx, 15);
      placeFloor(gx, 16);
      placeFloor(gx, 17);
    }

    // Puzzle platforms (raised areas where puzzles activate)
    // Room 1: platform at y=8-9, x=3-6
    for (var px = 3; px <= 6; px++) {
      for (var py = 8; py <= 9; py++) {
        placeFloor(px, py);
      }
    }

    // Room 2: platform at y=8-9, x=10-14
    for (var px = 10; px <= 14; px++) {
      for (var py = 8; py <= 9; py++) {
        placeFloor(px, py);
      }
    }

    // Room 3: platform at y=8-9, x=18-22
    for (var px = 18; px <= 22; px++) {
      for (var py = 8; py <= 9; py++) {
        placeFloor(px, py);
      }
    }

    // Stairs from ground to puzzle platforms
    // Room 1 stairs (y=14 to y=10 at x=4)
    for (var sy = 10; sy <= 14; sy++) {
      placeFloor(4, sy);
      placeFloor(5, sy);
    }

    // Room 2 stairs
    for (var sy = 10; sy <= 14; sy++) {
      placeFloor(12, sy);
      placeFloor(13, sy);
    }

    // Room 3 stairs
    for (var sy = 10; sy <= 14; sy++) {
      placeFloor(20, sy);
      placeFloor(21, sy);
    }

    // Boss area platform (right side, after room 3)
    // Elevated area at y=7-9, x=22-23
    for (var bx = 22; bx <= 23; bx++) {
      for (var by = 7; by <= 9; by++) {
        placeFloor(bx, by);
      }
    }
    // Stairs to boss area
    for (var sy = 10; sy <= 14; sy++) {
      placeFloor(22, sy);
      placeFloor(23, sy);
    }

    // Portal back at spawn
    map[PORTAL_BACK_Y * w + PORTAL_BACK_X] = TILE_TYPES.PORTAL;
  };

  /**
   * Check if a given tile position is walkable.
   * @param {number} x
   * @param {number} y
   * @returns {boolean}
   * @private
   */
  PensatoioScene.prototype._isWalkable = function (x, y) {
    if (x < 0 || x >= this.mapW || y < 0 || y >= this.mapH) return false;
    var tile = this.tileMap[y * this.mapW + x];
    return tile === TILE_TYPES.EMPTY || tile === TILE_TYPES.FLOOR || tile === TILE_TYPES.PORTAL;
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Tilemap Rendering
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Render (or re-render) the full tilemap via Phaser Graphics.
   * Uses surreal nero+azzurro palette with floating effect.
   * @private
   */
  PensatoioScene.prototype._renderTilemap = function () {
    var gfx = this._tileGfx;
    gfx.clear();

    var s = TILE_SIZE;
    var map = this.tileMap;
    var w = this.mapW;
    var h = this.mapH;

    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var type = map[y * w + x];
        var px = x * s;
        var py = y * s;

        if (type === TILE_TYPES.WALL) {
          gfx.fillStyle(COL_WALL, 1);
          gfx.fillRect(px, py, s, s);
          // Azzurro accent border
          gfx.fillStyle(COL_ACCENT, 0.15);
          gfx.fillRect(px, py, s, 1);
          gfx.fillRect(px, py, 1, s);
        } else if (type === TILE_TYPES.FLOOR) {
          var shade = (x + y) % 2 === 0 ? COL_FLOOR : COL_FLOOR_ALT;
          gfx.fillStyle(shade, 1);
          gfx.fillRect(px, py, s, s);
          // Surreal accent dots
          if ((x * 7 + y * 13) % 5 === 0) {
            gfx.fillStyle(COL_ACCENT, 0.08);
            gfx.fillCircle(px + s / 2, py + s / 2, 1);
          }
        } else if (type === TILE_TYPES.PORTAL) {
          // Portal visual
          gfx.fillStyle(COL_ACCENT, 0.3);
          gfx.fillRect(px, py, s, s);
          gfx.fillStyle(COL_ACCENT, 0.6);
          gfx.fillRect(px + 2, py + 2, s - 4, s - 4);
        } else {
          // EMPTY / air - surreal dark with azzurro hint
          var flicker = (x * 11 + y * 7) % 8 === 0 ? 0.03 : 0;
          gfx.fillStyle(COL_WALL, 1);
          gfx.fillRect(px, py, s, s);
          if (flicker > 0) {
            gfx.fillStyle(COL_ACCENT, flicker);
            gfx.fillRect(px, py, s, s);
          }
        }
      }
    }

    gfx.setDepth(DEPTH_TILE);
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Doors
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Create visual indicators for room doors.
   * @private
   */
  PensatoioScene.prototype._createDoorVisuals = function () {
    var self = this;
    this._doorVisuals = [];

    this._doorPositions.forEach(function (door) {
      var s = TILE_SIZE;
      // Draw a closed door visual (solid wall-colored with accent)
      var gfx = self.add.graphics();
      for (var dy = door.yTop; dy <= door.yBot; dy++) {
        var px = door.x * s;
        var py = dy * s;
        gfx.fillStyle(COL_WALL, 1);
        gfx.fillRect(px, py, s, s);
        gfx.fillStyle(COL_ACCENT, 0.4);
        gfx.fillRect(px, py, s, 1);
        gfx.fillRect(px, py, 1, s);
        // Door symbol
        gfx.fillStyle(COL_ACCENT, 0.6);
        gfx.fillRect(px + 5, py + 4, 6, 8);
      }
      gfx.setDepth(DEPTH_DOOR);

      self._doorVisuals.push({
        gfx: gfx,
        index: self._doorVisuals.length,
      });
    });
  };

  /**
   * Open a door when the corresponding room puzzle is solved.
   * Changes tilemap tiles and re-renders the door area.
   * @param {number} roomIndex - 0, 1, or 2
   * @private
   */
  PensatoioScene.prototype._openDoor = function (roomIndex) {
    if (roomIndex < 0 || roomIndex >= this._doorPositions.length) return;
    var door = this._doorPositions[roomIndex];
    var map = this.tileMap;
    var w = this.mapW;
    var s = TILE_SIZE;

    // Replace door-tiles with EMPTY so player can walk through
    for (var dy = door.yTop; dy <= door.yBot; dy++) {
      map[dy * w + door.x] = TILE_TYPES.EMPTY;
    }

    // Update tilemap graphics for this column
    var gfx = this._tileGfx;
    for (var dy = door.yTop; dy <= door.yBot; dy++) {
      var px = door.x * s;
      var py = dy * s;
      gfx.fillStyle(COL_WALL, 1);
      gfx.fillRect(px, py, s, s);
    }

    // Hide door visual
    if (this._doorVisuals[roomIndex]) {
      this._doorVisuals[roomIndex].gfx.setVisible(false);
    }

    // Show "door open" effect
    if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
      SoundManager.playSfx('sfxPickup');
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Portal
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Create the visual indicator for the return portal.
   * @private
   */
  PensatoioScene.prototype._createPortalVisual = function () {
    var cx = PORTAL_BACK_X * TILE_SIZE + TILE_SIZE / 2;
    var cy = PORTAL_BACK_Y * TILE_SIZE + TILE_SIZE / 2;

    this._portalGlow = this.add.graphics();
    this._portalGlow.fillStyle(COL_ACCENT, 0.15);
    this._portalGlow.fillCircle(cx, cy, TILE_SIZE + 4);
    this._portalGlow.setDepth(DEPTH_PORTAL);

    this._portalText = this.add.text(cx, cy, '\u2190', {
      fontFamily: 'QSciIcon',
      fontSize: TILE_SIZE + 'px',
      color: COL_UI_TEXT,
    }).setOrigin(0.5).setDepth(DEPTH_PORTAL);
  };

  /**
   * Check if the player has walked onto the portal tile.
   * @private
   */
  PensatoioScene.prototype._checkPortalBack = function () {
    if (this._transitioning) return;
    if (this._state !== STATE.EXPLORE && this._state !== STATE.DONE) return;

    var px = this.player.x;
    var py = this.player.y;
    var map = this.tileMap;
    var idx = py * this.mapW + px;

    if (map[idx] === TILE_TYPES.PORTAL) {
      this._transitioning = true;
      if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
        SoundManager.playSfx('sfxPortal');
      }
      this.cameraMgr.transitionTo('HubScene', {
        entryPoint: { x: 22, y: 6 },
      });
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Enemies (Echi di Pensiero)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Create the roaming "Echi di Pensiero" enemies.
   * @private
   */
  PensatoioScene.prototype._createEnemies = function () {
    var self = this;

    // Spawn points per room (avoid puzzle platforms)
    var spawns = [
      // Room 1
      { x: 6, y: 2 }, { x: 2, y: 5 },
      // Room 2
      { x: 14, y: 3 }, { x: 10, y: 5 },
      // Room 3
      { x: 22, y: 3 }, { x: 18, y: 5 },
      // Extra roaming
      { x: 1, y: 13 }, { x: 23, y: 13 },
    ];

    spawns.forEach(function (sp) {
      // Only spawn on walkable tiles
      if (!self._isWalkable(sp.x, sp.y)) return;

      var enemy = {
        x: sp.x,
        y: sp.y,
        hp: ENEMY_HP,
        maxHp: ENEMY_HP,
        glyph: ENEMY_GLYPH,
        moveTimer: 0,
        alpha: 0.5,
        color: COL_UI_TEXT,
      };

      // Visual
      var cx = sp.x * TILE_SIZE + TILE_SIZE / 2;
      var cy = sp.y * TILE_SIZE + TILE_SIZE / 2;
      var text = self.add.text(cx, cy, ENEMY_GLYPH, {
        fontFamily: 'QSciIcon',
        fontSize: TILE_SIZE + 'px',
        color: COL_UI_TEXT,
      }).setOrigin(0.5).setDepth(DEPTH_ENEMY).setAlpha(0.5);

      enemy.sprite = text;
      self._enemies.push(enemy);
    });
  };

  /**
   * Update enemy movement and collision with player.
   * @param {number} time
   * @param {number} delta
   * @private
   */
  PensatoioScene.prototype._updateEnemies = function (time, delta) {
    var self = this;

    this._enemyDamageTimer = Math.max(0, this._enemyDamageTimer - delta);

    this._enemies.forEach(function (enemy) {
      if (enemy.hp <= 0) {
        if (enemy.sprite && enemy.sprite.visible) {
          enemy.sprite.setVisible(false);
        }
        return;
      }

      // Random movement
      enemy.moveTimer -= delta;
      if (enemy.moveTimer <= 0) {
        enemy.moveTimer = ENEMY_MOVE_INTERVAL + Math.random() * 800;

        // Pick random direction
        var dirs = [
          { x: 0, y: -1 },
          { x: 0, y: 1 },
          { x: -1, y: 0 },
          { x: 1, y: 0 },
        ];
        var dir = dirs[Math.floor(Math.random() * dirs.length)];
        var nx = enemy.x + dir.x;
        var ny = enemy.y + dir.y;

        if (self._isWalkable(nx, ny)) {
          // Make sure not overlapping other enemies
          var blocked = false;
          for (var i = 0; i < self._enemies.length; i++) {
            var other = self._enemies[i];
            if (other !== enemy && other.hp > 0 && other.x === nx && other.y === ny) {
              blocked = true;
              break;
            }
          }
          // Also don't walk on player
          if (!blocked && !(nx === self.player.x && ny === self.player.y)) {
            enemy.x = nx;
            enemy.y = ny;
          }
        }
      }

      // Update sprite position (with float bob)
      var cx = enemy.x * TILE_SIZE + TILE_SIZE / 2;
      var cy = enemy.y * TILE_SIZE + TILE_SIZE / 2;
      var bob = Math.sin(time / 300 + enemy.x) * 1;
      enemy.sprite.setPosition(cx, cy + bob);

      // Contact damage
      var dx = Math.abs(enemy.x - self.player.x);
      var dy = Math.abs(enemy.y - self.player.y);
      if (dx + dy < 2 && self._enemyDamageTimer <= 0) {
        self.player.hp = Math.max(0, self.player.hp - ENEMY_DAMAGE);
        self._enemyDamageTimer = ENEMY_DAMAGE_COOLDOWN;
        if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
          SoundManager.playSfx('sfxHit');
        }
      }
    });
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Movement
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Handle player movement (grid-based, tile-by-tile).
   * @param {number} delta
   * @private
   */
  PensatoioScene.prototype._handleMovement = function (delta) {
    this._moveTimer = Math.max(0, this._moveTimer - delta);
    if (this._moveTimer > 0) return;

    var dx = 0;
    var dy = 0;

    if (this.cursors.left.isDown || this.wasd.left.isDown)  dx = -1;
    if (this.cursors.right.isDown || this.wasd.right.isDown) dx = 1;
    if (this.cursors.up.isDown || this.wasd.up.isDown)       dy = -1;
    if (this.cursors.down.isDown || this.wasd.down.isDown)   dy = 1;

    if (dx === 0 && dy === 0) return;

    var nx = this.player.x + dx;
    var ny = this.player.y + dy;

    if (this._isWalkable(nx, ny)) {
      this.player.x = nx;
      this.player.y = ny;
      this._moveTimer = MOVE_COOLDOWN;

      // Update player sprite
      if (this.player.sprite) {
        this.player.sprite.setPosition(
          nx * TILE_SIZE + TILE_SIZE / 2,
          ny * TILE_SIZE + TILE_SIZE / 2
        );
      }
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Puzzle Trigger
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Check if the player has entered a puzzle zone.
   * @private
   */
  PensatoioScene.prototype._checkPuzzleTrigger = function () {
    if (this._state !== STATE.EXPLORE) return;
    if (this._transitioning) return;

    var px = this.player.x;
    var py = this.player.y;

    // Room 1 puzzle (sound) — if not solved and player is near the puzzle area
    if (!this._roomSolved[0]) {
      if (px >= 3 && px <= 5 && py >= 7 && py <= 10) {
        this._startPuzzleSuono();
        return;
      }
    }

    // Room 2 puzzle (color) — door 1 must be open
    if (this._roomSolved[0] && !this._roomSolved[1]) {
      if (px >= 10 && px <= 13 && py >= 7 && py <= 10) {
        this._startPuzzleColore();
        return;
      }
    }

    // Room 3 puzzle (shape) — door 2 must be open
    if (this._roomSolved[0] && this._roomSolved[1] && !this._roomSolved[2]) {
      if (px >= 18 && px <= 21 && py >= 7 && py <= 10) {
        this._startPuzzleForma();
        return;
      }
    }

    // Boss area — after all 3 rooms solved
    if (this._roomSolved[0] && this._roomSolved[1] && this._roomSolved[2]) {
      if (px >= 21 && py >= 6 && py <= 10) {
        if (this._state === STATE.EXPLORE) {
          this._startBossFight();
        }
      }
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Puzzle Helpers
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Clear all puzzle UI elements from the screen.
   * @private
   */
  PensatoioScene.prototype._clearPuzzleUI = function () {
    if (this._puzzleGfx) {
      this._puzzleGfx.destroy();
      this._puzzleGfx = null;
    }
    this._puzzleTexts.forEach(function (t) {
      if (t) t.destroy();
    });
    this._puzzleTexts = [];
    this._puzzleMessage = '';
  };

  /**
   * Show a hint for the current puzzle if the player has failed enough times.
   * @param {string} puzzleType - 'suono', 'colore', or 'forma'
   * @private
   */
  PensatoioScene.prototype._maybeShowHint = function (puzzleType) {
    if (this._puzzleAttempts >= MAX_ATTEMPTS_BEFORE_HINT) {
      var hints = HINT_TEXTS[puzzleType];
      if (hints) {
        var hintIndex = Math.min(
          this._puzzleAttempts - MAX_ATTEMPTS_BEFORE_HINT,
          hints.length - 1
        );
        this.dialogue.show([hints[hintIndex]]);
      }
    }
  };

  /**
   * Called when a puzzle is solved correctly.
   * Increments roomSolved, opens the corresponding door, returns to EXPLORE.
   * @param {number} roomIndex
   * @private
   */
  PensatoioScene.prototype._onPuzzleSolved = function (roomIndex) {
    this._roomSolved[roomIndex] = true;
    this._clearPuzzleUI();
    this._openDoor(roomIndex);
    this._state = STATE.EXPLORE;

    // Show brief success indicator
    var msg = this.add.text(480, 360, 'RISOLTO!', {
      fontFamily: 'QSci',
      fontSize: '12px',
      color: COL_UI_TEXT,
    }).setOrigin(0.5).setDepth(DEPTH_UI);

    var self = this;
    this.tweens.add({
      targets: msg,
      alpha: 0,
      y: 340,
      duration: 1500,
      ease: 'Power2',
      onComplete: function () { msg.destroy(); },
    });

    if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
      SoundManager.playSfx('sfxPickup');
    }

    // Check if all 3 puzzles are now solved
    if (this._roomSolved[0] && this._roomSolved[1] && this._roomSolved[2]) {
      // Show message about the boss
      this.time.delayedCall(1000, function () {
        var bossMsg = self.add.text(480, 300, 'Il Guardiano del Pensatoio si risveglia...', {
          fontFamily: 'QSci',
          fontSize: '9px',
          color: COL_HINT,
        }).setOrigin(0.5).setDepth(DEPTH_UI);

        self.tweens.add({
          targets: bossMsg,
          alpha: 0,
          duration: 3000,
          onComplete: function () { bossMsg.destroy(); },
        });
      });
    }
  };

  /**
   * Generate a random sequence of indices for puzzles.
   * @param {number} length
   * @returns {number[]}
   * @private
   */
  PensatoioScene.prototype._generateSequence = function (length) {
    var seq = [];
    for (var i = 0; i < length; i++) {
      seq.push(Math.floor(Math.random() * 4));
    }
    return seq;
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  SUONO Puzzle (Simon-says)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Start the sound puzzle.
   * Generates a sequence and shows the 4 colored tile options.
   * @private
   */
  PensatoioScene.prototype._startPuzzleSuono = function () {
    this._state = STATE.PUZZLE_SUONO;
    this._puzzlePhase = PUZZLE_PHASE.INTRO;
    this._puzzleAttempts = 0;
    this._puzzleInputLock = false;

    // Generate sequence
    var seqLen = SEQUENCE_MIN + Math.floor(Math.random() * (SEQUENCE_MAX - SEQUENCE_MIN + 1));
    this._puzzleSequence = this._generateSequence(seqLen);

    this._showPuzzleSuonoUI();
    this._showPuzzleMessage('Enigma del SUONO: ripeti la sequenza con i tasti 1-4', 3000);
  };

  /**
   * Show the SUONO puzzle UI (4 colored boxes with numbers).
   * @private
   */
  PensatoioScene.prototype._showPuzzleSuonoUI = function () {
    this._puzzleGfx = this.add.graphics();
    this._puzzleGfx.setDepth(DEPTH_PUZZLE_BG);

    // Background overlay
    this._puzzleGfx.fillStyle(0x000000, 0.6);
    this._puzzleGfx.fillRect(0, 480, 960, 240);

    // Title
    var title = this.add.text(480, 490, 'ENIGMA DEL SUONO', {
      fontFamily: 'QSci',
      fontSize: '10px',
      color: COL_UI_TEXT,
    }).setOrigin(0.5).setDepth(DEPTH_PUZZLE);
    this._puzzleTexts.push(title);

    // 4 colored boxes
    var boxW = 60;
    var boxH = 40;
    var gap = 16;
    var totalW = 4 * boxW + 3 * gap;
    var startX = (960 - totalW) / 2;
    var boxY = 530;

    this._puzzleBoxes = [];
    for (var i = 0; i < 4; i++) {
      var bx = startX + i * (boxW + gap);
      var gfx = this.add.graphics();
      gfx.fillStyle(PUZZLE_COLORS[i], 0.8);
      gfx.fillRoundedRect(bx, boxY, boxW, boxH, 4);
      gfx.lineStyle(1, 0xffffff, 0.3);
      gfx.strokeRoundedRect(bx, boxY, boxW, boxH, 4);
      gfx.setDepth(DEPTH_PUZZLE);
      this._puzzleTexts.push(gfx);

      var numLabel = this.add.text(bx + boxW / 2, boxY + boxH / 2, '' + (i + 1), {
        fontFamily: 'QSci',
        fontSize: '16px',
        color: '#ffffff',
      }).setOrigin(0.5).setDepth(DEPTH_PUZZLE);
      this._puzzleTexts.push(numLabel);

      this._puzzleBoxes.push({
        gfx: gfx,
        label: numLabel,
        x: bx,
        y: boxY,
        w: boxW,
        h: boxH,
        color: PUZZLE_COLORS[i],
      });
    }
  };

  /**
   * Update the SUONO puzzle state machine.
   * @param {number} time
   * @param {number} delta
   * @private
   */
  PensatoioScene.prototype._updateSuonoPuzzle = function (time, delta) {
    switch (this._puzzlePhase) {
      case PUZZLE_PHASE.INTRO:
        // After a short delay, start showing the sequence
        if (!this._introTimer) {
          var self = this;
          this._introTimer = this.time.delayedCall(1500, function () {
            self._startShowingSequence();
          });
        }
        break;

      case PUZZLE_PHASE.SHOWING:
        this._updateSequenceShowing(time, delta);
        break;

      case PUZZLE_PHASE.INPUT:
        this._handlePuzzleInput(time, delta);
        break;

      case PUZZLE_PHASE.CORRECT:
        // Brief delay then mark solved
        if (!this._resultTimer) {
          var self = this;
          this._resultTimer = this.time.delayedCall(800, function () {
            self._onPuzzleSolved(0);
          });
        }
        break;

      case PUZZLE_PHASE.WRONG:
        // Brief delay then retry
        if (!this._resultTimer) {
          var self = this;
          this._resultTimer = this.time.delayedCall(1200, function () {
            self._retryPuzzle();
          });
        }
        break;
    }
  };

  /**
   * Start showing the puzzle sequence to the player.
   * @private
   */
  PensatoioScene.prototype._startShowingSequence = function () {
    this._puzzlePhase = PUZZLE_PHASE.SHOWING;
    this._showIndex = 0;
    this._showTimer = 0;
    this._isShowing = true;
    this._puzzleInputLock = true;
  };

  /**
   * Update the sequence display animation (highlight each element in turn).
   * @param {number} time
   * @param {number} delta
   * @private
   */
  PensatoioScene.prototype._updateSequenceShowing = function (time, delta) {
    this._showTimer += delta;

    // Each element shown for 500ms, with 200ms gap
    var SHOW_DURATION = 500;
    var GAP_DURATION = 200;
    var totalSlot = SHOW_DURATION + GAP_DURATION;

    var slotPos = this._showTimer % totalSlot;
    var currentIdx = Math.floor(this._showTimer / totalSlot);

    if (currentIdx >= this._puzzleSequence.length) {
      // Done showing — switch to input phase
      this._puzzlePhase = PUZZLE_PHASE.INPUT;
      this._puzzleInputIdx = 0;
      this._isShowing = false;
      this._puzzleInputLock = false;
      // Reset box highlights
      this._resetBoxHighlights();
      this._showPuzzleMessage('Ora ripeti la sequenza! (tasti 1-4)', 0);
      return;
    }

    // Highlight the current element
    this._resetBoxHighlights();
    if (slotPos < SHOW_DURATION) {
      var seqVal = this._puzzleSequence[currentIdx];
      this._highlightBox(seqVal, true);

      // Play the corresponding note
      if (slotPos < 50 && typeof SoundManager !== 'undefined' && SoundManager.playNote) {
        SoundManager.playNote(PUZZLE_NOTES[seqVal], 0.3, 'square');
      }
    }
  };

  /**
   * Reset all puzzle box highlights to default.
   * @private
   */
  PensatoioScene.prototype._resetBoxHighlights = function () {
    if (!this._puzzleBoxes) return;
    for (var i = 0; i < this._puzzleBoxes.length; i++) {
      this._highlightBox(i, false);
    }
  };

  /**
   * Highlight (or un-highlight) a puzzle box.
   * @param {number} index - 0-3
   * @param {boolean} highlight
   * @private
   */
  PensatoioScene.prototype._highlightBox = function (index, highlight) {
    if (!this._puzzleBoxes || index < 0 || index >= this._puzzleBoxes.length) return;
    var box = this._puzzleBoxes[index];
    box.gfx.clear();
    if (highlight) {
      box.gfx.fillStyle(0xffffff, 0.3);
      box.gfx.fillRoundedRect(box.x - 2, box.y - 2, box.w + 4, box.h + 4, 6);
      box.gfx.fillStyle(box.color, 1);
      box.gfx.fillRoundedRect(box.x, box.y, box.w, box.h, 4);
    } else {
      box.gfx.fillStyle(box.color, 0.8);
      box.gfx.fillRoundedRect(box.x, box.y, box.w, box.h, 4);
      box.gfx.lineStyle(1, 0xffffff, 0.3);
      box.gfx.strokeRoundedRect(box.x, box.y, box.w, box.h, 4);
    }
  };

  /**
   * Handle player input during puzzle input phase.
   * @param {number} time
   * @param {number} delta
   * @private
   */
  PensatoioScene.prototype._handlePuzzleInput = function (time, delta) {
    if (this._puzzleInputLock) return;

    // Check for number key presses (1-4)
    for (var i = 0; i < this.numKeys.length; i++) {
      if (Phaser.Input.Keyboard.JustDown(this.numKeys[i])) {
        this._processPuzzleInput(i);
        return;
      }
    }
  };

  /**
   * Process a single puzzle input value.
   * @param {number} value - 0-3 (the tile the player selected)
   * @private
   */
  PensatoioScene.prototype._processPuzzleInput = function (value) {
    if (this._puzzlePhase !== PUZZLE_PHASE.INPUT) return;

    // Play the note for feedback
    if (typeof SoundManager !== 'undefined' && SoundManager.playNote) {
      SoundManager.playNote(PUZZLE_NOTES[value], 0.2, 'square');
    }

    // Flash the box
    this._highlightBox(value, true);
    var self = this;
    this.time.delayedCall(200, function () {
      self._highlightBox(value, false);
    });

    // Check if correct
    if (value === this._puzzleSequence[this._puzzleInputIdx]) {
      this._puzzleInputIdx++;
      if (this._puzzleInputIdx >= this._puzzleSequence.length) {
        // Correct!
        this._puzzlePhase = PUZZLE_PHASE.CORRECT;
        this._resultTimer = null;
        this._puzzleInputLock = true;
        this._showPuzzleMessage('Corretto!', 800);
      }
    } else {
      // Wrong!
      this._puzzleAttempts++;
      this._puzzlePhase = PUZZLE_PHASE.WRONG;
      this._resultTimer = null;
      this._puzzleInputLock = true;
      this._showPuzzleMessage('Sbagliato! Riprova...', 1200);

      // Show hint after enough failures
      var self = this;
      this.time.delayedCall(100, function () {
        self._maybeShowHint('suono');
      });
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  COLORE Puzzle (Memory sequence)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Start the color puzzle.
   * @private
   */
  PensatoioScene.prototype._startPuzzleColore = function () {
    this._state = STATE.PUZZLE_COLORE;
    this._puzzlePhase = PUZZLE_PHASE.INTRO;
    this._puzzleAttempts = 0;
    this._puzzleInputLock = false;
    this._introTimer = null;
    this._resultTimer = null;

    // Generate sequence
    var seqLen = COLOR_SEQUENCE_LEN;
    this._puzzleSequence = this._generateSequence(seqLen);

    this._showPuzzleColoreUI();
    this._showPuzzleMessage('Enigma del COLORE: osserva la sequenza e ripetila!', 3000);
  };

  /**
   * Show the COLORE puzzle UI.
   * @private
   */
  PensatoioScene.prototype._showPuzzleColoreUI = function () {
    this._puzzleGfx = this.add.graphics();
    this._puzzleGfx.setDepth(DEPTH_PUZZLE_BG);

    // Background overlay
    this._puzzleGfx.fillStyle(0x000000, 0.6);
    this._puzzleGfx.fillRect(0, 480, 960, 240);

    // Title
    var title = this.add.text(480, 490, 'ENIGMA DEL COLORE', {
      fontFamily: 'QSci',
      fontSize: '10px',
      color: COL_UI_TEXT,
    }).setOrigin(0.5).setDepth(DEPTH_PUZZLE);
    this._puzzleTexts.push(title);

    // 4 colored squares (same layout as sound puzzle)
    var boxW = 60;
    var boxH = 40;
    var gap = 16;
    var totalW = 4 * boxW + 3 * gap;
    var startX = (960 - totalW) / 2;
    var boxY = 530;

    this._puzzleBoxes = [];
    for (var i = 0; i < 4; i++) {
      var bx = startX + i * (boxW + gap);
      var gfx = this.add.graphics();
      gfx.fillStyle(PUZZLE_COLORS[i], 0.8);
      gfx.fillRoundedRect(bx, boxY, boxW, boxH, 4);
      gfx.lineStyle(1, 0xffffff, 0.3);
      gfx.strokeRoundedRect(bx, boxY, boxW, boxH, 4);
      gfx.setDepth(DEPTH_PUZZLE);
      this._puzzleTexts.push(gfx);

      var numLabel = this.add.text(bx + boxW / 2, boxY + boxH / 2, '' + (i + 1), {
        fontFamily: 'QSci',
        fontSize: '16px',
        color: '#ffffff',
      }).setOrigin(0.5).setDepth(DEPTH_PUZZLE);
      this._puzzleTexts.push(numLabel);

      this._puzzleBoxes.push({
        gfx: gfx,
        label: numLabel,
        x: bx,
        y: boxY,
        w: boxW,
        h: boxH,
        color: PUZZLE_COLORS[i],
      });
    }
  };

  /**
   * Update the COLORE puzzle state machine.
   * @param {number} time
   * @param {number} delta
   * @private
   */
  PensatoioScene.prototype._updateColorePuzzle = function (time, delta) {
    switch (this._puzzlePhase) {
      case PUZZLE_PHASE.INTRO:
        if (!this._introTimer) {
          var self = this;
          this._introTimer = this.time.delayedCall(1500, function () {
            self._startShowingSequence();
          });
        }
        break;

      case PUZZLE_PHASE.SHOWING:
        this._updateSequenceShowing(time, delta);
        break;

      case PUZZLE_PHASE.INPUT:
        this._handlePuzzleInput(time, delta);
        break;

      case PUZZLE_PHASE.CORRECT:
        if (!this._resultTimer) {
          var self = this;
          this._resultTimer = this.time.delayedCall(800, function () {
            self._onPuzzleSolved(1);
          });
        }
        break;

      case PUZZLE_PHASE.WRONG:
        if (!this._resultTimer) {
          var self = this;
          this._resultTimer = this.time.delayedCall(1200, function () {
            self._retryColorePuzzle();
          });
        }
        break;
    }
  };

  /**
   * Retry the color puzzle (same sequence, new attempt).
   * @private
   */
  PensatoioScene.prototype._retryColorePuzzle = function () {
    this._puzzlePhase = PUZZLE_PHASE.INTRO;
    this._puzzleInputLock = false;
    this._puzzleInputIdx = 0;
    this._introTimer = null;
    this._resultTimer = null;
    this._showTimer = 0;
    this._showIndex = 0;
    this._isShowing = false;

    this._showPuzzleMessage('Osserva di nuovo attentamente...', 2000);

    var self = this;
    this.time.delayedCall(2500, function () {
      self._startShowingSequence();
    });
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  FORMA Puzzle (Find the odd one out)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Start the shape puzzle.
   * @private
   */
  PensatoioScene.prototype._startPuzzleForma = function () {
    this._state = STATE.PUZZLE_FORMA;
    this._puzzlePhase = PUZZLE_PHASE.INTRO;
    this._puzzleAttempts = 0;
    this._puzzleInputLock = false;
    this._introTimer = null;
    this._resultTimer = null;

    this._showPuzzleFormaUI();
    this._showPuzzleMessage('Enigma della FORMA: trova il glifo diverso! (Frecce per muoverti, Z per confermare)', 4000);
  };

  /**
   * Show the FORMA puzzle UI (5×5 grid of glyphs).
   * @private
   */
  PensatoioScene.prototype._showPuzzleFormaUI = function () {
    this._clearPuzzleUI();

    this._puzzleGfx = this.add.graphics();
    this._puzzleGfx.setDepth(DEPTH_PUZZLE_BG);

    // Background overlay
    this._puzzleGfx.fillStyle(0x000000, 0.7);
    this._puzzleGfx.fillRect(0, 0, 960, 720);

    // Title
    var title = this.add.text(480, 40, 'ENIGMA DELLA FORMA', {
      fontFamily: 'QSci',
      fontSize: '10px',
      color: COL_UI_TEXT,
    }).setOrigin(0.5).setDepth(DEPTH_PUZZLE);
    this._puzzleTexts.push(title);

    // Generate grid
    var normalGlyph = SHAPE_GLYPHS[Math.floor(Math.random() * SHAPE_GLYPHS.length)];
    var oddGlyph = SHAPE_GLYPHS[Math.floor(Math.random() * SHAPE_GLYPHS.length)];
    // Make sure they're different
    while (oddGlyph === normalGlyph) {
      oddGlyph = SHAPE_GLYPHS[Math.floor(Math.random() * SHAPE_GLYPHS.length)];
    }

    var oddX = Math.floor(Math.random() * GRID_SIZE);
    var oddY = Math.floor(Math.random() * GRID_SIZE);

    this._normalGlyph = normalGlyph;
    this._oddGlyph = oddGlyph;
    this._oddOneOut = { x: oddX, y: oddY };
    this._gridCursor = { x: Math.floor(GRID_SIZE / 2), y: Math.floor(GRID_SIZE / 2) };

    // Render the grid
    var cellSize = 48;
    var gridW = GRID_SIZE * cellSize;
    var gridH = GRID_SIZE * cellSize;
    var gridOffsetX = (960 - gridW) / 2;
    var gridOffsetY = (720 - gridH) / 2 + 20;

    this._gridOffsetX = gridOffsetX;
    this._gridOffsetY = gridOffsetY;
    this._cellSize = cellSize;

    this._gridCells = [];

    for (var gy = 0; gy < GRID_SIZE; gy++) {
      for (var gx = 0; gx < GRID_SIZE; gx++) {
        var isOdd = (gx === oddX && gy === oddY);
        var glyph = isOdd ? oddGlyph : normalGlyph;
        var cx = gridOffsetX + gx * cellSize + cellSize / 2;
        var cy = gridOffsetY + gy * cellSize + cellSize / 2;
        var color = isOdd ? '#e63323' : COL_UI_TEXT;

        var txt = this.add.text(cx, cy, glyph, {
          fontFamily: 'QSciIcon',
          fontSize: '24px',
          color: color,
        }).setOrigin(0.5).setDepth(DEPTH_PUZZLE);
        this._puzzleTexts.push(txt);

        // Background cell
        var bg = this.add.graphics();
        bg.fillStyle(0x000000, 0.5);
        bg.fillRect(gridOffsetX + gx * cellSize + 2, gridOffsetY + gy * cellSize + 2, cellSize - 4, cellSize - 4);
        bg.lineStyle(1, 0x66c1bf, 0.3);
        bg.strokeRect(gridOffsetX + gx * cellSize + 2, gridOffsetY + gy * cellSize + 2, cellSize - 4, cellSize - 4);
        bg.setDepth(DEPTH_PUZZLE - 1);
        this._puzzleTexts.push(bg);

        this._gridCells.push({
          x: gx,
          y: gy,
          isOdd: isOdd,
          glyph: glyph,
          bg: bg,
          text: txt,
        });
      }
    }

    // Cursor highlight
    this._cursorGfx = this.add.graphics();
    this._cursorGfx.setDepth(DEPTH_PUZZLE + 1);
    this._puzzleTexts.push(this._cursorGfx);
    this._updateGridCursor();

    // Instructions
    var instr = this.add.text(480, 670, 'USO LE FRECCE PER MUOVERTI, Z PER CONFERMARE', {
      fontFamily: 'QSci',
      fontSize: '7px',
      color: COL_HINT,
    }).setOrigin(0.5).setDepth(DEPTH_PUZZLE);
    this._puzzleTexts.push(instr);
  };

  /**
   * Update the grid cursor visual position.
   * @private
   */
  PensatoioScene.prototype._updateGridCursor = function () {
    if (!this._cursorGfx) return;
    this._cursorGfx.clear();

    var cx = this._gridCursor.x;
    var cy = this._gridCursor.y;
    var ox = this._gridOffsetX + cx * this._cellSize;
    var oy = this._gridOffsetY + cy * this._cellSize;

    this._cursorGfx.lineStyle(2, 0xffffff, 0.9);
    this._cursorGfx.strokeRect(ox + 2, oy + 2, this._cellSize - 4, this._cellSize - 4);
  };

  /**
   * Update the FORMA puzzle state machine.
   * @param {number} time
   * @param {number} delta
   * @private
   */
  PensatoioScene.prototype._updateFormaPuzzle = function (time, delta) {
    switch (this._puzzlePhase) {
      case PUZZLE_PHASE.INTRO:
        if (!this._introTimer) {
          var self = this;
          this._introTimer = this.time.delayedCall(2000, function () {
            self._puzzlePhase = PUZZLE_PHASE.INPUT;
            self._puzzleInputLock = false;
          });
        }
        break;

      case PUZZLE_PHASE.INPUT:
        this._handleFormaInput(time, delta);
        break;

      case PUZZLE_PHASE.CORRECT:
        if (!this._resultTimer) {
          var self = this;
          this._resultTimer = this.time.delayedCall(800, function () {
            self._onPuzzleSolved(2);
          });
        }
        break;

      case PUZZLE_PHASE.WRONG:
        if (!this._resultTimer) {
          var self = this;
          this._resultTimer = this.time.delayedCall(1200, function () {
            self._retryFormaPuzzle();
          });
        }
        break;
    }
  };

  /**
   * Handle input for the shape puzzle (arrow keys + confirm key).
   * @param {number} time
   * @param {number} delta
   * @private
   */
  PensatoioScene.prototype._handleFormaInput = function (time, delta) {
    if (this._puzzleInputLock) return;

    // Cursor movement
    if (Phaser.Input.Keyboard.JustDown(this.cursors.left) || Phaser.Input.Keyboard.JustDown(this.wasd.left)) {
      this._gridCursor.x = Math.max(0, this._gridCursor.x - 1);
      this._updateGridCursor();
    }
    if (Phaser.Input.Keyboard.JustDown(this.cursors.right) || Phaser.Input.Keyboard.JustDown(this.wasd.right)) {
      this._gridCursor.x = Math.min(GRID_SIZE - 1, this._gridCursor.x + 1);
      this._updateGridCursor();
    }
    if (Phaser.Input.Keyboard.JustDown(this.cursors.up) || Phaser.Input.Keyboard.JustDown(this.wasd.up)) {
      this._gridCursor.y = Math.max(0, this._gridCursor.y - 1);
      this._updateGridCursor();
    }
    if (Phaser.Input.Keyboard.JustDown(this.cursors.down) || Phaser.Input.Keyboard.JustDown(this.wasd.down)) {
      this._gridCursor.y = Math.min(GRID_SIZE - 1, this._gridCursor.y + 1);
      this._updateGridCursor();
    }

    // Confirm selection
    if (Phaser.Input.Keyboard.JustDown(this.actionKeys.confirm) || Phaser.Input.Keyboard.JustDown(this.actionKeys.interact)) {
      this._processFormaSelection();
    }
  };

  /**
   * Process the player's selection in the shape puzzle.
   * @private
   */
  PensatoioScene.prototype._processFormaSelection = function () {
    if (this._puzzlePhase !== PUZZLE_PHASE.INPUT) return;
    this._puzzleInputLock = true;

    var cx = this._gridCursor.x;
    var cy = this._gridCursor.y;

    if (cx === this._oddOneOut.x && cy === this._oddOneOut.y) {
      // Correct!
      this._puzzlePhase = PUZZLE_PHASE.CORRECT;
      this._resultTimer = null;
      this._showPuzzleMessage('Corretto! Hai trovato il diverso!', 800);
    } else {
      // Wrong!
      this._puzzleAttempts++;
      this._puzzlePhase = PUZZLE_PHASE.WRONG;
      this._resultTimer = null;
      this._showPuzzleMessage('Sbagliato! Non - quello giusto...', 1200);

      var self = this;
      this.time.delayedCall(100, function () {
        self._maybeShowHint('forma');
      });
    }
  };

  /**
   * Retry the shape puzzle (new grid).
   * @private
   */
  PensatoioScene.prototype._retryFormaPuzzle = function () {
    this._clearPuzzleUI();
    this._puzzlePhase = PUZZLE_PHASE.INTRO;
    this._puzzleInputLock = false;
    this._introTimer = null;
    this._resultTimer = null;

    this._showPuzzleFormaUI();
    this._showPuzzleMessage('Nuova griglia! Trova il glifo diverso.', 2500);

    var self = this;
    this._introTimer = this.time.delayedCall(3000, function () {
      self._puzzlePhase = PUZZLE_PHASE.INPUT;
      self._puzzleInputLock = false;
    });
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Puzzle Common Helpers
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Show a puzzle instruction/status message.
   * @param {string} msg
   * @param {number} [duration=0] - 0 means persistent (no auto-hide).
   * @private
   */
  PensatoioScene.prototype._showPuzzleMessage = function (msg, duration) {
    this._puzzleMessage = msg;

    // Remove old message text
    if (this._messageText) {
      this._messageText.destroy();
    }

    this._messageText = this.add.text(480, 610, msg, {
      fontFamily: 'QSci',
      fontSize: '8px',
      color: COL_UI_ACTION,
      align: 'center',
      wordWrap: { width: 800 },
    }).setOrigin(0.5).setDepth(DEPTH_PUZZLE);

    if (duration && duration > 0) {
      var self = this;
      this.time.delayedCall(duration, function () {
        if (self._messageText) {
          self._messageText.destroy();
          self._messageText = null;
        }
      });
    }
  };

  /**
   * Retry the sound puzzle (same sequence, new attempt).
   * @private
   */
  PensatoioScene.prototype._retryPuzzle = function () {
    this._puzzlePhase = PUZZLE_PHASE.INTRO;
    this._puzzleInputLock = false;
    this._puzzleInputIdx = 0;
    this._introTimer = null;
    this._resultTimer = null;
    this._showTimer = 0;
    this._showIndex = 0;
    this._isShowing = false;

    this._showPuzzleMessage('Ascolta di nuovo...', 2000);

    var self = this;
    this.time.delayedCall(2500, function () {
      self._startShowingSequence();
    });
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Boss Fight — Guardiano del Pensatoio
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Start the boss fight against the Guardiano del Pensatoio.
   * Uses CombatEngine for Undertale-style turn-based combat.
   * @private
   */
  PensatoioScene.prototype._startBossFight = function () {
    this._state = STATE.BOSS;

    // Lock player movement
    this._moveTimer = 99999;

    // Dialogue intro
    var self = this;
    this.dialogue.show([
      { speaker: 'Guardiano', text: 'Sei riuscito a superare i miei enigmi...' },
      { speaker: 'Guardiano', text: 'Ma il PENSIERO non si sconfigge con i puzzle. Si sconfigge con la VOLONT - !' },
      { speaker: 'Guardiano', text: 'Preparati allo scontro finale!' },
    ], null, function () {
      self._initiateCombat();
    });
  };

  /**
   * Initialize the CombatEngine for the boss fight.
   * @private
   */
  PensatoioScene.prototype._initiateCombat = function () {
    // Prepare player data for CombatEngine
    var combatPlayer = {
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      tools: this.player.tools || [],
      ideas: this.player.ideas || [],
      items: { Pozione: 2, SuperPozione: 1, BombaAttrezzo: 1 },
    };

    // Boss enemy — 4 phases, start at phase 1
    var bossEnemy = {
      name: PHASE_NAMES[0],
      maxHp: BOSS_MAX_HP,
      hp: BOSS_MAX_HP,
      atk: BOSS_ATK_P1,
    };

    this._combat = new CombatEngine(combatPlayer, [bossEnemy], {
      onVictory: function () { self._onBossVictory(); },
      onDefeat: function () { self._onBossDefeat(); },
    });

    // Save combat data reference for HP sync
    this._playerCombatData = combatPlayer;
    this._bossPhase = 1;

    // Show combat UI
    this._showCombatUI();
    this._showCombatMessage('Il Guardiano del Pensatoio ti attacca!', 3000);
  };

  /**
   * Handle combat update loop.
   * @param {number} time
   * @param {number} delta
   * @private
   */
  PensatoioScene.prototype._handleCombat = function (time, delta) {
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
          var self = this;
          this._hideCombatActions();
          this._showCombatMessage('Schiva! (WASD per muoverti)', 1500);
          this._combat.startEnemyTurn();
          this._enemyTurnTimer = 0;
        } else {
          this._updateEnemyDodge(time, delta);
        }
        break;
      case 'victory':
        if (this._combat.phase === 'victory' && !this._victoryProcessed) {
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
   * Each phase changes boss name, ATK, and attack pattern message.
   * @private
   */
  PensatoioScene.prototype._checkPhaseTransition = function () {
    if (!this._combat || !this._combat.enemies || this._combat.enemies.length === 0) return;
    var boss = this._combat.enemies[0];
    var ratio = boss.hp / boss.maxHp;

    if (ratio <= PHASE4_MS_THRESHOLD && this._bossPhase < 4) {
      this._bossPhase = 4;
      boss.atk = BOSS_ATK_P4;
      boss.name = PHASE_NAMES[3];
      if (this._bossNameText) this._bossNameText.setText(PHASE_NAMES[3]);
      this._showCombatMessage('FASE 4: Abisso — Schermo diviso! Attento ai pattern nascosti!', 3000);
      this._updateBossHpBar();
    } else if (ratio <= PHASE3_MS_THRESHOLD && this._bossPhase < 3) {
      this._bossPhase = 3;
      boss.atk = BOSS_ATK_P3;
      boss.name = PHASE_NAMES[2];
      if (this._bossNameText) this._bossNameText.setText(PHASE_NAMES[2]);
      this._showCombatMessage('FASE 3: Distorsione — I proiettili cambiano direzione!', 3000);
      this._updateBossHpBar();
    } else if (ratio <= PHASE2_MS_THRESHOLD && this._bossPhase < 2) {
      this._bossPhase = 2;
      boss.atk = BOSS_ATK_P2;
      boss.name = PHASE_NAMES[1];
      if (this._bossNameText) this._bossNameText.setText(PHASE_NAMES[1]);
      this._showCombatMessage('FASE 2: Enigma mentale — Pattern offuscati!', 3000);
      this._updateBossHpBar();
    }
  };

  /**
   * Handle player action selection during combat.
   * @param {number} time
   * @param {number} delta
   * @private
   */
  PensatoioScene.prototype._handlePlayerAction = function (time, delta) {
    if (this._actionLock) return;

    if (Phaser.Input.Keyboard.JustDown(this.actionKeys.confirm)) {
      // ATTACK
      this._actionLock = true;
      this._showCombatMessage('Attacco in corso!', 500);
      var result = this._combat.doAttack(0);
      if (result) {
        this._showCombatMessage(result.message || 'Attacco eseguito!', 2000);
        this._updateBossHpBar();
      }
      this._actionLock = false;
      this._enemyTurnStarted = false;
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(this.wasd.left) || Phaser.Input.Keyboard.JustDown(this.cursors.left)) {
      // DEFEND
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
  PensatoioScene.prototype._updateEnemyDodge = function (time, delta) {
    this._enemyTurnTimer += delta;

    // Handle dodge movement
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

    // Auto-resolve after duration
    if (this._enemyTurnTimer >= 1500) {
      var result = this._combat.resolveDodge();
      if (result) {
        this._showCombatMessage(result.message || 'Subisci ' + result.damage + ' danni!', 2000);
      }

      // Sync HP back
      if (this._playerCombatData) {
        this.player.hp = this._playerCombatData.hp;
      }

      // Check defeat
      if (this._combat.phase === 'defeat') {
        this._combat.active = false;
        this._onBossDefeat();
        return;
      }

      // Back to player turn
      this._enemyTurnStarted = false;
      this._showCombatActions();
      this._showCombatMessage('Il tuo turno! Z=ATTACCA, X=DIFENDI', 2000);
    }
  };

  // ── Combat UI ─────────────────────────────────────────────────────────

  /**
   * Create combat UI elements.
   * @private
   */
  PensatoioScene.prototype._showCombatUI = function () {
    // Combat status message
    this._combatMsg = this.add.text(480, 16, '', {
      fontFamily: 'QSci',
      fontSize: '8px',
      color: COL_UI_TEXT,
      align: 'center',
    }).setOrigin(0.5, 0).setDepth(DEPTH_UI);

    // Action bar
    this._actionBarBg = this.add.rectangle(480, 700, 960, 40, 0x302d2e, 0.85)
      .setOrigin(0.5).setDepth(DEPTH_UI);
    this._actionText = this.add.text(480, 700, '', {
      fontFamily: 'QSci',
      fontSize: '9px',
      color: COL_UI_ACTION,
      align: 'center',
    }).setOrigin(0.5).setDepth(DEPTH_UI + 1);

    // Boss HP bar
    var barW = 200;
    var barH = 6;
    var barX = 480 - barW / 2;
    var barY = 36;

    this._bossHpBarBg = this.add.rectangle(barX, barY, barW, barH, 0x302d2e)
      .setOrigin(0, 0.5).setDepth(DEPTH_UI);
    this._bossHpBar = this.add.rectangle(barX, barY, barW, barH, 0xe63323)
      .setOrigin(0, 0.5).setDepth(DEPTH_UI);
    this._bossHpBarMaxW = barW;

    // Boss name label
    this._bossNameText = this.add.text(480, 24, 'GUARDIANO DEL PENSATOIO', {
      fontFamily: 'QSci',
      fontSize: '7px',
      color: COL_UI_TEXT,
    }).setOrigin(0.5).setDepth(DEPTH_UI);

    this._showCombatActions();
  };

  /**
   * Show combat action buttons.
   * @private
   */
  PensatoioScene.prototype._showCombatActions = function () {
    this._actionText.setText('Z: ATTACCA | X: DIFENDI');
    this._actionText.setVisible(true);
    this._actionBarBg.setVisible(true);
  };

  /**
   * Hide combat action buttons.
   * @private
   */
  PensatoioScene.prototype._hideCombatActions = function () {
    this._actionText.setVisible(false);
    this._actionBarBg.setVisible(false);
  };

  /**
   * Show a combat message.
   * @param {string} msg
   * @param {number} [duration=2000]
   * @private
   */
  PensatoioScene.prototype._showCombatMessage = function (msg, duration) {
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
   * Hide all combat UI.
   * @private
   */
  PensatoioScene.prototype._hideCombatUI = function () {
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
  PensatoioScene.prototype._updateBossHpBar = function () {
    if (!this._combat || !this._combat.enemies || this._combat.enemies.length === 0) return;
    var boss = this._combat.enemies[0];
    if (!boss || !this._bossHpBar) return;
    var ratio = Math.max(0, boss.hp / boss.maxHp);
    this._bossHpBar.setSize(Math.max(0, this._bossHpBarMaxW * ratio), 6);
  };

  // ── Boss Victory / Defeat ────────────────────────────────────────────

  /**
   * Handle boss defeat (victory for player).
   * @private
   */
  PensatoioScene.prototype._onBossVictory = function () {
    if (this._victoryProcessed) return;
    this._victoryProcessed = true;

    this._hideCombatUI();

    // Sync HP back
    if (this._playerCombatData) {
      this.player.hp = this._playerCombatData.hp;
    }

    var self = this;

    // Victory dialogue
    this.dialogue.show([
      { speaker: 'Sistema', text: 'Il Guardiano del Pensatoio - stato sconfitto!' },
      { speaker: 'Sistema', text: 'Le nebbie si diradano... La luce penetra nell\'oscurit - ...' },
      { speaker: 'Sistema', text: 'Hai completato il PENSATOIO. La tua mente - libera.' },
    ], null, function () {
      self._onFinalVictory();
    });
  };

  /**
   * Handle final victory - spawn portal back.
   * @private
   */
  PensatoioScene.prototype._onFinalVictory = function () {
    // Mark space + boss complete
    if (typeof GameStateManager !== 'undefined' && GameStateManager.completeSpace) {
      GameStateManager.completeSpace(SPACES.PENSATOIO);
    }
    if (typeof GameStateManager !== 'undefined' && GameStateManager.setBossDefeated) {
      GameStateManager.setBossDefeated(SPACES.PENSATOIO);
    }

    // Sync player HP
    if (this._playerCombatData) {
      this.player.hp = this._playerCombatData.hp;
    }

    // Transition to EndingScene
    var self = this;
    this.time.delayedCall(1500, function () {
      if (!self._transitioning) {
        self._transitioning = true;
        self.cameraMgr.transitionTo('EndingScene');
      }
    });
  };

  /**
   * Handle player defeat - transition back to hub.
   * @private
   */
  PensatoioScene.prototype._onBossDefeat = function () {
    if (this._defeated) return;
    this._defeated = true;

    this._hideCombatUI();

    var self = this;
    this._showCombatMessage('Sei stato sconfitto...', 2000);

    this.time.delayedCall(2500, function () {
      if (!self._transitioning) {
        self._transitioning = true;
        self.cameraMgr.transitionTo('HubScene', {
          entryPoint: { x: 22, y: 6 },
        });
      }
    });
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Export
  // ═══════════════════════════════════════════════════════════════════════════

  window.PensatoioScene = PensatoioScene;
})();

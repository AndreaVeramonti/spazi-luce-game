/**
 * Spazi Luce - TrasformazioneScene (Boss Battle Arena)
 * ======================================================
 * Fixed arena for a 3-phase boss battle against the Guardiano
 * della Trasformazione. Uses CombatEngine for turn-based combat,
 * DialogueEngine for cutscenes, and awards MEDAGLIA on victory.
 *
 * Exposed as window.TrasformazioneScene - no module system (IIFE pattern).
 *
 * @file
 */
(function () {
  'use strict';

  // -- Constants -------------------------------------------------------------

  /** Map width in tiles. */
  var MAP_W = 20;
  /** Map height in tiles. */
  var MAP_H = 14;
  /** Player spawn x (bottom center). */
  var SPAWN_X = 10;
  /** Player spawn y. */
  var SPAWN_Y = 12;
  /** Boss position x (arena center). */
  var BOSS_X = 10;
  /** Boss position y. */
  var BOSS_Y = 6;
  /** Return portal position x. */
  var PORTAL_X = 10;
  /** Return portal position y. */
  var PORTAL_Y = 12;

  var DEPTH_TILE = 0;
  var DEPTH_PORTAL = 3;
  var DEPTH_BOSS = 8;
  var DEPTH_UI = 20;
  var DEPTH_CUTSCENE = 50;

  /** Boss max HP. */
  var BOSS_MAX_HP = 30;
  /** Boss ATK in phase 1 (100%-51% HP). */
  var BOSS_ATK_P1 = 5;
  /** Boss ATK in phase 2 (50%-26% HP). */
  var BOSS_ATK_P2 = 7;
  /** Boss ATK in phase 3 (25%-0% HP). */
  var BOSS_ATK_P3 = 10;
  /** Minion max HP. */
  var MINION_HP = 8;
  /** Minion ATK. */
  var MINION_ATK = 3;
  /** Number of minions spawned in phase 2. */
  var MINION_COUNT_P2 = 1;
  /** Number of minions spawned in phase 3. */
  var MINION_COUNT_P3 = 2;

  /** Movement cooldown (ms). */
  var MOVE_COOLDOWN = 120;
  /** Distance to trigger boss combat. */
  var BOSS_TRIGGER_DIST = 2;
  /** Duration of enemy dodge phase (auto-resolve). */
  var ENEMY_TURN_MS = 1500;

  // Colors
  var COL_FLOOR = 0x3a0000;
  var COL_FLOOR_ALT = 0x4a0000;
  var COL_WALL = 0x302d2e;
  var COL_BOSS = '#e63323';
  var COL_MINION = '#f6b1a6';
  var COL_PORTAL = 0xcacc84;
  var COL_UI_BG = 0x302d2e;
  var COL_UI_TEXT = '#cacc84';
  var COL_UI_ACTION = '#f6f5ee';

  /** Scene states for the finite state machine. */
  var STATE = {
    /** Player can walk toward the boss. */
    PRE_BATTLE: 'pre_battle',
    /** Pre-battle dialogue is playing. */
    CUTSCENE: 'cutscene',
    /** Turn-based combat via CombatEngine is active. */
    COMBAT: 'combat',
    /** Post-battle cutscene after victory. */
    VICTORY_CUTSCENE: 'victory_cutscene',
    /** Portal active, player can return to HubScene. */
    DONE: 'done',
  };

  /** Boss phase thresholds (HP ratios). */
  var PHASE_2_THRESHOLD = 0.50;
  var PHASE_3_THRESHOLD = 0.25;

  // -- Pre-battle dialogue lines ---------------------------------------------

  var PRE_BATTLE_LINES = [
    { speaker: 'Guardiano', text: 'Cos- sei finalmente arrivato fin qui...' },
    { speaker: 'Guardiano', text: 'Il tuo coraggio ti ha portato lontano, portatore di Luce.' },
    { speaker: 'Guardiano', text: 'Ma la TRASFORMAZIONE - il confine che non potrai mai varcare.' },
    { speaker: 'Guardiano', text: 'Questo - il tuo ultimo passo. Preparati a soccombere!' },
  ];

  // -- Victory dialogue lines ------------------------------------------------

  var VICTORY_LINES = [
    { speaker: 'Sistema', text: 'Il Guardiano della TRASFORMAZIONE - stato sconfitto...' },
    { speaker: 'Sistema', text: 'Lo spazio intorno a te si distorce e si rinnova...' },
    { speaker: 'Sistema', text: 'Hai ottenuto la MEDAGLIA! Il sigillo si - spezzato!' },
  ];

  // -- Constructor -----------------------------------------------------------

  /**
   * Create the TrasformazioneScene.
   * Phaser.Scene with key 'TrasformazioneScene'.
   * @constructor
   */
  function TrasformazioneScene() {
    Phaser.Scene.call(this, { key: 'TrasformazioneScene' });
  }

  TrasformazioneScene.prototype = Object.create(Phaser.Scene.prototype);
  TrasformazioneScene.prototype.constructor = TrasformazioneScene;

  // -- create ----------------------------------------------------------------

  /**
   * Phaser create lifecycle hook.
   * Initialises tilemap, player, boss visual, dialogue, and combat state.
   *
   * @param {object} [data] - Scene data (entryPoint, _fadeIn).
   */
  TrasformazioneScene.prototype.create = function (data) {
    var self = this;

    if (data && data._fadeIn) {
      CameraManager.fadeInFromTransition(this);
    }

    this.mapW = MAP_W;
    this.mapH = MAP_H;

    // Generate arena tilemap
    this.tileMap = generateTileMap(MAP_W, MAP_H, SPACES.TRASFORMAZIONE);
    this._prepareMap();

    // Systems
    this.cameraMgr = new CameraManager(this);

    // Player at spawn or entry point
    var sx = (data && data.entryPoint && data.entryPoint.x) || SPAWN_X;
    var sy = (data && data.entryPoint && data.entryPoint.y) || SPAWN_Y;
    this.player = new Player(this, sx, sy);

    // Dialogue engine
    this.dialogue = new DialogueEngine(this);

    // State
    this._state = STATE.PRE_BATTLE;
    this._bossPhase = 1;
    this._combat = null;
    this._enemyTurnStarted = false;
    this._enemyTurnTimer = 0;
    this._moveTimer = 0;
    this._transitioning = false;
    this._victoryProcessed = false;
    this._actionLock = false;
    this._defeated = false;

    // Tilemap graphics (stored for partial redraws)
    this._tileGfx = this.add.graphics();
    this._renderTilemap();

    // Boss visual
    this._createBossVisual();

    // Combat UI container (hidden by default)
    this._createCombatUI();

    // Input
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = {
      up:    this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      down:  this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      left:  this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      right: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
    };
    this.actionKeys = {
      attack: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Z),
      defend: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.X),
      item:   this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.C),
      idea:   this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.V),
    };

    // Start pre-battle cutscene after a short delay
    this.time.delayedCall(600, function () {
      self._startPreBattleCutscene();
    });

    // Music
    if (typeof SoundManager !== 'undefined' && SoundManager.playMusic) {
      SoundManager.playMusic('musicTrasformazione');
    }

    // Cleanup on shutdown
    this.events.on('shutdown', function () {
      if (typeof SoundManager !== 'undefined' && SoundManager.stopMusic) {
        SoundManager.stopMusic();
      }
    });
  };

  // -- update ----------------------------------------------------------------

  /**
   * Phaser update lifecycle hook - runs every frame.
   * Dispatches to the correct handler based on current state.
   *
   * @param {number} time  - Game time in ms.
   * @param {number} delta - Frame delta in ms.
   */
  TrasformazioneScene.prototype.update = function (time, delta) {
    switch (this._state) {
      case STATE.PRE_BATTLE:
        this._handleMovement(delta);
        this._checkBossProximity();
        break;
      case STATE.COMBAT:
        this._handleCombat(delta);
        break;
      case STATE.DONE:
        this._handleMovement(delta);
        this._checkPortalBack();
        break;
      // CUTSCENE and VICTORY_CUTSCENE are handled by DialogueEngine callbacks
    }
  };

  // -- Map Preparation ------------------------------------------------------

  /**
   * Clear the boss arena: ensure spawn area, boss area, and portal tile
   * are walkable floor tiles.
   * @private
   */
  TrasformazioneScene.prototype._prepareMap = function () {
    var map = this.tileMap;
    var w = this.mapW;
    var h = this.mapH;

    function clearTile(x, y) {
      if (x >= 0 && x < w && y >= 0 && y < h) {
        map[y * w + x] = TILE_TYPES.FLOOR;
      }
    }

    // 3x3 safe zone around spawn
    for (var dy = -1; dy <= 1; dy++) {
      for (var dx = -1; dx <= 1; dx++) {
        clearTile(SPAWN_X + dx, SPAWN_Y + dy);
      }
    }

    // 3x3 boss arena center
    for (var dy = -2; dy <= 2; dy++) {
      for (var dx = -2; dx <= 2; dx++) {
        clearTile(BOSS_X + dx, BOSS_Y + dy);
      }
    }

    // Path between spawn and boss (vertical corridor)
    for (var py = BOSS_Y + 3; py < SPAWN_Y - 1; py++) {
      clearTile(SPAWN_X, py);
      clearTile(SPAWN_X - 1, py);
      clearTile(SPAWN_X + 1, py);
    }

    // Place portal back tile
    map[PORTAL_Y * w + PORTAL_X] = TILE_TYPES.PORTAL;
  };

  // -- Tilemap Rendering ----------------------------------------------------

  /**
   * Render (or re-render) the full tilemap via Phaser Graphics.
   * Uses a dark red/black palette for dramatic atmosphere.
   * @private
   */
  TrasformazioneScene.prototype._renderTilemap = function () {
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
          gfx.fillStyle(0x4a0000, 0.3);
          gfx.fillRect(px, py, s, 1);
          gfx.fillRect(px, py, 1, s);
        } else {
          // FLOOR / EMPTY - alternating dark red tones
          var shade = (x + y) % 2 === 0 ? COL_FLOOR : COL_FLOOR_ALT;
          gfx.fillStyle(shade, 1);
          gfx.fillRect(px, py, s, s);
        }
      }
    }

    gfx.setDepth(DEPTH_TILE);
  };

  // -- Boss Visual ----------------------------------------------------------

  /**
   * Create the boss visual at the center of the arena.
   * Rendered as a glyph 'T' in ROSSO with a darker accent.
   * @private
   */
  TrasformazioneScene.prototype._createBossVisual = function () {
    var cx = BOSS_X * TILE_SIZE + TILE_SIZE / 2;
    var cy = BOSS_Y * TILE_SIZE + TILE_SIZE / 2;

    // Glow circle
    var glow = this.add.graphics();
    glow.fillStyle(0xe63323, 0.15);
    glow.fillCircle(cx, cy, TILE_SIZE + 4);
    glow.setDepth(DEPTH_BOSS - 1);

    this.tweens.add({
      targets: glow,
      alpha: 0.5,
      duration: 800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Boss glyph
    var bossText = this.add.text(cx, cy, 'T', {
      fontFamily: 'QSciIcon',
      fontSize: (TILE_SIZE + 4) + 'px',
      color: COL_BOSS,
    }).setOrigin(0.5).setDepth(DEPTH_BOSS);

    // Name label
    var nameLabel = this.add.text(cx, cy - TILE_SIZE / 2 - 6, 'GUARDIANO', {
      fontFamily: 'QSci',
      fontSize: '7px',
      color: COL_UI_TEXT,
    }).setOrigin(0.5).setDepth(DEPTH_BOSS + 1);

    this._bossVisual = {
      glow: glow,
      bossText: bossText,
      nameLabel: nameLabel,
    };

    // Boss HP bar
    var barW = TILE_SIZE * 2;
    var barH = 3;
    var barX = cx - barW / 2;
    var barY = cy + TILE_SIZE / 2 + 4;

    this._bossHpBarBg = this.add.rectangle(barX, barY, barW, barH, 0x302d2e)
      .setOrigin(0, 0.5).setDepth(DEPTH_UI);
    this._bossHpBar = this.add.rectangle(barX, barY, barW, barH, 0xe63323)
      .setOrigin(0, 0.5).setDepth(DEPTH_UI);
    this._bossHpBarMaxW = barW;
  };

  /**
   * Update the boss HP bar width to reflect current HP.
   * @private
   */
  TrasformazioneScene.prototype._updateBossHpBar = function () {
    if (!this._combat || !this._combat.enemies || this._combat.enemies.length === 0) return;
    var boss = this._combat.enemies[0];
    if (!boss || !this._bossHpBar) return;
    var ratio = Math.max(0, boss.hp / boss.maxHp);
    this._bossHpBar.setSize(Math.max(0, this._bossHpBarMaxW * ratio), 3);
  };

  /**
   * Destroy boss visual elements when combat ends.
   * @private
   */
  TrasformazioneScene.prototype._destroyBossVisual = function () {
    if (this._bossVisual) {
      if (this._bossVisual.glow) this._bossVisual.glow.destroy();
      if (this._bossVisual.bossText) this._bossVisual.bossText.destroy();
      if (this._bossVisual.nameLabel) this._bossVisual.nameLabel.destroy();
    }
    if (this._bossHpBarBg) this._bossHpBarBg.destroy();
    if (this._bossHpBar) this._bossHpBar.destroy();
    this._bossVisual = null;
    this._bossHpBarBg = null;
    this._bossHpBar = null;
  };

  // -- Combat UI ------------------------------------------------------------

  /**
   * Create the combat action prompt and status text objects.
   * Hidden until combat begins.
   * @private
   */
  TrasformazioneScene.prototype._createCombatUI = function () {
    // Combat status message (center-top area)
    this._combatMsg = this.add.text(480, 16, '', {
      fontFamily: 'QSci',
      fontSize: '8px',
      color: COL_UI_TEXT,
      align: 'center',
    }).setOrigin(0.5, 0).setDepth(DEPTH_UI).setVisible(false);

    // Action prompt bar (bottom) — position/size updated dynamically in _showCombatActions
    this._actionBarBg = this.add.rectangle(480, 680, 960, 50, COL_UI_BG, 0.9)
      .setOrigin(0.5).setDepth(DEPTH_UI).setVisible(false);
    this._actionText = this.add.text(480, 680, '', {
      fontFamily: 'QSci',
      fontSize: '16px',
      color: COL_UI_ACTION,
      align: 'center',
    }).setOrigin(0.5).setDepth(DEPTH_UI + 1).setVisible(false);
  };

  /**
   * Show the combat action prompt for the player's turn.
   * @private
   */
  TrasformazioneScene.prototype._showCombatActions = function () {
    var w = this.cameras ? this.cameras.main.width : 960;
    var h = this.cameras ? this.cameras.main.height : 720;
    var barY = h - 40;
    var barW = w;

    // Reposition bar dynamically based on viewport
    this._actionBarBg.setPosition(w / 2, barY);
    this._actionBarBg.setSize(barW, 50);

    var actionStr = 'Z:ATTACCA  |  X:DIFENDI  |  C:OGGETTO  |  V:IDEA';
    this._actionText.setPosition(w / 2, barY);
    this._actionText.setText(actionStr);
    this._actionText.setVisible(true);
    this._actionBarBg.setVisible(true);
  };

  /**
   * Hide the combat action prompt.
   * @private
   */
  TrasformazioneScene.prototype._hideCombatActions = function () {
    this._actionText.setVisible(false);
    this._actionBarBg.setVisible(false);
  };

  /**
   * Show a combat status message (e.g., result of attack or dodge).
   * @param {string} msg - Message to display.
   * @param {number} [duration=2000] - Auto-hide duration in ms.
   * @private
   */
  TrasformazioneScene.prototype._showCombatMessage = function (msg, duration) {
    duration = duration || 2000;
    this._combatMsg.setText(msg);
    this._combatMsg.setVisible(true);
    // Clear after duration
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
  TrasformazioneScene.prototype._hideCombatUI = function () {
    this._hideCombatActions();
    this._combatMsg.setVisible(false);
    if (this._combatMsgTimer) this._combatMsgTimer.remove();
  };

  // -- Cutscenes ------------------------------------------------------------

  /**
   * Start the pre-battle cutscene with threatening dialogue from the Guardiano.
   * After dialogue completes, combat begins.
   * @private
   */
  TrasformazioneScene.prototype._startPreBattleCutscene = function () {
    if (this._state !== STATE.PRE_BATTLE) return;
    this._state = STATE.CUTSCENE;

    var self = this;
    this.dialogue.show(PRE_BATTLE_LINES, null, function () {
      self._startCombat();
    });
  };

  /**
   * Start the turn-based boss combat using CombatEngine.
   * @private
   */
  TrasformazioneScene.prototype._startCombat = function () {
    this._state = STATE.COMBAT;

    // Dismiss HUD tutorial overlay if showing (it covers combat UI)
    if (typeof this.scene.get === 'function') {
      var hudScene = this.scene.get('HUDScene');
      if (hudScene && hudScene.tutorialContainer) {
        hudScene._hideTutorial();
      }
    }

    // Show big combat instructions for 5 seconds
    this._showCombatMessage('Z:ATTACCO  X:DIFESA  C:OGGETTO  V:IDEA', 5000);

    // Prepare player data for CombatEngine
    var combatPlayer = {
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      tools: this.player.tools || [],
      ideas: this.player.ideas || [],
      items: { Pozione: 2, SuperPozione: 1, BombaAttrezzo: 1 },
    };

    // Single boss enemy
    var bossEnemy = {
      name: 'Guardiano',
      maxHp: BOSS_MAX_HP,
      hp: BOSS_MAX_HP,
      atk: BOSS_ATK_P1,
    };

    this._combat = new CombatEngine(combatPlayer, [bossEnemy]);
    this._bossPhase = 1;
    this._enemyTurnStarted = false;
    this._enemyTurnTimer = 0;
    this._actionLock = false;

    // Sync player HP back to the scene player
    this._playerCombatData = combatPlayer;

    // Hide boss visual, show combat UI
    if (this._bossVisual) {
      this._bossVisual.bossText.setVisible(false);
      this._bossVisual.nameLabel.setVisible(false);
    }

    this._showCombatActions();
    this._showCombatMessage('Il Guardiano ti attacca!', 3000);
  };

  /**
   * Start the post-battle victory cutscene.
   * Plays flash effect, shows dialogue, awards MEDAGLIA.
   * @private
   */
  TrasformazioneScene.prototype._onVictory = function () {
    if (this._victoryProcessed) return;
    this._victoryProcessed = true;

    this._state = STATE.VICTORY_CUTSCENE;
    this._hideCombatUI();
    this._destroyBossVisual();

    // Screen shake
    if (this.cameraMgr) {
      this.cameraMgr.shake(500, 0.02);
    }

    // Flash effect
    var flash = this.add.rectangle(480, 360, 960, 720, 0xffffff, 0.6)
      .setDepth(DEPTH_CUTSCENE);

    var self = this;
    this.tweens.add({
      targets: flash,
      alpha: 0,
      duration: 1000,
      ease: 'Power2',
      onComplete: function () { flash.destroy(); },
    });

    // Sync HP back from combat to player
    if (this._playerCombatData) {
      this.player.hp = this._playerCombatData.hp;
    }

    this.dialogue.show(VICTORY_LINES, null, function () {
      self._awardMedaglia();
    });
  };

  /**
   * Handle player defeat in combat - transition back to hub.
   * @private
   */
  TrasformazioneScene.prototype._onDefeat = function () {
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

  /**
   * Award the MEDAGLIA tool to both the global inventory and player.
   * Then spawn the return portal.
   * @private
   */
  TrasformazioneScene.prototype._awardMedaglia = function () {
    // Add to global inventory
    if (window._invInstance) {
      window._invInstance.addTool({ id: TOOLS.MEDAGLIA, name: 'Medaglia' });
    }

    // Add to player tools
    if (this.player && typeof this.player.addTool === 'function') {
      this.player.addTool({ id: TOOLS.MEDAGLIA, name: 'Medaglia' });
    }

    // Show pickup message
    var cx = PORTAL_X * TILE_SIZE + TILE_SIZE / 2;
    var cy = PORTAL_Y * TILE_SIZE - 8;
    var msg = this.add.text(cx, cy, 'MEDAGLIA!', {
      fontFamily: 'QSci',
      fontSize: '9px',
      color: COL_UI_TEXT,
    }).setOrigin(0.5).setDepth(DEPTH_UI);

    this.tweens.add({
      targets: msg,
      alpha: 0,
      y: cy - 12,
      duration: 1500,
      ease: 'Power2',
      onComplete: function () { msg.destroy(); },
    });

    if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
      SoundManager.playSfx('sfxPickup');
    }

    // Create portal
    this._createPortalVisual();
    this._state = STATE.DONE;
  };

  // -- Portal ----------------------------------------------------------------

  /**
   * Create the visual indicator for the return portal.
   * @private
   */
  TrasformazioneScene.prototype._createPortalVisual = function () {
    var cx = PORTAL_X * TILE_SIZE + TILE_SIZE / 2;
    var cy = PORTAL_Y * TILE_SIZE + TILE_SIZE / 2;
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
   * If so, transition back to HubScene.
   * @private
   */
  TrasformazioneScene.prototype._checkPortalBack = function () {
    if (!this.player || !this.tileMap || this._transitioning) return;
    var idx = this.player.y * this.mapW + this.player.x;
    if (idx < 0 || idx >= this.tileMap.length) return;
    if (this.tileMap[idx] === TILE_TYPES.PORTAL) {
      this._transitioning = true;
      this.cameraMgr.transitionTo('HubScene', {
        entryPoint: { x: 22, y: 6 },
      });
    }
  };

  // -- Boss Proximity -------------------------------------------------------

  /**
   * Check if the player is close enough to the boss to trigger combat.
   * Called during PRE_BATTLE state.
   * @private
   */
  TrasformazioneScene.prototype._checkBossProximity = function () {
    if (this._state !== STATE.PRE_BATTLE) return;
    if (!this.player) return;

    var dx = Math.abs(this.player.x - BOSS_X);
    var dy = Math.abs(this.player.y - BOSS_Y);

    if (dx <= BOSS_TRIGGER_DIST && dy <= BOSS_TRIGGER_DIST) {
      this._startPreBattleCutscene();
    }
  };

  // -- Combat Loop ----------------------------------------------------------

  /**
   * Process a player combat action by name.
   * Exposed publicly for testability - simulates pressing an action key.
   *
   * @param {string} action - One of 'attack', 'defend', 'item', 'idea'.
   * @returns {object|null} The CombatEngine result or null if invalid.
   */
  TrasformazioneScene.prototype._processPlayerAction = function (action) {
    if (!this._combat || !this._combat.isActive()) return null;
    if (this._combat.turn !== 'player') return null;
    if (this._actionLock) return null;

    this._actionLock = true;
    var result = null;

    switch (action) {
      case 'attack':
        result = this._combat.doAttack(0);
        break;
      case 'defend':
        result = this._combat.doDefend();
        break;
      case 'item':
        result = this._combat.useItem('Pozione');
        break;
      case 'idea':
        result = this._combat.useIdea(0);
        break;
    }

    if (result) {
      this._processActionResult(result);
      this._updateBossPhase();
      this._updateBossHpBar();
    }

    // Check if combat ended from this action
    if (!this._combat.isActive()) {
      this._hideCombatActions();
      if (this._combat.phase === 'victory') {
        this._onVictory();
      } else if (this._combat.phase === 'defeat') {
        this._onDefeat();
      }
      return result;
    }

    // Unlock for next action in next frame (after enemy turn resolves)
    // Enemy turn will re-enable actionLock
    return result;
  };

  /**
   * Process the result of a player action and show appropriate UI.
   * @param {object} result - Result from CombatEngine action method.
   * @private
   */
  TrasformazioneScene.prototype._processActionResult = function (result) {
    if (!result) return;

    switch (result.action) {
      case 'attack':
        if (result.result === 'crit') {
          this._showCombatMessage('COLPO CRITICO! ' + result.damage + ' danni!', 2000);
        } else if (result.result === 'normal') {
          this._showCombatMessage('Colpo inflitto: ' + result.damage + ' danni.', 2000);
        } else {
          this._showCombatMessage('Mancato!', 1500);
        }
        break;
      case 'defend':
        this._showCombatMessage('Ti sei messo in difesa!', 1500);
        break;
      case 'item':
        this._showCombatMessage('Hai usato un oggetto!', 1500);
        break;
      case 'idea':
        this._showCombatMessage('Idea evocata! ' + result.damage + ' danni!', 2000);
        break;
    }

    // Play sfx
    if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
      SoundManager.playSfx('sfxHit');
    }

    this._updateBossHpBar();
  };

  /**
   * Process the result of the enemy turn dodge phase.
   * @param {object} result - Result from CombatEngine.resolveDodge().
   * @private
   */
  TrasformazioneScene.prototype._processDodgeResult = function (result) {
    if (!result) return;

    var msg;
    if (result.hits === 0) {
      msg = 'Schivato! Nessun danno.';
    } else {
      msg = 'Colpito da ' + result.hits + ' proiettile(i): ' + result.damage + ' danni.';
    }

    if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
      SoundManager.playSfx('sfxHit');
    }

    if (result.remainingHp <= 0) {
      msg += ' Sei stato sconfitto...';
    }

    this._showCombatMessage(msg, 2000);

    // Sync HP
    if (this._playerCombatData) {
      this._playerCombatData.hp = this._combat.playerHp;
    }
  };

  /**
   * Handle the turn-based combat loop each frame.
   * @param {number} delta - Frame delta in ms.
   * @private
   */
  TrasformazioneScene.prototype._handleCombat = function (delta) {
    if (!this._combat) return;

    // Combat has already ended - check results
    if (!this._combat.isActive()) {
      if (this._combat.phase === 'victory') {
        this._onVictory();
      } else if (this._combat.phase === 'defeat') {
        this._onDefeat();
      }
      return;
    }

    // Player turn - show actions and wait for input
    if (this._combat.turn === 'player' && !this._actionLock) {
      this._showCombatActions();

      var self = this;
      if (Phaser.Input.Keyboard.JustDown(this.actionKeys.attack)) {
        this._processPlayerAction('attack');
      } else if (Phaser.Input.Keyboard.JustDown(this.actionKeys.defend)) {
        this._processPlayerAction('defend');
      } else if (Phaser.Input.Keyboard.JustDown(this.actionKeys.item)) {
        this._processPlayerAction('item');
      } else if (Phaser.Input.Keyboard.JustDown(this.actionKeys.idea)) {
        this._processPlayerAction('idea');
      }
    }

    // Enemy turn - auto-resolve bullet hell
    if (this._combat.turn === 'enemy') {
      this._hideCombatActions();

      if (!this._enemyTurnStarted) {
        // Start enemy turn with phase-modified bullet count
        var bulletInfo = this._combat.startEnemyTurn();

        // Modify bullet count based on phase
        if (this._bossPhase >= 2) {
          // Add extra bullets for phase 2+
          this._combat.numBullets = Math.min(6, this._combat.numBullets + 1);
        }
        if (this._bossPhase >= 3) {
          // Even more bullets for phase 3
          this._combat.numBullets = Math.min(8, this._combat.numBullets + 1);
          // Cross-pattern: add extra bullet targets
          this._combat.bulletTargets.push(
            { x: -0.8, y: 0 },
            { x: 0.8, y: 0 },
            { x: 0, y: -0.8 },
            { x: 0, y: 0.8 }
          );
        }

        this._enemyTurnStarted = true;
        this._enemyTurnTimer = 0;
        this._showCombatMessage('Attacco nemico! Schiva! (' + this._combat.numBullets + ' proiettili)', 1200);
      }

      this._enemyTurnTimer += delta;
      if (this._enemyTurnTimer >= ENEMY_TURN_MS) {
        // Auto-resolve dodge (in a real game, player would use WASD here)
        // Simulate with a random dodge position
        this._combat.updateDodge((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5);
        var result = this._combat.resolveDodge();
        this._processDodgeResult(result);
        this._enemyTurnStarted = false;
        this._actionLock = false;

        if (!this._combat.isActive()) {
          this._hideCombatActions();
          if (this._combat.phase === 'victory') {
            this._onVictory();
          } else if (this._combat.phase === 'defeat') {
            this._onDefeat();
          }
        }
      }
    }
  };

  // -- Boss Phase Management ------------------------------------------------

  /**
   * Check the boss HP ratio and advance the phase if needed.
   * Phase 2 (50% HP): ATK increases, minions spawned.
   * Phase 3 (25% HP): ATK max, more minions.
   * @private
   */
  TrasformazioneScene.prototype._updateBossPhase = function () {
    if (!this._combat || this._combat.enemies.length === 0) return;
    var boss = this._combat.enemies[0];
    if (!boss) return;

    var ratio = boss.hp / boss.maxHp;

    if (ratio <= PHASE_3_THRESHOLD && this._bossPhase < 3) {
      this._bossPhase = 3;
      boss.atk = BOSS_ATK_P3;
      this._spawnMinions(MINION_COUNT_P3);
      this._showCombatMessage('FASE 3: FURIA DEL GUARDIANO!', 2500);
      if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
        SoundManager.playSfx('sfxExplosion');
      }
    } else if (ratio <= PHASE_2_THRESHOLD && this._bossPhase < 2) {
      this._bossPhase = 2;
      boss.atk = BOSS_ATK_P2;
      this._spawnMinions(MINION_COUNT_P2);
      this._showCombatMessage('FASE 2: IL GUARDIANO EVOCA MINION!', 2500);
      if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
        SoundManager.playSfx('sfxExplosion');
      }
    }
  };

  /**
   * Spawn minion enemies and add them to the CombatEngine's enemy list.
   * @param {number} count - Number of minions to spawn.
   * @returns {Array} The spawned minion descriptors.
   * @private
   */
  TrasformazioneScene.prototype._spawnMinions = function (count) {
    var spawned = [];
    for (var i = 0; i < count; i++) {
      var minion = {
        name: 'Minion',
        hp: MINION_HP,
        maxHp: MINION_HP,
        atk: MINION_ATK,
      };
      this._combat.enemies.push(minion);
      spawned.push(minion);
    }
    return spawned;
  };

  /**
   * Get the current boss phase number (1, 2, or 3).
   * @returns {number}
   */
  TrasformazioneScene.prototype.getBossPhase = function () {
    return this._bossPhase;
  };

  /**
   * Get the current scene state string.
   * @returns {string}
   */
  TrasformazioneScene.prototype.getState = function () {
    return this._state;
  };

  /**
   * Get the current CombatEngine instance (null if not started).
   * @returns {object|null}
   */
  TrasformazioneScene.prototype.getCombat = function () {
    return this._combat;
  };

  // -- Input ----------------------------------------------------------------

  /**
   * Handle player movement (WASD / arrow keys, grid-snapping, 120ms cooldown).
   *
   * @param {number} delta - Frame delta in ms.
   * @private
   */
  TrasformazioneScene.prototype._handleMovement = function (delta) {
    if (!this.player || this._transitioning) return;

    this._moveTimer += delta;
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
        var tx = this.player.x + dir.x;
        var ty = this.player.y + dir.y;
        if (this._isWalkable(tx, ty)) {
          this.player.move(dir);
        }
      }
    }
  };

  /**
   * Check if a grid position is walkable.
   *
   * @param {number} x - Grid x position.
   * @param {number} y - Grid y position.
   * @returns {boolean} True if the tile is walkable.
   * @private
   */
  TrasformazioneScene.prototype._isWalkable = function (x, y) {
    if (x < 0 || x >= this.mapW || y < 0 || y >= this.mapH) return false;

    var idx = y * this.mapW + x;
    var type = this.tileMap[idx];
    if (type === TILE_TYPES.WALL) return false;

    return true;
  };

  // -- Exports --------------------------------------------------------------

  window.TrasformazioneScene = TrasformazioneScene;
})();

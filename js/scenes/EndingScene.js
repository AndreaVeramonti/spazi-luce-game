/**
 * Spazi Luce — Ending Scene (Final Cutscene)
 * ===========================================
 * Celebration sequence after all spaces are completed.
 * All 7 collected glyphs dance in a rotating circle, the space
 * transitions from dark to light palette, credits roll, and
 * player statistics are shown.  A "NUOVA PARTITA" button
 * restarts the game via BootScene.
 *
 * Exposed as window.EndingScene — no module system (IIFE pattern).
 *
 * @file
 */
(function () {
  'use strict';

  // ── Constants ─────────────────────────────────────────────────────────────

  /** Scene width (canvas). */
  var W = 960;
  /** Scene height (canvas). */
  var H = 720;
  /** Center X. */
  var CX = W / 2;
  /** Center Y. */
  var CY = H / 2;

  /** Number of glyphs to animate in the circle. */
  var GLYPH_COUNT = 7;
  /** Radius of the glyph dance circle (pixels). */
  var CIRCLE_RADIUS = 140;
  /** Duration of the colour transition (ms). */
  var PALETTE_TRANSITION_MS = 3000;

  /** Font configuration. */
  var FONT_GLYPH   = 'QSciIcon';
  var FONT_TEXT    = 'QSci';
  var FONT_SIZE    = '10px';

  /** Initial dark colours. */
  var INIT_BG    = 0x171718;
  var INIT_GLYPH = '#66c1bf';

  /** Final light colours (after transition). */
  var FINAL_BG   = 0xf6f5ee;
  var FINAL_GLYPH = '#302d2e';

  /** Depth layers. */
  var DEPTH_BG     = 0;
  var DEPTH_GLYPH  = 3;
  var DEPTH_CREDITS = 5;
  var DEPTH_STATS  = 7;
  var DEPTH_BUTTON = 10;
  var DEPTH_OVERLAY = 20;

  /** Delay before each phase in the cutscene (ms). */
  var PHASE_DELAY = 1500;

  /** Glyph characters — the 7 idea glyphs that dance. */
  var DANCE_GLYPHS = ['G', 'A', 'S', 'B', 'O', 'C', '?'];

  /** Glyph colours (matching WILD_IDEA_DEFS palette). */
  var DANCE_COLORS = [
    '#66c1bf', // goccia_sorgente
    '#cacc84', // grano_antico
    '#f6f5ee', // soffio_vitale
    '#f6b1a6', // bagliore_alba
    '#302d2e', // ombra_silenzio
    '#e63323', // scintilla
    '#66c1bf', // mente
  ];

  /** Credit lines. */
  var CREDITS = [
    'SPAZI LUCE',
    '',
    'Un gioco di Luce',
    '',
    '',
    'Musica: Andrea',
    '',
    'Font: QSciIcon',
    '',
    '',
    'Grazie per aver giocato!',
  ];

  // ── Constructor ───────────────────────────────────────────────────────────

  /**
   * Create the EndingScene.
   * Phaser.Scene with key 'EndingScene'.
   * @constructor
   */
  function EndingScene() {
    Phaser.Scene.call(this, { key: 'EndingScene' });
  }

  EndingScene.prototype = Object.create(Phaser.Scene.prototype);
  EndingScene.prototype.constructor = EndingScene;

  // ── create ────────────────────────────────────────────────────────────────

  /**
   * Phaser create lifecycle hook.
   * Builds the ending cutscene: background, glyph dance, credits,
   * statistics, and new game button.
   *
   * @param {object} [data] - Scene data.
   */
  EndingScene.prototype.create = function (data) {
    var self = this;

    if (data && data._fadeIn) {
      CameraManager.fadeInFromTransition(this);
    }

    // ── Background ─────────────────────────────────────────────────
    var bg = this.add.rectangle(CX, CY, W, H, INIT_BG)
      .setDepth(DEPTH_BG);

    // ── Glyph dance circle ─────────────────────────────────────────
    this._glyphTexts = [];
    this._glyphAngles = [];
    this._rotationOffset = 0;

    for (var i = 0; i < GLYPH_COUNT; i++) {
      var angle = (i / GLYPH_COUNT) * Math.PI * 2;
      this._glyphAngles.push(angle);

      var gx = CX + Math.cos(angle) * CIRCLE_RADIUS;
      var gy = CY + Math.sin(angle) * CIRCLE_RADIUS;

      var text = this.add.text(gx, gy, DANCE_GLYPHS[i], {
        fontFamily: FONT_GLYPH,
        fontSize: '20px',
        color: DANCE_COLORS[i],
      }).setOrigin(0.5).setDepth(DEPTH_GLYPH);

      this._glyphTexts.push(text);
    }

    // ── Subtitle ────────────────────────────────────────────────────
    var subtitle = this.add.text(CX, CY + 100, 'Idee raccolte', {
      fontFamily: FONT_TEXT,
      fontSize: FONT_SIZE,
      color: INIT_GLYPH,
    }).setOrigin(0.5).setDepth(DEPTH_GLYPH);

    // ── Phase timers ────────────────────────────────────────────────

    // Phase 1 (0ms start): Glyph rotation + palette transition
    this.time.delayedCall(500, function () {
      self._startPaletteTransition(bg, subtitle);
    });

    // Phase 2 (after palette): Credits
    this.time.delayedCall(PALETTE_TRANSITION_MS + 1000, function () {
      self._showCredits();
    });

    // Phase 3 (after credits): Statistics
    this.time.delayedCall(PALETTE_TRANSITION_MS + 1000 + CREDITS.length * 600 + 2000, function () {
      self._showStatistics();
    });

    // Phase 4 (after stats): New game button
    this.time.delayedCall(PALETTE_TRANSITION_MS + 1000 + CREDITS.length * 600 + 5000, function () {
      self._showNewGameButton();
    });

    // Start slow rotation tween
    this.tweens.addCounter({
      from: 0,
      to: Math.PI * 2,
      duration: 10000,
      repeat: -1,
      ease: 'Linear',
      onUpdate: function (tween) {
        var val = tween.getValue();
        self._updateGlyphPositions(val);
      },
    });

    // Music
    if (typeof SoundManager !== 'undefined' && SoundManager.playMusic) {
      SoundManager.playMusic('musicEnding');
    }

    this.events.on('shutdown', function () {
      if (typeof SoundManager !== 'undefined' && SoundManager.stopMusic) {
        SoundManager.stopMusic();
      }
    });
  };

  // ── update ────────────────────────────────────────────────────────────────

  /**
   * Phaser update lifecycle hook — runs every frame.
   * Currently empty; all animation is handled by tweens and timers.
   *
   * @param {number} time
   * @param {number} delta
   */
  EndingScene.prototype.update = function (time, delta) {
    // All animation is timer/tween driven
  };

  // ── Palette Transition ────────────────────────────────────────────────────

  /**
   * Transition the background and subtitle colours from dark to light.
   * Uses RGB interpolation over PALETTE_TRANSITION_MS.
   * @param {object} bg       - Phaser rectangle for the background.
   * @param {object} subtitle - Phaser text for the subtitle.
   * @private
   */
  EndingScene.prototype._startPaletteTransition = function (bg, subtitle) {
    var self = this;

    // Extract initial/final RGB for background
    var initR = (INIT_BG >> 16) & 0xff;
    var initG = (INIT_BG >> 8) & 0xff;
    var initB = INIT_BG & 0xff;

    var finalR = (FINAL_BG >> 16) & 0xff;
    var finalG = (FINAL_BG >> 8) & 0xff;
    var finalB = FINAL_BG & 0xff;

    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: PALETTE_TRANSITION_MS,
      ease: 'Sine.easeInOut',
      onUpdate: function (tween) {
        var t = tween.getValue();

        // Interpolate background colour
        var r = Math.round(initR + (finalR - initR) * t);
        var g = Math.round(initG + (finalG - initG) * t);
        var b = Math.round(initB + (finalB - initB) * t);
        var col = (r << 16) | (g << 8) | b;
        bg.setFillStyle(col);

        // Interpolate subtitle colour
        subtitle.setColor(
          t < 0.5 ? INIT_GLYPH : FINAL_GLYPH
        );
      },
    });
  };

  // ── Glyph Dance ───────────────────────────────────────────────────────────

  /**
   * Update glyph positions for the rotating dance animation.
   * @param {number} rotation - Current rotation angle in radians.
   * @private
   */
  EndingScene.prototype._updateGlyphPositions = function (rotation) {
    for (var i = 0; i < this._glyphTexts.length; i++) {
      if (!this._glyphTexts[i]) continue;
      var angle = this._glyphAngles[i] + rotation;
      var gx = CX + Math.cos(angle) * CIRCLE_RADIUS;
      var gy = CY + Math.sin(angle) * CIRCLE_RADIUS;
      this._glyphTexts[i].setPosition(gx, gy);

      // Scale pulsing — each glyph pulses individually
      var pulse = 1 + Math.sin(angle * 3 + rotation * 2) * 0.15;
      this._glyphTexts[i].setScale(pulse);
    }
  };

  // ── Credits ───────────────────────────────────────────────────────────────

  /**
   * Display the credit roll lines with staggered fade-in.
   * @private
   */
  EndingScene.prototype._showCredits = function () {
    var self = this;

    for (var i = 0; i < CREDITS.length; i++) {
      (function (idx, line) {
        self.time.delayedCall(idx * 600, function () {
          var isTitle = (idx === 0);
          var credit = self.add.text(CX, 220 + idx * 28, line, {
            fontFamily: FONT_TEXT,
            fontSize: isTitle ? '16px' : '10px',
            color: FINAL_GLYPH,
            align: 'center',
          }).setOrigin(0.5).setDepth(DEPTH_CREDITS).setAlpha(0);

          self.tweens.add({
            targets: credit,
            alpha: 1,
            y: 210 + idx * 28,
            duration: 800,
            ease: 'Power2',
          });
        });
      })(i, CREDITS[i]);
    }
  };

  // ── Statistics ────────────────────────────────────────────────────────────

  /**
   * Gather and display game completion statistics.
   * Reads from GameStateManager.getState().
   * @private
   */
  EndingScene.prototype._showStatistics = function () {
    var state = (typeof GameStateManager !== 'undefined' && GameStateManager.getState)
      ? GameStateManager.getState()
      : null;

    var spaces = state && state.spaces ? state.spaces : {};
    var player = state && state.player ? state.player : {};
    var encounteredEnemies = state && state.encounteredEnemies
      ? state.encounteredEnemies
      : [];

    // Count completed spaces
    var completedSpaces = 0;
    var totalSpaces = 0;
    var sid;
    for (sid in spaces) {
      if (spaces.hasOwnProperty(sid)) {
        totalSpaces++;
        if (spaces[sid].completed) completedSpaces++;
      }
    }

    // Count defeated bosses
    var bossDefeatedCount = 0;
    for (sid in spaces) {
      if (spaces.hasOwnProperty(sid)) {
        if (spaces[sid].bossDefeated) bossDefeatedCount++;
      }
    }

    // Count collected ideas
    var ideasCount = (player.ideas && player.ideas.length) || 0;
    if (window._ideaInstance && typeof window._ideaInstance.getAllIdeas === 'function') {
      ideasCount = window._ideaInstance.getAllIdeas().length;
    }

    // Count encountered enemies
    var enemyCount = encounteredEnemies.length;

    // Build stats text
    var statsLines = [
      'Statistiche',
      '',
      'Spazi completati: ' + completedSpaces + ' / ' + totalSpaces,
      'Idee raccolte: ' + ideasCount + ' / 7',
      'Nemici incontrati: ' + enemyCount,
      'Boss sconfitti: ' + bossDefeatedCount,
    ];

    var self = this;
    var startY = 180;

    for (var i = 0; i < statsLines.length; i++) {
      (function (idx, line) {
        self.time.delayedCall(idx * 200, function () {
          var isTitle = (idx === 0);
          var stat = self.add.text(CX, startY + idx * 26, line, {
            fontFamily: FONT_TEXT,
            fontSize: isTitle ? '14px' : '10px',
            color: FINAL_GLYPH,
            align: 'center',
          }).setOrigin(0.5).setDepth(DEPTH_STATS).setAlpha(0);

          self.tweens.add({
            targets: stat,
            alpha: 1,
            y: startY + idx * 26 - 4,
            duration: 500,
            ease: 'Power2',
          });
        });
      })(i, statsLines[i]);
    }
  };

  // ── New Game Button ────────────────────────────────────────────────────────

  /**
   * Show the "NUOVA PARTITA" button that restarts the game.
   * Clears save data and transitions to BootScene.
   * @private
   */
  EndingScene.prototype._showNewGameButton = function () {
    var btnBg = this.add.rectangle(CX, CY + 250, 200, 36, 0x302d2e)
      .setDepth(DEPTH_BUTTON)
      .setInteractive({ useHandCursor: true });

    var btnText = this.add.text(CX, CY + 250, 'NUOVA PARTITA', {
      fontFamily: FONT_TEXT,
      fontSize: '11px',
      color: '#f6f5ee',
      align: 'center',
    }).setOrigin(0.5).setDepth(DEPTH_BUTTON + 1);

    // Hover effect
    btnBg.on('pointerover', function () {
      btnBg.setFillStyle(0x4a6741);
      btnText.setColor('#cacc84');
    });

    btnBg.on('pointerout', function () {
      btnBg.setFillStyle(0x302d2e);
      btnText.setColor('#f6f5ee');
    });

    // Fade in
    btnBg.setAlpha(0);
    btnText.setAlpha(0);
    var self = this;
    this.tweens.add({
      targets: [btnBg, btnText],
      alpha: 1,
      duration: 800,
      ease: 'Power2',
    });

    // Click handler
    btnBg.on('pointerdown', function () {
      // Clear all save data
      if (typeof SaveManager !== 'undefined' && SaveManager.clearSlot) {
        SaveManager.clearSlot(0);
        SaveManager.clearSlot(1);
        SaveManager.clearSlot(2);
        SaveManager.clearSlot(3);
      }

      // Reset game state
      if (typeof GameStateManager !== 'undefined' && GameStateManager.resetForNewGame) {
        GameStateManager.resetForNewGame();
      }

      // Transition to HubScene (fresh game)
      self.cameraMgr = new CameraManager(self);
      self.cameraMgr.transitionTo('HubScene', { fresh: true });
    });
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Export
  // ═══════════════════════════════════════════════════════════════════════════

  window.EndingScene = EndingScene;
})();

/**
 * Spazi Luce — HUD Scene
 * ========================
 * Persistent HUD overlay scene that floats above all game scenes.
 * Displays HP bar, equipped tools, Idea counter, current space name,
 * notification queue, and first-time tutorial overlay.
 *
 * Public API:
 *   HUDScene.updatePlayerState(player)  — sync HP / tools / ideas
 *   HUDScene.showNotification(text)     — push a message to the queue
 *   HUDScene.showSpaceName(name)        — display the current space name
 *
 * Exposed as window.HUDScene — no module system (IIFE pattern).
 *
 * @file
 */

(function () {
  'use strict';

  // ═══════════════════════════════════════════════════════════════════════════
  //  Layout Constants
  // ═══════════════════════════════════════════════════════════════════════════

  // ── HP Bar ────────────────────────────────────────────────────────────────
  var PAD = 10;
  var HP_BAR_W = 120;
  var HP_BAR_H = 14;
  var HP_BAR_X = PAD;
  var HP_BAR_Y = PAD;
  var HP_TEXT_X = HP_BAR_X + HP_BAR_W + 6;
  var HP_TEXT_Y = HP_BAR_Y - 1;

  // ── Tools ─────────────────────────────────────────────────────────────────
  var TOOLS_ICON_SZ = 16;
  var TOOLS_GAP = 4;
  var TOOLS_TOP_Y = PAD;

  // ── Ideas Counter ─────────────────────────────────────────────────────────
  var IDEAS_TOP_Y = PAD + 24;

  // ── Space Name ────────────────────────────────────────────────────────────
  var SPACE_NAME_Y = 48;

  // ── Notifications ─────────────────────────────────────────────────────────
  var NOTIFY_DURATION = 2500; // ms to hold visible
  var NOTIFY_FADE = 300;     // ms for fade in/out

  // ── Tutorial ──────────────────────────────────────────────────────────────
  var TUTORIAL_ALPHA = 0.85;
  var TUTORIAL_DEPTH = 1000;
  var TUTORIAL_KEY = 'spaziluce_tutorialShown';

  // ── Depth Layers ──────────────────────────────────────────────────────────
  var DEPTH_BG = 90;
  var DEPTH_FILL = 91;
  var DEPTH_TEXT = 92;

  // ═══════════════════════════════════════════════════════════════════════════
  //  Colors
  // ═══════════════════════════════════════════════════════════════════════════

  var C_NERO = 0x302d2e;
  var C_ROSSO = 0xe63323;
  var C_AZZURRO = '#66c1bf';
  var C_CREMA = '#f6f5ee';
  var C_VERDE_CHIARO = '#cacc84';

  var FONT_SM = { fontFamily: 'QSci', fontSize: '12px', color: C_CREMA };
  var FONT_MD = { fontFamily: 'QSci', fontSize: '14px', color: C_CREMA };
  var FONT_LG = { fontFamily: 'QSci', fontSize: '20px', color: C_CREMA };
  var FONT_XL = { fontFamily: 'QSci', fontSize: '24px', color: C_AZZURRO };
  var FONT_TUT = { fontFamily: 'QSci', fontSize: '16px', color: C_CREMA, align: 'center' };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Constructor
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * HUDScene constructor — a parallel Phaser Scene that renders UI overlays.
   * @constructor
   * @extends Phaser.Scene
   */
  function HUDScene() {
    Phaser.Scene.call(this, { key: 'HUDScene' });
  }

  HUDScene.prototype = Object.create(Phaser.Scene.prototype);
  HUDScene.prototype.constructor = HUDScene;

  // ═══════════════════════════════════════════════════════════════════════════
  //  create — initialise all HUD elements
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Phaser lifecycle hook — called once when the scene is started.
   * Creates graphics objects, text elements and checks first-time tutorial.
   * @override
   */
  HUDScene.prototype.create = function () {
    this.scene.bringToTop('HUDScene');

    // ── Layout calculations based on current viewport ─────────────────────
    this._recalcLayout();

    // ── HP Bar ────────────────────────────────────────────────────────────
    this.hpBgGfx = this.add.graphics().setDepth(DEPTH_BG);
    this.hpFillGfx = this.add.graphics().setDepth(DEPTH_FILL);
    this.hpText = this.add.text(HP_TEXT_X, HP_TEXT_Y, 'HP: 20/20', FONT_SM)
      .setDepth(DEPTH_TEXT);

    // ── Tools Area ────────────────────────────────────────────────────────
    this.toolContainer = this.add.container(0, 0).setDepth(DEPTH_TEXT);

    // ── Ideas Counter ─────────────────────────────────────────────────────
    this.ideaText = this.add.text(this._ideasRightX, IDEAS_TOP_Y, 'Idee: 0', FONT_SM)
      .setOrigin(1, 0)
      .setDepth(DEPTH_TEXT);

    // ── Space Name ────────────────────────────────────────────────────────
    var centerX = this._centerX || 480;
    this.spaceNameText = this.add.text(centerX, SPACE_NAME_Y, '', FONT_LG)
      .setOrigin(0.5, 0)
      .setAlpha(0)
      .setDepth(DEPTH_TEXT);

    // ── Notification ──────────────────────────────────────────────────────
    this.notifyQueue = [];
    this.notifyBusy = false;
    this.notifyText = this.add.text(centerX, this._notifyY, '', FONT_MD)
      .setOrigin(0.5, 0.5)
      .setAlpha(0)
      .setDepth(DEPTH_TEXT);

    // ── Tutorial ──────────────────────────────────────────────────────────
    this.tutorialContainer = null;
    this._checkTutorial();

    // ── Re-bring-to-top on wake (scene resume) ────────────────────────────
    var self = this;
    this.events.on('wake', function () {
      self.scene.bringToTop('HUDScene');
    });

    // ── Handle window resize ──────────────────────────────────────────────
    if (this.scale) {
      this.scale.on('resize', function (gameSize) {
        self._recalcLayout();
        // Reposition HUD elements based on new layout
        if (self.spaceNameText) {
          self.spaceNameText.setPosition(self._centerX, SPACE_NAME_Y);
        }
        if (self.notifyText) {
          self.notifyText.setPosition(self._centerX, self._notifyY);
        }
        if (self.ideaText) {
          self.ideaText.setPosition(self._ideasRightX, IDEAS_TOP_Y);
        }
        self._updateTools(self._lastTools || []);
      });
    }

    // Initial render
    this._drawHpBar(20, 20);
    this._updateIdeasCount(0);
    this._updateTools([]);
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  HP Bar
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Redraw the HP bar background, fill, and text.
   * @private
   * @param {number} hp    - Current hit points.
   * @param {number} maxHp - Maximum hit points.
   */
  HUDScene.prototype._drawHpBar = function (hp, maxHp) {
    // Background
    this.hpBgGfx.clear();
    this.hpBgGfx.fillStyle(C_NERO, 1);
    this.hpBgGfx.fillRect(HP_BAR_X, HP_BAR_Y, HP_BAR_W, HP_BAR_H);

    // Border in Rosso
    this.hpBgGfx.lineStyle(1, C_ROSSO, 1);
    this.hpBgGfx.strokeRect(HP_BAR_X, HP_BAR_Y, HP_BAR_W, HP_BAR_H);

    // Fill
    var clampedHp = Math.max(0, Math.min(maxHp, hp));
    var ratio = maxHp > 0 ? Math.min(1, clampedHp / maxHp) : 0;
    var fillW = Math.round(ratio * (HP_BAR_W - 2));
    this.hpFillGfx.clear();
    if (fillW > 0) {
      this.hpFillGfx.fillStyle(C_ROSSO, 1);
      this.hpFillGfx.fillRect(HP_BAR_X + 1, HP_BAR_Y + 1, fillW, HP_BAR_H - 2);
    }

    // Text
    this.hpText.setText('HP: ' + clampedHp + '/' + maxHp);
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Tools
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Refresh the tool icons shown in the top-right corner.
   * Each tool is rendered as a small QSciIcon glyph.
   * @private
   * @param {Array<object>} tools - Player's tool inventory items.
   */
  HUDScene.prototype._updateTools = function (tools) {
    this._lastTools = tools;
    this.toolContainer.removeAll(true);

    if (!tools || tools.length === 0) return;

    // Render each tool right-to-left from the top-right corner
    for (var i = 0; i < tools.length; i++) {
      var tool = tools[i];
      // Determine glyph: try tool.glyph, then first char of tool.id
      var glyph = tool.glyph || (tool.id ? tool.id.charAt(0).toUpperCase() : '?');

      if (typeof glyphToSprite === 'function') {
        var canvas = glyphToSprite(glyph, TOOLS_ICON_SZ, C_CREMA, 'QSciIcon');
        var key = 'hud_tool_' + i + '_' + glyph;
        if (!this.textures.exists(key)) {
          this.textures.addCanvas(key, canvas);
        }
        var topX = this._toolsTopX || (960 - PAD);
        var x = topX - (i * (TOOLS_ICON_SZ + TOOLS_GAP)) - TOOLS_ICON_SZ / 2;
        var y = TOOLS_TOP_Y + TOOLS_ICON_SZ / 2;
        var icon = this.add.image(x, y, key).setDepth(DEPTH_TEXT);
        this.toolContainer.add(icon);
      }
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Ideas Counter
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Update the "Idee: N" counter text.
   * @private
   * @param {number} count - Number of collected ideas.
   */
  HUDScene.prototype._updateIdeasCount = function (count) {
    this.ideaText.setText('Idee: ' + count);
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Space Name — animated full-space name display
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Show the current space name with a fade-in, hold, fade-out animation.
   * Called once when entering a new space.
   *
   * @param {string} name - Human-readable name of the space (e.g. 'Studio').
   */
  HUDScene.prototype.showSpaceName = function (name) {
    var self = this;

    // Cancel any pending tween on spaceNameText
    this.tweens.killTweensOf(this.spaceNameText);

    this.spaceNameText.setText(name);
    this.spaceNameText.setAlpha(0);

    // Fade in (500 ms)
    this.tweens.add({
      targets: this.spaceNameText,
      alpha: 1,
      duration: 500,
      ease: 'Sine.easeIn',
      onComplete: function () {
        // Hold for 3 seconds, then fade out
        self.time.delayedCall(3000, function () {
          self.tweens.add({
            targets: self.spaceNameText,
            alpha: 0,
            duration: 500,
            ease: 'Sine.easeOut'
          });
        });
      }
    });
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Notifications — FIFO message queue
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Push a notification message into the display queue.
   * Messages appear one at a time at the bottom of the screen.
   *
   * @param {string} text - Message string to display.
   */
  HUDScene.prototype.showNotification = function (text) {
    this.notifyQueue.push(text);
    if (!this.notifyBusy) {
      this._showNextNotification();
    }
  };

  /**
   * Process the next notification in the queue.
   * @private
   */
  HUDScene.prototype._showNextNotification = function () {
    var self = this;

    if (this.notifyQueue.length === 0) {
      this.notifyBusy = false;
      return;
    }

    this.notifyBusy = true;
    var text = this.notifyQueue.shift();
    this.notifyText.setText(text);
    this.notifyText.setAlpha(0);

    // Fade in
    this.tweens.add({
      targets: this.notifyText,
      alpha: 1,
      duration: NOTIFY_FADE,
      ease: 'Sine.easeIn',
      onComplete: function () {
        // Hold visible
        self.time.delayedCall(NOTIFY_DURATION, function () {
          // Fade out
          self.tweens.add({
            targets: self.notifyText,
            alpha: 0,
            duration: NOTIFY_FADE,
            ease: 'Sine.easeOut',
            onComplete: function () {
              self._showNextNotification();
            }
          });
        });
      }
    });
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Public API — called from game scenes
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Synchronise the HUD with the player's current state.
   * Call this whenever the player's HP, tools, or ideas change.
   *
   * @param {object} player - Player instance with hp, maxHp, tools, ideas.
   */
  HUDScene.prototype.updatePlayerState = function (player) {
    if (!player) return;
    this._drawHpBar(player.hp, player.maxHp);
    this._updateTools(player.tools || []);
    this._updateIdeasCount(player.ideas ? player.ideas.length : 0);
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Tutorial Overlay — first-time player instructions
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Check whether the tutorial has been shown before.
   * If not, show it and mark it as shown.
   * @private
   */
  HUDScene.prototype._checkTutorial = function () {
    try {
      var shown = localStorage.getItem(TUTORIAL_KEY);
      if (shown === 'true') return;
    } catch (e) {
      // localStorage unavailable — skip tutorial
      return;
    }

    this._showTutorial();

    try {
      localStorage.setItem(TUTORIAL_KEY, 'true');
    } catch (e) {
      // Silently ignore localStorage errors
    }
  };

  /**
   * Build and display the full-screen tutorial overlay.
   * @private
   */
  HUDScene.prototype._showTutorial = function () {
    var self = this;
    var w = this.cameras ? this.cameras.main.width : 960;
    var h = this.cameras ? this.cameras.main.height : 720;
    var cx = w / 2;

    this.tutorialContainer = this.add.container(0, 0).setDepth(TUTORIAL_DEPTH);

    // ── Semi-transparent backdrop ────────────────────────────────────────
    var overlay = this.add.graphics();
    overlay.fillStyle(C_NERO, TUTORIAL_ALPHA);
    overlay.fillRect(0, 0, w, h);
    this.tutorialContainer.add(overlay);

    // ── Title ─────────────────────────────────────────────────────────────
    var title = this.add.text(cx, 140, 'Benvenuto in Spazi Luce', FONT_XL)
      .setOrigin(0.5, 0.5);
    this.tutorialContainer.add(title);

    // ── Instruction lines ─────────────────────────────────────────────────
    var lines = [
      'WASD — Muoviti negli spazi',
      'SPAZIO — Interagisci con oggetti e NPC',
      'I — Apri l\'inventario',
      'P — Visualizza le tue Idee'
    ];

    for (var i = 0; i < lines.length; i++) {
      var line = this.add.text(cx, 220 + i * 42, lines[i], FONT_TUT)
        .setOrigin(0.5, 0.5);
      this.tutorialContainer.add(line);
    }

    // ── Dismiss hint ──────────────────────────────────────────────────────
    var dismiss = this.add.text(cx, 460, 'Premi un tasto per iniziare', FONT_SM)
      .setOrigin(0.5, 0.5)
      .setColor(C_VERDE_CHIARO);
    this.tutorialContainer.add(dismiss);

    // ── Persist flag immediately so tutorial won't re-appear even if dismissed early ──
    try {
      localStorage.setItem(TUTORIAL_KEY, 'true');
    } catch (e) { /* ignore */ }

    // ── Dismiss on any key ────────────────────────────────────────────────
    this.input.keyboard.once('keydown', function () {
      self._hideTutorial();
    });
  };

  /**
   * Destroy the tutorial overlay container.
   * @private
   */
  /**
   * Recalculate all UI positions based on current viewport dimensions.
   * Called once in create() and on every window resize event.
   * @private
   */
  HUDScene.prototype._recalcLayout = function () {
    var w = this.cameras ? this.cameras.main.width : 960;
    var h = this.cameras ? this.cameras.main.height : 720;
    this._centerX = Math.round(w / 2);
    this._ideasRightX = w - PAD;
    this._toolsTopX = w - PAD;
    this._notifyY = h - 40;
  };

  HUDScene.prototype._hideTutorial = function () {
    if (this.tutorialContainer) {
      this.tutorialContainer.destroy();
      this.tutorialContainer = null;
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Export
  // ═══════════════════════════════════════════════════════════════════════════

  window.HUDScene = HUDScene;

})();

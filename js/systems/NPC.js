// Task 20a — NPC system: proximity dialogue for Castrum Lauri
// Exposes window.NPC (IIFE pattern)

var NPC = (function () {
  'use strict';

  var PROXIMITY_RANGE = 2;
  var TYPEWRITER_SPEED = 30; // ms per character
  var PANEL_HEIGHT = 120;
  var PANEL_WIDTH_RATIO = 0.8;
  var PANEL_MARGIN = 10;

  var _counter = 0;

  /**
   * NPC constructor.
   * @param {Phaser.Scene} scene  - owning scene
   * @param {number} tileX        - tile X position
   * @param {number} tileY        - tile Y position
   * @param {number} tileSize     - tile size in px
   * @param {string} glyph        - glyph character (e.g. 'E', 'P')
   * @param {string} color        - CSS color string
   * @param {string} name         - NPC name shown in panel
   * @param {string[]} dialogues  - array of dialogue lines
   */
  function NPC(scene, tileX, tileY, tileSize, glyph, color, name, dialogues) {
    this._scene = scene;
    this.tileX = tileX;
    this.tileY = tileY;
    this.glyph = glyph;
    this.color = color;
    this.name = name;
    this._dialogues = dialogues || [];
    this._idx = 0;
    this._interacting = false;
    this._panel = null;
    this._panelText = null;
    this._mState = null; // merchant state: null | 'prompt' | 'afterMessage'
    this._twTimer = null;
    this._twTarget = '';

    // Create sprite from glyph canvas
    var canvas = FontLoader.glyphToSprite(glyph, tileSize, color);
    var tk = 'npc_' + glyph + '_' + (++_counter);
    if (scene.textures.exists(tk)) { scene.textures.removeKey(tk); }
    scene.textures.addCanvas(tk, canvas);
    this._sprite = scene.add.image(
      tileX * tileSize + Math.floor(tileSize / 2),
      tileY * tileSize + Math.floor(tileSize / 2),
      tk
    );
    this._sprite.setDepth(10);
  }

  /**
   * Check if player tile is within proximity range (Manhattan distance <= 2).
   * @param {number} px - player tile X
   * @param {number} py - player tile Y
   * @returns {boolean}
   */
  NPC.prototype.checkProximity = function (px, py) {
    return Math.abs(this.tileX - px) + Math.abs(this.tileY - py) <= PROXIMITY_RANGE;
  };

  /**
   * Start interaction with this NPC.
   * Shows dialogue panel and first line.
   * @param {object} player    - player object (unused, reserved)
   * @param {object} inventory - inventory object { coins, potions }
   */
  NPC.prototype.interact = function (player, inventory) {
    this._interacting = true;
    this._idx = 0;
    this._showPanel();

    if (this.glyph === GLYPHS.PIG) {
      // Merchant dialogue — conditional on coins
      if (!inventory || !inventory.coins || inventory.coins < 1) {
        this._mState = 'afterMessage';
        this._startTypewriter("Non hai abbastanza monete! Torna quando ne hai.");
      } else {
        this._mState = 'prompt';
        this._startTypewriter("Ho pozioni! 1 moneta = 1 pozione. Compri? [S/N]");
      }
    } else {
      // Normal NPC dialogue
      this._mState = null;
      if (this._dialogues.length > 0) {
        this._startTypewriter(this._dialogues[0]);
      } else {
        this._idx = -1;
        this._panelText.setText('');
      }
    }
  };

  /**
   * Advance dialogue to next line.
   * Called by scene when SPACE/ENTER is pressed.
   * @returns {string} 'done' | 'ongoing' | 'await_input'
   */
  NPC.prototype.advance = function () {
    if (!this._interacting) return 'done';

    // If typewriter is still running, complete the current line
    if (this._twTimer) {
      this._completeTypewriter();
      return 'ongoing';
    }

    // Merchant prompt — needs S/N input, not SPACE/ENTER
    if (this._mState === 'prompt') return 'await_input';

    // Merchant after-message — done
    if (this._mState === 'afterMessage') {
      this._mState = null;
      this._hidePanel();
      this._interacting = false;
      return 'done';
    }

    // Normal NPC: advance to next line
    this._idx++;
    if (this._idx >= this._dialogues.length) {
      this._hidePanel();
      this._interacting = false;
      return 'done';
    }

    this._startTypewriter(this._dialogues[this._idx]);
    return 'ongoing';
  };

  /**
   * Handle merchant yes/no input.
   * Only valid when merchantState === 'prompt'.
   * @param {string} key       - 'S' or 'N'
   * @param {object} inventory - inventory object (mutated)
   */
  NPC.prototype.handleMerchantInput = function (key, inventory) {
    if (this._mState !== 'prompt') return;

    this._mState = 'afterMessage';

    if (key === 'S' || key === 's') {
      inventory.coins = (inventory.coins || 0) - 1;
      inventory.potions = (inventory.potions || 0) + 1;
      this._startTypewriter("Grazie per l'acquisto!");
    } else {
      this._startTypewriter("Allora torna quando vuoi.");
    }
  };

  /**
   * Destroy all game objects and clean up.
   */
  NPC.prototype.destroy = function () {
    this._hidePanel();
    if (this._sprite) {
      this._sprite.destroy();
      this._sprite = null;
    }
    this._interacting = false;
  };

  // ── Internal helpers ────────────────────────────────────────────────────────

  NPC.prototype._showPanel = function () {
    var s = this._scene;
    var cw = s.scale.width;
    var ch = s.scale.height;
    var panelW = Math.floor(cw * PANEL_WIDTH_RATIO);
    var panelX = Math.floor((cw - panelW) / 2);
    var panelY = ch - PANEL_HEIGHT - PANEL_MARGIN;

    var container = s.add.container(panelX, panelY);
    container.setDepth(100);

    // Background rectangle with border
    var bg = s.add.rectangle(
      Math.floor(panelW / 2),
      Math.floor(PANEL_HEIGHT / 2),
      panelW,
      PANEL_HEIGHT,
      0x302d2e
    );
    bg.setStrokeStyle(2, 0xf6b1a6);
    container.add(bg);

    // NPC glyph icon (left side)
    var glyphSprite = s.add.image(
      50,
      Math.floor(PANEL_HEIGHT / 2) - 8,
      this._sprite.texture.key
    );
    glyphSprite.setDisplaySize(40, 40);
    container.add(glyphSprite);

    // NPC name below glyph
    var nameText = s.add.text(50, Math.floor(PANEL_HEIGHT / 2) + 20, this.name, {
      fontFamily: 'QSci, monospace',
      fontSize: '12px',
      color: '#f6b1a6'
    }).setOrigin(0.5, 0);
    container.add(nameText);

    // Dialogue text (center-right area)
    var textW = panelW - 110;
    var dialogueText = s.add.text(90, 20, '', {
      fontFamily: 'QSci, monospace',
      fontSize: '15px',
      color: '#66c1bf',
      wordWrap: { width: Math.max(textW, 50) },
      lineSpacing: 4
    });
    container.add(dialogueText);

    this._panel = container;
    this._panelText = dialogueText;
  };

  NPC.prototype._hidePanel = function () {
    if (this._twTimer) {
      this._twTimer.remove();
      this._twTimer = null;
    }
    if (this._panel) {
      this._panel.destroy();
      this._panel = null;
    }
    this._panelText = null;
  };

  NPC.prototype._startTypewriter = function (text) {
    var self = this;
    if (this._twTimer) {
      this._twTimer.remove();
      this._twTimer = null;
    }

    this._twTarget = text;
    this._panelText.setText('');
    var i = 0;

    this._twTimer = this._scene.time.addEvent({
      delay: TYPEWRITER_SPEED,
      callback: function () {
        if (i < self._twTarget.length) {
          self._panelText.setText(self._twTarget.substring(0, i + 1));
          i++;
        } else {
          self._twTimer.remove();
          self._twTimer = null;
        }
      },
      loop: true
    });
  };

  NPC.prototype._completeTypewriter = function () {
    if (this._twTimer) {
      this._twTimer.remove();
      this._twTimer = null;
    }
    this._panelText.setText(this._twTarget);
  };

  return NPC;
})();

window.NPC = NPC;

/**
 * Spazi Luce — Dialogue System
 * =============================
 * Bottom-panel dialogue with typewriter effect, speaker name,
 * NPC portraits via glyphToSprite, and branching choices.
 *
 * Dialogue line format:
 *   { speaker: string, text: string, choices?: [{ text: string, nextIndex?: number }] }
 *
 * Exposed as window.DialogueEngine — no module system (IIFE pattern).
 *
 * @file
 */

(function () {
  'use strict';

  // ── Constants ─────────────────────────────────────────────────────────────

  /** Panel Y position (top edge of the dialogue box). */
  var PANEL_Y = 580;
  /** Panel height in pixels. */
  var PANEL_H = 140;
  /** Panel width (full canvas 960). */
  var PANEL_W = 960;
  /** Panel background opacity. */
  var PANEL_ALPHA = 0.88;
  /** Depth value for panel (above most game elements). */
  var PANEL_DEPTH = 900;

  /** NPC portrait size in pixels. */
  var PORTRAIT_SIZE = 48;
  /** Portrait X offset from panel left edge. */
  var PORTRAIT_X = 16;
  /** Portrait Y offset from canvas top. */
  var PORTRAIT_Y = PANEL_Y + 12;

  /** Speaker text X offset. */
  var SPEAKER_X = 76;
  /** Speaker text Y offset from canvas top. */
  var SPEAKER_Y = PANEL_Y + 10;
  /** Speaker text colour — Azzurro. */
  var SPEAKER_COLOR = '#66c1bf';

  /** Dialogue body text X offset. */
  var TEXT_X = 76;
  /** Dialogue body text Y offset from canvas top. */
  var TEXT_Y = PANEL_Y + 34;
  /** Dialogue body text colour — Crema. */
  var TEXT_COLOR = '#f6f5ee';
  /** Word wrap width for dialogue text in pixels. */
  var TEXT_WRAP_W = 840;

  /** Choice text colour — Crema. */
  var CHOICE_COLOR = '#f6f5ee';
  /** Selected choice indicator colour — Verde Chiaro. */
  var CHOICE_SELECTED_COLOR = '#cacc84';
  /** Choice text Y offset from canvas top (first choice). */
  var CHOICE_Y = PANEL_Y + 60;
  /** Gap between choice rows in pixels. */
  var CHOICE_GAP = 20;

  /** Typewriter character interval in milliseconds. */
  var TYPEWRITER_MS = 30;

  /** NPC portrait text colour — Crema. */
  var PORTRAIT_COLOR = '#f6f5ee';
  /** Font family for glyph portraits. */
  var PORTRAIT_FONT = 'QSciIcon';
  /** Texture key prefix for cached NPC portraits. */
  var PORTRAIT_KEY_PREFIX = 'npc_portrait_';

  // ── NPC Dialogue Definitions ─────────────────────────────────────────────

  /**
   * Pre-defined NPC dialogues for the STUDIO hub.
   * Each entry: { glyph, name, lines[] }.
   *
   * @type {Object<string, {glyph: string, name: string, lines: Array}>}
   */
  var NPC_DIALOGUES = {
    /** Guida: welcome and basic controls. */
    guida: {
      glyph: 'G',
      name: 'Guida',
      lines: [
        { speaker: 'Guida', text: 'Benvenuto in Spazi Luce!' },
        { speaker: 'Guida', text: 'Usa le FRECCE direzionali per muoverti nel mondo.' },
        { speaker: 'Guida', text: 'Premi I per aprire l\'inventario.' },
        { speaker: 'Guida', text: 'Premi SPAZIO per interagire con gli oggetti.' },
        { speaker: 'Guida', text: 'Esplora ogni angolo: ogni spazio nasconde segreti.' },
      ],
    },

    /** Mercante: sells Pozione, hints about ATTREZZOTECA. */
    mercante: {
      glyph: 'M',
      name: 'Mercante',
      lines: [
        { speaker: 'Mercante', text: 'PSST! Ho merce rara, viaggiatore...' },
        {
          speaker: 'Mercante',
          text: 'Una POZIONE per 10 monete. Che dici?',
          choices: [
            { text: 'Compra Pozione (10 monete)', nextIndex: 2 },
            { text: 'Non mi interessa', nextIndex: 3 },
          ],
        },
        { speaker: 'Mercante', text: 'Buona scelta! Ricarica 10 HP all\'istante.' },
        { speaker: 'Mercante', text: 'Se cerchi attrezzi veri, dai un\'occhiata alla ATTREZZOTECA a sud-est.' },
        { speaker: 'Mercante', text: 'Torna a trovarmi quando vuoi!' },
      ],
    },

    /** Sage: explains Idea system, gives first Idea (Fiamma). */
    sage: {
      glyph: 'S',
      name: 'Saggio',
      lines: [
        { speaker: 'Saggio', text: 'Ah, un nuovo ricercatore di Luce... Benvenuto.' },
        { speaker: 'Saggio', text: 'Le IDEE sono la chiave per sbloccare il potere della Luce.' },
        { speaker: 'Saggio', text: 'Raccoglile, coltivale, usale con saggezza.' },
        {
          speaker: 'Saggio',
          text: 'Ecco la tua prima Idea: la FIAMMA INIZIALE.',
          choices: [
            { text: 'Accetta Fiamma Iniziale', nextIndex: 4 },
            { text: 'Non ora', nextIndex: 5 },
          ],
        },
        { speaker: 'Saggio', text: 'La fiamma è in te. Usala per illuminare il cammino.' },
        { speaker: 'Saggio', text: 'Torna quando avrai raccolto più Idee.' },
      ],
    },

    /** Guardiano: blocks TRASFORMAZIONE until 3+ ideas collected. */
    guardiano: {
      glyph: 'W',
      name: 'Guardiano',
      lines: [
        { speaker: 'Guardiano', text: 'Ferma. La via della TRASFORMAZIONE è sbarrata.' },
        { speaker: 'Guardiano', text: 'Servono almeno 3 IDEE per poter procedere.' },
        { speaker: 'Guardiano', text: 'Torna quando ne avrai raccolte abbastanza.' },
      ],
    },
  };

  // ── Constructor ───────────────────────────────────────────────────────────

  /**
   * Create a new DialogueEngine instance.
   *
   * @param {object|null} scene - Phaser scene reference. Pass null in tests.
   * @constructor
   */
  function DialogueEngine(scene) {
    this.scene = scene;

    // Rendering objects (created lazily in show)
    this._panelBg = null;
    this._speakerText = null;
    this._dialogueText = null;
    this._portraitSprite = null;
    this._choiceTexts = [];

    // Dialogue state
    this._lines = [];
    this._currentIndex = 0;
    this._displayText = '';
    this._charIndex = 0;
    this._isTyping = false;
    this._choicesVisible = false;
    this._selectedChoice = 0;
    this._visible = false;
    this._onChoice = null;
    this._onComplete = null;

    // Timers & input
    this._typewriterTimer = null;
    this._keyHandler = null;

    // Pre-render all NPC portrait textures if scene is available
    if (scene) {
      this._preloadPortraits();
    }
  }

  // ── Public API ───────────────────────────────────────────────────────────

  /**
   * Start a dialogue sequence.
   *
   * @param {Array} lines - Array of dialogue line objects.
   * @param {function} [onChoice] - Called with (index) when player picks a choice.
   * @param {function} [onComplete] - Called when the dialogue ends.
   */
  DialogueEngine.prototype.show = function (lines, onChoice, onComplete) {
    if (!lines || lines.length === 0) return;

    // Silently clean up any previous dialogue
    this._stopTypewriter();
    this._removeKeys();
    this._destroyPanel();
    this._visible = false;

    this._lines = lines;
    this._currentIndex = 0;
    this._onChoice = onChoice || null;
    this._onComplete = onComplete || null;
    this._visible = true;

    this._createPanel();
    this._showLine();
    this._registerKeys();
  };

  /**
   * Convenience: show a pre-defined NPC dialogue by key.
   *
   * @param {string} npcId - Key in NPC_DIALOGUES ('guida', 'mercante', 'sage', 'guardiano').
   * @param {function} [onChoice] - Called with (index) when player picks a choice.
   * @param {function} [onComplete] - Called when the dialogue ends.
   */
  DialogueEngine.prototype.showNPC = function (npcId, onChoice, onComplete) {
    var npc = NPC_DIALOGUES[npcId];
    if (!npc) {
      console.warn('[DialogueEngine] Unknown NPC: ' + npcId);
      return;
    }
    this.show(npc.lines, onChoice, onComplete);
  };

  /**
   * Hide the dialogue panel and clean up.
   */
  DialogueEngine.prototype.hide = function () {
    this._visible = false;
    this._stopTypewriter();
    this._removeKeys();
    this._destroyPanel();

    if (typeof this._onComplete === 'function') {
      this._onComplete();
    }
    this._onComplete = null;
    this._onChoice = null;
  };

  /**
   * Whether the dialogue panel is currently visible.
   *
   * @returns {boolean}
   */
  DialogueEngine.prototype.isVisible = function () {
    return this._visible;
  };

  // ── Internal: Panel Rendering ────────────────────────────────────────────

  /**
   * Create the dialogue panel background and text objects.
   * @private
   */
  DialogueEngine.prototype._createPanel = function () {
    if (!this.scene) return;

    // Background rectangle with Azzurro border
    this._panelBg = this.scene.add.graphics();
    this._panelBg.fillStyle(0x302d2e, PANEL_ALPHA);
    this._panelBg.fillRect(0, PANEL_Y, PANEL_W, PANEL_H);
    this._panelBg.lineStyle(2, 0x66c1bf, 1);
    this._panelBg.strokeRect(2, PANEL_Y, PANEL_W - 4, PANEL_H);
    this._panelBg.setDepth(PANEL_DEPTH);

    // Speaker name (Azzurro)
    this._speakerText = this.scene.add.text(SPEAKER_X, SPEAKER_Y, '', {
      fontFamily: 'QSci',
      fontSize: '14px',
      color: SPEAKER_COLOR,
    });
    this._speakerText.setDepth(PANEL_DEPTH + 1);

    // Dialogue body text (Crema)
    this._dialogueText = this.scene.add.text(TEXT_X, TEXT_Y, '', {
      fontFamily: 'QSci',
      fontSize: '12px',
      color: TEXT_COLOR,
      wordWrap: { width: TEXT_WRAP_W },
    });
    this._dialogueText.setDepth(PANEL_DEPTH + 1);
  };

  /**
   * Pre-render NPC portrait textures for all defined NPCs.
   * @private
   */
  DialogueEngine.prototype._preloadPortraits = function () {
    if (typeof glyphToSprite !== 'function') return;
    if (!this.scene.textures) return;

    var id, npc, key, canvas;
    for (id in NPC_DIALOGUES) {
      if (NPC_DIALOGUES.hasOwnProperty(id)) {
        npc = NPC_DIALOGUES[id];
        key = PORTRAIT_KEY_PREFIX + id;
        if (!this.scene.textures.exists(key)) {
          canvas = glyphToSprite(npc.glyph, PORTRAIT_SIZE, PORTRAIT_COLOR, PORTRAIT_FONT);
          this.scene.textures.addCanvas(key, canvas);
        }
      }
    }
  };

  /**
   * Show or update the NPC portrait for the given speaker name.
   * Looks up the speaker name in NPC_DIALOGUES to find the matching glyph.
   *
   * @param {string} speaker - Speaker name from the current line.
   * @private
   */
  DialogueEngine.prototype._showPortrait = function (speaker) {
    if (!this.scene) return;

    // Destroy old portrait
    if (this._portraitSprite) {
      this._portraitSprite.destroy();
      this._portraitSprite = null;
    }

    // Find NPC by name
    var id, npc;
    for (id in NPC_DIALOGUES) {
      if (NPC_DIALOGUES.hasOwnProperty(id)) {
        npc = NPC_DIALOGUES[id];
        if (npc.name === speaker) {
          var key = PORTRAIT_KEY_PREFIX + id;
          if (this.scene.textures.exists(key)) {
            this._portraitSprite = this.scene.add.image(
              PORTRAIT_X + PORTRAIT_SIZE / 2,
              PORTRAIT_Y + PORTRAIT_SIZE / 2,
              key
            );
            this._portraitSprite.setDepth(PANEL_DEPTH + 1);
          }
          return;
        }
      }
    }
  };

  // ── Internal: Dialogue Flow ──────────────────────────────────────────────

  /**
   * Show the dialogue line at this._currentIndex.
   * @private
   */
  DialogueEngine.prototype._showLine = function () {
    if (this._currentIndex >= this._lines.length) {
      this.hide();
      return;
    }

    var line = this._lines[this._currentIndex];

    // Update speaker display
    if (this._speakerText) {
      this._speakerText.setText(line.speaker || '');
    }
    this._showPortrait(line.speaker);

    // Clear previous choices
    this._clearChoices();
    this._choicesVisible = false;
    this._selectedChoice = 0;

    // Clear dialogue text and start typewriter
    if (this._dialogueText) {
      this._dialogueText.setText('');
    }
    this._displayText = line.text;
    this._charIndex = 0;
    this._startTypewriter();
  };

  /**
   * Start the typewriter character-by-character timer.
   * @private
   */
  DialogueEngine.prototype._startTypewriter = function () {
    var self = this;
    this._isTyping = true;

    this._typewriterTimer = setInterval(function () {
      self._charIndex++;
      if (self._dialogueText) {
        self._dialogueText.setText(self._displayText.substring(0, self._charIndex));
      }
      if (self._charIndex >= self._displayText.length) {
        self._onTypewriterComplete();
      }
    }, TYPEWRITER_MS);
  };

  /**
   * Called when typewriter reaches the end of the text string.
   * Checks for choices on the current line.
   * @private
   */
  DialogueEngine.prototype._onTypewriterComplete = function () {
    this._stopTypewriter();
    this._isTyping = false;

    // Ensure full text is displayed
    if (this._dialogueText) {
      this._dialogueText.setText(this._displayText);
    }

    // Show choices if the current line has them
    var line = this._lines[this._currentIndex];
    if (line && line.choices && line.choices.length > 0) {
      this._showChoices(line.choices);
    }
  };

  /**
   * Instantly complete the typewriter and show full text.
   * @private
   */
  DialogueEngine.prototype._skipToFull = function () {
    if (!this._isTyping) return;

    this._stopTypewriter();
    this._isTyping = false;
    this._charIndex = this._displayText.length;

    if (this._dialogueText) {
      this._dialogueText.setText(this._displayText);
    }

    // Show choices if line has them
    var line = this._lines[this._currentIndex];
    if (line && line.choices && line.choices.length > 0) {
      this._showChoices(line.choices);
    }
  };

  /**
   * Stop the typewriter interval timer.
   * @private
   */
  DialogueEngine.prototype._stopTypewriter = function () {
    if (this._typewriterTimer !== null) {
      clearInterval(this._typewriterTimer);
      this._typewriterTimer = null;
    }
  };

  /**
   * Create Phaser.Text objects for each choice option.
   * The selected choice is prefixed with → and coloured Verde Chiaro.
   *
   * @param {Array} choices - Array of { text, nextIndex }.
   * @private
   */
  DialogueEngine.prototype._showChoices = function (choices) {
    this._choicesVisible = true;
    this._selectedChoice = 0;

    if (!this.scene) return;

    var i, y, prefix;
    for (i = 0; i < choices.length; i++) {
      y = CHOICE_Y + i * CHOICE_GAP;
      prefix = (i === this._selectedChoice) ? '\u2192 ' : '  ';
      this._choiceTexts.push(
        this.scene.add.text(TEXT_X, y, prefix + (i + 1) + '. ' + choices[i].text, {
          fontFamily: 'QSci',
          fontSize: '12px',
          color: (i === this._selectedChoice) ? CHOICE_SELECTED_COLOR : CHOICE_COLOR,
        }).setDepth(PANEL_DEPTH + 2)
      );
    }
  };

  /**
   * Remove all choice Text objects from the scene.
   * @private
   */
  DialogueEngine.prototype._clearChoices = function () {
    for (var i = 0; i < this._choiceTexts.length; i++) {
      this._choiceTexts[i].destroy();
    }
    this._choiceTexts = [];
  };

  /**
   * Move choice selection up (-1) or down (+1), with bounds clamping.
   * Updates the visual indicator and plays menu sound.
   *
   * @param {number} direction - -1 for UP, +1 for DOWN.
   * @private
   */
  DialogueEngine.prototype._navigateChoice = function (direction) {
    if (!this._choicesVisible) return;

    var line = this._lines[this._currentIndex];
    if (!line || !line.choices) return;

    var maxIndex = line.choices.length - 1;
    var oldIndex = this._selectedChoice;
    this._selectedChoice = Math.max(0, Math.min(maxIndex, this._selectedChoice + direction));

    if (oldIndex === this._selectedChoice) return;

    // Update visual display of choices
    if (this.scene) {
      for (var i = 0; i < this._choiceTexts.length; i++) {
        var prefix = (i === this._selectedChoice) ? '\u2192 ' : '  ';
        this._choiceTexts[i].setText(prefix + (i + 1) + '. ' + line.choices[i].text);
        this._choiceTexts[i].setColor(
          (i === this._selectedChoice) ? CHOICE_SELECTED_COLOR : CHOICE_COLOR
        );
      }
    }

    // SFX feedback
    if (window.SoundManager && typeof window.SoundManager.playSfx === 'function') {
      window.SoundManager.playSfx('menuSelect');
    }
  };

  /**
   * Confirm the currently selected choice.
   * Fires the onChoice callback, then advances to the choice's nextIndex.
   * @private
   */
  DialogueEngine.prototype._confirmChoice = function () {
    if (!this._choicesVisible) return;

    var line = this._lines[this._currentIndex];
    if (!line || !line.choices) return;

    var choice = line.choices[this._selectedChoice];
    var chosenIndex = this._selectedChoice;

    this._choicesVisible = false;
    this._clearChoices();

    // Fire the choice callback
    if (typeof this._onChoice === 'function') {
      this._onChoice(chosenIndex);
    }

    // Advance to the target line
    if (choice.nextIndex !== undefined && choice.nextIndex !== null) {
      this._currentIndex = choice.nextIndex;
    } else {
      this._currentIndex++;
    }

    this._showLine();
  };

  /**
   * Advance to the next dialogue line.
   * If typewriter is still running, skip to full text instead.
   * If choices are visible, does nothing (must confirm a choice first).
   * @private
   */
  DialogueEngine.prototype._advanceLine = function () {
    if (this._choicesVisible) return;

    if (this._isTyping) {
      this._skipToFull();
      return;
    }

    this._currentIndex++;
    this._showLine();
  };

  // ── Internal: Input Handling ─────────────────────────────────────────────

  /**
   * Register keyboard listeners on the Phaser scene.
   * UP/DOWN: navigate choices. SPACE/ENTER: advance/confirm. ESC: close.
   * @private
   */
  DialogueEngine.prototype._registerKeys = function () {
    if (!this.scene || !this.scene.input || !this.scene.input.keyboard) return;

    var self = this;
    this._keyHandler = function (event) {
      switch (event.key) {
        case 'ArrowUp':
          event.preventDefault();
          self._navigateChoice(-1);
          break;
        case 'ArrowDown':
          event.preventDefault();
          self._navigateChoice(1);
          break;
        case ' ':
        case 'Enter':
          event.preventDefault();
          if (self._choicesVisible) {
            self._confirmChoice();
          } else {
            self._advanceLine();
          }
          break;
        case 'Escape':
          event.preventDefault();
          self.hide();
          break;
      }
    };

    this.scene.input.keyboard.on('keydown', this._keyHandler);
  };

  /**
   * Remove keyboard listeners.
   * @private
   */
  DialogueEngine.prototype._removeKeys = function () {
    if (!this.scene || !this.scene.input || !this.scene.input.keyboard || !this._keyHandler) return;

    this.scene.input.keyboard.off('keydown', this._keyHandler);
    this._keyHandler = null;
  };

  // ── Internal: Cleanup ────────────────────────────────────────────────────

  /**
   * Destroy all panel game objects.
   * @private
   */
  DialogueEngine.prototype._destroyPanel = function () {
    if (this._panelBg) {
      this._panelBg.destroy();
      this._panelBg = null;
    }
    if (this._speakerText) {
      this._speakerText.destroy();
      this._speakerText = null;
    }
    if (this._dialogueText) {
      this._dialogueText.destroy();
      this._dialogueText = null;
    }
    if (this._portraitSprite) {
      this._portraitSprite.destroy();
      this._portraitSprite = null;
    }
    this._clearChoices();
  };

  // ── Export ───────────────────────────────────────────────────────────────

  window.DialogueEngine = DialogueEngine;
  window.NPC_DIALOGUES = NPC_DIALOGUES;

})();

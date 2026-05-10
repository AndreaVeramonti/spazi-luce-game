/**
 * Spazi Luce — Idea Collection System
 * =====================================
 * Pokédex-like collectible Idea companion system with elemental types,
 * leveling, combat integration, and a Phaser-based overlay UI.
 *
 * Each Idea is a collectible companion with an element affinity (fuoco,
 * acqua, terra, aria, luce, ombra), combat stats (HP, ATK, DEF), and
 * experience-based leveling.
 *
 * Elemental effectiveness:
 *   Fuoco > Terra > Acqua > Fuoco  (cycle)
 *   Aria  > Luce  > Ombra > Aria   (cycle)
 *   Neutro: no strengths/weaknesses
 *   Super effective = 1.5x damage, Not effective = 0.5x damage
 *
 * Exposed as window.IdeaCollection — no module system (IIFE pattern).
 *
 * @file
 */

(function () {
  'use strict';

  // ── Constants ─────────────────────────────────────────────────────────────

  /** Default base defense when IDEA_TYPES lacks def. */
  var DEFAULT_DEF_DIVISOR = 4;

  /** Experience needed per level: level * EXP_PER_LEVEL. */
  var EXP_PER_LEVEL = 5;

  /** Maximum level an Idea can reach. */
  var MAX_LEVEL = 99;

  /** Super-effective damage multiplier. */
  var SUPER_MULT = 1.5;

  /** Not-effective damage multiplier. */
  var NOT_MULT = 0.5;

  /** Default baseAtk fallback if IDEA_TYPES entry is missing. */
  var DEFAULT_ATK = 3;

  /** Default baseHp fallback if IDEA_TYPES entry is missing. */
  var DEFAULT_HP = 10;

  // ── Elemental type glyph mapping (for UI display) ─────────────────────────

  /** @type {Object<string, string>} */
  var ELEMENT_GLYPH = {
    fuoco: 'F',
    acqua: 'W',
    terra: 'E',
    aria:  'A',
    luce:  'L',
    ombra: 'O',
    neutro: 'N',
  };

  // ── Elemental Effectiveness Matrix ─────────────────────────────────────────
  //
  //   attaccante \ difensore  fuoco  acqua  terra  aria  luce  ombra
  //   fuoco                   1.0   0.5   1.5   1.0   1.0   1.0
  //   acqua                   1.5   1.0   0.5   1.0   1.0   1.0
  //   terra                   0.5   1.5   1.0   1.0   1.0   1.0
  //   aria                    1.0   1.0   1.0   1.0   1.5   0.5
  //   luce                    1.0   1.0   1.0   0.5   1.0   1.5
  //   ombra                   1.0   1.0   1.0   1.5   0.5   1.0
  //   neutro                  1.0   1.0   1.0   1.0   1.0   1.0

  /** @type {Object<string, Object<string, number>>} */
  var EFFECTIVENESS = {
    fuoco: { fuoco: 1.0, acqua: 0.5, terra: 1.5, aria: 1.0, luce: 1.0, ombra: 1.0, neutro: 1.0 },
    acqua: { fuoco: 1.5, acqua: 1.0, terra: 0.5, aria: 1.0, luce: 1.0, ombra: 1.0, neutro: 1.0 },
    terra: { fuoco: 0.5, acqua: 1.5, terra: 1.0, aria: 1.0, luce: 1.0, ombra: 1.0, neutro: 1.0 },
    aria:  { fuoco: 1.0, acqua: 1.0, terra: 1.0, aria: 1.0, luce: 1.5, ombra: 0.5, neutro: 1.0 },
    luce:  { fuoco: 1.0, acqua: 1.0, terra: 1.0, aria: 0.5, luce: 1.0, ombra: 1.5, neutro: 1.0 },
    ombra: { fuoco: 1.0, acqua: 1.0, terra: 1.0, aria: 1.5, luce: 0.5, ombra: 1.0, neutro: 1.0 },
    neutro: { fuoco: 1.0, acqua: 1.0, terra: 1.0, aria: 1.0, luce: 1.0, ombra: 1.0, neutro: 1.0 },
  };

  // ── UI Constants ──────────────────────────────────────────────────────────

  /** Number of columns in the idea list grid. */
  var GRID_COLS = 5;

  /** Card width in pixels. */
  var CARD_W = 140;

  /** Card height in pixels. */
  var CARD_H = 160;

  /** Gap between cards. */
  var CARD_GAP = 12;

  /** Overlay background opacity. */
  var OVERLAY_ALPHA = 0.85;

  /** Depth value for overlay (above all game elements). */
  var UI_DEPTH = 1000;

  /** Grid total width. */
  var GRID_TOTAL_W = GRID_COLS * CARD_W + (GRID_COLS - 1) * CARD_GAP;

  /** Grid starting X (centered on 960 canvas). */
  var GRID_X = (960 - GRID_TOTAL_W) / 2;

  /** Grid starting Y (below title). */
  var GRID_Y = 80;

  /** Detail panel width. */
  var DETAIL_W = 520;

  /** Detail panel height. */
  var DETAIL_H = 400;

  /** Detail panel X (centered). */
  var DETAIL_X = (960 - DETAIL_W) / 2;

  /** Detail panel Y. */
  var DETAIL_Y = (720 - DETAIL_H) / 2;

  // ── Color palette (QSci) ──────────────────────────────────────────────────

  var C_BG      = 0x302d2e;
  var C_CREMA   = '#f6f5ee';
  var C_VERDE   = '#cacc84';
  var C_AZZURRO = '#66c1bf';
  var C_ROSSO   = '#e63323';
  var C_ROSA    = '#f6b1a6';
  var C_VERDE_S = '#4a6741';

  var C_BG_INT  = 0x302d2e;
  var C_CREMA_INT = 0xf6f5ee;
  var C_VERDE_INT  = 0xcacc84;
  var C_AZZURRO_INT = 0x66c1bf;
  var C_ROSSO_INT   = 0xe63323;
  var C_ROSA_INT    = 0xf6b1a6;
  var C_VERDE_S_INT = 0x4a6741;

  // ═══════════════════════════════════════════════════════════════════════════
  //  Instance helpers
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Calculate baseDef from baseHp.
   * @param {number} baseHp
   * @returns {number}
   */
  function calcBaseDef(baseHp) {
    return Math.max(1, Math.floor(baseHp / DEFAULT_DEF_DIVISOR));
  }

  /**
   * Calculate exp needed to reach the next level.
   * @param {number} level
   * @returns {number}
   */
  function expToNext(level) {
    return level * EXP_PER_LEVEL;
  }

  /**
   * Look up a base idea type definition by ID from IDEA_TYPES.
   * @param {string} id
   * @returns {object|undefined}
   */
  function findTypeById(id) {
    if (typeof IDEA_TYPES === 'undefined') return undefined;
    for (var i = 0; i < IDEA_TYPES.length; i++) {
      if (IDEA_TYPES[i].id === id) {
        return IDEA_TYPES[i];
      }
    }
    return undefined;
  }

  /**
   * Create a mutable Idea instance from a type definition.
   *
   * @param {object} typeDef - Entry from IDEA_TYPES (id, name, glyph, element,
   *                           baseHp, baseAtk).
   * @returns {object} Mutable idea instance.
   */
  function createInstance(typeDef) {
    var defHp = typeof typeDef.baseHp === 'number' ? typeDef.baseHp : DEFAULT_HP;
    var defAtk = typeof typeDef.baseAtk === 'number' ? typeDef.baseAtk : DEFAULT_ATK;
    var defDef = calcBaseDef(defHp);

    return {
      id: typeDef.id,
      name: typeDef.name || typeDef.id,
      glyph: typeDef.glyph || '?',
      element: typeDef.element || 'neutro',
      hp: defHp,
      atk: defAtk,
      def: defDef,
      level: 1,
      exp: 0,
      expToNext: expToNext(1),
      baseHp: defHp,
      baseAtk: defAtk,
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  Constructor
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Create the IdeaCollection system.
   *
   * @param {Phaser.Scene} [scene] - Active Phaser scene for UI rendering.
   * @constructor
   */
  function IdeaCollection(scene) {
    /**
     * Collected ideas, keyed by id.
     * @type {Object<string, object>}
     */
    this._ideas = {};

    /**
     * Ordered list of collected idea IDs (for UI display order).
     * @type {Array<string>}
     */
    this._order = [];

    /** Phaser scene reference (for UI). */
    this.scene = scene || null;

    /** @type {boolean} Whether the overlay is visible. */
    this.visible = false;

    /** @type {boolean} Whether detail view is active. */
    this._detailView = false;

    /** @type {number} Currently selected list index. */
    this._selectedIdx = 0;

    // ── UI component references ──────────────────────────────────────────
    /** @type {Phaser.GameObjects.Container|null} */
    this._ui = null;

    /** @type {Array<Phaser.GameObjects.Container>} */
    this._cards = [];

    /** @type {Phaser.GameObjects.Container|null} */
    this._detailContainer = null;

    /** @type {Phaser.GameObjects.Rectangle|null} */
    this._selectionHl = null;

    /** @type {boolean} */
    this._keysRegistered = false;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  Public API — Collection Management
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Add an idea to the collection.
   *
   * Accepts either:
   *   - A string (type ID from IDEA_TYPES) — creates a new instance.
   *   - An object with at least { id, name, glyph, element } — used as-is.
   *
   * If the idea is already collected, this is a no-op.
   *
   * @param {string|object} ideaOrId - Idea type ID or idea object.
   * @returns {object|null} The added idea instance, or null on failure.
   */
  IdeaCollection.prototype.addIdea = function (ideaOrId) {
    var instance;

    if (typeof ideaOrId === 'string') {
      // Look up from IDEA_TYPES
      var typeDef = findTypeById(ideaOrId);
      if (!typeDef) return null;
      // Don't add duplicates
      if (this._ideas[typeDef.id]) return this._ideas[typeDef.id];
      instance = createInstance(typeDef);
    } else if (typeof ideaOrId === 'object' && ideaOrId !== null) {
      // Don't add duplicates
      if (this._ideas[ideaOrId.id]) return this._ideas[ideaOrId.id];
      // Create a proper instance with defaults
      var defHp = typeof ideaOrId.baseHp === 'number' ? ideaOrId.baseHp :
                  typeof ideaOrId.hp === 'number' ? ideaOrId.hp : DEFAULT_HP;
      var defAtk = typeof ideaOrId.baseAtk === 'number' ? ideaOrId.baseAtk :
                   typeof ideaOrId.atk === 'number' ? ideaOrId.atk : DEFAULT_ATK;

      instance = {
        id: ideaOrId.id,
        name: ideaOrId.name || ideaOrId.id,
        glyph: ideaOrId.glyph || '?',
        element: ideaOrId.element || 'neutro',
        hp: defHp,
        atk: defAtk,
        def: calcBaseDef(defHp),
        level: ideaOrId.level || 1,
        exp: ideaOrId.exp || 0,
        expToNext: ideaOrId.expToNext || expToNext(ideaOrId.level || 1),
        baseHp: defHp,
        baseAtk: defAtk,
      };
    } else {
      return null;
    }

    this._ideas[instance.id] = instance;
    this._order.push(instance.id);

    // Sync with Player.ideas if available
    if (typeof Player !== 'undefined' && Player.prototype && this.scene &&
        this.scene.player && typeof this.scene.player.addIdea === 'function') {
      this.scene.player.addIdea(instance);
    }

    return instance;
  };

  /**
   * Get all collected ideas (ordered by acquisition).
   *
   * @returns {Array<object>} Array of idea instances.
   */
  IdeaCollection.prototype.getIdeas = function () {
    var result = [];
    for (var i = 0; i < this._order.length; i++) {
      result.push(this._ideas[this._order[i]]);
    }
    return result;
  };

  /**
   * Get a specific idea by its identifier.
   *
   * @param {string} id - Idea identifier.
   * @returns {object|undefined} The idea instance, or undefined.
   */
  IdeaCollection.prototype.getIdea = function (id) {
    return this._ideas[id];
  };

  /**
   * Check whether an idea has been collected.
   *
   * @param {string} id - Idea identifier.
   * @returns {boolean} True if the idea is in the collection.
   */
  IdeaCollection.prototype.hasIdea = function (id) {
    return this._ideas.hasOwnProperty(id);
  };

  /**
   * Get the total number of collected ideas.
   *
   * @returns {number}
   */
  IdeaCollection.prototype.count = function () {
    return this._order.length;
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Public API — Leveling & EXP
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Add experience points to an idea.
   * Automatically triggers levelUp when exp threshold is reached.
   *
   * @param {string} ideaId - Idea identifier.
   * @param {number} amount - EXP to add.
   * @returns {{leveledUp: boolean, newLevel: number}} Result.
   */
  IdeaCollection.prototype.addExp = function (ideaId, amount) {
    var idea = this._ideas[ideaId];
    if (!idea) return { leveledUp: false, newLevel: 0 };

    idea.exp += amount;
    var leveledUp = false;

    while (idea.exp >= idea.expToNext && idea.level < MAX_LEVEL) {
      idea.exp -= idea.expToNext;
      this.levelUp(ideaId);
      leveledUp = true;
    }

    // Cap exp at expToNext when at max level
    if (idea.level >= MAX_LEVEL && idea.exp > idea.expToNext) {
      idea.exp = idea.expToNext;
    }

    return { leveledUp: leveledUp, newLevel: idea.level };
  };

  /**
   * Level up an idea: adds +1 to a random stat (hp, atk, or def)
   * and increments level.
   *
   * @param {string} ideaId - Idea identifier.
   * @returns {object|null} The idea instance after leveling, or null.
   */
  IdeaCollection.prototype.levelUp = function (ideaId) {
    var idea = this._ideas[ideaId];
    if (!idea) return null;
    if (idea.level >= MAX_LEVEL) return idea;

    // Pick a random stat to increase
    var stats = ['hp', 'atk', 'def'];
    var stat = stats[Math.floor(Math.random() * stats.length)];
    idea[stat] += 1;

    idea.level += 1;
    idea.expToNext = expToNext(idea.level);

    return idea;
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Public API — Combat
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Calculate elemental effectiveness multiplier.
   *
   * @param {string} attackElement - Element of the attacking idea.
   * @param {string} defendElement - Element of the defending entity.
   * @returns {number} Multiplier (1.5, 1.0, or 0.5).
   */
  IdeaCollection.prototype.getEffectiveness = function (attackElement, defendElement) {
    var atk = (attackElement || 'neutro').toLowerCase();
    var def = (defendElement || 'neutro').toLowerCase();

    var row = EFFECTIVENESS[atk];
    if (!row) return 1.0;

    var mult = row[def];
    if (typeof mult !== 'number') return 1.0;

    return mult;
  };

  /**
   * Get a human-readable label for the effectiveness multiplier.
   *
   * @param {number} mult
   * @returns {string}
   */
  function effectivenessLabel(mult) {
    if (mult >= SUPER_MULT) return 'Super efficace!';
    if (mult <= NOT_MULT) return 'Poco efficace...';
    return 'Normale';
  }

  /**
   * Use an idea in combat against a target.
   *
   * Calculates damage based on:
   *   baseDamage = idea.atk
   *   finalDamage = baseDamage * elementalMultiplier
   *
   * @param {string} ideaId - Idea identifier to use.
   * @param {object} target - Target object with at least { element }.
   * @returns {{damage: number, multiplier: number, label: string, element: string}}
   */
  IdeaCollection.prototype.useInCombat = function (ideaId, target) {
    var idea = this._ideas[ideaId];
    if (!idea) {
      return { damage: 0, multiplier: 1.0, label: 'Idea non trovata!', element: 'neutro' };
    }

    var targetElement = (target && target.element) || 'neutro';
    var mult = this.getEffectiveness(idea.element, targetElement);
    var baseDamage = idea.atk || 1;
    var finalDamage = Math.round(baseDamage * mult);
    var label = effectivenessLabel(mult);

    return {
      damage: Math.max(1, finalDamage),
      multiplier: mult,
      label: label,
      element: idea.element,
    };
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Public API — Persistence
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Serialize the collection state for saving.
   *
   * @returns {{ideas: Array<object>}} Serializable data.
   */
  IdeaCollection.prototype.save = function () {
    var ideas = [];
    for (var i = 0; i < this._order.length; i++) {
      var idea = this._ideas[this._order[i]];
      ideas.push({
        id: idea.id,
        name: idea.name,
        glyph: idea.glyph,
        element: idea.element,
        hp: idea.hp,
        atk: idea.atk,
        def: idea.def,
        level: idea.level,
        exp: idea.exp,
        expToNext: idea.expToNext,
      });
    }
    return { ideas: ideas };
  };

  /**
   * Restore collection state from saved data.
   *
   * @param {object} data - Data from save(), must have { ideas: Array }.
   */
  IdeaCollection.prototype.load = function (data) {
    if (!data || !data.ideas) return;

    this._ideas = {};
    this._order = [];

    for (var i = 0; i < data.ideas.length; i++) {
      var s = data.ideas[i];
      var idea = {
        id: s.id,
        name: s.name,
        glyph: s.glyph || '?',
        element: s.element || 'neutro',
        hp: typeof s.hp === 'number' ? s.hp : DEFAULT_HP,
        atk: typeof s.atk === 'number' ? s.atk : DEFAULT_ATK,
        def: typeof s.def === 'number' ? s.def : 1,
        level: s.level || 1,
        exp: s.exp || 0,
        expToNext: s.expToNext || expToNext(s.level || 1),
      };
      this._ideas[idea.id] = idea;
      this._order.push(idea.id);
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  UI — Create
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Create the Phaser overlay UI elements and register keyboard handlers.
   * Must be called once after the scene is available.
   *
   * @param {Phaser.Scene} [scene] - Optional scene override (uses internal one).
   */
  IdeaCollection.prototype.createUI = function (scene) {
    if (scene) this.scene = scene;
    if (!this.scene) return;
    if (this._ui !== null) return; // Already created

    var self = this;
    var s = this.scene;

    // ── Main Container ──────────────────────────────────────────────────
    this._ui = s.add.container(0, 0);
    this._ui.setDepth(UI_DEPTH);
    this._ui.setVisible(false);

    // ── Overlay Background ──────────────────────────────────────────────
    var overlay = s.add.rectangle(480, 360, 960, 720, C_BG_INT, OVERLAY_ALPHA);
    overlay.setStrokeStyle(2, C_AZZURRO_INT);
    this._ui.add(overlay);

    // ── Title ───────────────────────────────────────────────────────────
    var title = s.add.text(480, 28, '✦ COLLEZIONE IDEE ✦', {
      fontFamily: 'QSci',
      fontSize: '20px',
      color: C_CREMA,
      align: 'center',
    });
    title.setOrigin(0.5, 0.5);
    this._ui.add(title);

    // ── Instruction text ────────────────────────────────────────────────
    var instrY = 720 - 24;
    var instr = s.add.text(480, instrY, '[P] Chiudi  |  [← →] Seleziona  |  [INVIO] Dettagli', {
      fontFamily: 'QSci',
      fontSize: '11px',
      color: C_AZZURRO,
      align: 'center',
    });
    instr.setOrigin(0.5, 0.5);
    this._ui.add(instr);

    // ── Selection Highlight ─────────────────────────────────────────────
    this._selectionHl = s.add.rectangle(0, 0, CARD_W + 4, CARD_H + 4, 0x000000, 0);
    this._selectionHl.setStrokeStyle(2, C_CREMA_INT);
    this._ui.add(this._selectionHl);

    // ── Keyboard Registration ──────────────────────────────────────────
    if (!this._keysRegistered && s.input && s.input.keyboard) {
      s.input.keyboard.on('keydown-P', function () {
        self.toggle();
      });

      s.input.keyboard.on('keydown-LEFT', function () {
        if (self.visible && !self._detailView) {
          self._navigate(-1);
        }
      });

      s.input.keyboard.on('keydown-RIGHT', function () {
        if (self.visible && !self._detailView) {
          self._navigate(1);
        }
      });

      s.input.keyboard.on('keydown-UP', function () {
        if (self.visible && !self._detailView) {
          self._navigate(-GRID_COLS);
        }
      });

      s.input.keyboard.on('keydown-DOWN', function () {
        if (self.visible && !self._detailView) {
          self._navigate(GRID_COLS);
        }
      });

      s.input.keyboard.on('keydown-ENTER', function () {
        if (self.visible) {
          if (self._detailView) {
            self._hideDetail();
          } else {
            self._showDetail();
          }
        }
      });

      s.input.keyboard.on('keydown-ESC', function () {
        if (self.visible) {
          if (self._detailView) {
            self._hideDetail();
          } else {
            self.hide();
          }
        }
      });

      this._keysRegistered = true;
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  UI — Show / Hide / Toggle
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Show the collection overlay.
   */
  IdeaCollection.prototype.show = function () {
    if (!this._ui) return;
    this.visible = true;
    this._detailView = false;
    this._selectedIdx = 0;
    this._renderGrid();
    this._ui.setVisible(true);
  };

  /**
   * Hide the collection overlay.
   */
  IdeaCollection.prototype.hide = function () {
    if (!this._ui) return;
    this.visible = false;
    this._detailView = false;
    this._ui.setVisible(false);
    this._destroyDetail();
  };

  /**
   * Toggle the collection overlay visibility.
   */
  IdeaCollection.prototype.toggle = function () {
    if (this.visible) {
      this.hide();
    } else {
      this.show();
    }
  };

  /**
   * Destroy the UI and clean up keyboard handlers.
   */
  IdeaCollection.prototype.destroy = function () {
    this._destroyCards();
    this._destroyDetail();
    if (this._ui) {
      this._ui.destroy();
      this._ui = null;
    }
    this._selectionHl = null;
    this._keysRegistered = false;
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Internal — Grid Rendering
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Render the main grid view of collected ideas.
   * @private
   */
  IdeaCollection.prototype._renderGrid = function () {
    this._destroyCards();
    if (!this._ui) return;

    var s = this.scene;
    if (!s) return;

    var ideas = this.getIdeas();
    var count = ideas.length;

    if (count === 0) {
      // Show empty state
      var emptyText = s.add.text(480, 360, 'Nessuna idea raccolta...', {
        fontFamily: 'QSci',
        fontSize: '16px',
        color: C_VERDE,
        align: 'center',
      });
      emptyText.setOrigin(0.5, 0.5);
      this._cards.push(emptyText);
      this._ui.add(emptyText);
      return;
    }

    for (var i = 0; i < count; i++) {
      var idea = ideas[i];
      var col = i % GRID_COLS;
      var row = Math.floor(i / GRID_COLS);
      var cx = GRID_X + col * (CARD_W + CARD_GAP);
      var cy = GRID_Y + row * (CARD_H + CARD_GAP);

      var card = this._createCard(s, idea, cx, cy);
      this._cards.push(card);
      this._ui.add(card);
    }

    this._updateSelection();
  };

  /**
   * Create a single idea card (glyph + name + level + element).
   * @private
   * @param {Phaser.Scene} s
   * @param {object} idea
   * @param {number} x - Left edge of the card.
   * @param {number} y - Top edge of the card.
   * @returns {Phaser.GameObjects.Container}
   */
  IdeaCollection.prototype._createCard = function (s, idea, x, y) {
    var card = s.add.container(x, y);

    // Card background
    var bg = s.add.rectangle(
      CARD_W / 2, CARD_H / 2,
      CARD_W, CARD_H,
      C_VERDE_S_INT, 0.4
    );
    bg.setStrokeStyle(1, C_AZZURRO_INT);
    card.add(bg);

    // Glyph (large, centered top)
    var glyph = s.add.text(CARD_W / 2, 20, idea.glyph, {
      fontFamily: 'QSciIcon',
      fontSize: '48px',
      color: C_CREMA,
      align: 'center',
    });
    glyph.setOrigin(0.5, 0.5);
    card.add(glyph);

    // Element type label
    var elemLetter = ELEMENT_GLYPH[idea.element] || '?';
    var elemText = s.add.text(CARD_W / 2, 62, elemLetter, {
      fontFamily: 'QSci',
      fontSize: '14px',
      color: C_AZZURRO,
      align: 'center',
    });
    elemText.setOrigin(0.5, 0.5);
    card.add(elemText);

    // Name
    var nameText = s.add.text(CARD_W / 2, 88, idea.name, {
      fontFamily: 'QSci',
      fontSize: '12px',
      color: C_CREMA,
      align: 'center',
      wordWrap: { width: CARD_W - 12 },
    });
    nameText.setOrigin(0.5, 0.5);
    card.add(nameText);

    // Level
    var lvlText = s.add.text(CARD_W / 2, 120, 'LV.' + idea.level, {
      fontFamily: 'QSci',
      fontSize: '14px',
      color: C_VERDE,
      align: 'center',
    });
    lvlText.setOrigin(0.5, 0.5);
    card.add(lvlText);

    // EXP bar background
    var barW = CARD_W - 24;
    var barH = 6;
    var barX = (CARD_W - barW) / 2;
    var barY = 138;

    var barBg = s.add.rectangle(barX + barW / 2, barY + barH / 2, barW, barH, 0x1a1a1a);
    card.add(barBg);

    // EXP bar fill
    var expRatio = idea.expToNext > 0 ? idea.exp / idea.expToNext : 0;
    expRatio = Math.min(1, Math.max(0, expRatio));
    var fillW = Math.max(1, Math.floor(barW * expRatio));
    var barFill = s.add.rectangle(barX + fillW / 2, barY + barH / 2, fillW, barH, C_AZZURRO_INT);
    card.add(barFill);

    return card;
  };

  /**
   * Destroy all card objects.
   * @private
   */
  IdeaCollection.prototype._destroyCards = function () {
    for (var i = 0; i < this._cards.length; i++) {
      if (this._cards[i]) {
        this._cards[i].destroy();
      }
    }
    this._cards = [];
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Internal — Navigation & Selection
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Navigate the selection by delta.
   * @param {number} delta - Number of positions to move.
   * @private
   */
  IdeaCollection.prototype._navigate = function (delta) {
    var count = this._order.length;
    if (count === 0) return;

    var newIdx = this._selectedIdx + delta;
    // Clamp to valid range
    if (newIdx < 0) newIdx = 0;
    if (newIdx >= count) newIdx = count - 1;
    // Don't wrap — just stop at edges
    if (newIdx === this._selectedIdx) return;

    this._selectedIdx = newIdx;
    this._updateSelection();
  };

  /**
   * Update the selection highlight position.
   * @private
   */
  IdeaCollection.prototype._updateSelection = function () {
    if (!this._selectionHl) return;

    var col = this._selectedIdx % GRID_COLS;
    var row = Math.floor(this._selectedIdx / GRID_COLS);
    var cx = GRID_X + col * (CARD_W + CARD_GAP) + CARD_W / 2;
    var cy = GRID_Y + row * (CARD_H + CARD_GAP) + CARD_H / 2;

    this._selectionHl.setPosition(cx, cy);
    this._selectionHl.setSize(CARD_W + 4, CARD_H + 4);
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Internal — Detail View
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Show the detail view for the currently selected idea.
   * @private
   */
  IdeaCollection.prototype._showDetail = function () {
    var idea = this._ideas[this._order[this._selectedIdx]];
    if (!idea) return;

    this._detailView = true;
    this._renderDetail(idea);
  };

  /**
   * Hide the detail view and return to the grid.
   * @private
   */
  IdeaCollection.prototype._hideDetail = function () {
    this._detailView = false;
    this._destroyDetail();

    // Show grid again
    this._renderGrid();
  };

  /**
   * Render the detail panel for a specific idea.
   * @private
   * @param {object} idea
   */
  IdeaCollection.prototype._renderDetail = function (idea) {
    this._destroyDetail();
    if (!this._ui) return;

    var s = this.scene;
    if (!s) return;

    // Dim overlay more
    var dimBg = s.add.rectangle(480, 360, 960, 720, C_BG_INT, 0.7);
    this._detailContainer = s.add.container(0, 0);
    this._detailContainer.setDepth(UI_DEPTH + 1);
    this._detailContainer.add(dimBg);

    // Detail panel background
    var panel = s.add.rectangle(
      480, DETAIL_Y + DETAIL_H / 2,
      DETAIL_W, DETAIL_H,
      C_BG_INT, 0.95
    );
    panel.setStrokeStyle(2, C_AZZURRO_INT);
    this._detailContainer.add(panel);

    // Large glyph
    var glyph = s.add.text(480, DETAIL_Y + 60, idea.glyph, {
      fontFamily: 'QSciIcon',
      fontSize: '72px',
      color: C_CREMA,
      align: 'center',
    });
    glyph.setOrigin(0.5, 0.5);
    this._detailContainer.add(glyph);

    // Name
    var name = s.add.text(480, DETAIL_Y + 110, idea.name, {
      fontFamily: 'QSci',
      fontSize: '22px',
      color: C_CREMA,
      align: 'center',
    });
    name.setOrigin(0.5, 0.5);
    this._detailContainer.add(name);

    // Element type
    var elemStr = idea.element.charAt(0).toUpperCase() + idea.element.slice(1);
    var elemColor = C_AZZURRO;
    var elemText = s.add.text(480, DETAIL_Y + 138, 'Tipo: ' + elemStr, {
      fontFamily: 'QSci',
      fontSize: '14px',
      color: elemColor,
      align: 'center',
    });
    elemText.setOrigin(0.5, 0.5);
    this._detailContainer.add(elemText);

    // Stats
    var statsX = DETAIL_X + 60;
    var statsY = DETAIL_Y + 175;
    var statGap = 28;

    var stats = [
      { label: 'HP',  value: idea.hp },
      { label: 'ATK', value: idea.atk },
      { label: 'DEF', value: idea.def },
      { label: 'LV.', value: idea.level },
    ];

    for (var i = 0; i < stats.length; i++) {
      var stat = stats[i];
      var statLabel = s.add.text(statsX, statsY + i * statGap, stat.label + ':', {
        fontFamily: 'QSci',
        fontSize: '14px',
        color: C_VERDE,
      });
      this._detailContainer.add(statLabel);

      var statValue = s.add.text(DETAIL_X + DETAIL_W - 60, statsY + i * statGap, '' + stat.value, {
        fontFamily: 'QSci',
        fontSize: '14px',
        color: C_CREMA,
        align: 'right',
      });
      statValue.setOrigin(1, 0);
      this._detailContainer.add(statValue);
    }

    // EXP
    var expY = statsY + 4 * statGap + 10;
    var expLabel = s.add.text(statsX, expY, 'EXP:', {
      fontFamily: 'QSci',
      fontSize: '14px',
      color: C_VERDE,
    });
    this._detailContainer.add(expLabel);

    var expText = s.add.text(DETAIL_X + DETAIL_W - 60, expY, idea.exp + ' / ' + idea.expToNext, {
      fontFamily: 'QSci',
      fontSize: '14px',
      color: C_CREMA,
      align: 'right',
    });
    expText.setOrigin(1, 0);
    this._detailContainer.add(expText);

    // EXP bar
    var expBarW = DETAIL_W - 120;
    var expBarH = 8;
    var expBarX = DETAIL_X + 60;
    var expBarY = expY + 24;

    var expBg = s.add.rectangle(expBarX + expBarW / 2, expBarY + expBarH / 2, expBarW, expBarH, 0x1a1a1a);
    this._detailContainer.add(expBg);

    var expRatio = idea.expToNext > 0 ? idea.exp / idea.expToNext : 0;
    expRatio = Math.min(1, Math.max(0, expRatio));
    var expFillW = Math.max(1, Math.floor(expBarW * expRatio));
    var expFill = s.add.rectangle(expBarX + expFillW / 2, expBarY + expBarH / 2, expFillW, expBarH, C_VERDE_INT);
    this._detailContainer.add(expFill);

    // Instructions
    var instrDetail = s.add.text(480, DETAIL_Y + DETAIL_H - 24, '[INVIO/ESC] Torna indietro', {
      fontFamily: 'QSci',
      fontSize: '11px',
      color: C_AZZURRO,
      align: 'center',
    });
    instrDetail.setOrigin(0.5, 0.5);
    this._detailContainer.add(instrDetail);
  };

  /**
   * Destroy the detail view container.
   * @private
   */
  IdeaCollection.prototype._destroyDetail = function () {
    if (this._detailContainer) {
      this._detailContainer.destroy();
      this._detailContainer = null;
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Public API — Utility
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Get the ELEMENT_GLYPH mapping for UI use.
   * @returns {Object<string, string>}
   */
  IdeaCollection.prototype.getElementGlyphs = function () {
    var copy = {};
    for (var key in ELEMENT_GLYPH) {
      if (ELEMENT_GLYPH.hasOwnProperty(key)) {
        copy[key] = ELEMENT_GLYPH[key];
      }
    }
    return copy;
  };

  /**
   * Get the effectiveness matrix for display/debugging.
   * @returns {Object<string, Object<string, number>>}
   */
  IdeaCollection.prototype.getEffectivenessMatrix = function () {
    // Return a shallow copy for safety
    var copy = {};
    for (var atk in EFFECTIVENESS) {
      if (EFFECTIVENESS.hasOwnProperty(atk)) {
        copy[atk] = {};
        for (var def in EFFECTIVENESS[atk]) {
          if (EFFECTIVENESS[atk].hasOwnProperty(def)) {
            copy[atk][def] = EFFECTIVENESS[atk][def];
          }
        }
      }
    }
    return copy;
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Export
  // ═══════════════════════════════════════════════════════════════════════════

  window.IdeaCollection = IdeaCollection;

})();

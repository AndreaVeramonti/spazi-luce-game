/**
 * Spazi Luce — Game State Manager + EventBus
 * ===========================================
 * Centralised game state machine and pub/sub event system that
 * coordinates all game systems, preserves state across scene
 * transitions, and manages save/load persistence.
 *
 * EventBus (window.EventBus):
 *   on(event, cb) / off(event, cb) / emit(event, data)
 *   Events: tool:collected, idea:collected, space:completed,
 *           boss:defeated, enemy:encountered,
 *           player:damaged, player:healed,
 *           game:saved, game:loaded
 *
 * GameStateManager (window.GameStateManager):
 *   Singleton that owns the canonical game state.  Scenes read
 *   and mutate state through its API rather than directly.
 *
 * Exposed as window.EventBus + window.GameStateManager — no module
 * system (IIFE pattern).  Depends on window.SaveManager.
 *
 * @file
 */

(function () {
  'use strict';

  // ═══════════════════════════════════════════════════════════════════════════
  //  EventBus — lightweight pub/sub
  // ═══════════════════════════════════════════════════════════════════════════

  /** @type {Object<string, Function[]>} */
  var _ebListeners = {};

  /**
   * EventBus — global pub/sub for decoupled system communication.
   * @namespace EventBus
   */
  window.EventBus = {

    /**
     * Subscribe to an event.
     *
     * @param {string}   event    Event name (e.g. 'space:completed').
     * @param {Function} callback Handler invoked when the event fires.
     * @returns {EventBus} Self for chaining.
     */
    on: function (event, callback) {
      if (typeof event !== 'string' || typeof callback !== 'function') return this;
      if (!_ebListeners[event]) _ebListeners[event] = [];
      _ebListeners[event].push(callback);
      return this;
    },

    /**
     * Unsubscribe a previously registered callback.
     *
     * @param {string}   event    Event name.
     * @param {Function} callback The exact function reference to remove.
     * @returns {EventBus} Self for chaining.
     */
    off: function (event, callback) {
      if (!_ebListeners[event]) return this;
      _ebListeners[event] = _ebListeners[event].filter(function (cb) {
        return cb !== callback;
      });
      return this;
    },

    /**
     * Publish an event, synchronously calling all subscribers.
     *
     * @param {string} event Event name.
     * @param {*}      data  Payload passed to each handler.
     * @returns {EventBus} Self for chaining.
     */
    emit: function (event, data) {
      if (!_ebListeners[event]) return this;
      // Slice to guard against mutations during iteration.
      var cbs = _ebListeners[event].slice();
      for (var i = 0; i < cbs.length; i++) {
        cbs[i](data);
      }
      return this;
    },
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Space → Scene Key mapping
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Maps SPACES constant values to their Phaser scene keys.
   * @private
   * @type {Object<string, string>}
   */
  var SPACE_TO_SCENE = {};
  SPACE_TO_SCENE['studio']        = 'HubScene';
  SPACE_TO_SCENE['attrezzoteca']  = 'AttrezzotecaScene';
  SPACE_TO_SCENE['fonte']         = 'FonteScene';
  SPACE_TO_SCENE['orto']          = 'OrtoScene';
  SPACE_TO_SCENE['trasformazione'] = 'TrasformazioneScene';
  SPACE_TO_SCENE['pensatoio']     = 'PensatoioScene';

  // ═══════════════════════════════════════════════════════════════════════════
  //  State helpers
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Build a fresh default game state for a new game.
   *
   * Iterates over the global SPACES enum (defined in constants.js) so
   * that adding a space in constants.js automatically adds it here.
   *
   * @returns {Object} Fresh state object.
   * @private
   */
  function defaultState() {
    var spaces = {};
    var key;
    for (key in SPACES) {
      if (SPACES.hasOwnProperty(key)) {
        var sid = SPACES[key];
        spaces[sid] = {
          completed:   false,
          bossDefeated: false,
          visited:     false,
        };
      }
    }

    return {
      version: 1,
      player: {
        x: 12,
        y: 15,
        direction: { x: 0, y: -1 },
        hp: 20,
        maxHp: 20,
        tools: [],
        ideas: [],
        inventory: [],
        space: 'studio',
      },
      inventory: [],
      ideas: [],
      spaces: spaces,
      settings: {
        musicVolume: 0.7,
        sfxVolume: 0.8,
      },
      lastSpace: 'studio',
      encounteredEnemies: [],
      timestamp: 0,
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  Internal state (not directly accessible — go through the API)
  // ═══════════════════════════════════════════════════════════════════════════

  /** @type {Object|null} Current game state. */
  var _state = null;

  // ═══════════════════════════════════════════════════════════════════════════
  //  GameStateManager API
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * GameStateManager — singleton that owns the canonical game state.
   *
   * @namespace GameStateManager
   */
  window.GameStateManager = {

    // ── Lifecycle ──────────────────────────────────────────────────────────

    /**
     * Initialise the game state.
     *
     * If `isNewGame` is true (or no save exists), resets to a clean state
     * starting in STUDIO.  Otherwise restores from the auto-save slot.
     *
     * @param {boolean} [isNewGame=false] Force a fresh state.
     * @returns {GameStateManager} Self for chaining.
     */
    init: function (isNewGame) {
      if (isNewGame) {
        this.resetForNewGame();
      } else {
        var loaded = this.load();
        if (!loaded) {
          this.resetForNewGame();
        }
      }
      return this;
    },

    /**
     * Return the current state object.
     *
     * Scenes should read state rather than mutating it directly.
     *
     * @returns {Object|null} Current state, or null if uninitialized.
     */
    getState: function () {
      return _state;
    },

    // ── Space progression ──────────────────────────────────────────────────

    /**
     * Mark a space as fully completed.
     *
     * Emits 'space:completed' on the EventBus.
     *
     * @param {string} spaceId Space identifier (e.g. 'attrezzoteca').
     * @returns {boolean} True if the space was found and updated.
     */
    completeSpace: function (spaceId) {
      if (!_state || !_state.spaces || !_state.spaces[spaceId]) return false;
      if (_state.spaces[spaceId].completed) return true; // idempotent
      _state.spaces[spaceId].completed = true;
      _state.spaces[spaceId].visited   = true;
      EventBus.emit('space:completed', { spaceId: spaceId });
      return true;
    },

    /**
     * Record that the boss of a space has been defeated.
     *
     * Emits 'boss:defeated' on the EventBus.
     *
     * @param {string} spaceId Space identifier.
     * @returns {boolean} True if the space was found and updated.
     */
    setBossDefeated: function (spaceId) {
      if (!_state || !_state.spaces || !_state.spaces[spaceId]) return false;
      if (_state.spaces[spaceId].bossDefeated) return true; // idempotent
      _state.spaces[spaceId].bossDefeated = true;
      EventBus.emit('boss:defeated', { spaceId: spaceId });
      return true;
    },

    /**
     * Check whether a space has been fully completed.
     *
     * @param {string} spaceId Space identifier.
     * @returns {boolean}
     */
    isSpaceCompleted: function (spaceId) {
      if (!_state || !_state.spaces || !_state.spaces[spaceId]) return false;
      return _state.spaces[spaceId].completed === true;
    },

    /**
     * Check whether the boss of a space has been defeated.
     *
     * @param {string} spaceId Space identifier.
     * @returns {boolean}
     */
    isBossDefeated: function (spaceId) {
      if (!_state || !_state.spaces || !_state.spaces[spaceId]) return false;
      return _state.spaces[spaceId].bossDefeated === true;
    },

    /**
     * Check the global ending condition.
     *
     * The game is complete when ALL 6 spaces are completed AND the
     * PENSATOIO (final) boss has been defeated.
     *
     * @returns {boolean}
     */
    isGameComplete: function () {
      if (!_state || !_state.spaces) return false;

      var allCompleted = true;
      var sid;
      for (sid in _state.spaces) {
        if (_state.spaces.hasOwnProperty(sid)) {
          if (!_state.spaces[sid].completed) {
            allCompleted = false;
            break;
          }
        }
      }

      return allCompleted &&
        _state.spaces['pensatoio'] &&
        _state.spaces['pensatoio'].bossDefeated === true;
    },

    // ── Save / Load ────────────────────────────────────────────────────────

    /**
     * Persist the current game state via SaveManager.
     *
     * Uses the auto-save slot (0) by default.  Call with a slot number
     * for manual saves.
     *
     * @param {number} [slot=0] Save slot index (0 = auto, 1-3 = manual).
     * @returns {boolean} True on success.
     */
    save: function (slot) {
      if (!_state) return false;
      _state.timestamp = Date.now();
      var ok = SaveManager.save(typeof slot === 'number' ? slot : 0, _state);
      if (ok) EventBus.emit('game:saved', { slot: slot, state: _state });
      return ok;
    },

    /**
     * Restore state from a save slot.
     *
     * Loads from the auto-save slot (0) by default.  Falls back to
     * a new-game state if no save exists.
     *
     * @param {number} [slot=0] Save slot index.
     * @returns {boolean} True when a valid save was loaded.
     */
    load: function (slot) {
      var data = SaveManager.load(typeof slot === 'number' ? slot : 0);
      if (data) {
        _state = data;
        // Ensure backward-compatible fields
        if (!_state.lastSpace) {
          _state.lastSpace = _state.player && _state.player.space
            ? _state.player.space
            : 'studio';
        }
        EventBus.emit('game:loaded', { state: _state });
        return true;
      }
      return false;
    },

    // ── Scene transition tracking ──────────────────────────────────────────

    /**
     * Return the last visited space (for "Continue" / load game).
     *
     * @returns {string} Space ID — defaults to 'studio'.
     */
    getLastSpace: function () {
      if (!_state) return 'studio';
      return _state.lastSpace || 'studio';
    },

    /**
     * Record a transition into a space.
     *
     * Called by every scene in its `create()` to track where the
     * player last was.  Also updates `player.space` and marks
     * the space as visited.
     *
     * @param {string} spaceId Space identifier.
     */
    setLastSpace: function (spaceId) {
      if (!_state) return;
      _state.lastSpace  = spaceId;
      if (_state.player) _state.player.space = spaceId;
      if (_state.spaces && _state.spaces[spaceId]) {
        _state.spaces[spaceId].visited = true;
      }
    },

    // ── Enemy encounter tracking ──────────────────────────────────────────

    /**
     * Record that the player has encountered a specific enemy type.
     *
     * Emits 'enemy:encountered' on the EventBus.
     *
     * @param {string} type - Enemy type key ('base', 'veloce', etc.).
     * @returns {boolean} True if new encounter was recorded.
     */
    addEncounteredEnemy: function (type) {
      if (!_state) return false;
      if (!_state.encounteredEnemies) {
        _state.encounteredEnemies = [];
      }
      if (_state.encounteredEnemies.indexOf(type) !== -1) return false;
      _state.encounteredEnemies.push(type);
      EventBus.emit('enemy:encountered', { type: type });
      return true;
    },

    /**
     * Return the list of encountered enemy type keys.
     *
     * @returns {string[]}
     */
    getEncounteredEnemies: function () {
      if (!_state || !_state.encounteredEnemies) return [];
      return _state.encounteredEnemies.slice();
    },

    // ── Reset ──────────────────────────────────────────────────────────────

    /**
     * Wipe all state and start fresh in STUDIO.
     */
    resetForNewGame: function () {
      _state = defaultState();
      EventBus.emit('game:loaded', { state: _state });
    },

    // ── Player sync ────────────────────────────────────────────────────────

    /**
     * Copy the runtime Player instance's current data into the
     * persisted game state.  Call before save() to ensure the
     * stored state reflects the latest position, HP, tools, etc.
     *
     * @param {object} player A Player instance with standard fields.
     */
    syncFromPlayer: function (player) {
      if (!_state || !player) return;
      _state.player.x        = player.x;
      _state.player.y        = player.y;
      _state.player.direction = {
        x: player.direction.x,
        y: player.direction.y,
      };
      _state.player.hp    = player.hp;
      _state.player.maxHp = player.maxHp;
      _state.player.tools = Array.isArray(player.tools)
        ? player.tools.slice()
        : [];
      _state.player.ideas = Array.isArray(player.ideas)
        ? player.ideas.slice()
        : [];
    },

    // ── Utilities ──────────────────────────────────────────────────────────

    /**
     * Resolve a space ID to its corresponding Phaser scene key.
     *
     * @param {string} spaceId Space identifier.
     * @returns {string} Scene key (e.g. 'AttrezzotecaScene').
     */
    getSceneKey: function (spaceId) {
      return SPACE_TO_SCENE[spaceId] || 'HubScene';
    },
  };

})();

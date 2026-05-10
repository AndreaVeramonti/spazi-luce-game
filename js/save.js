/**
 * Spazi Luce — Save Manager
 * localStorage-based save/load system with inline RLE compression,
 * validation, export/import, and 4 save slots (1 auto + 3 manual).
 *
 * Slot layout:
 *   0 = auto-save (written automatically via autoSave)
 *   1-3 = manual save slots (presented as saveSlot1 .. saveSlot3)
 *
 * All operations use try/catch around localStorage access.
 * Compression (run-length encoding) is applied automatically when
 * the serialised JSON exceeds COMPRESS_THRESHOLD (5000 chars).
 *
 * Exposed as window.SaveManager — no module system, no external deps.
 *
 * @file
 */

(function () {
  'use strict';

  // ── Internal Constants ──────────────────────────────────────────────────────

  /** @const {string} localStorage key prefix for all save data. */
  var SAVE_PREFIX = 'spaziluce_save_';

  /** @const {number} Current save format version (for future migration). */
  var SAVE_VERSION = 1;

  /** @const {number} Auto-save slot index. */
  var AUTO_SLOT = 0;

  /** @const {number} Number of manual save slots (indices 1 .. TOTAL_MANUAL). */
  var TOTAL_MANUAL = 3;

  /**
   * Apply RLE compression when the raw JSON string exceeds this length.
   * @const {number}
   */
  var COMPRESS_THRESHOLD = 5000;

  /** @const {string} Single-character marker for RLE-compressed blocks. */
  var RLE_MARKER = '\x01';

  // ── Run-Length Encoding (inline, no external library) ───────────────────────

  /**
   * Compress a string using run-length encoding.
   *
   * Consecutive identical characters repeating 3 or more times are encoded as:
   *   \x01<count_byte><char>
   * where count_byte.charCodeAt(0) equals the run length (max 255).
   *
   * JSON.stringify() output never contains \x01 (SOH control character),
   * so this encoding is unambiguous and safe for game-state data.
   *
   * @param {string} str Input string to compress.
   * @returns {string} Compressed string (may be longer for very short inputs).
   */
  function compress(str) {
    if (typeof str !== 'string' || str.length < 4) return str;

    var result = '';
    var i = 0;
    var len = str.length;

    while (i < len) {
      var count = 1;
      while (i + count < len && str[i + count] === str[i]) {
        count++;
      }

      if (count >= 3) {
        result += RLE_MARKER + String.fromCharCode(count) + str[i];
      } else {
        result += str[i].repeat(count);
      }

      i += count;
    }

    return result;
  }

  /**
   * Decompress a string previously compressed with compress().
   *
   * @param {string} str Compressed string.
   * @returns {string} Decompressed original string.
   */
  function decompress(str) {
    if (typeof str !== 'string' || str.indexOf(RLE_MARKER) === -1) return str;

    var result = '';
    var i = 0;
    var len = str.length;

    while (i < len) {
      if (str[i] === RLE_MARKER) {
        // Marker byte followed by count-byte then the character to repeat
        var count = str.charCodeAt(i + 1);
        var ch = str[i + 2];
        result += ch.repeat(count);
        i += 3;
      } else {
        result += str[i];
        i++;
      }
    }

    return result;
  }

  /**
   * Conditionally compress — only applies RLE when the string is long enough.
   *
   * @param {string} str Serialised JSON string.
   * @returns {string} Original string or its compressed form.
   */
  function maybeCompress(str) {
    return str.length > COMPRESS_THRESHOLD ? compress(str) : str;
  }

  /**
   * Conditionally decompress — only processes strings that contain the marker.
   *
   * @param {string} str Potentially compressed string.
   * @returns {string} Decompressed original string.
   */
  function maybeDecompress(str) {
    return typeof str === 'string' && str.indexOf(RLE_MARKER) !== -1
      ? decompress(str)
      : str;
  }

  // ── Validation ──────────────────────────────────────────────────────────────

  /**
   * Validate a parsed object against the expected GameState shape.
   *
   * Checks all required top-level keys and player sub-properties.
   * Optional sub-fields (settings, spaces.explored) are accepted but not
   * required — the validator focuses on the minimum viable state shape.
   *
   * @param {*} data Value to validate (typically parsed from JSON).
   * @returns {boolean} True when data has a valid GameState shape.
   */
  function validateSave(data) {
    if (!data || typeof data !== 'object') return false;
    if (typeof data.version !== 'number') return false;

    // ── player ────────────────────────────────────────────────────────────
    var p = data.player;
    if (!p || typeof p !== 'object') return false;
    if (typeof p.x !== 'number' || typeof p.y !== 'number') return false;
    if (typeof p.hp !== 'number' || typeof p.maxHp !== 'number') return false;
    if (!Array.isArray(p.tools)) return false;
    if (!Array.isArray(p.ideas)) return false;
    if (!Array.isArray(p.inventory)) return false;
    if (typeof p.space !== 'string') return false;

    // ── spaces ────────────────────────────────────────────────────────────
    if (!data.spaces || typeof data.spaces !== 'object') return false;

    // ── timestamp ─────────────────────────────────────────────────────────
    if (typeof data.timestamp !== 'number') return false;

    return true;
  }

  // ── LocalStorage Helpers (safe wrappers) ────────────────────────────────────

  /**
   * Safely read from localStorage. Returns null on any failure.
   *
   * @param {string} key localStorage key.
   * @returns {string|null} Stored value or null.
   */
  function safeGetItem(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      console.warn('[SaveManager] localStorage read failed for', key, e);
      return null;
    }
  }

  /**
   * Safely write to localStorage. Handles QuotaExceededError gracefully.
   *
   * @param {string} key localStorage key.
   * @param {string} value Value to store.
   * @returns {boolean} True on success.
   */
  function safeSetItem(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch (e) {
      if (e.name === 'QuotaExceededError' || e.code === 22) {
        console.warn('[SaveManager] QuotaExceededError — could not save', key);
      } else {
        console.warn('[SaveManager] localStorage write failed for', key, e);
      }
      return false;
    }
  }

  /**
   * Safely remove a key from localStorage.
   *
   * @param {string} key localStorage key.
   */
  function safeRemoveItem(key) {
    try {
      localStorage.removeItem(key);
    } catch (e) {
      console.warn('[SaveManager] localStorage remove failed for', key, e);
    }
  }

  /**
   * Build the full localStorage key for a save slot.
   *
   * @param {number} slot Slot index (0 .. TOTAL_MANUAL).
   * @returns {string} e.g. 'spaziluce_save_1'
   */
  function slotKey(slot) {
    return SAVE_PREFIX + slot;
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  /**
   * SaveManager — global save/load API attached to window.
   *
   * @namespace SaveManager
   */
  window.SaveManager = {

    // ── Core CRUD ─────────────────────────────────────────────────────────

    /**
     * Persist a full GameState snapshot to a save slot.
     *
     * Attaches `version` (for future migration) and `timestamp` to the
     * snapshot automatically. The player sub-object is deep-copied so
     * the caller can continue mutating the original state.
     *
     * @param {number} slot Slot index (0 for auto-save, 1-3 for manual).
     * @param {Object} gameState Complete game state to persist.
     * @param {Object} gameState.player Player snapshot.
     * @param {number} gameState.player.x Grid x-position.
     * @param {number} gameState.player.y Grid y-position.
     * @param {*}      gameState.player.direction Current facing direction.
     * @param {number} gameState.player.hp Current hit points.
     * @param {number} gameState.player.maxHp Maximum hit points.
     * @param {string[]} gameState.player.tools Collected tool IDs.
     * @param {string[]} gameState.player.ideas Equipped idea IDs.
     * @param {Array}  gameState.player.inventory Inventory items.
     * @param {string} gameState.player.space Current space ID.
     * @param {Array}  [gameState.inventory] Flat inventory list.
     * @param {Array}  [gameState.ideas] All idea companions.
     * @param {Object} [gameState.spaces] Per-space progress.
     * @param {Object} [gameState.settings] Audio settings.
     * @param {number} [gameState.settings.musicVolume] 0-1.
     * @param {number} [gameState.settings.sfxVolume] 0-1.
     * @returns {boolean} True when the save was written successfully.
     */
    save: function (slot, gameState) {
      if (typeof slot !== 'number' || slot < 0 || slot > TOTAL_MANUAL) {
        console.warn('[SaveManager] invalid slot:', slot);
        return false;
      }
      if (!gameState || typeof gameState !== 'object') {
        console.warn('[SaveManager] invalid gameState');
        return false;
      }

      // Build a clean snapshot — shallow-clone arrays/objects so mutation
      // of the original state does not corrupt the stored save.
      var player = gameState.player;
      var saveData = {
        version: SAVE_VERSION,
        player: {
          x: player.x,
          y: player.y,
          direction: player.direction,
          hp: player.hp,
          maxHp: player.maxHp,
          tools: Array.isArray(player.tools) ? player.tools.slice() : [],
          ideas: Array.isArray(player.ideas) ? player.ideas.slice() : [],
          inventory: Array.isArray(player.inventory) ? player.inventory.slice() : [],
          space: player.space,
        },
        inventory: Array.isArray(gameState.inventory) ? gameState.inventory.slice() : [],
        ideas: Array.isArray(gameState.ideas) ? gameState.ideas.slice() : [],
        spaces: gameState.spaces ? Object.assign({}, gameState.spaces) : {},
        lastSpace: gameState.lastSpace || (player ? player.space : 'studio'),
        settings: gameState.settings
          ? {
              musicVolume: gameState.settings.musicVolume,
              sfxVolume: gameState.settings.sfxVolume,
            }
          : { musicVolume: 0.7, sfxVolume: 0.8 },
        timestamp: Date.now(),
      };

      var json = JSON.stringify(saveData);
      var stored = maybeCompress(json);

      return safeSetItem(slotKey(slot), stored);
    },

    /**
     * Load a previously saved GameState from a slot.
     *
     * Automatically handles decompression and validation. Returns null
     * if the slot is empty, corrupt, or fails validation.
     *
     * @param {number} slot Slot index (0-3).
     * @returns {Object|null} Full GameState object, or null.
     */
    load: function (slot) {
      if (typeof slot !== 'number' || slot < 0 || slot > TOTAL_MANUAL) {
        console.warn('[SaveManager] invalid slot:', slot);
        return null;
      }

      var stored = safeGetItem(slotKey(slot));
      if (stored === null) return null;

      var json = maybeDecompress(stored);

      var data;
      try {
        data = JSON.parse(json);
      } catch (e) {
        console.warn('[SaveManager] failed to parse save from slot', slot, e);
        return null;
      }

      if (!validateSave(data)) {
        console.warn('[SaveManager] validation failed for slot', slot);
        return null;
      }

      return data;
    },

    /**
     * Delete a save from a slot.
     *
     * @param {number} slot Slot index (0-3).
     */
    deleteSave: function (slot) {
      if (typeof slot !== 'number' || slot < 0 || slot > TOTAL_MANUAL) {
        console.warn('[SaveManager] invalid slot:', slot);
        return;
      }
      safeRemoveItem(slotKey(slot));
    },

    /**
     * List all occupied save slots with summary metadata.
     *
     * Designed for the save-select screen — each entry includes
     * the player's current space and tool count so the player can
     * identify which save to load.
     *
     * @returns {Array<{slot: number, timestamp: number, space: string, tools: number}>}
     */
    listSaves: function () {
      var result = [];

      for (var i = 0; i <= TOTAL_MANUAL; i++) {
        var stored = safeGetItem(slotKey(i));
        if (stored === null) continue;

        var json = maybeDecompress(stored);
        var data;
        try {
          data = JSON.parse(json);
        } catch (e) {
          continue;
        }

        if (!validateSave(data)) continue;

        result.push({
          slot: i,
          timestamp: data.timestamp,
          space: data.player.space || '',
          tools: Array.isArray(data.player.tools) ? data.player.tools.length : 0,
        });
      }

      return result;
    },

    /**
     * Check whether a specific slot contains a valid save.
     *
     * @param {number} slot Slot index (0-3).
     * @returns {boolean}
     */
    hasSave: function (slot) {
      if (typeof slot !== 'number' || slot < 0 || slot > TOTAL_MANUAL) {
        return false;
      }

      var stored = safeGetItem(slotKey(slot));
      if (stored === null) return false;

      var json = maybeDecompress(stored);
      var data;
      try {
        data = JSON.parse(json);
      } catch (e) {
        return false;
      }

      return validateSave(data);
    },

    /**
     * Find the most recent save across all slots (including auto-save).
     *
     * Useful for "Continue" functionality — the player's latest
     * progress regardless of which slot they used.
     *
     * @returns {Object|null} Latest GameState, or null if no saves exist.
     */
    getLatestSave: function () {
      var best = null;
      var bestTime = -1;

      for (var i = 0; i <= TOTAL_MANUAL; i++) {
        var data = this.load(i);
        if (data && data.timestamp > bestTime) {
          bestTime = data.timestamp;
          best = data;
        }
      }

      return best;
    },

    // ── Auto-save ─────────────────────────────────────────────────────────

    /**
     * Convenience wrapper — saves to the auto-save slot (index 0).
     *
     * @param {Object} gameState Full game state to persist.
     * @returns {boolean} True on success.
     */
    autoSave: function (gameState) {
      return this.save(AUTO_SLOT, gameState);
    },

    /**
     * Convenience wrapper — loads from the auto-save slot (index 0).
     *
     * @returns {Object|null} Auto-save GameState, or null.
     */
    getAutoSave: function () {
      return this.load(AUTO_SLOT);
    },

    // ── Export / Import ────────────────────────────────────────────────

    /**
     * Export a save slot as a human-readable JSON string.
     *
     * The exported JSON is NOT compressed and is pretty-printed,
     * suitable for manual backup or sharing save files.
     *
     * @param {number} slot Slot index (0-3).
     * @returns {string|null} Formatted JSON, or null if slot is empty/invalid.
     */
    exportSave: function (slot) {
      var stored = safeGetItem(slotKey(slot));
      if (stored === null) return null;

      var json = maybeDecompress(stored);
      var data;
      try {
        data = JSON.parse(json);
      } catch (e) {
        return null;
      }

      if (!validateSave(data)) return null;

      return JSON.stringify(data, null, 2);
    },

    /**
     * Import a save from a JSON string produced by exportSave().
     *
     * Validates the data, stamps the current version and a fresh
     * timestamp, then writes it to the specified slot.
     *
     * @param {number} slot Slot index (0-3).
     * @param {string} jsonString JSON string to import.
     * @returns {boolean} True on success.
     */
    importSave: function (slot, jsonString) {
      if (typeof slot !== 'number' || slot < 0 || slot > TOTAL_MANUAL) {
        console.warn('[SaveManager] invalid slot:', slot);
        return false;
      }
      if (typeof jsonString !== 'string') {
        console.warn('[SaveManager] importSave requires a JSON string');
        return false;
      }

      var data;
      try {
        data = JSON.parse(jsonString);
      } catch (e) {
        console.warn('[SaveManager] importSave — invalid JSON:', e);
        return false;
      }

      if (!validateSave(data)) {
        console.warn('[SaveManager] importSave — validation failed');
        return false;
      }

      // Stamp current version and fresh timestamp
      data.version = SAVE_VERSION;
      data.timestamp = Date.now();

      var json = JSON.stringify(data);
      var stored = maybeCompress(json);

      return safeSetItem(slotKey(slot), stored);
    },

    // ── Utilities ─────────────────────────────────────────────────────────

    /**
     * Public validation helper — checks whether a raw object conforms
     * to the GameState shape expected by the save system.
     *
     * @param {*} data Value to inspect.
     * @returns {boolean}
     */
    validateSave: function (data) {
      return validateSave(data);
    },

    /**
     * Return the current save format version number.
     *
     * Useful for future migration logic when the GameState shape
     * evolves across game updates.
     *
     * @returns {number}
     */
    getVersion: function () {
      return SAVE_VERSION;
    },
  };
})();

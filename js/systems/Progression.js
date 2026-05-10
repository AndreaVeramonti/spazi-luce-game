/**
 * Spazi Luce — Progression System
 * =================================
 * Metroidvania-style gating logic for space accessibility.
 * Determines which spaces the player can enter based on collected
 * tools and ideas, and provides human-readable lock reasons.
 *
 * Exposed as window.ProgressionSystem — no module system (IIFE pattern).
 *
 * @file
 */

(function () {
  'use strict';

  // ── Lock Reason Messages ──────────────────────────────────────────────────

  /** @type {Object<string, string|null>} */
  var LOCK_REASONS = {};

  LOCK_REASONS[SPACES.ATTREZZOTECA]   = null;
  LOCK_REASONS[SPACES.FONTE]          = "Serve il Martello per distruggere i muri";
  LOCK_REASONS[SPACES.ORTO]           = "Serve la Chiave dell'Acqua per irrigare";
  LOCK_REASONS[SPACES.TRASFORMAZIONE] = "Servono 3 Idee raccolte";
  LOCK_REASONS[SPACES.PENSATOIO]      = "Serve la Medaglia per accedere";

  // ── Constructor ───────────────────────────────────────────────────────────

  /**
   * Create a new ProgressionSystem instance.
   *
   * The system is stateless with respect to gating rules — all dynamic
   * state comes from the `player` argument passed to each method.
   *
   * @constructor
   */
  function ProgressionSystem() {
    // No instance state needed — all rules derive from player state.
  }

  // ── Unlock Checking ───────────────────────────────────────────────────────

  /**
   * Check whether a given space is unlocked for the specified player.
   *
   * Gating rules:
   *   ATTREZZOTECA — always open (first space)
   *   FONTE        — requires the Martello tool
   *   ORTO         — requires the Chiave dell'Acqua tool
   *   TRASFORMAZIONE — requires 3+ collected ideas
   *   PENSATOIO    — requires the Medaglia tool
   *
   * @param {string}  spaceId - Space identifier (from SPACES constants).
   * @param {object}  player  - Player object with hasTool() and ideas[].
   * @returns {boolean} True if the space is accessible.
   */
  ProgressionSystem.prototype.checkUnlock = function (spaceId, player) {
    // Always-open spaces checked before player guard.
    if (spaceId === SPACES.STUDIO || spaceId === SPACES.ATTREZZOTECA) {
      return true;
    }

    if (!player || typeof player.hasTool !== 'function') return false;

    switch (spaceId) {
      case SPACES.FONTE:
        return player.hasTool(TOOLS.MARTELLO);
      case SPACES.ORTO:
        return player.hasTool(TOOLS.CHIAVE_ACQUA);
      case SPACES.TRASFORMAZIONE:
        return Array.isArray(player.ideas) && player.ideas.length >= 3;
      case SPACES.PENSATOIO:
        return player.hasTool(TOOLS.MEDAGLIA);
      default:
        return false;
    }
  };

  // ── Lock Reason ───────────────────────────────────────────────────────────

  /**
   * Get a human-readable description of why a space is locked.
   *
   * @param {string} spaceId - Space identifier (from SPACES constants).
   * @returns {string|null} Lock reason string, or null if always open.
   */
  ProgressionSystem.prototype.getLockReason = function (spaceId) {
    return LOCK_REASONS.hasOwnProperty(spaceId)
      ? LOCK_REASONS[spaceId]
      : 'Accesso negato';
  };

  // ── Available Spaces ───────────────────────────────────────────────────────

  /**
   * Get an array of space IDs that the player can currently access.
   *
   * @param {object} player - Player object with hasTool() and ideas[].
   * @returns {string[]} Array of accessible space IDs.
   */
  ProgressionSystem.prototype.getAvailableSpaces = function (player) {
    var result = [];
    var key;

    for (key in SPACES) {
      if (SPACES.hasOwnProperty(key)) {
        if (this.checkUnlock(SPACES[key], player)) {
          result.push(SPACES[key]);
        }
      }
    }

    return result;
  };

  // ── Game Completion ───────────────────────────────────────────────────────

  /**
   * Check whether the player has completed the entire game.
   *
   * Completion requires:
   *   - All 3 key tools collected (martello, chiave_acqua, medaglia)
   *   - At least 3 ideas collected (implies TRASFORMAZIONE cleared)
   *   - PENSATOIO boss defeated (tracked via player.pensatoioBossDefeated)
   *
   * @param {object} player - Player object with hasTool(), ideas[], and
   *                          optional pensatoioBossDefeated flag.
   * @returns {boolean} True if the game is complete.
   */
  ProgressionSystem.prototype.isGameComplete = function (player) {
    if (!player || typeof player.hasTool !== 'function') return false;

    return (
      player.hasTool(TOOLS.MARTELLO) &&
      player.hasTool(TOOLS.CHIAVE_ACQUA) &&
      player.hasTool(TOOLS.MEDAGLIA) &&
      Array.isArray(player.ideas) &&
      player.ideas.length >= 3 &&
      player.pensatoioBossDefeated === true
    );
  };

  // ── Export ────────────────────────────────────────────────────────────────

  window.ProgressionSystem = ProgressionSystem;

})();

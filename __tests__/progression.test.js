/**
 * Spazi Luce — Progression System Tests
 * =======================================
 * Tests for window.ProgressionSystem: space unlock conditions,
 * lock reasons, available spaces, and game completion checks.
 */

import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { loadConstants, loadScript } from './test-helpers';

describe('ProgressionSystem', () => {
  /** @type {ProgressionSystem} */
  var prog;

  beforeAll(() => {
    loadConstants();
    loadScript('js/systems/Progression.js');
  });

  beforeEach(() => {
    prog = new window.ProgressionSystem();
  });

  // ── Constructor ───────────────────────────────────────────────────────────

  describe('constructor', () => {
    it('creates an instance without errors', () => {
      expect(prog).toBeInstanceOf(window.ProgressionSystem);
    });

    it('exposes all required methods', () => {
      expect(typeof prog.checkUnlock).toBe('function');
      expect(typeof prog.getLockReason).toBe('function');
      expect(typeof prog.getAvailableSpaces).toBe('function');
      expect(typeof prog.isGameComplete).toBe('function');
    });
  });

  // ── checkUnlock — ATTREZZOTECA ────────────────────────────────────────────

  describe('checkUnlock — ATTREZZOTECA', () => {
    it('is always unlocked even with empty player', () => {
      var player = { hasTool: function () { return false; }, ideas: [] };
      expect(prog.checkUnlock('attrezzoteca', player)).toBe(true);
    });

    it('is always unlocked with null player (graceful fallback)', () => {
      expect(prog.checkUnlock('attrezzoteca', null)).toBe(true);
    });

    it('is always unlocked with undefined player', () => {
      expect(prog.checkUnlock('attrezzoteca', undefined)).toBe(true);
    });
  });

  // ── checkUnlock — STUDIO ──────────────────────────────────────────────────

  describe('checkUnlock — STUDIO', () => {
    it('is always unlocked (hub)', () => {
      var player = { hasTool: function () { return false; }, ideas: [] };
      expect(prog.checkUnlock('studio', player)).toBe(true);
    });
  });

  // ── checkUnlock — FONTE ───────────────────────────────────────────────────

  describe('checkUnlock — FONTE', () => {
    it('is locked when player has no tools', () => {
      var player = makePlayer({ hasMartello: false });
      expect(prog.checkUnlock('fonte', player)).toBe(false);
    });

    it('is unlocked when player has martello', () => {
      var player = makePlayer({ hasMartello: true });
      expect(prog.checkUnlock('fonte', player)).toBe(true);
    });

    it('remains locked if player has other tools but not martello', () => {
      var player = {
        hasTool: function (id) { return id === 'chiave_acqua'; },
        ideas: [],
      };
      expect(prog.checkUnlock('fonte', player)).toBe(false);
    });

    it('returns false for null player', () => {
      expect(prog.checkUnlock('fonte', null)).toBe(false);
    });

    it('returns false for player without hasTool', () => {
      expect(prog.checkUnlock('fonte', { ideas: [] })).toBe(false);
    });
  });

  // ── checkUnlock — ORTO ────────────────────────────────────────────────────

  describe('checkUnlock — ORTO', () => {
    it('is locked when player has no tools', () => {
      var player = makePlayer({});
      expect(prog.checkUnlock('orto', player)).toBe(false);
    });

    it('is unlocked when player has chiave_acqua', () => {
      var player = makePlayer({ hasChiaveAcqua: true });
      expect(prog.checkUnlock('orto', player)).toBe(true);
    });

    it('remains locked if player has martello but not chiave_acqua', () => {
      var player = makePlayer({ hasMartello: true });
      expect(prog.checkUnlock('orto', player)).toBe(false);
    });
  });

  // ── checkUnlock — TRASFORMAZIONE ──────────────────────────────────────────

  describe('checkUnlock — TRASFORMAZIONE', () => {
    it('is locked when player has fewer than 3 ideas', () => {
      var player = makePlayer({});
      player.ideas = [{ id: 'a' }, { id: 'b' }];
      expect(prog.checkUnlock('trasformazione', player)).toBe(false);
    });

    it('is locked when player has 0 ideas', () => {
      var player = makePlayer({});
      player.ideas = [];
      expect(prog.checkUnlock('trasformazione', player)).toBe(false);
    });

    it('is unlocked when player has exactly 3 ideas', () => {
      var player = makePlayer({});
      player.ideas = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
      expect(prog.checkUnlock('trasformazione', player)).toBe(true);
    });

    it('is unlocked when player has more than 3 ideas', () => {
      var player = makePlayer({});
      player.ideas = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
      expect(prog.checkUnlock('trasformazione', player)).toBe(true);
    });

    it('is locked when ideas is undefined', () => {
      var player = makePlayer({});
      player.ideas = undefined;
      expect(prog.checkUnlock('trasformazione', player)).toBe(false);
    });

    it('is locked when ideas is not an array', () => {
      var player = makePlayer({});
      player.ideas = 'not-array';
      expect(prog.checkUnlock('trasformazione', player)).toBe(false);
    });
  });

  // ── checkUnlock — PENSATOIO ───────────────────────────────────────────────

  describe('checkUnlock — PENSATOIO', () => {
    it('is locked when player has no tools', () => {
      var player = makePlayer({});
      expect(prog.checkUnlock('pensatoio', player)).toBe(false);
    });

    it('is unlocked when player has medaglia', () => {
      var player = makePlayer({ hasMedaglia: true });
      expect(prog.checkUnlock('pensatoio', player)).toBe(true);
    });

    it('remains locked if player has other tools but not medaglia', () => {
      var player = makePlayer({ hasMartello: true, hasChiaveAcqua: true });
      expect(prog.checkUnlock('pensatoio', player)).toBe(false);
    });
  });

  // ── checkUnlock — unknown space ───────────────────────────────────────────

  describe('checkUnlock — unknown space', () => {
    it('returns false for unrecognised space ID', () => {
      var player = makePlayer({ hasMartello: true });
      expect(prog.checkUnlock('nonexistent', player)).toBe(false);
    });
  });

  // ── getLockReason ─────────────────────────────────────────────────────────

  describe('getLockReason', () => {
    it('returns null for ATTREZZOTECA (always open)', () => {
      expect(prog.getLockReason('attrezzoteca')).toBeNull();
    });

    it('returns correct reason for FONTE', () => {
      expect(prog.getLockReason('fonte')).toBe(
        "Serve il Martello per distruggere i muri"
      );
    });

    it('returns correct reason for ORTO', () => {
      expect(prog.getLockReason('orto')).toBe(
        "Serve la Chiave dell'Acqua per irrigare"
      );
    });

    it('returns correct reason for TRASFORMAZIONE', () => {
      expect(prog.getLockReason('trasformazione')).toBe(
        "Servono 3 Idee raccolte"
      );
    });

    it('returns correct reason for PENSATOIO', () => {
      expect(prog.getLockReason('pensatoio')).toBe(
        "Serve la Medaglia per accedere"
      );
    });

    it('returns fallback for unknown space', () => {
      expect(prog.getLockReason('unknown_space')).toBe('Accesso negato');
    });
  });

  // ── getAvailableSpaces ────────────────────────────────────────────────────

  describe('getAvailableSpaces', () => {
    it('returns only studio and attrezzoteca for empty player', () => {
      var player = makePlayer({});
      var spaces = prog.getAvailableSpaces(player);
      expect(spaces).toContain('studio');
      expect(spaces).toContain('attrezzoteca');
      expect(spaces).not.toContain('fonte');
      expect(spaces).not.toContain('orto');
      expect(spaces).not.toContain('trasformazione');
      expect(spaces).not.toContain('pensatoio');
    });

    it('includes fonte when player has martello', () => {
      var player = makePlayer({ hasMartello: true });
      var spaces = prog.getAvailableSpaces(player);
      expect(spaces).toContain('fonte');
      expect(spaces).not.toContain('orto');
    });

    it('includes orto when player has chiave_acqua', () => {
      var player = makePlayer({ hasChiaveAcqua: true });
      var spaces = prog.getAvailableSpaces(player);
      expect(spaces).toContain('orto');
    });

    it('includes trasformazione when player has 3+ ideas', () => {
      var player = makePlayer({});
      player.ideas = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
      var spaces = prog.getAvailableSpaces(player);
      expect(spaces).toContain('trasformazione');
    });

    it('includes pensatoio when player has medaglia', () => {
      var player = makePlayer({ hasMedaglia: true });
      var spaces = prog.getAvailableSpaces(player);
      expect(spaces).toContain('pensatoio');
    });

    it('returns all spaces for a fully-equipped player', () => {
      var player = makePlayer({
        hasMartello: true,
        hasChiaveAcqua: true,
        hasMedaglia: true,
      });
      player.ideas = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
      var spaces = prog.getAvailableSpaces(player);
      expect(spaces).toContain('studio');
      expect(spaces).toContain('attrezzoteca');
      expect(spaces).toContain('fonte');
      expect(spaces).toContain('orto');
      expect(spaces).toContain('trasformazione');
      expect(spaces).toContain('pensatoio');
    });
  });

  // ── isGameComplete ────────────────────────────────────────────────────────

  describe('isGameComplete', () => {
    it('returns false for brand-new player', () => {
      var player = makePlayer({});
      player.ideas = [];
      expect(prog.isGameComplete(player)).toBe(false);
    });

    it('returns false when missing some tools', () => {
      var player = makePlayer({ hasMartello: true });
      player.ideas = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
      expect(prog.isGameComplete(player)).toBe(false);
    });

    it('returns false when insufficient ideas', () => {
      var player = makePlayer({
        hasMartello: true,
        hasChiaveAcqua: true,
        hasMedaglia: true,
      });
      player.ideas = [{ id: 'a' }];
      expect(prog.isGameComplete(player)).toBe(false);
    });

    it('returns false when pensatoio boss not defeated', () => {
      var player = makePlayer({
        hasMartello: true,
        hasChiaveAcqua: true,
        hasMedaglia: true,
      });
      player.ideas = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
      player.pensatoioBossDefeated = false;
      expect(prog.isGameComplete(player)).toBe(false);
    });

    it('returns false when pensatoioBossDefeated is undefined', () => {
      var player = makePlayer({
        hasMartello: true,
        hasChiaveAcqua: true,
        hasMedaglia: true,
      });
      player.ideas = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
      expect(prog.isGameComplete(player)).toBe(false);
    });

    it('returns true when all conditions met', () => {
      var player = makePlayer({
        hasMartello: true,
        hasChiaveAcqua: true,
        hasMedaglia: true,
      });
      player.ideas = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
      player.pensatoioBossDefeated = true;
      expect(prog.isGameComplete(player)).toBe(true);
    });

    it('returns false for null player', () => {
      expect(prog.isGameComplete(null)).toBe(false);
    });

    it('returns false for player without hasTool function', () => {
      expect(prog.isGameComplete({ ideas: [] })).toBe(false);
    });
  });

  // ── Helper ────────────────────────────────────────────────────────────────

  /**
   * Build a mock player object with controllable hasTool behaviour.
   *
   * @param {object} opts - Options.
   * @param {boolean} [opts.hasMartello] - Whether hasTool('martello') returns true.
   * @param {boolean} [opts.hasChiaveAcqua] - Whether hasTool('chiave_acqua') returns true.
   * @param {boolean} [opts.hasMedaglia] - Whether hasTool('medaglia') returns true.
   * @returns {object} Mock player.
   */
  function makePlayer(opts) {
    var tools = [];
    if (opts.hasMartello) tools.push({ id: 'martello' });
    if (opts.hasChiaveAcqua) tools.push({ id: 'chiave_acqua' });
    if (opts.hasMedaglia) tools.push({ id: 'medaglia' });

    return {
      tools: tools,
      ideas: [],
      hasTool: function (toolId) {
        return this.tools.some(function (t) { return t.id === toolId; });
      },
    };
  }
});

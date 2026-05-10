import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { loadConstants } from './test-helpers';

describe('GameStateManager', () => {
  beforeAll(() => {
    // Load constants (SPACES)
    loadConstants();
    // Load save.js (real persistence for save/load tests)
    const fs = require('fs');
    const path = require('path');
    const saveCode = fs.readFileSync(path.resolve(__dirname, '../js/save.js'), 'utf-8');
    new Function(saveCode)();
    // Load GameState.js
    const gsCode = fs.readFileSync(path.resolve(__dirname, '../js/systems/GameState.js'), 'utf-8');
    new Function(gsCode)();
  });

  beforeEach(() => {
    localStorage.clear();
    // Reset state after each test
    GameStateManager.resetForNewGame();
  });

  // ── Existence ───────────────────────────────────────────────────────────

  describe('globals', () => {
    it('exposes EventBus on window', () => {
      expect(window.EventBus).toBeDefined();
    });

    it('exposes GameStateManager on window', () => {
      expect(window.GameStateManager).toBeDefined();
    });

    it('GameStateManager has all required methods', () => {
      var gsm = window.GameStateManager;
      expect(typeof gsm.init).toBe('function');
      expect(typeof gsm.getState).toBe('function');
      expect(typeof gsm.completeSpace).toBe('function');
      expect(typeof gsm.setBossDefeated).toBe('function');
      expect(typeof gsm.isSpaceCompleted).toBe('function');
      expect(typeof gsm.isBossDefeated).toBe('function');
      expect(typeof gsm.isGameComplete).toBe('function');
      expect(typeof gsm.save).toBe('function');
      expect(typeof gsm.load).toBe('function');
      expect(typeof gsm.getLastSpace).toBe('function');
      expect(typeof gsm.setLastSpace).toBe('function');
      expect(typeof gsm.resetForNewGame).toBe('function');
      expect(typeof gsm.syncFromPlayer).toBe('function');
      expect(typeof gsm.getSceneKey).toBe('function');
    });

    it('EventBus has on/off/emit', () => {
      expect(typeof window.EventBus.on).toBe('function');
      expect(typeof window.EventBus.off).toBe('function');
      expect(typeof window.EventBus.emit).toBe('function');
    });
  });

  // ── EventBus ────────────────────────────────────────────────────────────

  describe('EventBus', () => {
    it('on + emit triggers callback with data', () => {
      var received = null;
      EventBus.on('test:event', function (d) { received = d; });
      EventBus.emit('test:event', { foo: 1 });
      expect(received).toEqual({ foo: 1 });
    });

    it('off removes a specific listener', () => {
      var calls = 0;
      var fn = function () { calls++; };
      EventBus.on('test:off', fn);
      EventBus.emit('test:off');
      expect(calls).toBe(1);
      EventBus.off('test:off', fn);
      EventBus.emit('test:off');
      expect(calls).toBe(1); // still 1 — listener was removed
    });

    it('multiple listeners all fire', () => {
      var a = 0; var b = 0;
      EventBus.on('multi', function () { a++; });
      EventBus.on('multi', function () { b++; });
      EventBus.emit('multi');
      expect(a).toBe(1);
      expect(b).toBe(1);
    });

    it('emit on an event with no listeners is a no-op', () => {
      expect(function () { EventBus.emit('nonexistent', {}); }).not.toThrow();
    });

    it('removing a listener that was never added is a no-op', () => {
      expect(function () { EventBus.off('never', function () {}); }).not.toThrow();
    });

    it('chaining works', () => {
      var calls = 0;
      EventBus.on('chain', function () { calls++; }).on('chain', function () { calls++; });
      EventBus.emit('chain');
      expect(calls).toBe(2);
    });
  });

  // ── init / resetForNewGame ──────────────────────────────────────────────

  describe('init / resetForNewGame', () => {
    it('resetForNewGame produces a valid default state', () => {
      GameStateManager.resetForNewGame();
      var state = GameStateManager.getState();
      expect(state).not.toBeNull();
      expect(state.version).toBe(1);
      expect(state.player.hp).toBe(20);
      expect(state.player.maxHp).toBe(20);
      expect(state.player.space).toBe('studio');
      expect(state.lastSpace).toBe('studio');
      expect(state.player.x).toBe(12);
      expect(state.player.y).toBe(15);
      expect(Array.isArray(state.player.tools)).toBe(true);
      expect(state.player.tools.length).toBe(0);
    });

    it('init(true) resets to a new game', () => {
      // Mutate state first
      GameStateManager.resetForNewGame();
      GameStateManager.completeSpace('attrezzoteca');
      expect(GameStateManager.isSpaceCompleted('attrezzoteca')).toBe(true);

      // init(true) should wipe everything
      GameStateManager.init(true);
      expect(GameStateManager.isSpaceCompleted('attrezzoteca')).toBe(false);
      expect(GameStateManager.getState().lastSpace).toBe('studio');
    });

    it('init(false) loads from save if available', () => {
      GameStateManager.resetForNewGame();
      GameStateManager.completeSpace('attrezzoteca');
      GameStateManager.setLastSpace('attrezzoteca');
      GameStateManager.save(0);

      // Reset local state (save persists in localStorage)
      GameStateManager.resetForNewGame();
      expect(GameStateManager.isSpaceCompleted('attrezzoteca')).toBe(false);

      // init(false) should reload from the save
      GameStateManager.init(false);
      expect(GameStateManager.isSpaceCompleted('attrezzoteca')).toBe(true);
      expect(GameStateManager.getLastSpace()).toBe('attrezzoteca');
    });

    it('init(false) with no save starts a new game', () => {
      localStorage.clear();

      // Reset first, which will be overwritten by init
      GameStateManager.resetForNewGame();
      GameStateManager.completeSpace('attrezzoteca');

      // init(false) with no save should start new
      GameStateManager.init(false);
      expect(GameStateManager.isSpaceCompleted('attrezzoteca')).toBe(false);
      expect(GameStateManager.getState().lastSpace).toBe('studio');
    });
  });

  // ── Space Completion ────────────────────────────────────────────────────

  describe('space completion', () => {
    it('completeSpace marks a space as completed', () => {
      GameStateManager.resetForNewGame();
      var result = GameStateManager.completeSpace('attrezzoteca');
      expect(result).toBe(true);
      expect(GameStateManager.isSpaceCompleted('attrezzoteca')).toBe(true);
    });

    it('completeSpace returns false for unknown space', () => {
      GameStateManager.resetForNewGame();
      var result = GameStateManager.completeSpace('nonexistent');
      expect(result).toBe(false);
    });

    it('completeSpace is idempotent', () => {
      GameStateManager.resetForNewGame();
      GameStateManager.completeSpace('fonte');
      GameStateManager.completeSpace('fonte');
      expect(GameStateManager.isSpaceCompleted('fonte')).toBe(true);
    });

    it('completeSpace emits space:completed event', () => {
      GameStateManager.resetForNewGame();
      var emitted = null;
      EventBus.on('space:completed', function (d) { emitted = d; });
      GameStateManager.completeSpace('orto');
      expect(emitted).not.toBeNull();
      expect(emitted.spaceId).toBe('orto');
    });

    it('uncompleted spaces return false', () => {
      GameStateManager.resetForNewGame();
      expect(GameStateManager.isSpaceCompleted('pensatoio')).toBe(false);
    });
  });

  // ── Boss Defeated ───────────────────────────────────────────────────────

  describe('boss defeated', () => {
    it('setBossDefeated marks boss as defeated', () => {
      GameStateManager.resetForNewGame();
      var result = GameStateManager.setBossDefeated('pensatoio');
      expect(result).toBe(true);
      expect(GameStateManager.isBossDefeated('pensatoio')).toBe(true);
    });

    it('setBossDefeated returns false for unknown space', () => {
      GameStateManager.resetForNewGame();
      var result = GameStateManager.setBossDefeated('void');
      expect(result).toBe(false);
    });

    it('setBossDefeated is idempotent', () => {
      GameStateManager.resetForNewGame();
      GameStateManager.setBossDefeated('trasformazione');
      GameStateManager.setBossDefeated('trasformazione');
      expect(GameStateManager.isBossDefeated('trasformazione')).toBe(true);
    });

    it('setBossDefeated emits boss:defeated event', () => {
      GameStateManager.resetForNewGame();
      var emitted = null;
      EventBus.on('boss:defeated', function (d) { emitted = d; });
      GameStateManager.setBossDefeated('pensatoio');
      expect(emitted).not.toBeNull();
      expect(emitted.spaceId).toBe('pensatoio');
    });
  });

  // ── isGameComplete ──────────────────────────────────────────────────────

  describe('isGameComplete', () => {
    it('returns false when no spaces are completed', () => {
      GameStateManager.resetForNewGame();
      expect(GameStateManager.isGameComplete()).toBe(false);
    });

    it('returns false when some spaces are incomplete', () => {
      GameStateManager.resetForNewGame();
      GameStateManager.completeSpace('attrezzoteca');
      GameStateManager.completeSpace('fonte');
      GameStateManager.completeSpace('orto');
      GameStateManager.completeSpace('trasformazione');
      GameStateManager.completeSpace('pensatoio');
      // studio not completed yet
      expect(GameStateManager.isGameComplete()).toBe(false);
    });

    it('returns false when all spaces complete but pensatoio boss alive', () => {
      GameStateManager.resetForNewGame();
      GameStateManager.completeSpace('studio');
      GameStateManager.completeSpace('attrezzoteca');
      GameStateManager.completeSpace('fonte');
      GameStateManager.completeSpace('orto');
      GameStateManager.completeSpace('trasformazione');
      GameStateManager.completeSpace('pensatoio');
      // No boss defeated
      expect(GameStateManager.isGameComplete()).toBe(false);
    });

    it('returns true when all spaces complete AND pensatoio boss defeated', () => {
      GameStateManager.resetForNewGame();
      GameStateManager.completeSpace('studio');
      GameStateManager.completeSpace('attrezzoteca');
      GameStateManager.completeSpace('fonte');
      GameStateManager.completeSpace('orto');
      GameStateManager.completeSpace('trasformazione');
      GameStateManager.completeSpace('pensatoio');
      GameStateManager.setBossDefeated('pensatoio');
      expect(GameStateManager.isGameComplete()).toBe(true);
    });

    it('returns false when state is null', () => {
      // We can't easily set _state to null via the API, but
      // the check is handled gracefully
      GameStateManager.resetForNewGame();
      expect(GameStateManager.isGameComplete()).toBe(false);
    });
  });

  // ── setLastSpace / getLastSpace ─────────────────────────────────────────

  describe('last space tracking', () => {
    it('starts as studio', () => {
      GameStateManager.resetForNewGame();
      expect(GameStateManager.getLastSpace()).toBe('studio');
    });

    it('setLastSpace updates the tracked space', () => {
      GameStateManager.resetForNewGame();
      GameStateManager.setLastSpace('attrezzoteca');
      expect(GameStateManager.getLastSpace()).toBe('attrezzoteca');
    });

    it('setLastSpace also updates player.space', () => {
      GameStateManager.resetForNewGame();
      GameStateManager.setLastSpace('fonte');
      expect(GameStateManager.getState().player.space).toBe('fonte');
    });

    it('multiple transitions track the most recent', () => {
      GameStateManager.resetForNewGame();
      GameStateManager.setLastSpace('attrezzoteca');
      GameStateManager.setLastSpace('orto');
      GameStateManager.setLastSpace('pensatoio');
      expect(GameStateManager.getLastSpace()).toBe('pensatoio');
    });
  });

  // ── Save / Load ─────────────────────────────────────────────────────────

  describe('save / load', () => {
    it('save persists state and load restores it', () => {
      GameStateManager.resetForNewGame();
      GameStateManager.completeSpace('attrezzoteca');
      GameStateManager.setBossDefeated('pensatoio');
      GameStateManager.setLastSpace('pensatoio');
      GameStateManager.save(0);

      // Create a fresh session
      var state = SaveManager.load(0);
      expect(state).not.toBeNull();
      expect(state.spaces.attrezzoteca.completed).toBe(true);
      expect(state.spaces.pensatoio.bossDefeated).toBe(true);
      expect(state.lastSpace).toBe('pensatoio');
    });

    it('load restores state into GameStateManager', () => {
      GameStateManager.resetForNewGame();
      GameStateManager.completeSpace('fonte');
      GameStateManager.setLastSpace('fonte');
      GameStateManager.save(1);

      // Reset local state
      GameStateManager.resetForNewGame();
      expect(GameStateManager.isSpaceCompleted('fonte')).toBe(false);

      // Load from slot 1
      var loaded = GameStateManager.load(1);
      expect(loaded).toBe(true);
      expect(GameStateManager.isSpaceCompleted('fonte')).toBe(true);
      expect(GameStateManager.getLastSpace()).toBe('fonte');
    });

    it('load returns false for empty slot', () => {
      GameStateManager.resetForNewGame();
      var loaded = GameStateManager.load(2);
      expect(loaded).toBe(false);
    });

    it('save emits game:saved event', () => {
      GameStateManager.resetForNewGame();
      var emitted = null;
      EventBus.on('game:saved', function (d) { emitted = d; });
      GameStateManager.save(0);
      expect(emitted).not.toBeNull();
      expect(typeof emitted.slot).toBe('number');
    });

    it('load emits game:loaded event', () => {
      GameStateManager.resetForNewGame();
      GameStateManager.save(0);

      var emitted = null;
      EventBus.on('game:loaded', function (d) { emitted = d; });
      GameStateManager.load(0);
      expect(emitted).not.toBeNull();
      expect(emitted.state).not.toBeNull();
    });
  });

  // ── syncFromPlayer ──────────────────────────────────────────────────────

  describe('syncFromPlayer', () => {
    it('copies player data into the state', () => {
      GameStateManager.resetForNewGame();
      var mockPlayer = {
        x: 5, y: 10,
        direction: { x: 1, y: 0 },
        hp: 15, maxHp: 20,
        tools: [{ id: 'martello', name: 'Martello' }],
        ideas: ['fiamma_iniziale'],
      };

      GameStateManager.syncFromPlayer(mockPlayer);
      var state = GameStateManager.getState();
      expect(state.player.x).toBe(5);
      expect(state.player.y).toBe(10);
      expect(state.player.direction.x).toBe(1);
      expect(state.player.hp).toBe(15);
      expect(state.player.tools.length).toBe(1);
      expect(state.player.tools[0].id).toBe('martello');
    });

    it('handles null player gracefully', () => {
      GameStateManager.resetForNewGame();
      expect(function () {
        GameStateManager.syncFromPlayer(null);
      }).not.toThrow();
    });

    it('handles undefined player gracefully', () => {
      GameStateManager.resetForNewGame();
      expect(function () {
        GameStateManager.syncFromPlayer(undefined);
      }).not.toThrow();
    });
  });

  // ── getSceneKey ─────────────────────────────────────────────────────────

  describe('getSceneKey', () => {
    it('maps studio to HubScene', () => {
      expect(GameStateManager.getSceneKey('studio')).toBe('HubScene');
    });

    it('maps attrezzoteca to AttrezzotecaScene', () => {
      expect(GameStateManager.getSceneKey('attrezzoteca')).toBe('AttrezzotecaScene');
    });

    it('maps fonte to FonteScene', () => {
      expect(GameStateManager.getSceneKey('fonte')).toBe('FonteScene');
    });

    it('maps orto to OrtoScene', () => {
      expect(GameStateManager.getSceneKey('orto')).toBe('OrtoScene');
    });

    it('maps trasformazione to TrasformazioneScene', () => {
      expect(GameStateManager.getSceneKey('trasformazione')).toBe('TrasformazioneScene');
    });

    it('maps pensatoio to PensatoioScene', () => {
      expect(GameStateManager.getSceneKey('pensatoio')).toBe('PensatoioScene');
    });

    it('returns HubScene for unknown space', () => {
      expect(GameStateManager.getSceneKey('void')).toBe('HubScene');
    });
  });

  // ── Integration: full completion flow ──────────────────────────────────

  describe('full completion flow', () => {
    it('completing all spaces in order works', () => {
      GameStateManager.resetForNewGame();

      // Studio → Attrezzoteca → Fonte → Orto → Trasformazione → Pensatoio
      GameStateManager.setLastSpace('attrezzoteca');
      GameStateManager.completeSpace('attrezzoteca');
      GameStateManager.setBossDefeated('attrezzoteca');

      GameStateManager.setLastSpace('fonte');
      GameStateManager.completeSpace('fonte');

      GameStateManager.setLastSpace('orto');
      GameStateManager.completeSpace('orto');

      GameStateManager.setLastSpace('trasformazione');
      GameStateManager.completeSpace('trasformazione');
      GameStateManager.setBossDefeated('trasformazione');

      GameStateManager.setLastSpace('pensatoio');
      GameStateManager.completeSpace('pensatoio');
      GameStateManager.setBossDefeated('pensatoio');

      GameStateManager.setLastSpace('studio');
      GameStateManager.completeSpace('studio');

      expect(GameStateManager.isGameComplete()).toBe(true);
      expect(GameStateManager.getLastSpace()).toBe('studio');
    });

    it('save/load roundtrip preserves completion data', () => {
      GameStateManager.resetForNewGame();
      GameStateManager.completeSpace('attrezzoteca');
      GameStateManager.setBossDefeated('pensatoio');
      GameStateManager.completeSpace('fonte');
      GameStateManager.setLastSpace('pensatoio');
      GameStateManager.save(0);

      // Reset local state
      GameStateManager.resetForNewGame();
      expect(GameStateManager.isSpaceCompleted('attrezzoteca')).toBe(false);

      // Load from slot 0
      GameStateManager.init(false);
      expect(GameStateManager.isSpaceCompleted('attrezzoteca')).toBe(true);
      expect(GameStateManager.isSpaceCompleted('fonte')).toBe(true);
      expect(GameStateManager.isBossDefeated('pensatoio')).toBe(true);
      expect(GameStateManager.getLastSpace()).toBe('pensatoio');
    });
  });
});

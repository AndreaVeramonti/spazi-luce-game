import { describe, it, expect, beforeAll, beforeEach } from 'vitest';

describe('SaveManager', () => {
  const validGameState = {
    version: 1,
    timestamp: Date.now(),
    player: {
      x: 5,
      y: 3,
      direction: { x: 0, y: -1 },
      hp: 10,
      maxHp: 10,
      tools: ['martello'],
      ideas: ['fiamma_iniziale'],
      inventory: [],
      space: 'studio',
    },
    inventory: [],
    ideas: [],
    spaces: {},
    settings: { musicVolume: 0.7, sfxVolume: 0.8 },
  };

  beforeAll(() => {
    const fs = require('fs');
    const path = require('path');
    const code = fs.readFileSync(path.resolve(__dirname, '../js/save.js'), 'utf-8');
    new Function(code)();
  });

  beforeEach(() => {
    localStorage.clear();
  });

  describe('save / load roundtrip', () => {
    it('saves and loads a game state correctly', () => {
      const result = SaveManager.save(1, validGameState);
      expect(result).toBe(true);

      const loaded = SaveManager.load(1);
      expect(loaded).not.toBeNull();
      expect(loaded.player.x).toBe(5);
      expect(loaded.player.y).toBe(3);
      expect(loaded.player.hp).toBe(10);
      expect(loaded.player.maxHp).toBe(10);
      expect(loaded.player.tools).toEqual(['martello']);
      expect(loaded.player.space).toBe('studio');
    });

    it('returns null for empty slot', () => {
      const loaded = SaveManager.load(2);
      expect(loaded).toBeNull();
    });

    it('returns false for invalid slot numbers', () => {
      expect(SaveManager.save(-1, validGameState)).toBe(false);
      expect(SaveManager.save(99, validGameState)).toBe(false);
    });

    it('preserves all player properties after roundtrip', () => {
      SaveManager.save(1, validGameState);
      const loaded = SaveManager.load(1);

      expect(loaded.version).toBe(1);
      expect(typeof loaded.timestamp).toBe('number');
      expect(loaded.player.tools).toEqual(['martello']);
      expect(loaded.player.ideas).toEqual(['fiamma_iniziale']);
      expect(loaded.player.inventory).toEqual([]);
    });
  });

  describe('listSaves', () => {
    it('returns empty array when no saves exist', () => {
      const saves = SaveManager.listSaves();
      expect(saves).toEqual([]);
    });

    it('returns correct count after saving', () => {
      SaveManager.save(1, validGameState);
      const saves = SaveManager.listSaves();
      expect(saves.length).toBe(1);
      expect(saves[0].slot).toBe(1);
      expect(saves[0].space).toBe('studio');
      expect(saves[0].tools).toBe(1);
    });

    it('returns multiple saves when several slots are used', () => {
      SaveManager.save(1, validGameState);
      SaveManager.save(2, validGameState);
      SaveManager.save(3, validGameState);
      const saves = SaveManager.listSaves();
      expect(saves.length).toBe(3);
    });
  });

  describe('deleteSave', () => {
    it('removes saved data from a slot', () => {
      SaveManager.save(1, validGameState);
      expect(SaveManager.load(1)).not.toBeNull();

      SaveManager.deleteSave(1);
      expect(SaveManager.load(1)).toBeNull();
    });

    it('does not affect other slots', () => {
      SaveManager.save(1, validGameState);
      SaveManager.save(2, validGameState);
      SaveManager.deleteSave(1);
      expect(SaveManager.load(2)).not.toBeNull();
    });
  });

  describe('validateSave', () => {
    it('accepts valid game state', () => {
      expect(SaveManager.validateSave(validGameState)).toBe(true);
    });

    it('rejects null', () => {
      expect(SaveManager.validateSave(null)).toBe(false);
    });

    it('rejects undefined', () => {
      expect(SaveManager.validateSave(undefined)).toBe(false);
    });

    it('rejects non-object values', () => {
      expect(SaveManager.validateSave(42)).toBe(false);
      expect(SaveManager.validateSave('string')).toBe(false);
    });

    it('rejects missing player', () => {
      expect(SaveManager.validateSave({ version: 1, timestamp: 1 })).toBe(false);
    });

    it('rejects missing version', () => {
      const bad = { ...validGameState };
      delete bad.version;
      // version is added during save(), not in the original object
      // So validateSave on the raw object should fail
      expect(SaveManager.validateSave({ player: validGameState.player, timestamp: 1 })).toBe(false);
    });

    it('rejects player with missing HP', () => {
      const bad = {
        version: 1,
        timestamp: 1,
        player: {
          x: 0, y: 0, tools: [], ideas: [], inventory: [], space: 'studio',
        },
      };
      expect(SaveManager.validateSave(bad)).toBe(false);
    });

    it('rejects player with non-array tools', () => {
      const bad = {
        version: 1,
        timestamp: 1,
        player: {
          x: 0, y: 0, hp: 10, maxHp: 10,
          tools: 'not-array', ideas: [], inventory: [], space: 'studio',
        },
      };
      expect(SaveManager.validateSave(bad)).toBe(false);
    });
  });

  describe('autoSave / getAutoSave', () => {
    it('saves and loads from auto-save slot', () => {
      const result = SaveManager.autoSave(validGameState);
      expect(result).toBe(true);

      const loaded = SaveManager.getAutoSave();
      expect(loaded).not.toBeNull();
      expect(loaded.player.x).toBe(5);
    });

    it('autoSave appears in listSaves as slot 0', () => {
      SaveManager.autoSave(validGameState);
      const saves = SaveManager.listSaves();
      expect(saves.some(s => s.slot === 0)).toBe(true);
    });
  });

  describe('hasSave', () => {
    it('returns false for empty slot', () => {
      expect(SaveManager.hasSave(1)).toBe(false);
    });

    it('returns true for slot with valid save', () => {
      SaveManager.save(1, validGameState);
      expect(SaveManager.hasSave(1)).toBe(true);
    });
  });

  describe('getVersion', () => {
    it('returns a number', () => {
      expect(typeof SaveManager.getVersion()).toBe('number');
    });
  });
});

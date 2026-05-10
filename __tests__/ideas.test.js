/**
 * Spazi Luce — IdeaCollection Tests
 * ===================================
 * Tests for collection management, leveling, elemental effectiveness,
 * and persistence.
 */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { loadConstants, loadScript } from './test-helpers';

describe('IdeaCollection', () => {
  var collection;

  beforeAll(() => {
    loadConstants();
    loadScript('js/systems/IdeaCollection.js');
  });

  beforeEach(() => {
    collection = new IdeaCollection();
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Constructor
  // ═══════════════════════════════════════════════════════════════════════

  describe('constructor', () => {
    it('starts with an empty collection', () => {
      expect(collection.count()).toBe(0);
      expect(collection.getIdeas()).toEqual([]);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  addIdea / getIdeas / getIdea / hasIdea
  // ═══════════════════════════════════════════════════════════════════════

  describe('addIdea', () => {
    it('adds an idea by type ID string from IDEA_TYPES', () => {
      var idea = collection.addIdea('fiamma_iniziale');
      expect(idea).not.toBeNull();
      expect(idea.id).toBe('fiamma_iniziale');
      expect(idea.name).toBe('Fiamma Iniziale');
      expect(idea.glyph).toBe('F');
      expect(idea.element).toBe('fuoco');
      expect(collection.count()).toBe(1);
    });

    it('adds an idea by object', () => {
      var obj = { id: 'test_idea', name: 'Test Idea', glyph: 'T', element: 'luce' };
      var idea = collection.addIdea(obj);
      expect(idea).not.toBeNull();
      expect(idea.id).toBe('test_idea');
      expect(idea.name).toBe('Test Idea');
      expect(idea.element).toBe('luce');
      expect(collection.count()).toBe(1);
    });

    it('returns null for unknown string ID', () => {
      var idea = collection.addIdea('nonexistent_idea');
      expect(idea).toBeNull();
      expect(collection.count()).toBe(0);
    });

    it('returns null for invalid input', () => {
      expect(collection.addIdea(null)).toBeNull();
      expect(collection.addIdea(undefined)).toBeNull();
      expect(collection.addIdea(123)).toBeNull();
      expect(collection.count()).toBe(0);
    });

    it('does not add duplicates', () => {
      collection.addIdea('fiamma_iniziale');
      collection.addIdea('fiamma_iniziale');
      expect(collection.count()).toBe(1);
    });
  });

  describe('getIdeas / getIdea / hasIdea / count', () => {
    beforeEach(() => {
      collection.addIdea('fiamma_iniziale');
      collection.addIdea('goccia_sorgente');
      collection.addIdea('soffio_vitale');
    });

    it('getIdeas returns all ideas in order', () => {
      var ideas = collection.getIdeas();
      expect(ideas.length).toBe(3);
      expect(ideas[0].id).toBe('fiamma_iniziale');
      expect(ideas[1].id).toBe('goccia_sorgente');
      expect(ideas[2].id).toBe('soffio_vitale');
    });

    it('getIdea returns specific idea by id', () => {
      var idea = collection.getIdea('goccia_sorgente');
      expect(idea).not.toBeUndefined();
      expect(idea.name).toBe('Goccia Sorgente');
    });

    it('getIdea returns undefined for unknown id', () => {
      expect(collection.getIdea('unknown')).toBeUndefined();
    });

    it('hasIdea checks existence correctly', () => {
      expect(collection.hasIdea('fiamma_iniziale')).toBe(true);
      expect(collection.hasIdea('unknown')).toBe(false);
    });

    it('count returns the number of collected ideas', () => {
      expect(collection.count()).toBe(3);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Leveling & EXP
  // ═══════════════════════════════════════════════════════════════════════

  describe('levelUp and addExp', () => {
    var ideaId;

    beforeEach(() => {
      ideaId = 'fiamma_iniziale';
      collection.addIdea(ideaId);
    });

    it('levelUp increments level by 1 and increases a stat', () => {
      var idea = collection.getIdea(ideaId);
      var oldLevel = idea.level;
      var oldHp = idea.hp;
      var oldAtk = idea.atk;
      var oldDef = idea.def;

      collection.levelUp(ideaId);
      expect(idea.level).toBe(oldLevel + 1);

      // Exactly one stat should have increased by 1
      var statChanges = (idea.hp - oldHp) + (idea.atk - oldAtk) + (idea.def - oldDef);
      expect(statChanges).toBe(1);
    });

    it('levelUp updates expToNext', () => {
      collection.levelUp(ideaId);
      var idea = collection.getIdea(ideaId);
      expect(idea.expToNext).toBe(idea.level * 5);
    });

    it('levelUp returns null for unknown idea', () => {
      expect(collection.levelUp('unknown')).toBeNull();
    });

    it('addExp adds experience and triggers levelUp when threshold met', () => {
      var idea = collection.getIdea(ideaId);
      expect(idea.level).toBe(1);

      // Add just under threshold
      var result = collection.addExp(ideaId, 4);
      expect(result.leveledUp).toBe(false);
      expect(idea.exp).toBe(4);
      expect(idea.level).toBe(1);

      // Add enough to level up
      result = collection.addExp(ideaId, 3); // total 7, threshold was 5
      expect(result.leveledUp).toBe(true);
      expect(result.newLevel).toBe(2);
      expect(idea.exp).toBe(2); // 7 - 5 = 2 overflow
    });

    it('addExp returns default for unknown idea', () => {
      var result = collection.addExp('unknown', 10);
      expect(result.leveledUp).toBe(false);
      expect(result.newLevel).toBe(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Elemental Effectiveness
  // ═══════════════════════════════════════════════════════════════════════

  describe('elemental effectiveness', () => {
    it('fuoco is super effective against terra', () => {
      expect(collection.getEffectiveness('fuoco', 'terra')).toBe(1.5);
    });

    it('fuoco is not effective against acqua', () => {
      expect(collection.getEffectiveness('fuoco', 'acqua')).toBe(0.5);
    });

    it('terra is super effective against acqua', () => {
      expect(collection.getEffectiveness('terra', 'acqua')).toBe(1.5);
    });

    it('terra is not effective against fuoco', () => {
      expect(collection.getEffectiveness('terra', 'fuoco')).toBe(0.5);
    });

    it('acqua is super effective against fuoco', () => {
      expect(collection.getEffectiveness('acqua', 'fuoco')).toBe(1.5);
    });

    it('acqua is not effective against terra', () => {
      expect(collection.getEffectiveness('acqua', 'terra')).toBe(0.5);
    });

    it('aria is super effective against luce', () => {
      expect(collection.getEffectiveness('aria', 'luce')).toBe(1.5);
    });

    it('aria is not effective against ombra', () => {
      expect(collection.getEffectiveness('aria', 'ombra')).toBe(0.5);
    });

    it('luce is super effective against ombra', () => {
      expect(collection.getEffectiveness('luce', 'ombra')).toBe(1.5);
    });

    it('luce is not effective against aria', () => {
      expect(collection.getEffectiveness('luce', 'aria')).toBe(0.5);
    });

    it('ombra is super effective against aria', () => {
      expect(collection.getEffectiveness('ombra', 'aria')).toBe(1.5);
    });

    it('ombra is not effective against luce', () => {
      expect(collection.getEffectiveness('ombra', 'luce')).toBe(0.5);
    });

    it('neutro has no strengths or weaknesses', () => {
      expect(collection.getEffectiveness('neutro', 'fuoco')).toBe(1.0);
      expect(collection.getEffectiveness('neutro', 'acqua')).toBe(1.0);
      expect(collection.getEffectiveness('fuoco', 'neutro')).toBe(1.0);
      expect(collection.getEffectiveness('neutro', 'neutro')).toBe(1.0);
    });

    it('same element is neutral (1.0)', () => {
      expect(collection.getEffectiveness('fuoco', 'fuoco')).toBe(1.0);
      expect(collection.getEffectiveness('acqua', 'acqua')).toBe(1.0);
      expect(collection.getEffectiveness('luce', 'luce')).toBe(1.0);
    });

    it('handles casing differences', () => {
      expect(collection.getEffectiveness('FUOCO', 'Terra')).toBe(1.5);
      expect(collection.getEffectiveness('Acqua', 'FUOCO')).toBe(1.5);
    });

    it('returns 1.0 for unknown elements', () => {
      expect(collection.getEffectiveness('unknown', 'fuoco')).toBe(1.0);
      expect(collection.getEffectiveness('fuoco', 'unknown')).toBe(1.0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  useInCombat
  // ═══════════════════════════════════════════════════════════════════════

  describe('useInCombat', () => {
    beforeEach(() => {
      collection.addIdea('fiamma_iniziale');
      collection.addIdea('goccia_sorgente');
    });

    it('returns damage with super-effective multiplier', () => {
      // fuoco vs terra = 1.5x
      var target = { element: 'terra' };
      var idea = collection.getIdea('fiamma_iniziale');
      var result = collection.useInCombat('fiamma_iniziale', target);

      var expectedDamage = Math.round(idea.atk * 1.5);
      expect(result.damage).toBe(expectedDamage);
      expect(result.multiplier).toBe(1.5);
      expect(result.label).toBe('Super efficace!');
    });

    it('returns damage with not-effective multiplier', () => {
      // fuoco vs acqua = 0.5x
      var target = { element: 'acqua' };
      var idea = collection.getIdea('fiamma_iniziale');
      var result = collection.useInCombat('fiamma_iniziale', target);

      var expectedDamage = Math.round(idea.atk * 0.5);
      expect(result.damage).toBe(Math.max(1, expectedDamage));
      expect(result.multiplier).toBe(0.5);
    });

    it('returns at least 1 damage', () => {
      // Use a 0-atk idea like roccia_salda
      collection.addIdea('roccia_salda');
      var target = { element: 'neutro' };
      var result = collection.useInCombat('roccia_salda', target);

      expect(result.damage).toBe(1); // atk 0 * 1.0 = 0, clamped to 1
      expect(result.multiplier).toBe(1.0);
    });

    it('returns 0 damage and error label for unknown idea', () => {
      var target = { element: 'fuoco' };
      var result = collection.useInCombat('unknown', target);

      expect(result.damage).toBe(0);
      expect(result.label).toBe('Idea non trovata!');
    });

    it('includes the element in the result', () => {
      var target = { element: 'terra' };
      var result = collection.useInCombat('fiamma_iniziale', target);
      expect(result.element).toBe('fuoco');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  save / load
  // ═══════════════════════════════════════════════════════════════════════

  describe('save and load', () => {
    it('save returns an object with ideas array', () => {
      collection.addIdea('fiamma_iniziale');
      collection.addIdea('soffio_vitale');

      var data = collection.save();
      expect(data).toHaveProperty('ideas');
      expect(data.ideas.length).toBe(2);
      expect(data.ideas[0].id).toBe('fiamma_iniziale');
      expect(data.ideas[1].id).toBe('soffio_vitale');
    });

    it('load restores collection state', () => {
      collection.addIdea('fiamma_iniziale');
      collection.levelUp('fiamma_iniziale');
      collection.addExp('fiamma_iniziale', 3);
      collection.addIdea('goccia_sorgente');

      var data = collection.save();
      var newCollection = new IdeaCollection();
      newCollection.load(data);

      expect(newCollection.count()).toBe(2);
      expect(newCollection.hasIdea('fiamma_iniziale')).toBe(true);
      expect(newCollection.hasIdea('goccia_sorgente')).toBe(true);

      var loaded = newCollection.getIdea('fiamma_iniziale');
      expect(loaded.level).toBeGreaterThanOrEqual(1);
      expect(typeof loaded.hp).toBe('number');
      expect(typeof loaded.atk).toBe('number');
      expect(typeof loaded.def).toBe('number');
    });

    it('load handles empty data gracefully', () => {
      var newCollection = new IdeaCollection();
      newCollection.load(null);
      expect(newCollection.count()).toBe(0);

      newCollection.load({});
      expect(newCollection.count()).toBe(0);

      newCollection.load({ ideas: [] });
      expect(newCollection.count()).toBe(0);
    });

    it('save on empty collection returns empty array', () => {
      var data = collection.save();
      expect(data.ideas).toEqual([]);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Instance Creation Properties
  // ═══════════════════════════════════════════════════════════════════════

  describe('instance creation', () => {
    it('creates ideas with def = floor(baseHp/4)', () => {
      var fiamma = collection.addIdea('fiamma_iniziale');
      expect(fiamma.def).toBe(Math.floor(8 / 4)); // baseHp=8

      var roccia = collection.addIdea('roccia_salda');
      expect(roccia.def).toBe(Math.floor(20 / 4)); // baseHp=20
    });

    it('starts at level 1 with 0 exp', () => {
      var idea = collection.addIdea('fiamma_iniziale');
      expect(idea.level).toBe(1);
      expect(idea.exp).toBe(0);
      expect(idea.expToNext).toBe(5); // level * 5
    });

    it('preserves baseHp and baseAtk', () => {
      var idea = collection.addIdea('fiamma_iniziale');
      expect(idea.baseHp).toBe(8);
      expect(idea.baseAtk).toBe(4);
    });
  });
});

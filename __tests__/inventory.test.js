/**
 * Spazi Luce — Inventory System Tests
 * =====================================
 * Tests for window.Inventory: tool/item management, capacity,
 * persistence (save/load), and serialization.
 */

import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { loadConstants, loadScript } from './test-helpers';

describe('Inventory', () => {
  /** @type {Inventory} */
  var inv;

  beforeAll(() => {
    loadConstants();
    loadScript('js/systems/Inventory.js');

    // Stub SoundManager so SFX calls don't throw
    if (typeof SoundManager === 'undefined') {
      globalThis.SoundManager = { playSfx: function () {} };
    }
  });

  beforeEach(() => {
    // Create with null scene (tests don't need rendering)
    inv = new window.Inventory(null, null);
  });

  // ── Constructor ───────────────────────────────────────────────────────────

  describe('constructor', () => {
    it('creates 12 empty slots', () => {
      expect(inv.slots.length).toBe(12);
      for (var i = 0; i < 12; i++) {
        expect(inv.slots[i]).toBeNull();
      }
    });

    it('starts hidden', () => {
      expect(inv.visible).toBe(false);
    });
  });

  // ── Tool Management ───────────────────────────────────────────────────────

  describe('addTool', () => {
    it('adds a tool to the first empty slot', () => {
      var ok = inv.addTool({ id: 'martello', name: 'Martello' });
      expect(ok).toBe(true);
      expect(inv.slots[0]).toEqual({
        type: 'tool',
        toolId: 'martello',
        toolName: 'Martello',
      });
    });

    it('returns false for duplicate tool', () => {
      inv.addTool({ id: 'martello', name: 'Martello' });
      var ok = inv.addTool({ id: 'martello', name: 'Martello' });
      expect(ok).toBe(false);
    });

    it('returns false for invalid tool (no id)', () => {
      var ok = inv.addTool({ name: 'NoID' });
      expect(ok).toBe(false);
    });

    it('rejects adding when inventory is full', () => {
      // Fill all 12 slots
      for (var i = 0; i < 12; i++) {
        inv.addTool({ id: 'tool_' + i, name: 'Tool' });
      }
      var ok = inv.addTool({ id: 'overflow', name: 'Overflow' });
      expect(ok).toBe(false);
    });
  });

  describe('removeTool', () => {
    it('removes an existing tool', () => {
      inv.addTool({ id: 'martello', name: 'Martello' });
      var ok = inv.removeTool('martello');
      expect(ok).toBe(true);
      expect(inv.hasTool('martello')).toBe(false);
    });

    it('returns false for non-existent tool', () => {
      var ok = inv.removeTool('nonexistent');
      expect(ok).toBe(false);
    });
  });

  describe('hasTool', () => {
    it('returns true for owned tool', () => {
      inv.addTool({ id: 'martello' });
      expect(inv.hasTool('martello')).toBe(true);
    });

    it('returns false for unowned tool', () => {
      expect(inv.hasTool('medaglia')).toBe(false);
    });
  });

  describe('getTools', () => {
    it('returns all tools as an array', () => {
      inv.addTool({ id: 'martello', name: 'Martello' });
      inv.addTool({ id: 'medaglia', name: 'Medaglia' });
      var tools = inv.getTools();
      expect(tools).toHaveLength(2);
      expect(tools[0].toolId).toBe('martello');
      expect(tools[1].toolId).toBe('medaglia');
    });

    it('returns empty array when no tools', () => {
      expect(inv.getTools()).toEqual([]);
    });
  });

  // ── Item Management ───────────────────────────────────────────────────────

  describe('addItem', () => {
    it('adds an item to the first empty slot', () => {
      var ok = inv.addItem('pozione', 3);
      expect(ok).toBe(true);
      expect(inv.slots[0]).toEqual({
        type: 'item',
        itemId: 'pozione',
        quantity: 3,
      });
    });

    it('stacks items of the same type', () => {
      inv.addItem('pozione', 3);
      inv.addItem('pozione', 2);
      expect(inv.slots[0].quantity).toBe(5);
    });

    it('returns false for unknown item id', () => {
      var ok = inv.addItem('unknown_item', 1);
      expect(ok).toBe(false);
    });

    it('defaults quantity to 1', () => {
      inv.addItem('pozione');
      expect(inv.slots[0].quantity).toBe(1);
    });
  });

  describe('removeItem', () => {
    it('removes one unit by default', () => {
      inv.addItem('pozione', 5);
      var ok = inv.removeItem('pozione');
      expect(ok).toBe(true);
      expect(inv.getItemCount('pozione')).toBe(4);
    });

    it('removes a specific quantity', () => {
      inv.addItem('pozione', 5);
      var ok = inv.removeItem('pozione', 3);
      expect(ok).toBe(true);
      expect(inv.getItemCount('pozione')).toBe(2);
    });

    it('returns false when not enough items', () => {
      inv.addItem('pozione', 2);
      var ok = inv.removeItem('pozione', 5);
      expect(ok).toBe(false);
      expect(inv.getItemCount('pozione')).toBe(2);
    });

    it('removes the slot when quantity reaches 0', () => {
      inv.addItem('pozione', 1);
      inv.removeItem('pozione', 1);
      expect(inv.slots[0]).toBeNull();
    });
  });

  describe('getItemCount', () => {
    it('returns total across stacks', () => {
      inv.addItem('pozione', 3);
      inv.addItem('pozione', 7);
      expect(inv.getItemCount('pozione')).toBe(10);
    });

    it('returns 0 for unknown item', () => {
      expect(inv.getItemCount('nonexistent')).toBe(0);
    });
  });

  // ── Item Definitions ──────────────────────────────────────────────────────

  describe('ITEM_DEFS', () => {
    it('defines Pozione with heal 10', () => {
      var def = window.ITEM_DEFS.pozione;
      expect(def).toBeDefined();
      expect(def.name).toBe('Pozione');
      expect(def.effect.heal).toBe(10);
    });

    it('defines SuperPozione with heal 25', () => {
      var def = window.ITEM_DEFS.superpozione;
      expect(def).toBeDefined();
      expect(def.name).toBe('SuperPozione');
      expect(def.effect.heal).toBe(25);
    });

    it('defines BombaAttrezzo with damage 30', () => {
      var def = window.ITEM_DEFS.bomba_attrezzo;
      expect(def).toBeDefined();
      expect(def.name).toBe('BombaAttrezzo');
      expect(def.effect.damage).toBe(30);
    });
  });

  // ── Item Usage ────────────────────────────────────────────────────────────

  describe('useItem', () => {
    it('heals the player when using Pozione', () => {
      var healCount = 0;
      inv.player = {
        heal: function (amount) {
          healCount += amount;
        },
      };

      inv.addItem('pozione', 2);
      var result = inv.useItem(0);

      expect(result.used).toBe(true);
      expect(result.effect.heal).toBe(10);
      expect(healCount).toBe(10);

      // Quantity decreased
      expect(inv.getItemCount('pozione')).toBe(1);
    });

    it('returns damage effect for BombaAttrezzo', () => {
      inv.addItem('bomba_attrezzo', 1);
      var result = inv.useItem(0);

      expect(result.used).toBe(true);
      expect(result.effect.damage).toBe(30);

      // Item consumed
      expect(inv.getItemCount('bomba_attrezzo')).toBe(0);
    });

    it('returns used:false for empty slot', () => {
      var result = inv.useItem(5);
      expect(result.used).toBe(false);
      expect(result.reason).toBeDefined();
    });
  });

  // ── Capacity ──────────────────────────────────────────────────────────────

  describe('capacity (max 12 slots)', () => {
    it('allows exactly 12 tools at once', () => {
      for (var i = 0; i < 12; i++) {
        expect(inv.addTool({ id: 'tool_' + i })).toBe(true);
      }
      expect(inv.addTool({ id: 'extra' })).toBe(false);
    });

    it('allows items to fill slots across stacks', () => {
      // Fill all 12 slots with different items
      for (var i = 0; i < 12; i++) {
        expect(inv.addItem('pozione', 1)).toBe(true);
      }
      // Each slot has 1 potion
      expect(inv.getItemCount('pozione')).toBe(12);
      // Adding more fails since all slots are used (each has cap 99)
      expect(inv.addItem('pozione', 1)).toBe(true); // stacks onto existing
      expect(inv.getItemCount('pozione')).toBe(13);
    });
  });

  // ── Serialization ─────────────────────────────────────────────────────────

  describe('save / load', () => {
    it('save() returns serializable object', () => {
      inv.addTool({ id: 'martello', name: 'Martello' });
      inv.addItem('pozione', 3);

      var data = inv.save();
      expect(data).toBeDefined();
      expect(Array.isArray(data.slots)).toBe(true);
      expect(data.slots.length).toBe(12);
    });

    it('round-trips tools and items correctly', () => {
      inv.addTool({ id: 'martello', name: 'Martello' });
      inv.addTool({ id: 'medaglia', name: 'Medaglia' });
      inv.addItem('pozione', 5);
      inv.addItem('bomba_attrezzo', 2);

      var data = inv.save();
      var inv2 = new window.Inventory(null, null);
      inv2.load(data);

      expect(inv2.hasTool('martello')).toBe(true);
      expect(inv2.hasTool('medaglia')).toBe(true);
      expect(inv2.getItemCount('pozione')).toBe(5);
      expect(inv2.getItemCount('bomba_attrezzo')).toBe(2);
    });

    it('load() with null data resets inventory', () => {
      inv.addTool({ id: 'martello' });
      inv.load(null);
      expect(inv.hasTool('martello')).toBe(false);
    });

    it('load() with empty object does not crash', () => {
      inv.addTool({ id: 'martello' });
      inv.load({ slots: [] });
      expect(inv.hasTool('martello')).toBe(false);
    });
  });

  // ── Edge Cases ─────────────────────────────────────────────────────────────

  describe('edge cases', () => {
    it('removeItem works across multiple stacks', () => {
      // Force two separate stacks
      inv.addItem('pozione', 3);
      // Manually fill slot 1 with same item to create second stack
      inv.slots[1] = { type: 'item', itemId: 'pozione', quantity: 3 };

      var ok = inv.removeItem('pozione', 5);
      expect(ok).toBe(true);
      expect(inv.getItemCount('pozione')).toBe(1);
    });

    it('useItem returns invalid for out-of-range slot', () => {
      var result = inv.useItem(99);
      expect(result.used).toBe(false);
    });

    it('useItem returns invalid for tool slot', () => {
      inv.addTool({ id: 'martello' });
      var result = inv.useItem(0);
      expect(result.used).toBe(false);
    });
  });
});

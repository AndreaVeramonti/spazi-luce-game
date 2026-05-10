/**
 * Spazi Luce — Inventory System
 * ==============================
 * Manages tools (metroidvania progression items) and consumable items
 * (Pozione, SuperPozione, BombaAttrezzo) in a 12-slot grid.
 *
 * Renders a Phaser-based overlay when toggled with 'I'.
 * Quick slots (1-4) allow using the first 4 items during combat.
 *
 * All state is serializable via save() / load(data) for persistence.
 *
 * Exposed as window.Inventory — no module system (IIFE pattern).
 *
 * @file
 */

(function () {
  'use strict';

  // ── Constants ─────────────────────────────────────────────────────────────────

  /** Maximum inventory slots (8-bit style limit). */
  var MAX_SLOTS = 12;

  /** Columns in the inventory grid. */
  var GRID_COLS = 4;

  /** Rows in the inventory grid (MAX_SLOTS / GRID_COLS). */
  var GRID_ROWS = 3;

  /** Slot pixel width in the Phaser overlay. */
  var SLOT_W = 86;

  /** Slot pixel height in the Phaser overlay. */
  var SLOT_H = 48;

  /** Gap between slots in pixels. */
  var SLOT_GAP = 6;

  /** Overlay background opacity. */
  var OVERLAY_ALPHA = 0.82;

  /** Depth value for overlay (above all game elements). */
  var UI_DEPTH = 1000;

  /** Grid total pixel width. */
  var GRID_TOTAL_W = GRID_COLS * SLOT_W + (GRID_COLS - 1) * SLOT_GAP;

  /** Grid total pixel height. */
  var GRID_TOTAL_H = GRID_ROWS * SLOT_H + (GRID_ROWS - 1) * SLOT_GAP;

  /** Grid top-left X coordinate (centered on 960 canvas). */
  var GRID_X = (960 - GRID_TOTAL_W) / 2;

  /** Grid top-left Y coordinate (centered on 720 canvas). */
  var GRID_Y = (720 - GRID_TOTAL_H) / 2 - 16;

  // ── Item Definitions ──────────────────────────────────────────────────────────

  /**
   * Consumable item definitions.
   * Used by the combat and pickup systems.
   *
   * @type {Object<string, {id: string, name: string, description: string, type: string, effect: {heal?: number, damage?: number}, maxQty: number}>}
   */
  var ITEM_DEFS = {
    pozione: {
      id: 'pozione',
      name: 'Pozione',
      description: 'Recupera 10 HP',
      type: 'consumable',
      effect: { heal: 10 },
      maxQty: 99,
    },
    superpozione: {
      id: 'superpozione',
      name: 'SuperPozione',
      description: 'Recupera 25 HP',
      type: 'consumable',
      effect: { heal: 25 },
      maxQty: 99,
    },
    bomba_attrezzo: {
      id: 'bomba_attrezzo',
      name: 'BombaAttrezzo',
      description: 'Infligge 30 danni',
      type: 'consumable',
      effect: { damage: 30 },
      maxQty: 99,
    },
  };

  /**
   * Get item definition by ID.
   *
   * @param {string} id - Item identifier.
   * @returns {object|undefined} The item definition or undefined if not found.
   */
  function getItemDef(id) {
    return ITEM_DEFS[id];
  }

  // ── Constructor ───────────────────────────────────────────────────────────────

  /**
   * Create the Inventory system.
   *
   * @param {Phaser.Scene} scene - Active Phaser scene for rendering and input.
   * @param {object}       player - Player instance (for applying item effects).
   * @constructor
   */
  function Inventory(scene, player) {
    this.scene = scene;
    this.player = player;

    /**
     * 12 inventory slots. Each slot is either:
     *   - null (empty)
     *   - { type: 'tool',  toolId: string, toolName: string }
     *   - { type: 'item',  itemId: string, quantity: number }
     * @type {Array<object|null>}
     */
    this.slots = new Array(MAX_SLOTS);
    for (var i = 0; i < MAX_SLOTS; i++) {
      this.slots[i] = null;
    }

    /** @type {boolean} Whether the overlay is currently visible. */
    this.visible = false;

    /** @type {number} Index of the currently selected slot (for UI highlight). */
    this.selectedSlot = 0;

    /** @type {Phaser.GameObjects.Container|null} UI container. */
    this._ui = null;

    /** @type {Array<Phaser.GameObjects.Rectangle>} Slot background rectangles. */
    this._slotBgs = [];

    /** @type {Array<Phaser.GameObjects.Text>} Slot content text objects. */
    this._slotTexts = [];

    /** @type {Phaser.GameObjects.Rectangle|null} Selection highlight. */
    this._selectionHl = null;

    /** @type {boolean} Whether keyboard handlers are registered. */
    this._keysRegistered = false;
  }

  // ── Tool Management ───────────────────────────────────────────────────────────

  /**
   * Add a tool to the first free inventory slot.
   * Tools are progression items that unlock metroidvania gates.
   * No-op if the tool is already owned or inventory is full.
   *
   * @param {{id: string, name?: string}} tool - Tool object with at least an id.
   * @returns {boolean} True if the tool was added.
   */
  Inventory.prototype.addTool = function (tool) {
    if (!tool || !tool.id) return false;
    if (this.hasTool(tool.id)) return false;

    for (var i = 0; i < MAX_SLOTS; i++) {
      if (this.slots[i] === null) {
        this.slots[i] = {
          type: 'tool',
          toolId: tool.id,
          toolName: tool.name || tool.id,
        };
        this._playSfx('sfxPickup');
        return true;
      }
    }
    return false;
  };

  /**
   * Remove a tool from inventory by its identifier.
   *
   * @param {string} toolId - Tool identifier to remove (e.g. 'martello').
   * @returns {boolean} True if the tool was found and removed.
   */
  Inventory.prototype.removeTool = function (toolId) {
    for (var i = 0; i < MAX_SLOTS; i++) {
      var slot = this.slots[i];
      if (slot && slot.type === 'tool' && slot.toolId === toolId) {
        this.slots[i] = null;
        return true;
      }
    }
    return false;
  };

  /**
   * Check whether a specific tool is in the inventory.
   *
   * @param {string} toolId - Tool identifier to check.
   * @returns {boolean} True if the tool is present.
   */
  Inventory.prototype.hasTool = function (toolId) {
    for (var i = 0; i < MAX_SLOTS; i++) {
      var slot = this.slots[i];
      if (slot && slot.type === 'tool' && slot.toolId === toolId) {
        return true;
      }
    }
    return false;
  };

  /**
   * Get all tools currently in the inventory.
   *
   * @returns {Array<{toolId: string, toolName: string}>} Array of tool objects.
   */
  Inventory.prototype.getTools = function () {
    var result = [];
    for (var i = 0; i < MAX_SLOTS; i++) {
      var slot = this.slots[i];
      if (slot && slot.type === 'tool') {
        result.push({ toolId: slot.toolId, toolName: slot.toolName });
      }
    }
    return result;
  };

  // ── Item Management (Consumables) ─────────────────────────────────────────────

  /**
   * Add a consumable item to the inventory.
   *
   * First tries to stack onto an existing partial stack of the same item.
   * If needed, places remaining quantity into the next empty slot.
   *
   * @param {string} itemId   - Item identifier (e.g. 'pozione').
   * @param {number} quantity - Amount to add (default 1).
   * @returns {boolean} True if at least some quantity was added.
   */
  Inventory.prototype.addItem = function (itemId, quantity) {
    if (!itemId) return false;
    var def = getItemDef(itemId);
    if (!def) return false;

    quantity = typeof quantity === 'number' ? Math.max(1, quantity) : 1;
    var maxQty = def.maxQty || 99;
    var remaining = quantity;

    // 1) Try stacking onto existing partial stacks
    for (var i = 0; i < MAX_SLOTS && remaining > 0; i++) {
      var slot = this.slots[i];
      if (slot && slot.type === 'item' && slot.itemId === itemId && slot.quantity < maxQty) {
        var addQty = Math.min(remaining, maxQty - slot.quantity);
        slot.quantity += addQty;
        remaining -= addQty;
      }
    }

    // 2) Place remaining into empty slots
    while (remaining > 0) {
      var emptyIdx = -1;
      for (var j = 0; j < MAX_SLOTS; j++) {
        if (this.slots[j] === null) {
          emptyIdx = j;
          break;
        }
      }
      if (emptyIdx === -1) break; // Inventory full

      var stackQty = Math.min(remaining, maxQty);
      this.slots[emptyIdx] = { type: 'item', itemId: itemId, quantity: stackQty };
      remaining -= stackQty;
    }

    var added = quantity - remaining > 0;
    if (added) this._playSfx('sfxPickup');
    return added;
  };

  /**
   * Remove a quantity of a consumable item from the inventory.
   *
   * Removes from the last stacks first (LIFO).
   *
   * @param {string} itemId   - Item identifier.
   * @param {number} quantity - Amount to remove (default 1).
   * @returns {boolean} True if the full quantity was removed.
   */
  Inventory.prototype.removeItem = function (itemId, quantity) {
    if (!itemId) return false;
    quantity = typeof quantity === 'number' ? Math.max(1, quantity) : 1;

    var available = this.getItemCount(itemId);
    if (available < quantity) return false;

    var remaining = quantity;
    for (var i = MAX_SLOTS - 1; i >= 0 && remaining > 0; i--) {
      var slot = this.slots[i];
      if (slot && slot.type === 'item' && slot.itemId === itemId) {
        var removeQty = Math.min(remaining, slot.quantity);
        slot.quantity -= removeQty;
        remaining -= removeQty;
        if (slot.quantity <= 0) {
          this.slots[i] = null;
        }
      }
    }

    return true;
  };

  /**
   * Get the total quantity of a specific item across all stacks.
   *
   * @param {string} itemId - Item identifier.
   * @returns {number} Total quantity owned (0 if none).
   */
  Inventory.prototype.getItemCount = function (itemId) {
    if (!itemId) return 0;
    var count = 0;
    for (var i = 0; i < MAX_SLOTS; i++) {
      var slot = this.slots[i];
      if (slot && slot.type === 'item' && slot.itemId === itemId) {
        count += slot.quantity;
      }
    }
    return count;
  };

  // ── Item Usage ────────────────────────────────────────────────────────────────

  /**
   * Use a single unit of the item at the given slot index.
   *
   * Healing items (Pozione, SuperPozione) heal the player directly.
   * Damage items (BombaAttrezzo) return an effect descriptor so the
   * combat system can apply the damage to an enemy.
   *
   * @param {number} slotIndex - 0-based slot index.
   * @returns {{used: boolean, effect?: object, reason?: string}}
   */
  Inventory.prototype.useItem = function (slotIndex) {
    if (slotIndex < 0 || slotIndex >= MAX_SLOTS) {
      return { used: false, reason: 'Invalid slot' };
    }

    var slot = this.slots[slotIndex];
    if (!slot || slot.type !== 'item') {
      return { used: false, reason: 'Slot empty or not an item' };
    }

    var def = getItemDef(slot.itemId);
    if (!def || !def.effect) {
      return { used: false, reason: 'Unknown item definition' };
    }

    // Consume one unit
    slot.quantity -= 1;
    if (slot.quantity <= 0) {
      this.slots[slotIndex] = null;
    }

    var effect = {};

    // Apply heal directly to player
    if (def.effect.heal && this.player && typeof this.player.heal === 'function') {
      this.player.heal(def.effect.heal);
      effect.heal = def.effect.heal;
    } else if (def.effect.heal) {
      // Store heal for external use
      effect.heal = def.effect.heal;
    }

    // Damage is returned for the combat system to apply
    if (def.effect.damage) {
      effect.damage = def.effect.damage;
    }

    this._playSfx('sfxMenuSelect');

    return { used: true, effect: effect };
  };

  // ── UI Creation ───────────────────────────────────────────────────────────────

  /**
   * Create the Phaser overlay UI elements and register keyboard handlers.
   *
   * Must be called once after the scene is available.
   * The overlay is initially hidden.
   */
  Inventory.prototype.createUI = function () {
    if (!this.scene) return;
    if (this._ui !== null) return; // Already created

    var self = this;
    var scene = this.scene;

    // ── Container ──────────────────────────────────────────────────────────
    this._ui = scene.add.container(0, 0);
    this._ui.setDepth(UI_DEPTH);
    this._ui.setVisible(false);

    // ── Overlay Background ─────────────────────────────────────────────────
    var overlay = scene.add.rectangle(480, 360, 960, 720, 0x302d2e, OVERLAY_ALPHA);
    overlay.setStrokeStyle(2, 0x66c1bf);
    this._ui.add(overlay);

    // ── Title ──────────────────────────────────────────────────────────────
    var title = scene.add.text(480, GRID_Y - 32, 'INVENTARIO', {
      fontFamily: 'QSci',
      fontSize: '18px',
      color: '#f6f5ee',
      align: 'center',
    });
    title.setOrigin(0.5, 0.5);
    this._ui.add(title);

    // ── Slot Backgrounds ───────────────────────────────────────────────────
    this._slotBgs = [];

    for (var i = 0; i < MAX_SLOTS; i++) {
      var col = i % GRID_COLS;
      var row = Math.floor(i / GRID_COLS);
      var sx = GRID_X + col * (SLOT_W + SLOT_GAP);
      var sy = GRID_Y + row * (SLOT_H + SLOT_GAP);

      var isQuickSlot = i < 4;
      var bgColor = isQuickSlot ? 0x4a6741 : 0x3a5731;
      var bg = scene.add.rectangle(
        sx + SLOT_W / 2,
        sy + SLOT_H / 2,
        SLOT_W,
        SLOT_H,
        bgColor,
        0.5
      );
      bg.setStrokeStyle(1, 0x302d2e);
      this._ui.add(bg);
      this._slotBgs.push(bg);

      // Quick-slot number overlay
      if (isQuickSlot) {
        var label = scene.add.text(sx + 2, sy + SLOT_H - 14, '' + (i + 1), {
          fontFamily: 'QSci',
          fontSize: '10px',
          color: '#4a6741',
        });
        this._ui.add(label);
      }
    }

    // ── Selection Highlight ────────────────────────────────────────────────
    var firstSlotPos = this._getSlotPos(0);
    this._selectionHl = scene.add.rectangle(
      firstSlotPos.x + SLOT_W / 2,
      firstSlotPos.y + SLOT_H / 2,
      SLOT_W + 2,
      SLOT_H + 2,
      0x000000,
      0
    );
    this._selectionHl.setStrokeStyle(2, 0xf6f5ee);
    this._ui.add(this._selectionHl);

    // ── Instructions ───────────────────────────────────────────────────────
    var instrY = GRID_Y + GRID_TOTAL_H + 18;
    var instr = scene.add.text(480, instrY, '[I] Chiudi  |  [1-4] Usa oggetto rapido', {
      fontFamily: 'QSci',
      fontSize: '11px',
      color: '#66c1bf',
      align: 'center',
    });
    instr.setOrigin(0.5, 0.5);
    this._ui.add(instr);

    // ── Keyboard Registration ──────────────────────────────────────────────
    if (!this._keysRegistered && scene.input && scene.input.keyboard) {
      scene.input.keyboard.on('keydown-I', function () {
        self.toggle();
      });

      scene.input.keyboard.on('keydown-ONE', function () {
        self._onQuickSlot(0);
      });
      scene.input.keyboard.on('keydown-TWO', function () {
        self._onQuickSlot(1);
      });
      scene.input.keyboard.on('keydown-THREE', function () {
        self._onQuickSlot(2);
      });
      scene.input.keyboard.on('keydown-FOUR', function () {
        self._onQuickSlot(3);
      });

      this._keysRegistered = true;
    }
  };

  // ── UI Show / Hide / Toggle ──────────────────────────────────────────────────

  /**
   * Show the inventory overlay and refresh slot display.
   */
  Inventory.prototype.show = function () {
    if (!this._ui) return;
    this.visible = true;
    this.selectedSlot = 0;
    this._refreshUI();
    this._ui.setVisible(true);
  };

  /**
   * Hide the inventory overlay.
   */
  Inventory.prototype.hide = function () {
    if (!this._ui) return;
    this.visible = false;
    this._ui.setVisible(false);
  };

  /**
   * Toggle the inventory overlay visibility.
   */
  Inventory.prototype.toggle = function () {
    if (this.visible) {
      this.hide();
    } else {
      this.show();
    }
  };

  /**
   * Destroy the inventory UI and clean up keyboard handlers.
   */
  Inventory.prototype.destroy = function () {
    this._destroySlotTexts();
    if (this._ui) {
      this._ui.destroy();
      this._ui = null;
    }
    this._slotBgs = [];
    this._selectionHl = null;
    this._keysRegistered = false;
  };

  // ── Internal: UI Refresh ──────────────────────────────────────────────────────

  /**
   * Rebuild slot text content and update the selection highlight.
   * @private
   */
  Inventory.prototype._refreshUI = function () {
    this._destroySlotTexts();
    this._createSlotTexts();
    this._updateSelection();
  };

  /**
   * Destroy all slot text objects.
   * @private
   */
  Inventory.prototype._destroySlotTexts = function () {
    for (var i = 0; i < this._slotTexts.length; i++) {
      if (this._slotTexts[i]) {
        this._slotTexts[i].destroy();
      }
    }
    this._slotTexts = [];
  };

  /**
   * Create text objects for each slot based on current data.
   * @private
   */
  Inventory.prototype._createSlotTexts = function () {
    this._slotTexts = [];

    for (var i = 0; i < MAX_SLOTS; i++) {
      var pos = this._getSlotPos(i);
      var slot = this.slots[i];

      var text = '';
      var color = '#cacc84';

      if (slot === null) {
        // Empty — show nothing (quick slot numbers are permanent graphics)
        text = '';
      } else if (slot.type === 'tool') {
        text = slot.toolName || slot.toolId;
        color = '#66c1bf';
      } else if (slot.type === 'item') {
        var def = getItemDef(slot.itemId);
        var name = def ? def.name : slot.itemId;
        text = name + '\nx' + slot.quantity;
        color = '#f6b1a6';
      }

      var label = this.scene.add.text(pos.x + 4, pos.y + 4, text, {
        fontFamily: 'QSci',
        fontSize: '11px',
        color: color,
        lineSpacing: 1,
        wordWrap: { width: SLOT_W - 8 },
      });
      this._ui.add(label);
      this._slotTexts.push(label);
    }
  };

  /**
   * Move the selection highlight to the currently selected slot.
   * @private
   */
  Inventory.prototype._updateSelection = function () {
    if (!this._selectionHl) return;
    var pos = this._getSlotPos(this.selectedSlot);
    this._selectionHl.setPosition(pos.x + SLOT_W / 2, pos.y + SLOT_H / 2);
  };

  /**
   * Get the top-left pixel position of a slot in the grid.
   *
   * @param {number} index - Slot index (0-11).
   * @returns {{x: number, y: number}} Pixel position.
   * @private
   */
  Inventory.prototype._getSlotPos = function (index) {
    var col = index % GRID_COLS;
    var row = Math.floor(index / GRID_COLS);
    return {
      x: GRID_X + col * (SLOT_W + SLOT_GAP),
      y: GRID_Y + row * (SLOT_H + SLOT_GAP),
    };
  };

  // ── Internal: Quick Slot Handler ─────────────────────────────────────────────

  /**
   * Handle a quick-slot key press (1-4 → indices 0-3).
   * Uses the item if available; plays error SFX if empty.
   *
   * @param {number} index - 0-based quick slot index.
   * @private
   */
  Inventory.prototype._onQuickSlot = function (index) {
    var slot = this.slots[index];
    if (!slot || slot.type !== 'item') {
      this._playSfx('sfxError');
      return;
    }

    var result = this.useItem(index);
    if (result.used) {
      if (this.visible) {
        this._refreshUI();
      }
    } else {
      this._playSfx('sfxError');
    }
  };

  // ── Internal: SFX Helper ──────────────────────────────────────────────────────

  /**
   * Play a sound effect via the global SoundManager.
   *
   * @param {string} name - SFX identifier.
   * @private
   */
  Inventory.prototype._playSfx = function (name) {
    if (typeof SoundManager !== 'undefined' && typeof SoundManager.playSfx === 'function') {
      SoundManager.playSfx(name);
    }
  };

  // ── Serialization ─────────────────────────────────────────────────────────────

  /**
   * Serialize inventory state for saving.
   *
   * Returns a plain object matching the save system's expected format
   * for `player.inventory`: an array of 12 slot entries (null = empty).
   *
   * @returns {{slots: Array<object|null>}} Serializable inventory data.
   */
  Inventory.prototype.save = function () {
    var slotData = [];
    for (var i = 0; i < MAX_SLOTS; i++) {
      var slot = this.slots[i];
      if (slot === null) {
        slotData.push(null);
      } else if (slot.type === 'tool') {
        slotData.push({
          type: 'tool',
          toolId: slot.toolId,
          toolName: slot.toolName,
        });
      } else if (slot.type === 'item') {
        slotData.push({
          type: 'item',
          itemId: slot.itemId,
          quantity: slot.quantity,
        });
      }
    }
    return { slots: slotData };
  };

  /**
   * Restore inventory state from saved data.
   *
   * @param {object} data - Saved inventory data (from save()).
   */
  Inventory.prototype.load = function (data) {
    // Reset all slots to empty
    for (var i = 0; i < MAX_SLOTS; i++) {
      this.slots[i] = null;
    }

    if (!data || !Array.isArray(data.slots)) return;

    for (var j = 0; j < data.slots.length && j < MAX_SLOTS; j++) {
      var entry = data.slots[j];
      if (entry === null) continue;

      if (entry.type === 'tool') {
        this.slots[j] = {
          type: 'tool',
          toolId: entry.toolId,
          toolName: entry.toolName || entry.toolId,
        };
      } else if (entry.type === 'item') {
        this.slots[j] = {
          type: 'item',
          itemId: entry.itemId,
          quantity: typeof entry.quantity === 'number' ? entry.quantity : 1,
        };
      }
    }

    // Refresh UI if visible
    if (this.visible) {
      this._refreshUI();
    }
  };

  // ── Export ─────────────────────────────────────────────────────────────────────

  window.Inventory = Inventory;
  window.ITEM_DEFS = ITEM_DEFS;

})();

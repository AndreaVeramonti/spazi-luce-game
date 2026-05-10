/**
 * Spazi Luce — Studio Hub Scene
 * Central hub connecting all game spaces. Features 4 NPCs with dialogue,
 * 5 portals gated by progression requirements, and initial item pickups.
 *
 * Exposed as window.HubScene — no module system (IIFE pattern).
 */
(function () {
  'use strict';

  // ── Constants ─────────────────────────────────────────────────────────────

  var MAP_W = 25;
  var MAP_H = 18;
  var SPAWN_X = 12;
  var SPAWN_Y = 15;
  var COL_WALL = 0x4a6741;
  var COL_FLOOR = 0xf6f5ee;
  var COL_UNLOCK = 0x66c1bf;
  var COL_LOCK = 0x666666;
  var COL_NPC = '#f6f5ee';
  var COL_PICKUP = 0xe63323;
  var COL_PROMPT = '#cacc84';
  var DEPTH_TILE = 0;
  var DEPTH_PORTAL = 3;
  var DEPTH_PICKUP = 4;
  var DEPTH_NPC = 5;
  var DEPTH_UI = 20;
  var MOVE_COOLDOWN = 120;

  /**
   * Portal data descriptors (no runtime state — state bound in create()).
   * spaceId maps to SPACES constants; gating rules live in ProgressionSystem.
   */
  var PORTAL_DEFS = [
    { x:22, y:6,  label:'ATTREZZOTECA',   target:'AttrezzotecaScene',   entryPoint:{x:3,y:8},  spaceId:'attrezzoteca' },
    { x:22, y:15, label:'FONTE',          target:'FonteScene',          entryPoint:{x:12,y:2}, spaceId:'fonte' },
    { x:3,  y:10, label:'ORTO',           target:'OrtoScene',           entryPoint:{x:12,y:2}, spaceId:'orto' },
    { x:21, y:10, label:'TRASFORMAZIONE', target:'TrasformazioneScene', entryPoint:{x:3,y:8},  spaceId:'trasformazione' },
    { x:3,  y:15, label:'PENSATOIO',      target:'PensatoioScene',      entryPoint:{x:12,y:2}, spaceId:'pensatoio' },
  ];

  var NPCS = [
    { id:'guida',     x:8,  y:14, glyph:'G' },
    { id:'mercante',  x:12, y:2,  glyph:'M' },
    { id:'sage',      x:20, y:7,  glyph:'S' },
    { id:'guardiano', x:21, y:12, glyph:'W' },
  ];

  var PICKUPS = [
    { x:10, y:12, itemId:'pozione' },
    { x:14, y:12, itemId:'pozione' },
  ];

  // ── Constructor ───────────────────────────────────────────────────────────

  function HubScene() {
    Phaser.Scene.call(this, { key: 'HubScene' });
  }

  HubScene.prototype = Object.create(Phaser.Scene.prototype);
  HubScene.prototype.constructor = HubScene;

  // ── create ────────────────────────────────────────────────────────────────

  HubScene.prototype.create = function (data) {
    var self = this;

    if (data && data._fadeIn) {
      CameraManager.fadeInFromTransition(this);
    }

    this.mapW = MAP_W;
    this.mapH = MAP_H;

    // Generate tilemap then stamp portal tiles
    this.tileMap = generateTileMap(MAP_W, MAP_H, 'studio');
    this._placePortals();

    // Systems
    this.cameraMgr    = new CameraManager(this);
    this.dialogue     = new DialogueEngine(this);
    this._progression = new ProgressionSystem();

    // Player at spawn or entry point
    var sx = (data && data.entryPoint && data.entryPoint.x) || SPAWN_X;
    var sy = (data && data.entryPoint && data.entryPoint.y) || SPAWN_Y;
    this.player = new Player(this, sx, sy);

    // State (initialized before rendering depends on it)
    this._nearbyNPC = null;
    this._moveTimer = 0;
    this._pickupCollected = {};
    this._portalFlashTimers = {};

    // Track this space in the game state
    if (typeof GameStateManager !== 'undefined' && GameStateManager.setLastSpace) {
      GameStateManager.setLastSpace('studio');
    }

    this._renderTilemap();
    this._createNPCs();
    this._initPortals();
    this._createPickups();

    this.cameraMgr.followPlayer(this.player, MAP_W, MAP_H);

    // Input
    this.cursors  = this.input.keyboard.createCursorKeys();
    this.wasd = {
      up:    this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      down:  this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      left:  this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      right: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
    };
    this.spaceKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);

    // Interaction prompt (hidden)
    this._interactPrompt = this.add.text(0, 0, 'SPACE', {
      fontFamily: 'QSci', fontSize: '10px', color: COL_PROMPT,
    }).setOrigin(0.5).setDepth(DEPTH_UI).setVisible(false);

    // Music
    if (typeof SoundManager !== 'undefined' && SoundManager.playMusic) {
      SoundManager.playMusic('musicStudio');
    }

    // Stop music on shutdown
    this.events.on('shutdown', function () {
      if (typeof SoundManager !== 'undefined' && SoundManager.stopMusic) {
        SoundManager.stopMusic();
      }
    });
  };

  // ── update ────────────────────────────────────────────────────────────────

  HubScene.prototype.update = function (time, delta) {
    if (this.dialogue.isVisible()) return;

    this._handleInput(delta);
    this._checkPortals();
    this._checkPickups();
    this._checkNPCProximity();
    this._updateInteractionPrompts();
  };

  // ── Tilemap ───────────────────────────────────────────────────────────────

  HubScene.prototype._placePortals = function () {
    for (var i = 0; i < PORTAL_DEFS.length; i++) {
      var p = PORTAL_DEFS[i];
      this.tileMap[p.y * this.mapW + p.x] = TILE_TYPES.PORTAL;
    }
  };

  HubScene.prototype._renderTilemap = function () {
    var gfx = this.add.graphics();
    var map = this.tileMap;
    var w = this.mapW;
    var h = this.mapH;
    var s = TILE_SIZE;

    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var type = map[y * w + x];
        var px = x * s, py = y * s;

        if (type === TILE_TYPES.WALL) {
          gfx.fillStyle(COL_WALL, 1);
          gfx.fillRect(px, py, s, s);
          gfx.fillStyle(0x5a7751, 1);
          gfx.fillRect(px, py, s, 1);
          gfx.fillRect(px, py, 1, s);
        } else {
          gfx.fillStyle(COL_FLOOR, 1);
          gfx.fillRect(px, py, s, s);
          gfx.fillStyle(0xe8e7dd, 1);
          gfx.fillRect(px, py, s, 1);
          gfx.fillRect(px, py, 1, s);
        }
      }
    }

    gfx.setDepth(DEPTH_TILE);
  };

  // ── Portals ───────────────────────────────────────────────────────────────

  /** Build portal runtime objects with unlock check against player state. */
  HubScene.prototype._initPortals = function () {
    var self = this;
    this._portals = [];
    this._portalObjs = [];

    for (var i = 0; i < PORTAL_DEFS.length; i++) {
      // IIFE captures d per iteration (avoid var-hoisting closure bug)
      (function (d) {
        var portal = {
          x: d.x, y: d.y, label: d.label, target: d.target,
          entryPoint: d.entryPoint, spaceId: d.spaceId,
          isUnlocked: function () {
            return self._progression && self._progression.checkUnlock(d.spaceId, self.player);
          },
        };

        var unlocked = portal.isUnlocked();
        var cx = d.x * TILE_SIZE + TILE_SIZE / 2;
        var cy = d.y * TILE_SIZE + TILE_SIZE / 2;
        var r = TILE_SIZE / 2 - 1;

        var gfx, label;

        if (unlocked) {
          gfx = self.add.graphics();
          gfx.fillStyle(COL_UNLOCK, 0.55);
          gfx.fillCircle(cx, cy, r);
          gfx.lineStyle(1, 0xffffff, 0.7);
          gfx.strokeCircle(cx, cy, r);
          gfx.setDepth(DEPTH_PORTAL);

          label = self.add.text(cx, cy, '\u2192', {
            fontFamily: 'QSci', fontSize: '10px', color: '#ffffff',
          }).setOrigin(0.5).setDepth(DEPTH_PORTAL + 1);
        } else {
          gfx = self.add.graphics();
          gfx.fillStyle(COL_LOCK, 0.7);
          gfx.fillRect(d.x * TILE_SIZE + 1, d.y * TILE_SIZE + 1,
            TILE_SIZE - 2, TILE_SIZE - 2);
          gfx.setDepth(DEPTH_PORTAL);

          label = self.add.text(cx, cy, 'L', {
            fontFamily: 'QSciIcon', fontSize: '14px', color: '#cccccc',
          }).setOrigin(0.5).setDepth(DEPTH_PORTAL + 1);

          label._isLocked = true;
          label._reqMsg = self._progression.getLockReason(d.spaceId);
        }

        self._portals.push(portal);
        self._portalObjs.push({ gfx: gfx, label: label, unlocked: unlocked, data: d });
      })(PORTAL_DEFS[i]);
    }
  };

  // ── NPCs ──────────────────────────────────────────────────────────────────

  HubScene.prototype._createNPCs = function () {
    this._npcs = [];

    for (var i = 0; i < NPCS.length; i++) {
      var d = NPCS[i];
      var cx = d.x * TILE_SIZE + TILE_SIZE / 2;
      var cy = d.y * TILE_SIZE + TILE_SIZE / 2;

      var sprite = this.add.text(cx, cy, d.glyph, {
        fontFamily: 'QSciIcon', fontSize: TILE_SIZE + 'px', color: COL_NPC,
      }).setOrigin(0.5).setDepth(DEPTH_NPC);

      this._npcs.push({ id: d.id, x: d.x, y: d.y, sprite: sprite });
    }
  };

  // ── Pickups ───────────────────────────────────────────────────────────────

  HubScene.prototype._createPickups = function () {
    this._pickupObjs = [];

    for (var i = 0; i < PICKUPS.length; i++) {
      var d = PICKUPS[i];
      var key = d.x + ',' + d.y;
      this._pickupCollected[key] = false;

      var cx = d.x * TILE_SIZE + TILE_SIZE / 2;
      var cy = d.y * TILE_SIZE + TILE_SIZE / 2;

      var gfx = this.add.graphics();
      gfx.fillStyle(COL_PICKUP, 1);
      gfx.fillRect(cx - 3, cy - 3, 6, 8);
      gfx.fillStyle(0xf6b1a6, 1);
      gfx.fillRect(cx - 1, cy - 5, 2, 3);
      gfx.setDepth(DEPTH_PICKUP);

      var lbl = this.add.text(cx, cy - 8, 'P', {
        fontFamily: 'QSciIcon', fontSize: '8px', color: '#e63323',
      }).setOrigin(0.5).setDepth(DEPTH_PICKUP);

      this._pickupObjs.push({
        x: d.x, y: d.y, itemId: d.itemId, key: key, gfx: gfx, label: lbl,
      });
    }
  };

  // ── Input ─────────────────────────────────────────────────────────────────

  HubScene.prototype._handleInput = function (delta) {
    var self = this;
    if (!this.player) return;

    this._moveTimer += delta;
    if (this._moveTimer < MOVE_COOLDOWN) return;
    this._moveTimer = 0;

    var dir = null;
    if (this.cursors.up.isDown || this.wasd.up.isDown)                dir = DIRECTIONS.UP;
    else if (this.cursors.down.isDown || this.wasd.down.isDown)       dir = DIRECTIONS.DOWN;
    else if (this.cursors.left.isDown || this.wasd.left.isDown)       dir = DIRECTIONS.LEFT;
    else if (this.cursors.right.isDown || this.wasd.right.isDown)     dir = DIRECTIONS.RIGHT;

    if (dir) this.player.move(dir);

    // SPACE interact with nearby NPC
    if (Phaser.Input.Keyboard.JustDown(this.spaceKey) && this._nearbyNPC) {
      this.dialogue.showNPC(this._nearbyNPC.id, function (choiceIndex) {
        self._onNPCChoice(self._nearbyNPC.id, choiceIndex);
      }, function () {
        self._nearbyNPC = null;
      });
    }
  };

  HubScene.prototype._onNPCChoice = function (npcId, choiceIndex) {
    if (npcId === 'sage' && choiceIndex === 0) {
      // Add Fiamma Iniziale to player's idea collection
      if (typeof IdeaCollection !== 'undefined' && window._ideaInstance) {
        window._ideaInstance.addIdea('fiamma_iniziale');
      } else if (this.player) {
        for (var i = 0; i < IDEA_TYPES.length; i++) {
          if (IDEA_TYPES[i].id === 'fiamma_iniziale') {
            this.player.addIdea(IDEA_TYPES[i]);
            break;
          }
        }
      }
      if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
        SoundManager.playSfx('sfxPickup');
      }
    }
  };

  // ── Portal checking ───────────────────────────────────────────────────────

  HubScene.prototype._checkPortals = function () {
    if (!this.player || !this.tileMap) return;

    var px = this.player.x, py = this.player.y;
    var idx = py * this.mapW + px;
    if (idx < 0 || idx >= this.tileMap.length) return;
    if (this.tileMap[idx] !== TILE_TYPES.PORTAL) return;

    for (var i = 0; i < this._portals.length; i++) {
      var p = this._portals[i];
      if (p.x === px && p.y === py) {
        if (p.isUnlocked()) {
          this.cameraMgr.transitionTo(p.target, { entryPoint: p.entryPoint });
        } else {
          this._flashLockedPortal(i);
        }
        return;
      }
    }
  };

  HubScene.prototype._flashLockedPortal = function (idx) {
    var now = Date.now();
    if (this._portalFlashTimers[idx] && now - this._portalFlashTimers[idx] < 2000) return;

    this._portalFlashTimers[idx] = now;
    var obj = this._portalObjs[idx];
    if (!obj || obj.unlocked || !obj.label._isLocked) return;

    var cx = obj.data.x * TILE_SIZE + TILE_SIZE / 2;
    var cy = obj.data.y * TILE_SIZE - 8;
    var reqText = this.add.text(cx, cy, obj.label._reqMsg || '', {
      fontFamily: 'QSci', fontSize: '8px', color: '#e63323',
    }).setOrigin(0.5).setDepth(DEPTH_UI);

    this.tweens.add({
      targets: reqText, alpha: 0, y: cy - 6, duration: 1500, ease: 'Power2',
      onComplete: function () { reqText.destroy(); },
    });
  };

  // ── Pickup checking ───────────────────────────────────────────────────────

  HubScene.prototype._checkPickups = function () {
    if (!this.player) return;

    for (var i = 0; i < this._pickupObjs.length; i++) {
      var obj = this._pickupObjs[i];
      if (this._pickupCollected[obj.key]) continue;

      if (this.player.x === obj.x && this.player.y === obj.y) {
        if (window._invInstance) {
          window._invInstance.addItem(obj.itemId, 1);
        }

        if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
          SoundManager.playSfx('sfxPickup');
        }

        this._pickupCollected[obj.key] = true;
        obj.gfx.setVisible(false);
        obj.label.setVisible(false);
      }
    }
  };

  // ── NPC proximity ─────────────────────────────────────────────────────────

  HubScene.prototype._checkNPCProximity = function () {
    if (!this.player) { this._nearbyNPC = null; return; }

    this._nearbyNPC = null;
    for (var i = 0; i < this._npcs.length; i++) {
      var npc = this._npcs[i];
      if (Math.abs(this.player.x - npc.x) + Math.abs(this.player.y - npc.y) <= 1) {
        this._nearbyNPC = npc;
        return;
      }
    }
  };

  HubScene.prototype._updateInteractionPrompts = function () {
    if (this._nearbyNPC) {
      var npc = this._nearbyNPC;
      this._interactPrompt.setPosition(
        npc.x * TILE_SIZE + TILE_SIZE / 2,
        npc.y * TILE_SIZE - 6 + Math.sin(Date.now() * 0.005) * 2
      );
      this._interactPrompt.setVisible(true);
    } else {
      this._interactPrompt.setVisible(false);
    }
  };

  // ── Export ────────────────────────────────────────────────────────────────

  window.HubScene = HubScene;

})();

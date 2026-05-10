var BorgoScene = (function () {
  'use strict';

  // Portal configuration: template col/row, target scene key, ingredient glyph for display
  var PORTAL_CONFIG = [
    { col: 6, row: 1, target: 'BagnereScene', glyph: GLYPHS.WATER, label: 'Bagnere' },
    { col: 1, row: 4, target: 'SelvaScene', glyph: GLYPHS.WHEAT, label: 'Selva' },
    { col: 6, row: 6, target: 'MonteGemuloScene', glyph: GLYPHS.HEART, label: 'Monte Gemulo' }
  ];

  // Template dimensions (must match MapGenerator TEMPLATES.borgo)
  var TEMPLATE_COLS = 8;
  var TEMPLATE_ROWS = 8;

  // Dialogue lines
  var VOLPE_DIALOGUES = [
    'Benvenuto a Castrum Lauri, viandante. Io sono la Volpe, guardiana di queste terre.',
    'La leggenda narra che l\'antico Alloro sacro un tempo proteggeva il borgo. Ora \u00e8 appassito...',
    'Per guarirlo, ti serviranno 4 ingredienti: Acqua dalle Bagnere, Grano e Mela dai Campi, un Cuore dal Monte Gemulo.',
    'Poi porta tutto al Calderone e prepara il Vino Cotto. Solo allora potrai affrontare il guardiano K e liberare l\'Alloro!'
  ];

  var MAIALE_DIALOGUES = [
    'Ehil\u00e0! Al mio banco trovi di tutto. Ho Pozioni ristoratrici!',
    '1 moneta = 1 pozione. Compri? [Z] Compra [X] Esci'
  ];

  /**
   * Compute the tile position for a given template cell (col, row).
   * Uses the same scaling logic as MapGenerator._scaleTemplate.
   */
  function _templateToTile(templateCol, templateRow, mapW, mapH) {
    var cellBlockW = Math.floor(mapW / TEMPLATE_COLS);
    var cellBlockH = Math.floor(mapH / TEMPLATE_ROWS);
    return {
      x: Math.floor(templateCol * cellBlockW + cellBlockW / 2),
      y: Math.floor(templateRow * cellBlockH + cellBlockH / 2)
    };
  }

  function BorgoScene() {
    Phaser.Scene.call(this, { key: 'BorgoScene' });
  }

  BorgoScene.prototype = Object.create(Phaser.Scene.prototype);
  BorgoScene.prototype.constructor = BorgoScene;
  BorgoScene.prototype._templateToTile = _templateToTile;

  BorgoScene.prototype.create = function () {
    var self = this;
    this._player = null;
    this._tileSize = 0;
    this._mapData = null;
    this._npcs = [];
    this._activeNPC = null;
    this._awaitingMerchantInput = false;
    this._specials = {};
    this._portals = [];
    this._treeSaved = false;
    this._flagRevealed = false;
    this._moveCooldown = 0;
    this._dynamicObjects = [];

    if (!window.GameInventory) {
      window.GameInventory = new Inventory(self);
    }
    this._inventory = window.GameInventory;

    this._generateAndRender();
    this._createPlayer();
    this._createNPCs();
    this._createPortals();
    this._createHUD();
    this._setupInput();
    this._setupResize();

    this.cameras.main.setBounds(
      0, 0,
      this._mapData.width * this._tileSize,
      this._mapData.height * this._tileSize
    );
    if (this._player && this._player._sprite) {
      this.cameras.main.startFollow(this._player._sprite);
    }

    this.events.off('update');
    this.events.on('update', function (time, delta) {
      self._update(time, delta);
    });

    if (window._bossDefeated && !this._treeSaved) {
      this._saveTree();
    }
  };

  BorgoScene.prototype._generateAndRender = function () {
    var w = this.scale.width;
    var h = this.scale.height;

    // Clean up dynamic objects
    this._cleanupDynamicObjects();

    TileRenderer.clear(this);
    this._tileSize = TileRenderer.computeTileSize(w, h);
    TileRenderer.setAreaColors('borgo');

    var result = MapGenerator.generateAreaMap(w, h, this._tileSize, 'borgo');
    this._mapData = result;

    TileRenderer.render(this, result.map, result.width, result.height, this._tileSize);
    this._renderSpecials(result.specials);
  };

  BorgoScene.prototype._cleanupDynamicObjects = function () {
    for (var i = 0; i < this._dynamicObjects.length; i++) {
      var obj = this._dynamicObjects[i];
      if (obj && obj.destroy) {
        obj.destroy();
      }
    }
    this._dynamicObjects = [];

    // Destroy NPCs
    for (var j = 0; j < this._npcs.length; j++) {
      if (this._npcs[j]) {
        this._npcs[j].destroy();
      }
    }
    this._npcs = [];
    this._activeNPC = null;
    this._awaitingMerchantInput = false;

    // Destroy player
    if (this._player) {
      if (this._player._sprite) {
        this._player._sprite.destroy();
      }
      this._player = null;
    }
  };

  BorgoScene.prototype._renderSpecials = function (specials) {
    var ts = this._tileSize;

    // Church O — player spawn point
    if (specials.church) {
      var churchCanvas = FontLoader.glyphToSprite(GLYPHS.CHURCH, ts, COLORS.AZZURRO);
      var churchKey = 'borgo_church_' + Date.now();
      if (this.textures.exists(churchKey)) { this.textures.removeKey(churchKey); }
      this.textures.addCanvas(churchKey, churchCanvas);
      var churchImg = this.add.image(
        specials.church.x * ts + ts / 2,
        specials.church.y * ts + ts / 2,
        churchKey
      ).setDepth(5);
      this._dynamicObjects.push(churchImg);
      this._specials.church = specials.church;
    }

    // Calderone Z
    if (specials.cauldron) {
      var cauldronCanvas = FontLoader.glyphToSprite(GLYPHS.CAULDRON, ts, COLORS.VERDE_CHIARO);
      var cauldronKey = 'borgo_cauldron_' + Date.now();
      if (this.textures.exists(cauldronKey)) { this.textures.removeKey(cauldronKey); }
      this.textures.addCanvas(cauldronKey, cauldronCanvas);
      var cauldronImg = this.add.image(
        specials.cauldron.x * ts + ts / 2,
        specials.cauldron.y * ts + ts / 2,
        cauldronKey
      ).setDepth(5);
      this._dynamicObjects.push(cauldronImg);
      this._specials.cauldron = specials.cauldron;
    }

    // Alloro f (tree) — initially withered
    if (specials.tree) {
      var treeCanvas = FontLoader.glyphToSprite(GLYPHS.TREE, ts, COLORS.VERDE_CHIARO);
      var treeKey = 'borgo_tree_' + Date.now();
      if (this.textures.exists(treeKey)) { this.textures.removeKey(treeKey); }
      this.textures.addCanvas(treeKey, treeCanvas);
      var treeImg = this.add.image(
        specials.tree.x * ts + ts / 2,
        specials.tree.y * ts + ts / 2,
        treeKey
      ).setDepth(5);
      this._dynamicObjects.push(treeImg);
      this._specials.tree = specials.tree;
      this._treeGfx = treeImg;
    }

    // Flag F — hidden initially
    if (specials.flag) {
      var flagCanvas = FontLoader.glyphToSprite(GLYPHS.FLAG, ts, COLORS.ROSSO);
      var flagKey = 'borgo_flag_' + Date.now();
      if (this.textures.exists(flagKey)) { this.textures.removeKey(flagKey); }
      this.textures.addCanvas(flagKey, flagCanvas);
      var flagImg = this.add.image(
        specials.flag.x * ts + ts / 2,
        specials.flag.y * ts + ts / 2,
        flagKey
      ).setDepth(5).setVisible(false);
      this._dynamicObjects.push(flagImg);
      this._specials.flag = specials.flag;
      this._flagGfx = flagImg;
      this._flagRevealed = false;
    }
  };

  BorgoScene.prototype._createPlayer = function () {
    if (!this._mapData || !this._mapData.specials || !this._mapData.specials.church) return;

    var church = this._mapData.specials.church;
    this._player = new Player(this, church.x, church.y, this._tileSize);
    this._spawnX = church.x;
    this._spawnY = church.y;
  };

  BorgoScene.prototype._createNPCs = function () {
    var enemies = this._mapData.specials.enemies;
    if (!enemies || enemies.length === 0) return;

    // enemies[0] = Volpe E (from borgo template)
    // enemies[1] = Maiale P (from borgo template)
    var template = MapGenerator.getTemplate('borgo');
    if (!template) return;

    var ts = this._tileSize;

    // Find E and P positions from the template
    for (var ty = 0; ty < template.length; ty++) {
      for (var tx = 0; tx < template[ty].length; tx++) {
        var ch = template[ty][tx];
        if (ch === 'E') {
          var pos = _templateToTile(tx, ty, this._mapData.width, this._mapData.height);
          var npcE = new NPC(
            this,
            pos.x,
            pos.y,
            ts,
            GLYPHS.FOX,
            COLORS.ROSA,
            'Volpe',
            VOLPE_DIALOGUES
          );
          this._npcs.push(npcE);
        } else if (ch === 'P') {
          var posP = _templateToTile(tx, ty, this._mapData.width, this._mapData.height);
          var npcP = new NPC(
            this,
            posP.x,
            posP.y,
            ts,
            GLYPHS.PIG,
            COLORS.VERDE,
            'Maiale',
            MAIALE_DIALOGUES
          );
          this._npcs.push(npcP);
        }
      }
    }
  };

  BorgoScene.prototype._createPortals = function () {
    var ts = this._tileSize;
    var mapW = this._mapData.width;
    var mapH = this._mapData.height;

    for (var i = 0; i < PORTAL_CONFIG.length; i++) {
      var cfg = PORTAL_CONFIG[i];
      var tilePos = _templateToTile(cfg.col, cfg.row, mapW, mapH);

      var portalCanvas = FontLoader.glyphToSprite(cfg.glyph, ts, COLORS.AZZURRO);
      var portalKey = 'borgo_portal_' + i + '_' + Date.now();
      if (this.textures.exists(portalKey)) { this.textures.removeKey(portalKey); }
      this.textures.addCanvas(portalKey, portalCanvas);

      var portalImg = this.add.image(
        tilePos.x * ts + ts / 2,
        tilePos.y * ts + ts / 2,
        portalKey
      ).setDepth(4).setAlpha(0.7);
      this._dynamicObjects.push(portalImg);

      // Label below portal
      var label = this.add.text(
        tilePos.x * ts + ts / 2,
        tilePos.y * ts + ts,
        cfg.label,
        {
          fontSize: Math.max(Math.floor(ts * 0.35), 8) + 'px',
          fontFamily: 'QSci',
          color: COLORS.AZZURRO,
          align: 'center'
        }
      ).setOrigin(0.5, 0).setDepth(4).setAlpha(0.8);
      this._dynamicObjects.push(label);

      this._portals.push({
        x: tilePos.x,
        y: tilePos.y,
        target: cfg.target,
        glyph: cfg.glyph
      });
    }
  };

  BorgoScene.prototype._createHUD = function () {
    var self = this;
    var padding = 8;
    var fontSize = Math.max(Math.floor(this._tileSize * 0.5), 12);
    var lineH = fontSize + 4;
    var x = padding;
    var y = padding;

    // HP text
    var hpText = this.add.text(x, y, '', {
      fontSize: fontSize + 'px',
      fontFamily: 'QSci',
      color: COLORS.ROSSO
    }).setDepth(100).setScrollFactor(0);
    this._dynamicObjects.push(hpText);
    this._hudHP = hpText;

    // Coins
    var coinText = this.add.text(x, y + lineH, '', {
      fontSize: fontSize + 'px',
      fontFamily: 'QSci',
      color: COLORS.AZZURRO
    }).setDepth(100).setScrollFactor(0);
    this._dynamicObjects.push(coinText);
    this._hudCoins = coinText;

    // Potions
    var potionText = this.add.text(x, y + lineH * 2, '', {
      fontSize: fontSize + 'px',
      fontFamily: 'QSci',
      color: COLORS.ROSA
    }).setDepth(100).setScrollFactor(0);
    this._dynamicObjects.push(potionText);
    this._hudPotions = potionText;

    // Ingredients header
    var ingHeader = this.add.text(x, y + lineH * 3, 'Ingredienti:', {
      fontSize: Math.max(Math.floor(fontSize * 0.8), 10) + 'px',
      fontFamily: 'QSci',
      color: COLORS.VERDE_CHIARO
    }).setDepth(100).setScrollFactor(0);
    this._dynamicObjects.push(ingHeader);

    // Ingredient icons (B, T, G, r)
    var ingGlyphs = [GLYPHS.WATER, GLYPHS.WHEAT, GLYPHS.APPLE, GLYPHS.HEART];
    this._hudIngredients = [];
    for (var i = 0; i < ingGlyphs.length; i++) {
      var ingText = this.add.text(
        x + 4 + i * (fontSize + 6),
        y + lineH * 4,
        ingGlyphs[i],
        {
          fontSize: fontSize + 'px',
          fontFamily: 'QSciIcon',
          color: COLORS.VERDE_CHIARO
        }
      ).setDepth(100).setScrollFactor(0);
      this._dynamicObjects.push(ingText);
      this._hudIngredients.push({
        glyph: ingGlyphs[i],
        text: ingText
      });
    }

    this._updateHUD();
  };

  BorgoScene.prototype._updateHUD = function () {
    if (!this._hudHP || !this._player) return;

    this._hudHP.setText('HP: ' + this._player.hp + '/' + this._player.maxHp);

    if (this._hudCoins) {
      this._hudCoins.setText('Monete: ' + this._inventory.coins);
    }

    if (this._hudPotions) {
      this._hudPotions.setText('Pozioni: ' + this._inventory.potions);
    }

    if (this._hudIngredients) {
      for (var i = 0; i < this._hudIngredients.length; i++) {
        var ing = this._hudIngredients[i];
        var hasIt = this._inventory.hasIngredient(ing.glyph);
        ing.text.setAlpha(hasIt ? 1.0 : 0.3);
      }
    }
  };

  BorgoScene.prototype._setupInput = function () {
    var self = this;
    this._cursors = this.input.keyboard.createCursorKeys();
    this._wasd = {
      W: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      A: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      S: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      D: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D)
    };
    this._spaceKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this._spaceKey.on('down', function () {
      self._handleInteraction();
    });
    this._zKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Z);
    this._xKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.X);
    this._zKey.on('down', function () {
      if (self._awaitingMerchantInput && self._activeNPC) {
        self._activeNPC.handleMerchantInput('S', self._inventory);
        self._awaitingMerchantInput = false;
        self._updateHUD();
      }
    });
    this._xKey.on('down', function () {
      if (self._awaitingMerchantInput && self._activeNPC) {
        self._activeNPC.handleMerchantInput('N', self._inventory);
        self._awaitingMerchantInput = false;
      }
    });
  };

  BorgoScene.prototype._update = function (time, delta) {
    if (!this._player || !this._mapData) return;

    if (this._moveCooldown > 0) {
      this._moveCooldown -= delta;
      return;
    }

    var dx = 0;
    var dy = 0;

    if (this._cursors && this._cursors.left.isDown) { dx = -1; }
    else if (this._cursors && this._cursors.right.isDown) { dx = 1; }
    else if (this._cursors && this._cursors.up.isDown) { dy = -1; }
    else if (this._cursors && this._cursors.down.isDown) { dy = 1; }

    if (this._wasd && this._wasd.A.isDown) { dx = -1; }
    else if (this._wasd && this._wasd.D.isDown) { dx = 1; }
    else if (this._wasd && this._wasd.W.isDown) { dy = -1; }
    else if (this._wasd && this._wasd.S.isDown) { dy = 1; }

    if (dx !== 0 || dy !== 0) {
      this._tryMove(dx, dy);
    }
  };

  BorgoScene.prototype._tryMove = function (dx, dy) {
    var moved = this._player.move(dx, dy, this._mapData.map, this._mapData.width, this._mapData.height);
    if (moved) {
      this._moveCooldown = 150; // ms
      this._updateHUD();
    }
  };

  BorgoScene.prototype._handleInteraction = function () {
    if (!this._player || !this._mapData) return;
    var px = this._player.tileX;
    var py = this._player.tileY;

    // 1. If talking to an NPC, advance dialogue
    if (this._activeNPC) {
      var advResult = this._activeNPC.advance();
      if (advResult === 'done') {
        this._activeNPC = null;
      }
      return;
    }

    // 2. Check adjacent specials (Calderone, Tree, Flag)
    // Specials are adjacent (Manhattan distance 1)
    var specials = this._mapData.specials;
    if (specials.cauldron) {
      var distC = Math.abs(px - specials.cauldron.x) + Math.abs(py - specials.cauldron.y);
      if (distC === 1) {
        this._interactCauldron();
        return;
      }
    }

    if (specials.tree) {
      var distT = Math.abs(px - specials.tree.x) + Math.abs(py - specials.tree.y);
      if (distT === 1) {
        this._interactTree();
        return;
      }
    }

    if (specials.flag && this._flagRevealed) {
      var distF = Math.abs(px - specials.flag.x) + Math.abs(py - specials.flag.y);
      if (distF === 1) {
        this._interactFlag();
        return;
      }
    }

    // 3. Check NPC proximity (Manhattan distance <= 2)
    for (var i = 0; i < this._npcs.length; i++) {
      if (this._npcs[i].checkProximity(px, py)) {
        this._activeNPC = this._npcs[i];
        this._activeNPC.interact(this._player, this._inventory);
        return;
      }
    }

    // 4. Check portals (player on portal tile)
    for (var j = 0; j < this._portals.length; j++) {
      var portal = this._portals[j];
      if (px === portal.x && py === portal.y) {
        this.scene.start(portal.target, { entryPoint: 'borgo' });
        return;
      }
    }
  };

  BorgoScene.prototype._interactCauldron = function () {
    if (this._inventory.hasAllIngredients()) {
      // Craft the Vino Cotto!
      this._showMessage('Il Vino Cotto ribolle! Un aroma antico riempie l\'aria...', 3000);
      this._inventory.cooldownCrafted = true;
      this._updateHUD();
    } else {
      this._showMessage('Mancano ancora ingredienti...', 2000);
    }
  };

  BorgoScene.prototype._interactTree = function () {
    if (window._bossDefeated) {
      this._saveTree();
    } else {
      this._showMessage('L\'Alloro \u00e8 appassito... Forse il Vino Cotto potrebbe salvarlo.', 2500);
    }
  };

  BorgoScene.prototype._saveTree = function () {
    if (this._treeSaved) return;
    this._treeSaved = true;

    // Divine intervention — lightning effect
    var self = this;
    var ts = this._tileSize;
    var treePos = this._specials.tree;

    // Show lightning 'v' above tree
    var lightningCanvas = FontLoader.glyphToSprite(GLYPHS.LIGHTNING, ts, COLORS.ROSSO);
    var lightningKey = 'borgo_lightning_' + Date.now();
    if (this.textures.exists(lightningKey)) { this.textures.removeKey(lightningKey); }
    this.textures.addCanvas(lightningKey, lightningCanvas);
    var lightningImg = this.add.image(
      treePos.x * ts + ts / 2,
      treePos.y * ts - ts * 0.5,
      lightningKey
    ).setDepth(20).setAlpha(0);
    this._dynamicObjects.push(lightningImg);

    // Flash animation
    this.tweens.add({
      targets: lightningImg,
      alpha: 1,
      duration: 200,
      yoyo: true,
      onComplete: function () {
        // Flash the tree
        self.tweens.add({
          targets: self._treeGfx,
          alpha: 0.3,
          duration: 100,
          yoyo: true,
          repeat: 3,
          onComplete: function () {
            // Change tree color to healthy green
            if (self._treeGfx) {
              self._treeGfx.setTint(0xcacc84); // brighter green
            }

            // Reveal flag
            if (self._flagGfx) {
              self._flagGfx.setVisible(true);
              self._flagRevealed = true;
              // Flag bounce animation
              self.tweens.add({
                targets: self._flagGfx,
                y: self._flagGfx.y - 4,
                duration: 300,
                yoyo: true,
                repeat: 1
              });
            }

            self._showMessage('La leggenda dell\'Alloro \u00e8 salva! Castrum Lauri rivive!', 4000);
          }
        });
      }
    });
  };

  BorgoScene.prototype._interactFlag = function () {
    this._showMessage('La leggenda dell\'Alloro \u00e8 salva! Castrum Lauri rivive!', 4000);
  };

  BorgoScene.prototype._showMessage = function (text, duration) {
    duration = duration || 2000;
    var w = this.scale.width;
    var h = this.scale.height;

    var fontSize = Math.max(Math.floor(this._tileSize * 0.55), 14);
    var msg = this.add.text(w / 2, h / 2, text, {
      fontSize: fontSize + 'px',
      fontFamily: 'QSci',
      color: COLORS.ROSA,
      align: 'center',
      wordWrap: { width: Math.floor(w * 0.8) },
      lineSpacing: 4
    }).setOrigin(0.5).setDepth(200).setScrollFactor(0);
    this._dynamicObjects.push(msg);

    var self = this;
    this.time.delayedCall(duration, function () {
      if (msg && msg.destroy) {
        msg.destroy();
        var idx = self._dynamicObjects.indexOf(msg);
        if (idx !== -1) self._dynamicObjects.splice(idx, 1);
      }
    });
  };

  BorgoScene.prototype._setupResize = function () {
    var self = this;
    this.scale.on('resize', function (gameSize) {
      // Save player position for restore
      var savedX = self._player ? self._player.tileX : self._spawnX;
      var savedY = self._player ? self._player.tileY : self._spawnY;

      self._generateAndRender();

      // Recreate player at saved or spawn position
      self._player = new Player(self, savedX, savedY, self._tileSize);
      self._spawnX = savedX;
      self._spawnY = savedY;

      // Recreate NPCs and portals
      self._createNPCs();
      self._createPortals();

      // Recreate HUD
      self._createHUD();

      // Camera bounds and follow
      self.cameras.main.setBounds(
        0, 0,
        self._mapData.width * self._tileSize,
        self._mapData.height * self._tileSize
      );
      if (self._player && self._player._sprite) {
        self.cameras.main.startFollow(self._player._sprite);
      }

      // Restore tree/flag state if saved
      if (self._treeSaved && self._treeGfx) {
        self._treeGfx.setTint(0xcacc84);
      }
      if (self._flagRevealed && self._flagGfx) {
        self._flagGfx.setVisible(true);
      }
    });
  };

  return BorgoScene;
})();

var SelvaScene = (function () {
  'use strict';

  // Template dimensions (must match MapGenerator TEMPLATES.selva)
  var TEMPLATE_COLS = 8;
  var TEMPLATE_ROWS = 7;

  // Enemy move interval (ms)
  var ENEMY_MOVE_INTERVAL = 1000;

  function SelvaScene() {
    Phaser.Scene.call(this, { key: 'SelvaScene' });
  }

  SelvaScene.prototype = Object.create(Phaser.Scene.prototype);
  SelvaScene.prototype.constructor = SelvaScene;

  SelvaScene.prototype.create = function () {
    var self = this;
    this._player = null;
    this._tileSize = 0;
    this._mapData = null;
    this._enemies = [];
    this._ingredientSprites = [];
    this._portalInfo = null;
    this._moveCooldown = 0;
    this._dynamicObjects = [];
    this._inCombat = false;
    this._combatInstance = null;
    this._spawnX = 0;
    this._spawnY = 0;
    this._extraEnemyCreated = false;

    if (!window.GameInventory) {
      window.GameInventory = new Inventory(self);
    }
    this._inventory = window.GameInventory;

    this._generateAndRender();
    this._createPlayer();
    this._createIngredients();
    this._createEnemies();
    this._createPortal();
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

    // Check for saved enemy kill states from resize
    this._restoreEnemyStates();
  };

  // ── Map Generation ──────────────────────────────────────────────────────────

  SelvaScene.prototype._generateAndRender = function () {
    var w = this.scale.width;
    var h = this.scale.height;

    this._cleanupDynamicObjects();

    TileRenderer.clear(this);
    this._tileSize = TileRenderer.computeTileSize(w, h);
    TileRenderer.setAreaColors('selva');

    var result = MapGenerator.generateAreaMap(w, h, this._tileSize, 'selva');
    this._mapData = result;

    TileRenderer.render(this, result.map, result.width, result.height, this._tileSize);
  };

  SelvaScene.prototype._cleanupDynamicObjects = function () {
    // Save enemy alive states before cleanup
    this._savedEnemyStates = [];
    for (var e = 0; e < this._enemies.length; e++) {
      this._savedEnemyStates.push({
        alive: this._enemies[e].alive,
        tileX: this._enemies[e].tileX,
        tileY: this._enemies[e].tileY
      });
    }

    // Destroy all dynamic objects (includes HUD texts, portal labels, etc.)
    for (var i = 0; i < this._dynamicObjects.length; i++) {
      var obj = this._dynamicObjects[i];
      if (obj && obj.destroy) {
        obj.destroy();
      }
    }
    this._dynamicObjects = [];

    // Destroy enemies
    for (var j = 0; j < this._enemies.length; j++) {
      var enemy = this._enemies[j];
      if (enemy && enemy.sprite) {
        enemy.sprite.destroy();
      }
      if (enemy && enemy.label) {
        enemy.label.destroy();
      }
    }
    this._enemies = [];

    // Save ingredient collected states
    this._savedIngredientCollected = [];
    for (var k = 0; k < this._ingredientSprites.length; k++) {
      this._savedIngredientCollected.push(false);
    }

    // Destroy ingredient sprites
    for (var m = 0; m < this._ingredientSprites.length; m++) {
      if (this._ingredientSprites[m] && this._ingredientSprites[m].img) {
        this._ingredientSprites[m].img.destroy();
      }
    }
    this._ingredientSprites = [];

    // Destroy player
    if (this._player) {
      if (this._player._sprite) {
        this._player._sprite.destroy();
      }
      this._player = null;
    }

    // Destroy combat instance
    if (this._combatInstance) {
      this._combatInstance.destroy();
      this._combatInstance = null;
    }
  };

  // ── Player ──────────────────────────────────────────────────────────────────

  SelvaScene.prototype._createPlayer = function () {
    if (!this._mapData) return;
    var start = this._mapData.playerStart;
    this._player = new Player(this, start.x, start.y, this._tileSize);
    this._spawnX = start.x;
    this._spawnY = start.y;
  };

  // ── Ingredients: T (Grano/Wheat) and G (Mela/Apple) ─────────────────────────

  SelvaScene.prototype._createIngredients = function () {
    var ingredients = this._mapData.specials.ingredients;
    if (!ingredients) return;

    var ts = this._tileSize;

    for (var i = 0; i < ingredients.length; i++) {
      var ing = ingredients[i];
      var glyph, color, ingGlyph;

      if (ing.type === 'wheat') {
        glyph = GLYPHS.WHEAT; // 'T'
        color = COLORS.VERDE_CHIARO;
        ingGlyph = GLYPHS.WHEAT;
      } else if (ing.type === 'apple') {
        glyph = GLYPHS.APPLE; // 'G'
        color = COLORS.ROSSO;
        ingGlyph = GLYPHS.APPLE;
      } else {
        continue;
      }

      // Check if already collected in inventory
      if (this._inventory.hasIngredient(ingGlyph)) {
        continue;
      }

      // Check if was already collected before cleanup/resize
      if (this._savedIngredientCollected && this._savedIngredientCollected[i] === true) {
        continue;
      }

      var canvas = FontLoader.glyphToSprite(glyph, ts, color);
      var key = 'selva_ing_' + i + '_' + Date.now();
      if (this.textures.exists(key)) { this.textures.removeKey(key); }
      this.textures.addCanvas(key, canvas);

      var img = this.add.image(
        ing.x * ts + ts / 2,
        ing.y * ts + ts / 2,
        key
      ).setDepth(5);

      this._dynamicObjects.push(img);
      this._ingredientSprites.push({
        img: img,
        x: ing.x,
        y: ing.y,
        glyph: ingGlyph,
        type: ing.type
      });
    }
  };

  // ── Enemies: 3 K base + 1 K boosted (guards G area) ─────────────────────────

  SelvaScene.prototype._createEnemies = function () {
    var enemies = this._mapData.specials.enemies;
    if (!enemies || enemies.length === 0) return;

    var ts = this._tileSize;
    var mapData = this._mapData;

    // Create enemies from template positions
    for (var i = 0; i < enemies.length; i++) {
      var pos = enemies[i];

      // Determine if this enemy is boosted:
      // The one closest to the G (apple) ingredient is the boosted guard
      var isBoosted = false;
      var ingredients = mapData.specials.ingredients;
      for (var ii = 0; ii < ingredients.length; ii++) {
        if (ingredients[ii].type === 'apple') {
          // Boosted if in same row as G (adjacent on template)
          if (Math.abs(pos.y - ingredients[ii].y) <= 1 && Math.abs(pos.x - ingredients[ii].x) <= 3) {
            isBoosted = true;
          }
          break;
        }
      }

      this._addEnemySprite(pos.x, pos.y, ts, isBoosted);
    }

    // If we have fewer than 4 enemies, add a 4th boosted one near G
    if (this._enemies.length < 4) {
      var gIngredient = null;
      var ingrs = mapData.specials.ingredients;
      for (var j = 0; j < ingrs.length; j++) {
        if (ingrs[j].type === 'apple') {
          gIngredient = ingrs[j];
          break;
        }
      }

      if (gIngredient) {
        var gx = gIngredient.x;
        var gy = gIngredient.y;
        var tileMap = mapData.map;
        var mapW = mapData.width;
        var mapH = mapData.height;

        // Try positions around G (left, right, up, down)
        var offsets = [{dx: -1, dy: 0}, {dx: 1, dy: 0}, {dx: 0, dy: -1}, {dx: 0, dy: 1}];
        var placed = false;

        for (var o = 0; o < offsets.length && !placed; o++) {
          var nx = gx + offsets[o].dx;
          var ny = gy + offsets[o].dy;

          // Check bounds
          if (nx < 0 || nx >= mapW || ny < 0 || ny >= mapH) continue;

          // Check walkability
          if (tileMap[ny * mapW + nx] === TILE_TYPES.WALL) continue;

          // Check not occupied by another enemy
          var occupied = false;
          for (var ei = 0; ei < this._enemies.length; ei++) {
            if (this._enemies[ei].tileX === nx && this._enemies[ei].tileY === ny) {
              occupied = true;
              break;
            }
          }
          if (occupied) continue;

          // Also check not on an ingredient
          for (var ij = 0; ij < this._ingredientSprites.length; ij++) {
            if (this._ingredientSprites[ij].x === nx && this._ingredientSprites[ij].y === ny) {
              occupied = true;
              break;
            }
          }
          if (occupied) continue;

          // Place boosted enemy here
          this._addEnemySprite(nx, ny, ts, true);
          placed = true;
        }

        // If no position near G was available, place anywhere
        if (!placed) {
          for (var y2 = 1; y2 < mapH - 1 && !placed; y2++) {
            for (var x2 = 1; x2 < mapW - 1 && !placed; x2++) {
              if (tileMap[y2 * mapW + x2] === TILE_TYPES.WALL) continue;
              var occ = false;
              for (var ek = 0; ek < this._enemies.length; ek++) {
                if (this._enemies[ek].tileX === x2 && this._enemies[ek].tileY === y2) {
                  occ = true;
                  break;
                }
              }
              if (occ) continue;
              this._addEnemySprite(x2, y2, ts, true);
              placed = true;
            }
          }
        }
      }
    }
  };

  /**
   * Create an enemy sprite and tracking data.
   * @param {number} tileX
   * @param {number} tileY
   * @param {number} tileSize
   * @param {boolean} isBoosted
   */
  SelvaScene.prototype._addEnemySprite = function (tileX, tileY, tileSize, isBoosted) {
    var ts = tileSize;
    var config = {
      tileX: tileX,
      tileY: tileY,
      hp: isBoosted ? 3 : 2,
      maxHp: isBoosted ? 3 : 2,
      atk: isBoosted ? 2 : 1,
      name: isBoosted ? 'K Forte' : 'K',
      glyph: 'K',
      isBoosted: isBoosted,
      dropMin: isBoosted ? 2 : 1,
      dropMax: isBoosted ? 3 : 2,
      alive: true,
      lastMoveTime: 0,
      moveInterval: ENEMY_MOVE_INTERVAL,
      sprite: null,
      label: null
    };

    // Create enemy sprite (colored rectangle)
    var color = isBoosted ? COLORS.ROSSO : COLORS.ROSA;
    var size = Math.floor(ts * 0.7);
    var sprite = this.add.rectangle(
      config.tileX * ts + ts / 2,
      config.tileY * ts + ts / 2,
      size, size,
      parseInt(color.replace('#', ''), 16)
    ).setDepth(10);

    // Glyph label
    var label = this.add.text(
      config.tileX * ts + ts / 2,
      config.tileY * ts + ts / 2,
      'K',
      {
        fontSize: Math.floor(ts * 0.5) + 'px',
        fontFamily: 'QSciIcon',
        color: '#ffffff',
        align: 'center'
      }
    ).setOrigin(0.5).setDepth(11);

    config.sprite = sprite;
    config.label = label;
    this._enemies.push(config);
  };

  /**
   * Restore enemy states after resize (keep killed enemies hidden).
   */
  SelvaScene.prototype._restoreEnemyStates = function () {
    if (!this._savedEnemyStates) return;

    for (var i = 0; i < this._enemies.length && i < this._savedEnemyStates.length; i++) {
      var saved = this._savedEnemyStates[i];
      if (!saved.alive) {
        this._enemies[i].alive = false;
        this._enemies[i].sprite.setVisible(false);
        this._enemies[i].label.setVisible(false);
      }
    }
  };

  // ── Portal (back to Borgo) ──────────────────────────────────────────────────

  SelvaScene.prototype._createPortal = function () {
    var ts = this._tileSize;
    var start = this._mapData.playerStart;

    // Portal glyph using WHEAT symbol
    var portalCanvas = FontLoader.glyphToSprite(GLYPHS.WHEAT, ts, COLORS.AZZURRO);
    var portalKey = 'selva_portal_' + Date.now();
    if (this.textures.exists(portalKey)) { this.textures.removeKey(portalKey); }
    this.textures.addCanvas(portalKey, portalCanvas);

    var portalImg = this.add.image(
      start.x * ts + ts / 2,
      start.y * ts + ts / 2,
      portalKey
    ).setDepth(4).setAlpha(0.7);
    this._dynamicObjects.push(portalImg);

    // Label below portal
    var label = this.add.text(
      start.x * ts + ts / 2,
      start.y * ts + ts,
      'Borgo',
      {
        fontSize: Math.max(Math.floor(ts * 0.35), 8) + 'px',
        fontFamily: 'QSci',
        color: COLORS.AZZURRO,
        align: 'center'
      }
    ).setOrigin(0.5, 0).setDepth(4).setAlpha(0.8);
    this._dynamicObjects.push(label);

    this._portalInfo = { x: start.x, y: start.y };
  };

  // ── HUD ─────────────────────────────────────────────────────────────────────

  SelvaScene.prototype._createHUD = function () {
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

    // Ingredient icons (T and G only)
    var ingGlyphs = [GLYPHS.WHEAT, GLYPHS.APPLE];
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

  SelvaScene.prototype._updateHUD = function () {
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

  // ── Input ───────────────────────────────────────────────────────────────────

  SelvaScene.prototype._setupInput = function () {
    var self = this;

    // Cursor keys
    this._cursors = this.input.keyboard.createCursorKeys();

    // WASD
    this._wasd = {
      W: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      A: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      S: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      D: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D)
    };

    // SPACE for portal interaction
    this._spaceKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this._spaceKey.on('down', function () {
      self._handleInteraction();
    });

    // Z, X, C for combat
    this._zKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Z);
    this._xKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.X);
    this._cKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.C);

    this._zKey.on('down', function () {
      if (self._inCombat && self._combatInstance) {
        self._combatInstance.playerAction('attack');
      }
    });
    this._xKey.on('down', function () {
      if (self._inCombat && self._combatInstance) {
        self._combatInstance.playerAction('defend');
      }
    });
    this._cKey.on('down', function () {
      if (self._inCombat && self._combatInstance) {
        self._combatInstance.playerAction('potion');
      }
    });
  };

  // ── Update Loop ─────────────────────────────────────────────────────────────

  SelvaScene.prototype._update = function (time, delta) {
    if (!this._player || !this._mapData) return;
    if (this._inCombat) return;

    // Handle movement cooldown
    if (this._moveCooldown > 0) {
      this._moveCooldown -= delta;
    }

    // Read input for movement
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

    // Move enemies periodically
    this._updateEnemies(time);

    // Check auto-pickup of ingredients
    this._checkIngredientPickup();
  };

  SelvaScene.prototype._tryMove = function (dx, dy) {
    if (this._moveCooldown > 0) return;

    var moved = this._player.move(dx, dy, this._mapData.map, this._mapData.width, this._mapData.height);
    if (moved) {
      this._moveCooldown = 150;
      this._updateHUD();
    }
  };

  // ── Enemy AI: Random Walk ───────────────────────────────────────────────────

  SelvaScene.prototype._updateEnemies = function (time) {
    var mapW = this._mapData.width;
    var mapH = this._mapData.height;
    var tileMap = this._mapData.map;
    var ts = this._tileSize;
    var player = this._player;
    var px = player.tileX;
    var py = player.tileY;

    for (var i = 0; i < this._enemies.length; i++) {
      var enemy = this._enemies[i];
      if (!enemy.alive) continue;

      // Time for enemy to move?
      if (time - enemy.lastMoveTime < enemy.moveInterval) continue;
      enemy.lastMoveTime = time;

      // Random direction (4-directional: up, down, left, right)
      var dirs = [
        { dx: 0, dy: -1 },
        { dx: 0, dy: 1 },
        { dx: -1, dy: 0 },
        { dx: 1, dy: 0 }
      ];
      var dir = dirs[Math.floor(Math.random() * 4)];
      var newX = enemy.tileX + dir.dx;
      var newY = enemy.tileY + dir.dy;

      // Skip if out of bounds
      if (newX < 0 || newX >= mapW || newY < 0 || newY >= mapH) continue;

      // Skip if target is a wall
      if (tileMap[newY * mapW + newX] === TILE_TYPES.WALL) continue;

      enemy.tileX = newX;
      enemy.tileY = newY;
      enemy.sprite.setPosition(newX * ts + ts / 2, newY * ts + ts / 2);
      enemy.label.setPosition(newX * ts + ts / 2, newY * ts + ts / 2);

      // Check if enemy stepped on player → trigger combat
      if (newX === px && newY === py) {
        this._startCombat(enemy);
        return; // Stop updating enemies once combat starts
      }
    }
  };

  // ── Combat ──────────────────────────────────────────────────────────────────

  SelvaScene.prototype._startCombat = function (enemyData) {
    var self = this;
    if (this._inCombat) return;
    this._inCombat = true;

    var enemyConfig = {
      hp: enemyData.hp,
      maxHp: enemyData.maxHp,
      atk: enemyData.atk,
      name: enemyData.name,
      glyph: enemyData.glyph,
      isBoss: false
    };

    this._combatInstance = new Combat(this, this._player, this._inventory, enemyConfig);
    this._combatInstance.start();

    // Listen for combat end (use once to avoid duplicates)
    this.events.once('combat:end', function (data) {
      if (data.victory) {
        // Enemy defeated: remove from map
        enemyData.alive = false;
        enemyData.sprite.setVisible(false);
        enemyData.label.setVisible(false);
      } else {
        // Player defeated: lose 1 coin, respawn at entry with full HP
        self._inventory.removeCoins(1);
        self._player.hp = 5;
        self._player.setTilePos(self._spawnX, self._spawnY);
      }

      self._inCombat = false;
      self._combatInstance = null;
      self._updateHUD();
    });
  };

  // ── Ingredient Auto-pickup ──────────────────────────────────────────────────

  SelvaScene.prototype._checkIngredientPickup = function () {
    if (!this._player) return;
    var px = this._player.tileX;
    var py = this._player.tileY;

    for (var i = this._ingredientSprites.length - 1; i >= 0; i--) {
      var ing = this._ingredientSprites[i];
      var dist = Math.abs(px - ing.x) + Math.abs(py - ing.y);
      if (dist === 1) {
        this._inventory.addIngredient(ing.glyph);

        if (ing.img && ing.img.destroy) {
          ing.img.destroy();
          var idx = this._dynamicObjects.indexOf(ing.img);
          if (idx !== -1) this._dynamicObjects.splice(idx, 1);
        }

        this._ingredientSprites.splice(i, 1);
        this._updateHUD();
      }
    }
  };

  // ── Interaction (SPACE key) ─────────────────────────────────────────────────

  SelvaScene.prototype._handleInteraction = function () {
    if (!this._player || !this._mapData) return;
    if (this._inCombat) return;

    var px = this._player.tileX;
    var py = this._player.tileY;

    // Portal interaction: player on or adjacent to portal → go to Borgo
    if (this._portalInfo) {
      var dist = Math.abs(px - this._portalInfo.x) + Math.abs(py - this._portalInfo.y);
      if (dist <= 1) {
        this.scene.start('BorgoScene', { entryPoint: 'selva' });
      }
    }
  };

  // ── Show Message ───────────────────────────────────────────────────────────

  SelvaScene.prototype._showMessage = function (text, duration) {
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

  // ── Resize Handler ─────────────────────────────────────────────────────────

  SelvaScene.prototype._setupResize = function () {
    var self = this;
    this.scale.on('resize', function () {
      var savedX = self._player ? self._player.tileX : self._spawnX;
      var savedY = self._player ? self._player.tileY : self._spawnY;

      self._generateAndRender();

      // Recreate player at saved position
      self._player = new Player(self, savedX, savedY, self._tileSize);
      self._spawnX = savedX;
      self._spawnY = savedY;

      // Recreate ingredients and enemies
      self._createIngredients();
      self._createEnemies();
      self._restoreEnemyStates();

      // Recreate portal and HUD
      self._createPortal();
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
    });
  };

  return SelvaScene;
})();

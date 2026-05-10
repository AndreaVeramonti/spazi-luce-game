var BagnereScene = (function () {
  'use strict';

  // Template dimensions (must match MapGenerator TEMPLATES.bagnere)
  var TEMPLATE_COLS = 8;
  var TEMPLATE_ROWS = 7;

  // Portal back to Borgo at template position (6,5) — bottom-right area
  var PORTAL_BACK = { col: 6, row: 5, target: 'BorgoScene' };

  // Enemy config for standard K enemies (base variant)
  var ENEMY_BASE = {
    hp: 2,
    maxHp: 2,
    atk: 1,
    name: 'K',
    glyph: 'K',
    isBoss: false
  };

  // Enemy AI movement interval
  var ENEMY_MOVE_INTERVAL = 1000;

  /**
   * Compute the tile position for a given template cell (col, row).
   */
  function _templateToTile(templateCol, templateRow, mapW, mapH) {
    var cellBlockW = Math.floor(mapW / TEMPLATE_COLS);
    var cellBlockH = Math.floor(mapH / TEMPLATE_ROWS);
    return {
      x: Math.floor(templateCol * cellBlockW + cellBlockW / 2),
      y: Math.floor(templateRow * cellBlockH + cellBlockH / 2)
    };
  }

  // ── Scene constructor ─────────────────────────────────────────────────────

  function BagnereScene() {
    Phaser.Scene.call(this, { key: 'BagnereScene' });
  }

  BagnereScene.prototype = Object.create(Phaser.Scene.prototype);
  BagnereScene.prototype.constructor = BagnereScene;
  BagnereScene.prototype._templateToTile = _templateToTile;

  // ── Phaser lifecycle ──────────────────────────────────────────────────────

  BagnereScene.prototype.create = function () {
    var self = this;
    this._player = null;
    this._tileSize = 0;
    this._mapData = null;
    this._enemies = [];
    this._inCombat = false;
    this._currentCombat = null;
    this._currentEnemyIndex = -1;
    this._moveCooldown = 0;
    this._dynamicObjects = [];
    this._ingredientCollected = false;
    this._ingredientSprite = null;
    this._ingredientPos = null;
    this._portals = [];
    this._spawnX = 0;
    this._spawnY = 0;

    if (!window.GameInventory) {
      window.GameInventory = new Inventory(self);
    }
    this._inventory = window.GameInventory;

    this._generateAndRender();
    this._createPlayer();
    this._spawnEnemies();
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

    this.events.off('combat:end');
    this.events.on('combat:end', function (data) {
      self._onCombatEnd(data);
    });

    this.events.off('update');
    this.events.on('update', function (time, delta) {
      self._update(time, delta);
    });
  };

  // ── Map generation & rendering ─────────────────────────────────────────────

  BagnereScene.prototype._generateAndRender = function () {
    var w = this.scale.width;
    var h = this.scale.height;

    this._cleanupDynamicObjects();

    TileRenderer.clear(this);
    this._tileSize = TileRenderer.computeTileSize(w, h);
    TileRenderer.setAreaColors('bagnere');

    var result = MapGenerator.generateAreaMap(w, h, this._tileSize, 'bagnere');
    this._mapData = result;

    TileRenderer.render(this, result.map, result.width, result.height, this._tileSize);
    this._renderSpecials(result.specials);
  };

  BagnereScene.prototype._cleanupDynamicObjects = function () {
    for (var i = 0; i < this._dynamicObjects.length; i++) {
      var obj = this._dynamicObjects[i];
      if (obj && obj.destroy) {
        obj.destroy();
      }
    }
    this._dynamicObjects = [];

    // Destroy enemy sprites
    for (var j = 0; j < this._enemies.length; j++) {
      if (this._enemies[j] && this._enemies[j].sprite) {
        this._enemies[j].sprite.destroy();
      }
    }
    this._enemies = [];

    // Destroy ingredient sprite
    if (this._ingredientSprite) {
      this._ingredientSprite.destroy();
      this._ingredientSprite = null;
    }
    this._ingredientPos = null;

    // Destroy portals
    this._portals = [];

    // Destroy player
    if (this._player) {
      if (this._player._sprite) {
        this._player._sprite.destroy();
      }
      this._player = null;
    }
  };

  BagnereScene.prototype._renderSpecials = function (specials) {
    var ts = this._tileSize;

    // Ingredient B (Acqua) — only render if not already collected
    if (!this._inventory.hasIngredient(GLYPHS.WATER) && specials.ingredients) {
      for (var i = 0; i < specials.ingredients.length; i++) {
        var ing = specials.ingredients[i];
        if (ing.type === 'water') {
          var ingCanvas = FontLoader.glyphToSprite(GLYPHS.WATER, ts, COLORS.AZZURRO);
          var ingKey = 'bagnere_ing_b_' + Date.now();
          if (this.textures.exists(ingKey)) { this.textures.removeKey(ingKey); }
          this.textures.addCanvas(ingKey, ingCanvas);
          var ingImg = this.add.image(
            ing.x * ts + ts / 2,
            ing.y * ts + ts / 2,
            ingKey
          ).setDepth(5);
          this._dynamicObjects.push(ingImg);
          this._ingredientPos = { x: ing.x, y: ing.y };
          this._ingredientSprite = ingImg;
          break;
        }
      }
    }
  };

  // ── Player creation ────────────────────────────────────────────────────────

  BagnereScene.prototype._createPlayer = function () {
    if (!this._mapData || !this._mapData.specials || !this._mapData.specials.church) return;

    var church = this._mapData.specials.church;
    this._player = new Player(this, church.x, church.y, this._tileSize);
    this._spawnX = church.x;
    this._spawnY = church.y;
  };

  // ── Enemy management ───────────────────────────────────────────────────────

  BagnereScene.prototype._spawnEnemies = function () {
    var enemies = this._mapData.specials.enemies;
    if (!enemies) return;

    for (var i = 0; i < enemies.length; i++) {
      this._addEnemy(enemies[i].x, enemies[i].y);
    }
  };

  BagnereScene.prototype._addEnemy = function (x, y) {
    var ts = this._tileSize;
    var enemyCanvas = FontLoader.glyphToSprite('K', ts, COLORS.VERDE);
    var enemyKey = 'bagnere_enemy_' + this._enemies.length + '_' + Date.now();
    if (this.textures.exists(enemyKey)) { this.textures.removeKey(enemyKey); }
    this.textures.addCanvas(enemyKey, enemyCanvas);
    var enemyImg = this.add.image(
      x * ts + ts / 2,
      y * ts + ts / 2,
      enemyKey
    ).setDepth(5);
    this._dynamicObjects.push(enemyImg);

    this._enemies.push({
      x: x,
      y: y,
      hp: ENEMY_BASE.hp,
      maxHp: ENEMY_BASE.maxHp,
      atk: ENEMY_BASE.atk,
      sprite: enemyImg,
      lastMoveTime: 0,
      alive: true,
      key: enemyKey
    });
  };

  // ── Portal creation ────────────────────────────────────────────────────────

  BagnereScene.prototype._createPortals = function () {
    var ts = this._tileSize;
    var mapW = this._mapData.width;
    var mapH = this._mapData.height;

    var tilePos = _templateToTile(PORTAL_BACK.col, PORTAL_BACK.row, mapW, mapH);

    var portalCanvas = FontLoader.glyphToSprite(GLYPHS.WATER, ts, COLORS.AZZURRO);
    var portalKey = 'bagnere_portal_' + Date.now();
    if (this.textures.exists(portalKey)) { this.textures.removeKey(portalKey); }
    this.textures.addCanvas(portalKey, portalCanvas);

    var portalImg = this.add.image(
      tilePos.x * ts + ts / 2,
      tilePos.y * ts + ts / 2,
      portalKey
    ).setDepth(4).setAlpha(0.7);
    this._dynamicObjects.push(portalImg);

    this._portals.push({
      x: tilePos.x,
      y: tilePos.y,
      target: PORTAL_BACK.target
    });
  };

  // ── HUD ────────────────────────────────────────────────────────────────────

  BagnereScene.prototype._createHUD = function () {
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

    // Ingredient B status
    var ingText = this.add.text(x, y + lineH * 3, '', {
      fontSize: fontSize + 'px',
      fontFamily: 'QSciIcon',
      color: COLORS.AZZURRO
    }).setDepth(100).setScrollFactor(0);
    this._dynamicObjects.push(ingText);
    this._hudIngredient = ingText;

    this._updateHUD();
  };

  BagnereScene.prototype._updateHUD = function () {
    if (!this._hudHP || !this._player) return;

    this._hudHP.setText('HP: ' + this._player.hp + '/' + this._player.maxHp);

    if (this._hudCoins) {
      this._hudCoins.setText('Monete: ' + this._inventory.coins);
    }

    if (this._hudPotions) {
      this._hudPotions.setText('Pozioni: ' + this._inventory.potions);
    }

    if (this._hudIngredient) {
      var hasB = this._inventory.hasIngredient(GLYPHS.WATER);
      this._hudIngredient.setText('B: ' + (hasB ? '\u2705' : '\u274C'));
    }
  };

  // ── Input setup ────────────────────────────────────────────────────────────

  BagnereScene.prototype._setupInput = function () {
    this._cursors = this.input.keyboard.createCursorKeys();
    this._wasd = {
      W: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      A: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      S: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      D: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D)
    };
    // SPACE has no special effect in this area — not bound
  };

  // ── Update loop ────────────────────────────────────────────────────────────

  BagnereScene.prototype._update = function (time, delta) {
    if (!this._player || !this._mapData) return;

    // Pause game logic during combat
    if (this._inCombat) return;

    if (this._moveCooldown > 0) {
      this._moveCooldown -= delta;
    }

    // Player movement input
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

    // Enemy AI movement
    this._updateEnemyAI(time);
  };

  BagnereScene.prototype._tryMove = function (dx, dy) {
    var moved = this._player.move(dx, dy, this._mapData.map, this._mapData.width, this._mapData.height);
    if (moved) {
      this._moveCooldown = 150;
      this._updateHUD();

      // Auto-pickup ingredient B on adjacency
      this._checkIngredientPickup();

      // Check enemy contact (player walked onto enemy tile)
      for (var i = 0; i < this._enemies.length; i++) {
        if (this._enemies[i].alive &&
            this._enemies[i].x === this._player.tileX &&
            this._enemies[i].y === this._player.tileY) {
          this._startCombat(i);
          return;
        }
      }

      // Check portal (auto-transition when walking onto portal tile)
      this._checkPortal();
    }
  };

  // ── Ingredient pickup ──────────────────────────────────────────────────────

  BagnereScene.prototype._checkIngredientPickup = function () {
    if (this._ingredientCollected || !this._ingredientPos) return;
    if (this._inventory.hasIngredient(GLYPHS.WATER)) {
      this._ingredientCollected = true;
      return;
    }

    var px = this._player.tileX;
    var py = this._player.tileY;
    var ingPos = this._ingredientPos;

    var dist = Math.abs(px - ingPos.x) + Math.abs(py - ingPos.y);
    if (dist === 1) {
      // Adjacent — auto-pickup
      this._inventory.addIngredient(GLYPHS.WATER);
      this._ingredientCollected = true;
      if (this._ingredientSprite) {
        this._ingredientSprite.destroy();
        this._ingredientSprite = null;
      }
      this._showMessage('Acqua delle Bagnere raccolta! (B)', 2000);
      this._updateHUD();
    }
  };

  // ── Portal ─────────────────────────────────────────────────────────────────

  BagnereScene.prototype._checkPortal = function () {
    var px = this._player.tileX;
    var py = this._player.tileY;
    for (var i = 0; i < this._portals.length; i++) {
      if (px === this._portals[i].x && py === this._portals[i].y) {
        this.scene.start(this._portals[i].target, { entryPoint: 'bagnere' });
        return;
      }
    }
  };

  // ── Enemy AI ───────────────────────────────────────────────────────────────

  BagnereScene.prototype._updateEnemyAI = function (time) {
    for (var i = 0; i < this._enemies.length; i++) {
      var enemy = this._enemies[i];
      if (!enemy.alive) continue;

      if (time - enemy.lastMoveTime < ENEMY_MOVE_INTERVAL) continue;
      enemy.lastMoveTime = time;

      var dx = 0;
      var dy = 0;

      // 50% chance move toward player, 50% random
      var towardPlayer = Math.random() < 0.5;

      if (towardPlayer && this._player) {
        var diffX = this._player.tileX - enemy.x;
        var diffY = this._player.tileY - enemy.y;

        if (Math.abs(diffX) > Math.abs(diffY)) {
          dx = diffX > 0 ? 1 : -1;
        } else if (diffY !== 0) {
          dy = diffY > 0 ? 1 : -1;
        } else {
          // Player is on same tile — already in contact
          continue;
        }
      } else {
        // Random direction (up, down, left, right)
        var dir = Math.floor(Math.random() * 4);
        switch (dir) {
          case 0: dy = -1; break;
          case 1: dy = 1; break;
          case 2: dx = -1; break;
          case 3: dx = 1; break;
        }
      }

      if (dx === 0 && dy === 0) continue;

      // Attempt movement
      var newX = enemy.x + dx;
      var newY = enemy.y + dy;

      // Bounds check
      if (newX < 0 || newX >= this._mapData.width || newY < 0 || newY >= this._mapData.height) continue;

      // Wall collision (only WALL blocks)
      if (this._mapData.map[newY * this._mapData.width + newX] === TILE_TYPES.WALL) continue;

      // Check collision with other alive enemies
      var blocked = false;
      for (var j = 0; j < this._enemies.length; j++) {
        if (i !== j && this._enemies[j].alive &&
            this._enemies[j].x === newX && this._enemies[j].y === newY) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      // Move enemy
      enemy.x = newX;
      enemy.y = newY;
      if (enemy.sprite) {
        enemy.sprite.setPosition(
          newX * this._tileSize + this._tileSize / 2,
          newY * this._tileSize + this._tileSize / 2
        );
      }

      // Check if enemy reached the player
      if (newX === this._player.tileX && newY === this._player.tileY) {
        this._startCombat(i);
        break; // Only one combat at a time
      }
    }
  };

  // ── Combat ─────────────────────────────────────────────────────────────────

  BagnereScene.prototype._startCombat = function (enemyIndex) {
    var enemy = this._enemies[enemyIndex];
    if (!enemy || !enemy.alive) return;

    this._currentEnemyIndex = enemyIndex;
    this._inCombat = true;

    var enemyConfig = {
      hp: enemy.hp,
      maxHp: enemy.maxHp,
      atk: enemy.atk,
      name: ENEMY_BASE.name,
      glyph: ENEMY_BASE.glyph,
      isBoss: ENEMY_BASE.isBoss
    };

    this._currentCombat = new Combat(this, this._player, this._inventory, enemyConfig);
    this._currentCombat.start();
  };

  BagnereScene.prototype._onCombatEnd = function (data) {
    this._inCombat = false;
    this._currentCombat = null;

    if (data.victory) {
      var enemy = this._enemies[this._currentEnemyIndex];
      if (enemy && enemy.alive) {
        enemy.alive = false;
        if (enemy.sprite) {
          enemy.sprite.destroy();
          enemy.sprite = null;
        }
      }
      this._showMessage('Nemico sconfitto!', 1500);
    } else {
      // Defeat: lose 1 coin, respawn at entry point with full HP
      this._inventory.removeCoins(1);
      this._player.hp = 5;
      if (this._spawnX !== undefined && this._spawnY !== undefined) {
        this._player.setTilePos(this._spawnX, this._spawnY);
      }
      this._showMessage('Sconfitta! -1 moneta', 2000);
    }
    this._updateHUD();
  };

  // ── Message display ────────────────────────────────────────────────────────

  BagnereScene.prototype._showMessage = function (text, duration) {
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

  // ── Resize handler ────────────────────────────────────────────────────────

  BagnereScene.prototype._setupResize = function () {
    var self = this;
    this.scale.on('resize', function (gameSize) {
      // Save state before cleanup
      var savedX = self._player ? self._player.tileX : self._spawnX;
      var savedY = self._player ? self._player.tileY : self._spawnY;
      var savedEnemyStates = [];
      for (var i = 0; i < self._enemies.length; i++) {
        savedEnemyStates.push({
          x: self._enemies[i].x,
          y: self._enemies[i].y,
          alive: self._enemies[i].alive,
          hp: self._enemies[i].hp,
          lastMoveTime: self._enemies[i].lastMoveTime
        });
      }
      var savedIngredientCollected = self._ingredientCollected;

      self._generateAndRender();

      // Restore ingredient state
      self._ingredientCollected = savedIngredientCollected;

      // Recreate player at saved position
      self._player = new Player(self, savedX, savedY, self._tileSize);
      self._spawnX = savedX;
      self._spawnY = savedY;

      // Recreate enemies from saved state
      self._enemies = [];
      for (var j = 0; j < savedEnemyStates.length; j++) {
        var es = savedEnemyStates[j];
        if (es.alive) {
          self._addEnemy(es.x, es.y);
          var idx = self._enemies.length - 1;
          self._enemies[idx].hp = es.hp;
          self._enemies[idx].lastMoveTime = es.lastMoveTime;
        }
      }

      // Recreate portals and HUD
      self._createPortals();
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

  return BagnereScene;
})();

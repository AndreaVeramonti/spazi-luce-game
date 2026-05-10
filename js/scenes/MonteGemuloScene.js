var MonteGemuloScene = (function () {
  'use strict';

  var TEMPLATE_COLS = 8;
  var TEMPLATE_ROWS = 8;
  var ENEMY_MOVE_INTERVAL = 1500;
  var BOSS_ARENA_THRESHOLD = 5;
  var PORTAL_PULSE_INTERVAL = 800;

  function _templateToTile(templateCol, templateRow, mapW, mapH) {
    var cellBlockW = Math.floor(mapW / TEMPLATE_COLS);
    var cellBlockH = Math.floor(mapH / TEMPLATE_ROWS);
    return {
      x: Math.floor(templateCol * cellBlockW + cellBlockW / 2),
      y: Math.floor(templateRow * cellBlockH + cellBlockH / 2)
    };
  }

  function _hexToInt(hexStr) {
    return parseInt(hexStr.replace('#', ''), 16);
  }

  function MonteGemuloScene() {
    Phaser.Scene.call(this, { key: 'MonteGemuloScene' });
  }

  MonteGemuloScene.prototype = Object.create(Phaser.Scene.prototype);
  MonteGemuloScene.prototype.constructor = MonteGemuloScene;
  MonteGemuloScene.prototype._templateToTile = _templateToTile;

  MonteGemuloScene.prototype.create = function () {
    var self = this;

    this._player = null;
    this._tileSize = 0;
    this._mapData = null;
    this._enemies = [];
    this._boss = null;
    this._bossDefeated = false;
    this._bossHp = 8;
    this._bossMaxHp = 8;
    this._entryPortal = null;
    this._ingredientPos = null;
    this._ingredientGfx = null;
    this._ingredientCollected = false;
    this._moveCooldown = 0;
    this._combatActive = false;
    this._specials = {};
    this._dynamicObjects = [];
    this._hudHP = null;
    this._hudCoins = null;
    this._hudPotions = null;
    this._hudIngredient = null;
    this._hudBossInfo = null;
    this._portalLabel = null;
    this._portalGfx = null;
    this._portalPulseTimer = null;

    if (!window.GameInventory) {
      window.GameInventory = new Inventory(self);
    }
    this._inventory = window.GameInventory;

    this._generateAndRender();
    this._createPlayer();
    this._createEnemies();
    this._createBoss();
    this._renderIngredient();
    this._createEntryPortal();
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

    this._enemyTimer = this.time.addEvent({
      delay: ENEMY_MOVE_INTERVAL,
      callback: function () { self._moveEnemies(); },
      loop: true
    });

    this._portalPulseTimer = this.time.addEvent({
      delay: PORTAL_PULSE_INTERVAL,
      callback: function () { self._pulsePortal(); },
      loop: true
    });

    this.events.on('combat:end', function (data) {
      self._onCombatEnd(data);
    });

    this.events.off('update');
    this.events.on('update', function (time, delta) {
      self._update(time, delta);
    });
  };

  MonteGemuloScene.prototype._generateAndRender = function () {
    var w = this.scale.width;
    var h = this.scale.height;

    this._cleanup();

    TileRenderer.clear(this);
    this._tileSize = TileRenderer.computeTileSize(w, h);
    TileRenderer.setAreaColors('monte');

    var result = MapGenerator.generateAreaMap(w, h, this._tileSize, 'monte');
    this._mapData = result;

    TileRenderer.render(this, result.map, result.width, result.height, this._tileSize);
    this._specials = result.specials;
  };

  MonteGemuloScene.prototype._cleanup = function () {
    for (var i = 0; i < this._dynamicObjects.length; i++) {
      var obj = this._dynamicObjects[i];
      if (obj && obj.destroy) obj.destroy();
    }
    this._dynamicObjects = [];

    for (var j = 0; j < this._enemies.length; j++) {
      if (this._enemies[j] && this._enemies[j].sprite) {
        this._enemies[j].sprite.destroy();
      }
    }
    this._enemies = [];

    if (this._boss && this._boss.sprite) {
      this._boss.sprite.destroy();
    }
    this._boss = null;

    if (this._ingredientGfx) {
      this._ingredientGfx.destroy();
      this._ingredientGfx = null;
    }

    if (this._portalGfx) {
      this._portalGfx.destroy();
      this._portalGfx = null;
    }
    if (this._portalLabel) {
      this._portalLabel.destroy();
      this._portalLabel = null;
    }

    if (this._player) {
      if (this._player._sprite) this._player._sprite.destroy();
      this._player = null;
    }

    if (this._enemyTimer) {
      this._enemyTimer.remove();
      this._enemyTimer = null;
    }
    if (this._portalPulseTimer) {
      this._portalPulseTimer.remove();
      this._portalPulseTimer = null;
    }
  };

  MonteGemuloScene.prototype._createPlayer = function () {
    var startX = Math.floor(this._mapData.width / 2);
    var startY = Math.floor(this._mapData.height / 2);
    this._spawnX = startX;
    this._spawnY = startY;
    this._player = new Player(this, startX, startY, this._tileSize);
  };

  MonteGemuloScene.prototype._createEnemies = function () {
    var template = MapGenerator.getTemplate('monte');
    if (!template) return;

    var ts = this._tileSize;
    var mapW = this._mapData.width;
    var mapH = this._mapData.height;
    var self = this;
    var enemyColor = _hexToInt(COLORS.ROSSO);

    for (var ty = 0; ty < template.length; ty++) {
      for (var tx = 0; tx < template[ty].length; tx++) {
        if (template[ty][tx] !== 'K') continue;
        if (ty >= BOSS_ARENA_THRESHOLD) continue;

        var pos = _templateToTile(tx, ty, mapW, mapH);
        var sprite = self.add.rectangle(
          pos.x * ts + ts / 2,
          pos.y * ts + ts / 2,
          Math.floor(ts * 0.7),
          Math.floor(ts * 0.7),
          enemyColor
        ).setDepth(10);

        self._tryGlyphOverlay(sprite, 'K', pos.x, pos.y, ts, COLORS.ROSSO);

        this._enemies.push({
          tileX: pos.x,
          tileY: pos.y,
          sprite: sprite,
          hp: 2,
          maxHp: 2,
          atk: 1,
          isBoss: false,
          alive: true
        });
      }
    }
  };

  MonteGemuloScene.prototype._createBoss = function () {
    var template = MapGenerator.getTemplate('monte');
    if (!template) return;

    var ts = this._tileSize;
    var mapW = this._mapData.width;
    var mapH = this._mapData.height;
    var self = this;

    for (var ty = 0; ty < template.length; ty++) {
      for (var tx = 0; tx < template[ty].length; tx++) {
        if (template[ty][tx] !== 'K') continue;
        if (ty < BOSS_ARENA_THRESHOLD) continue;

        var pos = _templateToTile(tx, ty, mapW, mapH);
        var bossSize = Math.floor(ts * 1.1);
        var sprite = self.add.rectangle(
          pos.x * ts + ts / 2,
          pos.y * ts + ts / 2,
          bossSize,
          bossSize,
          _hexToInt(COLORS.ROSSO)
        ).setDepth(10);

        self._tryGlyphOverlay(sprite, 'K', pos.x, pos.y, Math.floor(ts * 1.1), COLORS.ROSSO);

        this._boss = {
          tileX: pos.x,
          tileY: pos.y,
          sprite: sprite,
          hp: 8,
          maxHp: 8,
          atk: 2,
          phase2Atk: 3,
          isBoss: true,
          alive: true
        };
        this._bossHp = 8;
        this._bossMaxHp = 8;
        break;
      }
    }
  };

  MonteGemuloScene.prototype._tryGlyphOverlay = function (sprite, glyph, tileX, tileY, size, color) {
    try {
      if (typeof FontLoader !== 'undefined' && typeof FontLoader.glyphToSprite === 'function') {
        var canvas = FontLoader.glyphToSprite(glyph, size, color);
        if (canvas && this.textures && typeof this.textures.addCanvas === 'function') {
          var gkey = 'monte_glyph_' + glyph + '_' + tileX + '_' + tileY + '_' + Date.now();
          if (this.textures.exists(gkey)) { this.textures.removeKey(gkey); }
          this.textures.addCanvas(gkey, canvas);
        }
      }
    } catch (e) {
      // glyph overlay is optional
    }
  };

  MonteGemuloScene.prototype._renderIngredient = function () {
    var ingredients = this._specials.ingredients;
    if (!ingredients || ingredients.length === 0) return;

    var ingPos = null;
    for (var i = 0; i < ingredients.length; i++) {
      if (ingredients[i].type === 'heart') {
        ingPos = ingredients[i];
        break;
      }
    }
    if (!ingPos) return;

    var ts = this._tileSize;
    this._ingredientPos = { x: ingPos.x, y: ingPos.y };

    var canvas = FontLoader.glyphToSprite(GLYPHS.HEART, ts, COLORS.ROSSO);
    var key = 'monte_ingredient_' + Date.now();
    if (this.textures.exists(key)) { this.textures.removeKey(key); }
    this.textures.addCanvas(key, canvas);
    var img = this.add.image(
      ingPos.x * ts + ts / 2,
      ingPos.y * ts + ts / 2,
      key
    ).setDepth(5);
    this._ingredientGfx = img;
    this._dynamicObjects.push(img);
  };

  MonteGemuloScene.prototype._createEntryPortal = function () {
    var ts = this._tileSize;
    var portalX = this._spawnX;
    var portalY = this._spawnY;

    var canvas = FontLoader.glyphToSprite(GLYPHS.PLAYER, ts, COLORS.AZZURRO);
    var key = 'monte_portal_' + Date.now();
    if (this.textures.exists(key)) { this.textures.removeKey(key); }
    this.textures.addCanvas(key, canvas);
    var img = this.add.image(
      portalX * ts + ts / 2,
      portalY * ts + ts / 2,
      key
    ).setDepth(4).setAlpha(0.6);
    this._portalGfx = img;
    this._dynamicObjects.push(img);

    var labelText = this._bossDefeated ? "L'Alloro ti chiama..." : 'Torna al Borgo';
    var label = this.add.text(
      portalX * ts + ts / 2,
      portalY * ts + ts,
      labelText,
      {
        fontSize: Math.max(Math.floor(ts * 0.35), 8) + 'px',
        fontFamily: 'QSci',
        color: COLORS.AZZURRO,
        align: 'center'
      }
    ).setOrigin(0.5, 0).setDepth(4).setAlpha(0.8);
    this._portalLabel = label;
    this._dynamicObjects.push(label);

    this._entryPortal = { x: portalX, y: portalY };
  };

  MonteGemuloScene.prototype._updatePortalLabel = function () {
    if (!this._portalLabel) return;
    if (this._bossDefeated) {
      this._portalLabel.setText("L'Alloro ti chiama...");
    } else {
      this._portalLabel.setText('Torna al Borgo');
    }
  };

  MonteGemuloScene.prototype._pulsePortal = function () {
    if (!this._portalGfx) return;
    var alpha = this._portalGfx.alpha;
    this._portalGfx.setAlpha(alpha === 0.6 ? 0.9 : 0.6);
  };

  MonteGemuloScene.prototype._createHUD = function () {
    var padding = 8;
    var fontSize = Math.max(Math.floor(this._tileSize * 0.5), 12);
    var lineH = fontSize + 4;
    var x = padding;
    var y = padding;

    var hpText = this.add.text(x, y, '', {
      fontSize: fontSize + 'px',
      fontFamily: 'QSci',
      color: COLORS.ROSSO
    }).setDepth(100).setScrollFactor(0);
    this._dynamicObjects.push(hpText);
    this._hudHP = hpText;

    var coinText = this.add.text(x, y + lineH, '', {
      fontSize: fontSize + 'px',
      fontFamily: 'QSci',
      color: COLORS.AZZURRO
    }).setDepth(100).setScrollFactor(0);
    this._dynamicObjects.push(coinText);
    this._hudCoins = coinText;

    var potionText = this.add.text(x, y + lineH * 2, '', {
      fontSize: fontSize + 'px',
      fontFamily: 'QSci',
      color: COLORS.ROSA
    }).setDepth(100).setScrollFactor(0);
    this._dynamicObjects.push(potionText);
    this._hudPotions = potionText;

    var ingText = this.add.text(x, y + lineH * 3, '', {
      fontSize: fontSize + 'px',
      fontFamily: 'QSciIcon',
      color: COLORS.ROSSO
    }).setDepth(100).setScrollFactor(0);
    this._dynamicObjects.push(ingText);
    this._hudIngredient = ingText;

    var bossInfo = this.add.text(x, y + lineH * 4, '', {
      fontSize: Math.max(Math.floor(fontSize * 0.8), 10) + 'px',
      fontFamily: 'QSci',
      color: COLORS.ROSSO
    }).setDepth(100).setScrollFactor(0).setAlpha(0);
    this._dynamicObjects.push(bossInfo);
    this._hudBossInfo = bossInfo;

    this._updateHUD();
  };

  MonteGemuloScene.prototype._updateHUD = function () {
    if (!this._hudHP || !this._player) return;

    this._hudHP.setText('HP: ' + this._player.hp + '/' + this._player.maxHp);

    if (this._hudCoins) {
      this._hudCoins.setText('Monete: ' + this._inventory.coins);
    }

    if (this._hudPotions) {
      this._hudPotions.setText('Pozioni: ' + this._inventory.potions);
    }

    if (this._hudIngredient) {
      var hasR = this._inventory.hasIngredient(GLYPHS.HEART);
      this._hudIngredient.setText('r: ' + (hasR ? '\u2705' : '\u274C'));
    }

    if (this._hudBossInfo && this._boss && this._boss.alive) {
      var px = this._player.tileX;
      var py = this._player.tileY;
      var bossDist = Math.abs(px - this._boss.tileX) + Math.abs(py - this._boss.tileY);
      if (bossDist <= 5) {
        this._hudBossInfo.setText(
          'Guardiano K: ' + this._bossHp + '/' + this._bossMaxHp
        );
        this._hudBossInfo.setAlpha(1);
      } else {
        this._hudBossInfo.setAlpha(0);
      }
    } else if (this._hudBossInfo) {
      this._hudBossInfo.setAlpha(0);
    }
  };

  MonteGemuloScene.prototype._setupInput = function () {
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
  };

  MonteGemuloScene.prototype._update = function (time, delta) {
    if (!this._player || !this._mapData || this._combatActive) return;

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

    if (!this._ingredientCollected && this._ingredientPos) {
      this._checkIngredientPickup();
    }
  };

  MonteGemuloScene.prototype._tryMove = function (dx, dy) {
    var moved = this._player.move(dx, dy, this._mapData.map, this._mapData.width, this._mapData.height);
    if (moved) {
      this._moveCooldown = 150;
      this._updateHUD();
      this._checkEnemyCollision();
    }
  };

  MonteGemuloScene.prototype._moveEnemies = function () {
    if (this._combatActive) return;

    var map = this._mapData.map;
    var mapW = this._mapData.width;
    var mapH = this._mapData.height;
    var dirs = [{ dx: -1, dy: 0 }, { dx: 1, dy: 0 }, { dx: 0, dy: -1 }, { dx: 0, dy: 1 }];

    for (var i = 0; i < this._enemies.length; i++) {
      var enemy = this._enemies[i];
      if (!enemy.alive) continue;

      var dir = dirs[Math.floor(Math.random() * 4)];
      var newX = enemy.tileX + dir.dx;
      var newY = enemy.tileY + dir.dy;

      if (newX < 0 || newX >= mapW || newY < 0 || newY >= mapH) continue;
      if (map[newY * mapW + newX] === TILE_TYPES.WALL) continue;

      enemy.tileX = newX;
      enemy.tileY = newY;
      if (enemy.sprite) {
        enemy.sprite.x = newX * this._tileSize + this._tileSize / 2;
        enemy.sprite.y = newY * this._tileSize + this._tileSize / 2;
      }
    }

    this._checkEnemyCollision();
  };

  MonteGemuloScene.prototype._checkEnemyCollision = function () {
    if (!this._player || this._combatActive) return;

    var px = this._player.tileX;
    var py = this._player.tileY;

    for (var i = 0; i < this._enemies.length; i++) {
      var enemy = this._enemies[i];
      if (!enemy.alive) continue;
      if (enemy.tileX === px && enemy.tileY === py) {
        this._startCombat(enemy);
        return;
      }
    }

    if (this._boss && this._boss.alive) {
      if (this._boss.tileX === px && this._boss.tileY === py) {
        this._startCombat(this._boss);
        return;
      }
    }
  };

  MonteGemuloScene.prototype._checkIngredientPickup = function () {
    if (!this._ingredientPos) return;
    var px = this._player.tileX;
    var py = this._player.tileY;
    var dist = Math.abs(px - this._ingredientPos.x) + Math.abs(py - this._ingredientPos.y);

    if (dist <= 1) {
      this._pickupIngredient();
    }
  };

  MonteGemuloScene.prototype._pickupIngredient = function () {
    if (this._ingredientCollected) return;
    this._ingredientCollected = true;

    this._inventory.addIngredient(GLYPHS.HEART);

    if (this._ingredientGfx) {
      this._ingredientGfx.setVisible(false);
    }

    this._showMessage('Cuore raccolto! Ingrediente r ottenuto!', 2000);
    this._updateHUD();
  };

  MonteGemuloScene.prototype._startCombat = function (enemyData) {
    if (this._combatActive) return;
    this._combatActive = true;

    var config;
    if (enemyData.isBoss) {
      config = {
        hp: this._bossHp,
        maxHp: this._bossMaxHp,
        atk: 2,
        name: 'Guardiano K',
        glyph: 'K',
        isBoss: true,
        phase2Atk: 3
      };
    } else {
      config = {
        hp: enemyData.hp,
        maxHp: enemyData.maxHp,
        atk: enemyData.atk,
        name: 'K',
        glyph: 'K',
        isBoss: false
      };
    }

    this._currentEnemy = enemyData;
    new Combat(this, this._player, this._inventory, config);
  };

  MonteGemuloScene.prototype._onCombatEnd = function (data) {
    this._combatActive = false;

    if (data.victory) {
      if (this._currentEnemy && this._currentEnemy.isBoss) {
        this._boss.alive = false;
        this._bossDefeated = true;
        this._bossHp = 0;
        window._bossDefeated = true;

        if (this._boss.sprite) {
          this._boss.sprite.setVisible(false);
        }

        this._updatePortalLabel();

        this._showMessage(
          'Guardiano K sconfitto! +' + data.dropAmount + ' monete',
          2500
        );
      } else if (this._currentEnemy) {
        this._currentEnemy.alive = false;

        if (this._currentEnemy.sprite) {
          this._currentEnemy.sprite.setVisible(false);
        }
      }
    } else {
      var loseCoins = Math.min(1, this._inventory.coins);
      this._inventory.removeCoins(loseCoins);

      if (this._player) {
        this._player.hp = 5;
        this._player.setTilePos(this._spawnX, this._spawnY);
      }

      if (this._currentEnemy && this._currentEnemy.isBoss && this._boss) {
        this._boss.hp = 8;
        this._bossHp = 8;
        this._boss.alive = true;
        this._boss.sprite.setVisible(true);
      }

      this._showMessage('Sconfitto! -' + loseCoins + ' moneta', 2000);
    }

    this._currentEnemy = null;
    this._updateHUD();
  };

  MonteGemuloScene.prototype._handleInteraction = function () {
    if (!this._player || !this._entryPortal || this._combatActive) return;

    var px = this._player.tileX;
    var py = this._player.tileY;

    if (px === this._entryPortal.x && py === this._entryPortal.y) {
      this.scene.start('BorgoScene', { entryPoint: 'monte' });
    }
  };

  MonteGemuloScene.prototype._showMessage = function (text, duration) {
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

  MonteGemuloScene.prototype._setupResize = function () {
    var self = this;
    this.scale.on('resize', function (gameSize) {
      var savedX = self._player ? self._player.tileX : self._spawnX;
      var savedY = self._player ? self._player.tileY : self._spawnY;

      self._generateAndRender();
      self._createPlayer();

      if (self._player) {
        self._player.setTilePos(savedX, savedY);
      }

      self._createEnemies();
      self._createBoss();
      self._renderIngredient();
      self._createEntryPortal();
      self._createHUD();
      self._updatePortalLabel();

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

  return MonteGemuloScene;
})();

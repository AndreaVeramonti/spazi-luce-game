var Inventory = (function () {
  'use strict';

  var _textureCounter = 0;

  function _canvasToTextureKey(scene, canvas, prefix) {
    var source = canvas;
    if (typeof OffscreenCanvas !== 'undefined' && canvas instanceof OffscreenCanvas) {
      source = document.createElement('canvas');
      source.width = canvas.width;
      source.height = canvas.height;
      var ctx = source.getContext('2d');
      if (ctx) ctx.drawImage(canvas, 0, 0);
    }
    var key = prefix + '_' + (++_textureCounter);
    if (scene.textures.exists(key)) { scene.textures.removeKey(key); }
    scene.textures.addCanvas(key, source);
    return key;
  }

  function Inventory(scene) {
    this.scene = scene || null;
    this.ingredients = [];
    this.coins = 0;
    this.potions = 0;
    this._container = null;
    this._coinText = null;
    this._potionText = null;
    this._ingredientIcons = [];
  }

  Inventory.prototype.addIngredient = function (id) {
    if (this.ingredients.indexOf(id) === -1) {
      this.ingredients.push(id);
      return true;
    }
    return false;
  };

  Inventory.prototype.hasIngredient = function (id) {
    return this.ingredients.indexOf(id) !== -1;
  };

  Inventory.prototype.hasAllIngredients = function () {
    var needed = [GLYPHS.WATER, GLYPHS.WHEAT, GLYPHS.APPLE, GLYPHS.HEART];
    for (var i = 0; i < needed.length; i++) {
      if (this.ingredients.indexOf(needed[i]) === -1) {
        return false;
      }
    }
    return true;
  };

  Inventory.prototype.getIngredients = function () {
    return this.ingredients.slice();
  };

  Inventory.prototype.addCoins = function (amount) {
    this.coins += amount;
  };

  Inventory.prototype.removeCoins = function (amount) {
    this.coins = Math.max(0, this.coins - amount);
  };

  Inventory.prototype.hasEnoughCoins = function (amount) {
    return this.coins >= amount;
  };

  Inventory.prototype.addPotion = function () {
    this.potions++;
  };

  Inventory.prototype.usePotion = function (player) {
    if (this.potions > 0) {
      this.potions--;
      player.heal(1);
      return true;
    }
    return false;
  };

  Inventory.prototype.getPotionCount = function () {
    return this.potions;
  };

  Inventory.prototype.reset = function () {
    this.ingredients = [];
    this.coins = 0;
    this.potions = 0;
  };

  Inventory.prototype.createHUD = function (scene, tileSize) {
    this._scene = scene;

    var container = scene.add.container(0, 0);
    container.setScrollFactor(0);
    this._container = container;

    var x = scene.scale.width - 160;
    var y = 8;
    var spriteSize = 16; // Icon size as specified

    var coinCanvas = FontLoader.glyphToSprite(GLYPHS.COIN, spriteSize, COLORS.AZZURRO);
    var coinKey = _canvasToTextureKey(scene, coinCanvas, 'hud_coin');
    var coinIcon = scene.add.image(x + spriteSize / 2, y + spriteSize / 2, coinKey);
    container.add(coinIcon);

    var coinText = scene.add.text(x + spriteSize + 4, y, 'x' + this.coins, {
      fontSize: '14px',
      fontFamily: 'QSci',
      color: COLORS.AZZURRO
    }).setOrigin(0, 0.3);
    container.add(coinText);
    this._coinText = coinText;

    var potionY = y + spriteSize + 4;
    var potionCanvas = FontLoader.glyphToSprite(GLYPHS.POTION, spriteSize, COLORS.AZZURRO);
    var potionKey = _canvasToTextureKey(scene, potionCanvas, 'hud_potion');
    var potionIcon = scene.add.image(x + spriteSize / 2, potionY + spriteSize / 2, potionKey);
    container.add(potionIcon);

    var potionText = scene.add.text(x + spriteSize + 4, potionY, 'x' + this.potions, {
      fontSize: '14px',
      fontFamily: 'QSci',
      color: COLORS.AZZURRO
    }).setOrigin(0, 0.3);
    container.add(potionText);
    this._potionText = potionText;

    var ingY = potionY + spriteSize + 4;
    var ingredientGlyphs = [GLYPHS.WATER, GLYPHS.WHEAT, GLYPHS.APPLE, GLYPHS.HEART];
    this._ingredientIcons = [];

    for (var i = 0; i < ingredientGlyphs.length; i++) {
      var g = ingredientGlyphs[i];
      var ingCanvas = FontLoader.glyphToSprite(g, spriteSize, COLORS.AZZURRO);
      var ingKey = _canvasToTextureKey(scene, ingCanvas, 'hud_ing_' + i);
      var ingIcon = scene.add.image(
        x + spriteSize / 2,
        ingY + spriteSize / 2 + i * (spriteSize + 2),
        ingKey
      );
      ingIcon.setVisible(this.hasIngredient(g));
      container.add(ingIcon);
      this._ingredientIcons.push(ingIcon);
    }

    return container;
  };

  /**
   * Refresh the HUD display to match current inventory state.
   */
  Inventory.prototype.updateHUD = function () {
    if (!this._container) return;

    if (this._coinText) {
      this._coinText.setText('x' + this.coins);
    }
    if (this._potionText) {
      this._potionText.setText('x' + this.potions);
    }

    var ingredientGlyphs = [GLYPHS.WATER, GLYPHS.WHEAT, GLYPHS.APPLE, GLYPHS.HEART];
    for (var i = 0; i < ingredientGlyphs.length; i++) {
      if (this._ingredientIcons[i]) {
        this._ingredientIcons[i].setVisible(this.hasIngredient(ingredientGlyphs[i]));
      }
    }
  };

  return Inventory;
})();

if (typeof window !== 'undefined') {
  window.Inventory = Inventory;
}

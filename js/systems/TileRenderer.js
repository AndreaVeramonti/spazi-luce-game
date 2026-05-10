// Task 3 — TileRenderer: draw tile maps on Phaser Scene

var TileRenderer = (function () {
  'use strict';

  // Internal state
  var _rects = []; // Array of Phaser.GameObjects.Rectangle

  /**
   * Compute optimal tile size based on viewport.
   * Ensures at least 20 tiles in the smaller dimension.
   * @param {number} w - viewport width in pixels
   * @param {number} h - viewport height in pixels
   * @returns {number} tile size in pixels
   */
  function computeTileSize(w, h) {
    var minDim = Math.min(w, h);
    // Target 25 tiles in the smaller dimension, minimum 8px tiles
    var size = Math.floor(minDim / 25);
    return Math.max(size, 8);
  }

  /**
   * Render a tile map onto a Phaser scene.
   * Creates Rectangle game objects for each tile.
   * @param {Phaser.Scene} scene - target scene
   * @param {Uint8Array} tileMap - flat array of tile types
   * @param {number} mapW - map width in tiles
   * @param {number} mapH - map height in tiles
   * @param {number} tileSize - size of each tile in pixels
   */
  function render(scene, tileMap, mapW, mapH, tileSize) {
    clear(scene);

    var colorMap = {
      0: 0x302d2e, // EMPTY → Nero
      1: 0x4a6741, // FLOOR → Verde
      2: 0xe63323, // WALL → Rosso
      3: 0xcacc84  // GOAL → Verde Chiaro
    };

    for (var y = 0; y < mapH; y++) {
      for (var x = 0; x < mapW; x++) {
        var tileType = tileMap[y * mapW + x];
        var color = colorMap[tileType] !== undefined ? colorMap[tileType] : 0x302d2e;

        var rect = scene.add.rectangle(
          x * tileSize + tileSize / 2,
          y * tileSize + tileSize / 2,
          tileSize - 1,
          tileSize - 1,
          color
        );

        rect.setDepth(0);
        _rects.push(rect);
      }
    }
  }

  /**
   * Remove all rendered tiles from the scene.
   * @param {Phaser.Scene} scene
   */
  function clear(scene) {
    for (var i = 0; i < _rects.length; i++) {
      if (_rects[i] && _rects[i].destroy) {
        _rects[i].destroy();
      }
    }
    _rects = [];
  }

  return {
    computeTileSize: computeTileSize,
    render: render,
    clear: clear
  };
})();

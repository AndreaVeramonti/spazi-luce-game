// Task 3 — MapGenerator: procedural tile map generation

var MapGenerator = (function () {
  'use strict';

  // Simple seeded random number generator
  var _seed = Date.now();

  function _setSeed(seed) {
    _seed = seed || Date.now();
  }

  // Simple PRNG (mulberry32)
  function _random() {
    _seed |= 0;
    _seed = _seed + 0x6D2B79F5 | 0;
    var t = Math.imul(_seed ^ _seed >>> 15, 1 | _seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }

  /**
   * Generate a tile map that fills the viewport.
   * @param {number} viewportW - viewport width in pixels
   * @param {number} viewportH - viewport height in pixels
   * @param {number} tileSize - tile size in pixels
   * @returns {{ map: Uint8Array, width: number, height: number, playerStart: {x: number, y: number}, goalPos: {x: number, y: number} }}
   */
  function generate(viewportW, viewportH, tileSize) {
    var mapW = Math.floor(viewportW / tileSize);
    var mapH = Math.floor(viewportH / tileSize);

    // Ensure minimum map size
    mapW = Math.max(mapW, 10);
    mapH = Math.max(mapH, 10);

    var map = new Uint8Array(mapW * mapH);

    // Fill with FLOOR
    for (var i = 0; i < mapW * mapH; i++) {
      map[i] = 1; // FLOOR
    }

    // Border walls
    for (var x = 0; x < mapW; x++) {
      map[x] = 2; // Top border
      map[(mapH - 1) * mapW + x] = 2; // Bottom border
    }
    for (var y = 0; y < mapH; y++) {
      map[y * mapW] = 2; // Left border
      map[y * mapW + (mapW - 1)] = 2; // Right border
    }

    // Internal walls (15-20% of interior tiles)
    var wallCount = Math.floor((mapW - 2) * (mapH - 2) * (0.15 + _random() * 0.05));

    for (var w = 0; w < wallCount; w++) {
      var wx = 1 + Math.floor(_random() * (mapW - 2));
      var wy = 1 + Math.floor(_random() * (mapH - 2));
      map[wy * mapW + wx] = 2; // WALL
    }

    // Player start: center of the map
    var playerStart = {
      x: Math.floor(mapW / 2),
      y: Math.floor(mapH / 2)
    };
    map[playerStart.y * mapW + playerStart.x] = 1; // Ensure FLOOR

    // Goal: at an opposite corner from player
    var goalPos;
    if (playerStart.x < mapW / 2) {
      goalPos = { x: mapW - 2, y: mapH - 2 };
    } else {
      goalPos = { x: 1, y: 1 };
    }
    map[goalPos.y * mapW + goalPos.x] = 3; // GOAL

    // Flood fill check: ensure goal is reachable
    _ensureWalkability(map, mapW, mapH, playerStart, goalPos);

    return {
      map: map,
      width: mapW,
      height: mapH,
      playerStart: playerStart,
      goalPos: goalPos
    };
  }

  /**
   * BFS flood fill from start. If goal is not reached, carve a path.
   */
  function _ensureWalkability(map, mapW, mapH, start, goal) {
    var visited = new Uint8Array(mapW * mapH);
    var queue = [{ x: start.x, y: start.y }];
    visited[start.y * mapW + start.x] = 1;

    while (queue.length > 0) {
      var current = queue.shift();
      var cx = current.x, cy = current.y;

      // Check if we reached the goal
      if (cx === goal.x && cy === goal.y) {
        return; // Reachable!
      }

      // 4-directional neighbors
      var dirs = [{x: 1, y: 0}, {x: -1, y: 0}, {x: 0, y: 1}, {x: 0, y: -1}];
      for (var d = 0; d < dirs.length; d++) {
        var nx = cx + dirs[d].x;
        var ny = cy + dirs[d].y;
        if (nx < 0 || nx >= mapW || ny < 0 || ny >= mapH) continue;
        var idx = ny * mapW + nx;
        if (visited[idx]) continue;
        // Can walk through FLOOR or GOAL
        if (map[idx] === 1 || map[idx] === 3) {
          visited[idx] = 1;
          queue.push({ x: nx, y: ny });
        }
      }
    }

    // Goal not reachable: carve a direct path from start toward goal
    _carvePath(map, mapW, mapH, start, goal);
  }

  /**
   * Carve a simple path from start to goal by removing walls.
   */
  function _carvePath(map, mapW, mapH, start, goal) {
    var x = start.x;
    var y = start.y;

    while (x !== goal.x || y !== goal.y) {
      // Carve current position
      map[y * mapW + x] = 1;

      // Move toward goal
      if (x < goal.x) x++;
      else if (x > goal.x) x--;
      else if (y < goal.y) y++;
      else if (y > goal.y) y--;
    }
  }

  /**
   * Reset the random seed (for testing).
   */
  function resetSeed(seed) {
    _setSeed(seed);
  }

  // ── Template-based area map generation ──

  // 4 predefined area templates (2D character arrays)
  // #=WALL, .=FLOOR, O=Church, Z=Cauldron, f=Tree
  // K/E/P=Enemy, B=Water, T=Wheat, G=Apple, r=Heart, F=Flag
  var TEMPLATES = {
    borgo: [
      '########',
      '#......#',
      '#..O...#',
      '#..f...#',
      '#.E.P..#',
      '#..Z...#',
      '#.....F#',
      '########'
    ],
    bagnere: [
      '########',
      '#.K....#',
      '#..B...#',
      '#..O...#',
      '#..K...#',
      '#......#',
      '########'
    ],
    selva: [
      '########',
      '#.T.K..#',
      '#......#',
      '#..K...#',
      '#.K..KG#',
      '#......#',
      '########'
    ],
    monte: [
      '########',
      '#......#',
      '#.K.r..#',
      '#......#',
      '#..K...#',
      '##.##.##',
      '#..K...#',
      '########'
    ]
  };

  /**
   * Get a template by area ID.
   * @param {string} areaId
   * @returns {string[]|null} template rows array, or null if not found
   */
  function getTemplate(areaId) {
    return TEMPLATES[areaId] || null;
  }

  /**
   * Scale a template to fill a target map size.
   * Each template cell becomes a block of cellBlockW x cellBlockH tiles.
   * @param {string[]} template - array of row strings
   * @param {number} cellBlockW - block width in tiles
   * @param {number} cellBlockH - block height in tiles
   * @param {number} mapW - target map width in tiles
   * @param {number} mapH - target map height in tiles
   * @returns {{ map: Uint8Array, specials: object }}
   */
  function _scaleTemplate(template, cellBlockW, cellBlockH, mapW, mapH) {
    var map = new Uint8Array(mapW * mapH);

    // Fill with WALL by default
    for (var i = 0; i < mapW * mapH; i++) {
      map[i] = 2;
    }

    var specials = {
      church: null,
      cauldron: null,
      tree: null,
      enemies: [],
      ingredients: [],
      flag: null
    };

    var rows = template.length;
    var cols = template[0].length;

    for (var ty = 0; ty < rows; ty++) {
      for (var tx = 0; tx < cols; tx++) {
        var ch = template[ty][tx];

        var startX = tx * cellBlockW;
        var startY = ty * cellBlockH;
        var endX = Math.min(startX + cellBlockW, mapW);
        var endY = Math.min(startY + cellBlockH, mapH);

        var tileType = (ch === '#') ? 2 : 1;

        for (var by = startY; by < endY; by++) {
          for (var bx = startX; bx < endX; bx++) {
            map[by * mapW + bx] = tileType;
          }
        }

        // Track special positions at center of block
        if (ch !== '#' && ch !== '.') {
          var centerX = Math.floor(startX + cellBlockW / 2);
          var centerY = Math.floor(startY + cellBlockH / 2);
          centerX = Math.min(centerX, mapW - 1);
          centerY = Math.min(centerY, mapH - 1);

          switch (ch) {
            case 'O': specials.church = { x: centerX, y: centerY }; break;
            case 'Z': specials.cauldron = { x: centerX, y: centerY }; break;
            case 'f': specials.tree = { x: centerX, y: centerY }; break;
            case 'K': specials.enemies.push({ x: centerX, y: centerY }); break;
            case 'E': specials.enemies.push({ x: centerX, y: centerY }); break;
            case 'P': specials.enemies.push({ x: centerX, y: centerY }); break;
            case 'B': specials.ingredients.push({ x: centerX, y: centerY, type: 'water' }); break;
            case 'T': specials.ingredients.push({ x: centerX, y: centerY, type: 'wheat' }); break;
            case 'G': specials.ingredients.push({ x: centerX, y: centerY, type: 'apple' }); break;
            case 'r': specials.ingredients.push({ x: centerX, y: centerY, type: 'heart' }); break;
            case 'F': specials.flag = { x: centerX, y: centerY }; break;
          }
        }
      }
    }

    return { map: map, specials: specials };
  }

  /**
   * BFS flood fill from playerStart to all special positions.
   * Carves paths for any unreachable specials.
   */
  function _ensureAllReachable(map, mapW, mapH, playerStart, specials) {
    var targets = [];
    if (specials.church) targets.push(specials.church);
    if (specials.cauldron) targets.push(specials.cauldron);
    if (specials.tree) targets.push(specials.tree);
    if (specials.flag) targets.push(specials.flag);
    for (var ei = 0; ei < specials.enemies.length; ei++) {
      targets.push(specials.enemies[ei]);
    }
    for (var ii = 0; ii < specials.ingredients.length; ii++) {
      targets.push(specials.ingredients[ii]);
    }

    var visited = new Uint8Array(mapW * mapH);
    var queue = [{ x: playerStart.x, y: playerStart.y }];
    visited[playerStart.y * mapW + playerStart.x] = 1;

    var reached = {};

    while (queue.length > 0) {
      var current = queue.shift();

      for (var t = 0; t < targets.length; t++) {
        if (current.x === targets[t].x && current.y === targets[t].y) {
          reached[t] = true;
        }
      }

      var dirs = [{x: 1, y: 0}, {x: -1, y: 0}, {x: 0, y: 1}, {x: 0, y: -1}];
      for (var d = 0; d < dirs.length; d++) {
        var nx = current.x + dirs[d].x;
        var ny = current.y + dirs[d].y;
        if (nx < 0 || nx >= mapW || ny < 0 || ny >= mapH) continue;
        var idx = ny * mapW + nx;
        if (visited[idx]) continue;
        if (map[idx] === 1 || map[idx] === 3) {
          visited[idx] = 1;
          queue.push({ x: nx, y: ny });
        }
      }
    }

    // Carve paths for unreachable targets
    for (var t2 = 0; t2 < targets.length; t2++) {
      if (!reached[t2]) {
        _carvePath(map, mapW, mapH, playerStart, targets[t2]);
      }
    }
  }

  /**
   * Generate a tile map from a predefined area template.
   * @param {number} viewportW - viewport width in pixels
   * @param {number} viewportH - viewport height in pixels
   * @param {number} tileSize - tile size in pixels
   * @param {string} areaId - area identifier ('borgo', 'bagnere', 'selva', 'monte')
   * @returns {{ map: Uint8Array, width: number, height: number, playerStart: {x:number, y:number}, specials: object }}
   */
  function generateAreaMap(viewportW, viewportH, tileSize, areaId) {
    var mapW = Math.floor(viewportW / tileSize);
    var mapH = Math.floor(viewportH / tileSize);

    mapW = Math.max(mapW, 10);
    mapH = Math.max(mapH, 10);

    var template = getTemplate(areaId);
    if (!template) {
      return generate(viewportW, viewportH, tileSize);
    }

    var rows = template.length;
    var cols = template[0].length;

    // Snap map dimensions to exact multiples of template size
    mapW = Math.floor(mapW / cols) * cols;
    mapH = Math.floor(mapH / rows) * rows;
    mapW = Math.max(mapW, cols);
    mapH = Math.max(mapH, rows);

    var cellBlockW = Math.floor(mapW / cols);
    var cellBlockH = Math.floor(mapH / rows);

    var result = _scaleTemplate(template, cellBlockW, cellBlockH, mapW, mapH);

    // Player start at center of map
    var playerStart = {
      x: Math.floor(mapW / 2),
      y: Math.floor(mapH / 2)
    };
    result.map[playerStart.y * mapW + playerStart.x] = 1;

    // Ensure all specials are reachable
    _ensureAllReachable(result.map, mapW, mapH, playerStart, result.specials);

    return {
      map: result.map,
      width: mapW,
      height: mapH,
      playerStart: playerStart,
      specials: result.specials
    };
  }

  return {
    generate: generate,
    generateAreaMap: generateAreaMap,
    getTemplate: getTemplate,
    resetSeed: resetSeed
  };
})();

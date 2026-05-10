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

  return {
    generate: generate,
    resetSeed: resetSeed
  };
})();

/**
 * Spazi Luce — Procedural Tile Generator
 * Generates 2D tile maps using value noise and cellular automata.
 * No external dependencies. All exports on `window`.
 */

// ═════════════════════════════════════════════════════════════════════════════
// Noise Functions (implemented from scratch)
// ═════════════════════════════════════════════════════════════════════════════

function hash2D(x, y) {
  let h = x * 374761393 + y * 668265263;
  h = ((h ^ (h >> 13)) * 1274126177) & 0x7fffffff;
  return (h ^ (h >> 16)) & 0x7fffffff;
}

function valueNoise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const v00 = hash2D(ix, iy) / 0x7fffffff;
  const v10 = hash2D(ix + 1, iy) / 0x7fffffff;
  const v01 = hash2D(ix, iy + 1) / 0x7fffffff;
  const v11 = hash2D(ix + 1, iy + 1) / 0x7fffffff;
  const v0 = v00 + (v10 - v00) * sx;
  const v1 = v01 + (v11 - v01) * sx;
  return v0 + (v1 - v0) * sy;
}

function smoothNoise(x, y, octaves) {
  let value = 0;
  let amplitude = 1;
  let frequency = 1;
  let maxAmplitude = 0;
  for (let i = 0; i < octaves; i++) {
    value += amplitude * valueNoise(x * frequency, y * frequency);
    maxAmplitude += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }
  return value / maxAmplitude;
}

function thresholdMap(noiseMap, width, height, threshold) {
  const map = new Uint8Array(width * height);
  for (let i = 0; i < map.length; i++) {
    if (i < width || i >= (height - 1) * width || i % width === 0 || i % width === width - 1) {
      map[i] = TILE_TYPES.WALL;
    } else {
      map[i] = noiseMap[i] < threshold ? TILE_TYPES.WALL : TILE_TYPES.FLOOR;
    }
  }
  map.width = width;
  map.height = height;
  return map;
}

// ═════════════════════════════════════════════════════════════════════════════
// Cellular Automata — Cave Generation (Bomberman-style for ATTREZZOTECA)
// ═════════════════════════════════════════════════════════════════════════════

function generateCaveMap(width, height) {
  const map = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (x === 0 || x === width - 1 || y === 0 || y === height - 1) {
        map[idx] = TILE_TYPES.WALL;
      } else {
        map[idx] = Math.random() < 0.42 ? TILE_TYPES.WALL : TILE_TYPES.FLOOR;
      }
    }
  }
  for (let iter = 0; iter < 5; iter++) {
    const next = new Uint8Array(map);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = y * width + x;
        let walls = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            if (map[(y + dy) * width + (x + dx)] >= TILE_TYPES.WALL) {
              walls++;
            }
          }
        }
        if (map[idx] === TILE_TYPES.WALL) {
          next[idx] = walls < 4 ? TILE_TYPES.FLOOR : TILE_TYPES.WALL;
        } else {
          next[idx] = walls >= 5 ? TILE_TYPES.WALL : TILE_TYPES.FLOOR;
        }
      }
    }
    map.set(next);
  }
  map.width = width;
  map.height = height;
  return map;
}

// ═════════════════════════════════════════════════════════════════════════════
// Room Template — Clean Layout (for STUDIO hub)
// ═════════════════════════════════════════════════════════════════════════════

function generateRoomTemplate(width, height) {
  const map = new Uint8Array(width * height);
  map.fill(TILE_TYPES.FLOOR);
  for (let x = 0; x < width; x++) {
    map[x] = TILE_TYPES.WALL;
    map[(height - 1) * width + x] = TILE_TYPES.WALL;
  }
  for (let y = 0; y < height; y++) {
    map[y * width] = TILE_TYPES.WALL;
    map[y * width + (width - 1)] = TILE_TYPES.WALL;
  }
  map.width = width;
  map.height = height;
  return map;
}

// ═════════════════════════════════════════════════════════════════════════════
// Water Channels — for FONTE space
// ═════════════════════════════════════════════════════════════════════════════

function applyWaterChannels(map, width, height) {
  const scale = 0.07;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      if (map[idx] !== TILE_TYPES.FLOOR) continue;
      const n = smoothNoise(x * scale, y * scale, 3);
      if (n < 0.3) {
        map[idx] = TILE_TYPES.WATER;
      } else if (n < 0.36 && Math.random() < 0.25) {
        map[idx] = TILE_TYPES.PIPE;
      }
    }
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// Main Generator — dispatches by spaceId
// ═════════════════════════════════════════════════════════════════════════════

function generateTileMap(width, height, spaceId) {
  let map;
  switch (spaceId) {
    case SPACES.STUDIO: {
      map = generateRoomTemplate(width, height);
      const pillars = [
        { x: Math.floor(width * 0.25), y: Math.floor(height * 0.25) },
        { x: Math.floor(width * 0.75), y: Math.floor(height * 0.25) },
        { x: Math.floor(width * 0.25), y: Math.floor(height * 0.75) },
        { x: Math.floor(width * 0.75), y: Math.floor(height * 0.75) },
      ];
      for (const p of pillars) {
        if (p.x < 1 || p.x >= width - 2 || p.y < 1 || p.y >= height - 2) continue;
        const idx = p.y * width + p.x;
        map[idx] = TILE_TYPES.WALL;
        map[p.y * width + (p.x + 1)] = TILE_TYPES.WALL;
        map[(p.y + 1) * width + p.x] = TILE_TYPES.WALL;
        map[(p.y + 1) * width + (p.x + 1)] = TILE_TYPES.WALL;
      }
      break;
    }
    case SPACES.ATTREZZOTECA: {
      map = generateCaveMap(width, height);
      for (let i = 0; i < map.length; i++) {
        if (map[i] === TILE_TYPES.FLOOR && Math.random() < 0.3) {
          map[i] = TILE_TYPES.FRAGILE_WALL;
        }
      }
      break;
    }
    case SPACES.FONTE: {
      map = generateRoomTemplate(width, height);
      applyWaterChannels(map, width, height);
      break;
    }
    case SPACES.TRASFORMAZIONE: {
      map = generateRoomTemplate(width, height);
      for (let y = 4; y < height - 4; y += 6) {
        for (let x = 4; x < width - 4; x += 8) {
          if (Math.random() < 0.5) {
            const idx = y * width + x;
            map[idx] = TILE_TYPES.WALL;
            map[(y + 1) * width + x] = TILE_TYPES.WALL;
            map[y * width + (x + 1)] = TILE_TYPES.WALL;
            map[(y + 1) * width + (x + 1)] = TILE_TYPES.WALL;
          }
        }
      }
      break;
    }
    case SPACES.ORTO: {
      map = generateRoomTemplate(width, height);
      for (let y = 4; y < height - 4; y += 5) {
        for (let x = 3; x < width - 3; x++) {
          map[y * width + x] = TILE_TYPES.WALL;
          if (Math.random() < 0.2) {
            map[(y + 1) * width + x] = TILE_TYPES.WALL;
          }
        }
        const gapX = 3 + Math.floor(Math.random() * (width - 6));
        map[y * width + gapX] = TILE_TYPES.FLOOR;
      }
      break;
    }
    case SPACES.PENSATOIO: {
      map = generateRoomTemplate(width, height);
      const midX = Math.floor(width / 2);
      const midY = Math.floor(height / 2);
      for (let y = 2; y < height - 2; y++) {
        if (y < midY - 2 || y > midY + 2) {
          map[y * width + midX] = TILE_TYPES.WALL;
        }
      }
      for (let x = 2; x < width - 2; x++) {
        if (x < midX - 2 || x > midX + 2) {
          map[midY * width + x] = TILE_TYPES.WALL;
        }
      }
      map[(midY - 1) * width + midX] = TILE_TYPES.FLOOR;
      map[(midY + 1) * width + midX] = TILE_TYPES.FLOOR;
      map[midY * width + (midX - 1)] = TILE_TYPES.FLOOR;
      map[midY * width + (midX + 1)] = TILE_TYPES.FLOOR;
      break;
    }
    default: {
      map = generateRoomTemplate(width, height);
    }
  }
  return map;
}

// ═════════════════════════════════════════════════════════════════════════════
// Player Start — find valid spawn tile near center
// ═════════════════════════════════════════════════════════════════════════════

function placePlayerStart(map) {
  const width = map.width || Math.round(Math.sqrt(map.length));
  const height = map.height || Math.floor(map.length / width);
  const cx = Math.floor(width / 2);
  const cy = Math.floor(height / 2);
  for (let r = 0; r < Math.max(width, height); r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || x >= width || y < 0 || y >= height) continue;
        const idx = y * width + x;
        if (map[idx] === TILE_TYPES.FLOOR || map[idx] === TILE_TYPES.EMPTY) {
          return { x, y };
        }
      }
    }
  }
  return { x: 1, y: 1 };
}

// ═════════════════════════════════════════════════════════════════════════════
// Exits — place PORTAL tiles at map edges
// ═════════════════════════════════════════════════════════════════════════════

function placeExits(map, exits) {
  const width = map.width || Math.round(Math.sqrt(map.length));
  const height = map.height || Math.floor(map.length / width);
  for (const exit of exits) {
    const { x, y, direction } = exit;
    let px, py;
    switch (direction) {
      case DIRECTIONS.UP:
        px = x; py = 0;
        break;
      case DIRECTIONS.DOWN:
        px = x; py = height - 1;
        break;
      case DIRECTIONS.LEFT:
        px = 0; py = y;
        break;
      case DIRECTIONS.RIGHT:
        px = width - 1; py = y;
        break;
      default:
        px = x; py = y;
    }
    px = Math.max(0, Math.min(width - 1, px));
    py = Math.max(0, Math.min(height - 1, py));
    map[py * width + px] = TILE_TYPES.PORTAL;
    for (const dir of Object.values(DIRECTIONS)) {
      const nx = px + dir.x;
      const ny = py + dir.y;
      if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
        const nIdx = ny * width + nx;
        if (map[nIdx] === TILE_TYPES.WALL) {
          map[nIdx] = TILE_TYPES.FLOOR;
        }
      }
    }
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// Decoration — minor tile swaps for visual interest
// ═════════════════════════════════════════════════════════════════════════════

function applyDecoration(map) {
  const width = map.width || Math.round(Math.sqrt(map.length));
  for (let i = 0; i < map.length; i++) {
    if (map[i] === TILE_TYPES.FLOOR && Math.random() < 0.02) {
      map[i] = TILE_TYPES.EMPTY;
    }
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// Exports
// ═════════════════════════════════════════════════════════════════════════════

window.valueNoise = valueNoise;
window.smoothNoise = smoothNoise;
window.thresholdMap = thresholdMap;
window.generateTileMap = generateTileMap;
window.generateCaveMap = generateCaveMap;
window.generateRoomTemplate = generateRoomTemplate;
window.placePlayerStart = placePlayerStart;
window.placeExits = placeExits;
window.applyDecoration = applyDecoration;

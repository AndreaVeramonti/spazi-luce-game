/**
 * Spazi Luce — Game Constants
 * 8bit puzzle-adventure game set in a mystical garden hub.
 * All values are vanilla JS globals (script-load, no module system).
 */

// ── Display & Scaling ────────────────────────────────────────────────────────

/** Native tile size in pixels (each tile is 16×16 px). */
const TILE_SIZE = 16;

/** Native canvas width (320 px). */
const CANVAS_WIDTH = 320;

/** Native canvas height (240 px). */
const CANVAS_HEIGHT = 240;

/** Scale factor applied to the native canvas for crisp pixel-art display (960×720). */
const SCALE = 3;

// ── Game Spaces ──────────────────────────────────────────────────────────────

/**
 * All explorable spaces in the game.
 * STUDIO is the central hub; the rest are unlocked progressively via tools.
 * @readonly
 * @enum {string}
 */
const SPACES = {
  /** Central hub — player starts here, connects to all other spaces. */
  STUDIO: 'studio',
  /** Bomberman-style mining area — requires MARTELLO to access. */
  ATTREZZOTECA: 'attrezzoteca',
  /** Water-themed puzzle area — accessed after obtaining CHIAVE_ACQUA. */
  FONTE: 'fonte',
  /** Boss encounter space — unlocked late-game. */
  TRASFORMAZIONE: 'trasformazione',
  /** Garden / cultivation space — unlocked with CHIAVE_ACQUA, uses RACCOGLITORE. */
  ORTO: 'orto',
  /** Logic / riddle puzzle space — unlocked with MEDAGLIA. */
  PENSATOIO: 'pensatoio',
};

// ── Tools ────────────────────────────────────────────────────────────────────

/**
 * Special items that unlock or interact with specific spaces.
 * @readonly
 * @enum {string}
 */
const TOOLS = {
  /** Found in ATTREZZOTECA, unlocks FONTE. */
  MARTELLO: 'martello',
  /** Found in FONTE, unlocks ORTO. */
  CHIAVE_ACQUA: 'chiave_acqua',
  /** Farming tool used in ORTO to harvest ideas. */
  RACCOGLITORE: 'raccoglitore',
  /** Found in ORTO, unlocks PENSATOIO. */
  MEDAGLIA: 'medaglia',
};

// ── Directions ───────────────────────────────────────────────────────────────

/**
 * Cardinal movement directions.
 * @readonly
 * @enum {{ x: number, y: number }}
 */
const DIRECTIONS = {
  /** Up (y - 1). */
  UP: { x: 0, y: -1 },
  /** Down (y + 1). */
  DOWN: { x: 0, y: 1 },
  /** Left (x - 1). */
  LEFT: { x: -1, y: 0 },
  /** Right (x + 1). */
  RIGHT: { x: 1, y: 0 },
};

// ── Tile Types ───────────────────────────────────────────────────────────────

/**
 * Tile identifiers used in the map grid data.
 * @readonly
 * @enum {number}
 */
const TILE_TYPES = {
  /** Walkable empty floor. */
  EMPTY: 0,
  /** Impassable wall. */
  WALL: 1,
  /** Standard walkable floor. */
  FLOOR: 2,
  /** Transition portal to another space. */
  PORTAL: 3,
  /** Wall that breaks after one hit (Bomberman-style). */
  FRAGILE_WALL: 4,
  /** Hazard tile that damages the player. */
  WATER: 5,
  /** Pipe connector (puzzle element). */
  PIPE: 6,
};

// ── Game Speed / Timing ──────────────────────────────────────────────────────

/** Player movement speed in pixels per frame. */
const PLAYER_SPEED = 2;

/** Enemy movement speed in pixels per frame. */
const ENEMY_SPEED = 1;

/** Bomb fuse duration in milliseconds before detonation. */
const BOMB_FUSE = 2000;

// ── Idea (Companion) Base Types ──────────────────────────────────────────────

/**
 * Each Idea is a collectible companion with an element affinity and combat stats.
 * Ideas are found across all spaces and can be leveled up.
 *
 * @readonly
 * @type {Array<{id: string, name: string, glyph: string, element: string, baseHp: number, baseAtk: number}>}
 */
const IDEA_TYPES = [
  {
    id: 'fiamma_iniziale',
    name: 'Fiamma Iniziale',
    glyph: 'F',
    element: 'fuoco',
    baseHp: 8,
    baseAtk: 4,
  },
  {
    id: 'goccia_sorgente',
    name: 'Goccia Sorgente',
    glyph: 'G',
    element: 'acqua',
    baseHp: 10,
    baseAtk: 2,
  },
  {
    id: 'grano_antico',
    name: 'Grano Antico',
    glyph: 'A', // A = Antico
    element: 'terra',
    baseHp: 14,
    baseAtk: 1,
  },
  {
    id: 'soffio_vitale',
    name: 'Soffio Vitale',
    glyph: 'S',
    element: 'aria',
    baseHp: 6,
    baseAtk: 3,
  },
  {
    id: 'bagliore_alba',
    name: 'Bagliore d\'Alba',
    glyph: 'B',
    element: 'luce',
    baseHp: 9,
    baseAtk: 3,
  },
  {
    id: 'ombra_silenzio',
    name: 'Ombra di Silenzio',
    glyph: 'O',
    element: 'ombra',
    baseHp: 7,
    baseAtk: 5,
  },
  {
    id: 'scintilla',
    name: 'Scintilla',
    glyph: 'C', // C = Scintilla (C for "scintilla")
    element: 'fuoco',
    baseHp: 5,
    baseAtk: 6,
  },
  {
    id: 'fiume_quieto',
    name: 'Fiume Quieto',
    glyph: 'Q', // Q = Quieto
    element: 'acqua',
    baseHp: 16,
    baseAtk: 1,
  },
  {
    id: 'roccia_salda',
    name: 'Roccia Salda',
    glyph: 'R',
    element: 'terra',
    baseHp: 20,
    baseAtk: 0,
  },
  {
    id: 'lama_di_vento',
    name: 'Lama di Vento',
    glyph: 'L',
    element: 'aria',
    baseHp: 4,
    baseAtk: 7,
  },
];

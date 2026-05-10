/**
 * Spazi Luce — Type Definitions
 * JSDoc typedefs for game entities. No runtime code.
 */

/**
 * The main player character.
 *
 * @typedef {Object} Player
 * @property {number}    x          Current tile x-position on the map grid.
 * @property {number}    y          Current tile y-position on the map grid.
 * @property {import('./constants.js').DIRECTIONS[keyof import('./constants.js').DIRECTIONS]} direction
 *                                   Direction the player is currently facing.
 * @property {number}    hp         Current hit points.
 * @property {number}    maxHp      Maximum hit points.
 * @property {string[]}  tools      Tool IDs the player has collected.
 * @property {string[]}  ideas      Idea IDs currently equipped.
 * @property {Object[]}  inventory  General inventory items (non-tool, non-idea).
 * @property {string}    space      ID of the space the player is currently in.
 */

/**
 * A non-player enemy encountered in various spaces.
 *
 * @typedef {Object} Enemy
 * @property {number}  id      Unique enemy identifier.
 * @property {string}  name    Display name.
 * @property {string}  glyph   Single-character glyph for rendering.
 * @property {number}  hp      Current hit points.
 * @property {number}  maxHp   Maximum hit points.
 * @property {number}  atk     Attack power.
 * @property {number}  def     Defense / damage reduction.
 * @property {number}  speed   Movement speed in pixels per frame.
 * @property {string}  pattern Movement / behaviour pattern ID.
 * @property {string}  space   Space ID this enemy belongs to.
 */

/**
 * A tool that unlocks or interacts with a specific space.
 *
 * @typedef {Object} Tool
 * @property {string} id          Tool identifier (matches TOOLS enum key).
 * @property {string} name        Display name.
 * @property {string} glyph       Single-character glyph for rendering.
 * @property {string} description Flavour / hint text shown on pickup.
 */

/**
 * A collectible Idea companion with elemental affinity and combat stats.
 *
 * @typedef {Object} Idea
 * @property {string} id       Idea identifier.
 * @property {string} name     Display name.
 * @property {string} element  Elemental affinity (fuoco, acqua, terra, aria, luce, ombra, neutro).
 * @property {string} glyph    Single-character glyph for rendering.
 * @property {number} level    Current experience level (1 .. max).
 * @property {number} exp      Current experience points toward next level.
 * @property {number} maxExp   Experience points needed to reach next level.
 * @property {number} hp       Current (scaled) hit points.
 * @property {number} atk      Current (scaled) attack power.
 */

/**
 * The full serialisable game state for save / load.
 *
 * @typedef {Object} GameState
 * @property {Player}                    player    Player snapshot.
 * @property {Object[]}                  inventory Flat inventory list.
 * @property {Idea[]}                    ideas     All Idea companions collected so far.
 * @property {Object.<string, Object>}   spaces    Per-space progress keyed by space ID.
 * @property {boolean}                   [spaces[spaceId].completed]
 *                                               True if all objectives in this space are cleared.
 * @property {string[]}                  [spaces[spaceId].toolsFound]
 *                                               Tools discovered in this space.
 * @property {number}                    timestamp Unix ms timestamp of the last save.
 */

/**
 * A single line of dialogue in a conversation tree.
 *
 * @typedef {Object} DialogueLine
 * @property {string}   speaker          Name of the character speaking.
 * @property {string}   text             Dialogue text content.
 * @property {string[]} [choices]        Optional response choices shown to the player.
 */

/**
 * A position on the tile grid.
 *
 * @typedef {Object} TilePos
 * @property {number} x Column index (0-based).
 * @property {number} y Row index (0-based).
 */

/**
 * Spazi Luce — Camera System
 * ============================
 * Manages Phaser camera transitions, effects, and following behavior.
 * Provides scene transition (fade out → change scene → fade in),
 * camera shake for impacts, player following with bounds clamping,
 * and zoom/pan for cutscenes.
 *
 * Exposed as window.CameraManager — no module system (IIFE pattern).
 *
 * @file
 */

(function () {
  'use strict';

  // ── Constants ─────────────────────────────────────────────────────────────

  /** Default fade duration in milliseconds. */
  var FADE_DURATION = 500;

  /** Fade colour: QSci Nero #302d2e split into RGB components. */
  var FADE_R = 0x30;
  var FADE_G = 0x2d;
  var FADE_B = 0x2e;

  /** Default shake duration in milliseconds. */
  var SHAKE_DURATION = 200;

  /** Default shake intensity (fraction of viewport). */
  var SHAKE_INTENSITY = 0.01;

  /** Deadzone width for smooth camera centering (display pixels). */
  var DEADZONE_W = 60;

  /** Deadzone height for smooth camera centering (display pixels). */
  var DEADZONE_H = 45;

  /** Follow lerp (horizontal). 0.1 = gentle easing. */
  var FOLLOW_LERP_X = 0.1;

  /** Follow lerp (vertical). 0.1 = gentle easing. */
  var FOLLOW_LERP_Y = 0.1;

  /** Duration for pan/zoom tweens (ms). */
  var PAN_ZOOM_DURATION = 1000;

  /** Tween easing function for pan/zoom. */
  var PAN_ZOOM_EASE = 'Sine.easeInOut';

  /**
   * Mapping from SPACES value to Phaser scene key.
   * Used by checkPortal() to resolve which scene a portal leads to
   * when an explicit target is not provided.
   * @type {Object<string, string>}
   */
  var SCENE_MAP = {
    studio: 'HubScene',
    attrezzoteca: 'AttrezzotecaScene',
    fonte: 'FonteScene',
    trasformazione: 'TrasformazioneScene',
    orto: 'OrtoScene',
    pensatoio: 'PensatoioScene',
  };

  // ── Constructor ───────────────────────────────────────────────────────────

  /**
   * Create a new CameraManager bound to a Phaser scene.
   *
   * @param {Phaser.Scene} scene - The active Phaser scene.
   * @constructor
   */
  function CameraManager(scene) {
    this.scene = scene;
  }

  // ── Public API ────────────────────────────────────────────────────────────

  /**
   * Transition to another scene with a fade-out → scene start → fade-in.
   *
   * Fades to QSci Nero (#302d2e) over 500ms, then starts the target scene
   * via Phaser's scene manager. The target scene should call the static
   * helper `CameraManager.fadeInFromTransition(scene)` in its `create()`
   * when `data._fadeIn` is true to complete the visual transition.
   *
   * A portal sound (sfxDoor) is played at the start of the transition.
   *
   * @param {string} sceneKey - Phaser scene key to transition to.
   * @param {object} [data]   - Optional data passed to the target scene
   *                            (e.g. { entryPoint: { x, y } }).
   */
  CameraManager.prototype.transitionTo = function (sceneKey, data) {
    var camera = this.scene.cameras.main;

    // Play portal transition sound if the SoundManager is available
    if (typeof SoundManager !== 'undefined' && SoundManager.playSfx) {
      SoundManager.playSfx('sfxDoor');
    }

    // Attach a flag so the target scene knows to fade in
    data = data || {};
    data._fadeIn = true;

    camera.fadeOut(FADE_DURATION, FADE_R, FADE_G, FADE_B);

    camera.once('camerafadeoutcomplete', function () {
      this.scene.scene.start(sceneKey, data);
    }.bind(this));
  };

  /**
   * Trigger a camera shake effect.
   *
   * Typically used when the player takes damage, an explosion occurs,
   * or any impactful event happens in the game world.
   *
   * @param {number} [duration=200]  - Shake duration in milliseconds.
   * @param {number} [intensity=0.01] - Shake intensity as a fraction of
   *                                    the viewport size.
   */
  CameraManager.prototype.shake = function (duration, intensity) {
    duration  = (typeof duration === 'number')  ? duration  : SHAKE_DURATION;
    intensity = (typeof intensity === 'number') ? intensity : SHAKE_INTENSITY;
    this.scene.cameras.main.shake(duration, intensity);
  };

  /**
   * Make the camera follow the player sprite.
   *
   * Configures scroll bounds to the tilemap dimensions (pixel space),
   * applies a deadzone for smooth centering, and starts following
   * the player's Phaser sprite with gentle lerp easing.
   *
   * @param {object} player    - Player instance that exposes a `.sprite`
   *                             Phaser Game Object.
   * @param {number} mapWidth  - Tilemap width in native tiles.
   * @param {number} mapHeight - Tilemap height in native tiles.
   */
  CameraManager.prototype.followPlayer = function (player, mapWidth, mapHeight) {
    var camera = this.scene.cameras.main;

    // Compute pixel dimensions from tile count (native TILE_SIZE)
    var pixelW = (mapWidth  || 20) * TILE_SIZE;
    var pixelH = (mapHeight || 15) * TILE_SIZE;

    camera.setBounds(0, 0, pixelW, pixelH);

    // Deadzone prevents the camera from micro-adjusting on every frame
    camera.setDeadzone(DEADZONE_W, DEADZONE_H);

    // Start following the player sprite with lerp smoothing
    // true = round position to avoid sub-pixel rendering
    camera.startFollow(player.sprite, true, FOLLOW_LERP_X, FOLLOW_LERP_Y);
  };

  /**
   * Pan and zoom the camera to a specific point.
   *
   * Useful for cutscenes, dramatic reveals, or focusing the player's
   * attention on an interactive object.
   *
   * @param {number} x    - Target x-coordinate in world pixels.
   * @param {number} y    - Target y-coordinate in world pixels.
   * @param {number} zoom - Target zoom level (1.0 = normal, 2.0 = 2×).
   */
  CameraManager.prototype.zoomTo = function (x, y, zoom) {
    var camera = this.scene.cameras.main;

    camera.pan(x, y, PAN_ZOOM_DURATION, PAN_ZOOM_EASE);
    camera.zoomTo(zoom, PAN_ZOOM_DURATION, PAN_ZOOM_EASE);
  };

  /**
   * Check whether the player is currently standing on a PORTAL tile.
   *
   * If the player's grid position in the scene's tilemap corresponds to
   * a `TILE_TYPES.PORTAL` tile, a transition is automatically triggered
   * to either the provided `targetSceneKey` or a scene key derived from
   * `this.scene.spaceId` via the internal SCENE_MAP.
   *
   * Call this from a scene's `update()` loop to handle portal collision
   * detection.
   *
   * @param {object} player            - Player instance with `.x` and `.y`
   *                                     tile coordinates.
   * @param {string} [targetSceneKey]  - Explicit scene key override.
   * @param {object} [entryPoint]      - Spawn position { x, y } in tiles.
   * @returns {boolean} True if a portal transition was triggered.
   */
  CameraManager.prototype.checkPortal = function (player, targetSceneKey, entryPoint) {
    if (!player) return false;

    var map = this.scene.tileMap;
    if (!map) return false;

    var w = map.width || this.scene.mapWidth || 20;
    var idx = player.y * w + player.x;

    if (idx < 0 || idx >= map.length) return false;
    if (map[idx] !== TILE_TYPES.PORTAL) return false;

    // Resolve scene key: explicit override, or mapped from spaceId, or default
    var sceneKey = targetSceneKey;
    if (!sceneKey) {
      sceneKey = SCENE_MAP[this.scene.spaceId] || 'HubScene';
    }

    this.transitionTo(sceneKey, { entryPoint: entryPoint || null });
    return true;
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Static Helpers
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Trigger a fade-in on the given scene's camera.
   *
   * Scenes that were entered via `transitionTo()` should call this helper
   * in their `create()` method when `data._fadeIn` is truthy.
   *
   * @example
   * // In a scene's create(data):
   * if (data && data._fadeIn) {
   *   CameraManager.fadeInFromTransition(this);
   * }
   *
   * @param {Phaser.Scene} scene - The scene whose camera should fade in.
   */
  CameraManager.fadeInFromTransition = function (scene) {
    scene.cameras.main.fadeIn(FADE_DURATION, FADE_R, FADE_G, FADE_B);
  };

  /**
   * Resolve a space ID (value from the SPACES constant) to its
   * corresponding Phaser scene key.
   *
   * @param {string} spaceId - Space identifier (e.g. 'studio', 'attrezzoteca').
   * @returns {string} Corresponding Phaser scene key, defaults to 'HubScene'.
   */
  CameraManager.spaceToSceneKey = function (spaceId) {
    return SCENE_MAP[spaceId] || 'HubScene';
  };

  // ── Export ─────────────────────────────────────────────────────────────────

  window.CameraManager = CameraManager;

})();

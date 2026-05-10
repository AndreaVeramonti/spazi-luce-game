/**
 * Spazi Luce — Boot Scene
 * ========================
 * Initial loading scene. Loads fonts, initialises audio,
 * checks for existing save data, then transitions to HubScene.
 *
 * Exposed as window.BootScene — no module system (IIFE pattern).
 *
 * @file
 */

(function () {
  'use strict';

  /**
   * BootScene constructor.
   * Extends Phaser.Scene via prototypal inheritance (no ES6 class).
   *
   * @constructor
   * @extends Phaser.Scene
   */
  function BootScene() {
    Phaser.Scene.call(this, { key: 'Boot' });
  }

  BootScene.prototype = Object.create(Phaser.Scene.prototype);
  BootScene.prototype.constructor = BootScene;

  // ── Phaser Scene Lifecycle ─────────────────────────────────────────────────

  /**
   * Preload — kick off font loading as early as possible.
   * The actual await + timeout is handled in create() because Phaser's preload
   * is synchronous from the engine's perspective.
   *
   * @override
   */
  BootScene.prototype.preload = function () {
    loadFonts();
  };

  /**
   * Create — wait for fonts (with 10s timeout), initialise audio engine,
   * check for existing save data, then transition to HubScene.
   *
   * @override
   */
  BootScene.prototype.create = function () {
    var self = this;

    // Show loading screen immediately while fonts load
    var w = self.sys.game.config.width;
    self.add.text(w / 2, 200, 'Spazi Luce', {
      fontFamily: 'QSci',
      fontSize: '48px',
      color: '#302d2e'
    }).setOrigin(0.5);

    self.add.text(w / 2, 300, 'Caricamento...', {
      fontFamily: 'QSci',
      fontSize: '24px',
      color: '#66c1bf'
    }).setOrigin(0.5);

    var fontLoad = fontReady();
    var timeout  = new Promise(function (resolve) {
      setTimeout(resolve, 10000);
    });

    Promise.race([fontLoad, timeout]).then(function () {
      SoundManager.init();

      // Initialise game state — load from save or start new game
      var existingSave = SaveManager.getLatestSave();
      GameStateManager.init(!existingSave);

      self.scene.launch('HUDScene');
      self.scene.launch('PauseMenuScene');

      // Resume from the last visited space, or start at the hub
      var lastSpace = GameStateManager.getLastSpace();
      if (lastSpace && lastSpace !== 'studio') {
        self.scene.start(GameStateManager.getSceneKey(lastSpace), { _fadeIn: true });
      } else {
        self.scene.start('HubScene', { _fadeIn: true });
      }
    });
  };

  // ── Export ─────────────────────────────────────────────────────────────────

  window.BootScene = BootScene;

})();

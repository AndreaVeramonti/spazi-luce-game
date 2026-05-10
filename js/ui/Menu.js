/**
 * Spazi Luce — Pause Menu Scene
 * ==============================
 * Overlay pause menu accessible via ESC key.
 * Pauses all active game scenes while visible.
 * Options: RIPRENDI, SALVA, CARICA, CONTROLLI, BESTIARIO, ESCI.
 *
 * Exposed as window.PauseMenuScene — no module system (IIFE pattern).
 *
 * @file
 */

(function () {
  'use strict';

  // ═══════════════════════════════════════════════════════════════════════════
  //  Layout Constants
  // ═══════════════════════════════════════════════════════════════════════════

  var CX = 480;            // canvas center X (960 / 2)
  var CY = 360;            // canvas center Y (720 / 2)
  var PANEL_W = 300;
  var PANEL_H = 386;
  var PANEL_X = CX - PANEL_W / 2;
  var PANEL_Y = CY - PANEL_H / 2;
  var TITLE_Y = PANEL_Y + 40;
  var ITEM_START_Y = PANEL_Y + 76;
  var ITEM_GAP = 46;
  var NOTIFY_Y = CY + 110;

  // ── Depth Layers ──────────────────────────────────────────────────────────
  var DEPTH_BG = 200;
  var DEPTH_PANEL = 201;
  var DEPTH_TEXT = 202;

  // ═══════════════════════════════════════════════════════════════════════════
  //  Colors
  // ═══════════════════════════════════════════════════════════════════════════

  var C_NERO = 0x302d2e;
  var C_AZZURRO_INT = 0x66c1bf;
  var C_CREMA_INT = 0xf6f5ee;

  var C_AZZURRO = '#66c1bf';
  var C_CREMA = '#f6f5ee';
  var C_VERDE_CHIARO = '#cacc84';
  var C_ROSSO = '#e63323';

  // ═══════════════════════════════════════════════════════════════════════════
  //  Fonts
  // ═══════════════════════════════════════════════════════════════════════════

  var FONT_TITLE  = { fontFamily: 'QSci', fontSize: '20px', color: C_AZZURRO };
  var FONT_ITEM   = { fontFamily: 'QSci', fontSize: '14px', color: C_CREMA };
  var FONT_ESCI   = { fontFamily: 'QSci', fontSize: '14px', color: C_ROSSO };
  var FONT_SEL    = { fontFamily: 'QSci', fontSize: '14px', color: C_VERDE_CHIARO };
  var FONT_SEL_ESCI = { fontFamily: 'QSci', fontSize: '14px', color: C_ROSSO };
  var FONT_SM     = { fontFamily: 'QSci', fontSize: '12px', color: C_CREMA };
  var FONT_NOTIFY = { fontFamily: 'QSci', fontSize: '12px', color: C_VERDE_CHIARO };
  var FONT_CONFIRM = { fontFamily: 'QSci', fontSize: '12px', color: C_AZZURRO };
  var FONT_CONTROL = { fontFamily: 'QSci', fontSize: '12px', color: C_CREMA };
  var FONT_BACK   = { fontFamily: 'QSci', fontSize: '11px', color: C_VERDE_CHIARO };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Menu Data
  // ═══════════════════════════════════════════════════════════════════════════

  var MENU_ITEMS = ['RIPRENDI', 'SALVA', 'CARICA', 'CONTROLLI', 'BESTIARIO', 'ESCI'];
  var ESCI_INDEX = 5;

  var CONTROLS_LINES = [
    'FRECCE \u2014 Muoversi',
    'X \u2014 Piazzare bomba',
    'E \u2014 Interagire / Parlare',
    'I \u2014 Inventario',
    'ESC \u2014 Pausa'
  ];

  // ═══════════════════════════════════════════════════════════════════════════
  //  Game Scenes
  // ═══════════════════════════════════════════════════════════════════════════

  /** Scenes to pause/resume while the menu is open. */
  var GAME_SCENES = [
    'HubScene', 'AttrezzotecaScene', 'OrtoScene',
    'FonteScene', 'TrasformazioneScene', 'PensatoioScene'
  ];

  // ═══════════════════════════════════════════════════════════════════════════
  //  Constructor
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * PauseMenuScene constructor — a parallel Phaser Scene for the pause overlay.
   * @constructor
   * @extends Phaser.Scene
   */
  function PauseMenuScene() {
    Phaser.Scene.call(this, { key: 'PauseMenuScene' });
  }

  PauseMenuScene.prototype = Object.create(Phaser.Scene.prototype);
  PauseMenuScene.prototype.constructor = PauseMenuScene;

  // ═══════════════════════════════════════════════════════════════════════════
  //  create — initialise state and input handlers
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Phaser lifecycle hook — called once when the scene is launched.
   * Sets up the overlay background and keyboard listener.
   * @override
   */
  PauseMenuScene.prototype.create = function () {
    // ── State ───────────────────────────────────────────────────────────────
    this._visible = false;
    this._selectedIndex = 0;
    this._controlsScreen = false;
    this._confirmMode = false;
    this._notification = null;

    // ── Overlay background ──────────────────────────────────────────────────
    // Created once, toggled via setVisible.
    this.bgGfx = this.add.graphics().setDepth(DEPTH_BG).setVisible(false);

    // ── Keyboard listener ───────────────────────────────────────────────────
    var self = this;
    this.input.keyboard.on('keydown', function (event) {
      self._onKeyDown(event);
    });

    this.scene.bringToTop('PauseMenuScene');
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Input Handler
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Central key-down handler — routes input based on current menu state.
   * @private
   * @param {object} event - Phaser/raw keyboard event.
   */
  PauseMenuScene.prototype._onKeyDown = function (event) {
    var keyCode = event.keyCode;
    var key = event.key;

    // ── ESC always toggles pause ────────────────────────────────────────────
    if (keyCode === Phaser.Input.Keyboard.KeyCodes.ESC) {
      this._togglePause();
      return;
    }

    // Menu must be visible for further input
    if (!this._visible) return;

    // ── Controls screen: any key returns to main menu ───────────────────────
    if (this._controlsScreen) {
      this._controlsScreen = false;
      this._drawMenu();
      return;
    }

    // ── Bestiary screen: any key returns to main menu ────────────────────────
    if (this._bestiaryScreen) {
      this._bestiaryScreen = false;
      this._drawMenu();
      return;
    }

    // ── Confirmation dialog ─────────────────────────────────────────────────
    if (this._confirmMode) {
      if (key === 's' || key === 'S') {
        this._executeConfirm();
      } else if (key === 'n' || key === 'N') {
        this._cancelConfirm();
      }
      return;
    }

    // ── Main menu navigation ────────────────────────────────────────────────
    switch (keyCode) {
      case Phaser.Input.Keyboard.KeyCodes.UP:
        this._selectedIndex = (this._selectedIndex - 1 + MENU_ITEMS.length) % MENU_ITEMS.length;
        this._drawMenu();
        break;

      case Phaser.Input.Keyboard.KeyCodes.DOWN:
        this._selectedIndex = (this._selectedIndex + 1) % MENU_ITEMS.length;
        this._drawMenu();
        break;

      case Phaser.Input.Keyboard.KeyCodes.ENTER:
      case Phaser.Input.Keyboard.KeyCodes.SPACE:
        this._selectItem(this._selectedIndex);
        break;
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Toggle Pause
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Toggle the pause menu on or off.
   * @private
   */
  PauseMenuScene.prototype._togglePause = function () {
    if (this._visible) {
      this._hide();
    } else {
      this._show();
    }
  };

  /**
   * Show the pause menu — pause all game scenes and draw the overlay.
   * @private
   */
  PauseMenuScene.prototype._show = function () {
    this._visible = true;
    this._selectedIndex = 0;
    this._controlsScreen = false;
    this._bestiaryScreen = false;
    this._confirmMode = false;
    this._notification = null;

    // Pause all active game scenes
    for (var i = 0; i < GAME_SCENES.length; i++) {
      if (this.scene.isActive(GAME_SCENES[i])) {
        this.scene.pause(GAME_SCENES[i]);
      }
    }

    this.scene.bringToTop('PauseMenuScene');
    this.bgGfx.setVisible(true);
    this._drawMenu();
  };

  /**
   * Hide the pause menu — resume all game scenes and clear the overlay.
   * @private
   */
  PauseMenuScene.prototype._hide = function () {
    this._visible = false;

    // Resume all paused game scenes
    for (var i = 0; i < GAME_SCENES.length; i++) {
      if (this.scene.isPaused(GAME_SCENES[i])) {
        this.scene.resume(GAME_SCENES[i]);
      }
    }

    this.bgGfx.setVisible(false);
    this._destroyPanel();
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Drawing — Main Menu
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Draw the full main menu panel with title and selectable items.
   * @private
   */
  PauseMenuScene.prototype._drawMenu = function () {
    this._destroyPanel();
    var self = this;

    // ── Panel container ─────────────────────────────────────────────────────
    this._panelContainer = this.add.container(0, 0).setDepth(DEPTH_TEXT);

    // ── Panel background ────────────────────────────────────────────────────
    var panelBg = this.add.graphics();
    panelBg.fillStyle(C_CREMA_INT, 1);
    panelBg.fillRect(PANEL_X, PANEL_Y, PANEL_W, PANEL_H);
    panelBg.lineStyle(2, C_AZZURRO_INT, 1);
    panelBg.strokeRect(PANEL_X, PANEL_Y, PANEL_W, PANEL_H);
    this._panelContainer.add(panelBg);

    // ── Title ───────────────────────────────────────────────────────────────
    var title = this.add.text(CX, TITLE_Y, 'MENU PAUSA', FONT_TITLE)
      .setOrigin(0.5, 0.5);
    this._panelContainer.add(title);

    // ── Menu items ──────────────────────────────────────────────────────────
    for (var i = 0; i < MENU_ITEMS.length; i++) {
      var y = ITEM_START_Y + i * ITEM_GAP;
      var label = MENU_ITEMS[i];
      var isSelected = (i === self._selectedIndex);
      var isEsci = (i === ESCI_INDEX);

      // Determine font and prefix
      var font;
      var prefix;

      if (isSelected && isEsci) {
        font = FONT_SEL_ESCI;
        prefix = '\u25B6 ';  // ▶
      } else if (isSelected) {
        font = FONT_SEL;
        prefix = '\u25B6 ';
      } else if (isEsci) {
        font = FONT_ESCI;
        prefix = '  ';
      } else {
        font = FONT_ITEM;
        prefix = '  ';
      }

      var item = this.add.text(CX, y, prefix + label, font)
        .setOrigin(0.5, 0.5);
      this._panelContainer.add(item);
    }

    // ── Controls hint ───────────────────────────────────────────────────────
    var hint = this.add.text(CX, PANEL_Y + PANEL_H - 18,
      'FRECCE: naviga  INVIO: conferma  ESC: chiudi', FONT_BACK)
      .setOrigin(0.5, 0.5);
    this._panelContainer.add(hint);
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Drawing — Controls Screen
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Draw the controls reference screen inside the panel.
   * @private
   */
  PauseMenuScene.prototype._drawControls = function () {
    this._destroyPanel();

    this._panelContainer = this.add.container(0, 0).setDepth(DEPTH_TEXT);

    // ── Panel background ────────────────────────────────────────────────────
    var panelBg = this.add.graphics();
    panelBg.fillStyle(C_CREMA_INT, 1);
    panelBg.fillRect(PANEL_X, PANEL_Y, PANEL_W, PANEL_H);
    panelBg.lineStyle(2, C_AZZURRO_INT, 1);
    panelBg.strokeRect(PANEL_X, PANEL_Y, PANEL_W, PANEL_H);
    this._panelContainer.add(panelBg);

    // ── Title ───────────────────────────────────────────────────────────────
    var title = this.add.text(CX, TITLE_Y, 'CONTROLLI', FONT_TITLE)
      .setOrigin(0.5, 0.5);
    this._panelContainer.add(title);

    // ── Control lines ───────────────────────────────────────────────────────
    for (var i = 0; i < CONTROLS_LINES.length; i++) {
      var y = ITEM_START_Y + 10 + i * 34;
      var line = this.add.text(CX, y, CONTROLS_LINES[i], FONT_CONTROL)
        .setOrigin(0.5, 0.5);
      this._panelContainer.add(line);
    }

    // ── Back hint ───────────────────────────────────────────────────────────
    var hint = this.add.text(CX, PANEL_Y + PANEL_H - 18,
      'Premi un tasto per tornare indietro', FONT_BACK)
      .setOrigin(0.5, 0.5);
    this._panelContainer.add(hint);
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Drawing — Bestiary Screen
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Draw the bestiary screen showing encountered enemies.
   * Unencountered enemies show as "???" with a silhouette.
   * @private
   */
  PauseMenuScene.prototype._drawBestiary = function () {
    this._destroyPanel();

    this._panelContainer = this.add.container(0, 0).setDepth(DEPTH_TEXT);

    // ── Panel background ────────────────────────────────────────────────────
    var panelBg = this.add.graphics();
    panelBg.fillStyle(C_CREMA_INT, 1);
    panelBg.fillRect(PANEL_X, PANEL_Y, PANEL_W, PANEL_H);
    panelBg.lineStyle(2, C_AZZURRO_INT, 1);
    panelBg.strokeRect(PANEL_X, PANEL_Y, PANEL_W, PANEL_H);
    this._panelContainer.add(panelBg);

    // ── Title ───────────────────────────────────────────────────────────────
    var title = this.add.text(CX, TITLE_Y, 'BESTIARIO', FONT_TITLE)
      .setOrigin(0.5, 0.5);
    this._panelContainer.add(title);

    // ── Enemy entries ───────────────────────────────────────────────────────
    var encountered = [];
    try {
      if (typeof GameStateManager !== 'undefined' &&
          typeof GameStateManager.getEncounteredEnemies === 'function') {
        encountered = GameStateManager.getEncounteredEnemies();
      }
    } catch (e) { /* ignore */ }

    var defs = [];
    try {
      if (typeof EnemyTypes !== 'undefined' &&
          typeof EnemyTypes.getAllDefs === 'function') {
        var allDefs = EnemyTypes.getAllDefs();
        var keys = EnemyTypes.getEnemyTypes();
        for (var di = 0; di < keys.length; di++) {
          defs.push({ key: keys[di], def: allDefs[keys[di]] });
        }
      }
    } catch (e) { /* ignore */ }

    // If EnemyTypes not available, show static entries
    if (defs.length === 0) {
      defs = [
        { key: 'base',      def: { glyph: 'B', name: 'Parassita Base', hp: 5, atk: 2, description: 'Un parassita lento ma persistente.' } },
        { key: 'veloce',    def: { glyph: 'V', name: 'Parassita Veloce', hp: 3, atk: 3, description: 'Schivare i suoi attacchi è difficile.' } },
        { key: 'corazzato', def: { glyph: 'C', name: 'Parassita Corazzato', hp: 10, atk: 5, description: 'La sua corazza respinge ogni colpo.' } },
        { key: 'volante',   def: { glyph: 'F', name: 'Parassita Volante', hp: 4, atk: 2, description: 'Attraversa i muri come un\'ombra.' } },
      ];
    }

    var entryStartY = TITLE_Y + 32;
    var entryGap = 72;

    for (var i = 0; i < defs.length; i++) {
      var entry = defs[i];
      var ey = entryStartY + i * entryGap;
      var isEncountered = encountered.indexOf(entry.key) !== -1;

      // Glyph
      var glyphStr = isEncountered ? entry.def.glyph : '?';
      var glyphColor = isEncountered ? C_AZZURRO : '#666666';
      var glyphFont = { fontFamily: 'QSciIcon', fontSize: '24px', color: glyphColor };
      var glyph = this.add.text(PANEL_X + 24, ey, glyphStr, glyphFont)
        .setOrigin(0.5, 0.5);
      this._panelContainer.add(glyph);

      // Name
      var nameStr = isEncountered ? entry.def.name : '???';
      var nameColor = isEncountered ? C_NERO : '#999999';
      var nameFont = { fontFamily: 'QSci', fontSize: '12px', color: nameColor.toString(16) };
      // Convert to hex string for Phaser text color
      var nameHex = '#' + nameColor.toString(16).padStart(6, '0');
      nameFont.color = nameHex;
      var nameText = this.add.text(PANEL_X + 50, ey - 10, nameStr, nameFont)
        .setOrigin(0, 0.5);
      this._panelContainer.add(nameText);

      // Stats line
      if (isEncountered) {
        var statsStr = 'HP: ' + entry.def.hp + '  ATK: ' + entry.def.atk;
        var statsFont = { fontFamily: 'QSci', fontSize: '10px', color: '#666666' };
        var statsText = this.add.text(PANEL_X + 50, ey + 8, statsStr, statsFont)
          .setOrigin(0, 0.5);
        this._panelContainer.add(statsText);

        // Description
        var descFont = { fontFamily: 'QSci', fontSize: '10px', color: '#999999' };
        var descText = this.add.text(PANEL_X + 50, ey + 22, entry.def.description, descFont)
          .setOrigin(0, 0.5);
        this._panelContainer.add(descText);
      } else {
        var hiddenFont = { fontFamily: 'QSci', fontSize: '10px', color: '#666666' };
        var hiddenText = this.add.text(PANEL_X + 50, ey + 8, 'Non ancora incontrato', hiddenFont)
          .setOrigin(0, 0.5);
        this._panelContainer.add(hiddenText);
      }

      // Separator line
      if (i < defs.length - 1) {
        var sep = this.add.graphics();
        sep.lineStyle(1, 0xcccccc, 0.5);
        sep.lineBetween(PANEL_X + 20, ey + 32, PANEL_X + PANEL_W - 20, ey + 32);
        this._panelContainer.add(sep);
      }
    }

    // ── Back hint ───────────────────────────────────────────────────────────
    var hint = this.add.text(CX, PANEL_Y + PANEL_H - 18,
      'Premi un tasto per tornare indietro', FONT_BACK)
      .setOrigin(0.5, 0.5);
    this._panelContainer.add(hint);
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Drawing — Confirmation Dialog
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Draw a yes/no confirmation dialog for the load action.
   * @private
   * @param {string} message - Confirmation message to display.
   */
  PauseMenuScene.prototype._drawConfirm = function (message) {
    this._destroyPanel();

    this._panelContainer = this.add.container(0, 0).setDepth(DEPTH_TEXT);

    // ── Panel background ────────────────────────────────────────────────────
    var panelBg = this.add.graphics();
    panelBg.fillStyle(C_CREMA_INT, 1);
    panelBg.fillRect(PANEL_X, PANEL_Y, PANEL_W, PANEL_H);
    panelBg.lineStyle(2, C_AZZURRO_INT, 1);
    panelBg.strokeRect(PANEL_X, PANEL_Y, PANEL_W, PANEL_H);
    this._panelContainer.add(panelBg);

    // ── Confirm message ─────────────────────────────────────────────────────
    var msg = this.add.text(CX, CY - 20, message, FONT_CONFIRM)
      .setOrigin(0.5, 0.5);
    this._panelContainer.add(msg);

    // ── Options ─────────────────────────────────────────────────────────────
    var opts = this.add.text(CX, CY + 20, '(S) Si  /  (N) No', FONT_CONFIRM)
      .setOrigin(0.5, 0.5);
    this._panelContainer.add(opts);
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Drawing — Notification
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Show a temporary notification text below the panel.
   * @private
   * @param {string} text - Notification message to display.
   */
  PauseMenuScene.prototype._showNotification = function (text) {
    this._notification = this.add.text(CX, NOTIFY_Y, text, FONT_NOTIFY)
      .setOrigin(0.5, 0.5)
      .setDepth(DEPTH_TEXT + 1);

    var self = this;
    this.time.delayedCall(2000, function () {
      if (self._notification) {
        self._notification.destroy();
        self._notification = null;
      }
    });
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Panel Cleanup
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Destroy the current panel container and any notification text.
   * @private
   */
  PauseMenuScene.prototype._destroyPanel = function () {
    if (this._panelContainer) {
      this._panelContainer.destroy();
      this._panelContainer = null;
    }
    if (this._notification) {
      this._notification.destroy();
      this._notification = null;
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Menu Item Selection
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Execute the action for the selected menu item.
   * @private
   * @param {number} index - Index in MENU_ITEMS.
   */
  PauseMenuScene.prototype._selectItem = function (index) {
    switch (index) {
      case 0: // RIPRENDI
        this._hide();
        break;

      case 1: // SALVA
        this._saveGame();
        break;

      case 2: // CARICA
        this._confirmMode = true;
        this._drawConfirm('Caricare il salvataggio?');
        break;

      case 3: // CONTROLLI
        this._controlsScreen = true;
        this._drawControls();
        break;

      case 4: // BESTIARIO
        this._bestiaryScreen = true;
        this._drawBestiary();
        break;

      case 5: // ESCI
        this._esci();
        break;
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Actions — SALVA
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Save the current game state via SaveManager.
   * @private
   */
  PauseMenuScene.prototype._saveGame = function () {
    if (typeof SaveManager === 'undefined' || typeof GameStateManager === 'undefined') {
      this._showNotification('Salvataggio non disponibile');
      return;
    }

    var state = GameStateManager.getState();
    if (!state) {
      this._showNotification('Nessun dato da salvare');
      return;
    }

    var ok = SaveManager.autoSave(state);
    if (ok) {
      this._showNotification('Gioco salvato!');
      try {
        EventBus.emit('game:saved', { slot: 0 });
      } catch (e) {
        // EventBus optional
      }
    } else {
      this._showNotification('Errore durante il salvataggio');
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Actions — CARICA (confirmed)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Execute the confirmed load action.
   * @private
   */
  PauseMenuScene.prototype._executeConfirm = function () {
    this._confirmMode = false;

    if (typeof SaveManager === 'undefined' || typeof GameStateManager === 'undefined') {
      this._showNotification('Caricamento non disponibile');
      this._drawMenu();
      return;
    }

    var save = SaveManager.getLatestSave();
    if (!save) {
      this._drawMenu();
      this._showNotification('Nessun salvataggio trovato');
      return;
    }

    // Resume paused scenes so they can be cleanly stopped
    for (var i = 0; i < GAME_SCENES.length; i++) {
      if (this.scene.isPaused(GAME_SCENES[i])) {
        this.scene.resume(GAME_SCENES[i]);
      }
    }

    // Stop all game scenes
    for (var j = 0; j < GAME_SCENES.length; j++) {
      if (this.scene.isActive(GAME_SCENES[j]) ||
          this.scene.isPaused(GAME_SCENES[j])) {
        this.scene.stop(GAME_SCENES[j]);
      }
    }

    // Reinitialize GameState from save
    GameStateManager.init(false);

    try {
      EventBus.emit('game:loaded', { slot: 0 });
    } catch (e) {
      // EventBus optional
    }

    // Hide overlay and go to BootScene to restart fresh
    this._visible = false;
    this.bgGfx.setVisible(false);
    this._destroyPanel();

    this.scene.start('BootScene');
  };

  /**
   * Cancel the confirmation dialog and return to the menu.
   * @private
   */
  PauseMenuScene.prototype._cancelConfirm = function () {
    this._confirmMode = false;
    this._drawMenu();
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Actions — ESCI
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Exit to the title / boot screen.
   * Stops all game scenes and restarts BootScene.
   * @private
   */
  PauseMenuScene.prototype._esci = function () {
    // Resume paused scenes so they can be stopped properly
    for (var i = 0; i < GAME_SCENES.length; i++) {
      if (this.scene.isPaused(GAME_SCENES[i])) {
        this.scene.resume(GAME_SCENES[i]);
      }
    }

    // Stop all game scenes
    for (var j = 0; j < GAME_SCENES.length; j++) {
      if (this.scene.isActive(GAME_SCENES[j])) {
        this.scene.stop(GAME_SCENES[j]);
      }
    }

    // Stop HUD
    if (this.scene.isActive('HUDScene')) {
      this.scene.stop('HUDScene');
    }

    // Hide menu clean-up
    this._visible = false;
    this.bgGfx.setVisible(false);
    this._destroyPanel();

    // Start BootScene (stops this scene automatically)
    this.scene.start('BootScene');
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  Export
  // ═══════════════════════════════════════════════════════════════════════════

  window.PauseMenuScene = PauseMenuScene;

})();

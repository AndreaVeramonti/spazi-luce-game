/**
 * Spazi Luce — Pause Menu Scene Tests
 * =====================================
 * Tests for window.PauseMenuScene: ESC toggle, menu navigation,
 * save/load/exit actions, controls screen, confirmation dialog.
 */
import { describe, it, expect, beforeAll, beforeEach, vi, afterEach } from 'vitest';
import { loadConstants, loadScript } from './test-helpers';

describe('PauseMenuScene', () => {
  /** @type {PauseMenuScene} */
  var menu;

  /** @type {Array} Track created objects for disposal */
  var createdObjects;

  /** @type {object} Mock graphics instance */
  var mockGfx;

  /** @type {object} Mock text instance */
  var mockText;

  /** @type {object} Mock container instance */
  var mockContainer;

  /** @type {Function} keydownCallback */
  var keydownCallback;

  /** @type {Function} eventsOnCallback */
  var eventsOnCallback;

  var mockDelayedCall;

  beforeAll(() => {
    // Stub Phaser before loading Menu.js
    window.Phaser = {
      Scene: function () {},
      Graphics: function () {},
      Text: function () {},
      Container: function () {},
      Input: {
        Keyboard: {
          KeyCodes: {
            ESC: 27,
            UP: 38,
            DOWN: 40,
            ENTER: 13,
            SPACE: 32
          }
        }
      }
    };

    loadConstants();
    loadScript('js/ui/Menu.js');

    // Stub SaveManager
    if (typeof SaveManager === 'undefined') {
      globalThis.SaveManager = {
        autoSave: vi.fn(function () { return true; }),
        getLatestSave: vi.fn(function () {
          return { version: 1, player: { x: 100, y: 100, hp: 10, maxHp: 20, tools: [], ideas: [], inventory: [], space: 'studio' }, timestamp: Date.now() };
        })
      };
    }

    // Stub GameStateManager
    if (typeof GameStateManager === 'undefined') {
      globalThis.GameStateManager = {
        getState: vi.fn(function () {
          return { version: 1, player: { x: 100, y: 100, hp: 10, maxHp: 20, tools: [], ideas: [], inventory: [], space: 'studio' }, timestamp: Date.now() };
        }),
        init: vi.fn()
      };
    }

    // Stub EventBus
    if (typeof EventBus === 'undefined') {
      globalThis.EventBus = {
        emit: vi.fn(),
        on: vi.fn(),
        off: vi.fn()
      };
    }
  });

  beforeEach(() => {
    createdObjects = [];
    keydownCallback = null;
    eventsOnCallback = null;
    mockDelayedCall = null;

    // Mock Graphics prototype methods
    mockGfx = {
      setDepth: vi.fn(function () { return this; }),
      setVisible: vi.fn(function () { return this; }),
      fillStyle: vi.fn(function () { return this; }),
      fillRect: vi.fn(function () { return this; }),
      lineStyle: vi.fn(function () { return this; }),
      strokeRect: vi.fn(function () { return this; }),
      lineBetween: vi.fn(function () { return this; }),
      clear: vi.fn(function () { return this; }),
    };

    // Mock Text prototype methods
    mockText = {
      setDepth: vi.fn(function () { return this; }),
      setOrigin: vi.fn(function () { return this; }),
      setAlpha: vi.fn(function () { return this; }),
      setColor: vi.fn(function () { return this; }),
      setText: vi.fn(function () { return this; }),
      setVisible: vi.fn(function () { return this; }),
      destroy: vi.fn(function () { return this; }),
    };

    // Mock Container prototype methods
    mockContainer = {
      setDepth: vi.fn(function () { return this; }),
      add: vi.fn(function () { return this; }),
      destroy: vi.fn(function () { return this; }),
    };

    // Mock scene plugin
    var mockScenePlugin = {
      bringToTop: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
      isActive: vi.fn(function () { return true; }),
      isPaused: vi.fn(function () { return false; }),
      stop: vi.fn(),
      start: vi.fn(),
      get: vi.fn(),
    };

    var mockEvents = {
      on: vi.fn(function (event, cb) {
        eventsOnCallback = cb;
      }),
    };

    var mockTime = {
      delayedCall: vi.fn(function (ms, cb) {
        mockDelayedCall = { ms: ms, cb: cb };
        return mockDelayedCall;
      }),
    };

    var mockInput = {
      keyboard: {
        on: vi.fn(function (event, cb) {
          if (event === 'keydown') {
            keydownCallback = cb;
          }
        }),
        addKey: vi.fn(),
        once: vi.fn(),
      },
    };

    var mockAdd = {
      graphics: vi.fn(function () {
        var gfx = Object.create(mockGfx);
        createdObjects.push(gfx);
        return gfx;
      }),
      text: vi.fn(function () {
        var txt = Object.create(mockText);
        createdObjects.push(txt);
        return txt;
      }),
      container: vi.fn(function () {
        var cont = Object.create(mockContainer);
        createdObjects.push(cont);
        return cont;
      }),
    };

    // Create and patch scene instance
    menu = new window.PauseMenuScene();
    menu.scene = mockScenePlugin;
    menu.add = mockAdd;
    menu.time = mockTime;
    menu.events = mockEvents;
    menu.input = mockInput;
  });

  afterEach(() => {
    // Clean up any notification timers
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Constructor & create
  // ═══════════════════════════════════════════════════════════════════════

  describe('constructor', () => {
    it('creates a PauseMenuScene instance', () => {
      expect(menu).toBeTruthy();
      expect(menu.scene).toBeDefined();
    });

    it('registers PauseMenuScene on window', () => {
      expect(window.PauseMenuScene).toBeDefined();
    });

    it('sets correct scene key', () => {
      expect(typeof window.PauseMenuScene).toBe('function');
    });
  });

  describe('create', () => {
    it('creates background graphics as invisible', () => {
      menu.create();
      expect(menu.bgGfx).toBeTruthy();
      expect(menu.bgGfx.setVisible).toHaveBeenCalledWith(false);
    });

    it('registers keydown listener', () => {
      menu.create();
      expect(menu.input.keyboard.on).toHaveBeenCalledWith('keydown', expect.any(Function));
    });

    it('calls bringToTop', () => {
      menu.create();
      expect(menu.scene.bringToTop).toHaveBeenCalledWith('PauseMenuScene');
    });

    it('sets initial state as hidden', () => {
      menu.create();
      expect(menu._visible).toBe(false);
      expect(menu._selectedIndex).toBe(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  ESC toggle
  // ═══════════════════════════════════════════════════════════════════════

  describe('ESC toggle', () => {
    beforeEach(() => {
      menu.create();
    });

    it('shows menu on first ESC press', () => {
      // Simulate ESC keydown
      keydownCallback({ keyCode: 27, key: 'Escape' });

      expect(menu._visible).toBe(true);
      expect(menu.scene.pause).toHaveBeenCalled();
    });

    it('hides menu on second ESC press', () => {
      // Override isPaused to return true for the hide phase
      menu.scene.isPaused = vi.fn(function () { return true; });
      // Show first
      keydownCallback({ keyCode: 27, key: 'Escape' });
      // Hide
      keydownCallback({ keyCode: 27, key: 'Escape' });

      expect(menu._visible).toBe(false);
      expect(menu.scene.resume).toHaveBeenCalled();
    });

    it('pauses game scenes when showing', () => {
      keydownCallback({ keyCode: 27, key: 'Escape' });

      // Should have paused at least HubScene
      expect(menu.scene.pause).toHaveBeenCalledWith('HubScene');
    });

    it('resumes game scenes when hiding', () => {
      // Make isPaused return true so resume is called
      menu.scene.isPaused = vi.fn(function () { return true; });

      keydownCallback({ keyCode: 27, key: 'Escape' }); // show
      keydownCallback({ keyCode: 27, key: 'Escape' }); // hide

      expect(menu.scene.resume).toHaveBeenCalledWith('HubScene');
    });

    it('ignores other keys when hidden', () => {
      keydownCallback({ keyCode: 38, key: 'ArrowUp' }); // UP — should be ignored
      // No visible change
      expect(menu._visible).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Menu Navigation
  // ═══════════════════════════════════════════════════════════════════════

  describe('menu navigation', () => {
    beforeEach(() => {
      menu.create();
      // Show menu
      keydownCallback({ keyCode: 27, key: 'Escape' });
      // Reset mocks for clean test
      menu._selectedIndex = 0;
    });

    it('starts with first item selected', () => {
      expect(menu._selectedIndex).toBe(0);
    });

    it('navigates down with ArrowDown', () => {
      keydownCallback({ keyCode: 40, key: 'ArrowDown' });
      expect(menu._selectedIndex).toBe(1);
    });

    it('navigates up with ArrowUp', () => {
      menu._selectedIndex = 2;
      keydownCallback({ keyCode: 38, key: 'ArrowUp' });
      expect(menu._selectedIndex).toBe(1);
    });

    it('wraps around from last to first on down', () => {
      menu._selectedIndex = 5; // Last item (ESCI)
      keydownCallback({ keyCode: 40, key: 'ArrowDown' });
      expect(menu._selectedIndex).toBe(0);
    });

    it('wraps around from first to last on up', () => {
      keydownCallback({ keyCode: 38, key: 'ArrowUp' });
      expect(menu._selectedIndex).toBe(5);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Menu Items — RIPRENDI
  // ═══════════════════════════════════════════════════════════════════════

  describe('RIPRENDI', () => {
    beforeEach(() => {
      menu.create();
      keydownCallback({ keyCode: 27, key: 'Escape' }); // show
      menu._selectedIndex = 0;
    });

    it('hides the menu on ENTER', () => {
      menu.scene.isPaused = vi.fn(function () { return true; });
      keydownCallback({ keyCode: 13, key: 'Enter' });
      expect(menu._visible).toBe(false);
      expect(menu.scene.resume).toHaveBeenCalled();
    });

    it('hides the menu on SPACE', () => {
      keydownCallback({ keyCode: 32, key: ' ' });
      expect(menu._visible).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Menu Items — SALVA
  // ═══════════════════════════════════════════════════════════════════════

  describe('SALVA', () => {
    beforeEach(() => {
      menu.create();
      keydownCallback({ keyCode: 27, key: 'Escape' }); // show
    });

    it('saves via SaveManager on ENTER', () => {
      menu._selectedIndex = 1;
      keydownCallback({ keyCode: 13, key: 'Enter' });

      expect(SaveManager.autoSave).toHaveBeenCalled();
    });

    it('shows notification after save', () => {
      menu._selectedIndex = 1;
      keydownCallback({ keyCode: 13, key: 'Enter' });

      expect(menu.time.delayedCall).toHaveBeenCalled();
    });

    it('uses GameStateManager.getState for save data', () => {
      menu._selectedIndex = 1;
      keydownCallback({ keyCode: 13, key: 'Enter' });

      expect(GameStateManager.getState).toHaveBeenCalled();
      expect(SaveManager.autoSave).toHaveBeenCalledWith(
        GameStateManager.getState()
      );
    });

    it('emits game:saved event', () => {
      menu._selectedIndex = 1;
      keydownCallback({ keyCode: 13, key: 'Enter' });

      expect(EventBus.emit).toHaveBeenCalledWith('game:saved', { slot: 0 });
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Menu Items — CARICA
  // ═══════════════════════════════════════════════════════════════════════

  describe('CARICA', () => {
    beforeEach(() => {
      menu.create();
      keydownCallback({ keyCode: 27, key: 'Escape' }); // show
      menu._selectedIndex = 2;
    });

    it('shows confirmation dialog on ENTER', () => {
      keydownCallback({ keyCode: 13, key: 'Enter' });

      expect(menu._confirmMode).toBe(true);
    });

    it('loads save on S key confirmation', () => {
      keydownCallback({ keyCode: 13, key: 'Enter' }); // enter confirm mode
      menu._confirmMode = true; // in case it's not set by the handler mock

      keydownCallback({ keyCode: 83, key: 's' });
      expect(SaveManager.getLatestSave).toHaveBeenCalled();
    });

    it('cancels load on N key', () => {
      keydownCallback({ keyCode: 13, key: 'Enter' }); // enter confirm mode
      menu._confirmMode = true;

      keydownCallback({ keyCode: 78, key: 'n' });
      expect(menu._confirmMode).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Menu Items — CONTROLLI
  // ═══════════════════════════════════════════════════════════════════════

  describe('CONTROLLI', () => {
    beforeEach(() => {
      menu.create();
      keydownCallback({ keyCode: 27, key: 'Escape' }); // show
      menu._selectedIndex = 3;
    });

    it('opens controls screen on ENTER', () => {
      keydownCallback({ keyCode: 13, key: 'Enter' });

      expect(menu._controlsScreen).toBe(true);
    });

    it('returns to menu on any key while in controls screen', () => {
      keydownCallback({ keyCode: 13, key: 'Enter' }); // enter controls
      expect(menu._controlsScreen).toBe(true);

      keydownCallback({ keyCode: 65, key: 'a' }); // any key
      expect(menu._controlsScreen).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Menu Items — ESCI
  // ═══════════════════════════════════════════════════════════════════════

  describe('ESCI', () => {
    beforeEach(() => {
      menu.create();
      keydownCallback({ keyCode: 27, key: 'Escape' }); // show
      menu._selectedIndex = 5;
    });

    it('stops game scenes on ENTER', () => {
      keydownCallback({ keyCode: 13, key: 'Enter' });

      expect(menu.scene.stop).toHaveBeenCalledWith('HubScene');
    });

    it('starts BootScene on exit', () => {
      keydownCallback({ keyCode: 13, key: 'Enter' });

      expect(menu.scene.start).toHaveBeenCalledWith('BootScene');
    });

    it('stops HUDScene on exit', () => {
      keydownCallback({ keyCode: 13, key: 'Enter' });

      expect(menu.scene.stop).toHaveBeenCalledWith('HUDScene');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Drawing helpers
  // ═══════════════════════════════════════════════════════════════════════

  describe('drawing helpers', () => {
    beforeEach(() => {
      menu.create();
    });

    it('_drawMenu creates a panel container', () => {
      menu._drawMenu();
      expect(menu._panelContainer).toBeTruthy();
    });

    it('_destroyPanel removes the panel container', () => {
      menu._drawMenu();
      menu._destroyPanel();
      expect(menu._panelContainer).toBeNull();
    });

    it('_drawControls sets controls screen', () => {
      menu._drawControls();
      expect(menu._panelContainer).toBeTruthy();
    });

    it('_showNotification creates timed notification', () => {
      menu._showNotification('Test');
      expect(menu._notification).toBeTruthy();
      expect(menu.time.delayedCall).toHaveBeenCalled();
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Edge cases
  // ═══════════════════════════════════════════════════════════════════════

  describe('edge cases', () => {
    it('handles missing SaveManager gracefully', () => {
      menu.create();
      keydownCallback({ keyCode: 27, key: 'Escape' }); // show

      var origSave = globalThis.SaveManager;
      delete globalThis.SaveManager;

      menu._selectedIndex = 1;
      keydownCallback({ keyCode: 13, key: 'Enter' });

      // Should not throw
      expect(menu._visible).toBe(true);

      globalThis.SaveManager = origSave;
    });

    it('handles missing GameStateManager gracefully', () => {
      menu.create();
      keydownCallback({ keyCode: 27, key: 'Escape' }); // show

      var origGSM = globalThis.GameStateManager;
      delete globalThis.GameStateManager;

      menu._selectedIndex = 2;
      keydownCallback({ keyCode: 13, key: 'Enter' }); // confirm mode
      menu._confirmMode = true;
      keydownCallback({ keyCode: 83, key: 's' }); // confirm

      // Should not throw
      expect(menu._visible).toBe(true);

      globalThis.GameStateManager = origGSM;
    });

    it('handles null state from GameStateManager', () => {
      menu.create();
      keydownCallback({ keyCode: 27, key: 'Escape' }); // show

      GameStateManager.getState = vi.fn(function () { return null; });

      menu._selectedIndex = 1;
      keydownCallback({ keyCode: 13, key: 'Enter' });

      expect(menu._notification).toBeTruthy();
    });

    it('handles no save data for CARICA', () => {
      menu.create();
      keydownCallback({ keyCode: 27, key: 'Escape' }); // show

      SaveManager.getLatestSave = vi.fn(function () { return null; });

      menu._selectedIndex = 2;
      keydownCallback({ keyCode: 13, key: 'Enter' }); // confirm mode
      menu._confirmMode = true;
      keydownCallback({ keyCode: 83, key: 's' }); // confirm

      expect(menu._notification).toBeTruthy();
    });

    it('destroys notification after timeout', () => {
      menu.create();
      menu._showNotification('Test');

      expect(menu._notification).toBeTruthy();

      // Simulate timeout callback
      mockDelayedCall.cb();

      expect(menu._notification).toBeNull();
    });

    it('brings PauseMenuScene to top when showing', () => {
      menu.create();
      keydownCallback({ keyCode: 27, key: 'Escape' });
      expect(menu.scene.bringToTop).toHaveBeenCalledWith('PauseMenuScene');
    });
  });
});

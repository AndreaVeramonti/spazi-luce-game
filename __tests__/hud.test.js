/**
 * Spazi Luce — HUD Scene Tests
 * ==============================
 * Tests for window.HUDScene: HP bar, tools display, Idea counter,
 * space name animation, notification queue, and tutorial overlay.
 */
import { describe, it, expect, beforeAll, beforeEach, vi, afterEach } from 'vitest';
import { loadConstants, loadScript } from './test-helpers';

describe('HUDScene', () => {
  /** @type {HUDScene} */
  var hud;

  /** @type {Array} Track created objects for disposal */
  var createdObjects;

  /** @type {object} Mock tween object */
  var mockTween;

  /** @type {object} Mock delayed call object */
  var mockDelayedCall;

  /** @type {object} Mock graphics instance */
  var mockGfx;

  /** @type {object} Mock text instance */
  var mockText;

  /** @type {object} Mock container instance */
  var mockContainer;

  /** @type {object} Mock image instance */
  var mockImage;

  /** @type {Function} onKeyDownCallback */
  var onKeyDownCallback;

  /** @type {Function} eventsOnCallback */
  var eventsOnCallback;

  beforeAll(() => {
    // Stub Phaser before loading HUDScene
    window.Phaser = {
      Scene: function () {},
      Graphics: function () {},
      Text: function () {},
      Container: function () {},
      Image: function () {},
    };

    loadConstants();
    loadScript('js/ui/HUD.js');

    // Stub glyphToSprite if not present
    if (typeof glyphToSprite === 'undefined') {
      globalThis.glyphToSprite = vi.fn(function () {
        var c = document.createElement('canvas');
        c.width = 16;
        c.height = 16;
        return c;
      });
    }

    // Stub SoundManager
    if (typeof SoundManager === 'undefined') {
      globalThis.SoundManager = {
        playSfx: vi.fn(),
        playMusic: vi.fn(),
        stopMusic: vi.fn(),
      };
    }
  });

  beforeEach(() => {
    createdObjects = [];
    onKeyDownCallback = null;
    eventsOnCallback = null;
    mockTween = {
      targets: null,
      onComplete: null,
    };
    mockDelayedCall = { onComplete: null };

    // Mock Graphics prototype methods
    mockGfx = {
      setDepth: vi.fn(function () { return this; }),
      fillStyle: vi.fn(function () { return this; }),
      fillRect: vi.fn(function () { return this; }),
      lineStyle: vi.fn(function () { return this; }),
      strokeRect: vi.fn(function () { return this; }),
      clear: vi.fn(function () { return this; }),
    };

    // Mock Text prototype methods
    mockText = {
      setDepth: vi.fn(function () { return this; }),
      setOrigin: vi.fn(function () { return this; }),
      setAlpha: vi.fn(function () { return this; }),
      setColor: vi.fn(function () { return this; }),
      setText: vi.fn(function () { return this; }),
      setX: vi.fn(function () { return this; }),
      setY: vi.fn(function () { return this; }),
      setVisible: vi.fn(function () { return this; }),
    };

    // Mock Image prototype methods
    mockImage = {
      setDepth: vi.fn(function () { return this; }),
      setOrigin: vi.fn(function () { return this; }),
      setAlpha: vi.fn(function () { return this; }),
      setX: vi.fn(function () { return this; }),
      setY: vi.fn(function () { return this; }),
    };

    // Mock Container prototype methods
    mockContainer = {
      setDepth: vi.fn(function () { return this; }),
      add: vi.fn(function () { return this; }),
      removeAll: vi.fn(function () { return this; }),
      destroy: vi.fn(function () { return this; }),
    };

    // Create mock scene context
    var mockScene = {
      bringToTop: vi.fn(),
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

    var mockTweens = {
      add: vi.fn(function (config) {
        mockTween = config;
        if (config.onComplete) {
          // Store for manual trigger in tests
        }
        return { targets: config.targets };
      }),
      killTweensOf: vi.fn(),
    };

    var mockInput = {
      keyboard: {
        once: vi.fn(function (event, cb) {
          onKeyDownCallback = cb;
        }),
      },
    };

    var mockTextures = {
      exists: vi.fn(function () { return false; }),
      addCanvas: vi.fn(),
    };

    var mockAdd = {
      graphics: vi.fn(function () {
        // Return a new mock each time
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
      image: vi.fn(function () {
        var img = Object.create(mockImage);
        createdObjects.push(img);
        return img;
      }),
    };

    // Make the Phaser.Scene constructor provide these properties
    // We patch HUDScene instances after construction in each test
    hud = new window.HUDScene();

    // Manually assign mock properties to the scene instance
    hud.scene = mockScene;
    hud.add = mockAdd;
    hud.textures = mockTextures;
    hud.tweens = mockTweens;
    hud.time = mockTime;
    hud.events = mockEvents;
    hud.input = mockInput;
  });

  afterEach(() => {
    try {
      localStorage.removeItem('spaziluce_tutorialShown');
    } catch (e) {
      // Ignore
    }
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Constructor & create
  // ═══════════════════════════════════════════════════════════════════════

  describe('constructor', () => {
    it('creates a HUDScene instance', () => {
      expect(hud).toBeTruthy();
      expect(hud.scene).toBeDefined();
    });

    it('registers HUDScene on window', () => {
      expect(window.HUDScene).toBeDefined();
    });

    it('sets correct scene key', () => {
      // Phaser scenes store key in constructor via Phaser.Scene.call
      // We check the class was registered properly
      expect(typeof window.HUDScene).toBe('function');
    });
  });

  describe('create', () => {
    it('calls bringToTop on scene creation', () => {
      hud.create();
      expect(hud.scene.bringToTop).toHaveBeenCalledWith('HUDScene');
    });

    it('creates HP bar graphics and text', () => {
      hud.create();
      // Should have created 2 graphics (bg + fill), 1 text for HP
      expect(hud.hpBgGfx).toBeTruthy();
      expect(hud.hpFillGfx).toBeTruthy();
      expect(hud.hpText).toBeTruthy();
    });

    it('creates tools container', () => {
      hud.create();
      expect(hud.toolContainer).toBeTruthy();
    });

    it('creates idea counter text', () => {
      hud.create();
      expect(hud.ideaText).toBeTruthy();
      expect(hud.ideaText.setText).toHaveBeenCalledWith('Idee: 0');
    });

    it('creates space name text with alpha 0', () => {
      hud.create();
      expect(hud.spaceNameText).toBeTruthy();
      expect(hud.spaceNameText.setAlpha).toHaveBeenCalledWith(0);
    });

    it('creates notification queue and text', () => {
      hud.create();
      expect(hud.notifyQueue).toEqual([]);
      expect(hud.notifyBusy).toBe(false);
      expect(hud.notifyText).toBeTruthy();
      expect(hud.notifyText.setAlpha).toHaveBeenCalledWith(0);
    });

    it('registers wake event handler', () => {
      hud.create();
      expect(hud.events.on).toHaveBeenCalledWith('wake', expect.any(Function));
    });

    it('sets initial HP bar to 20/20', () => {
      hud.create();
      expect(hud.hpText.setText).toHaveBeenCalledWith('HP: 20/20');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  HP Bar
  // ═══════════════════════════════════════════════════════════════════════

  describe('HP bar', () => {
    beforeEach(() => {
      hud.create();
    });

    it('draws full HP bar when hp equals maxHp', () => {
      hud._drawHpBar(20, 20);
      expect(hud.hpText.setText).toHaveBeenCalledWith('HP: 20/20');
    });

    it('draws partial HP bar', () => {
      hud._drawHpBar(10, 20);
      expect(hud.hpText.setText).toHaveBeenCalledWith('HP: 10/20');
    });

    it('clamps HP to 0 minimum', () => {
      hud._drawHpBar(-5, 20);
      expect(hud.hpText.setText).toHaveBeenCalledWith('HP: 0/20');
    });

    it('clamps HP to maxHp maximum', () => {
      hud._drawHpBar(999, 20);
      expect(hud.hpText.setText).toHaveBeenCalledWith('HP: 20/20');
    });

    it('clears and redraws fill on each call', () => {
      hud._drawHpBar(10, 20);
      expect(hud.hpBgGfx.clear).toHaveBeenCalled();
      expect(hud.hpFillGfx.clear).toHaveBeenCalled();
      expect(hud.hpFillGfx.fillStyle).toHaveBeenCalled();
      expect(hud.hpFillGfx.fillRect).toHaveBeenCalled();
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Tools
  // ═══════════════════════════════════════════════════════════════════════

  describe('tools', () => {
    beforeEach(() => {
      hud.create();
    });

    it('shows nothing when tools array is empty', () => {
      hud._updateTools([]);
      expect(hud.toolContainer.removeAll).toHaveBeenCalled();
      // Only the notify text was created; no tool images should be added
      var graphicsCalls = hud.add.graphics.mock.calls.length;
      var textCalls = hud.add.text.mock.calls.length;
      var imageCalls = hud.add.image.mock.calls.length;
      expect(imageCalls).toBe(0); // No additional images
    });

    it('shows nothing when tools is null', () => {
      hud._updateTools(null);
      expect(hud.toolContainer.removeAll).toHaveBeenCalled();
    });

    it('renders tool icons for each tool', () => {
      var tools = [
        { id: 'martello' },
        { id: 'chiave_acqua' },
      ];
      hud._updateTools(tools);
      // removeAll + adding images
      expect(hud.toolContainer.removeAll).toHaveBeenCalled();
      // We should have added images
      expect(hud.add.image).toHaveBeenCalled();
    });

    it('uses glyph property when available', () => {
      var tools = [
        { id: 'martello', glyph: 'M' },
      ];
      hud._updateTools(tools);
      expect(globalThis.glyphToSprite).toHaveBeenCalledWith('M', 16, '#f6f5ee', 'QSciIcon');
    });

    it('falls back to first char of id when no glyph', () => {
      var tools = [
        { id: 'martello' },
      ];
      hud._updateTools(tools);
      expect(globalThis.glyphToSprite).toHaveBeenCalledWith('M', 16, '#f6f5ee', 'QSciIcon');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Ideas Counter
  // ═══════════════════════════════════════════════════════════════════════

  describe('ideas counter', () => {
    beforeEach(() => {
      hud.create();
    });

    it('displays zero ideas initially', () => {
      expect(hud.ideaText.setText).toHaveBeenCalledWith('Idee: 0');
    });

    it('updates text with correct count', () => {
      hud._updateIdeasCount(5);
      expect(hud.ideaText.setText).toHaveBeenCalledWith('Idee: 5');
    });

    it('displays zero when count is 0', () => {
      hud._updateIdeasCount(0);
      expect(hud.ideaText.setText).toHaveBeenCalledWith('Idee: 0');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Space Name
  // ═══════════════════════════════════════════════════════════════════════

  describe('showSpaceName', () => {
    beforeEach(() => {
      hud.create();
    });

    it('sets the space name text', () => {
      hud.showSpaceName('Studio');
      expect(hud.spaceNameText.setText).toHaveBeenCalledWith('Studio');
    });

    it('kills existing tweens on the space name text', () => {
      hud.showSpaceName('Attrezzoteca');
      expect(hud.tweens.killTweensOf).toHaveBeenCalledWith(hud.spaceNameText);
    });

    it('resets alpha to 0 before fade-in', () => {
      hud.showSpaceName('Fonte');
      expect(hud.spaceNameText.setAlpha).toHaveBeenCalledWith(0);
    });

    it('starts a fade-in tween', () => {
      hud.showSpaceName('Orto');
      expect(hud.tweens.add).toHaveBeenCalledWith(
        expect.objectContaining({
          targets: hud.spaceNameText,
          alpha: 1,
          duration: 500,
        })
      );
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Notifications
  // ═══════════════════════════════════════════════════════════════════════

  describe('notifications', () => {
    beforeEach(() => {
      hud.create();
    });

    it('sets text and starts processing immediately when not busy', () => {
      hud.showNotification('Oggetto raccolto!');
      // Queue is immediately processed since notifyBusy === false
      expect(hud.notifyQueue.length).toBe(0);
      expect(hud.notifyText.setText).toHaveBeenCalledWith('Oggetto raccolto!');
      expect(hud.notifyBusy).toBe(true);
    });

    it('starts processing when queue was empty', () => {
      var spy = vi.spyOn(hud, '_showNextNotification');
      hud.showNotification('Test');
      expect(spy).toHaveBeenCalled();
    });

    it('queues messages when already busy processing', () => {
      hud.notifyBusy = true;
      hud.showNotification('Primo');
      hud.showNotification('Secondo');
      expect(hud.notifyQueue.length).toBe(2);
    });

    it('does not start processing when already busy', () => {
      hud.notifyBusy = true;
      var spy = vi.spyOn(hud, '_showNextNotification');
      hud.showNotification('Primo');
      expect(spy).not.toHaveBeenCalled();
    });

    it('processes next queued notification after current one finishes', () => {
      // First notification starts processing immediately
      hud.showNotification('Primo');
      expect(hud.notifyBusy).toBe(true);

      // Second notification gets queued
      hud.showNotification('Secondo');
      expect(hud.notifyQueue.length).toBe(1);

      // Simulate notification cycle completing
      hud.notifyBusy = false;
      hud._showNextNotification();
      expect(hud.notifyText.setText).toHaveBeenLastCalledWith('Secondo');
    });

    it('sets notifyBusy when showing a notification', () => {
      hud.showNotification('Test');
      expect(hud.notifyBusy).toBe(true);
    });

    it('creates fade-in tween for new notifications', () => {
      hud.showNotification('Primo');
      expect(hud.notifyText.setAlpha).toHaveBeenCalledWith(0);
      expect(hud.tweens.add).toHaveBeenCalledWith(
        expect.objectContaining({
          targets: hud.notifyText,
          alpha: 1,
          duration: 300,
        })
      );
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  updatePlayerState (Public API)
  // ═══════════════════════════════════════════════════════════════════════

  describe('updatePlayerState', () => {
    beforeEach(() => {
      hud.create();
    });

    it('does nothing when player is null', () => {
      var spyHp = vi.spyOn(hud, '_drawHpBar');
      var spyTools = vi.spyOn(hud, '_updateTools');
      var spyIdeas = vi.spyOn(hud, '_updateIdeasCount');

      hud.updatePlayerState(null);

      expect(spyHp).not.toHaveBeenCalled();
      expect(spyTools).not.toHaveBeenCalled();
      expect(spyIdeas).not.toHaveBeenCalled();
    });

    it('does nothing when player is undefined', () => {
      var spyHp = vi.spyOn(hud, '_drawHpBar');
      hud.updatePlayerState(undefined);
      expect(spyHp).not.toHaveBeenCalled();
    });

    it('updates HP bar from player state', () => {
      var spy = vi.spyOn(hud, '_drawHpBar');
      var player = { hp: 15, maxHp: 20, tools: [], ideas: [] };

      hud.updatePlayerState(player);

      expect(spy).toHaveBeenCalledWith(15, 20);
    });

    it('updates tools from player state', () => {
      var spy = vi.spyOn(hud, '_updateTools');
      var tools = [{ id: 'martello' }];
      var player = { hp: 20, maxHp: 20, tools: tools, ideas: [] };

      hud.updatePlayerState(player);

      expect(spy).toHaveBeenCalledWith(tools);
    });

    it('updates ideas count from player state', () => {
      var spy = vi.spyOn(hud, '_updateIdeasCount');
      var player = { hp: 20, maxHp: 20, tools: [], ideas: [{ id: 'idea1' }, { id: 'idea2' }] };

      hud.updatePlayerState(player);

      expect(spy).toHaveBeenCalledWith(2);
    });

    it('defaults tools and ideas to empty arrays if missing', () => {
      var spyTools = vi.spyOn(hud, '_updateTools');
      var spyIdeas = vi.spyOn(hud, '_updateIdeasCount');
      var player = { hp: 20, maxHp: 20 };

      hud.updatePlayerState(player);

      expect(spyTools).toHaveBeenCalledWith([]);
      expect(spyIdeas).toHaveBeenCalledWith(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Tutorial Overlay
  // ═══════════════════════════════════════════════════════════════════════

  describe('tutorial', () => {
    beforeEach(() => {
      try {
        localStorage.removeItem('spaziluce_tutorialShown');
      } catch (e) { /* ignore */ }
    });

    it('shows tutorial on first run', () => {
      var spy = vi.spyOn(hud, '_showTutorial');
      hud._checkTutorial();
      expect(spy).toHaveBeenCalled();
    });

    it('sets localStorage flag after showing tutorial', () => {
      hud._checkTutorial();
      expect(localStorage.getItem('spaziluce_tutorialShown')).toBe('true');
    });

    it('does not show tutorial on subsequent runs', () => {
      localStorage.setItem('spaziluce_tutorialShown', 'true');
      var spy = vi.spyOn(hud, '_showTutorial');
      hud._checkTutorial();
      expect(spy).not.toHaveBeenCalled();
    });

    it('creates a container for tutorial elements', () => {
      hud._showTutorial();
      expect(hud.tutorialContainer).toBeTruthy();
      expect(hud.add.container).toHaveBeenCalled();
    });

    it('creates overlay background', () => {
      // We need to manually create since _showTutorial uses the add mocks
      hud._showTutorial();
      // Should have called graphics at least once
      expect(hud.add.graphics).toHaveBeenCalled();
    });

    it('creates instruction text lines', () => {
      hud._showTutorial();
      // Should create multiple text elements: title + 4 instructions + dismiss hint
      // This is the count of text() calls
      var textCalls = hud.add.text.mock.calls.length;
      expect(textCalls).toBeGreaterThanOrEqual(5);
    });

    it('registers keyboard handler to dismiss', () => {
      hud._showTutorial();
      expect(hud.input.keyboard.once).toHaveBeenCalledWith('keydown', expect.any(Function));
    });

    it('dismisses tutorial on keypress', () => {
      hud._showTutorial();
      expect(hud.tutorialContainer).toBeTruthy();
      // Simulate keypress
      onKeyDownCallback();
      expect(hud.tutorialContainer).toBeNull();
    });

    it('handles localStorage unavailability gracefully', () => {
      // Override localStorage on window to throw
      var origLocalStorage = window.localStorage;
      delete window.localStorage;
      Object.defineProperty(window, 'localStorage', {
        get: function () { throw new Error('localStorage unavailable'); },
        configurable: true,
      });

      var spy = vi.spyOn(hud, '_showTutorial');
      hud._checkTutorial();
      expect(spy).not.toHaveBeenCalled();

      // Restore
      delete window.localStorage;
      window.localStorage = origLocalStorage;
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Integration: create triggers tutorial on first run
  // ═══════════════════════════════════════════════════════════════════════

  describe('create integration', () => {
    it('triggers tutorial check during create', () => {
      var spy = vi.spyOn(hud, '_checkTutorial');
      hud.create();
      expect(spy).toHaveBeenCalled();
    });

    it('shows tutorial on fresh localStorage', () => {
      try {
        localStorage.removeItem('spaziluce_tutorialShown');
      } catch (e) { /* ignore */ }
      hud.create();
      // Tutorial should have been shown (container created)
      // If no tutorial, tutorialContainer stays null
      // But create calls _checkTutorial which calls _showTutorial when flag is absent
      expect(hud.tutorialContainer).toBeTruthy();
    });

    it('skips tutorial when already shown', () => {
      localStorage.setItem('spaziluce_tutorialShown', 'true');
      hud.create();
      expect(hud.tutorialContainer).toBeNull();
    });
  });
});

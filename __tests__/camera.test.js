/**
 * Spazi Luce — Camera System Tests
 * ==================================
 * Tests for window.CameraManager: transitionTo, shake, followPlayer,
 * zoomTo, checkPortal, and static helper fadeInFromTransition.
 */

import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { loadConstants, loadScript } from './test-helpers';

describe('CameraManager', () => {
  /** @type {import('vitest').Mocked<object>} */
  var mockCam;

  /** @type {import('vitest').Mocked<object>} */
  var mockScene;

  /** @type {CameraManager} */
  var cam;

  /** @type {Function} */
  var fadeOutCallback;

  beforeAll(() => {
    loadConstants();
    loadScript('js/systems/Camera.js');

    // Stub SoundManager so sfxDoor calls don't throw
    if (typeof SoundManager === 'undefined') {
      globalThis.SoundManager = { playSfx: function () {} };
    }
  });

  beforeEach(() => {
    // Capture the 'camerafadeoutcomplete' callback so we can trigger it
    fadeOutCallback = null;

    mockCam = {
      fadeOut:   vi.fn(),
      fadeIn:    vi.fn(),
      shake:     vi.fn(),
      startFollow: vi.fn(),
      setBounds: vi.fn(),
      setDeadzone: vi.fn(),
      pan:       vi.fn(),
      zoomTo:    vi.fn(),
      once:      vi.fn(function (event, fn) {
        if (event === 'camerafadeoutcomplete') {
          fadeOutCallback = fn;
        }
      }),
    };

    mockScene = {
      cameras: { main: mockCam },
      scene:   { start: vi.fn() },
      tileMap: null,
      mapWidth: 20,
      mapHeight: 15,
      spaceId: 'studio',
    };

    cam = new CameraManager(mockScene);
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  transitionTo
  // ═══════════════════════════════════════════════════════════════════════

  describe('transitionTo', () => {
    it('calls fadeOut with Nero #302d2e for 500ms', () => {
      cam.transitionTo('TargetScene');
      expect(mockCam.fadeOut).toHaveBeenCalledWith(500, 0x30, 0x2d, 0x2e);
    });

    it('registers a camerafadeoutcomplete listener', () => {
      cam.transitionTo('TargetScene');
      expect(mockCam.once).toHaveBeenCalledWith(
        'camerafadeoutcomplete',
        expect.any(Function)
      );
    });

    it('starts target scene after fade-out completes', () => {
      cam.transitionTo('FonteScene', { entryPoint: { x: 5, y: 3 } });
      expect(fadeOutCallback).not.toBeNull();
      fadeOutCallback();
      expect(mockScene.scene.start).toHaveBeenCalledWith('FonteScene', {
        entryPoint: { x: 5, y: 3 },
        _fadeIn: true,
      });
    });

    it('attaches _fadeIn flag to data for target scene', () => {
      cam.transitionTo('TargetScene');
      fadeOutCallback();
      expect(mockScene.scene.start).toHaveBeenCalledWith('TargetScene', {
        _fadeIn: true,
      });
    });

    it('handles null/undefined data gracefully', () => {
      cam.transitionTo('TargetScene', null);
      fadeOutCallback();
      expect(mockScene.scene.start).toHaveBeenCalledWith('TargetScene', {
        _fadeIn: true,
      });
    });

    it('plays sfxDoor sound when SoundManager is available', () => {
      var spy = vi.spyOn(SoundManager, 'playSfx');
      cam.transitionTo('Target');
      expect(spy).toHaveBeenCalledWith('sfxDoor');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  shake
  // ═══════════════════════════════════════════════════════════════════════

  describe('shake', () => {
    it('calls cameras.main.shake with provided params', () => {
      cam.shake(150, 0.02);
      expect(mockCam.shake).toHaveBeenCalledWith(150, 0.02);
    });

    it('uses defaults (200ms, 0.01) when called without args', () => {
      cam.shake();
      expect(mockCam.shake).toHaveBeenCalledWith(200, 0.01);
    });

    it('uses default intensity when only duration provided', () => {
      cam.shake(300);
      expect(mockCam.shake).toHaveBeenCalledWith(300, 0.01);
    });

    it('uses default duration when only intensity provided', () => {
      cam.shake(undefined, 0.05);
      expect(mockCam.shake).toHaveBeenCalledWith(200, 0.05);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  followPlayer
  // ═══════════════════════════════════════════════════════════════════════

  describe('followPlayer', () => {
    var mockPlayer;

    beforeEach(() => {
      mockPlayer = {
        sprite: { x: 160, y: 120 },
      };
    });

    it('sets camera bounds based on tilemap dimensions', () => {
      cam.followPlayer(mockPlayer, 20, 15);
      // TILE_SIZE = 16, so 20*16=320, 15*16=240
      expect(mockCam.setBounds).toHaveBeenCalledWith(0, 0, 320, 240);
    });

    it('sets a deadzone for smooth centering', () => {
      cam.followPlayer(mockPlayer, 20, 15);
      expect(mockCam.setDeadzone).toHaveBeenCalledWith(60, 45);
    });

    it('starts following the player sprite with lerp', () => {
      cam.followPlayer(mockPlayer, 20, 15);
      expect(mockCam.startFollow).toHaveBeenCalledWith(
        mockPlayer.sprite,
        true,
        0.1,
        0.1
      );
    });

    it('falls back to sane defaults when map dimensions are falsy', () => {
      cam.followPlayer(mockPlayer, null, null);
      // Defaults: 20*16=320, 15*16=240
      expect(mockCam.setBounds).toHaveBeenCalledWith(0, 0, 320, 240);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  zoomTo
  // ═══════════════════════════════════════════════════════════════════════

  describe('zoomTo', () => {
    it('pans to target coordinates with Sine.easeInOut', () => {
      cam.zoomTo(160, 120, 2.0);
      expect(mockCam.pan).toHaveBeenCalledWith(160, 120, 1000, 'Sine.easeInOut');
    });

    it('zooms to target level with Sine.easeInOut', () => {
      cam.zoomTo(160, 120, 2.0);
      expect(mockCam.zoomTo).toHaveBeenCalledWith(2.0, 1000, 'Sine.easeInOut');
    });

    it('accepts zoom values like 0.5 (zoom out) and 3.0 (zoom in)', () => {
      cam.zoomTo(100, 100, 0.5);
      expect(mockCam.zoomTo).toHaveBeenCalledWith(0.5, 1000, 'Sine.easeInOut');

      cam.zoomTo(200, 150, 3.0);
      expect(mockCam.zoomTo).toHaveBeenCalledWith(3.0, 1000, 'Sine.easeInOut');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  checkPortal
  // ═══════════════════════════════════════════════════════════════════════

  describe('checkPortal', () => {
    var portalMap;
    var mockPlayer;

    beforeEach(() => {
      portalMap = new Uint8Array(20 * 15);
      portalMap.fill(TILE_TYPES.EMPTY);
      portalMap.width  = 20;
      portalMap.height = 15;

      mockScene.tileMap = portalMap;

      mockPlayer = { x: 5, y: 5 };
    });

    it('returns false when player is not on a PORTAL tile', () => {
      var result = cam.checkPortal(mockPlayer);
      expect(result).toBe(false);
    });

    it('returns true and triggers transition when on PORTAL', () => {
      // Place a portal at player position
      portalMap[5 * 20 + 5] = TILE_TYPES.PORTAL;

      var result = cam.checkPortal(mockPlayer);
      expect(result).toBe(true);
      expect(mockCam.fadeOut).toHaveBeenCalled();
    });

    it('uses explicit targetSceneKey when provided', () => {
      portalMap[5 * 20 + 5] = TILE_TYPES.PORTAL;

      cam.checkPortal(mockPlayer, 'CustomScene', { x: 0, y: 0 });

      // Verify fadeOut callback leads to the right scene
      fadeOutCallback();
      expect(mockScene.scene.start).toHaveBeenCalledWith('CustomScene', {
        entryPoint: { x: 0, y: 0 },
        _fadeIn: true,
      });
    });

    it('maps studio spaceId to HubScene when no explicit key', () => {
      portalMap[5 * 20 + 5] = TILE_TYPES.PORTAL;
      mockScene.spaceId = 'studio';

      cam.checkPortal(mockPlayer);
      fadeOutCallback();
      expect(mockScene.scene.start).toHaveBeenCalledWith('HubScene', {
        entryPoint: null,
        _fadeIn: true,
      });
    });

    it('returns false when tileMap is missing', () => {
      mockScene.tileMap = null;
      var result = cam.checkPortal(mockPlayer);
      expect(result).toBe(false);
    });

    it('returns false when player is null', () => {
      var result = cam.checkPortal(null);
      expect(result).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Static Helpers
  // ═══════════════════════════════════════════════════════════════════════

  describe('fadeInFromTransition', () => {
    it('calls cameras.main.fadeIn with Nero colour for 500ms', () => {
      CameraManager.fadeInFromTransition(mockScene);
      expect(mockCam.fadeIn).toHaveBeenCalledWith(500, 0x30, 0x2d, 0x2e);
    });
  });

  describe('spaceToSceneKey', () => {
    it('maps studio to HubScene', () => {
      expect(CameraManager.spaceToSceneKey('studio')).toBe('HubScene');
    });

    it('maps attrezzoteca to AttrezzotecaScene', () => {
      expect(CameraManager.spaceToSceneKey('attrezzoteca')).toBe('AttrezzotecaScene');
    });

    it('defaults to HubScene for unknown spaces', () => {
      expect(CameraManager.spaceToSceneKey('unknown')).toBe('HubScene');
    });
  });
});

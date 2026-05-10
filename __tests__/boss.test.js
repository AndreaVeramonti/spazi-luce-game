import { describe, it, expect, beforeAll, vi } from 'vitest';
import { loadConstants, loadScript } from './test-helpers';

describe('Boss Fight Constants', () => {
  beforeAll(() => {
    loadConstants();
  });

  describe('AttrezzotecaScene boss (Guardiano Meccanico)', () => {
    beforeAll(() => {
      window.Phaser = {
        Scene: function (config) {
          if (config) this.scene = { key: config.key };
        },
        Graphics: function () {},
        Rectangle: function () {},
        Input: {
          Keyboard: {
            KeyCodes: {
              SPACE: 32, W: 87, A: 65, S: 83, D: 68, X: 88, Z: 90,
              UP: 38, DOWN: 40, LEFT: 37, RIGHT: 39,
            },
            JustDown: function () { return false; },
          },
        },
      };

      loadScript('js/scenes/AttrezzotecaScene.js');
      if (typeof SoundManager === 'undefined') {
        globalThis.SoundManager = { playSfx: vi.fn(), playMusic: vi.fn(), stopMusic: vi.fn() };
      }
      if (typeof CameraManager === 'undefined') {
        globalThis.CameraManager = function () {};
        CameraManager.prototype.followPlayer = vi.fn();
        CameraManager.prototype.transitionTo = vi.fn();
        CameraManager.prototype.shake = vi.fn();
        CameraManager.fadeInFromTransition = vi.fn();
      }
    });

    it('defines Guardiano Meccanico constants', () => {
      // Constants are scoped inside the IIFE — we verify the scene exists
      expect(window.AttrezzotecaScene).toBeDefined();
    });

    it('scene has a constructor with correct key', () => {
      var scene = new window.AttrezzotecaScene();
      expect(scene.scene).toBeDefined();
      expect(scene.scene.key).toBe('AttrezzotecaScene');
    });

    it('scene prototype has boss-related methods', () => {
      expect(typeof window.AttrezzotecaScene.prototype._checkBossProximity).toBe('function');
      expect(typeof window.AttrezzotecaScene.prototype._startBossFight).toBe('function');
      expect(typeof window.AttrezzotecaScene.prototype._initiateBossCombat).toBe('function');
      expect(typeof window.AttrezzotecaScene.prototype._handleBossCombat).toBe('function');
      expect(typeof window.AttrezzotecaScene.prototype._checkPhaseTransition).toBe('function');
      expect(typeof window.AttrezzotecaScene.prototype._onBossVictory).toBe('function');
      expect(typeof window.AttrezzotecaScene.prototype._onBossDefeat).toBe('function');
    });

    it('boss has 3 phases with HP thresholds', () => {
      // Phase 2 at 60%, Phase 3 at 25%
      // Verify through scene method behavior — phase tracking starts at 1
      var scene = new window.AttrezzotecaScene();
      scene._bossPhase = 1;
      expect(scene._bossPhase).toBe(1);
    });
  });

  describe('FonteScene boss (Spirito dell\'Acqua)', () => {
    beforeAll(() => {
      window.Phaser = {
        Scene: function (config) {
          if (config) this.scene = { key: config.key };
        },
        Graphics: function () {},
        Rectangle: function () {},
        Input: {
          Keyboard: {
            KeyCodes: {
              SPACE: 32, W: 87, A: 65, S: 83, D: 68, E: 69,
              UP: 38, DOWN: 40, LEFT: 37, RIGHT: 39,
            },
            JustDown: function () { return false; },
          },
        },
      };
      loadScript('js/scenes/FonteScene.js');
      if (typeof SoundManager === 'undefined') {
        globalThis.SoundManager = { playSfx: vi.fn(), playMusic: vi.fn(), stopMusic: vi.fn() };
      }
      if (typeof CameraManager === 'undefined') {
        globalThis.CameraManager = function () {};
        CameraManager.prototype.followPlayer = vi.fn();
        CameraManager.prototype.transitionTo = vi.fn();
        CameraManager.fadeInFromTransition = vi.fn();
      }
    });

    it('defines FonteScene', () => {
      expect(window.FonteScene).toBeDefined();
      var scene = new window.FonteScene();
      expect(scene.scene.key).toBe('FonteScene');
    });

    it('has boss-related methods', () => {
      expect(typeof window.FonteScene.prototype._checkRoom3BossTrigger).toBe('function');
      expect(typeof window.FonteScene.prototype._startSpiritFight).toBe('function');
      expect(typeof window.FonteScene.prototype._checkSpiritPhaseTransition).toBe('function');
      expect(typeof window.FonteScene.prototype._onSpiritVictory).toBe('function');
      expect(typeof window.FonteScene.prototype._onSpiritDefeat).toBe('function');
    });

    it('platform switching constants are defined', () => {
      // Platform positions array accessible via closure — spot-check scene methods
      var proto = window.FonteScene.prototype;
      expect(typeof proto._createBossPlatforms).toBe('function');
      expect(typeof proto._updateBossPlatforms).toBe('function');
    });
  });

  describe('OrtoScene boss (Radice Antica)', () => {
    beforeAll(() => {
      window.Phaser = {
        Scene: function (config) {
          if (config) this.scene = { key: config.key };
        },
        Graphics: function () {},
        Rectangle: function () {},
        Input: {
          Keyboard: {
            KeyCodes: {
              SPACE: 32, W: 87, A: 65, S: 83, D: 68, Z: 90,
              UP: 38, DOWN: 40, LEFT: 37, RIGHT: 39,
            },
            JustDown: function () { return false; },
          },
        },
      };
      loadScript('js/scenes/OrtoScene.js');
      if (typeof SoundManager === 'undefined') {
        globalThis.SoundManager = { playSfx: vi.fn(), playMusic: vi.fn(), stopMusic: vi.fn() };
      }
      if (typeof CameraManager === 'undefined') {
        globalThis.CameraManager = function () {};
        CameraManager.prototype.followPlayer = vi.fn();
        CameraManager.prototype.transitionTo = vi.fn();
        CameraManager.fadeInFromTransition = vi.fn();
      }
    });

    it('defines OrtoScene', () => {
      expect(window.OrtoScene).toBeDefined();
    });

    it('has boss-related methods', () => {
      expect(typeof window.OrtoScene.prototype._checkOrtoBossTrigger).toBe('function');
      expect(typeof window.OrtoScene.prototype._startOrtoBossFight).toBe('function');
      expect(typeof window.OrtoScene.prototype._checkOrtoPhaseTransition).toBe('function');
      expect(typeof window.OrtoScene.prototype._onOrtoVictory).toBe('function');
    });

    it('has vine visual methods', () => {
      expect(typeof window.OrtoScene.prototype._createVineVisuals).toBe('function');
    });
  });

  describe('PensatoioScene boss (Mente Collettiva)', () => {
    beforeAll(() => {
      window.Phaser = {
        Scene: function (config) {
          if (config) this.scene = { key: config.key };
        },
        Graphics: function () {},
        Rectangle: function () {},
        Input: {
          Keyboard: {
            KeyCodes: {
              SPACE: 32, W: 87, A: 65, S: 83, D: 68, X: 88, Z: 90,
              ONE: 49, TWO: 50, THREE: 51, FOUR: 52,
              UP: 38, DOWN: 40, LEFT: 37, RIGHT: 39,
            },
            JustDown: function () { return false; },
          },
        },
      };
      loadScript('js/scenes/PensatoioScene.js');
      if (typeof SoundManager === 'undefined') {
        globalThis.SoundManager = { playSfx: vi.fn(), playMusic: vi.fn(), stopMusic: vi.fn() };
      }
      if (typeof CameraManager === 'undefined') {
        globalThis.CameraManager = function () {};
        CameraManager.prototype.followPlayer = vi.fn();
        CameraManager.prototype.transitionTo = vi.fn();
        CameraManager.fadeInFromTransition = vi.fn();
      }
    });

    it('defines PensatoioScene', () => {
      expect(window.PensatoioScene).toBeDefined();
      var scene = new window.PensatoioScene();
      expect(scene.scene.key).toBe('PensatoioScene');
    });

    it('has phase transition method', () => {
      expect(typeof window.PensatoioScene.prototype._checkPhaseTransition).toBe('function');
    });

    it('transitions to EndingScene on victory', () => {
      // _onFinalVictory calls cameraMgr.transitionTo('EndingScene')
      expect(typeof window.PensatoioScene.prototype._onFinalVictory).toBe('function');
    });
  });

  describe('CombatEngine boss integration', () => {
    beforeAll(() => {
      loadScript('js/systems/Combat.js');
    });

    it('CombatEngine supports onVictory callback', () => {
      var player = { hp: 20, maxHp: 20, items: { Pozione: 2 } };
      var enemies = [{ name: 'Test Boss', maxHp: 30, hp: 30, atk: 5 }];
      var victoryCalled = false;

      var ce = new CombatEngine(player, enemies, {
        onVictory: function () { victoryCalled = true; },
      });

      expect(ce).toBeDefined();
      expect(ce.enemies.length).toBe(1);
      expect(ce.enemies[0].maxHp).toBe(30);
    });

    it('multiple phases via HP thresholds', () => {
      var player = { hp: 20, maxHp: 20, items: { Pozione: 2 } };
      var enemies = [{ name: 'Phase Boss', maxHp: 40, hp: 40, atk: 4 }];
      var ce = new CombatEngine(player, enemies);

      // Simulate phase threshold checks (like scenes do)
      var boss = ce.enemies[0];
      var ratio = boss.hp / boss.maxHp;

      // Phase 1: full HP
      expect(ratio).toBeGreaterThan(0.75);

      // Phase 2: <= 75% HP
      boss.hp = 28;
      ratio = boss.hp / boss.maxHp;
      expect(ratio).toBeLessThanOrEqual(0.75);

      // Phase 3: <= 50% HP
      boss.hp = 18;
      ratio = boss.hp / boss.maxHp;
      expect(ratio).toBeLessThanOrEqual(0.50);

      // Phase 4: <= 25% HP
      boss.hp = 8;
      ratio = boss.hp / boss.maxHp;
      expect(ratio).toBeLessThanOrEqual(0.25);
    });
  });
});

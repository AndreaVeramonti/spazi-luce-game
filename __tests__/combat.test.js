import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { loadConstants, loadScript } from './test-helpers';

describe('CombatEngine', () => {
  /** Base mock player (no items property — will use defaults). */
  var mockPlayer;

  beforeAll(() => {
    loadConstants();
    loadScript('js/systems/Combat.js');
  });

  beforeEach(() => {
    mockPlayer = {
      hp: 20,
      maxHp: 20,
      tools: [],
      ideas: [
        { id: 'fiamma_iniziale', name: 'Fiamma Iniziale' },
        { id: 'goccia_sorgente', name: 'Goccia Sorgente' },
      ],
      isAlive: function () { return this.hp > 0; },
    };
  });

  /**
   * Convenience factory: create a CombatEngine ready for testing.
   * When `items` is provided, it is mixed into a clone of mockPlayer
   * so the engine picks up custom inventory.
   */
  function makeEngine(playerOverrides, enemyList) {
    var p = Object.assign({}, mockPlayer, playerOverrides || {});
    var enemies = enemyList || [{ name: 'Slime', maxHp: 20, atk: 5 }];
    return new CombatEngine(p, enemies);
  }

  // ═══════════════════════════════════════════════════════════════════════
  //  constructor / isActive / getState
  // ═══════════════════════════════════════════════════════════════════════

  describe('constructor and basic API', () => {
    it('starts in player turn with active combat', () => {
      var c = makeEngine();
      expect(c.turn).toBe('player');
      expect(c.phase).toBe('player_turn');
      expect(c.isActive()).toBe(true);
    });

    it('snapshots player HP', () => {
      mockPlayer.hp = 14;
      var c = makeEngine();
      expect(c.playerHp).toBe(14);
      expect(c.playerMaxHp).toBe(20);
    });

    it('initialises enemies from descriptors', () => {
      var c = makeEngine(null, [
        { name: 'Slime', maxHp: 30, atk: 6 },
        { name: 'Bat', maxHp: 12, atk: 3 },
      ]);
      expect(c.enemies.length).toBe(2);
      expect(c.enemies[0].name).toBe('Slime');
      expect(c.enemies[0].hp).toBe(30);
      expect(c.enemies[0].atk).toBe(6);
      expect(c.enemies[1].name).toBe('Bat');
    });

    it('defaults items when player has none', () => {
      var c = makeEngine();
      expect(c.items.Pozione).toBe(2);
      expect(c.items.SuperPozione).toBe(1);
      expect(c.items.BombaAttrezzo).toBe(1);
    });

    it('uses items from player.items when present', () => {
      var c = makeEngine({ items: { Pozione: 5, ErbaMagica: 1 } });
      expect(c.items.Pozione).toBe(5);
      expect(c.items.ErbaMagica).toBe(1);
      // Defaults NOT mixed in when player.items exists
      expect(c.items.BombaAttrezzo).toBeUndefined();
    });

    it('getState returns a snapshot', () => {
      var c = makeEngine();
      var s = c.getState();
      expect(s.turn).toBe('player');
      expect(s.phase).toBe('player_turn');
      expect(s.playerHp).toBe(20);
      expect(s.enemies).toHaveLength(1);
      expect(s.enemies[0].name).toBe('Slime');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  resolveHit — damage calculation
  // ═══════════════════════════════════════════════════════════════════════

  describe('resolveHit — damage calculation', () => {
    it('crit for centre 20 % (0.4 – 0.6)', () => {
      var c = makeEngine();
      expect(c.resolveHit(0.4).result).toBe('crit');
      expect(c.resolveHit(0.5).result).toBe('crit');
      expect(c.resolveHit(0.59).result).toBe('crit');
      expect(c.resolveHit(0.4).multiplier).toBe(2);
    });

    it('normal for middle 40 % (0.2 – 0.4  and  0.6 – 0.8)', () => {
      var c = makeEngine();
      expect(c.resolveHit(0.2).result).toBe('normal');
      expect(c.resolveHit(0.3).result).toBe('normal');
      expect(c.resolveHit(0.39).result).toBe('normal');
      expect(c.resolveHit(0.61).result).toBe('normal');
      expect(c.resolveHit(0.7).result).toBe('normal');
      expect(c.resolveHit(0.8).result).toBe('normal');
      expect(c.resolveHit(0.5).multiplier).toBe(2);
      expect(c.resolveHit(0.3).multiplier).toBe(1);
    });

    it('miss for outer 40 % (< 0.2  or  > 0.8)', () => {
      var c = makeEngine();
      expect(c.resolveHit(0).result).toBe('miss');
      expect(c.resolveHit(0.1).result).toBe('miss');
      expect(c.resolveHit(0.19).result).toBe('miss');
      expect(c.resolveHit(0.81).result).toBe('miss');
      expect(c.resolveHit(0.9).result).toBe('miss');
      expect(c.resolveHit(1).result).toBe('miss');
      expect(c.resolveHit(0.1).multiplier).toBe(0);
    });

    it('boundary points are inclusive on the inner edge', () => {
      var c = makeEngine();
      // 0.2 is NORMAL (lower bound of normal zone)
      expect(c.resolveHit(0.2).result).toBe('normal');
      // 0.4 is CRIT (lower bound of crit zone)
      expect(c.resolveHit(0.4).result).toBe('crit');
      // 0.6 is CRIT (upper bound of crit zone)
      expect(c.resolveHit(0.6).result).toBe('crit');
      // 0.8 is NORMAL (upper bound of normal zone)
      expect(c.resolveHit(0.8).result).toBe('normal');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  updateBar / stopBar
  // ═══════════════════════════════════════════════════════════════════════

  describe('timing bar mechanics', () => {
    it('moves right at speed 3 * dt', () => {
      var c = makeEngine();
      c.updateBar(0.1);
      expect(c.barPosition).toBeCloseTo(0.3);
      c.updateBar(0.1);
      expect(c.barPosition).toBeCloseTo(0.6);
    });

    it('reverses direction at upper bound', () => {
      var c = makeEngine();
      c.barPosition = 0.9;
      c.updateBar(0.1); // 0.9 + 0.3 = 1.2 → clamped to 1, reverse
      expect(c.barPosition).toBeCloseTo(1);
      c.updateBar(0.1); // 1.0 - 0.3 = 0.7
      expect(c.barPosition).toBeCloseTo(0.7);
    });

    it('reverses direction at lower bound', () => {
      var c = makeEngine();
      c.barPosition = 0.2;
      c.barDirection = -1;
      c.updateBar(0.1); // 0.2 - 0.3 = -0.1 → clamped to 0, reverse
      expect(c.barPosition).toBeCloseTo(0);
      c.updateBar(0.1); // 0 + 0.3 = 0.3
      expect(c.barPosition).toBeCloseTo(0.3);
    });

    it('stopBar captures and locks the position', () => {
      var c = makeEngine();
      c.barPosition = 0.42;
      var pos = c.stopBar();
      expect(pos).toBe(0.42);
      expect(c.barStopped).toBe(true);
      // Subsequent call returns null
      expect(c.stopBar()).toBeNull();
    });

    it('does not move when stopped', () => {
      var c = makeEngine();
      c.barPosition = 0.5;
      c.barStopped = true;
      c.updateBar(0.5);
      expect(c.barPosition).toBe(0.5);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  doAttack
  // ═══════════════════════════════════════════════════════════════════════

  describe('doAttack', () => {
    it('deals double damage on crit', () => {
      var c = makeEngine();
      c.barPosition = 0.5;
      c.barStopped = false;
      var r = c.doAttack();
      expect(r.result).toBe('crit');
      expect(r.damage).toBe(16); // 8 * 2
      expect(r.targetHp).toBe(4); // 20 - 16
    });

    it('deals normal damage (8) on normal hit', () => {
      var c = makeEngine();
      c.barPosition = 0.3;
      c.barStopped = false;
      var r = c.doAttack();
      expect(r.result).toBe('normal');
      expect(r.damage).toBe(8);
    });

    it('deals zero damage on miss', () => {
      var c = makeEngine();
      c.barPosition = 0.1;
      c.barStopped = false;
      var r = c.doAttack();
      expect(r.result).toBe('miss');
      expect(r.damage).toBe(0);
    });

    it('returns null if not player turn', () => {
      var c = makeEngine();
      c.turn = 'enemy';
      c.phase = 'enemy_turn';
      expect(c.doAttack()).toBeNull();
    });

    it('returns null if bar already stopped', () => {
      var c = makeEngine();
      c.barStopped = true;
      expect(c.doAttack()).toBeNull();
    });

    it('targets the first alive enemy by default', () => {
      var c = makeEngine(null, [
        { name: 'Slime', maxHp: 20, atk: 5 },
        { name: 'Bat', maxHp: 10, atk: 3 },
      ]);
      c.barPosition = 0.5;
      c.barStopped = false;
      var r = c.doAttack();
      expect(r.target).toBe('Slime');
      expect(c.enemies[0].hp).toBe(4); // 20 - 16
      expect(c.enemies[1].hp).toBe(10); // untouched
    });

    it('targets a specific enemy by index', () => {
      var c = makeEngine(null, [
        { name: 'Slime', maxHp: 20, atk: 5 },
        { name: 'Bat', maxHp: 10, atk: 3 },
      ]);
      c.barPosition = 0.5;
      c.barStopped = false;
      var r = c.doAttack(1);
      expect(r.target).toBe('Bat');
      expect(c.enemies[0].hp).toBe(20);
      expect(c.enemies[1].hp).toBe(0); // 10 - 16 clamped to 0
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Turn order
  // ═══════════════════════════════════════════════════════════════════════

  describe('turn order', () => {
    it('advances to enemy after attack', () => {
      var c = makeEngine();
      c.barPosition = 0.5;
      c.barStopped = false;
      c.doAttack();
      expect(c.turn).toBe('enemy');
      expect(c.phase).toBe('enemy_turn');
    });

    it('advances to enemy after defend', () => {
      var c = makeEngine();
      c.doDefend();
      expect(c.turn).toBe('enemy');
      expect(c.phase).toBe('enemy_turn');
    });

    it('advances to enemy after item use', () => {
      var c = makeEngine({ items: { Pozione: 1 } });
      c.useItem('Pozione');
      expect(c.turn).toBe('enemy');
    });

    it('advances to enemy after idea use', () => {
      var c = makeEngine();
      c.useIdea(0);
      expect(c.turn).toBe('enemy');
    });

    it('returns to player after enemy turn resolves', () => {
      var c = makeEngine();
      c.barPosition = 0.5;
      c.barStopped = false;
      c.doAttack();
      c.startEnemyTurn();
      c.resolveDodge();
      expect(c.turn).toBe('player');
      expect(c.phase).toBe('player_turn');
    });

    it('resets timing bar after enemy turn', () => {
      var c = makeEngine();
      c.barPosition = 0.5;
      c.barStopped = false;
      c.doAttack();
      c.startEnemyTurn();
      c.resolveDodge();
      expect(c.barPosition).toBe(0);
      expect(c.barStopped).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  doDefend
  // ═══════════════════════════════════════════════════════════════════════

  describe('doDefend', () => {
    it('sets defending flag and advances turn', () => {
      var c = makeEngine();
      var r = c.doDefend();
      expect(r.action).toBe('defend');
      expect(c.defending).toBe(true);
      expect(c.turn).toBe('enemy');
    });

    it('returns null if not player turn', () => {
      var c = makeEngine();
      c.turn = 'enemy';
      expect(c.doDefend()).toBeNull();
    });

    it('halves damage taken', () => {
      // Single enemy with atk=10 → total base = 10
      // 1 bullet aimed at centre → 1 hit → 10 damage
      // Defend → floor(10/2) = 5
      var c = makeEngine(null, [{ name: 'Slime', maxHp: 50, atk: 10 }]);
      c.doDefend();
      c.startEnemyTurn();
      c.numBullets = 1;
      c.bulletTargets = [{ x: 0, y: 0 }];
      var r = c.resolveDodge();
      expect(r.damage).toBe(5);
      expect(c.defending).toBe(false); // reset after resolving
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Victory condition
  // ═══════════════════════════════════════════════════════════════════════

  describe('victory condition', () => {
    it('triggers victory when enemy reaches 0 HP from attack', () => {
      var c = makeEngine(null, [{ name: 'Slime', maxHp: 1, atk: 5 }]);
      c.barPosition = 0.5;
      c.barStopped = false;
      c.doAttack();
      expect(c.phase).toBe('victory');
      expect(c.isActive()).toBe(false);
    });

    it('triggers victory when BombaAttrezzo kills last enemy', () => {
      var c = makeEngine(null, [{ name: 'Slime', maxHp: 20, atk: 5 }]);
      var r = c.useItem('BombaAttrezzo');
      expect(r.damage).toBe(30);
      expect(c.phase).toBe('victory');
      expect(c.isActive()).toBe(false);
    });

    it('triggers victory when idea kills last enemy', () => {
      var c = makeEngine(null, [{ name: 'Slime', maxHp: 4, atk: 5 }]);
      c.useIdea(0);
      expect(c.phase).toBe('victory');
    });

    it('reports zero-HP enemies in getState after victory', () => {
      var c = makeEngine(null, [{ name: 'Slime', maxHp: 1, atk: 5 }]);
      c.barPosition = 0.5;
      c.barStopped = false;
      c.doAttack();
      var s = c.getState();
      expect(s.enemies[0].hp).toBe(0);
      expect(s.phase).toBe('victory');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Defeat condition
  // ═══════════════════════════════════════════════════════════════════════

  describe('defeat condition', () => {
    it('triggers defeat when player HP reaches 0 from bullet hell', () => {
      // Player HP = 20, enemy atk = 30, centre hit → 30 damage → HP = 0
      var c = makeEngine(null, [{ name: 'Slime', maxHp: 50, atk: 30 }]);
      c.barPosition = 0.5;
      c.barStopped = false;
      c.doAttack();
      c.startEnemyTurn();
      c.numBullets = 1;
      c.bulletTargets = [{ x: 0, y: 0 }];
      var r = c.resolveDodge();
      expect(r.damage).toBe(30);
      expect(c.playerHp).toBe(0);
      expect(c.phase).toBe('defeat');
      expect(c.isActive()).toBe(false);
    });

    it('getState shows defeat phase and zero HP', () => {
      var c = makeEngine(null, [{ name: 'Slime', maxHp: 50, atk: 30 }]);
      c.barPosition = 0.5;
      c.barStopped = false;
      c.doAttack();
      c.startEnemyTurn();
      c.numBullets = 1;
      c.bulletTargets = [{ x: 0, y: 0 }];
      c.resolveDodge();
      var s = c.getState();
      expect(s.playerHp).toBe(0);
      expect(s.phase).toBe('defeat');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Item usage
  // ═══════════════════════════════════════════════════════════════════════

  describe('useItem', () => {
    it('heals player with Pozione (+10 HP)', () => {
      var c = makeEngine({ items: { Pozione: 2 } });
      c.playerHp = 10;
      var r = c.useItem('Pozione');
      expect(r.item).toBe('Pozione');
      expect(r.healed).toBe(10);
      expect(c.playerHp).toBe(20);
      expect(c.items.Pozione).toBe(1);
    });

    it('does not overheal beyond maxHp', () => {
      var c = makeEngine({ items: { SuperPozione: 1 } });
      c.playerHp = 18;
      c.useItem('SuperPozione');
      expect(c.playerHp).toBe(20);
    });

    it('damages enemy with BombaAttrezzo', () => {
      var c = makeEngine(null, [{ name: 'Slime', maxHp: 50, atk: 5 }]);
      var r = c.useItem('BombaAttrezzo');
      expect(r.item).toBe('BombaAttrezzo');
      expect(r.damage).toBe(30);
      expect(c.enemies[0].hp).toBe(20); // 50 - 30
      expect(c.items.BombaAttrezzo).toBe(0);
    });

    it('returns null for unknown item', () => {
      var c = makeEngine();
      expect(c.useItem('Pizza')).toBeNull();
    });

    it('returns null for exhausted item', () => {
      var c = makeEngine({ items: { Pozione: 0 } });
      expect(c.useItem('Pozione')).toBeNull();
    });

    it('returns null if not player turn', () => {
      var c = makeEngine();
      c.turn = 'enemy';
      expect(c.useItem('Pozione')).toBeNull();
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Idea usage
  // ═══════════════════════════════════════════════════════════════════════

  describe('useIdea', () => {
    it('deals damage based on idea baseAtk', () => {
      var c = makeEngine();
      var r = c.useIdea(0); // Fiamma Iniziale — baseAtk = 4
      expect(r.action).toBe('idea');
      expect(r.idea).toBe('Fiamma Iniziale');
      expect(r.damage).toBe(4);
      expect(c.enemies[0].hp).toBe(16); // 20 - 4
    });

    it('uses second idea if index is 1', () => {
      var c = makeEngine();
      var r = c.useIdea(1); // Goccia Sorgente — baseAtk = 2
      expect(r.damage).toBe(2);
      expect(c.enemies[0].hp).toBe(18);
    });

    it('returns null for invalid idea index', () => {
      var c = makeEngine();
      expect(c.useIdea(99)).toBeNull();
    });

    it('returns null for out-of-range index', () => {
      var c = makeEngine();
      expect(c.useIdea(-1)).toBeNull();
    });

    it('returns null if not player turn', () => {
      var c = makeEngine();
      c.turn = 'enemy';
      expect(c.useIdea(0)).toBeNull();
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Dodge / bullet-hell resolution
  // ═══════════════════════════════════════════════════════════════════════

  describe('dodge / bullet-hell resolution', () => {
    it('hits player when bullet targets centre and player is at centre', () => {
      var c = makeEngine(null, [{ name: 'Slime', maxHp: 50, atk: 10 }]);
      c.turn = 'enemy';
      c.startEnemyTurn();
      c.numBullets = 1;
      c.bulletTargets = [{ x: 0, y: 0 }];
      c.dodgeX = 0;
      c.dodgeY = 0;
      var r = c.resolveDodge();
      expect(r.hits).toBe(1);
      expect(c.playerHp).toBe(10); // 20 - 10
    });

    it('avoids damage when dodged away from bullets', () => {
      var c = makeEngine(null, [{ name: 'Slime', maxHp: 50, atk: 10 }]);
      c.turn = 'enemy';
      c.startEnemyTurn();
      c.numBullets = 1;
      c.bulletTargets = [{ x: 1, y: 1 }];
      c.dodgeX = -1;
      c.dodgeY = -1;
      var r = c.resolveDodge();
      expect(r.hits).toBe(0);
      expect(c.playerHp).toBe(20);
    });

    it('updateDodge clamps position to [-1, 1]', () => {
      var c = makeEngine();
      c.dodgeActive = true;
      c.updateDodge(5, -3);
      expect(c.dodgeX).toBe(1);
      expect(c.dodgeY).toBe(-1);
    });

    it('updateDodge is a no-op when dodge is not active', () => {
      var c = makeEngine();
      c.dodgeActive = false;
      c.updateDodge(1, 1);
      expect(c.dodgeX).toBe(0);
      expect(c.dodgeY).toBe(0);
    });

    it('returns null if resolveDodge called when not active', () => {
      var c = makeEngine();
      expect(c.resolveDodge()).toBeNull();
    });

    it('multiple bullets each contribute to damage', () => {
      // 2 bullets, both hit centre, total atk = 10
      // damage per bullet = 10 / 2 = 5
      // 2 hits → round(2 * 5) = 10
      var c = makeEngine(null, [{ name: 'Slime', maxHp: 50, atk: 10 }]);
      c.turn = 'enemy';
      c.startEnemyTurn();
      c.numBullets = 2;
      c.bulletTargets = [
        { x: 0, y: 0 },
        { x: 0.1, y: -0.1 },
      ];
      c.dodgeX = 0;
      c.dodgeY = 0;
      var r = c.resolveDodge();
      expect(r.hits).toBe(2);
      expect(r.damage).toBe(10); // round(2 * 5)
      expect(c.playerHp).toBe(10);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Utility
  // ═══════════════════════════════════════════════════════════════════════

  describe('getItems and getItemDefinitions', () => {
    it('getItems returns a shallow copy of the item counts', () => {
      var c = makeEngine();
      var items = c.getItems();
      expect(items.Pozione).toBe(2);
      expect(items.SuperPozione).toBe(1);
      expect(items.BombaAttrezzo).toBe(1);
    });

    it('getItemDefinitions returns static defs', () => {
      var defs = CombatEngine.getItemDefinitions();
      expect(defs).toHaveLength(3);
      var names = defs.map(function (d) { return d.name; }).sort();
      expect(names).toEqual(['BombaAttrezzo', 'Pozione', 'SuperPozione']);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Integration: a full combat round
  // ═══════════════════════════════════════════════════════════════════════

  describe('full combat round', () => {
    it('player attacks, enemy attacks, back to player', () => {
      var c = makeEngine(null, [{ name: 'Slime', maxHp: 30, atk: 5 }]);

      // Player turn — attack (crit)
      c.barPosition = 0.5;
      c.barStopped = false;
      c.doAttack();
      expect(c.enemies[0].hp).toBe(14); // 30 - 16

      // Enemy turn — 1 bullet at centre, player at centre
      c.startEnemyTurn();
      c.numBullets = 1;
      c.bulletTargets = [{ x: 0, y: 0 }];
      c.dodgeX = 0;
      c.dodgeY = 0;
      c.resolveDodge();
      expect(c.playerHp).toBe(15); // 20 - 5

      // Back to player
      expect(c.turn).toBe('player');
      expect(c.phase).toBe('player_turn');

      // Second attack (normal)
      c.barPosition = 0.3;
      c.barStopped = false;
      c.doAttack();
      expect(c.enemies[0].hp).toBe(6); // 14 - 8
    });
  });
});

(function () {
  'use strict';

  // ── Color helpers ──────────────────────────────────────────────────────────
  var C_AZZURRO = (typeof COLORS !== 'undefined' && COLORS.AZZURRO) || '#66c1bf';
  var C_NERO_STR = (typeof COLORS !== 'undefined' && COLORS.NERO) || '#302d2e';
  var C_NERO = parseInt(C_NERO_STR.slice(1), 16); // hex number for Phaser fill

  // ── Constructor ────────────────────────────────────────────────────────────

  function Combat(scene, player, inventory, enemyConfig) {
    this.scene = scene;
    this.player = player;
    this.inventory = inventory;
    this.enemyConfig = enemyConfig;

    // Combat state
    this.turn = 'player';
    this.defending = false;
    this.phase2 = false;
    this.gameOver = false;
    this.dropAmount = 0;

    // Tracking for cleanup
    this._elements = [];
    this._timers = [];
    this._hpFill = null;
    this._menuText = null;
    this._statusText = null;
    this._playerHpText = null;
    this._hpBarX = 0;
    this._hpBarY = 0;
    this._hpBarW = 0;
    this._hpBarH = 0;
  }

  // ── Static default enemy configs ───────────────────────────────────────────

  Combat.ENEMY_K_BASE = {
    hp: 2,
    maxHp: 2,
    atk: 1,
    name: 'K',
    glyph: 'K',
    isBoss: false
  };

  Combat.ENEMY_K_STRONG = {
    hp: 3,
    maxHp: 3,
    atk: 2,
    name: 'K',
    glyph: 'K',
    isBoss: false
  };

  Combat.BOSS_K = {
    hp: 8,
    maxHp: 8,
    atk: 2,
    name: 'Guardiano K',
    glyph: 'K',
    isBoss: true,
    phase2Atk: 3
  };

  // ── start() — create combat UI overlay ─────────────────────────────────────

  Combat.prototype.start = function () {
    var scene = this.scene;
    var w = scene.cameras.main.width;
    var h = scene.cameras.main.height;

    // Full-canvas semi-transparent overlay
    var overlay = scene.add.rectangle(w / 2, h / 2, w, h, C_NERO, 0.3);
    overlay.setDepth(100);
    this._elements.push(overlay);

    // Enemy glyph + name (top-center)
    var enemyLabel = scene.add.text(
      w / 2, 20,
      this.enemyConfig.glyph + ' ' + this.enemyConfig.name,
      {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: C_AZZURRO,
        align: 'center'
      }
    );
    enemyLabel.setOrigin(0.5, 0).setDepth(101);
    this._elements.push(enemyLabel);

    // Enemy HP bar background (top-center)
    this._hpBarW = 120;
    this._hpBarH = 12;
    this._hpBarX = (w - this._hpBarW) / 2;
    this._hpBarY = 45;

    var hpBg = scene.add.rectangle(
      w / 2, this._hpBarY + this._hpBarH / 2,
      this._hpBarW, this._hpBarH,
      0x333333
    );
    hpBg.setDepth(101);
    this._elements.push(hpBg);

    // Enemy HP bar fill (red)
    var hpRatio = this.enemyConfig.hp / this.enemyConfig.maxHp;
    hpRatio = Math.max(0, Math.min(1, hpRatio));

    this._hpFill = scene.add.rectangle(
      this._hpBarX + (this._hpBarW * hpRatio) / 2,
      this._hpBarY + this._hpBarH / 2,
      this._hpBarW * hpRatio,
      this._hpBarH,
      0xff0000
    );
    this._hpFill.setOrigin(0, 0.5).setDepth(102);
    this._elements.push(this._hpFill);

    // Player HP text (bottom-left)
    this._playerHpText = scene.add.text(
      10, h - 40,
      'HP: ' + this.player.hp + '/' + this.player.maxHp,
      {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: C_AZZURRO
      }
    );
    this._playerHpText.setDepth(101);
    this._elements.push(this._playerHpText);

    // Action menu (bottom-center)
    this._showMenu();
  };

  // ── _showMenu() — display action prompt ────────────────────────────────────

  Combat.prototype._showMenu = function () {
    var scene = this.scene;
    var w = scene.cameras.main.width;
    var h = scene.cameras.main.height;

    // Destroy previous menu text if it exists
    if (this._menuText) {
      this._menuText.destroy();
    }

    this._menuText = scene.add.text(
      w / 2, h - 20,
      'Z = ATTACCA | X = DIFENDI | C = POZIONE',
      {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: C_AZZURRO,
        align: 'center'
      }
    );
    this._menuText.setOrigin(0.5, 1).setDepth(101);
    this._elements.push(this._menuText);
  };

  // ── _showStatus() — show floating status text ──────────────────────────────

  Combat.prototype._showStatus = function (text, duration) {
    var scene = this.scene;
    var w = scene.cameras.main.width;
    var h = scene.cameras.main.height;
    duration = duration || 1000;

    // Destroy previous status text
    if (this._statusText) {
      var oldIdx = this._elements.indexOf(this._statusText);
      if (oldIdx !== -1) this._elements.splice(oldIdx, 1);
      this._statusText.destroy();
      this._statusText = null;
    }

    this._statusText = scene.add.text(
      w / 2, h / 2,
      text,
      {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#ffffff',
        align: 'center'
      }
    );
    this._statusText.setOrigin(0.5, 0.5).setDepth(103);
    this._elements.push(this._statusText);

    // Auto-destroy after duration
    var self = this;
    var timer = scene.time.delayedCall(duration, function () {
      if (self._statusText) {
        var idx = self._elements.indexOf(self._statusText);
        if (idx !== -1) self._elements.splice(idx, 1);
        self._statusText.destroy();
        self._statusText = null;
      }
    });
    this._timers.push(timer);
  };

  // ── playerAction() — handle player's chosen action ─────────────────────────

  Combat.prototype.playerAction = function (action) {
    if (this.gameOver || this.turn !== 'player') return;

    if (action === 'attack') {
      this.enemyConfig.hp -= 1;
      this._updateHPBar();
      this._showStatus('Colpito!', 800);

      if (this.enemyConfig.hp <= 0) {
        this.end(true);
        return;
      }
    } else if (action === 'defend') {
      this.defending = true;
      this._showStatus('In difesa!', 800);
    } else if (action === 'potion') {
      if (this.inventory.potions > 0) {
        this.inventory.usePotion(this.player);
        this._updatePlayerHpText();
        this._showStatus('Pozione usata! +1 HP', 800);
      } else {
        this._showStatus('Nessuna pozione!', 800);
      }
    }

    // Check phase2 for boss (triggers when HP drops to half or below)
    if (
      this.enemyConfig.isBoss &&
      !this.phase2 &&
      this.enemyConfig.hp <= this.enemyConfig.maxHp / 2
    ) {
      this.phase2 = true;
      this._showStatus('Il boss si infuria! ATK aumentato!', 1200);
    }

    // Enemy turn after 1s delay
    this.turn = 'enemy';
    var self = this;
    var timer = this.scene.time.delayedCall(1000, function () {
      self.enemyTurn();
    });
    this._timers.push(timer);
  };

  // ── enemyTurn() — enemy attacks the player ─────────────────────────────────

  Combat.prototype.enemyTurn = function () {
    if (this.gameOver) return;

    var damage;
    var statusMsg;

    if (this.defending) {
      damage = 0;
      this.defending = false;
      statusMsg = 'Bloccato!';
    } else {
      damage = this.phase2 ? this.enemyConfig.phase2Atk : this.enemyConfig.atk;

      if (this.phase2) {
        // Boss phase2: hits twice
        this.player.takeDamage(damage);
        this.player.takeDamage(damage);
        statusMsg = 'Attacco nemico! -' + (damage * 2) + ' HP';
      } else {
        this.player.takeDamage(damage);
        statusMsg = 'Attacco nemico! -' + damage + ' HP';
      }
    }

    this._showStatus(statusMsg, 800);
    this._updatePlayerHpText();

    // Check if player died
    if (this.player.hp <= 0 || !this.player.isAlive()) {
      this.end(false);
      return;
    }

    // Back to player's turn
    this.turn = 'player';
    this._showMenu();
  };

  // ── _updateHPBar() — refresh enemy HP bar width ────────────────────────────

  Combat.prototype._updateHPBar = function () {
    if (!this._hpFill) return;
    var hpRatio = this.enemyConfig.hp / this.enemyConfig.maxHp;
    hpRatio = Math.max(0, Math.min(1, hpRatio));
    this._hpFill.setSize(this._hpBarW * hpRatio, this._hpBarH);
    this._hpFill.setX(this._hpBarX + (this._hpBarW * hpRatio) / 2);
  };

  // ── _updatePlayerHpText() — refresh player HP display ──────────────────────

  Combat.prototype._updatePlayerHpText = function () {
    if (this._playerHpText) {
      this._playerHpText.setText(
        'HP: ' + this.player.hp + '/' + this.player.maxHp
      );
    }
  };

  // ── end() — finish combat (victory or defeat) ──────────────────────────────

  Combat.prototype.end = function (victory) {
    if (this.gameOver) return;
    this.gameOver = true;
    this.dropAmount = 0;

    if (victory) {
      if (this.enemyConfig.isBoss) {
        this.dropAmount = Phaser.Math.Between(5, 9);
      } else {
        this.dropAmount = Phaser.Math.Between(1, 3);
      }
      this.inventory.addCoins(this.dropAmount);
      this._showStatus('VITTORIA! +' + this.dropAmount + ' monete', 2000);
    } else {
      this._showStatus('SCONFITTA...', 2000);
    }

    // Emit combat end event
    this.scene.events.emit('combat:end', {
      victory: victory,
      dropAmount: victory ? this.dropAmount : 0
    });

    // Auto-destroy UI after 2s
    var self = this;
    var timer = this.scene.time.delayedCall(2000, function () {
      self.destroy();
    });
    this._timers.push(timer);
  };

  // ── destroy() — clean up all combat UI and timers ──────────────────────────

  Combat.prototype.destroy = function () {
    // Cancel all timers
    for (var i = 0; i < this._timers.length; i++) {
      if (this._timers[i] && typeof this._timers[i].remove === 'function') {
        this._timers[i].remove();
      }
    }
    this._timers = [];

    // Destroy all tracked UI elements
    for (var j = 0; j < this._elements.length; j++) {
      if (this._elements[j] && typeof this._elements[j].destroy === 'function') {
        this._elements[j].destroy();
      }
    }
    this._elements = [];

    // Nullify references
    this._hpFill = null;
    this._menuText = null;
    this._statusText = null;
    this._playerHpText = null;
  };

  // ── Export ─────────────────────────────────────────────────────────────────

  if (typeof window !== 'undefined') {
    window.Combat = Combat;
  }
})();

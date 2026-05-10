var BootScene = (function () {
  'use strict';

  function BootScene() {
    Phaser.Scene.call(this, { key: 'BootScene' });
  }

  BootScene.prototype = Object.create(Phaser.Scene.prototype);
  BootScene.prototype.constructor = BootScene;

  BootScene.prototype.create = function () {
    var self = this;
    var w = this.scale.width;
    var h = this.scale.height;

    // Show title while loading
    this.add.text(w / 2, h / 2 - 40, 'Castrum Lauri', {
      fontSize: Math.max(Math.floor(h / 12), 24) + 'px',
      color: '#302d2e',
      fontFamily: 'QSci'
    }).setOrigin(0.5);

    this.add.text(w / 2, h / 2 + 20, 'Caricamento...', {
      fontSize: Math.max(Math.floor(h / 20), 16) + 'px',
      color: '#66c1bf',
      fontFamily: 'QSci'
    }).setOrigin(0.5);

    // Load fonts with 5s timeout
    var timeout = setTimeout(function () {
      self.scene.start('BorgoScene');
    }, 5000);

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        clearTimeout(timeout);
        self.scene.start('BorgoScene');
      });
    } else {
      // Fallback: wait and proceed
      setTimeout(function () {
        clearTimeout(timeout);
        self.scene.start('BorgoScene');
      }, 1000);
    }
  };

  return BootScene;
})();

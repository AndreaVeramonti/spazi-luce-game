// main.js — Phaser Game Configuration
// Must be loaded LAST (all other JS files first)

(function () {
  'use strict';

  // Inject @font-face for QSciIcon
  var style = document.createElement('style');
  style.textContent = [
    '@font-face { font-family: "QSciIcon"; src: url("data:application/x-font-opentype;base64,' + QSCI_ICON_B64 + '") format("opentype"); font-weight: normal; font-style: normal; }',
    '@font-face { font-family: "QSci"; src: url("data:application/x-font-opentype;base64,' + QSCI_B64 + '") format("opentype"); font-weight: normal; font-style: normal; }'
  ].join('\n');
  document.head.appendChild(style);

  var config = {
    type: Phaser.AUTO,
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH
    },
    backgroundColor: '#f6f5ee',
    roundPixels: true,
    scene: [BootScene, BorgoScene, BagnereScene, SelvaScene, MonteGemuloScene]
  };

  var game = new Phaser.Game(config);

  // Handle game pause when tab loses focus
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      game.loop.sleep();
    } else {
      game.loop.wake();
    }
  });

  window.Game = game;
})();

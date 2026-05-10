(function() {
    const style = document.createElement('style');
    style.textContent =
        "@font-face { font-family: 'QSciIcon'; src: url(data:font/otf;base64," +
        QSCI_ICON_B64 + "); }" +
        "@font-face { font-family: 'QSci'; src: url(data:font/otf;base64," +
        QSCI_B64 + "); }";
    document.head.appendChild(style);
})();

var GAME_W = window.innerWidth;
var GAME_H = window.innerHeight;

const config = {
    type: Phaser.AUTO,
    width: GAME_W,
    height: GAME_H,
    roundPixels: true,
    parent: 'game-container',
    backgroundColor: '#f6f5ee',
    debug: false,
    scene: [BootScene, HubScene, AttrezzotecaScene, OrtoScene, FonteScene, TrasformazioneScene, PensatoioScene, EndingScene, HUDScene, PauseMenuScene],
    scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: GAME_W,
        height: GAME_H
    }
};

const game = new Phaser.Game(config);

// Task 2 — Font loading + palette (glyph-to-sprite)

var FontLoader = (function () {
  'use strict';

  var _fontsLoaded = false;

  function loadFonts() {
    if (_fontsLoaded) return Promise.resolve();

    return new Promise(function (resolve) {
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () {
          _fontsLoaded = true;
          resolve();
        });
      } else {
        // Fallback for older browsers: wait 1s
        setTimeout(function () {
          _fontsLoaded = true;
          resolve();
        }, 1000);
      }
    });
  }

  function glyphToSprite(char, size, color) {
    // Default values
    size = size || 16;
    color = color || '#f6f5ee';
    char = char || '@';

    // Create offscreen canvas
    var canvas;
    try {
      canvas = new OffscreenCanvas(size, size);
    } catch (e) {
      canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
    }

    var ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    // Clear
    ctx.clearRect(0, 0, size, size);

    // Draw glyph centered
    var fontSize = Math.floor(size * 0.85);
    ctx.font = fontSize + 'px "QSciIcon"';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(char, size / 2, size / 2 + Math.floor(fontSize * 0.05));

    return canvas;
  }

  function isReady() {
    return _fontsLoaded;
  }

  return {
    loadFonts: loadFonts,
    glyphToSprite: glyphToSprite,
    isReady: isReady
  };
})();

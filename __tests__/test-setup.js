/**
 * Spazi Luce — Test Setup
 * ========================
 * Browser API mocks for Vitest/jsdom environment.
 * Mocks are applied via `window` (all game code uses globals).
 */

// ── OffscreenCanvas Mock ────────────────────────────────────────────────────

if (typeof OffscreenCanvas === 'undefined') {
  globalThis.OffscreenCanvas = function (w, h) {
    const canvas = globalThis.document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  };
}

// ── Canvas 2D Context Mock ──────────────────────────────────────────────────
// jsdom provides Canvas with getContext('2d') returning null by default.
// We patch it so game code can call getContext('2d') safely.

const origGetContext = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (type, ...args) {
  if (type === '2d') {
    let ctx = null;
    try {
      ctx = origGetContext && origGetContext.call(this, type, ...args);
    } catch (e) {
      // jsdom throws "Not implemented" — fall through to mock
    }
    if (ctx) return ctx;
    // Return a minimal mock if jsdom doesn't provide a real context
    const mockCtx = {
      canvas: this,
      clearRect: () => {},
      fillRect: () => {},
      fillText: () => {},
      drawImage: () => {},
      measureText: () => ({ width: 8 }),
      set fillStyle(v) { this._fillStyle = v; },
      get fillStyle() { return this._fillStyle || '#000'; },
      set font(v) { this._font = v; },
      get font() { return this._font || '16px sans-serif'; },
      set textAlign(v) { this._textAlign = v; },
      get textAlign() { return this._textAlign || 'start'; },
      set textBaseline(v) { this._textBaseline = v; },
      get textBaseline() { return this._textBaseline || 'alphabetic'; },
    };
    this._mockCtx = mockCtx;
    return mockCtx;
  }
  return origGetContext ? origGetContext.call(this, type, ...args) : null;
};

// jsdom doesn't support toDataURL properly. Override on prototype.
HTMLCanvasElement.prototype.toDataURL = function () {
  return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
};

// Also patch on OffscreenCanvas mock return values
const origCreateElement = document.createElement.bind(document);
document.createElement = function (tagName, ...args) {
  const el = origCreateElement(tagName, ...args);
  if (tagName === 'canvas') {
    el.toDataURL = HTMLCanvasElement.prototype.toDataURL;
  }
  return el;
};

// ── AudioContext Mock ───────────────────────────────────────────────────────

class AudioContextMock {
  constructor() {
    this.state = 'running';
    this.sampleRate = 44100;
    this.currentTime = 0;
    this._onstatechange = null;
  }

  get onstatechange() { return this._onstatechange; }
  set onstatechange(fn) { this._onstatechange = fn; }

  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  close() { this.state = 'closed'; return Promise.resolve(); }

  createBuffer(channels, length, sampleRate) {
    return {
      sampleRate,
      length,
      numberOfChannels: channels,
      getChannelData() { return new Float32Array(length); },
    };
  }

  createBufferSource() {
    return {
      buffer: null,
      loop: false,
      connect: () => {},
      start: () => {},
      stop: () => {},
    };
  }

  createOscillator() {
    return {
      type: 'square',
      frequency: { value: 440, setValueAtTime: () => {}, linearRampToValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
      detune: { value: 0 },
      connect: () => {},
      start: () => {},
      stop: () => {},
    };
  }

  createGain() {
    return {
      gain: { value: 1, setValueAtTime: () => {}, linearRampToValueAtTime: () => {}, cancelScheduledValues: () => {} },
      connect: () => {},
    };
  }

  createBiquadFilter() {
    return {
      type: 'lowpass',
      frequency: { value: 1000, setValueAtTime: () => {} },
      connect: () => {},
    };
  }

  createAnalyser() {
    return {
      fftSize: 2048,
      frequencyBinCount: 1024,
      connect: () => {},
      getByteTimeDomainData: () => {},
    };
  }
}

if (typeof AudioContext === 'undefined') {
  globalThis.AudioContext = AudioContextMock;
}
if (typeof webkitAudioContext === 'undefined') {
  globalThis.webkitAudioContext = AudioContextMock;
}

// ── localStorage Mock ───────────────────────────────────────────────────────

const localStorageStore = {};
const localStorageMock = {
  getItem: (key) => {
    return key in localStorageStore ? localStorageStore[key] : null;
  },
  setItem: (key, value) => {
    localStorageStore[key] = String(value);
  },
  removeItem: (key) => {
    delete localStorageStore[key];
  },
  clear: () => {
    Object.keys(localStorageStore).forEach(k => delete localStorageStore[k]);
  },
  get length() {
    return Object.keys(localStorageStore).length;
  },
  key: (index) => {
    return Object.keys(localStorageStore)[index] || null;
  },
};

Object.defineProperty(globalThis, 'localStorage', {
  value: localStorageMock,
  writable: true,
  configurable: true,
});

// ── document.fonts Mock ─────────────────────────────────────────────────────

if (!document.fonts) {
  const fontLoadPromise = Promise.resolve();
  const fontSet = new Set(['QSci', 'QSciIcon']);

  const fontFaceMock = {
    family: 'mock',
    style: 'normal',
    weight: '400',
    stretch: 'normal',
    status: 'loaded',
    load: () => Promise.resolve(),
  };

  document.fonts = {
    ready: fontLoadPromise,
    status: 'loaded',
    check: (font) => {
      const match = font.match(/['"]([^'"]+)['"]$/);
      const family = match ? match[1] : font.split(' ').pop();
      return fontSet.has(family);
    },
    load: (font) => {
      const match = font.match(/['"]([^'"]+)['"]$/);
      const family = match ? match[1] : font.split(' ').pop();
      if (!fontSet.has(family)) fontSet.add(family);
      return Promise.resolve([fontFaceMock]);
    },
    add: (face) => fontSet.add(face.family),
    has: (family) => fontSet.has(family),
    clear: () => fontSet.clear(),
    delete: (family) => fontSet.delete(family),
    forEach: (cb) => fontSet.forEach(cb),
    values: () => fontSet.values(),
    entries: () => fontSet.entries(),
    keys: () => fontSet.keys(),
    size: fontSet.size,
    [Symbol.iterator]: () => fontSet[Symbol.iterator](),
  };
}

// ── console.warn Mock (capture for assertions) ──────────────────────────────

const originalWarn = console.warn;
const warnMessages = [];
console.warn = function (...args) {
  warnMessages.push(args.join(' '));
  originalWarn.apply(console, args);
};

// ── Global Constants for tests ──────────────────────────────────────────────

globalThis.TILE_SIZE = 16;
globalThis.CANVAS_WIDTH = 320;
globalThis.CANVAS_HEIGHT = 240;
globalThis.SCALE = 3;

// ── Phaser stub (prevents ReferenceError in main.js) ────────────────────────

if (typeof Phaser === 'undefined') {
  globalThis.Phaser = {
    AUTO: 0,
    Scale: {
      FIT: 'fit',
      CENTER_BOTH: 'center_both',
    },
    Game: function () {},
    Display: {
      Color: {
        HexStringToColor: function (hex) {
          var intVal = parseInt(hex.replace('#', ''), 16);
          return { color: intVal, red: (intVal >> 16) & 0xFF, green: (intVal >> 8) & 0xFF, blue: intVal & 0xFF, alpha: 1 };
        },
      },
    },
    GameObjects: {
      Rectangle: function () {
        this.fillColor = 0;
        this.fillAlpha = 1;
        this.destroy = function () {};
        this.setFillStyle = function (color, alpha) {
          this.fillColor = color;
          if (alpha !== undefined) this.fillAlpha = alpha;
        };
      },
    },
    Scene: function () {},
  };
}

// ── Load source files as globals for tests ───────────────────────────────────

const srcFs = require('fs');
const srcPath = require('path');
const vm = require('vm');

const SOURCE_DIR = srcPath.resolve(__dirname, '../js');
const sourceFiles = [
  'constants.js',
  'font-loader.js',
  'systems/MapGenerator.js',
  'systems/TileRenderer.js',
  'systems/Player.js',
  'systems/Inventory.js',
  'systems/NPC.js',
  'scenes/BorgoScene.js'
];

sourceFiles.forEach(function (relPath) {
  var code = srcFs.readFileSync(srcPath.join(SOURCE_DIR, relPath), 'utf-8');
  vm.runInThisContext(code, srcPath.join(SOURCE_DIR, relPath));
});

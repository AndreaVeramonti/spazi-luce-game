var TILE_TYPES = Object.freeze({
  EMPTY: 0,
  FLOOR: 1,
  WALL: 2,
  GOAL: 3
});

var COLORS = Object.freeze({
  ROSSO: '#e63323',
  ROSA: '#f6b1a6',
  VERDE_CHIARO: '#cacc84',
  AZZURRO: '#66c1bf',
  CREMA: '#f6f5ee',
  VERDE: '#4a6741',
  NERO: '#302d2e'
});

function getColor(name) {
  return COLORS[name] || COLORS.NERO;
}

var GLYPHS = Object.freeze({
  PLAYER: '/',
  FOX: 'E',
  PIG: 'P',
  MONSTER: 'K',
  CHURCH: 'O',
  WATER: 'B',
  WHEAT: 'T',
  APPLE: 'G',
  HEART: 'r',
  CAULDRON: 'Z',
  TREE: 'f',
  LIGHTNING: 'v',
  FLAG: 'F',
  POTION: '2',
  COIN: '9'
});

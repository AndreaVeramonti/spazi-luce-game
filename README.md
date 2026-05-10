Spazi Luce
==========

Retro 8-bit Metroidvania sandbox game built with Phaser.js and the QSciIcon font.

Explore 6 unique spaces, collect tools to unlock new areas, battle bosses, collect Ideas, and discover the secrets of Spazi Luce.

Spaces
------
- STUDIO — Central hub with 4 NPCs and portals to all spaces
- ATTREZZOTECA — Bomberman-style grid combat. Reward: Martello
- FONTE — Side-scrolling pipe puzzles. Reward: Chiave Acqua
- TRASFORMAZIONE — 3-phase boss battle arena. Reward: Medaglia
- ORTO DEI PENSIERI — Pokemon-style garden. Reward: Raccoglitore
- PENSATOIO — Sensory puzzles + final boss

Controls
--------
- WASD / Arrow keys — movement
- SPACE — interact with NPCs / portals
- I — inventory
- P — Ideas (Pokedex-style)
- X — bomb / attack (in combat)
- E — rotate pipes (in FONTE)
- ESC — pause menu
- 1-4 — quick-use items

Tech
----
- Phaser.js 3.80.1 (HTML5 Canvas)
- Vanilla JavaScript (no bundler)
- Web Audio API for chiptune audio
- LocalStorage for save/load
- QSciIcon font for all sprites and glyphs
- Vitest for testing (882 tests)

Running
-------
```bash
python3 -m http.server 8080
# Open http://localhost:8080
```

Tests
-----
```bash
npx vitest run
```

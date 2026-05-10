/**
 * Spazi Luce — Audio Engine (Web Audio API)
 * ===========================================
 * Chiptune sound effects and music using oscillators only.
 * No pre-recorded audio files. Handles browser autoplay policy.
 *
 * Exposed as window.SoundManager — vanilla JS, no module system.
 *
 * @file
 */

(function () {
  'use strict';

  // ── Internal State ─────────────────────────────────────────────────────────

  /** @type {AudioContext|null} */
  var audioCtx = null;

  /** @type {GainNode|null} Master gain for all sounds. */
  var masterGain = null;

  /** @type {GainNode|null} Sub-gain for SFX channel. */
  var sfxGain = null;

  /** @type {GainNode|null} Sub-gain for music channel. */
  var musicGain = null;

  /** @type {boolean} Whether the audio system has been initialised. */
  var initialized = false;

  /** @type {boolean} Currently muted. */
  var muted = false;

  /** @type {number|null} Music playback timeout ID (for stopMusic). */
  var musicTimerId = null;

  /** @type {number|null} Music scheduling interval ID. */
  var musicIntervalId = null;

  /** @type {number} Current beat index in the active music pattern. */
  var musicBeatIndex = 0;

  /** @type {Array|null} Current music pattern being played. */
  var currentPattern = null;

  /** @type {number} Current music BPM. */
  var currentBPM = 120;

  /** @type {number} Stored music volume before mute. */
  var prevMusicVolume = 0.5;

  /** @type {number} Stored sfx volume before mute. */
  var prevSfxVolume = 0.7;

  /** @type {number} Current sfx volume (0-1). */
  var sfxVolume = 0.7;

  /** @type {number} Current music volume (0-1). */
  var musicVolume = 0.5;

  // ── Note Frequency Lookup ───────────────────────────────────────────────────

  /** Semitone offsets from C. */
  var SEMITONES = {
    'C': 0,  'C#': 1, 'Db': 1,
    'D': 2,  'D#': 3, 'Eb': 3,
    'E': 4,
    'F': 5,  'F#': 6, 'Gb': 6,
    'G': 7,  'G#': 8, 'Ab': 8,
    'A': 9,  'A#': 10, 'Bb': 10,
    'B': 11
  };

  /** Note names in chromatic order (for error messages). */
  var VALID_NOTES = Object.keys(SEMITONES).filter(function (n) { return n.length <= 2; });

  // ── SFX Definitions ────────────────────────────────────────────────────────

  /**
   * Pre-defined sound effects. Each is a function that schedules oscillator
   * nodes on the audio context.
   *
   * @type {Object<string, function>}
   */
  var sfxDefinitions = {};

  // ── Music Pattern Definitions ───────────────────────────────────────────────

  /**
   * Pre-defined music patterns. Each pattern is an object with:
   *   bpm     - Beats per minute
   *   notes   - Array of { note: string, duration: number } (duration in beats)
   *   type    - Oscillator type (default: 'square')
   *
   * @type {Object<string, {bpm: number, notes: Array, type: string}>}
   */
  var musicPatterns = {};

  // ═════════════════════════════════════════════════════════════════════════════
  // Initialization
  // ═════════════════════════════════════════════════════════════════════════════

  /**
   * Convert a note name (e.g. 'C4', 'F#3', 'Bb5') to its frequency in Hz.
   * Supports sharps (#) and flats (b) for notes C through B, octaves 2-6.
   *
   * @param {string} note - Note string (e.g. 'C4', 'F#3').
   * @returns {number} Frequency in Hz.
   */
  function noteToFreq(note) {
    if (!note || typeof note !== 'string') return 440;

    // Parse note name and optional accidental
    var match = note.match(/^([A-G])([#b])?(\d+)$/);
    if (!match) {
      console.warn('[SoundManager] Invalid note:', note);
      return 440;
    }

    var letter = match[1];
    var accidental = match[2] || '';
    var octave = parseInt(match[3], 10);
    var noteName = letter + accidental;

    var semitone = SEMITONES[noteName];
    if (semitone === undefined) {
      console.warn('[SoundManager] Unknown note:', note);
      return 440;
    }

    // MIDI note number: (octave + 1) * 12 + semitone
    // C4 = (4+1)*12 + 0 = 60, A4 = (4+1)*12 + 9 = 69
    var midi = (octave + 1) * 12 + semitone;
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  /**
   * Initialise the audio system. Creates AudioContext and gain nodes.
   * Must be called from a user interaction handler (click, keypress, etc.)
   * due to browser autoplay policy.
   *
   * Safe to call multiple times — subsequent calls are no-ops.
   *
   * @returns {boolean} True if initialised successfully.
   */
  function init() {
    if (initialized && audioCtx) return true;

    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();

      // Master gain node
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 1;
      masterGain.connect(audioCtx.destination);

      // SFX sub-gain
      sfxGain = audioCtx.createGain();
      sfxGain.gain.value = sfxVolume;
      sfxGain.connect(masterGain);

      // Music sub-gain
      musicGain = audioCtx.createGain();
      musicGain.gain.value = musicVolume;
      musicGain.connect(masterGain);

      initialized = true;

      // Resume if suspended (autoplay policy fallback)
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }

      return true;
    } catch (e) {
      console.warn('[SoundManager] Web Audio API not available:', e);
      return false;
    }
  }

  /**
   * Resume the AudioContext if it was suspended by the browser's autoplay policy.
   * Safe to call repeatedly.
   *
   * @returns {Promise<void>}
   */
  function resume() {
    if (!audioCtx) return Promise.resolve();
    if (audioCtx.state === 'suspended') {
      return audioCtx.resume();
    }
    return Promise.resolve();
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // Low-Level Playback
  // ═════════════════════════════════════════════════════════════════════════════

  /**
   * Play a single note using an oscillator.
   *
   * @param {number} freq     Frequency in Hz.
   * @param {number} duration Duration in seconds.
   * @param {string} [type='square'] Oscillator type (sine, square, sawtooth, triangle).
   * @param {number} [volume=0.3]   Volume 0.0-1.0.
   * @param {number} [delay=0]      Delay in seconds before playing.
   * @returns {OscillatorNode|null} The oscillator node, or null if not initialised.
   */
  function playNote(freq, duration, type, volume, delay) {
    if (!audioCtx || !sfxGain) {
      if (!init()) return null;
    }

    type = type || 'square';
    volume = (volume !== undefined ? volume : 0.3);
    delay = delay || 0;

    var startTime = audioCtx.currentTime + delay;
    var endTime = startTime + duration;

    var osc = audioCtx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    var noteGain = audioCtx.createGain();
    noteGain.gain.setValueAtTime(0, startTime);
    noteGain.gain.linearRampToValueAtTime(volume, startTime + 0.005);
    noteGain.gain.setValueAtTime(volume, endTime - 0.01);
    noteGain.gain.linearRampToValueAtTime(0.001, endTime);

    osc.connect(noteGain);
    noteGain.connect(sfxGain);

    osc.start(startTime);
    osc.stop(endTime);

    return osc;
  }

  /**
   * Play an arpeggio — a quick sequence of notes.
   *
   * @param {string[]} notes     Array of note names (e.g. ['C5','E5','G5']).
   * @param {number}   duration  Total duration in seconds (each note = duration / notes.length).
   * @param {string}   [type='square'] Oscillator type.
   * @param {number}   [volume=0.3]   Volume 0.0-1.0.
   */
  function playArpeggio(notes, duration, type, volume) {
    if (!audioCtx || !sfxGain) {
      if (!init()) return;
    }

    if (!notes || notes.length === 0) return;

    type = type || 'square';
    volume = (volume !== undefined ? volume : 0.3);
    var noteLen = duration / notes.length;

    for (var i = 0; i < notes.length; i++) {
      var freq = noteToFreq(notes[i]);
      if (freq > 0) {
        playNote(freq, noteLen * 0.9, type, volume, i * noteLen);
      }
    }
  }

  /**
   * Create and play a noise burst (for percussion-style effects).
   * @param {number} duration Duration in seconds.
   * @param {number} volume   Volume 0.0-1.0.
   * @param {number} [lowpass] Optional low-pass frequency cutoff.
   */
  function playNoise(duration, volume, lowpass) {
    if (!audioCtx || !sfxGain) {
      if (!init()) return;
    }

    var sampleRate = audioCtx.sampleRate;
    var bufferSize = Math.floor(sampleRate * duration);
    var buffer = audioCtx.createBuffer(1, bufferSize, sampleRate);
    var data = buffer.getChannelData(0);

    for (var i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    var source = audioCtx.createBufferSource();
    source.buffer = buffer;

    var startTime = audioCtx.currentTime;
    var endTime = startTime + duration;

    // Optional low-pass filter
    var node = source;
    if (lowpass && audioCtx.createBiquadFilter) {
      var filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(lowpass, startTime);
      node.connect(filter);
      node = filter;
    }

    var noiseGain = audioCtx.createGain();
    noiseGain.gain.setValueAtTime(volume, startTime);
    noiseGain.gain.linearRampToValueAtTime(0.001, endTime);

    node.connect(noiseGain);
    noiseGain.connect(sfxGain);

    source.start(startTime);
    source.stop(endTime);
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // Pre-Defined Sound Effects
  // ═════════════════════════════════════════════════════════════════════════════

  /**
   * Play a pre-defined sound effect by name.
   *
   * @param {string} name - SFX name (e.g. 'step', 'pickup').
   */
  function playSfx(name) {
    if (!audioCtx && !init()) return;
    if (muted) return;

    var fn = sfxDefinitions[name];
    if (fn) {
      fn();
    } else {
      console.warn('[SoundManager] Unknown SFX:', name);
    }
  }

  // ── Define all built-in SFX ─────────────────────────────────────────────────

  sfxDefinitions.sfxStep = function () {
    // Short click/pop — 60ms square wave burst
    playNote(800, 0.06, 'square', 0.15);
  };

  sfxDefinitions.sfxPickup = function () {
    // Rising tone sequence — C5 E5 G5 arpeggio
    playArpeggio(['C5', 'E5', 'G5'], 0.2, 'square', 0.25);
  };

  sfxDefinitions.sfxHit = function () {
    // Short noise burst — filtered noise + low tone
    playNoise(0.12, 0.3, 2000);
    playNote(150, 0.1, 'sawtooth', 0.25);
  };

  sfxDefinitions.sfxExplosion = function () {
    // Low rumble — descending frequency sweep + noise
    if (!audioCtx) return;
    var startTime = audioCtx.currentTime;

    var osc = audioCtx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, startTime);
    osc.frequency.exponentialRampToValueAtTime(30, startTime + 0.4);

    var gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.4, startTime);
    gain.gain.linearRampToValueAtTime(0.001, startTime + 0.5);

    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(startTime);
    osc.stop(startTime + 0.5);

    // Noise layer
    playNoise(0.4, 0.25, 500);
  };

  sfxDefinitions.sfxDoor = function () {
    // Sliding tone — frequency sweep up then back down
    if (!audioCtx) return;
    var startTime = audioCtx.currentTime;

    var osc = audioCtx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(200, startTime);
    osc.frequency.linearRampToValueAtTime(600, startTime + 0.15);
    osc.frequency.linearRampToValueAtTime(250, startTime + 0.3);

    var gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.01, startTime);
    gain.gain.linearRampToValueAtTime(0.3, startTime + 0.05);
    gain.gain.setValueAtTime(0.3, startTime + 0.2);
    gain.gain.linearRampToValueAtTime(0.001, startTime + 0.35);

    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(startTime);
    osc.stop(startTime + 0.35);
  };

  sfxDefinitions.sfxIdeaCollect = function () {
    // Magical chime — high sine arpeggio with shimmer
    playArpeggio(['C6', 'E6', 'G6', 'C7'], 0.35, 'sine', 0.2);
    // Add a second delayed arpeggio for shimmer effect
    setTimeout(function () {
      playArpeggio(['E6', 'G6', 'C7'], 0.2, 'sine', 0.1);
    }, 120);
  };

  sfxDefinitions.sfxBossRoar = function () {
    // Deep low roar — descending sawtooth with vibrato
    if (!audioCtx) return;
    var startTime = audioCtx.currentTime;

    var osc = audioCtx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(80, startTime);
    osc.frequency.exponentialRampToValueAtTime(35, startTime + 0.6);

    var gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.45, startTime);
    gain.gain.setValueAtTime(0.45, startTime + 0.3);
    gain.gain.linearRampToValueAtTime(0.001, startTime + 0.8);

    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(startTime);
    osc.stop(startTime + 0.8);

    // Sub-layer with slight detune for thickness
    var osc2 = audioCtx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(78, startTime);
    osc2.frequency.exponentialRampToValueAtTime(33, startTime + 0.6);

    var gain2 = audioCtx.createGain();
    gain2.gain.setValueAtTime(0.3, startTime);
    gain2.gain.linearRampToValueAtTime(0.001, startTime + 0.7);

    osc2.connect(gain2);
    gain2.connect(sfxGain);
    osc2.start(startTime);
    osc2.stop(startTime + 0.7);
  };

  sfxDefinitions.sfxHeal = function () {
    // Rising pleasant tone — C5 E5 G5 C6 sine arpeggio
    playArpeggio(['C5', 'E5', 'G5', 'C6'], 0.4, 'sine', 0.25);
  };

  sfxDefinitions.sfxError = function () {
    // Descending buzz — square wave, rapid frequency drop
    if (!audioCtx) return;
    var startTime = audioCtx.currentTime;

    var osc = audioCtx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(400, startTime);
    osc.frequency.exponentialRampToValueAtTime(80, startTime + 0.25);

    var gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.25, startTime);
    gain.gain.linearRampToValueAtTime(0.001, startTime + 0.3);

    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(startTime);
    osc.stop(startTime + 0.3);
  };

  sfxDefinitions.sfxMenuSelect = function () {
    // Short blip — 80ms sine blip
    playNote(880, 0.08, 'sine', 0.2);
  };

  // ── Extra SFX beyond the required 10 ────────────────────────────────────────

  sfxDefinitions.sfxCoin = function () {
    // Classic coin-pickup: two quick ascending notes
    playNote(988, 0.08, 'square', 0.2);
    setTimeout(function () {
      playNote(1319, 0.12, 'square', 0.2);
    }, 80);
  };

  sfxDefinitions.sfxJump = function () {
    // Quick ascending slide
    if (!audioCtx) return;
    var startTime = audioCtx.currentTime;
    var osc = audioCtx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(200, startTime);
    osc.frequency.linearRampToValueAtTime(800, startTime + 0.1);

    var gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.2, startTime);
    gain.gain.linearRampToValueAtTime(0.001, startTime + 0.12);
    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(startTime);
    osc.stop(startTime + 0.12);
  };

  // ═════════════════════════════════════════════════════════════════════════════
  // Music System
  // ═════════════════════════════════════════════════════════════════════════════

  /**
   * Internal: schedule the next beat of the current music pattern.
   */
  function scheduleNextBeat() {
    if (!audioCtx || !musicGain || !currentPattern) return;

    var pattern = currentPattern;
    var notes = pattern.notes;
    var type = pattern.type || 'square';
    var bpm = pattern.bpm || 120;
    var beatDuration = 60 / bpm; // seconds per beat

    if (musicBeatIndex >= notes.length) {
      musicBeatIndex = 0; // loop
    }

    var event = notes[musicBeatIndex];
    if (event) {
      var freq;
      if (typeof event.note === 'string') {
        freq = noteToFreq(event.note);
      } else if (typeof event.note === 'number') {
        freq = event.note;
      } else {
        freq = 0;
      }

      if (freq > 0 && event.rest !== true) {
        var noteDuration = (event.duration || 1) * beatDuration * 0.8;
        var noteVolume = (event.volume !== undefined ? event.volume : 0.2);

        var startTime = audioCtx.currentTime;
        var osc = audioCtx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, startTime);

        var noteGain = audioCtx.createGain();
        noteGain.gain.setValueAtTime(0, startTime);
        noteGain.gain.linearRampToValueAtTime(noteVolume, startTime + 0.005);
        noteGain.gain.setValueAtTime(noteVolume, startTime + noteDuration - 0.01);
        noteGain.gain.linearRampToValueAtTime(0.001, startTime + noteDuration);

        osc.connect(noteGain);
        noteGain.connect(musicGain);
        osc.start(startTime);
        osc.stop(startTime + noteDuration);
      }
    }

    musicBeatIndex++;
  }

  /**
   * Start playing a music pattern by name.
   * Stops any currently playing music first.
   *
   * @param {string} name - Pattern name (e.g. 'musicStudio').
   */
  function playMusic(name) {
    if (!audioCtx && !init()) return;

    // Stop current music
    stopMusic(0);

    var pattern = musicPatterns[name];
    if (!pattern) {
      console.warn('[SoundManager] Unknown music pattern:', name);
      return;
    }

    currentPattern = pattern;
    currentBPM = pattern.bpm || 120;
    musicBeatIndex = 0;

    var beatMs = 60000 / currentBPM;

    // Schedule the first beat immediately
    scheduleNextBeat();

    // Continue scheduling on each beat
    musicIntervalId = setInterval(function () {
      scheduleNextBeat();
    }, beatMs);
  }

  /**
   * Stop the currently playing music with optional fade-out.
   *
   * @param {number} [fadeOutMs=200] Fade-out duration in milliseconds (0 = instant).
   */
  function stopMusic(fadeOutMs) {
    fadeOutMs = (fadeOutMs !== undefined ? fadeOutMs : 200);

    if (musicIntervalId !== null) {
      clearInterval(musicIntervalId);
      musicIntervalId = null;
    }

    if (musicTimerId !== null) {
      clearTimeout(musicTimerId);
      musicTimerId = null;
    }

    if (fadeOutMs > 0 && audioCtx && musicGain) {
      // Fade out music gain
      var currentVol = musicGain.gain.value;
      musicGain.gain.cancelScheduledValues(audioCtx.currentTime);
      musicGain.gain.setValueAtTime(currentVol, audioCtx.currentTime);
      musicGain.gain.linearRampToValueAtTime(0.001, audioCtx.currentTime + fadeOutMs / 1000);

      // Restore volume after fade completes
      musicTimerId = setTimeout(function () {
        if (musicGain) {
          musicGain.gain.setValueAtTime(musicVolume, audioCtx.currentTime);
        }
        musicTimerId = null;
      }, fadeOutMs + 50);
    }

    currentPattern = null;
    musicBeatIndex = 0;
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // Volume Controls
  // ═════════════════════════════════════════════════════════════════════════════

  /**
   * Set the SFX volume.
   * @param {number} vol - Volume 0.0-1.0.
   */
  function setSfxVolume(vol) {
    sfxVolume = Math.max(0, Math.min(1, vol));
    if (sfxGain) {
      sfxGain.gain.setValueAtTime(sfxVolume, audioCtx.currentTime);
    }
  }

  /**
   * Set the music volume.
   * @param {number} vol - Volume 0.0-1.0.
   */
  function setMusicVolume(vol) {
    musicVolume = Math.max(0, Math.min(1, vol));
    if (musicGain) {
      musicGain.gain.setValueAtTime(musicVolume, audioCtx.currentTime);
    }
  }

  /**
   * Mute all audio. Stores current volumes for restore.
   */
  function mute() {
    if (muted) return;
    muted = true;
    prevMusicVolume = musicVolume;
    prevSfxVolume = sfxVolume;
    setMusicVolume(0);
    setSfxVolume(0);
  }

  /**
   * Unmute audio, restoring previous volume levels.
   */
  function unmute() {
    if (!muted) return;
    muted = false;
    setMusicVolume(prevMusicVolume);
    setSfxVolume(prevSfxVolume);
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // Music Pattern Definitions
  // ═════════════════════════════════════════════════════════════════════════════

  /**
   * Helper to create a rest event.
   * @param {number} beats Duration in beats.
   * @returns {{note: string, duration: number, rest: boolean}}
   */
  function rest(beats) {
    return { note: 'C4', duration: beats, rest: true };
  }

  // ── musicStudio — Calm ambient, C major pentatonic, 120 BPM ─────────────────
  musicPatterns.musicStudio = {
    bpm: 120,
    type: 'triangle',
    notes: [
      { note: 'C4', duration: 1 },
      { note: 'E4', duration: 1 },
      { note: 'G4', duration: 1 },
      { note: 'A4', duration: 0.5 },
      { note: 'G4', duration: 0.5 },
      { note: 'E4', duration: 1 },
      { note: 'D4', duration: 1 },
      { note: 'C4', duration: 0.5 },
      { note: 'D4', duration: 0.5 },
      { note: 'E4', duration: 1 },
      { note: 'G4', duration: 1 },
      { note: 'A4', duration: 1 },
      { note: 'C5', duration: 1 },
      { note: 'A4', duration: 0.5 },
      { note: 'G4', duration: 0.5 },
      { note: 'E4', duration: 1 },
      { note: 'D4', duration: 0.5 },
      { note: 'C4', duration: 0.5 },
      rest(1),
    ]
  };

  // ── musicAttrezzoteca — Driving rhythm, D minor, 140 BPM ───────────────────
  musicPatterns.musicAttrezzoteca = {
    bpm: 140,
    type: 'square',
    notes: [
      { note: 'D4', duration: 0.5 },
      { note: 'F4', duration: 0.5 },
      { note: 'A4', duration: 0.5 },
      { note: 'D5', duration: 0.5 },
      { note: 'A4', duration: 0.5 },
      { note: 'F4', duration: 0.5 },
      { note: 'E4', duration: 0.5 },
      { note: 'F4', duration: 0.5 },
      { note: 'G4', duration: 0.5 },
      { note: 'A4', duration: 0.5 },
      { note: 'G4', duration: 0.5 },
      { note: 'F4', duration: 0.5 },
      { note: 'E4', duration: 0.5 },
      { note: 'D4', duration: 1 },
      { note: 'A3', duration: 0.5 },
      { note: 'D4', duration: 0.5 },
    ]
  };

  // ── musicFonte — Flowing watery arpeggios, G major, 100 BPM ────────────────
  musicPatterns.musicFonte = {
    bpm: 100,
    type: 'triangle',
    notes: [
      { note: 'G4', duration: 0.5 },
      { note: 'B4', duration: 0.5 },
      { note: 'D5', duration: 0.5 },
      { note: 'G5', duration: 0.5 },
      { note: 'D5', duration: 0.5 },
      { note: 'B4', duration: 0.5 },
      { note: 'G4', duration: 0.5 },
      { note: 'B4', duration: 0.5 },
      { note: 'A4', duration: 0.5 },
      { note: 'D5', duration: 0.5 },
      { note: 'F#5', duration: 0.5 },
      { note: 'A5', duration: 0.5 },
      { note: 'F#5', duration: 0.5 },
      { note: 'D5', duration: 0.5 },
      { note: 'A4', duration: 0.5 },
      { note: 'D5', duration: 0.5 },
      { note: 'G4', duration: 0.25 },
      { note: 'B4', duration: 0.25 },
      { note: 'D5', duration: 0.25 },
      { note: 'G5', duration: 0.25 },
      { note: 'D5', duration: 0.25 },
      { note: 'B4', duration: 0.25 },
      { note: 'G4', duration: 0.25 },
      { note: 'B4', duration: 0.25 },
      { note: 'A4', duration: 0.25 },
      { note: 'D5', duration: 0.25 },
      { note: 'F#5', duration: 0.25 },
      { note: 'A5', duration: 0.25 },
      { note: 'F#5', duration: 0.25 },
      { note: 'D5', duration: 0.25 },
      { note: 'A4', duration: 0.25 },
      { note: 'D5', duration: 0.25 },
    ]
  };

  // ── musicTrasformazione — Intense battle theme, D harmonic minor, 160 BPM ──
  musicPatterns.musicTrasformazione = {
    bpm: 160,
    type: 'square',
    notes: [
      { note: 'D4', duration: 0.25 },
      { note: 'D4', duration: 0.25 },
      { note: 'F4', duration: 0.25 },
      { note: 'D4', duration: 0.25 },
      { note: 'G4', duration: 0.25 },
      { note: 'D4', duration: 0.25 },
      { note: 'A4', duration: 0.25 },
      { note: 'D4', duration: 0.25 },
      { note: 'D5', duration: 0.25 },
      { note: 'A4', duration: 0.25 },
      { note: 'F4', duration: 0.25 },
      { note: 'A4', duration: 0.25 },
      { note: 'G4', duration: 0.25 },
      { note: 'F4', duration: 0.25 },
      { note: 'E4', duration: 0.25 },
      { note: 'C#4', duration: 0.25 },
      { note: 'D4', duration: 0.5 },
      { note: 'C#4', duration: 0.25 },
      { note: 'D4', duration: 0.25 },
      { note: 'F4', duration: 0.25 },
      { note: 'G4', duration: 0.25 },
      { note: 'A4', duration: 0.5 },
      { note: 'F4', duration: 0.25 },
      { note: 'G4', duration: 0.25 },
      { note: 'A4', duration: 0.25 },
      { note: 'A#4', duration: 0.25 },
      { note: 'A4', duration: 0.25 },
      { note: 'G4', duration: 0.25 },
      { note: 'F4', duration: 0.25 },
      { note: 'G4', duration: 0.25 },
      { note: 'A4', duration: 0.5 },
      rest(0.5),
    ]
  };

  // ── musicOrto — Cheerful major key, C major, 110 BPM ────────────────────────
  musicPatterns.musicOrto = {
    bpm: 110,
    type: 'square',
    notes: [
      { note: 'C4', duration: 0.5 },
      { note: 'E4', duration: 0.5 },
      { note: 'G4', duration: 0.5 },
      { note: 'C5', duration: 0.5 },
      { note: 'G4', duration: 0.5 },
      { note: 'E4', duration: 0.5 },
      { note: 'C4', duration: 0.5 },
      { note: 'E4', duration: 0.5 },
      { note: 'F4', duration: 0.5 },
      { note: 'A4', duration: 0.5 },
      { note: 'C5', duration: 0.5 },
      { note: 'A4', duration: 0.5 },
      { note: 'F4', duration: 0.5 },
      { note: 'A4', duration: 0.5 },
      { note: 'G4', duration: 0.5 },
      { note: 'E4', duration: 0.5 },
      { note: 'D4', duration: 0.5 },
      { note: 'G4', duration: 0.5 },
      { note: 'B4', duration: 0.5 },
      { note: 'D5', duration: 0.5 },
      { note: 'B4', duration: 0.5 },
      { note: 'G4', duration: 0.5 },
      { note: 'D4', duration: 0.5 },
      { note: 'G4', duration: 0.5 },
      { note: 'C4', duration: 0.5 },
      { note: 'E4', duration: 0.5 },
      { note: 'G4', duration: 0.5 },
      { note: 'C5', duration: 0.5 },
      { note: 'G4', duration: 0.5 },
      { note: 'E4', duration: 0.5 },
      { note: 'C4', duration: 1 },
    ]
  };

  // ── musicPensatoio — Mysterious sparse tones, A minor, 80 BPM ──────────────
  musicPatterns.musicPensatoio = {
    bpm: 80,
    type: 'triangle',
    notes: [
      { note: 'A3', duration: 2 },
      rest(1),
      { note: 'C4', duration: 1.5 },
      rest(0.5),
      { note: 'E4', duration: 1 },
      rest(1),
      { note: 'D4', duration: 1.5 },
      rest(0.5),
      { note: 'A3', duration: 2 },
      rest(1),
      { note: 'G3', duration: 1.5 },
      rest(0.5),
      { note: 'F4', duration: 1 },
      rest(0.5),
      { note: 'E4', duration: 1 },
      rest(0.5),
      { note: 'D4', duration: 1 },
      rest(0.5),
      { note: 'C4', duration: 1.5 },
      rest(0.5),
      { note: 'E4', duration: 1 },
      rest(1),
      { note: 'A3', duration: 2 },
      rest(2),
      { note: 'A3', duration: 1 },
      rest(0.5),
      { note: 'C4', duration: 0.5 },
      { note: 'E4', duration: 0.5 },
      rest(0.5),
      { note: 'D4', duration: 1 },
      rest(1),
      { note: 'C4', duration: 2 },
      rest(2),
    ]
  };

  // ═════════════════════════════════════════════════════════════════════════════
  // Public API
  // ═════════════════════════════════════════════════════════════════════════════

  /**
   * SoundManager — global audio API attached to window.
   * All methods are safe to call before init() — they will initialise lazily.
   *
   * @namespace SoundManager
   */
  window.SoundManager = {

    // ── Lifecycle ─────────────────────────────────────────────────────────
    init: init,
    resume: resume,

    // ── Note Utilities ────────────────────────────────────────────────────
    noteToFreq: noteToFreq,

    // ── Playback ──────────────────────────────────────────────────────────
    playNote: playNote,
    playArpeggio: playArpeggio,
    playSfx: playSfx,

    // ── Music ─────────────────────────────────────────────────────────────
    playMusic: playMusic,
    stopMusic: stopMusic,

    // ── Volume ────────────────────────────────────────────────────────────
    setSfxVolume: setSfxVolume,
    setMusicVolume: setMusicVolume,
    mute: mute,
    unmute: unmute,

    // ── Properties ────────────────────────────────────────────────────────
    get isMuted() { return muted; },
    get isInitialized() { return initialized; },
    get contextState() { return audioCtx ? audioCtx.state : 'uninitialized'; },
  };

})();

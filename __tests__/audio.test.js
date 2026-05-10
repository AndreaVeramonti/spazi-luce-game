import { describe, it, expect, beforeAll, beforeEach } from 'vitest';

describe('SoundManager', () => {
  beforeAll(() => {
    const fs = require('fs');
    const path = require('path');
    const code = fs.readFileSync(path.resolve(__dirname, '../js/audio.js'), 'utf-8');
    new Function(code)();
  });

  beforeEach(() => {
    // Reset SoundManager state by re-running the function
    // Since SoundManager uses an IIFE, we create a fresh eval context
    const fs = require('fs');
    const path = require('path');
    const code = fs.readFileSync(path.resolve(__dirname, '../js/audio.js'), 'utf-8');
    new Function(code)();
  });

  describe('noteToFreq', () => {
    it('returns 440 Hz for A4', () => {
      const freq = SoundManager.noteToFreq('A4');
      expect(freq).toBeCloseTo(440, 0);
    });

    it('returns approximately 261.63 Hz for C4', () => {
      const freq = SoundManager.noteToFreq('C4');
      expect(freq).toBeCloseTo(261.63, 0);
    });

    it('returns 880 Hz for A5 (one octave up)', () => {
      const freq = SoundManager.noteToFreq('A5');
      expect(freq).toBeCloseTo(880, 0);
    });

    it('returns ~220 Hz for A3 (one octave down)', () => {
      const freq = SoundManager.noteToFreq('A3');
      expect(freq).toBeCloseTo(220, 0);
    });

    it('handles sharp notes', () => {
      const freq = SoundManager.noteToFreq('C#4');
      expect(freq).toBeCloseTo(277.18, 0);
    });

    it('handles flat notes', () => {
      const freq = SoundManager.noteToFreq('Bb4');
      expect(freq).toBeCloseTo(466.16, 0);
    });

    it('returns 440 for invalid input', () => {
      expect(SoundManager.noteToFreq(null)).toBe(440);
      expect(SoundManager.noteToFreq('')).toBe(440);
      expect(SoundManager.noteToFreq(undefined)).toBe(440);
    });
  });

  describe('init', () => {
    it('creates an AudioContext', () => {
      const result = SoundManager.init();
      expect(result).toBe(true);
    });

    it('is safe to call multiple times', () => {
      expect(SoundManager.init()).toBe(true);
      expect(SoundManager.init()).toBe(true);
    });

    it('sets isInitialized to true after init', () => {
      SoundManager.init();
      expect(SoundManager.isInitialized).toBe(true);
    });
  });

  describe('mute / unmute', () => {
    it('sets isMuted to true after mute', () => {
      SoundManager.init();
      SoundManager.mute();
      expect(SoundManager.isMuted).toBe(true);
    });

    it('sets isMuted to false after unmute', () => {
      SoundManager.init();
      SoundManager.mute();
      SoundManager.unmute();
      expect(SoundManager.isMuted).toBe(false);
    });

    it('is safe to call mute multiple times', () => {
      SoundManager.init();
      SoundManager.mute();
      SoundManager.mute(); // should not throw
      expect(SoundManager.isMuted).toBe(true);
    });

    it('is safe to call unmute before mute', () => {
      SoundManager.init();
      SoundManager.unmute(); // should not throw
      expect(SoundManager.isMuted).toBe(false);
    });
  });

  describe('properties', () => {
    it('has contextState initially', () => {
      expect(typeof SoundManager.contextState).toBe('string');
    });

    it('isInitialized starts as false', () => {
      expect(SoundManager.isInitialized).toBe(false);
    });
  });

  describe('playSfx', () => {
    it('does not throw when called without init', () => {
      expect(() => SoundManager.playSfx('sfxStep')).not.toThrow();
    });

    it('does not throw for unknown SFX', () => {
      expect(() => SoundManager.playSfx('nonexistent')).not.toThrow();
    });

    it('does not throw when muted', () => {
      SoundManager.init();
      SoundManager.mute();
      expect(() => SoundManager.playSfx('sfxStep')).not.toThrow();
    });
  });

  describe('exposed functions', () => {
    it('has all expected methods', () => {
      expect(typeof SoundManager.init).toBe('function');
      expect(typeof SoundManager.resume).toBe('function');
      expect(typeof SoundManager.noteToFreq).toBe('function');
      expect(typeof SoundManager.playNote).toBe('function');
      expect(typeof SoundManager.playArpeggio).toBe('function');
      expect(typeof SoundManager.playSfx).toBe('function');
      expect(typeof SoundManager.playMusic).toBe('function');
      expect(typeof SoundManager.stopMusic).toBe('function');
      expect(typeof SoundManager.setSfxVolume).toBe('function');
      expect(typeof SoundManager.setMusicVolume).toBe('function');
      expect(typeof SoundManager.mute).toBe('function');
      expect(typeof SoundManager.unmute).toBe('function');
    });
  });
});

/**
 * Spazi Luce — Dialogue System Tests
 * ====================================
 * Tests for DialogueEngine: show/hide, typewriter effect,
 * choice navigation, callback execution, and NPC data integrity.
 */
import { describe, it, expect, beforeAll, beforeEach, vi, afterEach } from 'vitest';
import { loadConstants, loadScript } from './test-helpers';

describe('DialogueEngine', () => {
  /** @type {DialogueEngine} */
  var engine;

  beforeAll(() => {
    loadConstants();
    loadScript('js/systems/Dialogue.js');
  });

  beforeEach(() => {
    engine = new window.DialogueEngine(null);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Constructor
  // ═══════════════════════════════════════════════════════════════════════

  describe('constructor', () => {
    it('creates a DialogueEngine instance', () => {
      expect(engine).toBeTruthy();
      expect(engine.isVisible()).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  show / hide
  // ═══════════════════════════════════════════════════════════════════════

  describe('show / hide', () => {
    it('show makes the dialogue visible', () => {
      var lines = [{ speaker: 'Test', text: 'Hello' }];
      engine.show(lines);
      expect(engine.isVisible()).toBe(true);
    });

    it('hide makes the dialogue invisible', () => {
      var lines = [{ speaker: 'Test', text: 'Hello' }];
      engine.show(lines);
      engine.hide();
      expect(engine.isVisible()).toBe(false);
    });

    it('show with empty array does nothing', () => {
      engine.show([]);
      expect(engine.isVisible()).toBe(false);
    });

    it('auto-hides when reaching the end of lines', () => {
      vi.useFakeTimers();
      var lines = [{ speaker: 'Test', text: 'Only line' }];
      engine.show(lines);
      // Advance past typewriter, then advance past the line itself
      vi.advanceTimersByTime(300);
      engine._advanceLine(); // move past line 0 → curIndex = 1 which equals lines.length → hide
      expect(engine.isVisible()).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Typewriter Effect
  // ═══════════════════════════════════════════════════════════════════════

  describe('typewriter', () => {
    it('starts typewriter on show', () => {
      vi.useFakeTimers();
      var lines = [{ speaker: 'Test', text: 'Hello World' }];
      engine.show(lines);
      expect(engine._isTyping).toBe(true);
      expect(engine._charIndex).toBe(0);
    });

    it('typewriter advances characters over time', () => {
      vi.useFakeTimers();
      var lines = [{ speaker: 'Test', text: 'Hello' }];
      engine.show(lines);

      vi.advanceTimersByTime(60); // ~2 chars at 30ms
      expect(engine._charIndex).toBe(2);

      vi.advanceTimersByTime(90); // 3 more chars = 5 total
      expect(engine._charIndex).toBe(5);
      expect(engine._isTyping).toBe(false);
    });

    it('skipToFull completes the text immediately', () => {
      vi.useFakeTimers();
      var lines = [{ speaker: 'Test', text: 'Long text here' }];
      engine.show(lines);

      engine._skipToFull();
      expect(engine._isTyping).toBe(false);
      expect(engine._charIndex).toBe('Long text here'.length);
    });

    it('advanceLine skips typewriter when typing', () => {
      vi.useFakeTimers();
      var lines = [
        { speaker: 'Test', text: 'Line 1' },
        { speaker: 'Test', text: 'Line 2' },
      ];
      engine.show(lines);
      expect(engine._isTyping).toBe(true);

      engine._advanceLine(); // skips typewriter, does NOT advance line
      expect(engine._isTyping).toBe(false);
      expect(engine._charIndex).toBe('Line 1'.length);
      expect(engine._currentIndex).toBe(0); // still on line 0
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Line Advancement
  // ═══════════════════════════════════════════════════════════════════════

  describe('line advancement', () => {
    it('advances to next line after typewriter complete', () => {
      vi.useFakeTimers();
      var lines = [
        { speaker: 'Test', text: 'Line 1' },
        { speaker: 'Test', text: 'Line 2' },
        { speaker: 'Test', text: 'Line 3' },
      ];
      engine.show(lines);

      // Complete typewriter for line 0
      vi.advanceTimersByTime(200);
      expect(engine._currentIndex).toBe(0);

      // Advance
      engine._advanceLine();
      expect(engine._currentIndex).toBe(1);

      // Complete typewriter for line 1
      vi.advanceTimersByTime(200);
      engine._advanceLine();
      expect(engine._currentIndex).toBe(2);
    });

    it('advances through all lines and hides', () => {
      vi.useFakeTimers();
      var lines = [
        { speaker: 'A', text: 'First' },
        { speaker: 'B', text: 'Second' },
      ];
      engine.show(lines);

      vi.advanceTimersByTime(200);
      engine._advanceLine();

      vi.advanceTimersByTime(200);
      engine._advanceLine();

      expect(engine.isVisible()).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Choices
  // ═══════════════════════════════════════════════════════════════════════

  describe('choices', () => {
    var choiceLines;

    beforeEach(() => {
      choiceLines = [
        {
          speaker: 'Test',
          text: 'Choose:',
          choices: [
            { text: 'Option A', nextIndex: 1 },
            { text: 'Option B', nextIndex: 2 },
          ],
        },
        { speaker: 'Test', text: 'You chose A' },
        { speaker: 'Test', text: 'You chose B' },
      ];
    });

    it('shows choices after typewriter completes', () => {
      vi.useFakeTimers();
      engine.show(choiceLines);

      // Complete typewriter
      vi.advanceTimersByTime(1000);

      expect(engine._choicesVisible).toBe(true);
    });

    it('default selected choice is 0', () => {
      vi.useFakeTimers();
      engine.show(choiceLines);
      vi.advanceTimersByTime(1000);

      expect(engine._selectedChoice).toBe(0);
    });

    it('navigates choices with navigateChoice', () => {
      vi.useFakeTimers();
      engine.show(choiceLines);
      vi.advanceTimersByTime(1000);

      engine._navigateChoice(1); // Down
      expect(engine._selectedChoice).toBe(1);

      engine._navigateChoice(-1); // Up
      expect(engine._selectedChoice).toBe(0);
    });

    it('does not navigate beyond lower bound', () => {
      vi.useFakeTimers();
      engine.show(choiceLines);
      vi.advanceTimersByTime(1000);

      engine._navigateChoice(-1); // Up (stay at 0)
      expect(engine._selectedChoice).toBe(0);
    });

    it('does not navigate beyond upper bound', () => {
      vi.useFakeTimers();
      engine.show(choiceLines);
      vi.advanceTimersByTime(1000);

      engine._navigateChoice(1); // Down
      engine._navigateChoice(1); // Down (stay at 1)
      expect(engine._selectedChoice).toBe(1);
    });

    it('advanceLine is blocked when choices are visible', () => {
      vi.useFakeTimers();
      engine.show(choiceLines);
      vi.advanceTimersByTime(1000);

      engine._advanceLine(); // should be blocked
      expect(engine._currentIndex).toBe(0);
      expect(engine._choicesVisible).toBe(true);
    });

    it('calls onChoice callback with correct index', () => {
      vi.useFakeTimers();
      var callback = vi.fn();
      engine.show(choiceLines, callback);
      vi.advanceTimersByTime(1000);

      engine._navigateChoice(1); // Select Option B
      engine._confirmChoice();

      expect(callback).toHaveBeenCalledWith(1);
    });

    it('advances to nextIndex after choice confirmation', () => {
      vi.useFakeTimers();
      engine.show(choiceLines);
      vi.advanceTimersByTime(1000);

      engine._navigateChoice(1); // Option B → nextIndex 2
      engine._confirmChoice();

      expect(engine._currentIndex).toBe(2);
    });

    it('advances to next sequential line when choice has no nextIndex', () => {
      vi.useFakeTimers();
      var lines = [
        {
          speaker: 'Test',
          text: 'Choose:',
          choices: [
            { text: 'Continue' },  // no nextIndex
          ],
        },
        { speaker: 'Test', text: 'Next line' },
      ];
      engine.show(lines);
      vi.advanceTimersByTime(1000);

      engine._confirmChoice();
      expect(engine._currentIndex).toBe(1);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  NPC Dialogues
  // ═══════════════════════════════════════════════════════════════════════

  describe('NPC dialogues', () => {
    it('NPC_DIALOGUES is defined', () => {
      expect(window.NPC_DIALOGUES).toBeTruthy();
    });

    it('has all required NPCs', () => {
      expect(window.NPC_DIALOGUES.guida).toBeTruthy();
      expect(window.NPC_DIALOGUES.mercante).toBeTruthy();
      expect(window.NPC_DIALOGUES.sage).toBeTruthy();
      expect(window.NPC_DIALOGUES.guardiano).toBeTruthy();
    });

    it('all NPCs have glyph, name, and non-empty lines', () => {
      for (var id in window.NPC_DIALOGUES) {
        if (!window.NPC_DIALOGUES.hasOwnProperty(id)) continue;
        var npc = window.NPC_DIALOGUES[id];
        expect(npc.glyph).toBeTruthy();
        expect(npc.name).toBeTruthy();
        expect(npc.lines.length).toBeGreaterThan(0);
      }
    });

    it('all NPC lines have speaker and text', () => {
      for (var id in window.NPC_DIALOGUES) {
        if (!window.NPC_DIALOGUES.hasOwnProperty(id)) continue;
        var lines = window.NPC_DIALOGUES[id].lines;
        for (var i = 0; i < lines.length; i++) {
          expect(lines[i].speaker).toBeTruthy();
          expect(lines[i].text).toBeTruthy();
        }
      }
    });

    it('showNPC loads guida dialogue', () => {
      engine.showNPC('guida');
      expect(engine.isVisible()).toBe(true);
      expect(engine._lines).toBe(window.NPC_DIALOGUES.guida.lines);
    });

    it('showNPC loads mercante dialogue', () => {
      engine.showNPC('mercante');
      expect(engine.isVisible()).toBe(true);
      expect(engine._lines).toBe(window.NPC_DIALOGUES.mercante.lines);
    });

    it('showNPC loads sage dialogue', () => {
      engine.showNPC('sage');
      expect(engine.isVisible()).toBe(true);
      expect(engine._lines).toBe(window.NPC_DIALOGUES.sage.lines);
    });

    it('showNPC loads guardiano dialogue', () => {
      engine.showNPC('guardiano');
      expect(engine.isVisible()).toBe(true);
      expect(engine._lines).toBe(window.NPC_DIALOGUES.guardiano.lines);
    });

    it('showNPC warns for unknown NPC', () => {
      var spy = vi.spyOn(console, 'warn').mockImplementation(function () {});
      engine.showNPC('unknown_npc');
      expect(engine.isVisible()).toBe(false);
      expect(spy).toHaveBeenCalled();
      spy.mockRestore();
    });

    it('guida has 5 lines', () => {
      expect(window.NPC_DIALOGUES.guida.lines.length).toBe(5);
    });

    it('mercante has choice at line 1', () => {
      var lines = window.NPC_DIALOGUES.mercante.lines;
      expect(lines[1].choices).toBeTruthy();
      expect(lines[1].choices.length).toBe(2);
    });

    it('sage has choice at line 3', () => {
      var lines = window.NPC_DIALOGUES.sage.lines;
      expect(lines[3].choices).toBeTruthy();
      expect(lines[3].choices.length).toBe(2);
    });

    it('guardiano has no choices', () => {
      var lines = window.NPC_DIALOGUES.guardiano.lines;
      for (var i = 0; i < lines.length; i++) {
        expect(lines[i].choices).toBeUndefined();
      }
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  //  Callbacks
  // ═══════════════════════════════════════════════════════════════════════

  describe('callbacks', () => {
    it('calls onComplete after hide', () => {
      var onComplete = vi.fn();
      var lines = [{ speaker: 'Test', text: 'Hello' }];
      engine.show(lines, null, onComplete);
      engine.hide();
      expect(onComplete).toHaveBeenCalledTimes(1);
    });

    it('calls onComplete when dialogue ends naturally', () => {
      vi.useFakeTimers();
      var onComplete = vi.fn();
      var lines = [{ speaker: 'Test', text: 'Only line' }];
      engine.show(lines, null, onComplete);
      vi.advanceTimersByTime(300);
      engine._advanceLine();
      expect(onComplete).toHaveBeenCalledTimes(1);
    });

    it('does not call onChoice for non-choice lines', () => {
      var onChoice = vi.fn();
      var lines = [{ speaker: 'Test', text: 'Hello' }];
      engine.show(lines, onChoice);
      engine._advanceLine();
      engine.hide();
      expect(onChoice).not.toHaveBeenCalled();
    });
  });
});

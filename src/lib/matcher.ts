import type { DictationMode } from '../storage/types';

export interface WordToken {
  index: number;
  raw: string;
  leadingPunct: string;
  core: string;
  trailingPunct: string;
  normalized: string;
}

/**
 * Normalizes a word for comparison: lowercase and strip all non-alphanumeric characters
 * (so "don't" matches both "don't" and "dont", and trailing punctuation is ignored).
 */
export function normalizeWord(word: string): string {
  return word.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Splits a sentence into display-preserving WordTokens while extracting
 * leading/trailing punctuation and normalized matching keys.
 */
export function tokenizeSentence(text: string): WordToken[] {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  return parts.map((raw, index) => {
    const match = raw.match(/^([^a-zA-Z0-9]*)(.*?)([^a-zA-Z0-9]*)$/);
    const leadingPunct = match?.[1] ?? '';
    const core = match?.[2] || raw;
    const trailingPunct = match?.[3] ?? '';
    return {
      index,
      raw,
      leadingPunct,
      core,
      trailingPunct,
      normalized: normalizeWord(core),
    };
  });
}

function deterministicHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Returns the set of token indices that should be PRE-FILLED (shown to the user).
 * - easy: ~65% pre-filled (~35% blank)
 * - normal: ~45% pre-filled (~55% blank)
 * - hard: 0% pre-filled (100% blank)
 */
export function getPrefilledIndices(
  text: string,
  mode: DictationMode,
  seed = ''
): Set<number> {
  const tokens = tokenizeSentence(text);
  const prefilled = new Set<number>();

  if (mode === 'hard' || tokens.length === 0) {
    return prefilled;
  }

  const keepRatio = mode === 'easy' ? 0.65 : 0.45;
  const targetKeepCount = Math.min(
    Math.max(0, tokens.length - 1),
    Math.round(tokens.length * keepRatio)
  );

  const ranked = tokens
    .map((token) => ({
      index: token.index,
      score: deterministicHash(`${seed}:${text}:${token.index}:${token.normalized}`),
    }))
    .sort((a, b) => a.score - b.score);

  for (let i = 0; i < targetKeepCount; i++) {
    prefilled.add(ranked[i].index);
  }

  return prefilled;
}

/**
 * Returns the set of token indices that are BLANKED (user must fill in).
 */
export function getBlankedIndices(
  text: string,
  mode: DictationMode,
  seed = ''
): Set<number> {
  const tokens = tokenizeSentence(text);
  const prefilled = getPrefilledIndices(text, mode, seed);
  const blanked = new Set<number>();
  for (const token of tokens) {
    if (!prefilled.has(token.index)) {
      blanked.add(token.index);
    }
  }
  return blanked;
}

export function isWordMatch(userInput: string, targetToken: WordToken): boolean {
  const normUser = normalizeWord(userInput);
  if (!normUser || !targetToken.normalized) return false;
  return normUser === targetToken.normalized;
}

export interface CharMatchCell {
  char: string;
  matched: boolean;
  isPunctuation: boolean;
}

/**
 * Compares userInput against targetToken.core character by character
 * (ignoring internal punctuation like apostrophes/hyphens for matching),
 * returning whether each character in targetToken.core is matched.
 */
export function getWordCharMatches(
  userInput: string,
  targetToken: WordToken
): CharMatchCell[] {
  const userNorm = normalizeWord(userInput);
  const cells: CharMatchCell[] = [];
  let alphaIdx = 0;

  for (const ch of targetToken.core) {
    if (/[a-zA-Z0-9]/.test(ch)) {
      const matched =
        alphaIdx < userNorm.length && userNorm[alphaIdx] === ch.toLowerCase();
      cells.push({ char: ch, matched, isPunctuation: false });
      alphaIdx++;
    } else {
      cells.push({ char: ch, matched: false, isPunctuation: true });
    }
  }

  return cells;
}

export interface HardModeMatchState {
  matchedIndices: Set<number>;
  slotInputs: Record<number, string>;
  activeTokenIndex: number | null;
}

/**
 * Real-time Hard mode matcher: maps each space-delimited slot directly to the
 * corresponding word token so pressing Space advances strictly to the next word.
 * Tracks per-slot input and the active token index under the cursor.
 */
export function matchHardModeDetailed(
  targetTokens: WordToken[],
  userInput: string,
  cursorPos?: number
): HardModeMatchState {
  const matchedIndices = new Set<number>();
  const slotInputs: Record<number, string> = {};

  const normalized = userInput.replace(/\r?\n/g, ' ');
  const trimmedStart = normalized.replace(/^\s+/, '');
  const leadingSpaces = normalized.length - trimmedStart.length;

  if (trimmedStart.length === 0) {
    return {
      matchedIndices,
      slotInputs,
      activeTokenIndex: targetTokens.length > 0 ? 0 : null,
    };
  }

  const slots = trimmedStart.split(' ');
  const limit = Math.min(slots.length, targetTokens.length);

  for (let i = 0; i < limit; i++) {
    slotInputs[i] = slots[i];
    if (isWordMatch(slots[i], targetTokens[i])) {
      matchedIndices.add(i);
    }
  }

  let activeIdx: number;
  if (cursorPos !== undefined) {
    const clampedPos = Math.max(0, cursorPos - leadingSpaces);
    const beforeCursor = trimmedStart.slice(0, clampedPos);
    activeIdx = (beforeCursor.match(/ /g) ?? []).length;
  } else {
    activeIdx = slots.length - 1;
  }

  return {
    matchedIndices,
    slotInputs,
    activeTokenIndex: activeIdx >= targetTokens.length ? null : activeIdx,
  };
}

/**
 * Real-time Hard mode matcher: returns matched token indices for the current input.
 */
export function matchHardModeInput(
  targetTokens: WordToken[],
  userInput: string
): Set<number> {
  return matchHardModeDetailed(targetTokens, userInput).matchedIndices;
}

/**
 * Calculates a 0-100 sentence score, penalizing revealed words proportionally
 * and applying a minor penalty for repeated failed attempts.
 */
export function calculateSentenceScore(
  totalWords: number,
  revealedCount: number,
  attempts = 1
): number {
  if (totalWords <= 0) return 100;
  const clampedRevealed = Math.max(0, Math.min(revealedCount, totalWords));
  const baseScore = ((totalWords - clampedRevealed) / totalWords) * 100;
  const attemptPenalty = Math.max(0, attempts - 1) * 3;
  return Math.max(0, Math.min(100, Math.round(baseScore - attemptPenalty)));
}

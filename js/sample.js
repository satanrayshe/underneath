// Generates a made-up class so the teacher view can be explored without real students.
// Deterministic: the same seed always gives the same class.

import { encodeResult } from './engine.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleClass(set, size = 24, seed = 7) {
  const rand = mulberry32(seed);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const ids = Object.keys(set.misconceptions);
  const codes = [];

  for (let s = 0; s < size; s += 1) {
    // Each made-up student holds each misconception with a different chance.
    const holds = new Set(ids.filter((_, i) => rand() < 0.55 - 0.12 * i));
    const responses = set.items.map((item) => {
      const indexOf = (opts, test) => opts.map((o, i) => (test(o) ? i : -1)).filter((i) => i >= 0);
      const heldAnswers = indexOf(item.answers, (o) => holds.has(o.m));
      const heldReasons = indexOf(item.reasons, (o) => holds.has(o.m));
      const rightAnswer = item.answers.findIndex((o) => o.correct);
      const rightReason = item.reasons.findIndex((o) => o.correct);
      const roll = rand();

      if (heldReasons.length && roll < 0.8) {
        // Reasons from the misconception; sometimes still lands on the right answer.
        const a = heldAnswers.length && rand() < 0.75 ? pick(heldAnswers) : rightAnswer;
        return { a, r: pick(heldReasons), c: rand() < 0.8 ? 2 : 1 };
      }
      if (roll < 0.9) return { a: rightAnswer, r: rightReason, c: rand() < 0.75 ? 2 : rand() < 0.6 ? 1 : 0 };
      return {
        a: Math.floor(rand() * item.answers.length),
        r: Math.floor(rand() * item.reasons.length),
        c: 0,
      };
    });
    codes.push(encodeResult(set.id, responses, `Student ${String(s + 1).padStart(2, '0')}`));
  }
  return codes;
}

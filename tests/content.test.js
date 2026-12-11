import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateSet, summarize, aggregate, decodeResult } from '../js/engine.js';
import { sampleClass } from '../js/sample.js';
import { countAfterStreaks } from '../js/sims.js';

const load = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const builtIn = ['forces', 'decimals', 'chance'].map((id) => load(`../data/${id}.json`));

for (const set of [...builtIn, load('../examples/template.json')]) {
  test(`${set.id}: passes validation`, () => {
    assert.deepEqual(validateSet(set), []);
  });
}

for (const set of builtIn) {
  test(`${set.id}: every misconception is probed by at least two items and has a check question`, () => {
    for (const [id, m] of Object.entries(set.misconceptions)) {
      const probes = set.items.filter((it) => [...it.answers, ...it.reasons].some((o) => o.m === id)).length;
      assert.ok(probes >= 2, `${id} is probed by ${probes} item(s)`);
      assert.ok(m.check, `${id} has no check question`);
      assert.ok(m.tempting && m.source, `${id} is missing "tempting" or "source"`);
      assert.ok(m.check.options.every((o) => o.feedback), `${id}: every check option needs feedback`);
    }
  });

  test(`${set.id}: every item can show a right answer reached by a wrong reason`, () => {
    for (const item of set.items) {
      assert.ok(item.reasons.filter((r) => !r.correct).length >= 2, `${item.id} needs at least two wrong reasons`);
    }
  });

  test(`${set.id}: the correct option is not always in the same position`, () => {
    assert.ok(new Set(set.items.map((it) => it.answers.findIndex((o) => o.correct))).size > 1);
    assert.ok(new Set(set.items.map((it) => it.reasons.findIndex((o) => o.correct))).size > 1);
  });

  test(`${set.id}: all-correct, confident responses come out fully understood`, () => {
    const responses = set.items.map((it) => ({
      a: it.answers.findIndex((o) => o.correct), r: it.reasons.findIndex((o) => o.correct), c: 2,
    }));
    const s = summarize(set, responses);
    assert.equal(s.understood, set.items.length);
    assert.equal(s.misconceptions.length, 0);
  });

  test(`${set.id}: sample class is deterministic and aggregates`, () => {
    const codes = sampleClass(set);
    assert.equal(codes.length, 24);
    assert.deepEqual(codes, sampleClass(set));
    const agg = aggregate(set, codes.map(decodeResult));
    assert.equal(agg.n, 24);
    assert.ok(agg.meanUnderstood <= agg.meanQuizScore);
  });
}

test('untagged wrong options in built-in sets are explained or are plain distractors on the answer tier', () => {
  for (const set of builtIn) {
    for (const item of set.items) {
      for (const r of item.reasons) {
        assert.ok(r.correct || r.m || r.note, `${set.id}/${item.id}: wrong reason "${r.text}" needs a misconception tag or a note`);
      }
    }
  }
});

test('countAfterStreaks counts the flip after each run of five heads', () => {
  const H = true, T = false;
  assert.deepEqual(countAfterStreaks([H, H, H, H, H, T]), { heads: 0, tails: 1 });
  assert.deepEqual(countAfterStreaks([H, H, H, H, H, H, H, T]), { heads: 2, tails: 1 });
  assert.deepEqual(countAfterStreaks([H, H, H, H, T, H]), { heads: 0, tails: 0 });
});

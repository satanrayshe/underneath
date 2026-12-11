import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classify, summarize, evidenceLevel, encodeResult, decodeResult, aggregate, validateSet, CATEGORY_ORDER,
} from '../js/engine.js';

const item = {
  id: 'q1',
  stem: 'stem',
  answers: [{ text: 'right', correct: true }, { text: 'wrong', m: 'm1' }, { text: 'other' }],
  reasons: [{ text: 'wrong reason', m: 'm1' }, { text: 'right reason', correct: true }, { text: 'odd reason', m: 'm2' }],
};
const set = {
  id: 'tiny',
  title: 'Tiny',
  misconceptions: {
    m1: { name: 'M1', belief: 'b', actually: 'a' },
    m2: { name: 'M2', belief: 'b', actually: 'a' },
  },
  items: [item, { ...item, id: 'q2' }, { ...item, id: 'q3' }],
};

test('classify covers all six outcomes', () => {
  assert.equal(classify(item, { a: 0, r: 1, c: 2 }).category, 'understood');
  assert.equal(classify(item, { a: 0, r: 1, c: 1 }).category, 'understood');
  assert.equal(classify(item, { a: 0, r: 1, c: 0 }).category, 'fragile');
  assert.equal(classify(item, { a: 0, r: 0, c: 2 }).category, 'wrongReason');
  assert.equal(classify(item, { a: 0, r: 0, c: 0 }).category, 'wrongReason');
  assert.equal(classify(item, { a: 1, r: 1, c: 2 }).category, 'slip');
  assert.equal(classify(item, { a: 1, r: 0, c: 1 }).category, 'misconception');
  assert.equal(classify(item, { a: 1, r: 0, c: 0 }).category, 'gap');
});

test('classify reports each misconception once per item', () => {
  assert.deepEqual(classify(item, { a: 1, r: 0, c: 2 }).misconceptions, ['m1']);
  assert.deepEqual(classify(item, { a: 1, r: 2, c: 2 }).misconceptions, ['m1', 'm2']);
  assert.deepEqual(classify(item, { a: 0, r: 1, c: 2 }).misconceptions, []);
});

test('classify rejects out-of-range responses', () => {
  assert.throws(() => classify(item, { a: 7, r: 0, c: 0 }));
});

test('evidence levels', () => {
  assert.equal(evidenceLevel(0, 0), 'none');
  assert.equal(evidenceLevel(1, 0), 'possible');
  assert.equal(evidenceLevel(2, 0), 'likely');
  assert.equal(evidenceLevel(1, 1), 'likely');
  assert.equal(evidenceLevel(2, 2), 'strong');
  assert.equal(evidenceLevel(3, 2), 'strong');
});

test('summarize separates quiz score from understanding', () => {
  // q1: right for the wrong reason, q2: lucky guess, q3: understood
  const s = summarize(set, [{ a: 0, r: 0, c: 2 }, { a: 0, r: 1, c: 0 }, { a: 0, r: 1, c: 2 }]);
  assert.equal(s.quizScore, 3);
  assert.equal(s.understood, 1);
  assert.equal(s.counts.wrongReason, 1);
  assert.equal(s.counts.fragile, 1);
  assert.equal(CATEGORY_ORDER.reduce((n, k) => n + s.counts[k], 0), 3);
  assert.equal(s.misconceptions.length, 1);
  assert.deepEqual(
    { id: s.misconceptions[0].id, hits: s.misconceptions[0].hits, level: s.misconceptions[0].level, probes: s.misconceptions[0].probes },
    { id: 'm1', hits: 1, level: 'likely', probes: 3 },
  );
});

test('summarize orders misconceptions by strength of evidence', () => {
  const s = summarize(set, [{ a: 1, r: 0, c: 2 }, { a: 1, r: 0, c: 2 }, { a: 2, r: 2, c: 0 }]);
  assert.deepEqual(s.misconceptions.map((m) => [m.id, m.level]), [['m1', 'strong'], ['m2', 'possible']]);
  assert.equal(s.quizScore, 0);
});

test('summarize rejects the wrong number of responses', () => {
  assert.throws(() => summarize(set, [{ a: 0, r: 0, c: 0 }]));
});

test('result codes round-trip, including non-ASCII names', () => {
  const responses = [{ a: 0, r: 2, c: 1 }, { a: 1, r: 0, c: 2 }, { a: 2, r: 1, c: 0 }];
  const code = encodeResult('tiny', responses, 'आशा Müller');
  assert.match(code, /^U1\.[A-Za-z0-9_-]+$/);
  assert.deepEqual(decodeResult(code), { setId: 'tiny', name: 'आशा Müller', responses });
  assert.deepEqual(decodeResult(`  ${code}\n`).responses, responses);
});

test('damaged codes are rejected', () => {
  assert.throws(() => decodeResult('hello'), /Not a result code/);
  assert.throws(() => decodeResult('U1.@@@'), /damaged/);
  assert.throws(() => decodeResult('U1.' + Buffer.from('{"s":"x","r":"12"}').toString('base64url')), /damaged/);
});

test('aggregate counts students per misconception and per item', () => {
  const results = [
    { name: 'A', responses: [{ a: 1, r: 0, c: 2 }, { a: 1, r: 0, c: 2 }, { a: 0, r: 1, c: 2 }] },
    { name: 'B', responses: [{ a: 0, r: 1, c: 2 }, { a: 0, r: 1, c: 2 }, { a: 0, r: 1, c: 2 }] },
    { name: 'C', responses: [{ a: 0, r: 0, c: 0 }, { a: 0, r: 1, c: 0 }, { a: 0, r: 1, c: 2 }] },
  ];
  const agg = aggregate(set, results);
  assert.equal(agg.n, 3);
  assert.equal(agg.meanQuizScore, (1 + 3 + 3) / 3);
  assert.equal(agg.meanUnderstood, (1 + 3 + 1) / 3);
  const m1 = agg.perMisconception.find((m) => m.id === 'm1');
  assert.equal(m1.students, 1); // C chose it once while guessing: "possible" is not counted
  assert.deepEqual(m1.names, ['A']);
  assert.deepEqual(agg.perItem[0].counts, { understood: 1, fragile: 0, wrongReason: 1, slip: 0, misconception: 1, gap: 0 });
  assert.deepEqual(agg.students[2], { name: 'C', quizScore: 3, understood: 1, flagged: [] });
});

test('validateSet accepts a good set and explains a bad one', () => {
  assert.deepEqual(validateSet(set), []);
  assert.ok(validateSet(null).length);
  assert.ok(validateSet({ id: 'Bad Id', title: 't', misconceptions: {}, items: [item] }).some((e) => e.includes('"id"')));

  const twoCorrect = structuredClone(set);
  twoCorrect.items[0].answers[1].correct = true;
  const errs = validateSet(twoCorrect);
  assert.ok(errs.some((e) => e.includes('exactly one option marked correct')));
  assert.ok(errs.some((e) => e.includes('correct and also tagged')));

  const unknown = structuredClone(set);
  unknown.items[0].reasons[0].m = 'nope';
  assert.ok(validateSet(unknown).some((e) => e.includes('unknown misconception "nope"')));

  const unused = structuredClone(set);
  unused.misconceptions.m3 = { name: 'M3', belief: 'b', actually: 'a' };
  assert.ok(validateSet(unused).some((e) => e.includes('"m3" is never used')));

  const dup = structuredClone(set);
  dup.items[1].id = 'q1';
  assert.ok(validateSet(dup).some((e) => e.includes('duplicate id')));
});

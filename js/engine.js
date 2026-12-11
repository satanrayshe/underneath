// Scoring logic for three-tier diagnostic items. No DOM access, so it runs in Node tests too.
//
// A response to one item is { a, r, c }:
//   a = index of the chosen answer, r = index of the chosen reason,
//   c = confidence: 0 "guessing", 1 "fairly sure", 2 "certain".

export const CONFIDENCE = ['Guessing', 'Fairly sure', 'Certain'];

export const CATEGORIES = {
  understood: {
    label: 'Understood',
    short: 'Right answer, right reason, and you were sure.',
  },
  fragile: {
    label: 'Right, but guessed',
    short: 'Right answer and reason, but you said you were guessing.',
  },
  wrongReason: {
    label: 'Right answer, wrong reason',
    short: 'A normal quiz would mark this correct. The reasoning behind it does not hold.',
  },
  slip: {
    label: 'Right reason, wrong answer',
    short: 'The reasoning is sound; the answer does not follow from it. Likely a slip or a misread.',
  },
  misconception: {
    label: 'Misconception',
    short: 'Wrong answer, wrong reason, and you were sure. This is a belief, not a blank.',
  },
  gap: {
    label: 'Not learned yet',
    short: 'Wrong answer and reason, and you said you were guessing.',
  },
};

export const CATEGORY_ORDER = ['understood', 'fragile', 'wrongReason', 'slip', 'misconception', 'gap'];

export function classify(item, resp) {
  const answer = item.answers[resp.a];
  const reason = item.reasons[resp.r];
  if (!answer || !reason) throw new Error(`Response out of range for item ${item.id}`);
  const answerCorrect = answer.correct === true;
  const reasonCorrect = reason.correct === true;
  const sure = resp.c >= 1;

  let category;
  if (answerCorrect && reasonCorrect) category = sure ? 'understood' : 'fragile';
  else if (answerCorrect) category = 'wrongReason';
  else if (reasonCorrect) category = 'slip';
  else category = sure ? 'misconception' : 'gap';

  const misconceptions = [...new Set([answer.m, reason.m].filter(Boolean))];
  return { category, answerCorrect, reasonCorrect, sure, misconceptions };
}

// Evidence level for one misconception across the whole set.
//   strong   = chosen with confidence on two or more items
//   likely   = chosen with confidence once, or chosen on two or more items while guessing
//   possible = chosen once while guessing
export function evidenceLevel(hits, sureHits) {
  if (sureHits >= 2) return 'strong';
  if (sureHits === 1 || hits >= 2) return 'likely';
  if (hits === 1) return 'possible';
  return 'none';
}

export function summarize(set, responses) {
  if (responses.length !== set.items.length) {
    throw new Error(`Expected ${set.items.length} responses, got ${responses.length}`);
  }
  const items = set.items.map((item, i) => ({ id: item.id, ...classify(item, responses[i]) }));

  const counts = Object.fromEntries(CATEGORY_ORDER.map((k) => [k, 0]));
  for (const it of items) counts[it.category] += 1;

  const probes = {};
  for (const item of set.items) {
    const ids = new Set([...item.answers, ...item.reasons].map((o) => o.m).filter(Boolean));
    for (const id of ids) probes[id] = (probes[id] || 0) + 1;
  }

  const misconceptions = Object.keys(set.misconceptions)
    .map((id) => {
      const hitItems = items.filter((it) => it.misconceptions.includes(id));
      const hits = hitItems.length;
      const sureHits = hitItems.filter((it) => it.sure).length;
      return {
        id,
        hits,
        sureHits,
        probes: probes[id] || 0,
        level: evidenceLevel(hits, sureHits),
        items: hitItems.map((it) => it.id),
      };
    })
    .filter((m) => m.hits > 0)
    .sort((x, y) => y.sureHits - x.sureHits || y.hits - x.hits);

  return {
    items,
    counts,
    total: items.length,
    // What an answer-only quiz would report.
    quizScore: items.filter((it) => it.answerCorrect).length,
    // Right answer, right reason, held with confidence.
    understood: counts.understood,
    misconceptions,
  };
}

// ---- Result codes -------------------------------------------------------
// A result code is a short string a learner can send to a teacher. It holds the
// set id, an optional nickname and the raw responses. Nothing else.

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(code) {
  const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeResult(setId, responses, name = '') {
  const flat = responses.map((r) => `${r.a}${r.r}${r.c}`).join('');
  return 'U1.' + toBase64Url(JSON.stringify({ s: setId, n: name.slice(0, 40), r: flat }));
}

export function decodeResult(code) {
  const trimmed = String(code).trim();
  if (!trimmed.startsWith('U1.')) throw new Error('Not a result code');
  let data;
  try {
    data = JSON.parse(fromBase64Url(trimmed.slice(3)));
  } catch {
    throw new Error('Result code is damaged');
  }
  if (typeof data.s !== 'string' || typeof data.r !== 'string' || !/^(\d{3})+$/.test(data.r)) {
    throw new Error('Result code is damaged');
  }
  const responses = [];
  for (let i = 0; i < data.r.length; i += 3) {
    responses.push({ a: +data.r[i], r: +data.r[i + 1], c: +data.r[i + 2] });
  }
  return { setId: data.s, name: typeof data.n === 'string' ? data.n : '', responses };
}

// ---- Class view ---------------------------------------------------------

export function aggregate(set, results) {
  const summaries = results.map((res) => ({ name: res.name, summary: summarize(set, res.responses) }));
  const n = summaries.length;

  const perItem = set.items.map((item, i) => {
    const counts = Object.fromEntries(CATEGORY_ORDER.map((k) => [k, 0]));
    for (const s of summaries) counts[s.summary.items[i].category] += 1;
    return { id: item.id, counts };
  });

  const perMisconception = Object.keys(set.misconceptions)
    .map((id) => {
      const holders = summaries.filter((s) =>
        s.summary.misconceptions.some((m) => m.id === id && (m.level === 'strong' || m.level === 'likely')),
      );
      return { id, students: holders.length, names: holders.map((h) => h.name).filter(Boolean) };
    })
    .sort((x, y) => y.students - x.students);

  const sum = (f) => summaries.reduce((acc, s) => acc + f(s.summary), 0);
  return {
    n,
    total: set.items.length,
    meanQuizScore: n ? sum((s) => s.quizScore) / n : 0,
    meanUnderstood: n ? sum((s) => s.understood) / n : 0,
    perItem,
    perMisconception,
    students: summaries.map((s) => ({
      name: s.name,
      quizScore: s.summary.quizScore,
      understood: s.summary.understood,
      flagged: s.summary.misconceptions.filter((m) => m.level !== 'possible').map((m) => m.id),
    })),
  };
}

// ---- Set validation -----------------------------------------------------
// Used for the built-in sets in tests and for sets a teacher loads from a file.

export function validateSet(set) {
  const errors = [];
  const isText = (v) => typeof v === 'string' && v.trim().length > 0;
  if (!set || typeof set !== 'object') return ['The file is not a JSON object.'];
  if (!isText(set.id) || !/^[a-z0-9-]+$/.test(set.id)) errors.push('"id" must be lowercase letters, digits and dashes.');
  if (!isText(set.title)) errors.push('"title" is missing.');
  if (!set.misconceptions || typeof set.misconceptions !== 'object') errors.push('"misconceptions" is missing.');
  if (!Array.isArray(set.items) || set.items.length === 0) errors.push('"items" must be a non-empty list.');
  if (errors.length) return errors;

  for (const [id, m] of Object.entries(set.misconceptions)) {
    for (const field of ['name', 'belief', 'actually']) {
      if (!isText(m[field])) errors.push(`Misconception "${id}": "${field}" is missing.`);
    }
    if (m.check) {
      const opts = m.check.options;
      if (!isText(m.check.stem) || !Array.isArray(opts) || opts.filter((o) => o.correct === true).length !== 1) {
        errors.push(`Misconception "${id}": the check question needs a stem and exactly one correct option.`);
      }
    }
  }

  const seen = new Set();
  const used = new Set();
  set.items.forEach((item, idx) => {
    const where = `Item ${idx + 1}`;
    if (!isText(item.id)) errors.push(`${where}: "id" is missing.`);
    if (seen.has(item.id)) errors.push(`${where}: duplicate id "${item.id}".`);
    seen.add(item.id);
    if (!isText(item.stem)) errors.push(`${where}: "stem" is missing.`);
    for (const tier of ['answers', 'reasons']) {
      const opts = item[tier];
      if (!Array.isArray(opts) || opts.length < 2 || opts.length > 9) {
        errors.push(`${where}: "${tier}" needs between 2 and 9 options.`);
        continue;
      }
      if (opts.filter((o) => o.correct === true).length !== 1) {
        errors.push(`${where}: "${tier}" needs exactly one option marked correct.`);
      }
      opts.forEach((o, j) => {
        if (!isText(o.text)) errors.push(`${where}: ${tier} option ${j + 1} has no text.`);
        if (o.correct && o.m) errors.push(`${where}: ${tier} option ${j + 1} is correct and also tagged with a misconception.`);
        if (o.m) {
          used.add(o.m);
          if (!set.misconceptions[o.m]) errors.push(`${where}: ${tier} option ${j + 1} points to unknown misconception "${o.m}".`);
        }
      });
    }
  });

  for (const id of Object.keys(set.misconceptions)) {
    if (!used.has(id)) errors.push(`Misconception "${id}" is never used by any option.`);
  }
  return errors;
}

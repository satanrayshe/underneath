import {
  CONFIDENCE, CATEGORIES, CATEGORY_ORDER,
  summarize, encodeResult, decodeResult, aggregate, validateSet,
} from './engine.js';
import { EXPERIMENTS } from './sims.js';
import { sampleClass } from './sample.js';

const BUILT_IN = ['forces', 'decimals', 'chance'];
const STORE_KEY = 'underneath.v1';
const main = document.getElementById('main');
const sets = new Map();

// ---- helpers ------------------------------------------------------------

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) node.append(c);
  return node;
}

function loadStore() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; }
}
function saveStore(patch) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify({ ...loadStore(), ...patch })); } catch { /* storage unavailable */ }
}

function show(title, ...nodes) {
  document.title = title ? `${title} · Underneath` : 'Underneath: what is under the right answer';
  main.replaceChildren(...nodes.flat().filter(Boolean));
  window.scrollTo(0, 0);
  for (const a of document.querySelectorAll('.site-header nav a')) {
    const here = a.getAttribute('href') === (location.hash.startsWith('#/class') ? '#/class' : location.hash.startsWith('#/method') ? '#/method' : '#/');
    if (here) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// ---- home ---------------------------------------------------------------

function viewHome() {
  const store = loadStore();
  const cards = [...sets.values()].map((set) => {
    const last = store.results?.[set.id];
    return el('li', { class: 'set-card' },
      el('div', {},
        el('h3', {}, set.title),
        el('p', { class: 'meta' }, `${set.audience || 'Custom set'} · ${plural(set.items.length, 'question')} · about ${Math.max(2, Math.round(set.items.length * 0.7))} minutes`),
        set.blurb && el('p', {}, set.blurb),
      ),
      el('div', { class: 'btn-row' },
        el('a', { class: 'btn', href: `#/quiz/${set.id}` }, last ? 'Take again' : 'Start'),
        last && el('a', { class: 'btn secondary', href: `#/r/${last}` }, 'Last report'),
      ),
    );
  });

  show('',
    el('h1', {}, 'A right answer can hide a wrong idea.'),
    el('p', { class: 'lede' },
      'A quiz records what you answered. Underneath also asks why you chose it and how sure you were, and then tells you which of your right answers you actually understand.'),
    el('div', { class: 'example', role: 'group', 'aria-label': 'Example' },
      el('div', {},
        el('div', { class: 'tag' }, 'What a quiz sees'),
        el('div', { class: 'q' }, 'Which is larger, 0.45 or 0.6?'),
        el('p', {}, 'Answer: 0.6'),
        el('div', { class: 'verdict ok' }, 'Correct. 1 mark.'),
      ),
      el('div', {},
        el('div', { class: 'tag' }, 'What is underneath'),
        el('div', { class: 'q' }, 'Why?'),
        el('p', {}, '“It has fewer digits, and shorter decimals are always larger.”'),
        el('div', { class: 'verdict warn' }, 'Right answer, wrong reason. The same rule says 0.3 beats 0.35.'),
      ),
    ),
    el('h2', {}, 'Pick a diagnostic'),
    el('p', { class: 'muted' }, 'Each question has three parts: your answer, your reason, and how sure you are. There is no timer and nothing is shown until the end.'),
    el('ul', { class: 'set-list' }, cards),
    el('p', { class: 'small muted' }, 'Teaching a class? ', el('a', { href: '#/class' }, 'Collect result codes and see which ideas your students share'), ', or load your own questions.'),
  );
}

// ---- quiz ---------------------------------------------------------------

function viewQuiz(setId) {
  const set = sets.get(setId);
  if (!set) return viewMissing();
  const responses = [];
  let index = 0;

  function radioGroup(name, legend, options, onPick) {
    return el('fieldset', {},
      el('legend', {}, legend),
      options.map((text, i) => el('label', { class: 'opt' },
        el('input', { type: 'radio', name, value: String(i), onchange: () => onPick(i) }),
        el('span', {}, text),
      )),
    );
  }

  function render() {
    const item = set.items[index];
    const resp = { a: null, r: null, c: null };
    const next = el('button', { class: 'btn', type: 'button', disabled: true },
      index === set.items.length - 1 ? 'See what is underneath' : 'Next question');

    const reasons = radioGroup('reason', '2. Why? Pick the reason closest to your own thinking',
      item.reasons.map((o) => o.text), (i) => { resp.r = i; confidence.classList.remove('locked'); refresh(); });
    const confidence = radioGroup('confidence', '3. How sure are you?', CONFIDENCE, (i) => { resp.c = i; refresh(); });
    const confWrap = el('div', { class: 'conf' }, [...confidence.querySelectorAll('.opt')]);
    confidence.append(confWrap);
    const answers = radioGroup('answer', '1. Your answer',
      item.answers.map((o) => o.text), (i) => { resp.a = i; reasons.classList.remove('locked'); refresh(); });
    reasons.classList.add('locked');
    confidence.classList.add('locked');

    function refresh() { next.disabled = resp.a === null || resp.r === null || resp.c === null; }

    next.addEventListener('click', () => {
      responses.push({ ...resp });
      index += 1;
      if (index < set.items.length) return render();
      const code = encodeResult(set.id, responses);
      const store = loadStore();
      saveStore({ results: { ...(store.results || {}), [set.id]: code } });
      location.hash = `#/r/${code}`;
    });

    show(set.title,
      el('p', { class: 'muted small' }, `${set.title} · question ${index + 1} of ${set.items.length}`),
      el('div', { class: 'progress', 'aria-hidden': 'true' },
        set.items.map((_, i) => el('span', { class: i < index ? 'done' : i === index ? 'now' : '' }))),
      el('form', { class: 'item-card', onsubmit: (e) => e.preventDefault() },
        el('div', { class: 'stem' }, item.stem),
        answers, reasons, confidence,
        el('div', { class: 'btn-row' }, next),
      ),
    );
    main.querySelector('input')?.focus({ preventScroll: true });
  }
  render();
}

// ---- report -------------------------------------------------------------

function checkPanel(check) {
  const feedback = el('p', { class: 'check-feedback', 'aria-live': 'polite' });
  const buttons = check.options.map((opt) => el('button', { class: 'check-opt', type: 'button' }, opt.text));
  buttons.forEach((btn, i) => btn.addEventListener('click', () => {
    const opt = check.options[i];
    buttons.forEach((b) => b.classList.remove('right', 'wrong'));
    btn.classList.add(opt.correct ? 'right' : 'wrong');
    feedback.textContent = (opt.correct ? 'Correct. ' : 'Not quite. ') + (opt.feedback || '');
  }));
  return el('div', { class: 'panel' }, el('h4', {}, 'Check it on a new question'), el('p', {}, check.stem), buttons, feedback);
}

function experimentPanel(key) {
  const exp = EXPERIMENTS[key];
  if (!exp) return null;
  const body = el('div');
  exp.mount(body);
  return el('div', { class: 'panel' }, el('h4', {}, exp.title), body);
}

const LEVEL_TEXT = {
  strong: 'Strong evidence',
  likely: 'Likely',
  possible: 'Possible, from one pick you marked as a guess',
};

function misconceptionCard(set, m, responses) {
  const info = set.misconceptions[m.id];
  const said = [];
  set.items.forEach((item, i) => {
    if (!m.items.includes(item.id)) return;
    for (const opt of [item.reasons[responses[i].r], item.answers[responses[i].a]]) {
      if (opt.m === m.id) { said.push(opt.text); break; }
    }
  });
  return el('article', { class: `mis-card level-${m.level}` },
    el('h3', {}, info.name),
    el('p', { class: 'evidence' },
      `${LEVEL_TEXT[m.level]}: you chose this idea on ${m.hits} of the ${plural(m.probes, 'question')} that test it` +
      (m.sureHits ? `, ${m.sureHits === m.hits ? 'each time' : `${m.sureHits} of them`} with confidence.` : '.')),
    el('blockquote', { class: 'said' }, said.map((t) => el('p', {}, `“${t}”`))),
    el('dl', {},
      el('dt', {}, 'The idea'), el('dd', {}, info.belief),
      info.tempting && [el('dt', {}, 'Why it is tempting'), el('dd', {}, info.tempting)],
      el('dt', {}, 'What holds up instead'), el('dd', {}, info.actually),
    ),
    info.experiment && experimentPanel(info.experiment),
    info.check && checkPanel(info.check),
    info.source && el('p', { class: 'source' }, `Documented in: ${info.source}`),
  );
}

function itemRow(item, n, resp, result) {
  const answer = item.answers[resp.a];
  const reason = item.reasons[resp.r];
  const rightAnswer = item.answers.find((o) => o.correct);
  const rightReason = item.reasons.find((o) => o.correct);
  const mark = (ok) => el('span', { class: ok ? 'mark-right' : 'mark-wrong' }, ok ? 'Right: ' : 'Wrong: ');
  return el('div', { class: 'item-row', id: `item-${n}` },
    el('span', { class: `badge cat-${result.category}` }, `${n}. ${CATEGORIES[result.category].label}`),
    el('div', { class: 'q' }, item.stem),
    el('ul', {},
      el('li', {}, mark(result.answerCorrect), 'you answered “', answer.text, '”',
        !result.answerCorrect && el('span', { class: 'muted' }, ` The answer is “${rightAnswer.text}”`)),
      el('li', {}, mark(result.reasonCorrect), 'your reason was “', reason.text, '”'),
      !result.reasonCorrect && el('li', {}, el('span', { class: 'muted' }, 'A reason that holds: '), rightReason.text),
      el('li', { class: 'muted' }, `Confidence: ${CONFIDENCE[Math.min(resp.c, 2)].toLowerCase()}. ${CATEGORIES[result.category].short}`),
    ),
    [answer.note, reason.note].filter(Boolean).map((t) => el('div', { class: 'note' }, t)),
  );
}

function viewReport(code) {
  let decoded, set, summary;
  try {
    decoded = decodeResult(code);
    set = sets.get(decoded.setId);
    if (!set) {
      return show('Report',
        el('h1', {}, 'This report uses a question set that is not loaded here.'),
        el('p', {}, `The code refers to a set called “${decoded.setId}”. If your teacher gave you a question file, load it on the `,
          el('a', { href: '#/class' }, 'teacher page'), ' and open the link again.'));
    }
    summary = summarize(set, decoded.responses);
  } catch (err) {
    return show('Report', el('h1', {}, 'That result code could not be read.'),
      el('p', {}, err.message + '. Check that the whole code was copied.'), el('a', { class: 'btn', href: '#/' }, 'Back to the diagnostics'));
  }

  const { quizScore, understood, total, counts } = summary;
  const hidden = quizScore - understood;
  const flagged = summary.misconceptions;

  let verdict;
  if (understood === total) verdict = 'Every answer was right, for a sound reason, and you were sure. On these questions there is nothing hiding underneath.';
  else if (hidden > 0) verdict = `${plural(hidden, 'mark')} on a normal quiz would have come from ${hidden === 1 ? 'an answer' : 'answers'} you guessed or reached for a reason that does not hold.`;
  else verdict = 'Your score and your understanding line up on these questions: no marks came from guesses or faulty reasons.';

  const nameInput = el('input', { type: 'text', id: 'nick', maxlength: '40', value: decoded.name, placeholder: 'e.g. Asha, or a roll number', autocomplete: 'off' });
  const codeOut = el('div', { class: 'code-out' }, code);
  const copied = el('span', { class: 'small muted', 'aria-live': 'polite' });
  let currentCode = code;
  nameInput.addEventListener('input', () => {
    currentCode = encodeResult(set.id, decoded.responses, nameInput.value.trim());
    codeOut.textContent = currentCode;
  });
  const copy = async (text, what) => {
    try { await navigator.clipboard.writeText(text); copied.textContent = `${what} copied.`; }
    catch { copied.textContent = 'Copying is blocked here. Select the code and copy it by hand.'; }
  };

  show(`${set.title} report`,
    el('p', { class: 'muted small' }, `${set.title}${decoded.name ? ` · ${decoded.name}` : ''}`),
    el('h1', {}, hidden > 0 ? 'The score and the understanding are not the same number.' : 'Here is what is underneath.'),
    el('div', { class: 'headline' },
      el('div', { class: 'score-box' },
        el('div', { class: 'label' }, 'What a quiz would report'),
        el('div', { class: 'num' }, String(quizScore), el('small', {}, ` / ${total}`)),
        el('p', {}, 'Right answers, counted the usual way.')),
      el('div', { class: 'score-box real' },
        el('div', { class: 'label' }, 'Understood'),
        el('div', { class: 'num' }, String(understood), el('small', {}, ` / ${total}`)),
        el('p', {}, 'Right answer, right reason, and sure of it.')),
    ),
    el('p', { class: 'lede' }, verdict),

    el('div', { class: 'strip' }, summary.items.map((it, i) =>
      el('a', { class: `cat-${it.category}`, href: `#item-${i + 1}`, title: CATEGORIES[it.category].label, 'aria-label': `Question ${i + 1}: ${CATEGORIES[it.category].label}`,
        onclick: (e) => { e.preventDefault(); const d = main.querySelector('details.items'); d.open = true; document.getElementById(`item-${i + 1}`).scrollIntoView({ behavior: 'smooth', block: 'center' }); } }, String(i + 1)))),
    el('ul', { class: 'legend' }, CATEGORY_ORDER.filter((k) => counts[k]).map((k) =>
      el('li', {}, el('span', { class: `sw cat-${k}` }), `${CATEGORIES[k].label} (${counts[k]})`))),

    el('h2', {}, flagged.length ? 'Ideas worth a second look' : 'No known misconception showed up'),
    flagged.length
      ? el('p', { class: 'muted' }, 'These are common, well-documented ideas. Holding one says nothing about ability. Each card shows what you said, why the idea is attractive, and a way to test it yourself.')
      : el('p', { class: 'muted' }, 'None of your choices matched the misconceptions this set looks for.'),
    flagged.map((m) => misconceptionCard(set, m, decoded.responses)),

    el('h2', {}, 'Question by question'),
    el('details', { class: 'items', open: flagged.length === 0 },
      el('summary', {}, `Show all ${total} questions with your answers and reasons`),
      set.items.map((item, i) => itemRow(item, i + 1, decoded.responses[i], summary.items[i]))),

    el('h2', {}, 'Send this to your teacher'),
    el('div', { class: 'share' },
      el('label', { for: 'nick' }, 'Name or nickname (optional)'),
      nameInput,
      codeOut,
      el('div', { class: 'btn-row' },
        el('button', { class: 'btn', type: 'button', onclick: () => copy(currentCode, 'Code') }, 'Copy code'),
        el('button', { class: 'btn secondary', type: 'button', onclick: () => copy(`${location.origin}${location.pathname}#/r/${currentCode}`, 'Link') }, 'Copy link to this report'),
        el('button', { class: 'btn secondary', type: 'button', onclick: () => window.print() }, 'Print'),
        el('a', { class: 'btn secondary', href: `#/quiz/${set.id}` }, 'Take it again'),
        copied),
      el('p', { class: 'small muted', style: 'margin:12px 0 0' }, 'The code holds your choices and the name you type here. It is only shared if you send it.')),

    el('p', { class: 'caveat' }, `${plural(total, 'question')} can point at an idea; they cannot prove it. Treat this report as a place to start a conversation, not as a grade. `,
      el('a', { href: '#/method' }, 'How the categories are worked out')),
  );
}

// ---- teacher view -------------------------------------------------------

function viewClass() {
  const store = loadStore();
  const select = el('select', { id: 'class-set' }, [...sets.values()].map((s) => el('option', { value: s.id }, s.title)));
  const box = el('textarea', { id: 'codes', placeholder: 'Paste result codes or report links here, one per line', spellcheck: 'false' });
  const out = el('div', { 'aria-live': 'polite' });
  let isSample = false;

  function run() {
    const set = sets.get(select.value);
    const found = box.value.match(/U1\.[A-Za-z0-9_-]+/g) || [];
    const results = [];
    let skipped = 0;
    for (const code of found) {
      try {
        const res = decodeResult(code);
        if (res.setId !== set.id) { skipped += 1; continue; }
        summarize(set, res.responses);
        results.push(res);
      } catch { skipped += 1; }
    }
    if (!results.length) {
      out.replaceChildren(el('p', { class: 'error' }, found.length
        ? `None of the ${plural(found.length, 'code')} belong to “${set.title}”. Check the set chosen above.`
        : 'No result codes found. A code starts with U1.'));
      return;
    }
    const agg = aggregate(set, results);
    const pct = (k) => `${Math.round((100 * k) / agg.n)}%`;

    out.replaceChildren(
      isSample && el('div', { class: 'sample-flag' }, 'This is generated sample data, not real students. It is here so you can see what the class view looks like.'),
      el('div', { class: 'headline' },
        el('div', { class: 'score-box' },
          el('div', { class: 'label' }, 'Class average a quiz would report'),
          el('div', { class: 'num' }, agg.meanQuizScore.toFixed(1), el('small', {}, ` / ${agg.total}`)),
          el('p', {}, `${plural(agg.n, 'student')}${skipped ? `, ${plural(skipped, 'code')} skipped (other set or damaged)` : ''}`)),
        el('div', { class: 'score-box real' },
          el('div', { class: 'label' }, 'Class average understood'),
          el('div', { class: 'num' }, agg.meanUnderstood.toFixed(1), el('small', {}, ` / ${agg.total}`)),
          el('p', {}, 'Right answer, right reason, and sure of it.'))),

      el('h2', {}, 'Which ideas to reteach'),
      el('p', { class: 'muted' }, 'Students counted here chose the idea with confidence at least once, or on two or more questions.'),
      el('table', { class: 'bar-table' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Misconception'), el('th', {}, 'Students'), el('th', { class: 'bar-cell' }, 'Share of class'))),
        el('tbody', {}, agg.perMisconception.map((m) => el('tr', {},
          el('td', {}, set.misconceptions[m.id].name),
          el('td', { class: 'num-cell' }, `${m.students} (${pct(m.students)})`),
          el('td', { class: 'bar-cell' }, el('div', { class: 'bar', style: `width:${(100 * m.students) / agg.n}%` })))))),

      el('h2', {}, 'Question by question'),
      el('ul', { class: 'legend' }, CATEGORY_ORDER.map((k) => el('li', {}, el('span', { class: `sw cat-${k}` }), CATEGORIES[k].label))),
      el('table', { class: 'bar-table' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Question'), el('th', { class: 'bar-cell' }, 'How the class split'), el('th', {}, 'Right answer, not understood'))),
        el('tbody', {}, agg.perItem.map((it, i) => {
          const hiddenCount = it.counts.fragile + it.counts.wrongReason;
          return el('tr', {},
            el('td', {}, `${i + 1}. ${set.items[i].stem.length > 70 ? set.items[i].stem.slice(0, 68) + '…' : set.items[i].stem}`),
            el('td', { class: 'bar-cell' }, el('div', { class: 'stack', role: 'img', 'aria-label': CATEGORY_ORDER.map((k) => `${CATEGORIES[k].label} ${it.counts[k]}`).join(', ') },
              CATEGORY_ORDER.map((k) => el('span', { class: `cat-${k}`, style: `width:${(100 * it.counts[k]) / agg.n}%`, title: `${CATEGORIES[k].label}: ${it.counts[k]}` })))),
            el('td', { class: 'num-cell' }, `${hiddenCount} (${pct(hiddenCount)})`));
        }))),

      el('h2', {}, 'Students'),
      el('table', { class: 'bar-table' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Name'), el('th', {}, 'Quiz score'), el('th', {}, 'Understood'), el('th', {}, 'Ideas flagged'))),
        el('tbody', {}, agg.students.map((s, i) => el('tr', {},
          el('td', {}, s.name || `(no name ${i + 1})`),
          el('td', { class: 'num-cell' }, `${s.quizScore} / ${agg.total}`),
          el('td', { class: 'num-cell' }, `${s.understood} / ${agg.total}`),
          el('td', {}, s.flagged.map((id) => set.misconceptions[id].name).join('; ') || 'none'))))),
      el('div', { class: 'btn-row', style: 'margin-top:16px' }, el('button', { class: 'btn secondary', type: 'button', onclick: () => window.print() }, 'Print this summary')),
    );
  }

  // Custom sets
  const fileInput = el('input', { type: 'file', accept: '.json,application/json', id: 'set-file' });
  const fileMsg = el('div', { 'aria-live': 'polite' });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    if (!file) return;
    let data;
    try { data = JSON.parse(await file.text()); }
    catch { fileMsg.replaceChildren(el('p', { class: 'error' }, 'That file is not valid JSON.')); return; }
    const errors = validateSet(data);
    if (!errors.length && BUILT_IN.includes(data.id)) errors.push(`The id "${data.id}" is used by a built-in set. Choose another id.`);
    if (errors.length) {
      fileMsg.replaceChildren(el('p', { class: 'error' }, 'The set was not loaded:'), el('ul', { class: 'error-list' }, errors.slice(0, 12).map((e) => el('li', {}, e))));
      return;
    }
    const custom = (loadStore().custom || []).filter((s) => s.id !== data.id);
    saveStore({ custom: [...custom, data] });
    sets.set(data.id, data);
    viewClass();
    document.getElementById('set-msg').replaceChildren(el('p', {}, `Loaded “${data.title}”. It now appears on the `, el('a', { href: '#/' }, 'diagnostics page'), '. Students need to load the same file in their browser before taking it.'));
  });
  const customIds = (store.custom || []).map((s) => s.id);

  show('For teachers',
    el('h1', {}, 'See which ideas your class shares.'),
    el('p', { class: 'lede' }, 'Ask students to take a diagnostic and send you the result code from the end of their report. Paste the codes here. Nothing is uploaded; the summary is worked out in this browser tab.'),
    el('div', { class: 'share' },
      el('label', { for: 'class-set' }, 'Diagnostic'), select,
      el('label', { for: 'codes', style: 'margin-top:14px' }, 'Result codes'), box,
      el('div', { class: 'btn-row', style: 'margin-top:12px' },
        el('button', { class: 'btn', type: 'button', onclick: () => { isSample = false; run(); } }, 'Summarise'),
        el('button', { class: 'btn secondary', type: 'button', onclick: () => {
          box.value = sampleClass(sets.get(select.value)).join('\n'); isSample = true; run();
        } }, 'Fill with a sample class of 24'))),
    out,
    el('h2', {}, 'Use your own questions'),
    el('p', {}, 'A question set is one JSON file: a list of misconceptions, and items whose wrong answers and wrong reasons point at them. Start from the ',
      el('a', { href: 'examples/template.json', download: 'template.json' }, 'template'), ', then load your file here. It is checked before it is accepted and stays in this browser.'),
    el('div', { class: 'share' }, el('label', { for: 'set-file' }, 'Question set file (.json)'), fileInput, fileMsg, el('div', { id: 'set-msg' }),
      customIds.length > 0 && el('p', { class: 'small', style: 'margin:12px 0 0' }, `Loaded in this browser: ${customIds.map((id) => sets.get(id)?.title).join(', ')}. `,
        el('button', { class: 'btn secondary', type: 'button', onclick: () => { for (const id of customIds) sets.delete(id); saveStore({ custom: [] }); viewClass(); } }, 'Remove'))),
  );
}

// ---- method -------------------------------------------------------------

function viewMethod() {
  const rows = [
    ['Right', 'Right', 'Sure', 'understood'],
    ['Right', 'Right', 'Guessing', 'fragile'],
    ['Right', 'Wrong', 'Any', 'wrongReason'],
    ['Wrong', 'Right', 'Any', 'slip'],
    ['Wrong', 'Wrong', 'Sure', 'misconception'],
    ['Wrong', 'Wrong', 'Guessing', 'gap'],
  ];
  const refs = new Set([
    'Treagust, D. F. (1988). Development and use of diagnostic tests to evaluate students\' misconceptions in science. International Journal of Science Education, 10(2), 159-169.',
    'Hasan, S., Bagayoko, D., & Kelley, E. L. (1999). Misconceptions and the Certainty of Response Index (CRI). Physics Education, 34(5), 294-299.',
    'Peşman, H., & Eryılmaz, A. (2010). Development of a three-tier test to assess misconceptions about simple electric circuits. The Journal of Educational Research, 103(3), 208-222.',
  ]);
  for (const id of BUILT_IN) for (const s of sets.get(id)?.sources || []) refs.add(s);

  show('Method',
    el('div', { class: 'method' },
      el('h1', {}, 'How it works'),
      el('p', { class: 'lede' }, 'A mark for a right answer treats three different students the same: one who understands, one who guessed, and one who got there with a rule that will fail on the next question. Underneath separates them.'),
      el('h2', {}, 'Three tiers per question'),
      el('p', {}, 'Every question asks for an answer, then a reason, then a confidence rating. Wrong answers and wrong reasons are not filler. Each one is written to match a specific misconception from the research literature, so choosing it is evidence of holding that idea. Some wrong reasons are deliberately paired with the right answer.'),
      el('p', {}, 'This format is the three-tier diagnostic test used in science education research. Two-tier tests (answer plus reason) go back to Treagust (1988). The confidence tier, which separates a firmly held wrong idea from a plain lack of knowledge, follows Hasan, Bagayoko and Kelley (1999).'),
      el('h2', {}, 'The six outcomes'),
      el('table', {},
        el('thead', {}, el('tr', {}, el('th', {}, 'Answer'), el('th', {}, 'Reason'), el('th', {}, 'Confidence'), el('th', {}, 'Reported as'))),
        el('tbody', {}, rows.map(([a, r, c, k]) => el('tr', {}, el('td', {}, a), el('td', {}, r), el('td', {}, c),
          el('td', {}, el('span', { class: `badge cat-${k}` }, CATEGORIES[k].label), el('div', { class: 'small muted' }, CATEGORIES[k].short)))))),
      el('p', {}, '“Sure” means fairly sure or certain. The quiz score counts the first three rows. Only the first row counts as understood.'),
      el('h2', {}, 'When a misconception is flagged'),
      el('p', {}, 'Each misconception is tested by at least two questions. It is reported as strong evidence if you chose it with confidence on two or more questions, likely if you chose it with confidence once or while guessing twice, and possible if you chose it once while guessing.'),
      el('h2', {}, 'Limits'),
      el('ul', {},
        el('li', {}, 'Six questions give a first screen. They do not replace a conversation with the learner.'),
        el('li', {}, 'A multiple-choice reason can only offer ideas the author thought of. A learner with a different wrong idea is shown as a wrong reason without a named misconception.'),
        el('li', {}, 'The built-in questions were written for this project and modelled on the published findings below. They have not been through the validation a research instrument gets, such as student interviews and reliability statistics.'),
        el('li', {}, 'Confidence is self-reported. Some learners rate themselves low or high as a habit.')),
      el('h2', {}, 'Sources'),
      el('ul', { class: 'refs' }, [...refs].map((r) => el('li', {}, r))),
    ),
  );
}

function viewMissing() {
  show('Not found', el('h1', {}, 'That page does not exist.'), el('a', { class: 'btn', href: '#/' }, 'Back to the diagnostics'));
}

// ---- boot ---------------------------------------------------------------

function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  if (!parts[0]) return viewHome();
  if (parts[0] === 'quiz') return viewQuiz(parts[1]);
  if (parts[0] === 'r') return viewReport(parts.slice(1).join('/'));
  if (parts[0] === 'class') return viewClass();
  if (parts[0] === 'method') return viewMethod();
  // In-page anchors such as #item-3 are not routes.
  if (!location.hash.startsWith('#/')) return undefined;
  return viewMissing();
}

async function boot() {
  try {
    const loaded = await Promise.all(BUILT_IN.map(async (id) => {
      const res = await fetch(`data/${id}.json`);
      if (!res.ok) throw new Error(`data/${id}.json: ${res.status}`);
      return res.json();
    }));
    for (const set of loaded) sets.set(set.id, set);
  } catch (err) {
    show('', el('h1', {}, 'The question sets could not be loaded.'),
      el('p', {}, 'If you opened index.html straight from disk, serve the folder instead: run “npm start” and open the address it prints.'),
      el('p', { class: 'muted small' }, String(err.message)));
    return;
  }
  for (const set of loadStore().custom || []) {
    if (!validateSet(set).length && !sets.has(set.id)) sets.set(set.id, set);
  }
  window.addEventListener('hashchange', route);
  route();
}

boot();

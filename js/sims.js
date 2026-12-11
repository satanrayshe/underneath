// Small experiments a learner can run against their own prediction.
// Each function takes a container element and fills it.

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  for (const c of children) node.append(c);
  return node;
}

// ---- Puck on ice: a force is only present during the hit -----------------

function puck(root) {
  const W = 720, H = 170;
  const canvas = el('canvas', { width: W, height: H, role: 'img', 'aria-label': 'A puck sliding along a track' });
  const ctx = canvas.getContext('2d');
  const friction = el('input', { type: 'range', min: '0', max: '3', step: '0.5', value: '0', 'aria-label': 'Friction' });
  const frictionLabel = el('span', {}, 'none (ideal ice)');
  const readout = el('p', { class: 'sim-readout', 'aria-live': 'polite' }, 'Predict first: after the hit, what will the puck do if there is no friction at all?');

  let x = 60, v = 0, hitLeft = 0, travelled = 0, raf = 0, last = 0;

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#eef4f6';
    ctx.fillRect(0, 96, W, 34);
    ctx.strokeStyle = '#b9c7cc';
    for (let i = 0; i < W; i += 60) {
      const off = ((i - travelled) % W + W) % W;
      ctx.beginPath(); ctx.moveTo(off, 96); ctx.lineTo(off, 130); ctx.stroke();
    }
    ctx.fillStyle = '#1d1c1a';
    ctx.beginPath(); ctx.roundRect(x - 22, 76, 44, 20, 5); ctx.fill();

    ctx.font = '15px system-ui, sans-serif';
    if (hitLeft > 0) {
      arrow(x - 80, 86, x - 26, 86, '#c2413b');
      ctx.fillStyle = '#c2413b';
      ctx.fillText('force from the stick', x - 90, 62);
    } else if (v > 0 && +friction.value > 0) {
      arrow(x + 70, 110, x + 26, 110, '#c2413b');
      ctx.fillStyle = '#c2413b';
      ctx.fillText('friction', x + 76, 115);
    }
    ctx.fillStyle = '#5f5b54';
    ctx.fillText(`speed ${v.toFixed(1)} m/s`, 16, 28);
    const force = hitLeft > 0 ? 'stick pushing forward' : v > 0 && +friction.value > 0 ? 'friction pushing backward' : 'none';
    ctx.fillText(`horizontal force on puck: ${force}`, 16, 50);
  }

  function arrow(x1, y1, x2, y2, color) {
    const dir = Math.sign(x2 - x1);
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2 - dir * 8, y2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2 - dir * 12, y2 - 7); ctx.lineTo(x2 - dir * 12, y2 + 7); ctx.fill();
    ctx.lineWidth = 1;
  }

  function step(t) {
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    if (hitLeft > 0) { v += 40 * dt; hitLeft -= dt; }
    else if (v > 0) v = Math.max(0, v - +friction.value * dt);
    travelled += v * 40 * dt;
    x = Math.min(x + v * 40 * dt, W / 2);
    draw();
    if (v > 0 || hitLeft > 0) raf = requestAnimationFrame(step);
    else {
      raf = 0;
      readout.textContent = 'The puck stopped. The only force after the hit was friction, pointing backwards. Now set friction to none and hit it again.';
    }
  }

  function hit() {
    cancelAnimationFrame(raf);
    x = 60; v = 0; travelled = 0; hitLeft = 0.15; last = performance.now();
    readout.textContent = +friction.value === 0
      ? 'The stick touched the puck for a fraction of a second. Since then the force on the puck is zero, and the speed is not changing. It will slide like this for as long as you watch.'
      : 'Watch the speed. The stick is long gone; friction is the only force, and it is what slows the puck.';
    raf = requestAnimationFrame(step);
  }

  friction.addEventListener('input', () => {
    const f = +friction.value;
    frictionLabel.textContent = f === 0 ? 'none (ideal ice)' : f < 1.5 ? 'a little' : f < 2.5 ? 'some' : 'a lot';
  });

  root.append(
    canvas,
    el('div', { class: 'sim-controls' },
      el('button', { class: 'btn', type: 'button', onclick: hit }, 'Hit the puck'),
      el('button', { class: 'btn secondary', type: 'button', onclick: () => { cancelAnimationFrame(raf); raf = 0; x = 60; v = 0; travelled = 0; hitLeft = 0; draw(); } }, 'Reset'),
      el('label', {}, 'Friction', friction, frictionLabel),
    ),
    readout,
  );
  draw();
}

// ---- Decimal bars: compare by place value ---------------------------------

function decimals(root) {
  const rows = [];
  const verdict = el('p', { class: 'sim-readout', 'aria-live': 'polite' });
  const names = ['tenths', 'hundredths', 'thousandths'];

  function parse(str) {
    const m = /^0?\.(\d{1,3})$/.exec(str.trim());
    return m ? { digits: m[1], value: Number('0.' + m[1]) } : null;
  }

  function update() {
    const parsed = rows.map((r) => parse(r.input.value));
    rows.forEach((r, i) => {
      const p = parsed[i];
      r.fill.style.width = p ? `${p.value * 100}%` : '0';
      r.words.textContent = p
        ? [...p.digits].map((d, j) => `${d} ${names[j]}`).join(' + ') + ` = ${Math.round(p.value * 1000)} thousandths`
        : 'Type a decimal between 0 and 1 with up to three digits, such as 0.45';
    });
    const [a, b] = parsed;
    if (!a || !b) { verdict.textContent = ''; return; }
    const [sa, sb] = rows.map((r) => r.input.value.trim().replace(/^\./, '0.'));
    if (a.value === b.value) verdict.textContent = `${sa} and ${sb} are the same number.`;
    else {
      const big = a.value > b.value ? sa : sb;
      const longer = a.digits.length === b.digits.length ? null : (a.digits.length > b.digits.length ? sa : sb);
      verdict.textContent = `${big} is larger. ` + (longer === null
        ? 'Both have the same number of digits, so neither shortcut is tested here. Try two decimals of different lengths.'
        : longer === big
          ? 'Here the longer decimal is the larger one. Now find a pair where the shorter one wins.'
          : 'Here the shorter decimal is the larger one. Now find a pair where the longer one wins.');
    }
  }

  ['0.45', '0.6'].forEach((start, i) => {
    const input = el('input', { type: 'text', inputmode: 'decimal', value: start, 'aria-label': `Decimal ${i + 1}` });
    const fill = el('div', { class: 'dec-fill' });
    const words = el('div', { class: 'dec-words' });
    input.addEventListener('input', update);
    rows.push({ input, fill, words });
    root.append(el('div', { class: 'dec-row' }, input, el('div', { class: 'dec-track' }, fill), words));
  });
  root.append(
    el('p', { class: 'small muted' }, 'Each bar is one whole, marked in tenths. Change either number.'),
    verdict,
  );
  update();
}

// ---- Streaks: what comes after five heads in a row ------------------------

export function countAfterStreaks(flips, run = 5) {
  let streak = 0, heads = 0, tails = 0;
  for (const f of flips) {
    if (streak >= run) { if (f) heads += 1; else tails += 1; }
    streak = f ? streak + 1 : 0;
  }
  return { heads, tails };
}

function streaks(root) {
  let total = 0, heads = 0, tails = 0;
  const cells = ['Coins flipped', 'Heads right after 5 heads in a row', 'Tails right after 5 heads in a row'].map((label) => {
    const b = el('b', {}, '0');
    return { b, node: el('div', {}, b, el('span', {}, label)) };
  });
  const readout = el('p', { class: 'sim-readout', 'aria-live': 'polite' },
    'Predict first: after five heads in a row, will the next flip be tails more often than heads?');

  function flip() {
    const n = 200000;
    const flips = Array.from({ length: n }, () => Math.random() < 0.5);
    const r = countAfterStreaks(flips);
    total += n; heads += r.heads; tails += r.tails;
    cells[0].b.textContent = total.toLocaleString('en');
    const after = heads + tails;
    const pct = (k) => (after ? ` (${((100 * k) / after).toFixed(1)}%)` : '');
    cells[1].b.textContent = heads.toLocaleString('en') + pct(heads);
    cells[2].b.textContent = tails.toLocaleString('en') + pct(tails);
    readout.textContent = `There were ${after.toLocaleString('en')} moments when the coin had just landed heads five times running. The next flip split close to half and half. Tails was never due.`;
  }

  root.append(
    el('div', { class: 'sim-controls' },
      el('button', { class: 'btn', type: 'button', onclick: flip }, 'Flip 200,000 fair coins')),
    el('div', { class: 'tally' }, ...cells.map((c) => c.node)),
    readout,
  );
}

export const EXPERIMENTS = {
  puck: { title: 'Try it: hit a puck and watch the force', mount: puck },
  decimals: { title: 'Try it: compare any two decimals', mount: decimals },
  streaks: { title: 'Try it: what follows five heads in a row?', mount: streaks },
};

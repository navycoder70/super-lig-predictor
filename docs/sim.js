// Same random draws for both scenarios, including matches with fixed scores.
function pmf(rate) {
  const p = [Math.exp(-rate)];
  for (let k = 1; k < 20; k++) p.push((p[k - 1] * rate) / k);
  return p;
}
function cdf(rate) {
  const p = pmf(rate);
  for (let k = 1; k < p.length; k++) p[k] += p[k - 1];
  return p;
}
function draw(p, u) {
  let i = 0;
  while (i + 1 < p.length && p[i] < u) i++;
  return i;
}
function simulate(d, options = {}, N = 100000) {
  const n = d.names.length,
    ids = d.names.map((_, i) => i);
  const counts = ids.map(() => ({
    wins: 0,
    top: 0,
    drop: 0,
    sum: 0,
    rank: Array(n).fill(0),
  }));
  const points = new Int16Array(n),
    gf = new Int16Array(n),
    gd = new Int16Array(n);
  const head = new Int16Array(n * n),
    diff = new Int16Array(n * n),
    scored = new Int16Array(n * n);
  const hp = new Int16Array(n),
    hd = new Int16Array(n),
    hf = new Int16Array(n);
  function play(a, b, h, v) {
    const x = h > v ? 3 : h === v ? 1 : 0,
      y = v > h ? 3 : h === v ? 1 : 0;
    points[a] += x;
    points[b] += y;
    gf[a] += h;
    gf[b] += v;
    gd[a] += h - v;
    gd[b] += v - h;
    head[a * n + b] += x;
    head[b * n + a] += y;
    diff[a * n + b] += h - v;
    diff[b * n + a] += v - h;
    scored[a * n + b] += h;
    scored[b * n + a] += v;
  }
  const future = [];
  for (const [w, a, b, h, v] of d.games) {
    if (h !== undefined) play(a, b, h, v);
    else {
      const i = future.length,
        [x, y] = d.forecasts[i],
        factor = (t) =>
          t === options.team && w <= (options.until || 34)
            ? 1 + (options.attack || 0) / 100
            : 1;
      future.push({
        a,
        b,
        h: cdf(x * factor(a)),
        v: cdf(y * factor(b)),
        fixed: options.scores?.[i],
      });
    }
  }
  if (options.team != null) points[options.team] -= options.penalty || 0;
  const init = [points, gf, gd, head, diff, scored].map((x) => x.slice());
  let seed = 127;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let s = 0; s < N; s++) {
    points.set(init[0]);
    gf.set(init[1]);
    gd.set(init[2]);
    head.set(init[3]);
    diff.set(init[4]);
    scored.set(init[5]);
    for (const m of future) {
      const h = draw(m.h, random()),
        v = draw(m.v, random());
      play(m.a, m.b, m.fixed ? m.fixed[0] : h, m.fixed ? m.fixed[1] : v);
    }
    hp.fill(0);
    hd.fill(0);
    hf.fill(0);
    for (let a = 0; a < n; a++)
      for (let b = 0; b < n; b++)
        if (points[a] === points[b]) {
          hp[a] += head[a * n + b];
          hd[a] += diff[a * n + b];
          hf[a] += scored[a * n + b];
        }
    const offset = s % n;
    ids.sort(
      (a, b) =>
        points[b] - points[a] ||
        hp[b] - hp[a] ||
        hd[b] - hd[a] ||
        hf[b] - hf[a] ||
        gd[b] - gd[a] ||
        gf[b] - gf[a] ||
        ((a + offset) % n) - ((b + offset) % n),
    );
    for (let i = 0; i < n; i++) {
      const a = ids[i],
        r = counts[a];
      r.sum += points[a];
      r.rank[i]++;
      if (i === 0) r.wins++;
      if (i < 4) r.top++;
      if (i >= n - 3) r.drop++;
    }
  }
  return counts;
}
if (typeof module !== "undefined") module.exports = { simulate };
else
  self.onmessage = (e) => self.postMessage(simulate(e.data.d, e.data.options));

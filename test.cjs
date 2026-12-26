const { simulate } = require("./docs/sim"),
  d = require("./docs/data.json"),
  assert = require("node:assert/strict");
const N = 100000,
  x = simulate(d);
console.log(
  x.map((r) => r.wins),
  x.map((r) => Math.round(r.sum / N)),
);
assert.equal(
  x.reduce((n, r) => n + r.wins, 0),
  N,
);
assert.equal(
  x.reduce((n, r) => n + r.top, 0),
  4 * N,
);
assert.equal(
  x.reduce((n, r) => n + r.drop, 0),
  3 * N,
);
for (const r of x)
  assert.equal(
    r.rank.reduce((a, b) => a + b),
    N,
  );
const all = Object.fromEntries(d.forecasts.map((_, i) => [i, [0, 0]]));
const y = simulate(d, { scores: all }, 50);
assert.equal(y.reduce((n,r)=>n+r.wins,0),50);
const z = simulate(d, { scores: all, team: 0, penalty: 12 }, 50);
assert.equal(z[0].sum, y[0].sum - 600);
assert.ok(d.tests.every((r) => r[3] < r[4]));
console.log("OK");

const {test} = require('node:test');
const assert = require('node:assert/strict');
require('../public/model.js');
const {forecast, backtest} = globalThis.StockModel;
const constant = n => Array(n).fill(100);
const sample = n => Array.from({length: n}, (_, i) => 90 + 6 * Math.sin(i / 13) + i / 10);
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, actual + ' vs ' + expected);

test('all horizons and modes include step zero and are deterministic without mutating inputs', () => {
  const prices = Object.freeze(sample(415));
  for (const horizon of [1, 5, 21, 63]) {
    for (const mode of ['flat', 'trend']) {
      const path = forecast(prices, horizon, mode);
      const close = prices.at(-1);
      assert.equal(path.length, horizon + 1);
      assert.deepEqual(path[0], {low:close, mid:close, high:close});
      assert.deepEqual(path, forecast(prices, horizon, mode));
      for (const {low, mid, high} of path) {
        assert.ok(0 < low && low <= mid && mid <= high && Number.isFinite(high));
        if (mode === 'flat') assert.equal(mid, close);
      }
    }
  }
});

test('trend carries one quarter of mean log return and ignores prices before the 126-return window', () => {
  const prices = Array.from({length:127}, (_, i) => 80 * Math.exp(i * 0.003));
  const path = forecast(prices, 63, 'trend');
  assert.deepEqual(path, forecast([2000, 33, ...prices], 63, 'trend'));
  path.forEach(({low, mid, high}, i) => {
    near(mid, prices.at(-1) * Math.exp(0.003 * i / 4));
    near(low, mid);
    near(high, mid);
  });
});

test('interval uses sample volatility with square-root-of-time scaling in log space', () => {
  const prices = Array.from({length:127}, (_, i) => 100 * Math.exp(i % 2 ? 0.02 : 0));
  const path = forecast(prices, 21, 'flat');
  path.forEach(({low, mid, high}, i) => {
    const half = 1.2815515655446004 * 0.02 * Math.sqrt(i * 126 / 125);
    near(low, 100 * Math.exp(-half));
    near(high, 100 * Math.exp(half));
    assert.equal(mid, 100);
  });
});

test('coverage includes both limits and errors use actual prices as denominators', () => {
  const result = backtest([...constant(132), 80], 5, 'trend');
  assert.equal(result.count, 2);
  assert.equal(result.coverage, 0.5);
  assert.equal(result.mae, 0.125);
  assert.equal(result.baselineMae, 0.125);
});

test('each origin uses only its prefix, evaluates its exact horizon, and caps at 252 rows', () => {
  const prices = Object.freeze(sample(480));
  for (const horizon of [1, 5, 21, 63]) {
    const result = backtest(prices, horizon, 'trend');
    assert.equal(result.count, 252);
    assert.equal(result.rows.length, 252);
    result.rows.forEach(({origin,end,actual,...point}, i) => {
      assert.equal(end, prices.length - 252 + i);
      assert.equal(origin, end - horizon);
      assert.equal(actual, prices[end]);
      assert.deepEqual(point, forecast(prices.slice(0, origin + 1), horizon, 'trend').at(-1));
    });
    const flat = backtest(prices, horizon, 'flat');
    assert.equal(flat.mae, flat.baselineMae);
    assert.equal(result.baselineMae, flat.mae);
    assert.notEqual(result.mae, result.baselineMae);
  }
});

test('insufficient data returns no score and forecasts require 127 closes', () => {
  assert.throws(() => forecast(constant(126), 5), RangeError);
  assert.equal(forecast(constant(127), 5).length, 6);
  assert.deepEqual(backtest(constant(189), 63), {
    count:0, coverage:null, mae:null, baselineMae:null, rows:[]
  });
  assert.equal(backtest(constant(190), 63).count, 1);
});

test('invalid data and model parameters fail explicitly', () => {
  for (const run of [forecast, backtest]) {
    for (const value of [NaN, Infinity, -1, 0, null, '2', undefined]) {
      assert.throws(() => run([...constant(200), value], 5), RangeError);
    }
    assert.throws(() => run(null, 5), TypeError);
    assert.throws(() => run(constant(200), 1.5), RangeError);
    assert.throws(() => run(constant(200), 5, 'unknown'), RangeError);
  }
});
